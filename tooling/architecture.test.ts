// The harness's own tests, through its one seam: the repo-wide check command. Each fixture under
// `tooling/fixtures/` is a small exchange app `src/` that breaks one rule (or none). A rule is proven when
// the check fails on its fixture *with the rule's remediation instruction*, and passes on the clean fixture.
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { repoRoot } from "./architecture/model.ts";

const run = promisify(execFile);

async function checkFixture(name: string): Promise<{ exitCode: number; output: string }> {
  const args = [path.join(repoRoot, "scripts/check.ts"), "--fixture", path.join(repoRoot, "tooling/fixtures", name)];
  try {
    const { stdout, stderr } = await run(process.execPath, args, { cwd: repoRoot });
    return { exitCode: 0, output: stdout + stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { exitCode: failed.code, output: failed.stdout + failed.stderr };
  }
}

/** Asserts the check failed, and that `file` is reported with a message containing every phrase. */
function expectReported(output: string, file: string, ...phrases: string[]) {
  expect(output).toContain("check FAILED");
  const section = output.slice(output.indexOf(file));
  expect(output, `expected ${file} to be reported`).toContain(file);
  for (const phrase of phrases) expect(section).toContain(phrase);
}

describe.concurrent("the check command enforces the architecture", () => {
  it("passes a fully clean exchange app", async () => {
    const { exitCode, output } = await checkFixture("clean");
    expect(output).toContain("check passed");
    expect(exitCode).toBe(0);
  });

  it("rejects a backward import across layers, naming the allowed direction", async () => {
    const { exitCode, output } = await checkFixture("layer-backward");
    expect(exitCode).toBe(1);
    expectReported(
      output,
      "markets/types/market.ts",
      "architecture/layer-direction",
      "Types → Config → Repo → Service → Runtime → UI",
      "Move the code you need into the `types` layer or an earlier one",
    );
  });

  it("rejects logging, clock, randomness and network reached without Providers", async () => {
    const { exitCode, output } = await checkFixture("providers-bypass");
    expect(exitCode).toBe(1);
    for (const what of ["`pino`", "`console.log`", "`Date.now()`", "`Math.random()`"]) {
      expectReported(output, "markets/runtime/poll.ts", what, "only through Providers", "architecture/providers-only");
    }
    expectReported(output, "engine/engine.ts", "`fetch`", "the reference-exchange Provider");
    // App-level code such as the API is covered too, not only domains and the engine.
    expectReported(output, "api/server.ts", "`console.log`", "`Date.now()`");
  });

  it("rejects Service code that reads the clock, makes randomness, uses a timer, does I/O or imports a Provider", async () => {
    const { exitCode, output } = await checkFixture("service-nondeterminism");
    expect(exitCode).toBe(1);
    expectReported(output, "service/clock.ts", "`Date.now()`", "ADR-0003", "Time must arrive as an event");
    expectReported(output, "service/random.ts", "`crypto.randomUUID`", "Randomness must arrive as an event");
    expectReported(output, "service/timer.ts", "`setTimeout()`", "Timers belong in the Runtime layer");
    expectReported(output, "service/io.ts", "`node:fs`", "belongs in the Repo layer");
    expectReported(output, "service/provider.ts", "imports a Provider value", "`import type` from Providers is fine");
  });

  it("sees through disguised clock and randomness, and checks every script extension", async () => {
    const { output } = await checkFixture("service-nondeterminism");
    // `const D = Date`, `globalThis.Date.now()`, `Math["random"]()` and `import process from "node:process"`.
    expectReported(output, "service/disguised.ts", "`Date` (clock)", "`Date.now()` (clock)", "`Math.random()`", "`node:process`");
    expectReported(output, "service/module-file.mts", "`Date.now()` (clock)");
    expectReported(output, "service/shorthand.ts", "`Date` (clock)");
  });

  it("rejects Service code that logs, reads the environment or reaches the clock through `process`", async () => {
    const { output } = await checkFixture("service-nondeterminism");
    expectReported(output, "service/process.ts", "`node:console` (logging)", "`process` (environment)", "`process.stdout` (logging)", "`process.uptime` (clock)", "`process.nextTick` (timer)");
  });

  it("rejects `number` in a domain's Types layer, whatever the field is called", async () => {
    const { exitCode, output } = await checkFixture("number-in-types");
    expect(exitCode).toBe(1);
    expectReported(output, "clearinghouse/types/account.ts", "architecture/integer-money", "ADR-0002", "ADR-0004", "Use `bigint`");
    // `paperBalance` (line 2) is named like money; `openOrderCount` (line 3) is not. Both must fail.
    expect(output).toMatch(/\b2:\d+\s+error\s+`number` in the Types layer/);
    expect(output).toMatch(/\b3:\d+\s+error\s+`number` in the Types layer/);
    // A type that resolves to `number` without saying so fails too.
    expectReported(output, "clearinghouse/types/hidden.ts", '`string["length"]`, which resolves to `number`', "`ReturnType<typeof Date.now>`, which resolves to `number`", '`Settings["leverage"]`, which resolves to `number`');
    expect(output).toMatch(/declared\.d\.ts\n\s+2:\d+\s+error\s+`number` in the Types layer/);
  });

  it("rejects a domain importing another domain outside the graph, naming what is allowed", async () => {
    const { exitCode, output } = await checkFixture("domain-outside-graph");
    expect(exitCode).toBe(1);
    expectReported(
      output,
      "markets/types/market.ts",
      "Domain `markets` may not import domain `oracle`",
      "lets `markets` import no other domain",
      "architecture/domain-graph",
    );
    // An `import("…")` type crosses the graph just as an import statement does.
    expect(output).toMatch(/inline\.ts\n\s+1:\d+\s+error\s+Domain `markets` may not import domain `oracle`/);
  });

  it("rejects imports past a domain's public entry file, and domain code importing the engine", async () => {
    const { exitCode, output } = await checkFixture("domain-past-entry");
    expect(exitCode).toBe(1);
    expectReported(output, "pricing/types/mark-price.ts", "Import from `domains/markets/index.ts`");
    expectReported(output, "pricing/runtime/run.ts", "may not import the engine", "composition root");
  });

  it("rejects code that reaches around the domain graph through a relay file or a Provider", async () => {
    const { exitCode, output } = await checkFixture("domain-relay");
    expect(exitCode).toBe(1);
    expectReported(output, "markets/types/market.ts", "Domain code may import only its own files", "`shared/relay.ts`");
    expectReported(output, "providers/index.ts", "Providers may not import exchange code");
  });

  it("rejects Bots code that imports a domain, pointing at the protocol package's API", async () => {
    const { exitCode, output } = await checkFixture("bots-import-domain");
    expect(exitCode).toBe(1);
    expectReported(output, "bots/runtime/taker.ts", "Bots are API clients", "`@practice-harness/protocol`");
  });

  it("rejects domain folders with the wrong shape", async () => {
    const { exitCode, output } = await checkFixture("wrong-shape");
    expect(exitCode).toBe(1);
    expectReported(output, "domains/markets/helpers.ts", "Move it into one of the layer folders");
    expectReported(output, "domains/markets/utils", "`utils/` is not a layer");
    expectReported(output, "domains/oracle", "has no public entry file");
    expectReported(output, "domains/vaults", "is not a domain in the ARCHITECTURE.md domain graph");
  });
});
