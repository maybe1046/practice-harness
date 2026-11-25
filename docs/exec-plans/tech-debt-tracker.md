# Tech debt tracker

Known debt, recorded when the work that creates it lands. Each entry links the PR or ExecPlan that created it. An entry is removed by the PR that pays it off.

| Debt | Why it was taken on | Created by | Pay off when |
|---|---|---|---|
| The architecture lints resolve only relative imports. Path aliases (such as `#domains/...`) would slip past them. | No aliases exist yet. | PR for #1 | Before anyone adds a path alias to a `tsconfig.json` or `package.json` `imports` field |
