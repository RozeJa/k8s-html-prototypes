import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as tls from 'node:tls';

export interface SmtpStubOptions {
  /**
   * `silent` never greets, `silent-after-data` never answers the message, `endless-after-data`
   * answers it with `250-` lines that never end, `reject-auth` answers AUTH with a 535 that echoes
   * the password.
   */
  behavior?: 'ok' | 'silent' | 'silent-after-data' | 'endless-after-data' | 'reject-auth';
  /** Delay of every reply, a slow server whose pauses stay below any idle timeout. */
  replyDelayMs?: number;
  /** `starttls` offers STARTTLS like port 587, `implicit` is TLS from the start like Gmail 465. */
  tls?: 'starttls' | 'implicit';
}

export interface SmtpStub {
  port: number;
  /** Credentials from `AUTH PLAIN`, decoded, and whether the session was encrypted by then. */
  logins: { user: string; password: string; overTls: boolean }[];
  /** Command verbs in the order received, without arguments. */
  commands: string[];
  recipients: string[];
  /** Client connections not closed yet. */
  openConnections(): number;
  close(): Promise<void>;
}

let certificate: { key: string; cert: string } | undefined;

/** Self-signed certificate for `localhost`, generated per run so no key is ever committed. */
export function testCertificate(): { key: string; cert: string } {
  if (certificate) return certificate;
  const dir = mkdtempSync(join(tmpdir(), 'portal-smtp-tls-'));
  try {
    const key = join(dir, 'key.pem');
    const cert = join(dir, 'cert.pem');
    const args =
      '-x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 2 -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1';
    execFileSync('openssl', ['req', ...args.split(' '), '-keyout', key, '-out', cert], {
      stdio: 'pipe',
    });
    certificate = { key: readFileSync(key, 'utf8'), cert: readFileSync(cert, 'utf8') };
    return certificate;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Adds the test certificate to the default CAs of this process, so the notifier verifies the stub
 * like a real server. Returns the restore function.
 */
export function trustTestCertificate(): () => void {
  const original = tls.getCACertificates('default');
  tls.setDefaultCACertificates([...original, testCertificate().cert]);
  return () => tls.setDefaultCACertificates(original);
}

/** Minimal SMTP server that offers `AUTH PLAIN` like Gmail does, which Mailpit does not. */
export async function startSmtpStub(options: SmtpStubOptions = {}): Promise<SmtpStub> {
  const { behavior = 'ok', replyDelayMs = 0 } = options;
  const logins: SmtpStub['logins'] = [];
  const commands: string[] = [];
  const recipients: string[] = [];
  const sockets = new Set<Socket>();

  const decodePlain = (base64: string) => {
    const [, user = '', password = ''] = Buffer.from(base64, 'base64').toString('utf8').split('\0');
    return { user, password };
  };

  function serve(socket: Socket, secure: boolean, greet: boolean): void {
    socket.on('error', () => undefined);
    const write = (line: string) => {
      if (!socket.destroyed) socket.write(`${line}\r\n`);
    };
    const reply = (line: string) =>
      replyDelayMs ? setTimeout(() => write(line), replyDelayMs) : write(line);

    let state: 'command' | 'auth' | 'data' = 'command';
    let buffer = '';

    const answerAuth = (base64: string) => {
      const login = decodePlain(base64);
      state = 'command';
      if (behavior === 'reject-auth') {
        reply(`535 5.7.8 Username and Password not accepted: ${login.user} ${login.password}`);
        return;
      }
      logins.push({ ...login, overTls: secure });
      reply('235 accepted');
    };

    const endOfData = () => {
      state = 'command';
      if (behavior === 'silent-after-data') return;
      if (behavior === 'endless-after-data') {
        const timer = setInterval(() => write('250-still working'), 50);
        socket.on('close', () => clearInterval(timer));
        return;
      }
      reply('250 queued');
    };

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let end: number;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (state === 'data') {
          if (line === '.') endOfData();
          continue;
        }
        if (state === 'auth') {
          answerAuth(line);
          continue;
        }
        const [verb, ...args] = line.split(' ');
        commands.push(verb.toUpperCase());
        switch (verb.toUpperCase()) {
          case 'EHLO':
            reply('250-stub');
            if (options.tls === 'starttls' && !secure) reply('250-STARTTLS');
            reply('250 AUTH PLAIN');
            break;
          case 'STARTTLS':
            if (options.tls !== 'starttls' || secure) {
              reply('454 4.7.0 TLS not available');
              break;
            }
            socket.off('data', onData);
            write('220 ready for TLS');
            serve(new tls.TLSSocket(socket, { isServer: true, ...testCertificate() }), true, false);
            return;
          case 'AUTH':
            if (args[1]) answerAuth(args[1]);
            else {
              state = 'auth';
              reply('334 ');
            }
            break;
          case 'RCPT':
            recipients.push(/<([^>]*)>/.exec(line)?.[1] ?? line);
            reply('250 ok');
            break;
          case 'DATA':
            state = 'data';
            reply('354 go on');
            break;
          case 'QUIT':
            reply('221 bye');
            socket.end();
            break;
          default:
            reply('250 ok');
        }
      }
    };

    socket.on('data', onData);
    if (greet) reply('220 stub ESMTP');
  }

  const accept = (socket: Socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    if (behavior !== 'silent') serve(socket, options.tls === 'implicit', true);
  };
  const server: Server =
    options.tls === 'implicit' ? tls.createServer(testCertificate(), accept) : createServer(accept);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    port: (server.address() as AddressInfo).port,
    logins,
    commands,
    recipients,
    openConnections: () => sockets.size,
    close: () => {
      for (const socket of sockets) socket.destroy();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
