import { normalise } from "../service/normalise.ts";

export type Asset = ReturnType<typeof normalise>;
