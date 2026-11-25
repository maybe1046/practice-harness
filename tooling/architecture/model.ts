// The architecture model the architecture check and structural tests enforce: domains, layers and the domain graph.
// The graph itself is read from ARCHITECTURE.md, its single home, so the doc and the check cannot drift.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const architectureDoc = path.join(repoRoot, "ARCHITECTURE.md");

/** The fixed layers, in dependency order: a layer may import only itself and the layers before it. */
export const layers = ["types", "config", "repo", "service", "runtime", "ui"] as const;
export type Layer = (typeof layers)[number];

export const protocolPackage = "@practice-harness/protocol";

export interface DomainGraph {
  /** Domain folder name → the domain folders it may import. */
  readonly allowed: ReadonlyMap<string, readonly string[]>;
  /** Domains that are API clients: they import no domain, only the protocol package (Bots). */
  readonly apiClients: ReadonlySet<string>;
}

const startMarker = "<!-- domain-graph:start -->";
const endMarker = "<!-- domain-graph:end -->";
const apiClientMarker = "(protocol package only)";
const noDepsMarker = "(nothing)";

/** Parses the domain graph block in ARCHITECTURE.md. Throws with a remediation message if it is malformed. */
export function parseDomainGraph(markdown: string): DomainGraph {
  const start = markdown.indexOf(startMarker);
  const end = markdown.indexOf(endMarker);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      `ARCHITECTURE.md must contain the domain graph between \`${startMarker}\` and \`${endMarker}\`. Restore that block; the architecture check reads the graph from it.`,
    );
  }
  const allowed = new Map<string, string[]>();
  const apiClients = new Set<string>();
  for (const raw of markdown.slice(start + startMarker.length, end).split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("```")) continue;
    const match = /^([a-z][a-z-]*)\s*->\s*(.+)$/.exec(line);
    if (match === null) {
      throw new Error(
        `ARCHITECTURE.md domain graph line \`${line}\` is malformed. Write it as \`<domain-folder> -> <domain-folder>, ...\`, \`-> ${noDepsMarker}\` or \`-> ${apiClientMarker}\`.`,
      );
    }
    const [, domain = "", rhs = ""] = match;
    const deps = rhs.trim();
    if (deps === apiClientMarker) {
      apiClients.add(domain);
      allowed.set(domain, []);
    } else if (deps === noDepsMarker) {
      allowed.set(domain, []);
    } else {
      allowed.set(
        domain,
        deps.split(",").map((dep) => dep.trim()),
      );
    }
  }
  return { allowed, apiClients };
}

export function loadDomainGraph(): DomainGraph {
  return parseDomainGraph(readFileSync(architectureDoc, "utf8"));
}

/** Where a file sits in the exchange app's architecture. */
export type Location =
  | { readonly kind: "domain"; readonly domain: string; readonly part: Layer | "entry" | "unknown" }
  | { readonly kind: "providers" }
  | { readonly kind: "engine" }
  | { readonly kind: "app" }
  | { readonly kind: "outside" };

/** Classifies an absolute path (with or without extension) relative to the exchange app's `src/`. */
export function locate(srcRoot: string, absolutePath: string): Location {
  const relative = path.relative(srcRoot, absolutePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return { kind: "outside" };
  const segments = relative.split(path.sep);
  const [top, domain, part] = segments;
  if (top === "providers") return { kind: "providers" };
  if (top === "engine") return { kind: "engine" };
  if (top !== "domains" || domain === undefined) return { kind: "app" };
  if (segments.length === 2) {
    // `domains/<d>` itself: a directory import, which resolves to the entry file.
    return { kind: "domain", domain, part: "entry" };
  }
  if (segments.length === 3 && part !== undefined && /^index(\.ts|\.js)?$/.test(part)) {
    return { kind: "domain", domain, part: "entry" };
  }
  if (part !== undefined && (layers as readonly string[]).includes(part)) {
    return { kind: "domain", domain, part: part as Layer };
  }
  return { kind: "domain", domain, part: "unknown" };
}

/** Where an import specifier written in `fromFile` points. */
export type Target =
  | { readonly kind: "local"; readonly location: Location }
  | { readonly kind: "protocol" }
  | { readonly kind: "package"; readonly name: string };

export function resolveImport(srcRoot: string, fromFile: string, specifier: string): Target {
  if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
    return { kind: "local", location: locate(srcRoot, path.resolve(path.dirname(fromFile), specifier)) };
  }
  if (specifier === protocolPackage || specifier.startsWith(`${protocolPackage}/`)) return { kind: "protocol" };
  return { kind: "package", name: specifier.replace(/^node:/, "") };
}

export function describeAllowed(deps: readonly string[]): string {
  return deps.length === 0 ? "no other domain" : deps.map((d) => `\`${d}\``).join(", ");
}
