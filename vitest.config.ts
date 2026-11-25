import { defineConfig } from "vitest/config";

// One Vitest run covers every package plus the harness's own tests in `tooling/`.
export default defineConfig({
  test: {
    projects: ["apps/*", "packages/*", "tooling"],
  },
});
