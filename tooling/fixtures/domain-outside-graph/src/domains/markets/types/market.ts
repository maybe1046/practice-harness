import type { OraclePrice } from "../../oracle/index.ts";

export interface Market {
  readonly lastOraclePrice: OraclePrice;
}
