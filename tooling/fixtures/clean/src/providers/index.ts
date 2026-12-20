export interface Clock {
  now(): bigint;
}
export interface Providers {
  readonly clock: Clock;
}
export const systemClock: Clock = { now: () => BigInt(Date.now()) };
