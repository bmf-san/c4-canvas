import { t, type Lang } from '../i18n';
import { dynamicIndexMap } from '../render/edges';
import type { Diagram, DiagramNode } from '../model/types';
import { buildAliases } from './aliases';
import { sortByLayout } from './layoutOrder';

/*
 * Structurizr has a strict hierarchy (software system > container > component) and unique names per scope:
 * - a system boundary becomes the software system that owns the containers inside it,
 * - a container boundary becomes the container that owns the components inside it,
 * - enterprise and generic boundaries become groups,
 * - containers and components without an owner get a generated one,
 * - elements of the same kind and name in the same scope become one element
 *   (e.g. the same container drawn in two deployment nodes becomes two instances of one container).
 */

type ElementKind = 'person' | 'softwareSystem' | 'container' | 'component';
type Kind = ElementKind | 'group' | 'deploymentNode';

interface ModelElement {
  kind: ElementKind;
  identifier: string;
  name: string;
  description: string;
  technology: string;
  tags: string[];
  /** Identifier of the owning software system or container; '' at the top of the model. */
  owner: string;
  /** Ids of the group boundaries between the element and its owner, outermost first. */
  groups: string[];
  order: number;
  generated: boolean;
}

const INDENT = '    ';
const KIND_RANK: Record<ElementKind, number> = { person: 0, softwareSystem: 0, container: 1, component: 2 };

