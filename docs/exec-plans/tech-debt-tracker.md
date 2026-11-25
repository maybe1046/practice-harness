# Tech debt tracker

Known debt, recorded when the work that creates it lands. Each entry links the PR or ExecPlan that created it. An entry is removed by the PR that pays it off.

| Debt | Why it was taken on | Created by | Pay off when |
|---|---|---|---|
| The architecture lints resolve only relative imports. Path aliases (such as `#domains/...`) would slip past them. | No aliases exist yet. | PR for #1 | Before anyone adds a path alias to a `tsconfig.json` or `package.json` `imports` field |
| `architecture/integer-money` is syntactic. A type that resolves to `number` without saying so slips through, for example `string["length"]`, `ReturnType<typeof Date.now>`, or `z.infer` of a schema with `z.number()`. | Catching these needs type-aware lint, which makes every check slower. Writing `number` outright, or a number literal, is caught. | PR for #1 | When the first domain types land (#4–#7), or on a harness gap |
| The side-effect lints know a fixed list of globals and modules (see `tooling/architecture/effects.ts`). A new library that reaches the clock, randomness or the network is not flagged until it is added there. | A list is simple and its messages are exact. | PR for #1 | When a dependency with such effects is added: add it to the list in the same PR |
