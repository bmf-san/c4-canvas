import { MIN_SIZE } from './defaults';
import { withComputedParents } from './geometry';
import {
  BOUNDARY_KINDS,
  DIAGRAM_LEVELS,
  NODE_TYPES,
  SHAPES,
  type Diagram,
  type DiagramNode,
  type Relationship,
} from './types';

export class DiagramFormatError extends Error {
  constructor(readonly reason: 'notDiagram' | 'unsupportedVersion' | 'tooLarge') {
    super(reason);
    this.name = 'DiagramFormatError';
  }
}

const LIMITS = {
  nodes: 2000,
  relationships: 5000,
  title: 200,
  name: 300,
  description: 3000,
  technology: 300,
  alias: 64,
  coordinate: 1_000_000,
  size: 100_000,
} as const;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown, max: number, fallback = ''): string {
  if (typeof v !== 'string') return fallback;
  // Control characters (other than tab and newline) break XML exports.
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, max);
}

function num(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** Turns untrusted JSON (a file, a share link, local storage) into a valid diagram. */
export function parseDiagram(input: unknown): Diagram {
  if (!isObject(input) || !Array.isArray(input.nodes)) throw new DiagramFormatError('notDiagram');
  if (input.format !== undefined && input.format !== 'c4-canvas') throw new DiagramFormatError('notDiagram');
  if (typeof input.version === 'number' && input.version > 1) throw new DiagramFormatError('unsupportedVersion');
  const rawRelationships = Array.isArray(input.relationships) ? input.relationships : [];
  if (input.nodes.length > LIMITS.nodes || rawRelationships.length > LIMITS.relationships) {
    throw new DiagramFormatError('tooLarge');
  }

  const nodes: DiagramNode[] = [];
  const ids = new Set<string>();
  for (const raw of input.nodes) {
    if (!isObject(raw) || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id) || ids.has(raw.id)) continue;
    const type = oneOf(raw.type, NODE_TYPES, 'system');
    const min = MIN_SIZE[type];
    ids.add(raw.id);
    nodes.push({
      id: raw.id,
      type,
      name: str(raw.name, LIMITS.name),
      description: str(raw.description, LIMITS.description),
      technology: str(raw.technology, LIMITS.technology),
      external: raw.external === true,
      shape: oneOf(raw.shape, SHAPES, 'box'),
      boundaryKind: oneOf(raw.boundaryKind, BOUNDARY_KINDS, 'system'),
      alias: /^[A-Za-z_][A-Za-z0-9_]*$/.test(str(raw.alias, LIMITS.alias)) ? str(raw.alias, LIMITS.alias) : '',
      x: Math.round(num(raw.x, -LIMITS.coordinate, LIMITS.coordinate, 0)),
      y: Math.round(num(raw.y, -LIMITS.coordinate, LIMITS.coordinate, 0)),
      w: Math.round(num(raw.w, min.w, LIMITS.size, min.w)),
      h: Math.round(num(raw.h, min.h, LIMITS.size, min.h)),
      // Only a hint: geometry decides, and the stored parent breaks ties between groups of the same size.
      parentId: typeof raw.parentId === 'string' ? raw.parentId : null,
    });
  }
  for (const node of nodes) {
    if (node.parentId !== null && !ids.has(node.parentId)) node.parentId = null;
  }

  const relationships: Relationship[] = [];
  const relIds = new Set<string>();
  for (const raw of rawRelationships) {
    if (!isObject(raw) || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id) || relIds.has(raw.id)) continue;
    if (typeof raw.sourceId !== 'string' || typeof raw.targetId !== 'string') continue;
    if (!ids.has(raw.sourceId) || !ids.has(raw.targetId) || raw.sourceId === raw.targetId) continue;
    relIds.add(raw.id);
    relationships.push({
      id: raw.id,
      sourceId: raw.sourceId,
      targetId: raw.targetId,
      description: str(raw.description, LIMITS.description),
      technology: str(raw.technology, LIMITS.technology),
      bidirectional: raw.bidirectional === true,
      order: Math.round(num(raw.order, 0, 1_000_000, relationships.length + 1)),
      labelT: num(raw.labelT, 0.05, 0.95, 0.5),
    });
  }

  return withComputedParents({
    format: 'c4-canvas',
    version: 1,
    title: str(input.title, LIMITS.title),
    level: oneOf(input.level, DIAGRAM_LEVELS, 'container'),
    nodes,
    relationships,
  });
}