function q(text: string): string {
  // Structurizr only unescapes \" (and \n), so backslashes stay as they are; a backslash right before
  // the closing quote would escape it, so it gets a space after it.
  const value = text.replace(/\s*\r?\n\s*/g, ' ').replace(/"/g, '\\"');
  return `"${value.endsWith('\\') ? `${value} ` : value}"`;
}

/** Positional arguments: empty trailing ones are dropped, empty ones in the middle are kept as "". */
function positional(values: string[]): string {
  const trimmed = [...values];
  while (trimmed.length > 0 && trimmed[trimmed.length - 1] === '') trimmed.pop();
  return trimmed.map(q).join(' ');
}

function kindOf(n: DiagramNode): Kind {
  switch (n.type) {
    case 'person':
      return 'person';
    case 'system':
      return 'softwareSystem';
    case 'container':
      return 'container';
    case 'component':
      return 'component';
    case 'deploymentNode':
      return 'deploymentNode';
    case 'boundary':
      if (n.boundaryKind === 'system') return 'softwareSystem';
      if (n.boundaryKind === 'container') return 'container';
      return 'group';
  }
}

function tagsOf(n: DiagramNode): string[] {
  const tags: string[] = [];
  if (n.external) tags.push('External');
  if (n.type !== 'person' && n.type !== 'boundary' && n.shape === 'database') tags.push('Database');
  if (n.type !== 'person' && n.type !== 'boundary' && n.shape === 'queue') tags.push('Queue');
  return tags;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function toStructurizr(d: Diagram, lang: Lang): string {
  const aliases = buildAliases(d);
  const alias = (n: DiagramNode): string => aliases.get(n.id)!;
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const layoutIndex = new Map(sortByLayout(d.nodes).map((n, i) => [n.id, i]));
  const usedIdentifiers = new Set([...aliases.values()].map((a) => a.toLowerCase()));
  const freshIdentifier = (base: string): string => {
    let candidate = base;
    for (let i = 2; usedIdentifiers.has(candidate.toLowerCase()); i++) candidate = `${base}${i}`;
    usedIdentifiers.add(candidate.toLowerCase());
    return candidate;
  };

  /** Nearest ancestor of the given kind, and the groups passed on the way there (outermost first). */
  const ownerOf = (n: DiagramNode, kind: ElementKind | null): { owner: DiagramNode | null; groups: string[] } => {
    const groups: string[] = [];
    const seen = new Set<string>();
    let parent = n.parentId !== null ? byId.get(n.parentId) : undefined;
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      const parentKind = kindOf(parent);
      if (kind !== null && parentKind === kind) return { owner: parent, groups: groups.reverse() };
      if (parentKind === 'group') groups.push(parent.id);
      parent = parent.parentId !== null ? byId.get(parent.parentId) : undefined;
    }
    return { owner: null, groups: groups.reverse() };
  };

  const raw: ModelElement[] = [];
  const generate = (kind: ElementKind, base: string, name: string, owner: string): ModelElement => {
    const e: ModelElement = {
      kind,
      identifier: freshIdentifier(base),
      name,
      description: '',
      technology: '',
      tags: [],
      owner,
      groups: [],
      order: -1,
      generated: true,
    };
    raw.push(e);
    return e;
  };
  let generatedSystem: ModelElement | null = null;
  const generatedContainers = new Map<string, ModelElement>();
  const systemFor = (owner: DiagramNode | null): string => {
    if (owner) return alias(owner);
    generatedSystem ??= generate('softwareSystem', 'generatedSystem', oneLine(d.title) || t('default.system', undefined, lang), '');
    return generatedSystem.identifier;
  };
  const containerFor = (system: string): string => {
    let container = generatedContainers.get(system);
    if (!container) {
      container = generate('container', 'generatedContainer', t('default.container', undefined, lang), system);
      generatedContainers.set(system, container);
    }
    return container.identifier;
  };

  for (const n of d.nodes) {
    const kind = kindOf(n);
    if (kind === 'group' || kind === 'deploymentNode') continue;
    let owner = '';
    let groups: string[];
    if (kind === 'container') {
      const found = ownerOf(n, 'softwareSystem');
      owner = systemFor(found.owner);
      groups = found.groups;
    } else if (kind === 'component') {
      const found = ownerOf(n, 'container');
      groups = found.groups;
      owner = found.owner ? alias(found.owner) : containerFor(systemFor(ownerOf(n, 'softwareSystem').owner));
    } else {
      // People and software systems always sit at the top of the model.
      groups = ownerOf(n, null).groups;
    }
    raw.push({
      kind,
      identifier: alias(n),
      name: oneLine(n.name) || alias(n),
      description: n.description,
      technology: kind === 'container' || kind === 'component' ? n.technology : '',
      tags: tagsOf(n),
      owner,
      groups,
      order: layoutIndex.get(n.id) ?? 0,
      generated: false,
    });
  }

  // Owners are handled before their children, so a merged owner is already resolved.
  const canonical = new Map<string, string>();
  const resolve = (identifier: string): string => canonical.get(identifier) ?? identifier;
  const elements: ModelElement[] = [];
  const byScopeName = new Map<string, ModelElement>();
  for (const e of [...raw].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.order - b.order)) {
    e.owner = resolve(e.owner);
    const key = (name: string): string => `${e.owner.toLowerCase()}|${name.toLowerCase()}`;
    const existing = byScopeName.get(key(e.name));
    if (existing && existing.kind === e.kind) {
      canonical.set(e.identifier, existing.identifier);
      continue;
    }
    if (existing) {
      let i = 2;
      while (byScopeName.has(key(`${e.name} (${i})`))) i++;
      e.name = `${e.name} (${i})`;
    }
    byScopeName.set(key(e.name), e);
    elements.push(e);
  }
  const byIdentifier = new Map(elements.map((e) => [e.identifier, e]));
  const childrenOf = (owner: string): ModelElement[] =>
    elements.filter((e) => e.owner === owner).sort((a, b) => a.order - b.order);

  const declaration = (e: ModelElement): string => {
    const tags = e.tags.join(',');
    const values = e.kind === 'person' || e.kind === 'softwareSystem'
      ? [e.name, e.description, tags]
      : [e.name, e.description, e.technology, tags];
    return `${e.identifier} = ${e.kind} ${positional(values)}`;
  };
  // Structurizr only accepts nested groups when the model defines a separator for their names.
  const nestedGroups = elements.some((e) => e.groups.length > 1);
  const emitScope = (members: ModelElement[], depth: number, groupDepth = 0): string[] => {
    const pad = INDENT.repeat(depth);
    const out: string[] = [];
    const grouped = new Map<string, ModelElement[]>();
    for (const e of members) {
      const group = e.groups[groupDepth];
      if (group !== undefined) {
        grouped.set(group, [...(grouped.get(group) ?? []), e]);
        continue;
      }
      const children = childrenOf(e.identifier);
      if (children.length === 0) out.push(`${pad}${declaration(e)}`);
      else out.push(`${pad}${declaration(e)} {`, ...emitScope(children, depth + 1), `${pad}}`);
    }
    for (const [groupId, groupMembers] of grouped) {
      let name = oneLine(byId.get(groupId)?.name ?? '') || t('default.boundary.generic', undefined, lang);
      // With nested groups, "/" separates the levels of a group's full name.
      if (nestedGroups) name = name.replace(/\//g, '∕');
      out.push(`${pad}group ${q(name)} {`, ...emitScope(groupMembers, depth + 1, groupDepth + 1), `${pad}}`);
    }
    return out;
  };

  // Structurizr rejects relationships between an element and anything that contains it.
  const isAncestor = (maybeAncestor: string, identifier: string): boolean => {
    const seen = new Set<string>();
    let current = byIdentifier.get(identifier)?.owner ?? '';
    while (current !== '' && !seen.has(current)) {
      if (current === maybeAncestor) return true;
      seen.add(current);
      current = byIdentifier.get(current)?.owner ?? '';
    }
    return false;
  };
  const modelIdentifier = (n: DiagramNode): string | null => {
    const kind = kindOf(n);
    return kind === 'group' || kind === 'deploymentNode' ? null : resolve(alias(n));
  };

  const indexes = d.level === 'dynamic' ? dynamicIndexMap(d) : null;
  const relationships = indexes ? [...d.relationships].sort((a, b) => indexes.get(a.id)! - indexes.get(b.id)!) : d.relationships;
  const modelRelationships: string[] = [];
  const deploymentRelationships: string[] = [];
  const dynamicSteps: string[] = [];
  const seen = new Set<string>();
  for (const r of relationships) {
    const source = byId.get(r.sourceId);
    const target = byId.get(r.targetId);
    if (!source || !target) continue;
    const description = positional([r.description, r.technology]);
    if (kindOf(source) === 'deploymentNode' && kindOf(target) === 'deploymentNode') {
      deploymentRelationships.push(`${alias(source)} -> ${alias(target)} ${description}`.trimEnd());
      continue;
    }
    const from = modelIdentifier(source);
    const to = modelIdentifier(target);
    if (from === to) continue;
    if (from === null || to === null || isAncestor(from, to) || isAncestor(to, from)) {
      const label = (n: DiagramNode): string => oneLine(n.name) || alias(n);
      modelRelationships.push(`// Not supported by Structurizr: ${label(source)} -> ${label(target)}`);
      continue;
    }
    for (const [a, b] of r.bidirectional ? [[from, to], [to, from]] : [[from, to]]) {
      const key = `${a!.toLowerCase()}->${b!.toLowerCase()}|${r.description}`;
      if (seen.has(key)) continue;
      seen.add(key);
      modelRelationships.push(`${a} -> ${b} ${description}`.trimEnd());
    }
    dynamicSteps.push(`${from} -> ${to} ${positional([r.description])}`.trimEnd());
  }

  const lines = [`workspace ${positional([oneLine(d.title) || t('default.title', undefined, lang), 'Generated by C4 Canvas'])} {`];
  lines.push(`${INDENT}model {`);
  if (nestedGroups) {
    lines.push(`${INDENT.repeat(2)}properties {`, `${INDENT.repeat(3)}"structurizr.groupSeparator" "/"`, `${INDENT.repeat(2)}}`, '');
  }
  lines.push(...emitScope(childrenOf(''), 2));
  if (modelRelationships.length > 0) lines.push('', ...modelRelationships.map((l) => `${INDENT.repeat(2)}${l}`));

  const hasDeployment = d.nodes.some((n) => n.type === 'deploymentNode');
  if (hasDeployment) {
    // Boundaries are flattened here, so nodes from different boundaries can end up as siblings: share the names.
    const emitDeployment = (parentId: string | null, depth: number, inDeployment: boolean, siblingNames = new Set<string>()): string[] => {
      const pad = INDENT.repeat(depth);
      const out: string[] = [];
      for (const n of sortByLayout(d.nodes.filter((c) => c.parentId === parentId))) {
        const kind = kindOf(n);
        if (kind === 'deploymentNode') {
          let name = oneLine(n.name) || alias(n);
          for (let i = 2; siblingNames.has(name.toLowerCase()); i++) name = `${oneLine(n.name) || alias(n)} (${i})`;
          siblingNames.add(name.toLowerCase());
          const head = `${pad}${alias(n)} = deploymentNode ${positional([name, n.description, n.technology])}`;
          const inner = emitDeployment(n.id, depth + 1, true);
          out.push(...(inner.length > 0 ? [`${head} {`, ...inner, `${pad}}`] : [head]));
        } else if (inDeployment && kind === 'container') {
          out.push(`${pad}containerInstance ${resolve(alias(n))}`);
        } else if (inDeployment && kind === 'softwareSystem') {
          out.push(`${pad}softwareSystemInstance ${resolve(alias(n))}`);
        } else if (kind === 'group' || kind === 'softwareSystem' || kind === 'container') {
          // Look through boundaries for deployment nodes and instances drawn inside them.
          out.push(...emitDeployment(n.id, depth, inDeployment, siblingNames));
        }
      }
      return out;
    };
    lines.push('', `${INDENT.repeat(2)}deploymentEnvironment "Default" {`, ...emitDeployment(null, 3, false));
    lines.push(...deploymentRelationships.map((l) => `${INDENT.repeat(3)}${l}`), `${INDENT.repeat(2)}}`);
  }

  lines.push(`${INDENT}}`, '', `${INDENT}views {`);
  lines.push(...viewLines(d, elements, hasDeployment, dynamicSteps).map((l) => (l ? `${INDENT.repeat(2)}${l}` : l)));
  lines.push(...STYLES.map((l) => `${INDENT.repeat(2)}${l}`), `${INDENT}}`, '}');
  return `${lines.join('\n')}\n`;
}

function viewLines(d: Diagram, elements: ModelElement[], hasDeployment: boolean, dynamicSteps: string[]): string[] {
  const title = oneLine(d.title) ? [`${INDENT}title ${q(oneLine(d.title))}`] : [];
  const sorted = [...elements].sort((a, b) => a.order - b.order);
  const ofKind = (kind: ElementKind): ModelElement[] => sorted.filter((e) => e.kind === kind);
  const block = (head: string, includes: string[]): string[] => [
    `${head} {`,
    ...title,
    `${INDENT}include ${['*', ...includes].join(' ')}`,
    `${INDENT}autoLayout`,
    '}',
    '',
  ];
  const landscape = (): string[] => block('systemLandscape "SystemLandscape"', []);
  const ownerWithMostChildren = (kind: 'container' | 'component'): string | null => {
    const counts = new Map<string, number>();
    for (const e of ofKind(kind)) counts.set(e.owner, (counts.get(e.owner) ?? 0) + 1);
    let best: string | null = null;
    for (const [owner, count] of counts) if (best === null || count > counts.get(best)!) best = owner;
    return best;
  };
  const peopleAndSystemsExcept = (except: string): string[] =>
    sorted.filter((e) => (e.kind === 'person' || e.kind === 'softwareSystem') && e.identifier !== except).map((e) => e.identifier);

  switch (d.level) {
    case 'context': {
      const focus = sorted.find((e) => e.kind === 'softwareSystem' && !e.generated && !e.tags.includes('External'));
      if (!focus) return landscape();
      return block(`systemContext ${focus.identifier} "SystemContext"`, peopleAndSystemsExcept(focus.identifier));
    }
    case 'container': {
      const system = ownerWithMostChildren('container');
      if (system === null) return landscape();
      return block(`container ${system} "Containers"`, peopleAndSystemsExcept(system));
    }
    case 'component': {
      const container = ownerWithMostChildren('component');
      if (container === null) return landscape();
      const system = sorted.find((e) => e.identifier === container)?.owner ?? '';
      const siblings = ofKind('container').filter((e) => e.owner === system && e.identifier !== container);
      return block(`component ${container} "Components"`, [
        ...peopleAndSystemsExcept(system),
        ...siblings.map((e) => e.identifier),
      ]);
    }
    case 'dynamic': {
      const scope = ownerWithMostChildren('component') ?? ownerWithMostChildren('container') ?? '*';
      return [`dynamic ${scope} "Dynamic" {`, ...title, ...dynamicSteps.map((s) => `${INDENT}${s}`), `${INDENT}autoLayout`, '}', ''];
    }
    case 'deployment':
      return hasDeployment ? block('deployment * "Default" "Deployment"', []) : landscape();
  }
}

function style(tag: string, properties: string[]): string[] {
  return [`${INDENT}element "${tag}" {`, ...properties.map((p) => `${INDENT.repeat(2)}${p}`), `${INDENT}}`];
}

const STYLES = [
  'styles {',
  ...style('Element', ['color #ffffff']),
  ...style('Person', ['background #08427b', 'shape Person']),
  ...style('Software System', ['background #1168bd']),
  ...style('Container', ['background #438dd5']),
  ...style('Component', ['background #85bbf0', 'color #000000']),
  ...style('External', ['background #999999', 'color #ffffff']),
  ...style('Database', ['shape Cylinder']),
  ...style('Queue', ['shape Pipe']),
  '}',
];
