// ESLint flat-config entries that apply the architecture lints to one exchange app `src/` directory.
// Used by eslint.config.ts for the real app and by the check command's fixture mode.
import path from "node:path";
import type { Linter } from "eslint";
import tseslint from "typescript-eslint";
import { repoRoot } from "./model.ts";
import { rules } from "./rules.ts";

export const architecturePlugin = { meta: { name: "architecture" }, rules };

/** `srcDir` is the exchange app's `src/`, relative to the repo root (where ESLint runs). */
export function architectureConfig(srcDir: string): Linter.Config[] {
  const options = [{ srcRoot: path.resolve(repoRoot, srcDir) }];
  return [
    {
      name: "architecture",
      files: [`${srcDir.split(path.sep).join("/")}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}`],
      languageOptions: { parser: tseslint.parser as Linter.Parser, sourceType: "module" },
      plugins: { architecture: architecturePlugin as never },
      rules: Object.fromEntries(Object.keys(rules).map((name) => [`architecture/${name}`, ["error", ...options]])),
    },
  ];
}
