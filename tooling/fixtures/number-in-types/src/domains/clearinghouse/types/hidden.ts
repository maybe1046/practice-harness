export interface Fill {
  readonly sizeLots: string["length"];
  readonly filledAt: ReturnType<typeof Date.now>;
}
