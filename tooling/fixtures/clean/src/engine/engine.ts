import { listMarketNow } from "../domains/markets/index.ts";
import type { OraclePrice } from "../domains/oracle/index.ts";
import { systemClock } from "../providers/index.ts";

export function start(): OraclePrice["market"] {
  return listMarketNow({ clock: systemClock }).market;
}
