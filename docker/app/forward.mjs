// Forwards LISTEN_PORT on localhost to TARGET (host:port). The app container shares this network
// namespace, so it reaches Keycloak under the same issuer URL as the browser on the host.
import net from 'node:net';

const listenPort = Number(process.env.LISTEN_PORT);
const [host, port] = process.env.TARGET.split(':');

net
  .createServer((client) => {
    const upstream = net.connect(Number(port), host);
    const close = () => {
      client.destroy();
      upstream.destroy();
    };
    client.on('error', close).on('close', close);
    upstream.on('error', close).on('close', close);
    client.pipe(upstream).pipe(client);
  })
  .listen(listenPort, '127.0.0.1', () => console.log(`localhost:${listenPort} -> ${host}:${port}`));
