import { centerOf, rayExit, rectOf, type Point, type Rect } from '../model/geometry';
import type { Diagram, DiagramNode, Relationship } from '../model/types';
import { round, textLine, lineHeight, type RenderOptions } from './shapes';
import { EDGE_COLOR, EDGE_TEXT_COLOR, FONTS } from './style';
import { measureText, wrapBalanced } from './text';
import { el, type VNode } from './vnode';

export interface EdgeGeometry {
  p1: Point;
  p2: Point;
  label: Point;
}

const PARALLEL_SPACING = 28;
const ARROW_LENGTH = 11;
const ARROW_HALF_WIDTH = 5.5;
const LABEL_MAX_WIDTH = 160;

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Straight lines between the borders of the two nodes; parallel relationships are spread apart. */
export function computeEdgeGeometries(d: Diagram): Map<string, EdgeGeometry> {
  const byId = new Map<string, DiagramNode>(d.nodes.map((n) => [n.id, n]));
  const siblings = new Map<string, Relationship[]>();
  for (const r of d.relationships) {
    const key = pairKey(r.sourceId, r.targetId);
    const list = siblings.get(key);
    if (list) list.push(r);
    else siblings.set(key, [r]);
  }
  const out = new Map<string, EdgeGeometry>();
  for (const r of d.relationships) {
    const source = byId.get(r.sourceId);
    const target = byId.get(r.targetId);
    if (!source || !target) continue;
    const group = siblings.get(pairKey(r.sourceId, r.targetId))!;
    const offset = (group.indexOf(r) - (group.length - 1) / 2) * PARALLEL_SPACING;
    const geometry = edgeBetween(rectOf(source), rectOf(target), offset, source.id < target.id);
    if (geometry) out.set(r.id, { ...geometry, label: lerp(geometry.p1, geometry.p2, r.labelT) });
  }
  return out;
}

/** `forward` tells whether source → target is the canonical direction of the pair, so offsets do not mirror. */
export function edgeBetween(a: Rect, b: Rect, offset: number, forward: boolean): { p1: Point; p2: Point } | null {
  const ca = centerOf(a);
  const cb = centerOf(b);
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const sign = forward ? 1 : -1;
  const nx = (-dy / len) * sign * offset;
  const ny = (dx / len) * sign * offset;
  const oa = { x: ca.x + nx, y: ca.y + ny };
  const ob = { x: cb.x + nx, y: cb.y + ny };
  const dir = { x: dx, y: dy };
  return {
    p1: rayExit(a, oa, dir),
    p2: rayExit(b, ob, { x: -dx, y: -dy }),
  };
}

function arrowHead(tip: Point, ux: number, uy: number): string {
  const bx = tip.x - ux * ARROW_LENGTH;
  const by = tip.y - uy * ARROW_LENGTH;
  const px = -uy * ARROW_HALF_WIDTH;
  const py = ux * ARROW_HALF_WIDTH;
  return [tip, { x: bx + px, y: by + py }, { x: bx - px, y: by - py }].map((p) => `${round(p.x)},${round(p.y)}`).join(' ');
}

export function renderEdgeLine(r: Relationship, g: EdgeGeometry, opts: RenderOptions, color = EDGE_COLOR): VNode[] {
  const len = Math.hypot(g.p2.x - g.p1.x, g.p2.y - g.p1.y);
  if (len < 2) return [];
  const ux = (g.p2.x - g.p1.x) / len;
  const uy = (g.p2.y - g.p1.y) / len;
  // Stop the dashes inside the arrowheads so they do not poke through the tips.
  const inset = ARROW_LENGTH * 0.8;
  const start = r.bidirectional ? { x: g.p1.x + ux * inset, y: g.p1.y + uy * inset } : g.p1;
  const end = { x: g.p2.x - ux * inset, y: g.p2.y - uy * inset };
  const out: VNode[] = [];
  if (opts.editor) {
    out.push(
      el('line', {
        x1: round(g.p1.x),
        y1: round(g.p1.y),
        x2: round(g.p2.x),
        y2: round(g.p2.y),
        stroke: 'transparent',
        'stroke-width': 14,
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'stroke',
        'data-hit': 'edge',
      }),
    );
  }
  out.push(
    el('line', {
      x1: round(start.x),
      y1: round(start.y),
      x2: round(end.x),
      y2: round(end.y),
      stroke: color,
      'stroke-width': 1.5,
      'stroke-dasharray': '7 5',
      'pointer-events': 'none',
    }),
    el('polygon', { points: arrowHead(g.p2, ux, uy), fill: color, 'pointer-events': 'none' }),
  );
  if (r.bidirectional) {
    out.push(el('polygon', { points: arrowHead(g.p1, -ux, -uy), fill: color, 'pointer-events': 'none' }));
  }
  return out;
}

