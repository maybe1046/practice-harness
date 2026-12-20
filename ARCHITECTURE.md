# Architecture

The map of the code: packages, domains, layers, and the rules between them. This file is the single home of those rules. `pnpm check` enforces them, and its messages link back to the sections here. The reasons and rejected options are in [`docs/design-docs/exchange-design.md`](docs/design-docs/exchange-design.md), and the hard-to-reverse decisions are in [`docs/adr/`](docs/adr/). Vocabulary follows [`GLOSSARY.md`](GLOSSARY.md).

## Packages

A pnpm workspace with three packages, all TypeScript in strict mode, tested with Vitest:

| Package | Path | Holds |
|---|---|---|
| `@practice-harness/exchange` | `apps/exchange/` | The engine, the domains below, the API, the Oracle feed and the Bots |
| `@practice-harness/web` | `apps/web/` | The trading UI (React + Vite) |
| `@practice-harness/protocol` | `packages/protocol/` | The API's request and response shapes as Zod schemas, shared by the exchange app and the web app and parsed at the boundary |

The web app and the Bots reach the exchange only through the API, using the protocol package's shapes.

## Inside the exchange app

```text
apps/exchange/src/
  domains/<domain>/     one folder per domain (see Domain graph)
    index.ts            the domain's public entry: the only file other code may import
    types/ config/ repo/ service/ runtime/ ui/    its layers (see Layers); a domain uses the ones it needs
  providers/            the Providers interface and its real implementations (see Providers)
  engine/               the engine loop: the composition root (see Engine)
```

No product domain exists yet. Each domain's folder arrives with its roadmap ticket.

## Layers

Every domain uses the fixed layers **Types → Config → Repo → Service → Runtime → UI**. A layer may import only itself and the layers before it.

| Layer | Holds |
|---|---|
| Types | The domain's data types. No `number` (see Integer money) |
| Config | Constants and settings, such as market parameters |
| Repo | Reading and writing the event log and the SQLite read models |
| Service | The domain's rules, as deterministic functions (see Determinism) |
| Runtime | Wiring with side effects: calls Providers and turns time, randomness and network responses into events |
| UI | Anything the domain shows directly (rare in the exchange app) |

A file inside a domain imports its own layers directly, never its own `index.ts`.

## Domain graph

A domain may import another domain only through that domain's `index.ts`, and only along this graph. Apart from that, domain code imports only its own files, Providers and packages. It never imports other code in `src/`, which could relay a domain around the graph. The graph is acyclic, so cycles between domains cannot happen. The architecture check and the structural tests read the block below, so edit it here and nowhere else. An edge is a design decision: never add one just to make a check pass.

<!-- domain-graph:start -->
```text
markets       -> (nothing)
oracle        -> markets
order-book    -> markets
pricing       -> markets, oracle, order-book
clearinghouse -> markets, pricing, order-book
funding       -> markets, pricing, clearinghouse
liquidation   -> markets, pricing, clearinghouse, order-book
bots          -> (protocol package only)
```
<!-- domain-graph:end -->

The folder names stand for the glossary's Markets, Oracle, Order book, Pricing, Clearinghouse, Funding, Liquidation and Bots. A folder in `src/domains/` that is not in this graph fails the structural test.

## Engine

The engine loop (issue #4) is the exchange app's composition root. It sits outside the domain graph, may import every domain's `index.ts`, and wires the domains to the Providers. No domain may import the engine.

## Bots

Bots are API clients, exactly like the trading UI. Bots code imports only the protocol package (`@practice-harness/protocol`), its own files, and Providers. It never imports a domain or the engine. Its orders therefore enter the event log as ordinary events, and its randomness and timers never reach the deterministic engine.

## Providers

Cross-cutting concerns (logging, the clock and its timers, randomness, and the connection to the reference exchange) are reachable only through the Providers interface in `src/providers/`. Domain and engine code takes a Provider as a parameter. It never calls `console`, `Date.now()`, `new Date()`, `Math.random()`, `crypto`, `setTimeout`, `fetch` or a logging or HTTP library directly. Only `src/providers/` wraps the real APIs, and it imports no exchange code. This gives one way in for each concern, which tests and replay can substitute. The rule covers all of `src/`. App-level code such as the API may still use `node:http` to serve requests, because only the reference-exchange connection is a Provider.

## Determinism

The Service layer must be deterministic, because replaying the event log has to rebuild the same state ([ADR-0003](docs/adr/0003-deterministic-engine-with-event-log.md)). Service code never reads the wall clock, generates randomness, uses timers, touches the network or files, reads `process.env`, or logs. It also never imports a Provider value; `import type` is fine. Time and randomness arrive as fields of events, which the Runtime layer creates through Providers.

## Integer money

A domain's Types layer contains no JavaScript `number`, whatever a field is called. Prices and sizes are whole numbers of ticks and lots ([ADR-0002](docs/adr/0002-integer-ticks-and-lots.md)). Money is a whole number of micro-USDC ([ADR-0004](docs/adr/0004-money-in-micro-usdc-rounded-toward-the-exchange.md)). Counts are whole numbers. Rates and ratios (funding rates, margin ratios, leverage) are fixed-point integers. All of them are `bigint`. Converting to and from decimals happens only at the API and UI boundary.

## How the rules are enforced

`pnpm check` runs the type check, Biome lint, the architecture check, the structural tests and the test suite. It is the only gate, and CI, branch protection and the Claude Code Stop hook all run it.

| Rule | Enforced by |
|---|---|
| Layers | architecture check, `architecture/layer-direction` |
| Domain graph, public entry files, Engine, Bots | architecture check, `architecture/domain-graph` |
| Providers | architecture check, `architecture/providers-only` |
| Determinism | architecture check, `architecture/determinism` |
| Integer money | architecture check, `architecture/integer-money` |
| Domain folder shape, known domains, an acyclic graph | structural test (`tooling/structure/`) |

The architecture check lives in `tooling/architecture/check-architecture.ts`. It runs over a TypeScript program of the exchange app, so it resolves names and types instead of matching text. A local that shadows `Date` is not the clock, and a type that resolves to `number` through an alias still fails Integer money. It has no suppression comments. Each rule has a fixture in `tooling/fixtures/` that breaks it, and one clean fixture follows them all. `tooling/architecture.test.ts` proves, through `pnpm check --fixture <dir>`, that each rule fires with its remediation message and stays quiet on clean code. A new rule needs a breaking fixture and a test in the same PR.
