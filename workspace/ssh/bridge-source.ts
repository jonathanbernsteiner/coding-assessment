import { BRIDGE_PING_MS, SSHD_PORT } from "./config.ts";

/**
 * The bridge that runs inside the sandbox (Node, with the `ws` package): one WebSocket on the secret
 * path becomes one TCP connection to sshd. Anything else gets a 404 or a closed socket.
 * BRIDGE_PORT and BRIDGE_PATH come from the environment at start, so the snapshot holds no secret.
 */
export const BRIDGE_SOURCE = `import { createServer } from "node:http";
import { connect } from "node:net";
import { createWebSocketStream, WebSocketServer } from "ws";

const port = Number(process.env.BRIDGE_PORT);
const path = process.env.BRIDGE_PATH;
if (!Number.isInteger(port) || !path) throw new Error("BRIDGE_PORT and BRIDGE_PATH are required");

const sockets = new WebSocketServer({ noServer: true, perMessageDeflate: false });
const server = createServer((_request, response) => response.writeHead(404).end());

function bridge(socket) {
  const sshd = connect(${SSHD_PORT}, "127.0.0.1");
  const stream = createWebSocketStream(socket);
  const ping = setInterval(() => socket.ping(), ${BRIDGE_PING_MS});
  const close = () => {
    clearInterval(ping);
    sshd.destroy();
    socket.terminate();
  };
  for (const end of [sshd, stream]) {
    end.on("error", close);
    end.on("close", close);
  }
  stream.pipe(sshd).pipe(stream);
}

server.on("upgrade", (request, socket, head) => {
  if (request.url !== path) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(request, socket, head, bridge);
});
server.listen(port, "0.0.0.0");
`;
