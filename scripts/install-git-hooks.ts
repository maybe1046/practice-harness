// Run by pnpm's `prepare` lifecycle on every install: points git at the hooks kept in `.githooks/`,
// so every clone blocks direct commits to `main`.
import { execFileSync } from "node:child_process";

try {
  execFileSync("git", ["rev-parse", "--git-dir"], { stdio: "ignore" });
} catch {
  // Not a git checkout (e.g. an unpacked tarball): nothing to install.
  process.exit(0);
}
execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "inherit" });
