import type { Diagram, DiagramNode } from '../model/types';

export const ALIAS_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Words that break at least one of the export targets (Structurizr DSL keywords, PlantUML/Mermaid keywords).
export const RESERVED_ALIASES = new Set(
  [
    'workspace', 'model', 'views', 'styles', 'person', 'softwaresystem', 'container', 'component', 'group',
    'deploymentenvironment', 'deploymentnode', 'infrastructurenode', 'softwaresysteminstance', 'containerinstance',
    'element', 'relationship', 'this', 'include', 'exclude', 'autolayout', 'animation', 'title', 'description',
    'technology', 'tags', 'tag', 'url', 'properties', 'perspectives', 'theme', 'themes', 'branding', 'terminology',
    'configuration', 'users', 'enterprise', 'systemlandscape', 'systemcontext', 'dynamic', 'deployment', 'filtered',
    'custom', 'image', 'healthcheck', 'instances', 'instanceof', 'archetypes', 'default', 'light', 'dark', 'scope',
    'visibility', 'end', 'node', 'rel', 'birel', 'boundary', 'system', 'as', 'left', 'right', 'up', 'down', 'top',
    'bottom', 'skinparam', 'legend', 'note', 'package', 'rectangle', 'database', 'queue', 'actor', 'class',
  ],
);

export function isReservedAlias(alias: string): boolean {
  return RESERVED_ALIASES.has(alias.toLowerCase());
}

const TYPE_PREFIX: Record<DiagramNode['type'], string> = {
  person: 'person',
  system: 'system',
  container: 'container',
  component: 'component',
  boundary: 'boundary',
  deploymentNode: 'node',
};

function fromName(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w !== '');
  if (words.length === 0) return '';
  const camel = words
    .map((w, i) => {
      if (i > 0) return w.charAt(0).toUpperCase() + w.slice(1);
      // Lower-case a leading acronym as a whole: "API" -> "api", "HTTPServer" -> "httpServer".
      const lowered = w.replace(/^[A-Z]+(?=[A-Z][a-z]|$)/, (acronym) => acronym.toLowerCase());
      return lowered.charAt(0).toLowerCase() + lowered.slice(1);
    })
    .join('');
  return camel.slice(0, 40);
}

/**
 * Identifiers for the exported code: the user's alias when it is usable, otherwise one made from the name
 * (or from the type when the name has no ASCII letters, e.g. Japanese names).
 */
export function buildAliases(d: Diagram): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set<string>();
  const take = (id: string, alias: string): void => {
    result.set(id, alias);
    used.add(alias.toLowerCase());
  };
  for (const n of d.nodes) {
    if (n.alias && ALIAS_PATTERN.test(n.alias) && !isReservedAlias(n.alias) && !used.has(n.alias.toLowerCase())) {
      take(n.id, n.alias);
    }
  }
  const counters = new Map<string, number>();
  for (const n of d.nodes) {
    if (result.has(n.id)) continue;
    let base = fromName(n.name);
    if (base === '' || /^[0-9]/.test(base)) base = TYPE_PREFIX[n.type] + (base ? `_${base}` : '');
    let candidate = base;
    let i = counters.get(base) ?? (base === TYPE_PREFIX[n.type] ? 1 : 0);
    if (i > 0) candidate = `${base}${i}`;
    while (used.has(candidate.toLowerCase()) || isReservedAlias(candidate)) {
      i += 1;
      candidate = `${base}${i}`;
    }
    counters.set(base, i);
    take(n.id, candidate);
  }
  return result;
}
