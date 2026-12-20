import { systemClock } from "../../../providers/index.ts";

export function now(): bigint {
  return systemClock.now();
}
