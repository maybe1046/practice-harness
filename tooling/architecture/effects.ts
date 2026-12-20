// Finds side effects in a file: uses of global clocks, randomness, timers, network, logging and environment,
// and imports of modules that provide them. Shared by the Providers and Determinism rules.
import ts from "typescript";

export type Effect = "clock" | "randomness" | "timer" | "network" | "logging" | "environment" | "file I/O";

export interface Found {
  readonly node: ts.Node;
  readonly effect: Effect;
  /** What the code used, for the message, e.g. `Date.now()` or `node:fs`. */
  readonly what: string;
}

const moduleEffects: ReadonlyMap<string, Effect> = new Map<string, Effect>([
  ...["pino", "winston", "bunyan", "debug", "loglevel", "consola", "log4js", "console"].map((m) => [m, "logging"] as const),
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
function memberName(node: ts.Node): string | undefined {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.expression === node) return parent.name.text;
  if (ts.isElementAccessExpression(parent) && parent.expression === node && ts.isStringLiteralLike(parent.argumentExpression)) {
    return parent.argumentExpression.text;
  }
  return undefined;
}

const globalObjects = new Set(["globalThis", "window", "self", "global"]);

/** `globalThis.Date` is `Date`: returns the node standing for the global and the global's name. */
function unwrapGlobalObject(identifier: ts.Identifier): { node: ts.Node; name: string } {
  if (globalObjects.has(identifier.text)) {
    const name = memberName(identifier);
    if (name !== undefined) return { node: identifier.parent, name };
  }
  return { node: identifier, name: identifier.text };
}

const processEffects: ReadonlyMap<string, Effect> = new Map<string, Effect>([
  ["hrtime", "clock"],
  ["uptime", "clock"],
  ["nextTick", "timer"],
  ["stdout", "logging"],
  ["stderr", "logging"],
  ["env", "environment"],
]);

function classify(identifier: ts.Identifier): Found | undefined {
  const { node, name } = unwrapGlobalObject(identifier);
  const member = memberName(node);
  const parent = node.parent;
  switch (name) {
    case "Date": {
      if (member === "now") return { node: identifier, effect: "clock", what: "Date.now()" };
      if (ts.isNewExpression(parent) && parent.expression === node) {
        return (parent.arguments?.length ?? 0) === 0 ? { node: identifier, effect: "clock", what: "new Date()" } : undefined;
      }
      if (ts.isCallExpression(parent) && parent.expression === node) {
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
      if (member === undefined) return { node: identifier, effect: "environment", what: "process" };
      const effect = processEffects.get(member);
      return effect === undefined ? undefined : { node: identifier, effect, what: `process.${member}` };
    }
    default:
      return undefined;
  }
}

/** True when `identifier` is read as a value: not a declared name, a property name, or part of a type. */
function isValueReference(identifier: ts.Identifier): boolean {
  const parent = identifier.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === identifier) return false;
  if ((ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent) || ts.isPropertySignature(parent)) && parent.name === identifier) {
    return false;
  }
  if (ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent)) {
    return false;
  }
  if ((ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isFunctionDeclaration(parent) || ts.isBindingElement(parent)) && parent.name === identifier) {
    return false;
  }
  for (let node: ts.Node = parent; !ts.isSourceFile(node); node = node.parent) {
    if (ts.isExpressionWithTypeArguments(node)) {
      // `class A extends Date` uses the value; `interface A extends Date` and `implements Date` use only the type.
      const clause = node.parent;
      if (ts.isHeritageClause(clause) && !(ts.isClassLike(clause.parent) && clause.token === ts.SyntaxKind.ExtendsKeyword)) return false;
    } else if (ts.isTypeNode(node)) return false;
  }
  return true;
}

/**
 * True when the name resolves to a global (from the standard library or `@types/node`), not to a local. A global that
 * this program augments with `declare global` is still a global, so one library declaration is enough.
 */
function isGlobal(checker: ts.TypeChecker, identifier: ts.Identifier): boolean {
  const { parent } = identifier;
  // In `{ Date }`, the symbol at the name is the new property; the value it reads is a separate symbol.
  const symbol = ts.isShorthandPropertyAssignment(parent)
    ? checker.getShorthandAssignmentValueSymbol(parent)
    : checker.getSymbolAtLocation(identifier);
  const declarations = symbol?.declarations ?? [];
  return declarations.length === 0 || declarations.some((d) => d.getSourceFile().isDeclarationFile);
}

/** Every use of a global side-effecting API in the file. A local that shadows a global's name is not a global. */
export function findGlobalEffects(checker: ts.TypeChecker, file: ts.SourceFile): Found[] {
  const found: Found[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && isValueReference(node)) {
      const result = classify(node);
      if (result !== undefined && isGlobal(checker, node)) found.push(result);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

export interface ImportUse {
  readonly node: ts.Node;
  readonly specifier: string;
  /** `import type` / `export type`: erased at runtime, so it brings no behaviour. */
  readonly typeOnly: boolean;
}

/** Every static import, re-export, `import("…")` type, dynamic `import()` and `require()` with a literal path. */
export function findImports(file: ts.SourceFile): ImportUse[] {
  const imports: ImportUse[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const typeOnly =
        clause?.isTypeOnly === true ||
        (clause !== undefined &&
          clause.name === undefined &&
          bindings !== undefined &&
          ts.isNamedImports(bindings) &&
          bindings.elements.length > 0 &&
          bindings.elements.every((e) => e.isTypeOnly));
      imports.push({ node: node.moduleSpecifier, specifier: node.moduleSpecifier.text, typeOnly });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)) {
      imports.push({ node: node.moduleSpecifier, specifier: node.moduleSpecifier.text, typeOnly: node.isTypeOnly });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      imports.push({ node: node.argument.literal, specifier: node.argument.literal.text, typeOnly: true });
    } else if (ts.isCallExpression(node)) {
      const [first] = node.arguments;
      const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      if ((isImport || isRequire) && first !== undefined && ts.isStringLiteralLike(first)) {
        imports.push({ node: first, specifier: first.text, typeOnly: false });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return imports;
}
