export interface Market {
  readonly asset: string;
  readonly tickSizeMicroUsdc: bigint;
  readonly maxLeverage: bigint;
}
export const minimumOrderLots = 1n;

/** Best bid and best ask, in ticks. */
export type Spread = readonly [bigint, bigint];
export type BestBid = Spread[0];

export const sides = ["buy", "sell"] as const;
/** `[number]` names every element's type; it is not a `number` in the domain. */
export type Side = (typeof sides)[number];
