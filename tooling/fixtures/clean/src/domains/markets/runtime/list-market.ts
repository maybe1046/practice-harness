import type { Providers } from "../../../providers/index.ts";
import { listMarket, type MarketListed } from "../service/list-market.ts";

export function listMarketNow(providers: Providers): MarketListed {
  return listMarket(providers.clock.now());
}
