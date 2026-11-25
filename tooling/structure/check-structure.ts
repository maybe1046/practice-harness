// Structural tests: every domain folder in the exchange app follows the agreed shape, and the domain graph
// in ARCHITECTURE.md is well formed and acyclic. Returns problems as remediation instructions.
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { layers, loadDomainGraph, type DomainGraph } from "../architecture/model.ts";

export interface Problem {
  readonly path: string;
  readonly message: string;
}

const allowedFiles = new Set(["index.ts", "README.md"]);

export function checkGraph(graph: DomainGraph): Problem[] {
  const problems: Problem[] = [];
  const where = "ARCHITECTURE.md";
  for (const [domain, deps] of graph.allowed) {
    for (const dep of deps) {
      if (!graph.allowed.has(dep)) {
        problems.push({
          path: where,
          message: `The domain graph says \`${domain}\` may import \`${dep}\`, which is not a domain in the graph. Fix the edge's spelling, or add \`${dep}\` as its own line.`,
        });
      }
      if (graph.apiClients.has(dep)) {
        problems.push({
          path: where,
          message: `The domain graph says \`${domain}\` may import \`${dep}\`, but \`${dep}\` is an API client and no domain may depend on it. Remove the edge.`,
        });
      }
    }
  }
  // Depth-first search for a cycle; the graph is tiny.
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (domain: string, trail: string[]): void => {
    if (done.has(domain)) return;
    if (visiting.has(domain)) {
      const cycle = [...trail.slice(trail.indexOf(domain)), domain].join(" → ");
      problems.push({
        path: where,
        message: `The domain graph has a cycle: ${cycle}. Domains must form an acyclic graph. Remove one edge, moving the shared code into the domain both sides may import.`,
      });
      return;
    }
    visiting.add(domain);
    for (const dep of graph.allowed.get(domain) ?? []) visit(dep, [...trail, domain]);
    visiting.delete(domain);
    done.add(domain);
  };
  for (const domain of graph.allowed.keys()) visit(domain, []);
  return problems;
}

/** Checks `<appRoot>/src/domains/*` against the agreed shape. `appRoot` is the exchange app (or a fixture). */
export function checkDomainFolders(appRoot: string, graph: DomainGraph): Problem[] {
  const domainsDir = path.join(appRoot, "src", "domains");
  const problems: Problem[] = [];
  const show = (p: string) => path.relative(process.cwd(), p).split(path.sep).join("/");
  if (!existsSync(domainsDir)) {
    return [
      {
        path: show(domainsDir),
        message: "The exchange app has no `src/domains/` folder. Create it; every domain lives there as `src/domains/<domain>/`.",
      },
    ];
  }
  const known = [...graph.allowed.keys()].map((d) => `\`${d}\``).join(", ");
  for (const entry of readdirSync(domainsDir).sort()) {
    const domainDir = path.join(domainsDir, entry);
    if (!statSync(domainDir).isDirectory()) {
      if (entry !== "README.md") {
        problems.push({
          path: show(domainDir),
          message: `\`src/domains/\` holds only domain folders. Move \`${entry}\` into the domain it belongs to, or to \`src/\` if it is not domain code.`,
        });
      }
      continue;
    }
    if (!graph.allowed.has(entry)) {
      problems.push({
        path: show(domainDir),
        message: `\`${entry}\` is not a domain in the ARCHITECTURE.md domain graph (${known}). Put this code in one of those domains. A new domain is a design decision: record it in ARCHITECTURE.md first, with an ADR if it is hard to reverse.`,
      });
      continue;
    }
    if (!existsSync(path.join(domainDir, "index.ts"))) {
      problems.push({
        path: show(domainDir),
        message: `Domain \`${entry}\` has no public entry file. Add \`src/domains/${entry}/index.ts\`, exporting what other domains and the engine may use.`,
      });
    }
    for (const child of readdirSync(domainDir).sort()) {
      const childPath = path.join(domainDir, child);
      if (statSync(childPath).isDirectory()) {
        if (!(layers as readonly string[]).includes(child)) {
          problems.push({
            path: show(childPath),
            message: `\`${child}/\` is not a layer. A domain folder holds only the layer folders ${layers.map((l) => `\`${l}/\``).join(", ")}, plus \`index.ts\`. Move these files into the layer they belong to.`,
          });
        }
      } else if (!allowedFiles.has(child)) {
        problems.push({
          path: show(childPath),
          message: `\`${child}\` sits directly in domain \`${entry}\`. Only \`index.ts\` (the public entry) and \`README.md\` go there. Move it into one of the layer folders ${layers.map((l) => `\`${l}/\``).join(", ")}.`,
        });
      }
    }
  }
  return problems;
}

export function checkStructure(appRoot: string): Problem[] {
  let graph: DomainGraph;
  try {
    graph = loadDomainGraph();
  } catch (error) {
    return [{ path: "ARCHITECTURE.md", message: (error as Error).message }];
  }
  return [...checkGraph(graph), ...checkDomainFolders(appRoot, graph)];
}
