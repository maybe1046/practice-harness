# Tech debt tracker

Known debt, recorded when the work that creates it lands. Each entry links the PR or ExecPlan that created it. An entry is removed by the PR that pays it off.

| Debt | Why it was taken on | Created by | Pay off when |
|---|---|---|---|
| The architecture check resolves only relative imports. Path aliases (such as `#domains/...`) would slip past them. | No aliases exist yet. | PR for #1 | Before anyone adds a path alias to a `tsconfig.json` or `package.json` `imports` field |
| `architecture/integer-money` checks each type written in a Types file, so `string["length"]` and an alias of `number` fail. It does not look inside the properties of a type from a package, so `z.infer` of a schema with `z.number()` slips through. | Walking package types' properties would flag their internals, such as `Array`'s `length`. | PR for #1 | When the first domain types land (#4–#7), or on a harness gap |
| The side-effect rules know a fixed list of globals and modules (see `tooling/architecture/effects.ts`). A new library that reaches the clock, randomness or the network is not flagged until it is added there. | A list is simple and its messages are exact. | PR for #1 | When a dependency with such effects is added: add it to the list in the same PR |
| `architecture/integer-money` does not check inferred types, so `export const size = (s: string) => s.length` in a Types file passes. | Types files hold declarations, and inferring the type of every expression would flag harmless intermediates. | PR for #1 | When a Types file first exports a function, or on a harness gap |
| Two rules in ARCHITECTURE.md are stricter than the check. Bots may import any package that has no side effect, and a Config file may import a Provider value and pass it on to Service code. | Each needs a decision first: which packages Bots may use, and which layers may import a Provider value. | PR for #1 | Before the first Bots code (#12), and before the first Provider (#4) |
| TypeScript is pinned to 6.0. | The architecture check uses the JavaScript compiler API, which 7.0 does not ship. | PR for #1 | When a TypeScript 7 release ships a JavaScript API, or a dependency needs 7.0 |
