import { dynamicIndexMap } from '../render/edges';
import { isGroup, type Diagram, type DiagramLevel, type DiagramNode, type Relationship } from '../model/types';
import { buildAliases } from './aliases';
import { layoutRows, layoutTree, type TreeNode } from './layoutOrder';

/** Mermaid and C4-PlantUML share the C4-PlantUML macro names; only quoting and the frame differ. */
export interface MacroDialect {
  quote: (text: string) => string;
  indent: string;
  comment: string;
  /** Mermaid cannot parse a boundary or deployment node block with nothing inside. */
  omitEmptyGroups: boolean;
}

function shapeSuffix(n: DiagramNode): string {
  if (n.shape === 'database') return 'Db';
  if (n.shape === 'queue') return 'Queue';
  return '';
}

function args(dialect: MacroDialect, values: string[], optional: string[]): string {
  // Optional arguments are positional: keep empty ones only when a later one is set.
  const trimmed = [...optional];
  while (trimmed.length > 0 && trimmed[trimmed.length - 1] === '') trimmed.pop();
  return [...values, ...trimmed.map((v) => dialect.quote(v))].join(', ');
}

export function elementStatement(n: DiagramNode, alias: string, dialect: MacroDialect): string {
  const ext = n.external ? '_Ext' : '';
  const name = dialect.quote(n.name);
  switch (n.type) {
    case 'person':
      return `Person${ext}(${args(dialect, [alias, name], [n.description])})`;
    case 'system':
      return `System${shapeSuffix(n)}${ext}(${args(dialect, [alias, name], [n.description])})`;
    case 'container':
      return `Container${shapeSuffix(n)}${ext}(${args(dialect, [alias, name], [n.technology, n.description])})`;
    case 'component':
      return `Component${shapeSuffix(n)}${ext}(${args(dialect, [alias, name], [n.technology, n.description])})`;
    case 'deploymentNode':
      return `Deployment_Node(${args(dialect, [alias, name], [n.technology, n.description])})`;
    case 'boundary':
      switch (n.boundaryKind) {
        case 'enterprise':
          return `Enterprise_Boundary(${alias}, ${name})`;
        case 'system':
          return `System_Boundary(${alias}, ${name})`;
        case 'container':
          return `Container_Boundary(${alias}, ${name})`;
        case 'generic':
          return `Boundary(${args(dialect, [alias, name], [n.technology])})`;
      }
  }
}

function hasElements(t: TreeNode): boolean {
  return !isGroup(t.node) || t.children.some(hasElements);
}

function collectIds(t: TreeNode, into: Set<string>): void {
  into.add(t.node.id);
  for (const child of t.children) collectIds(child, into);
}

/** `omitted` receives the ids that were left out (empty groups, when the dialect cannot draw them). */
export function treeStatements(
  tree: TreeNode[],
  aliases: Map<string, string>,
  dialect: MacroDialect,
  depth = 1,
  omitted: Set<string> = new Set(),
): string[] {
  const pad = dialect.indent.repeat(depth);
  const out: string[] = [];
  for (const item of tree) {
    const { node, children } = item;
    if (isGroup(node) && dialect.omitEmptyGroups && !hasElements(item)) {
      collectIds(item, omitted);
      out.push(`${pad}${dialect.comment} Left out: ${oneLine(node.name) || aliases.get(node.id)} has nothing inside, which Mermaid cannot draw`);
      continue;
    }
    const statement = elementStatement(node, aliases.get(node.id)!, dialect);
    if (isGroup(node)) {
      out.push(`${pad}${statement} {`, ...treeStatements(children, aliases, dialect, depth + 1, omitted), `${pad}}`);
    } else {
      out.push(`${pad}${statement}`);
      // Elements cannot contain anything; keep nested nodes (if any) next to them.
      out.push(...treeStatements(children, aliases, dialect, depth, omitted));
    }
  }
  return out;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function orderedRelationships(d: Diagram): Relationship[] {
  if (d.level !== 'dynamic') return d.relationships;
  const index = dynamicIndexMap(d);
  return [...d.relationships].sort((a, b) => index.get(a.id)! - index.get(b.id)!);
}

export function relationshipStatement(r: Relationship, aliases: Map<string, string>, dialect: MacroDialect): string {
  const macro = r.bidirectional ? 'BiRel' : 'Rel';
  const from = aliases.get(r.sourceId)!;
  const to = aliases.get(r.targetId)!;
  return `${macro}(${from}, ${to}, ${dialect.quote(r.description)}${r.technology ? `, ${dialect.quote(r.technology)}` : ''})`;
}

const MERMAID_HEADER: Record<DiagramLevel, string> = {
  context: 'C4Context',
  container: 'C4Container',
  component: 'C4Component',
  dynamic: 'C4Dynamic',
  deployment: 'C4Deployment',
};

export const mermaidDialect: MacroDialect = {
  // Mermaid has no escape for double quotes; line breaks are written as <br/>.
  quote: (text) => `"${text.replace(/"/g, "'").replace(/\r?\n/g, '<br/>')}"`,
  indent: '  ',
  comment: '%%',
  omitEmptyGroups: true,
};

function maxShapesPerRow(d: Diagram, omitted: ReadonlySet<string>): { shapes: number; boundaries: number } {
  const byParent = new Map<string | null, DiagramNode[]>();
  for (const n of d.nodes) {
    if (!omitted.has(n.id)) byParent.set(n.parentId, [...(byParent.get(n.parentId) ?? []), n]);
  }
  let shapes = 1;
  let boundaries = 1;
  for (const siblings of byParent.values()) {
    for (const row of layoutRows(siblings.filter((n) => !isGroup(n)))) shapes = Math.max(shapes, row.length);
    for (const row of layoutRows(siblings.filter(isGroup))) boundaries = Math.max(boundaries, row.length);
  }
  return { shapes: Math.min(shapes, 8), boundaries: Math.min(boundaries, 6) };
}

export function toMermaid(d: Diagram): string {
  const aliases = buildAliases(d);
  const lines = [MERMAID_HEADER[d.level]];
  // The title runs to the end of the line, and Mermaid's lexer stops it at "#" and ";".
  const title = oneLine(d.title).replace(/#/g, '＃').replace(/;/g, '；');
  if (title) lines.push(`${mermaidDialect.indent}title ${title}`);
  const omitted = new Set<string>();
  lines.push(...treeStatements(layoutTree(d), aliases, mermaidDialect, 1, omitted));
  const relationships = orderedRelationships(d);
  if (relationships.length > 0) lines.push('');
  for (const r of relationships) {
    const statement = relationshipStatement(r, aliases, mermaidDialect);
    const leftOut = omitted.has(r.sourceId) || omitted.has(r.targetId);
    lines.push(`${mermaidDialect.indent}${leftOut ? `${mermaidDialect.comment} Left out: ` : ''}${statement}`);
  }
  const perRow = maxShapesPerRow(d, omitted);
  // Mermaid's defaults are 4 shapes and 2 boundaries per row.
  if (perRow.shapes !== 4 || perRow.boundaries !== 2) {
    lines.push('', `${mermaidDialect.indent}UpdateLayoutConfig($c4ShapeInRow="${perRow.shapes}", $c4BoundaryInRow="${perRow.boundaries}")`);
  }
  return `${lines.join('\n')}\n`;
}
