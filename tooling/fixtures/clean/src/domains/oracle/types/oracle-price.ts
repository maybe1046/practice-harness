import type { Market } from "../../markets/index.ts";

export interface OraclePrice {
  readonly market: Market;
  readonly ticks: bigint;
}
