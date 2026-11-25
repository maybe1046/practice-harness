export interface Market {
  readonly symbol: string;
  readonly tickSizeMicroUsdc: bigint;
  readonly maxLeverage: bigint;
}
export const lotsPerContract = 1n;
