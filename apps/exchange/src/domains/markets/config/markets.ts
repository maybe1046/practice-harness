import type { MarketParameters } from "../types/market.ts";

export const btc: MarketParameters = { id: "BTC", tickMicroUsdc: 1_000_000n, lotsPerCoin: 100_000n, maxLeverage: 40n };
export const eth: MarketParameters = { id: "ETH", tickMicroUsdc: 100_000n, lotsPerCoin: 10_000n, maxLeverage: 25n };
