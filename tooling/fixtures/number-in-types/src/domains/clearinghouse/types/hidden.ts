export interface Fill {
  readonly sizeLots: string["length"];
  readonly filledAt: ReturnType<typeof Date.now>;
}

interface Settings {
  readonly leverage?: number;
}
export type ChosenLeverage = Settings["leverage"];
