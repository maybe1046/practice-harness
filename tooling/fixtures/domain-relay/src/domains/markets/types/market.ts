import type { OraclePrice } from "../../../shared/relay.ts";

export interface Market {
  readonly lastOraclePrice: OraclePrice;
}
