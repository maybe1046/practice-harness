import { log } from "node:console";

export function viaProcess(): void {
  const { env } = process;
  process.stdout.write(`${env["HOME"]} ${process.uptime()}`);
  process.nextTick(() => log("done"));
}
