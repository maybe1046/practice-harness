# Tech debt tracker

Known debt, recorded when the work that creates it lands. Each entry links the PR or ExecPlan that created it. An entry is removed by the PR that pays it off.

| Debt | Why it was taken on | Created by | Pay off when |
|---|---|---|---|
| The architecture check resolves only relative imports. Path aliases (such as `#domains/...`) would slip past them. | No aliases exist yet. | PR for #1 | Before anyone adds a path alias to a `tsconfig.json` or `package.json` `imports` field |
| `architecture/integer-money` checks each type written in a Types file, so `string["length"]` and an alias of `number` fail. It does not look inside the properties of a type from a package, so `z.infer` of a schema with `z.number()` slips through. | Walking package types' properties would flag their internals, such as `Array`'s `length`. | PR for #1 | When the first domain types land (#4–#7), or on a harness gap |
| The side-effect rules know a fixed list of globals and modules (see `tooling/architecture/effects.ts`). A new library that reaches the clock, randomness or the network is not flagged until it is added there. | A list is simple and its messages are exact. | PR for #1 | When a dependency with such effects is added: add it to the list in the same PR |
