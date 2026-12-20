// Extending the `Date` type reads no clock.
export interface Stamp extends Date {
  readonly market: string;
}
