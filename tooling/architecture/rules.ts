// The exchange app's architecture lints. Each message is an instruction an agent can act on,
// and cites the ARCHITECTURE.md section or ADR it enforces.
import path from "node:path";
import { ESLintUtils, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import { findGlobalEffects, importVisitors, moduleEffect, type Effect } from "./effects.ts";
import { describeAllowed, layers, loadDomainGraph, locate, protocolPackage, resolveImport, type Layer } from "./model.ts";

export interface RuleOptions {
  /** Absolute path of the exchange app's `src/` directory. */
  readonly srcRoot: string;
}

const createRule = ESLintUtils.RuleCreator.withoutDocs;
const optionsSchema = [
  {
    type: "object" as const,
    properties: { srcRoot: { type: "string" as const } },
    required: ["srcRoot"],
    additionalProperties: false,
  },
];
const defaultOptions: [RuleOptions] = [{ srcRoot: "" }];

const graph = loadDomainGraph();

function here(context: Readonly<TSESLint.RuleContext<string, readonly unknown[]>>, srcRoot: string) {
  return locate(srcRoot, context.physicalFilename);
}

function rel(srcRoot: string, file: string): string {
  return path.relative(srcRoot, file).split(path.sep).join("/");
}

const layerOrder = (layer: Layer): number => layers.indexOf(layer);

export const layerDirection = createRule<[RuleOptions], "backward" | "ownEntry">({
  meta: {
    type: "problem",
    docs: { description: "Within a domain, a layer may import only itself and the layers before it." },
    schema: optionsSchema,
    messages: {
      backward:
        "The `{{from}}` layer of `{{domain}}` imports its `{{to}}` layer, which is backward along Types → Config → Repo → Service → Runtime → UI. A layer may import only itself and the layers before it ({{allowed}}). Move the code you need into the `{{from}}` layer or an earlier one, or move this file to the `{{to}}` layer or a later one. See ARCHITECTURE.md, Layers.",
      ownEntry:
        "This file imports its own domain's public entry `domains/{{domain}}/index.ts`, which re-exports every layer and so goes backward. Import the layer file you need directly. The entry file is only for other domains and the engine. See ARCHITECTURE.md, Layers.",
    },
  },
  defaultOptions,
  create(context, [{ srcRoot }]) {
    const self = here(context, srcRoot);
    if (self.kind !== "domain" || self.part === "unknown" || self.part === "entry") return {};
    const fromLayer = self.part;
    return importVisitors(({ node, specifier }) => {
      const target = resolveImport(srcRoot, context.physicalFilename, specifier);
      if (target.kind !== "local" || target.location.kind !== "domain" || target.location.domain !== self.domain) {
        return;
      }
      const toPart = target.location.part;
      if (toPart === "entry") {
        context.report({ node, messageId: "ownEntry", data: { domain: self.domain } });
        return;
      }
      if (toPart === "unknown" || layerOrder(toPart) <= layerOrder(fromLayer)) return;
      context.report({
        node,
        messageId: "backward",
        data: {
          domain: self.domain,
          from: fromLayer,
          to: toPart,
          allowed: layers.slice(0, layerOrder(fromLayer) + 1).join(", "),
        },
      });
    });
  },
});

export const domainGraph = createRule<
  [RuleOptions],
  "notAllowed" | "pastEntry" | "importsEngine" | "botsImportDomain" | "outsideDomains" | "providersImport"
>({
  meta: {
    type: "problem",
    docs: { description: "Domains import each other only through public entry files, along the declared graph." },
    schema: optionsSchema,
    messages: {
      notAllowed:
        "Domain `{{from}}` may not import domain `{{to}}`. The domain graph in ARCHITECTURE.md lets `{{from}}` import {{allowed}}. Move the shared code into a domain `{{from}}` may import, or have the engine pass the value in. Do not add an edge to the graph just to make this pass: edges are design decisions, and the graph must stay acyclic. See ARCHITECTURE.md, Domain graph.",
      pastEntry:
        "This imports `{{path}}` from inside domain `{{to}}`. Other domains and the engine may import a domain only through its public entry file. Import from `domains/{{to}}/index.ts`, and export what you need from there if it is missing. See ARCHITECTURE.md, Domain graph.",
      importsEngine:
        "Domain code may not import the engine. The engine is the composition root: it imports the domains, never the reverse. Take what you need as a parameter or an event instead. See ARCHITECTURE.md, Engine.",
      botsImportDomain:
        "Bots may not import exchange code (`{{path}}`). Bots are API clients, exactly like the trading UI: they talk to the exchange only through the protocol package's API (`" +
        protocolPackage +
        "`), so their orders enter the event log as ordinary events and their randomness and timers never reach the engine. Use the API request and response shapes from `" +
        protocolPackage +
        "`. See ARCHITECTURE.md, Bots.",
      outsideDomains:
        "Domain code may import only its own files, the domains the graph allows (through their `index.ts`), Providers, and packages. `{{path}}` is none of these, and importing it would let code reach around the domain graph. Move the shared code into a domain both sides may import, or have the engine pass it in. See ARCHITECTURE.md, Domain graph.",
      providersImport:
        "Providers may not import exchange code (`{{path}}`). Domains, Bots and the engine all import Providers, so exchange code reached from here would get around the domain graph. Keep Providers to wrapping the real clock, randomness, logging and network APIs. See ARCHITECTURE.md, Providers.",
    },
  },
  defaultOptions,
  create(context, [{ srcRoot }]) {
    const self = here(context, srcRoot);
    if (self.kind === "outside") return {};
    const file = context.physicalFilename;
    return importVisitors(({ node, specifier }) => {
      const target = resolveImport(srcRoot, file, specifier);
      if (target.kind !== "local") return;
      const to = target.location;
      const targetPath = rel(srcRoot, path.resolve(path.dirname(file), specifier));
      if (self.kind === "providers") {
        if (to.kind !== "providers") context.report({ node, messageId: "providersImport", data: { path: targetPath } });
        return;
      }
      if (self.kind === "domain" && graph.apiClients.has(self.domain)) {
        const ownCode = to.kind === "domain" && to.domain === self.domain;
        if (!ownCode && to.kind !== "providers") {
          context.report({ node, messageId: "botsImportDomain", data: { path: targetPath } });
        }
        return;
      }
      if (self.kind === "domain" && to.kind === "engine") {
        context.report({ node, messageId: "importsEngine" });
        return;
      }
      if (self.kind === "domain" && (to.kind === "app" || to.kind === "outside")) {
        context.report({ node, messageId: "outsideDomains", data: { path: targetPath } });
        return;
      }
      if (to.kind !== "domain") return;
      if (self.kind === "domain" && to.domain === self.domain) return;
      if (to.part !== "entry") {
        context.report({ node, messageId: "pastEntry", data: { path: targetPath, to: to.domain } });
        return;
      }
      if (self.kind !== "domain") return;
      const allowed = graph.allowed.get(self.domain) ?? [];
      if (!allowed.includes(to.domain)) {
        context.report({
          node,
          messageId: "notAllowed",
          data: { from: self.domain, to: to.domain, allowed: describeAllowed(allowed) },
        });
      }
    });
  },
});

const providerFor: Record<Exclude<Effect, "environment" | "file I/O">, string> = {
  clock: "the clock Provider",
  timer: "the clock Provider (its timers)",
  randomness: "the randomness Provider",
  network: "the reference-exchange Provider",
  logging: "the logger Provider",
};

const concernName: Record<Exclude<Effect, "environment" | "file I/O">, string> = {
  clock: "the clock",
  timer: "the clock's timers",
  randomness: "randomness",
  network: "the network",
  logging: "logging",
};

/** Modules that serve connections. App-level code may use them to serve the API. */
const serverModules = new Set(["http", "https", "http2", "net", "tls", "ws"]);

export const providersOnly = createRule<[RuleOptions], "bypass">({
  meta: {
    type: "problem",
    docs: { description: "Logging, the clock, randomness and the reference-exchange connection come only through Providers." },
    schema: optionsSchema,
    messages: {
      bypass:
        "`{{what}}` reaches {{concern}} directly. Cross-cutting concerns (logging, the clock, randomness, the reference-exchange connection) are reachable only through Providers (`src/providers/`), so there is one way in for each and tests and replay can substitute them. Take {{provider}} as a parameter from the Providers interface instead. See ARCHITECTURE.md, Providers.",
    },
  },
  defaultOptions,
  create(context, [{ srcRoot }]) {
    const self = here(context, srcRoot);
    // Service-layer files get the stricter determinism rule instead; Providers themselves wrap the real APIs.
    if (self.kind === "outside" || self.kind === "providers") return {};
    if (self.kind === "domain" && self.part === "service") return {};
    const report = (node: TSESTree.Node, effect: Effect, what: string) => {
      if (effect === "environment" || effect === "file I/O") return;
      // App-level code (such as the API) may serve HTTP; only the reference-exchange connection is a Provider.
      if (self.kind === "app" && effect === "network" && serverModules.has(what.replace(/^node:/, ""))) return;
      context.report({ node, messageId: "bypass", data: { what, concern: concernName[effect], provider: providerFor[effect] } });
    };
    return {
      ...importVisitors(({ node, specifier, typeOnly }) => {
        const effect = moduleEffect(specifier);
        if (effect !== undefined && !typeOnly) report(node, effect, specifier);
      }),
      "Program:exit"() {
        for (const found of findGlobalEffects(context)) report(found.node, found.effect, found.what);
      },
    };
  },
});

export const determinism = createRule<[RuleOptions], "effect" | "providers">({
  meta: {
    type: "problem",
    docs: { description: "Service-layer code is deterministic: no clock, randomness, timers, network or file I/O (ADR-0003)." },
    schema: optionsSchema,
    messages: {
      effect:
        "Service-layer code uses `{{what}}` ({{effect}}). The Service layer must be deterministic so that replaying the event log rebuilds the same state (ADR-0003). {{fix}} See ARCHITECTURE.md, Determinism.",
      providers:
        "Service-layer code imports a Provider value. Providers are side effects, and the Service layer must be deterministic (ADR-0003). Let the Runtime layer call the Provider and pass the result into the Service as an event field or an argument. `import type` from Providers is fine. See ARCHITECTURE.md, Determinism.",
    },
  },
  defaultOptions,
  create(context, [{ srcRoot }]) {
    const self = here(context, srcRoot);
    if (self.kind !== "domain" || self.part !== "service") return {};
    const fixes: Record<Effect, string> = {
      clock: "Time must arrive as an event: read it from the event's timestamp field, which the Runtime layer sets from the clock Provider.",
      timer: "Timers belong in the Runtime layer, which turns each tick into an event through the clock Provider. Handle that event here instead.",
      randomness: "Randomness must arrive as an event or an argument, generated by the Runtime layer through the randomness Provider.",
      network: "Network calls belong in the Runtime layer, through the reference-exchange Provider. Take the response here as an event.",
      logging: "Do not log from the Service layer. Return the outcome, and let the Runtime layer log it through the logger Provider.",
      environment: "Configuration belongs in the Config layer. Take the value as an argument.",
      "file I/O": "Reading and writing the event log and read models belongs in the Repo layer, called from the Runtime layer. Take the data here as an argument.",
    };
    const report = (node: TSESTree.Node, effect: Effect, what: string) =>
      context.report({ node, messageId: "effect", data: { what, effect, fix: fixes[effect] } });
    return {
      ...importVisitors(({ node, specifier, typeOnly }) => {
        if (typeOnly) return;
        const effect = moduleEffect(specifier);
        if (effect !== undefined) {
          report(node, effect, specifier);
          return;
        }
        const target = resolveImport(srcRoot, context.physicalFilename, specifier);
        if (target.kind === "local" && target.location.kind === "providers") {
          context.report({ node, messageId: "providers" });
        }
      }),
      "Program:exit"() {
        for (const found of findGlobalEffects(context)) report(found.node, found.effect, found.what);
      },
    };
  },
});

export const integerMoney = createRule<[RuleOptions], "number">({
  meta: {
    type: "problem",
    docs: { description: "No JavaScript `number` in a domain's Types layer (ADR-0002, ADR-0004)." },
    schema: optionsSchema,
    messages: {
      number:
        "`{{what}}` in the Types layer of `{{domain}}`. Every domain type is a `bigint`, whatever the field is called: prices and sizes are whole ticks and lots (ADR-0002), money is whole micro-USDC (ADR-0004), counts are whole numbers, and rates and ratios (funding rates, margin ratios, leverage) are fixed-point integers. Use `bigint` (literals as `1n`). Converting to and from decimals belongs only at the API and UI boundary. See ARCHITECTURE.md, Integer money.",
    },
  },
  defaultOptions,
  create(context, [{ srcRoot }]) {
    const self = here(context, srcRoot);
    if (self.kind !== "domain" || self.part !== "types") return {};
    const report = (node: TSESTree.Node, what: string) =>
      context.report({ node, messageId: "number", data: { what, domain: self.domain } });
    return {
      TSNumberKeyword(node) {
        report(node, "number");
      },
      TSTypeReference(node) {
        if (node.typeName.type === "Identifier" && node.typeName.name === "Number") report(node, "Number");
      },
      Literal(node) {
        // `Tuple[0]` names an element's type; the index is not a value of the domain.
        const isTupleIndex =
          node.parent.type === "TSLiteralType" &&
          node.parent.parent.type === "TSIndexedAccessType" &&
          node.parent.parent.indexType === node.parent;
        if (typeof node.value === "number" && !isTupleIndex) report(node, `${node.raw} (a number literal)`);
      },
      Identifier(node) {
        if (
          ["Number", "parseFloat", "parseInt"].includes(node.name) &&
          node.parent.type !== "TSTypeReference" &&
          !(node.parent.type === "MemberExpression" && node.parent.property === node)
        ) {
          report(node, node.name);
        }
      },
    };
  },
});

export const rules = {
  "layer-direction": layerDirection,
  "domain-graph": domainGraph,
  "providers-only": providersOnly,
  determinism,
  "integer-money": integerMoney,
};