/** Step numbers for dynamic diagrams, following `order` and then the document order. */
export function dynamicIndexMap(d: Diagram): Map<string, number> {
  const sorted = d.relationships.map((r, i) => ({ r, i })).sort((a, b) => a.r.order - b.r.order || a.i - b.i);
  return new Map(sorted.map(({ r }, i) => [r.id, i + 1]));
}

export function relationshipText(r: Relationship, index: number | undefined): string {
  return index !== undefined ? `${index}: ${r.description}` : r.description;
}

export interface EdgeLabel {
  nodes: VNode[];
  bounds: Rect;
}

export function renderEdgeLabel(r: Relationship, g: EdgeGeometry, opts: RenderOptions, index?: number): EdgeLabel | null {
  const description = wrapBalanced(relationshipText(r, index), LABEL_MAX_WIDTH, FONTS.edgeDescription, 4);
  const technology = r.technology ? wrapBalanced(`[${r.technology}]`, LABEL_MAX_WIDTH, FONTS.edgeTechnology, 2) : [];
  if (description.length === 0 && technology.length === 0) {
    if (!opts.editor) return null;
    // Keep a small handle so that an empty label can still be grabbed and edited.
    const bounds = { x: g.label.x - 8, y: g.label.y - 8, w: 16, h: 16 };
    return {
      nodes: [el('rect', { ...rectAttrs(bounds), fill: 'transparent', 'pointer-events': 'all', 'data-hit': 'edge-label' })],
      bounds,
    };
  }
  const lines = [
    ...description.map((text) => ({ text, font: FONTS.edgeDescription })),
    ...technology.map((text) => ({ text, font: FONTS.edgeTechnology })),
  ];
  const width = Math.max(...lines.map((l) => measureText(l.text, l.font)));
  const height = lines.reduce((sum, l) => sum + lineHeight(l.font), 0);
  const bounds = { x: g.label.x - width / 2 - 5, y: g.label.y - height / 2 - 3, w: width + 10, h: height + 6 };
  const nodes: VNode[] = [
    el('rect', {
      ...rectAttrs(bounds),
      rx: 3,
      fill: '#FFFFFF',
      'fill-opacity': 0.9,
      'pointer-events': opts.editor ? 'all' : undefined,
      'data-hit': opts.editor ? 'edge-label' : undefined,
    }),
  ];
  let top = g.label.y - height / 2;
  for (const line of lines) {
    nodes.push(
      textLine(line.text, g.label.x, top, line.font, {
        'text-anchor': 'middle',
        fill: EDGE_TEXT_COLOR,
        'pointer-events': 'none',
      }),
    );
    top += lineHeight(line.font);
  }
  return { nodes, bounds };
}

function rectAttrs(r: Rect): Record<string, number> {
  return { x: round(r.x), y: round(r.y), width: round(r.w), height: round(r.h) };
}

export function edgeContentKey(r: Relationship, g: EdgeGeometry, index: number | undefined): string {
  return [
    round(g.p1.x),
    round(g.p1.y),
    round(g.p2.x),
    round(g.p2.y),
    round(g.label.x),
    round(g.label.y),
    r.description,
    r.technology,
    r.bidirectional,
    index ?? '',
  ].join('\u0001');
}
