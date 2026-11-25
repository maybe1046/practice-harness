import type { Clock } from "../../../providers/index.ts";
import { btc } from "../config/markets.ts";
import type { Market } from "../types/market.ts";

export interface MarketListed {
  readonly at: bigint;
  readonly market: Market;
}

export function listMarket(atFromEvent: bigint): MarketListed {
  return { at: atFromEvent, market: btc };
}

export type { Clock };
