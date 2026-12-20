import { describe, expect, it } from "vitest";
import { protocolVersion } from "./index.ts";

describe("protocol package placeholder", () => {
  it("parses the current protocol version and rejects others", () => {
    expect(protocolVersion.parse(1)).toBe(1);
    expect(protocolVersion.safeParse(2).success).toBe(false);
  });
});
