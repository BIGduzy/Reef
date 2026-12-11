import { createServer } from "node:http";

// How many ports after the first one are tried when it is taken.
const PORTS_TO_TRY = 20;

/**
 * Starts serving an app on a host, on the port given or, when that one is taken and the port
 * isn't fixed, on the first free port after it
 *
 * @param {Function} app Request handler, such as an Express app
 * @param {Object} options
 * @param {string} options.host Host to listen on
 * @param {number} options.port Port to try first
 * @param {boolean} [options.isPortFixed] Whether only that port may be used
 * @returns {Promise<{server: Object, port: number}>} The server and the port it listens on
 */
export function listen(app, { host, port, isPortFixed = false }) {
  const lastPort = isPortFixed ? port : port + PORTS_TO_TRY;
  return new Promise((resolve, reject) => {
    const attempt = (current) => {
      const server = createServer(app);
      server.once("error", (error) => {
        if (error.code === "EADDRINUSE" && current < lastPort)
          attempt(current + 1);
        else reject(error);
      });
      server.listen(current, host, () =>
        resolve({ server, port: server.address().port }),
      );
    };
    attempt(port);
  });
}
