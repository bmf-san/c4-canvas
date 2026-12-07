import type { DiagramNode } from '../model/types';
import { FONTS, LINE_HEIGHT, nodeColors, type NodeColors } from './style';
import { measureText, wrapBalanced, wrapText, type Font } from './text';
import { el, type Attrs, type VNode } from './vnode';

export interface RenderOptions {
  /** Adds invisible hit areas that the editor uses for pointer events. */
  editor: boolean;
}

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Line {
  text: string;
  font: Font;
  color: string;
  opacity?: number;
}

export function typeLabel(n: DiagramNode): string {
  switch (n.type) {
    case 'person':
      return '[Person]';
    case 'system':
      return '[Software System]';
    case 'container':
      return n.technology ? `[Container: ${n.technology}]` : '[Container]';
    case 'component':
      return n.technology ? `[Component: ${n.technology}]` : '[Component]';
    case 'deploymentNode':
      return n.technology ? `[Deployment Node: ${n.technology}]` : '[Deployment Node]';
    case 'boundary':
      switch (n.boundaryKind) {
        case 'enterprise':
          return '[Enterprise]';
        case 'system':
          return '[Software System]';
        case 'container':
          return '[Container]';
        case 'generic':
          return n.technology ? `[${n.technology}]` : '[Boundary]';
      }
  }
}

export function lineHeight(font: Font): number {
  return font.size * LINE_HEIGHT;
}

/** SVG has no line boxes, so the baseline is placed from the line's top edge. */
export function textLine(text: string, x: number, top: number, font: Font, attrs: Attrs = {}): VNode {
  return el(
    'text',
    {
      x: round(x),
      y: round(top + lineHeight(font) / 2 + font.size * 0.35),
      'font-size': font.size,
      'font-weight': font.weight,
      'font-style': font.italic ? 'italic' : undefined,
      ...attrs,
    },
    [text],
  );
}

export function round(v: number): number {
  return Math.round(v * 100) / 100;
}

function centeredText(lines: Array<Line & { gapBefore?: number }>, area: Area): VNode[] {
  const total = lines.reduce((sum, l) => sum + (l.gapBefore ?? 0) + lineHeight(l.font), 0);
  let top = area.y + Math.max(0, (area.h - total) / 2);
  const cx = area.x + area.w / 2;
  return lines.map((l) => {
    top += l.gapBefore ?? 0;
    const node = textLine(l.text, cx, top, l.font, {
      'text-anchor': 'middle',
      fill: l.color,
      'fill-opacity': l.opacity,
      'pointer-events': 'none',
    });
    top += lineHeight(l.font);
    return node;
  });
}

function elementText(n: DiagramNode, area: Area, colors: NodeColors): VNode[] {
  const width = Math.max(10, area.w);
  const name = wrapBalanced(n.name, width, FONTS.name, 3);
  const meta = wrapText(typeLabel(n), width, FONTS.meta, 2);
  const nameMetaHeight = name.length * lineHeight(FONTS.name) + meta.length * lineHeight(FONTS.meta) + 2;
  const descGap = 8;
  const descLines = Math.max(0, Math.floor((area.h - nameMetaHeight - descGap) / lineHeight(FONTS.description)));
  const description = wrapText(n.description, width, FONTS.description, descLines);
  const lines: Array<Line & { gapBefore?: number }> = [
    ...name.map((text) => ({ text, font: FONTS.name, color: colors.text })),
    ...meta.map((text, i) => ({
      text,
      font: FONTS.meta,
      color: colors.text,
      opacity: 0.85,
      gapBefore: i === 0 && name.length > 0 ? 2 : 0,
    })),
    ...description.map((text, i) => ({
      text,
      font: FONTS.description,
      color: colors.text,
      gapBefore: i === 0 ? descGap : 0,
    })),
  ];
  return centeredText(lines, area);
}

function shapeAttrs(colors: NodeColors): Attrs {
  return { fill: colors.fill, stroke: colors.stroke, 'stroke-width': 1.5 };
}

function personBody(n: DiagramNode, colors: NodeColors): { shapes: VNode[]; area: Area } {
  const r = Math.max(14, Math.min(34, n.h * 0.17, n.w * 0.2));
  const headCy = r + 1;
  const bodyY = headCy + r + 4;
  const bodyH = Math.max(20, n.h - bodyY);
  return {
    shapes: [
      el('rect', { x: 0, y: round(bodyY), width: n.w, height: round(bodyH), rx: round(Math.min(26, bodyH / 3)), ...shapeAttrs(colors) }),
      el('circle', { cx: round(n.w / 2), cy: round(headCy), r: round(r), ...shapeAttrs(colors) }),
    ],
    area: { x: 12, y: bodyY + 8, w: n.w - 24, h: bodyH - 16 },
  };
}

