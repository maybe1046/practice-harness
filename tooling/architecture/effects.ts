// Finds side effects in a file: uses of global clocks, randomness, timers, network, logging and
// environment, and imports of modules that provide them. Shared by the Providers and determinism lints.
import type { TSESLint, TSESTree } from "@typescript-eslint/utils";

export type Effect = "clock" | "randomness" | "timer" | "network" | "logging" | "environment" | "file I/O";

export interface Found {
  readonly node: TSESTree.Node;
  readonly effect: Effect;
  /** What the code used, for the message, e.g. `Date.now()` or `node:fs`. */
  readonly what: string;
}

const moduleEffects: ReadonlyMap<string, Effect> = new Map<string, Effect>([
  ...["pino", "winston", "bunyan", "debug", "loglevel", "consola", "log4js"].map((m) => [m, "logging"] as const),
  ...["crypto", "uuid", "nanoid"].map((m) => [m, "randomness"] as const),
  ...["timers", "timers/promises"].map((m) => [m, "timer"] as const),
  ...["perf_hooks"].map((m) => [m, "clock"] as const),
  ...["process"].map((m) => [m, "environment"] as const),
  ...["undici", "axios", "node-fetch", "got", "ky", "ws", "http", "https", "http2", "net", "tls", "dgram", "dns"].map(
    (m) => [m, "network"] as const,
  ),
  ...["fs", "fs/promises", "sqlite", "better-sqlite3", "child_process", "worker_threads", "os", "readline"].map(
    (m) => [m, "file I/O"] as const,
  ),
]);

/** The effect a module import brings, if any. Accepts bare and `node:`-prefixed builtins and subpaths. */
export function moduleEffect(specifier: string): Effect | undefined {
  const name = specifier.replace(/^node:/, "");
  return moduleEffects.get(name) ?? moduleEffects.get(name.split("/")[0] ?? name);
}

/** The property read from `node`, as in `node.name` or `node["name"]`. */
function memberName(node: TSESTree.Node): string | undefined {
  const parent = node.parent;
  if (parent?.type !== "MemberExpression" || parent.object !== node) return undefined;
  if (!parent.computed && parent.property.type === "Identifier") return parent.property.name;
  if (parent.property.type === "Literal" && typeof parent.property.value === "string") return parent.property.value;
  return undefined;
}

const globalObjects = new Set(["globalThis", "window", "self", "global"]);

/** `globalThis.Date` is `Date`: returns the node standing for the global and the global's name. */
function unwrapGlobalObject(identifier: TSESTree.Identifier): { node: TSESTree.Node; name: string } {
  if (globalObjects.has(identifier.name)) {
    const name = memberName(identifier);
    if (name !== undefined && identifier.parent !== undefined) return { node: identifier.parent, name };
  }
  return { node: identifier, name: identifier.name };
}

function classify(identifier: TSESTree.Identifier): Found | undefined {
  const { node, name } = unwrapGlobalObject(identifier);
  const member = memberName(node);
  const parent = node.parent;
  switch (name) {
    case "Date": {
      if (member === "now") return { node: identifier, effect: "clock", what: "Date.now()" };
      if (parent?.type === "NewExpression" && parent.callee === node) {
        return parent.arguments.length === 0 ? { node: identifier, effect: "clock", what: "new Date()" } : undefined;
      }
      if (parent?.type === "CallExpression" && parent.callee === node) {
        return { node: identifier, effect: "clock", what: "Date()" };
      }
      // `Date.UTC(...)` and `Date.parse(...)` are pure; any other use (such as `const D = Date`) can reach the clock.
      if (member === "UTC" || member === "parse") return undefined;
      return { node: identifier, effect: "clock", what: member === undefined ? "Date" : `Date.${member}` };
    }
    case "Math":
      if (member === "random") return { node: identifier, effect: "randomness", what: "Math.random()" };
      // A bare `Math` (such as `const M = Math`) can reach `Math.random()` under another name.
      return member === undefined ? { node: identifier, effect: "randomness", what: "Math" } : undefined;
    case "performance":
      return { node: identifier, effect: "clock", what: "performance" };
    case "crypto":
      return { node: identifier, effect: "randomness", what: member === undefined ? "crypto" : `crypto.${member}` };
    case "setTimeout":
    case "setInterval":
    case "setImmediate":
    case "queueMicrotask":
      return { node: identifier, effect: "timer", what: `${name}()` };
    case "fetch":
    case "WebSocket":
    case "XMLHttpRequest":
    case "EventSource":
      return { node: identifier, effect: "network", what: name };
    case "console":
      return { node: identifier, effect: "logging", what: member === undefined ? "console" : `console.${member}` };
    case "process": {
      if (member === "hrtime") return { node: identifier, effect: "clock", what: "process.hrtime" };
      if (member === "env") return { node: identifier, effect: "environment", what: "process.env" };
      return undefined;
    }
    default:
      return undefined;
  }
}

/** Every use of a global side-effecting API in the file (shadowed names are not globals and are skipped). */
export function findGlobalEffects(context: Readonly<TSESLint.RuleContext<string, readonly unknown[]>>): Found[] {
  const globalScope = context.sourceCode.scopeManager?.globalScope;
  if (globalScope == null) return [];
  const references = [
    ...globalScope.through,
    ...globalScope.variables.filter((v) => v.defs.length === 0).flatMap((v) => v.references),
  ];
  const found: Found[] = [];
  for (const reference of references) {
    if (!reference.isValueReference) continue;
    const result = classify(reference.identifier as TSESTree.Identifier);
    if (result !== undefined) found.push(result);
  }
  return found;
}

export interface ImportUse {
  readonly node: TSESTree.Node;
  readonly specifier: string;
  /** `import type` / `export type`: erased at runtime, so it brings no behaviour. */
  readonly typeOnly: boolean;
}

/** Calls `onImport` for every static import, re-export, dynamic `import()` and `require()` with a literal path. */
export function importVisitors(onImport: (use: ImportUse) => void): TSESLint.RuleListener {
  return {
    ImportDeclaration(node) {
      const typeOnly =
        node.importKind === "type" ||
        (node.specifiers.length > 0 &&
          node.specifiers.every((s) => s.type === "ImportSpecifier" && s.importKind === "type"));
      onImport({ node: node.source, specifier: node.source.value, typeOnly });
    },
    ExportNamedDeclaration(node) {
      if (node.source !== null) {
        onImport({ node: node.source, specifier: node.source.value, typeOnly: node.exportKind === "type" });
      }
    },
    ExportAllDeclaration(node) {
      onImport({ node: node.source, specifier: node.source.value, typeOnly: node.exportKind === "type" });
    },
    ImportExpression(node) {
      if (node.source.type === "Literal" && typeof node.source.value === "string") {
        onImport({ node: node.source, specifier: node.source.value, typeOnly: false });
      }
    },
    CallExpression(node) {
      const [first] = node.arguments;
      if (
        node.callee.type === "Identifier" &&
        node.callee.name === "require" &&
        first?.type === "Literal" &&
        typeof first.value === "string"
      ) {
        onImport({ node: first, specifier: first.value, typeOnly: false });
      }
    },
  };
}
