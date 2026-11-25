// Locals that shadow global names are not globals: this is deterministic.
export function pickQuote(Math: { readonly random: () => bigint }): bigint {
  return Math.random();
}
