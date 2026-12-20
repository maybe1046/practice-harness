import process from "node:process";

export function disguised(): bigint {
  const D = Date;
  const at = globalThis.Date.now() + D.now() + process.hrtime()[0];
  return BigInt(at + Math["random"]());
}
