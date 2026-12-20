export type MarketId = "BTC" | "ETH";

export interface MarketParameters {
  readonly id: MarketId;
  /** The price increment per coin, in micro-USDC. */
  readonly tickMicroUsdc: bigint;
  readonly lotsPerCoin: bigint;
  /** A whole multiple: 40n is 40×. */
  readonly maxLeverage: bigint;
}

declare const configured: unique symbol;

/** Parameters that `configureMarket` has checked. */
export type Market = MarketParameters & { readonly [configured]: true };
