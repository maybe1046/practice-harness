export function shorthand(): number {
  const globals = { Date };
  return globals.Date.now();
}
