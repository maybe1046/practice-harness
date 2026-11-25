export interface Market {
  readonly asset: string;
  readonly tickSizeMicroUsdc: bigint;
  readonly maxLeverage: bigint;
}
export const minimumOrderLots = 1n;

/** Best bid and best ask, in ticks. */
export type Spread = readonly [bigint, bigint];
export type BestBid = Spread[0];
