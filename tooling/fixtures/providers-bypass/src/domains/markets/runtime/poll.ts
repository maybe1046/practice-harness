import pino from "pino";

export function poll(): bigint {
  pino().info("polling");
  console.log("polling at", Date.now());
  return BigInt(Math.floor(Math.random() * 10));
}