function databaseBody(n: DiagramNode, colors: NodeColors): { shapes: VNode[]; area: Area } {
  const w = n.w;
  const h = n.h;
  const rx = w / 2;
  const ry = Math.min(16, h * 0.12);
  const body = `M0 ${ry} L0 ${h - ry} A${rx} ${ry} 0 0 0 ${w} ${h - ry} L${w} ${ry} A${rx} ${ry} 0 0 0 0 ${ry} Z`;
  const rim = `M0 ${ry} A${rx} ${ry} 0 0 0 ${w} ${ry}`;
  return {
    shapes: [
      el('path', { d: body, ...shapeAttrs(colors) }),
      el('path', { d: rim, fill: 'none', stroke: colors.stroke, 'stroke-width': 1.5 }),
    ],
    area: { x: 12, y: ry * 2 + 4, w: w - 24, h: h - ry * 3 - 8 },
  };
}

function queueBody(n: DiagramNode, colors: NodeColors): { shapes: VNode[]; area: Area } {
  const w = n.w;
  const h = n.h;
  const rx = Math.min(16, w * 0.08);
  const ry = h / 2;
  const body = `M${rx} 0 L${w - rx} 0 A${rx} ${ry} 0 0 1 ${w - rx} ${h} L${rx} ${h} A${rx} ${ry} 0 0 1 ${rx} 0 Z`;
  const rim = `M${w - rx} 0 A${rx} ${ry} 0 0 0 ${w - rx} ${h}`;
  return {
    shapes: [
      el('path', { d: body, ...shapeAttrs(colors) }),
      el('path', { d: rim, fill: 'none', stroke: colors.stroke, 'stroke-width': 1.5 }),
    ],
    area: { x: rx + 8, y: 10, w: w - rx * 3 - 16, h: h - 20 },
  };
}

function boxBody(n: DiagramNode, colors: NodeColors): { shapes: VNode[]; area: Area } {
  return {
    shapes: [el('rect', { x: 0, y: 0, width: n.w, height: n.h, rx: 6, ...shapeAttrs(colors) })],
    area: { x: 12, y: 10, w: n.w - 24, h: n.h - 20 },
  };
}

/** Size of the title block at the top-left of a boundary or deployment node. */
export function groupLabelLines(n: DiagramNode): { name: string[]; meta: string[]; description: string[] } {
  const width = Math.max(40, n.w - 24);
  return {
    name: wrapText(n.name, width, FONTS.groupName, 2),
    meta: wrapText(typeLabel(n), width, FONTS.groupMeta, 1),
    description: n.type === 'deploymentNode' ? wrapText(n.description, width, FONTS.groupMeta, 2) : [],
  };
}

function groupBody(n: DiagramNode, opts: RenderOptions): VNode[] {
  const colors = nodeColors(n);
  const isBoundary = n.type === 'boundary';
  const { name, meta, description } = groupLabelLines(n);
  const out: VNode[] = [
    el('rect', {
      x: 0,
      y: 0,
      width: n.w,
      height: n.h,
      rx: isBoundary ? 4 : 8,
      fill: isBoundary ? 'none' : '#000000',
      'fill-opacity': isBoundary ? undefined : 0.025,
      stroke: colors.stroke,
      'stroke-width': 1.5,
      'stroke-dasharray': isBoundary ? '8 5' : undefined,
      'pointer-events': 'none',
    }),
  ];
  let top = 10;
  let labelWidth = 0;
  const push = (text: string, font: Font, opacity?: number): void => {
    out.push(
      textLine(text, 12, top, font, { fill: colors.text, 'fill-opacity': opacity, 'pointer-events': 'none' }),
    );
    labelWidth = Math.max(labelWidth, measureText(text, font));
    top += lineHeight(font);
  };
  for (const line of name) push(line, FONTS.groupName);
  for (const line of meta) push(line, FONTS.groupMeta, 0.85);
  for (const line of description) push(line, FONTS.groupMeta, 0.85);
  if (opts.editor) {
    // The inside of a group stays clickable for the elements in it: only the border and the title are handles.
    out.push(
      el('rect', {
        x: 0,
        y: 0,
        width: n.w,
        height: n.h,
        fill: 'none',
        stroke: 'transparent',
        'stroke-width': 12,
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'stroke',
        'data-hit': 'node',
      }),
      el('rect', {
        x: 0,
        y: 0,
        width: round(Math.min(n.w, labelWidth + 24)),
        height: round(Math.min(n.h, top + 6)),
        fill: 'transparent',
        'pointer-events': 'all',
        'data-hit': 'node',
      }),
    );
  }
  return out;
}

/** The node drawn at the origin; callers position it with a transform. */
export function renderNodeBody(n: DiagramNode, opts: RenderOptions): VNode[] {
  if (n.type === 'boundary' || n.type === 'deploymentNode') return groupBody(n, opts);
  const colors = nodeColors(n);
  let body: { shapes: VNode[]; area: Area };
  if (n.type === 'person') body = personBody(n, colors);
  else if (n.shape === 'database') body = databaseBody(n, colors);
  else if (n.shape === 'queue') body = queueBody(n, colors);
  else body = boxBody(n, colors);
  const shapes = opts.editor ? body.shapes.map((s) => ({ ...s, attrs: { ...s.attrs, 'data-hit': 'node' } })) : body.shapes;
  return [...shapes, ...elementText(n, body.area, colors)];
}

/** Everything that affects how a node looks, apart from its position. */
export function nodeContentKey(n: DiagramNode): string {
  return [n.type, n.name, n.description, n.technology, n.external, n.shape, n.boundaryKind, n.w, n.h].join('\u0001');
}
