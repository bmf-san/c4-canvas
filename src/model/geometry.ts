import { isGroup, type Diagram, type DiagramNode } from './types';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rectOf(n: Pick<DiagramNode, 'x' | 'y' | 'w' | 'h'>): Rect {
  return { x: n.x, y: n.y, w: n.w, h: n.h };
}

export function centerOf(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function areaOf(r: Rect): number {
  return r.w * r.h;
}

export function containsPoint(r: Rect, p: Point): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function containsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  );
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function unionRects(rects: Iterable<Rect>): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  if (minX === Infinity) return null;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

export function expandRect(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 };
}

/**
 * Geometry decides nesting: a node belongs to the smallest group whose rectangle contains the node's center.
 * Requiring the parent to be strictly larger makes cycles impossible. Between groups of the same size
 * (e.g. a duplicated boundary on top of its original), the node keeps its current parent.
 */
export function computeParentMap(nodes: readonly DiagramNode[]): Map<string, string | null> {
  const groups = nodes.filter(isGroup);
  const result = new Map<string, string | null>();
  for (const node of nodes) {
    const c = centerOf(rectOf(node));
    const ownArea = areaOf(rectOf(node));
    let best: DiagramNode | null = null;
    let bestArea = Infinity;
    for (const g of groups) {
      if (g.id === node.id) continue;
      const a = areaOf(rectOf(g));
      if (a <= ownArea || a > bestArea) continue;
      if (a === bestArea && g.id !== node.parentId) continue;
      if (!containsPoint(rectOf(g), c)) continue;
      best = g;
      bestArea = a;
    }
    result.set(node.id, best ? best.id : null);
  }
  return result;
}

export function withComputedParents(d: Diagram): Diagram {
  const parents = computeParentMap(d.nodes);
  let changed = false;
  const nodes = d.nodes.map((n) => {
    const parentId = parents.get(n.id) ?? null;
    if (parentId === n.parentId) return n;
    changed = true;
    return { ...n, parentId };
  });
  return changed ? { ...d, nodes } : d;
}

export function childrenMap(nodes: readonly DiagramNode[]): Map<string | null, DiagramNode[]> {
  const ids = new Set(nodes.map((n) => n.id));
  const map = new Map<string | null, DiagramNode[]>();
  for (const n of nodes) {
    const key = n.parentId !== null && ids.has(n.parentId) ? n.parentId : null;
    const list = map.get(key);
    if (list) list.push(n);
    else map.set(key, [n]);
  }
  return map;
}

/** The given ids plus everything nested inside them. */
export function collectDescendants(nodes: readonly DiagramNode[], ids: Iterable<string>): Set<string> {
  const children = childrenMap(nodes);
  const out = new Set<string>();
  const stack = [...ids];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const child of children.get(id) ?? []) stack.push(child.id);
  }
  return out;
}

export function ancestorIds(nodes: readonly DiagramNode[], id: string): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: string[] = [];
  let current = byId.get(id)?.parentId ?? null;
  while (current !== null && !out.includes(current)) {
    out.push(current);
    current = byId.get(current)?.parentId ?? null;
  }
  return out;
}

export function depthMap(nodes: readonly DiagramNode[]): Map<string, number> {
  const depths = new Map<string, number>();
  for (const n of nodes) depths.set(n.id, ancestorIds(nodes, n.id).length);
  return depths;
}

/** Groups first (outer before inner), then elements, each in document order. */
export function renderOrder(nodes: readonly DiagramNode[]): DiagramNode[] {
  const depths = depthMap(nodes);
  const groups = nodes
    .map((n, i) => ({ n, i }))
    .filter(({ n }) => isGroup(n))
    .sort((a, b) => (depths.get(a.n.id)! - depths.get(b.n.id)!) || a.i - b.i)
    .map(({ n }) => n);
  return [...groups, ...nodes.filter((n) => !isGroup(n))];
}

/** Where a ray starting inside `rect` leaves it. */
export function rayExit(rect: Rect, origin: Point, dir: Point): Point {
  let t = Infinity;
  if (dir.x > 0) t = Math.min(t, (rect.x + rect.w - origin.x) / dir.x);
  else if (dir.x < 0) t = Math.min(t, (rect.x - origin.x) / dir.x);
  if (dir.y > 0) t = Math.min(t, (rect.y + rect.h - origin.y) / dir.y);
  else if (dir.y < 0) t = Math.min(t, (rect.y - origin.y) / dir.y);
  if (!Number.isFinite(t) || t < 0) return { ...origin };
  return { x: origin.x + dir.x * t, y: origin.y + dir.y * t };
}

export function projectOnSegment(p: Point, a: Point, b: Point): { t: number; distance: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const x = a.x + dx * t;
  const y = a.y + dy * t;
  return { t, distance: Math.hypot(p.x - x, p.y - y) };
}
