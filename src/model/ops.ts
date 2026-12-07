import { collectDescendants, rectOf, unionRects, withComputedParents, type Rect } from './geometry';
import { newId } from './ids';
import type { Diagram, DiagramNode, Relationship } from './types';

export function patchNode(d: Diagram, id: string, patch: Partial<DiagramNode>): Diagram {
  let found = false;
  const nodes = d.nodes.map((n) => {
    if (n.id !== id) return n;
    found = true;
    return { ...n, ...patch, id: n.id };
  });
  return found ? { ...d, nodes } : d;
}

export function addNodes(d: Diagram, nodes: readonly DiagramNode[]): Diagram {
  return withComputedParents({ ...d, nodes: [...d.nodes, ...nodes] });
}

/** Moves the nodes and everything nested inside them. */
export function moveNodes(d: Diagram, ids: Iterable<string>, dx: number, dy: number): Diagram {
  if (dx === 0 && dy === 0) return d;
  const moving = collectDescendants(d.nodes, ids);
  if (moving.size === 0) return d;
  return {
    ...d,
    nodes: d.nodes.map((n) => (moving.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
  };
}

export function setNodeRect(d: Diagram, id: string, r: Rect): Diagram {
  return patchNode(d, id, { x: r.x, y: r.y, w: r.w, h: r.h });
}

/** Drops ids that are nested inside another id of the same set, so nothing moves twice. */
export function topLevelIds(d: Diagram, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const result: string[] = [];
  for (const id of set) {
    if (!byId.has(id)) continue;
    let parent = byId.get(id)?.parentId ?? null;
    let nested = false;
    const seen = new Set<string>();
    while (parent !== null && !seen.has(parent)) {
      if (set.has(parent)) {
        nested = true;
        break;
      }
      seen.add(parent);
      parent = byId.get(parent)?.parentId ?? null;
    }
    if (!nested) result.push(id);
  }
  return result;
}

/** Deletes nodes with their nested nodes, and every relationship attached to them. */
export function deleteItems(d: Diagram, nodeIds: Iterable<string>, relIds: Iterable<string>): Diagram {
  const removedNodes = collectDescendants(d.nodes, nodeIds);
  const removedRels = new Set(relIds);
  if (removedNodes.size === 0 && removedRels.size === 0) return d;
  return withComputedParents({
    ...d,
    nodes: d.nodes.filter((n) => !removedNodes.has(n.id)),
    relationships: d.relationships.filter(
      (r) => !removedRels.has(r.id) && !removedNodes.has(r.sourceId) && !removedNodes.has(r.targetId),
    ),
  });
}

export function nextOrder(d: Diagram): number {
  return d.relationships.reduce((max, r) => Math.max(max, r.order), 0) + 1;
}

export function createRelationship(d: Diagram, sourceId: string, targetId: string, description: string): Relationship {
  return {
    id: newId('r_'),
    sourceId,
    targetId,
    description,
    technology: '',
    bidirectional: false,
    order: nextOrder(d),
    labelT: 0.5,
  };
}

export function patchRelationship(d: Diagram, id: string, patch: Partial<Relationship>): Diagram {
  let found = false;
  const relationships = d.relationships.map((r) => {
    if (r.id !== id) return r;
    found = true;
    return { ...r, ...patch, id: r.id };
  });
  return found ? { ...d, relationships } : d;
}

export interface Clip {
  nodes: DiagramNode[];
  relationships: Relationship[];
}

/** The nodes with their nested nodes, and the relationships between them. */
export function extractClip(d: Diagram, nodeIds: Iterable<string>): Clip {
  const ids = collectDescendants(d.nodes, nodeIds);
  return {
    nodes: d.nodes.filter((n) => ids.has(n.id)),
    relationships: d.relationships.filter((r) => ids.has(r.sourceId) && ids.has(r.targetId)),
  };
}

export function insertClip(d: Diagram, clip: Clip, dx: number, dy: number): { diagram: Diagram; nodeIds: string[] } {
  const idMap = new Map<string, string>();
  for (const n of clip.nodes) idMap.set(n.id, newId('n_'));
  const usedAliases = new Set(d.nodes.map((n) => n.alias).filter((a) => a !== ''));
  const nodes = clip.nodes.map((n) => ({
    ...n,
    id: idMap.get(n.id)!,
    // A copied alias would collide with the original one.
    alias: usedAliases.has(n.alias) ? '' : n.alias,
    x: n.x + dx,
    y: n.y + dy,
    parentId: n.parentId !== null ? (idMap.get(n.parentId) ?? null) : null,
  }));
  let order = nextOrder(d);
  const relationships = [...clip.relationships]
    .sort((a, b) => a.order - b.order)
    .map((r) => ({
      ...r,
      id: newId('r_'),
      sourceId: idMap.get(r.sourceId)!,
      targetId: idMap.get(r.targetId)!,
      order: order++,
    }));
  const diagram = withComputedParents({
    ...d,
    nodes: [...d.nodes, ...nodes],
    relationships: [...d.relationships, ...relationships],
  });
  return { diagram, nodeIds: nodes.map((n) => n.id) };
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

export function alignNodes(d: Diagram, ids: Iterable<string>, mode: AlignMode): Diagram {
  const top = topLevelIds(d, ids);
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const rects = top.map((id) => rectOf(byId.get(id)!));
  const bounds = unionRects(rects);
  if (top.length < 2 || bounds === null) return d;
  let out = d;
  top.forEach((id, i) => {
    const r = rects[i]!;
    let dx = 0;
    let dy = 0;
    switch (mode) {
      case 'left':
        dx = bounds.x - r.x;
        break;
      case 'hcenter':
        dx = bounds.x + bounds.w / 2 - (r.x + r.w / 2);
        break;
      case 'right':
        dx = bounds.x + bounds.w - (r.x + r.w);
        break;
      case 'top':
        dy = bounds.y - r.y;
        break;
      case 'vcenter':
        dy = bounds.y + bounds.h / 2 - (r.y + r.h / 2);
        break;
      case 'bottom':
        dy = bounds.y + bounds.h - (r.y + r.h);
        break;
    }
    out = moveNodes(out, [id], Math.round(dx), Math.round(dy));
  });
  return withComputedParents(out);
}

/** Spaces the nodes so that the gaps between them are equal. */
export function distributeNodes(d: Diagram, ids: Iterable<string>, axis: 'horizontal' | 'vertical'): Diagram {
  const top = topLevelIds(d, ids);
  if (top.length < 3) return d;
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const items = top
    .map((id) => rectOf(byId.get(id)!))
    .map((r, i) => ({ id: top[i]!, r }))
    .sort((a, b) => (axis === 'horizontal' ? a.r.x - b.r.x : a.r.y - b.r.y));
  const first = items[0]!.r;
  const last = items[items.length - 1]!.r;
  const start = axis === 'horizontal' ? first.x : first.y;
  const end = axis === 'horizontal' ? last.x + last.w : last.y + last.h;
  const total = items.reduce((sum, it) => sum + (axis === 'horizontal' ? it.r.w : it.r.h), 0);
  const gap = (end - start - total) / (items.length - 1);
  let out = d;
  let cursor = start;
  for (const it of items) {
    const current = axis === 'horizontal' ? it.r.x : it.r.y;
    const delta = Math.round(cursor - current);
    out = axis === 'horizontal' ? moveNodes(out, [it.id], delta, 0) : moveNodes(out, [it.id], 0, delta);
    cursor += (axis === 'horizontal' ? it.r.w : it.r.h) + gap;
  }
  return withComputedParents(out);
}
