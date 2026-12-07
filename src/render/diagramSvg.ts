import { collectDescendants, rectOf, renderOrder, unionRects, type Rect } from '../model/geometry';
import { isGroup, type Diagram } from '../model/types';
import { t, type Lang, type MessageKey } from '../i18n';
import { computeEdgeGeometries, dynamicIndexMap, renderEdgeLabel, renderEdgeLine } from './edges';
import { lineHeight, renderNodeBody, round, textLine } from './shapes';
import { BOUNDARY_COLOR, DEPLOYMENT_NODE_COLOR, EDGE_COLOR, FONTS, nodeColors } from './style';
import { FONT_FAMILY, measureText } from './text';
import { el, toXml, type VNode } from './vnode';

export interface SvgExportOptions {
  background: 'white' | 'transparent';
  includeTitle: boolean;
  includeLegend: boolean;
  /** Export only these nodes (with their nested nodes). */
  nodeIds?: readonly string[];
  /** JSON of the diagram to store in <metadata>, so the file can be opened again. */
  embeddedModel?: string;
  lang: Lang;
}

export interface SvgExport {
  svg: string;
  width: number;
  height: number;
}

export const SVG_MODEL_TAG = 'c4canvas:model';
const SVG_MODEL_NS = 'urn:c4-canvas:model';
const PADDING = 32;

export function subsetDiagram(d: Diagram, nodeIds: readonly string[] | undefined): Diagram {
  if (!nodeIds || nodeIds.length === 0) return d;
  const ids = collectDescendants(d.nodes, nodeIds);
  return {
    ...d,
    nodes: d.nodes.filter((n) => ids.has(n.id)),
    relationships: d.relationships.filter((r) => ids.has(r.sourceId) && ids.has(r.targetId)),
  };
}

interface Scene {
  layers: VNode[];
  bounds: Rect | null;
}

function renderScene(d: Diagram): Scene {
  const opts = { editor: false };
  const ordered = renderOrder(d.nodes);
  const nodeLayer = (filter: (isGroupNode: boolean) => boolean): VNode[] =>
    ordered
      .filter((n) => filter(isGroup(n)))
      .map((n) => el('g', { transform: `translate(${round(n.x)} ${round(n.y)})` }, renderNodeBody(n, opts)));
  const geometries = computeEdgeGeometries(d);
  const indexes = d.level === 'dynamic' ? dynamicIndexMap(d) : null;
  const lines: VNode[] = [];
  const labels: VNode[] = [];
  const rects: Rect[] = d.nodes.map(rectOf);
  for (const r of d.relationships) {
    const g = geometries.get(r.id);
    if (!g) continue;
    lines.push(...renderEdgeLine(r, g, opts));
    const label = renderEdgeLabel(r, g, opts, indexes?.get(r.id));
    if (label) {
      labels.push(...label.nodes);
      rects.push(label.bounds);
    }
  }
  return {
    layers: [
      el('g', {}, nodeLayer((group) => group)),
      el('g', {}, lines),
      el('g', {}, nodeLayer((group) => !group)),
      el('g', {}, labels),
    ],
    bounds: unionRects(rects),
  };
}

interface LegendEntry {
  label: MessageKey;
  swatch: (x: number, y: number) => VNode;
}

function swatchBox(type: 'person' | 'system' | 'container' | 'component', external: boolean) {
  return (x: number, y: number): VNode => {
    const c = nodeColors({ type, external });
    return el('rect', { x, y, width: 28, height: 18, rx: 3, fill: c.fill, stroke: c.stroke, 'stroke-width': 1 });
  };
}

function legendEntries(d: Diagram): LegendEntry[] {
  const has = (predicate: (n: Diagram['nodes'][number]) => boolean): boolean => d.nodes.some(predicate);
  const entries: LegendEntry[] = [];
  for (const type of ['person', 'system', 'container', 'component'] as const) {
    if (has((n) => n.type === type && !n.external)) entries.push({ label: `legend.${type}`, swatch: swatchBox(type, false) });
    if (has((n) => n.type === type && n.external)) entries.push({ label: `legend.${type}Ext`, swatch: swatchBox(type, true) });
  }
  if (has((n) => n.type === 'boundary')) {
    entries.push({
      label: 'legend.boundary',
      swatch: (x, y) =>
        el('rect', { x, y, width: 28, height: 18, rx: 2, fill: 'none', stroke: BOUNDARY_COLOR, 'stroke-dasharray': '4 3' }),
    });
  }
  if (has((n) => n.type === 'deploymentNode')) {
    entries.push({
      label: 'legend.deploymentNode',
      swatch: (x, y) => el('rect', { x, y, width: 28, height: 18, rx: 3, fill: 'none', stroke: DEPLOYMENT_NODE_COLOR }),
    });
  }
  if (d.relationships.length > 0) {
    entries.push({
      label: 'legend.relationship',
      swatch: (x, y) =>
        el('g', {}, [
          el('line', { x1: x, y1: y + 9, x2: x + 21, y2: y + 9, stroke: EDGE_COLOR, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }),
          el('polygon', { points: `${x + 28},${y + 9} ${x + 20},${y + 5} ${x + 20},${y + 13}`, fill: EDGE_COLOR }),
        ]),
    });
  }
  return entries;
}

