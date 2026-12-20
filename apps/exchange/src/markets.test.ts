import { describe, expect, it } from "vitest";
import { configureMarket, type MarketParameters, markets } from "./domains/markets/index.ts";

const valid: MarketParameters = { id: "BTC", tickMicroUsdc: 100_000n, lotsPerCoin: 100_000n, maxLeverage: 10n };

describe("Markets", () => {
  it("lists the BTC and ETH markets with their fixed parameters", () => {
    expect(markets).toEqual({
      BTC: { id: "BTC", tickMicroUsdc: 1_000_000n, lotsPerCoin: 100_000n, maxLeverage: 40n },
      ETH: { id: "ETH", tickMicroUsdc: 100_000n, lotsPerCoin: 10_000n, maxLeverage: 25n },
    });
  });

  it("accepts a market whose tick × lot is exactly 1 micro-USDC", () => {
    expect(configureMarket(valid)).toEqual({ id: "BTC", tickMicroUsdc: 100_000n, lotsPerCoin: 100_000n, maxLeverage: 10n });
  });

  it.each([
    { name: "below 1 micro-USDC", tickMicroUsdc: 10_000n },
    { name: "of 1.5 micro-USDC", tickMicroUsdc: 150_000n },
  ])("rejects a tick × lot $name", ({ tickMicroUsdc }) => {
    expect(() => configureMarket({ ...valid, tickMicroUsdc })).toThrow();
  });

  it.each([
    { tickMicroUsdc: 0n },
    { tickMicroUsdc: -100_000n },
    { lotsPerCoin: 0n },
    { lotsPerCoin: -100_000n },
    { maxLeverage: 0n },
    { maxLeverage: -10n },
  ])("rejects the non-positive parameter %o", (parameter) => {
    expect(() => configureMarket({ ...valid, ...parameter })).toThrow();
  });
});
