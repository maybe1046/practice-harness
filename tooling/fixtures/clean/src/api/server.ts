import { createServer, type Server } from "node:http";

// App-level code may serve HTTP: only the reference-exchange connection must go through Providers.
export function serve(): Server {
  return createServer();
}
