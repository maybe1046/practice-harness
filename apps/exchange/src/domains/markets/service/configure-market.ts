import { btc, eth } from "../config/markets.ts";
import type { Market, MarketId, MarketParameters } from "../types/market.ts";

export function configureMarket(parameters: MarketParameters): Market {
  const { id, tickMicroUsdc, lotsPerCoin, maxLeverage } = parameters;
  if (tickMicroUsdc <= 0n || lotsPerCoin <= 0n || maxLeverage <= 0n) {
    throw new Error(`Market ${id}: tick, lots per coin and max leverage must all be positive.`);
  }
  if (tickMicroUsdc % lotsPerCoin !== 0n) {
    throw new Error(`Market ${id}: tick × lot must be a whole number of micro-USDC (ADR-0004).`);
  }
  return parameters as Market;
}

export const markets: Readonly<Record<MarketId, Market>> = {
  BTC: configureMarket(btc),
  ETH: configureMarket(eth),
};
