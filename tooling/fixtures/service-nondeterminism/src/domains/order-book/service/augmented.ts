// Adding a method to a global does not make the global this program's own: every clock read here must still fail.
declare global {
  interface Date {
    toTicks(): bigint;
  }
}

export type { };
