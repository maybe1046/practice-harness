import type { Market } from "../../markets/types/market.ts";

export interface MarkPrice {
  readonly market: Market;
  readonly ticks: bigint;
}
