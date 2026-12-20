// Claude Code Stop hook: runs `pnpm check` when the agent finishes a turn and feeds failures back into the session.
//
// - Skips the check when the working tree is unchanged since the last passing run.
// - Feeds a failure back once (blocks the stop, with the check's output as the reason).
// - If the agent's next attempt ends with the same failure, lets the turn end with a report instead of looping.
//   It also stops after a few consecutive blocks even when the failures differ.
//
// Written in Node (no shell, no GNU tools) so it behaves the same on Linux, WSL, macOS and CI.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface HookInput {
  readonly stop_hook_active?: boolean;
}

interface State {
  /** Fingerprint of the working tree at the last passing check. */
  readonly lastPass?: string;
  /** Signature of the failure fed back on the previous stop. */
  readonly lastFailure?: string;
  /** Consecutive stops blocked in this chain of continuations. */
  readonly blocks?: number;
}

interface Report {
  readonly ok: boolean;
  readonly steps: readonly { readonly name: string; readonly ok: boolean; readonly output: string }[];
}

const maxConsecutiveBlocks = 3;
const maxReasonLength = 12_000;
// Computed here rather than imported from tooling/, so the hook still runs when tooling code is broken.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function git(args: readonly string[]): string {
  return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** Changes whenever HEAD, a tracked file, or an untracked (non-ignored) file changes. */
function fingerprint(): string {
  const hash = createHash("sha256");
  let head = "unborn";
  try {
    head = git(["rev-parse", "HEAD"]).trim();
  } catch {
    // No commits yet.
  }
  hash.update(head);
  hash.update(git(["status", "--porcelain=v1", "-z", "--untracked-files=all"]));
  if (head !== "unborn") hash.update(git(["diff", "HEAD", "--binary"]));
  for (const file of git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean)) {
    hash.update(file);
    try {
      hash.update(readFileSync(path.join(repoRoot, file)));
    } catch {
      // Deleted between listing and reading.
    }
  }
  return hash.digest("hex");
}

/** A failure's identity: the failing steps and their output, with timings removed. */
function signature(report: Report): string {
  const normalise = (text: string) =>
    text.replace(/\b\d{1,2}:\d{2}:\d{2}\b/g, "").replace(/\b\d+(\.\d+)?\s?(ms|s)\b/g, "");
  const failing = report.steps.filter((s) => !s.ok).map((s) => `${s.name}\n${normalise(s.output)}`);
  return createHash("sha256").update(failing.join("\n")).digest("hex");
}

const statePath = path.resolve(repoRoot, git(["rev-parse", "--git-path", "claude-check-state.json"]).trim());
const readState = (): State => {
  try {
    return JSON.parse(readFileSync(statePath, "utf8")) as State;
  } catch {
    return {};
  }
};
const writeState = (state: State) => writeFileSync(statePath, JSON.stringify(state));

function respond(output: { decision?: "block"; reason?: string; systemMessage?: string }): never {
  process.stdout.write(JSON.stringify(output));
  process.exit(0);
}

let input: HookInput = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}") as HookInput;
} catch {
  // No or malformed input: treat as a fresh stop.
}
const continuing = input.stop_hook_active === true;
const state = readState();
const treeFingerprint = fingerprint();
if (state.lastPass === treeFingerprint) process.exit(0);
/** The state to keep while the check fails: the last passing fingerprint, so an unchanged tree still skips. */
const keptPass: State = state.lastPass === undefined ? {} : { lastPass: state.lastPass };

if (!existsSync(path.join(repoRoot, "node_modules"))) {
  if (continuing) {
    respond({ systemMessage: "`pnpm check` cannot run: dependencies are not installed and the agent could not install them. Run `pnpm install`." });
  }
  respond({
    decision: "block",
    reason: "`pnpm check` cannot run: dependencies are not installed. Run `pnpm install`, then finish the turn again.",
  });
}

const dir = mkdtempSync(path.join(tmpdir(), "practice-harness-check-"));
const reportPath = path.join(dir, "report.json");
const checkRun = spawnSync(process.execPath, [path.join(repoRoot, "scripts/check.ts"), "--report", reportPath], {
  cwd: repoRoot,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
let report: Report;
try {
  report = JSON.parse(readFileSync(reportPath, "utf8")) as Report;
} catch {
  report = { ok: false, steps: [{ name: "check", ok: false, output: `${checkRun.stdout}\n${checkRun.stderr}` }] };
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (report.ok) {
  writeState({ lastPass: treeFingerprint });
  process.exit(0);
}

const failure = signature(report);
const failingSteps = report.steps.filter((s) => !s.ok).map((s) => s.name).join(", ");
const blocks = continuing ? (state.blocks ?? 0) : 0;
if (continuing && (state.lastFailure === failure || blocks >= maxConsecutiveBlocks)) {
  // Clear the failure so the next turn gets the feedback once again, rather than silently ending.
  writeState(keptPass);
  respond({
    systemMessage:
      state.lastFailure === failure
        ? `pnpm check still fails (${failingSteps}) with the same failure after one attempt to fix it, so the Stop hook is ending the turn instead of looping. Run \`pnpm check\` to see it.`
        : `pnpm check still fails (${failingSteps}) after ${blocks} attempts to fix it, so the Stop hook is ending the turn instead of looping. Run \`pnpm check\` to see it.`,
  });
}

writeState({ ...keptPass, lastFailure: failure, blocks: blocks + 1 });
let reason = `\`pnpm check\` failed (${failingSteps}). Fix it before finishing; if you cannot, say why in your reply.\n\n${checkRun.stdout.trim()}`;
if (reason.length > maxReasonLength) {
  reason = `${reason.slice(0, maxReasonLength)}\n\n[output truncated: run \`pnpm check\` to see all of it]`;
}
respond({ decision: "block", reason });
