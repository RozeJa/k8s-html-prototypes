import { randomBytes } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface SlackRequest {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: string;
}

export interface SlackStub {
  /** Webhook URL with a secret path like the real one, `token` is its secret part. */
  url: string;
  token: string;
  requests: SlackRequest[];
  /** Status of the next answers, `hang` = never answer. Default 200 `ok` like Slack. */
  respondWith(status: number | 'hang'): void;
  /** `text` of the JSON bodies received so far. */
  texts(): string[];
  close(): Promise<void>;
}

/** Local stand-in for a Slack incoming webhook. */
export async function startSlackStub(): Promise<SlackStub> {
  const token = `b06secret${randomBytes(8).toString('hex')}`;
  const requests: SlackRequest[] = [];
  let status: number | 'hang' = 200;

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      requests.push({
        method: req.method ?? '',
        path: req.url ?? '',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      });
      if (status === 'hang') return;
      res.writeHead(status, { 'Content-Type': 'text/plain' }).end(status === 200 ? 'ok' : 'error');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/services/T0B06/B0B06/${token}`,
    token,
    requests,
    respondWith: (next) => (status = next),
    texts: () => requests.map((r) => (JSON.parse(r.body) as { text: string }).text),
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

/** A port nobody listens on: one just released by a closed server. */
export async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
