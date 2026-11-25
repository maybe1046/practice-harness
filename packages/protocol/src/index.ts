// The API's request and response shapes, shared by the exchange app and the web app.
// Placeholder until the API ticket (#10): the shapes arrive as Zod schemas, parsed at the boundary.
import { z } from "zod";

export const protocolVersion = z.literal(1);
export type ProtocolVersion = z.infer<typeof protocolVersion>;
