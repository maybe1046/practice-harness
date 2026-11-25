import { protocolVersion } from "@practice-harness/protocol";
import type { Providers } from "../../../providers/index.ts";

export function quote(providers: Providers): string {
  return `v${protocolVersion.parse(1)} at ${providers.clock.now()}`;
}
