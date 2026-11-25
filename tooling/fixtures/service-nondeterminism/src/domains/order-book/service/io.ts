import { readFileSync } from "node:fs";

export function loadBook(file: string): string {
  return readFileSync(file, "utf8");
}