function renderLegend(d: Diagram, maxWidth: number, lang: Lang): { node: VNode; w: number; h: number } | null {
  const entries = legendEntries(d);
  if (entries.length === 0) return null;
  const rowHeight = 26;
  const titleFont = { ...FONTS.legend, weight: 700 };
  const title = t('legend.title', undefined, lang);
  const children: VNode[] = [textLine(title, 0, 0, titleFont, { fill: '#333333' })];
  let x = 0;
  let y = lineHeight(titleFont) + 6;
  let width = measureText(title, titleFont);
  for (const entry of entries) {
    const label = t(entry.label, undefined, lang);
    const entryWidth = 28 + 8 + measureText(label, FONTS.legend) + 20;
    if (x > 0 && x + entryWidth > maxWidth) {
      x = 0;
      y += rowHeight;
    }
    children.push(entry.swatch(x, y), textLine(label, x + 36, y + 9 - lineHeight(FONTS.legend) / 2, FONTS.legend, { fill: '#333333' }));
    x += entryWidth;
    width = Math.max(width, x - 20);
  }
  return { node: el('g', {}, children), w: width, h: y + rowHeight - 8 };
}

export function renderDiagramSvg(source: Diagram, opts: SvgExportOptions): SvgExport {
  const d = subsetDiagram(source, opts.nodeIds);
  const scene = renderScene(d);
  const bounds = scene.bounds ?? { x: 0, y: 0, w: 200, h: 100 };

  const title = opts.includeTitle ? d.title.trim() : '';
  const subtitle = opts.includeTitle ? `[${t(`level.${d.level}`, undefined, opts.lang)}]` : '';
  const headerHeight = title ? lineHeight(FONTS.title) + lineHeight(FONTS.subtitle) + 16 : subtitle ? lineHeight(FONTS.subtitle) + 12 : 0;
  const titleWidth = Math.max(title ? measureText(title, FONTS.title) : 0, subtitle ? measureText(subtitle, FONTS.subtitle) : 0);
  const legend = opts.includeLegend ? renderLegend(d, Math.max(bounds.w, 480), opts.lang) : null;

  const contentWidth = Math.max(bounds.w, titleWidth, legend?.w ?? 0);
  const width = Math.ceil(contentWidth + PADDING * 2);
  const height = Math.ceil(PADDING + headerHeight + bounds.h + (legend ? 28 + legend.h : 0) + PADDING);

  const children: VNode[] = [];
  if (opts.embeddedModel !== undefined) {
    children.push(el('metadata', {}, [el(SVG_MODEL_TAG, { 'xmlns:c4canvas': SVG_MODEL_NS }, [opts.embeddedModel])]));
  }
  if (opts.background === 'white') children.push(el('rect', { x: 0, y: 0, width, height, fill: '#FFFFFF' }));
  if (title) children.push(textLine(title, PADDING, PADDING, FONTS.title, { fill: '#111111' }));
  if (subtitle) {
    const top = PADDING + (title ? lineHeight(FONTS.title) + 2 : 0);
    children.push(textLine(subtitle, PADDING, top, FONTS.subtitle, { fill: '#666666' }));
  }
  children.push(
    el('g', { transform: `translate(${round(PADDING - bounds.x)} ${round(PADDING + headerHeight - bounds.y)})` }, scene.layers),
  );
  if (legend) {
    children.push(el('g', { transform: `translate(${PADDING} ${round(PADDING + headerHeight + bounds.h + 28)})` }, [legend.node]));
  }

  const root = el(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width,
      height,
      viewBox: `0 0 ${width} ${height}`,
      'font-family': FONT_FAMILY,
    },
    children,
  );
  return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(root)}\n`, width, height };
}
