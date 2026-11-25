import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import { architectureConfig } from "./tooling/architecture/config.ts";

export default defineConfig(
  {
    // Fixtures break the architecture rules on purpose; the check command lints them separately in fixture mode.
    ignores: ["**/node_modules/**", "**/dist/**", "coverage/**", "tooling/fixtures/**"],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  architectureConfig("apps/exchange/src"),
);
