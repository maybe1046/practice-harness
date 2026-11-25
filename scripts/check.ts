// The single repo-wide check: type check, lint (including the architecture lints), structural tests, then the
// test suite. CI, branch protection (through CI) and the Claude Code Stop hook all run exactly this.
//
//   pnpm check                     check the whole repo
//   pnpm check --fixture <dir>     run the lint and structural steps on a fixture exchange app (used by the harness tests)
//   pnpm check --report <file>     also write a JSON report (used by the Claude Code Stop hook)
import { spawn } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";
import { ESLint } from "eslint";
import { architectureConfig } from "../tooling/architecture/config.ts";
import { repoRoot } from "../tooling/architecture/model.ts";
import { checkStructure } from "../tooling/structure/check-structure.ts";

interface StepResult {
  readonly name: string;
  readonly ok: boolean;
  readonly output: string;
}

interface Step {
  readonly name: string;
  readonly run: () => Promise<{ ok: boolean; output: string }>;
  /** Printed when the step fails: what to do about it. */
  readonly remediation: string;
}

const require = createRequire(import.meta.url);
process.chdir(repoRoot);

function runNode(script: string, args: readonly string[]): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: repoRoot,
      env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
    });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.on("close", (code) => resolve({ ok: code === 0, output }));
  });
}

function tsconfigProjects(): string[] {
  const projects = ["."];
  for (const group of ["apps", "packages"]) {
    if (!existsSync(group)) continue;
    for (const name of readdirSync(group).sort()) {
      if (existsSync(path.join(group, name, "tsconfig.json"))) projects.push(`${group}/${name}`);
    }
  }
  return projects;
}

async function typecheck(): Promise<{ ok: boolean; output: string }> {
  const tsc = require.resolve("typescript/bin/tsc");
  const results = await Promise.all(
    tsconfigProjects().map(async (project) => ({ project, ...(await runNode(tsc, ["--noEmit", "--pretty", "false", "-p", project])) })),
  );
  return {
    ok: results.every((r) => r.ok),
    output: results
      .filter((r) => !r.ok)
      .map((r) => `tsc -p ${r.project}:\n${r.output.trim()}`)
      .join("\n\n"),
  };
}

async function lint(fixture?: string): Promise<{ ok: boolean; output: string }> {
  const eslint =
    fixture === undefined
      ? new ESLint({ cwd: repoRoot, errorOnUnmatchedPattern: false })
      : new ESLint({
          cwd: repoRoot,
          overrideConfigFile: true,
          overrideConfig: architectureConfig(path.join(path.relative(repoRoot, fixture), "src")),
        });
  const results = await eslint.lintFiles([fixture === undefined ? "." : path.join(fixture, "src")]);
  const problems = results.reduce((n, r) => n + r.errorCount + r.warningCount, 0);
  const formatter = await eslint.loadFormatter("stylish");
  return { ok: problems === 0, output: problems === 0 ? "" : String(await formatter.format(results)).trim() };
}

async function structure(appRoot: string): Promise<{ ok: boolean; output: string }> {
  const problems = checkStructure(appRoot);
  return { ok: problems.length === 0, output: problems.map((p) => `${p.path}\n  ${p.message}`).join("\n\n") };
}

async function test(): Promise<{ ok: boolean; output: string }> {
  const vitest = path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs");
  return runNode(vitest, ["run"]);
}

const { values } = parseArgs({
  options: { fixture: { type: "string" }, report: { type: "string" } },
});
const fixture = values.fixture === undefined ? undefined : path.resolve(values.fixture);

const lintRemediation =
  "Each lint message above says what to change, and why. Fix the code, not the rule: never add `eslint-disable` comments, and never loosen `eslint.config.ts`, the architecture lints in `tooling/architecture/`, or the domain graph in ARCHITECTURE.md to make a check pass. If a rule is truly wrong, stop and say so in your report instead.";
const steps: Step[] =
  fixture === undefined
    ? [
        {
          name: "typecheck",
          run: typecheck,
          remediation:
            "Fix each type error above in the named file. Never silence one with `any`, `@ts-ignore`, `@ts-expect-error` or a non-null `!` unless you can say why the value cannot be null.",
        },
        { name: "lint", run: () => lint(), remediation: lintRemediation },
        {
          name: "structure",
          run: () => structure(path.join(repoRoot, "apps/exchange")),
          remediation: "Each structural problem above names the folder and the change that fixes it. See ARCHITECTURE.md for the agreed shape.",
        },
        {
          name: "test",
          run: test,
          remediation:
            "Fix the code under test so that the failing tests above pass. Change a test only when the behaviour it asserts is wrong, and say so in the commit message.",
        },
      ]
    : [
        { name: "lint", run: () => lint(fixture), remediation: lintRemediation },
        { name: "structure", run: () => structure(fixture), remediation: "See the structural problems above." },
      ];

const results: StepResult[] = [];
for (const step of steps) {
  const started = performance.now();
  const { ok, output } = await step.run();
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`check: ${step.name} ${ok ? "passed" : "FAILED"} (${seconds}s)`);
  if (!ok) console.log(`\n${output}\n`);
  results.push({ name: step.name, ok, output });
}

const failed = steps.filter((_, i) => results[i]?.ok === false);
if (failed.length === 0) {
  console.log("\ncheck passed");
} else {
  console.log(`\ncheck FAILED: ${failed.map((s) => s.name).join(", ")}\n\nHow to fix:`);
  for (const step of failed) console.log(`- ${step.name}: ${step.remediation}`);
}
if (values.report !== undefined) {
  writeFileSync(values.report, JSON.stringify({ ok: failed.length === 0, steps: results }, null, 2));
}
process.exitCode = failed.length === 0 ? 0 : 1;
