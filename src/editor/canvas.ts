import { t } from '../i18n';
import { MIN_SIZE, presetById, snapToGrid, type PresetId } from '../model/defaults';
import {
  areaOf,
  centerOf,
  collectDescendants,
  containsPoint,
  containsRect,
  projectOnSegment,
  rectFromPoints,
  rectOf,
  renderOrder,
  unionRects,
  withComputedParents,
  ancestorIds,
  type Point,
  type Rect,
} from '../model/geometry';
import { addNodes, createRelationship, extractClip, insertClip, moveNodes, patchRelationship, setNodeRect, topLevelIds } from '../model/ops';
import { isGroup, type Diagram, type DiagramNode } from '../model/types';
import {
  computeEdgeGeometries,
  dynamicIndexMap,
  edgeBetween,
  edgeContentKey,
  renderEdgeLabel,
  renderEdgeLine,
  type EdgeGeometry,
} from '../render/edges';
import { nodeContentKey, renderNodeBody } from '../render/shapes';
import { SVG_NS, el, toDom, type VNode } from '../render/vnode';
import { h, modKey } from './dom';
import { icon } from './icons';
import { InlineEditor, type EditTarget } from './inlineEdit';
import { nodeFromPreset } from './presets';
import { snapToOthers, type Guide } from './snapping';
import type { EditorState, Selection, Store, Viewport } from './store';

export const PRESET_MIME = 'application/x-c4-canvas-preset';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const DRAG_THRESHOLD = 3;
const ACCENT = '#2563eb';
const GUIDE_COLOR = '#e03131';
const ANCHOR_OFFSET = 18;

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const RESIZE_DIRS: readonly ResizeDir[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

interface Hit {
  kind: 'node' | 'edge' | 'edge-label' | 'resize' | 'connect' | 'edge-end';
  id: string;
  dir?: ResizeDir;
  end?: 'source' | 'target';
}

interface MoveInteraction {
  kind: 'move';
  startScreen: Point;
  startWorld: Point;
  origin: Diagram;
  ids: string[];
  moved: boolean;
  /** Clicking (without dragging) one node of a multi-selection selects just that node. */
  clickSelectId: string | null;
  duplicate: boolean;
  top: string[];
  bounds: Rect | null;
  others: Rect[];
  moving: Set<string>;
}

type Interaction =
  | { kind: 'pan'; startScreen: Point; startViewport: Viewport }
  | {
      kind: 'marquee';
      startScreen: Point;
      startWorld: Point;
      current: Point;
      additive: boolean;
      base: Selection;
      clickGroupId: string | null;
      moved: boolean;
    }
  | MoveInteraction
  | { kind: 'resize'; nodeId: string; dir: ResizeDir; startWorld: Point; origin: Rect; originDiagram: Diagram }
  | { kind: 'connect'; sourceId: string; current: Point; targetId: string | null }
  | { kind: 'reconnect'; relId: string; end: 'source' | 'target'; current: Point; targetId: string | null }
  | { kind: 'label'; relId: string; startScreen: Point; moved: boolean; originDiagram: Diagram; geometry: EdgeGeometry }
  | { kind: 'insert'; presetId: PresetId; startScreen: Point; startWorld: Point; current: Point; moved: boolean };

export interface CanvasHost {
  openFiles(files: File[]): void;
  openSample(): void;
}

interface NodeView {
  g: SVGGElement;
  key: string;
}

interface EdgeView {
  line: SVGGElement;
  label: SVGGElement;
  key: string;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function offsetRect(r: Rect, dx: number, dy: number): Rect {
  return { ...r, x: r.x + dx, y: r.y + dy };
}

function syncChildren(parent: Element, desired: Element[]): void {
  const current = parent.children;
  if (current.length === desired.length && desired.every((child, i) => current[i] === child)) return;
  parent.replaceChildren(...desired);
}

export class CanvasView {
  readonly element: HTMLDivElement;
  readonly editor: InlineEditor;
  private readonly svg: SVGSVGElement;
  private readonly gridPattern: SVGPatternElement;
  private readonly gridDot: SVGCircleElement;
  private readonly world: SVGGElement;
  private readonly layers: Record<'groups' | 'edges' | 'elements' | 'labels' | 'overlay', SVGGElement>;
  private readonly emptyState: HTMLDivElement;
  private readonly zoomLabel: HTMLButtonElement;
  private readonly nodeViews = new Map<string, NodeView>();
  private readonly edgeViews = new Map<string, EdgeView>();
  private interaction: Interaction | null = null;
  private hoverNodeId: string | null = null;
  private hoverEdgeId: string | null = null;
  private highlightId: string | null = null;
  private guides: Guide[] = [];
  private spacePressed = false;
  private framePending = false;
  private insertCount = 0;
  private fitted = false;
  private pendingFit = false;

  constructor(
    private readonly store: Store,
    private readonly host: CanvasHost,
  ) {
    this.svg = svg('svg', { class: 'canvas-svg' });
    this.gridPattern = svg('pattern', { id: 'c4-canvas-grid', patternUnits: 'userSpaceOnUse', width: 20, height: 20 });
    this.gridDot = svg('circle', { cx: 1, cy: 1, r: 1, class: 'grid-dot' });
    this.gridPattern.append(this.gridDot);
    const defs = svg('defs');
    defs.append(this.gridPattern);
    const grid = svg('rect', { width: '100%', height: '100%', fill: 'url(#c4-canvas-grid)' });
    this.world = svg('g');
    this.layers = {
      groups: svg('g', { class: 'layer-groups' }),
      edges: svg('g', { class: 'layer-edges' }),
      elements: svg('g', { class: 'layer-elements' }),
      labels: svg('g', { class: 'layer-labels' }),
      overlay: svg('g', { class: 'layer-overlay' }),
    };
    this.world.append(this.layers.groups, this.layers.edges, this.layers.elements, this.layers.labels, this.layers.overlay);
    this.svg.append(defs, grid, this.world);

    this.emptyState = h('div', { class: 'empty-state' });
    this.zoomLabel = h('button', { class: 'zoom-label', on: { click: () => this.zoomTo(1) } });
    const zoomControls = h('div', { class: 'zoom-controls' }, [
      h('button', { class: 'icon-button', on: { click: () => this.zoomBy(1 / 1.25) } }, [icon('minus')]),
      this.zoomLabel,
      h('button', { class: 'icon-button', on: { click: () => this.zoomBy(1.25) } }, [icon('plus')]),
      h('button', { class: 'icon-button', on: { click: () => this.zoomToFit() } }, [icon('fit')]),
    ]);
    this.element = h('div', { class: 'canvas' }, [this.svg, this.emptyState, zoomControls]);
    this.editor = new InlineEditor(this.element, store);
    this.refreshText();

    this.svg.addEventListener('pointerdown', this.onPointerDown);
    this.svg.addEventListener('pointermove', this.onPointerMove);
    this.svg.addEventListener('pointerup', this.onPointerUp);
    this.svg.addEventListener('pointercancel', this.onPointerCancel);
    this.svg.addEventListener('pointerleave', () => {
      if (!this.interaction && (this.hoverNodeId || this.hoverEdgeId)) {
        this.hoverNodeId = null;
        this.hoverEdgeId = null;
        this.scheduleRender();
      }
    });
    this.svg.addEventListener('dblclick', this.onDoubleClick);
    this.element.addEventListener('wheel', this.onWheel, { passive: false });
    this.element.addEventListener('dragover', this.onDragOver);
    this.element.addEventListener('drop', this.onDrop);

    store.subscribe(() => this.scheduleRender());
    new ResizeObserver(() => this.scheduleRender()).observe(this.element);
    this.scheduleRender();
  }

  /** Re-renders texts that depend on the UI language. */
  refreshText(): void {
    this.svg.setAttribute('aria-label', t('canvas.label'));
    const [minus, , plus, fit] = Array.from(this.element.querySelectorAll<HTMLButtonElement>('.zoom-controls button'));
    minus?.setAttribute('title', t('action.zoomOut'));
    plus?.setAttribute('title', t('action.zoomIn'));
    fit?.setAttribute('title', t('action.zoomFit'));
    this.zoomLabel.title = t('action.zoomReset');
    this.emptyState.replaceChildren(
      h('div', { class: 'empty-card' }, [
        h('h2', { text: t('empty.title') }),
        h('p', { text: t('empty.body') }),
        h('button', { class: 'button primary', text: t('empty.sample'), on: { click: () => this.host.openSample() } }),
        h('p', { class: 'empty-privacy', text: t('empty.privacy') }),
      ]),
    );
  }

  // ---- coordinates ---------------------------------------------------------------------------

  private screenPoint(e: { clientX: number; clientY: number }): Point {
    const r = this.svg.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private toWorld(p: Point): Point {
    const v = this.store.get().viewport;
    return { x: (p.x - v.x) / v.zoom, y: (p.y - v.y) / v.zoom };
  }

  /** The world point at the center of the visible area. */
  viewCenter(): Point {
    return this.toWorld({ x: this.svg.clientWidth / 2, y: this.svg.clientHeight / 2 });
  }

  // ---- viewport --------------------------------------------------------------------------------

  zoomAt(screen: Point, zoom: number): void {
    const v = this.store.get().viewport;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const wx = (screen.x - v.x) / v.zoom;
    const wy = (screen.y - v.y) / v.zoom;
    this.store.setViewport({ zoom: next, x: screen.x - wx * next, y: screen.y - wy * next });
  }

  zoomBy(factor: number): void {
    this.zoomAt({ x: this.svg.clientWidth / 2, y: this.svg.clientHeight / 2 }, this.store.get().viewport.zoom * factor);
  }

  zoomTo(zoom: number): void {
    this.zoomAt({ x: this.svg.clientWidth / 2, y: this.svg.clientHeight / 2 }, zoom);
  }

  zoomToRect(r: Rect | null, maxZoom = 1): void {
    const width = this.svg.clientWidth;
    const height = this.svg.clientHeight;
    if (!r || width === 0 || height === 0) return;
    const padding = 60;
    const zoom = Math.min(maxZoom, Math.max(MIN_ZOOM, Math.min((width - padding * 2) / Math.max(r.w, 1), (height - padding * 2) / Math.max(r.h, 1))));
    this.store.setViewport({ zoom, x: width / 2 - (r.x + r.w / 2) * zoom, y: height / 2 - (r.y + r.h / 2) * zoom });
  }

  zoomToFit(): void {
    this.zoomToRect(unionRects(this.store.get().diagram.nodes.map(rectOf)));
  }

  /** Fits the diagram once the canvas has a size (e.g. right after opening a file, or in a background tab). */
  requestFit(): void {
    this.pendingFit = true;
    this.scheduleRender();
  }

  zoomToSelection(): void {
    const { diagram, selection } = this.store.get();
    const rects = diagram.nodes.filter((n) => selection.nodeIds.includes(n.id)).map(rectOf);
    this.zoomToRect(unionRects(rects), MAX_ZOOM / 2);
  }

  setSpacePressed(pressed: boolean): void {
    if (this.spacePressed === pressed) return;
    this.spacePressed = pressed;
    this.updateCursor();
  }

  isInteracting(): boolean {
    return this.interaction !== null;
  }

  cancelInteraction(): boolean {
    if (!this.interaction) return false;
    this.interaction = null;
    this.guides = [];
    this.highlightId = null;
    this.store.cancelPreview();
    this.scheduleRender();
    return true;
  }

  startEdit(target: EditTarget): void {
    this.editor.start(target);
  }

  /** Adds a node from the palette, at the given world point or around the center of the view. */
  insertPreset(presetId: PresetId, at?: Point): void {
    let point = at;
    if (!point) {
      const center = this.viewCenter();
      const step = (this.insertCount++ % 6) * 24;
      point = { x: center.x + step, y: center.y + step };
    }
    const node = nodeFromPreset(presetId, point.x, point.y);
    const d = this.store.get().diagram;
    this.store.commit(addNodes(d, [node]), { selection: { nodeIds: [node.id], relIds: [] } });
    this.editor.start({ kind: 'node', id: node.id });
  }

  // ---- hit testing -----------------------------------------------------------------------------

  private hitTest(target: EventTarget | null): Hit | null {
    if (!(target instanceof Element)) return null;
    const hitEl = target.closest<SVGElement>('[data-hit]');
    if (!hitEl) return null;
    const kind = hitEl.dataset.hit;
    switch (kind) {
      case 'resize':
        return { kind, id: hitEl.dataset.nodeId ?? '', dir: hitEl.dataset.dir as ResizeDir };
      case 'connect':
        return { kind, id: hitEl.dataset.nodeId ?? '' };
      case 'edge-end':
        return { kind, id: hitEl.dataset.edgeId ?? '', end: hitEl.dataset.end === 'source' ? 'source' : 'target' };
      case 'node': {
        const id = hitEl.closest<SVGElement>('[data-node-id]')?.dataset.nodeId;
        return id ? { kind, id } : null;
      }
      case 'edge':
      case 'edge-label': {
        const id = hitEl.closest<SVGElement>('[data-edge-id]')?.dataset.edgeId;
        return id ? { kind, id } : null;
      }
      default:
        return null;
    }
  }

  private innermostGroupAt(p: Point, exclude: ReadonlySet<string> = new Set()): DiagramNode | null {
    let best: DiagramNode | null = null;
    for (const n of this.store.get().diagram.nodes) {
      if (!isGroup(n) || exclude.has(n.id) || !containsPoint(rectOf(n), p)) continue;
      if (!best || areaOf(rectOf(n)) < areaOf(rectOf(best))) best = n;
    }
    return best;
  }

  /** The topmost element at the point, or else the innermost group. */
  private nodeAt(p: Point, exclude: ReadonlySet<string>): DiagramNode | null {
    const ordered = renderOrder(this.store.get().diagram.nodes);
    for (let i = ordered.length - 1; i >= 0; i--) {
      const n = ordered[i]!;
      if (!isGroup(n) && !exclude.has(n.id) && containsPoint(rectOf(n), p)) return n;
    }
    return this.innermostGroupAt(p, exclude);
  }

  /** Nodes that cannot be the other end of a relationship from `id`: itself, what contains it, what it contains. */
  private relatives(id: string): Set<string> {
    const nodes = this.store.get().diagram.nodes;
    return new Set([...collectDescendants(nodes, [id]), ...ancestorIds(nodes, id)]);
  }

  // ---- pointer handling ------------------------------------------------------------------------

  private onPointerDown = (e: PointerEvent): void => {
    this.editor.commit();
    // Give the keyboard back to the canvas (Space to pan, Enter to rename) after using a panel or a button.
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    const state = this.store.get();
    const screen = this.screenPoint(e);
    if (e.button === 1 || (e.button === 0 && (this.spacePressed || state.tool.kind === 'hand'))) {
      e.preventDefault();
      this.capture(e);
      this.interaction = { kind: 'pan', startScreen: screen, startViewport: state.viewport };
      this.updateCursor();
      return;
    }
    if (e.button !== 0) return;
    this.capture(e);
    const world = this.toWorld(screen);

    if (state.tool.kind === 'insert') {
      this.interaction = { kind: 'insert', presetId: state.tool.presetId, startScreen: screen, startWorld: world, current: world, moved: false };
      return;
    }

    const hit = this.hitTest(e.target);
    switch (hit?.kind) {
      case 'resize': {
        const node = state.diagram.nodes.find((n) => n.id === hit.id);
        if (node && hit.dir) {
          this.interaction = { kind: 'resize', nodeId: node.id, dir: hit.dir, startWorld: world, origin: rectOf(node), originDiagram: state.diagram };
        }
        return;
      }
      case 'connect':
        this.interaction = { kind: 'connect', sourceId: hit.id, current: world, targetId: null };
        this.scheduleRender();
        return;
      case 'edge-end':
        this.interaction = { kind: 'reconnect', relId: hit.id, end: hit.end ?? 'target', current: world, targetId: null };
        return;
      case 'edge':
      case 'edge-label': {
        this.selectEdge(hit.id, e.shiftKey);
        const geometry = computeEdgeGeometries(state.diagram).get(hit.id);
        if (hit.kind === 'edge-label' && geometry && !e.shiftKey) {
          this.interaction = { kind: 'label', relId: hit.id, startScreen: screen, moved: false, originDiagram: state.diagram, geometry };
        }
        return;
      }
      case 'node':
        this.pressNode(hit.id, e, screen, world);
        return;
    }

    const group = this.innermostGroupAt(world);
    if (group && state.selection.nodeIds.includes(group.id) && !e.shiftKey) {
      this.startMove(state.selection.nodeIds, screen, world, null, e.altKey);
      return;
    }
    this.interaction = {
      kind: 'marquee',
      startScreen: screen,
      startWorld: world,
      current: world,
      additive: e.shiftKey,
      base: state.selection,
      clickGroupId: group?.id ?? null,
      moved: false,
    };
  };

  private capture(e: PointerEvent): void {
    try {
      this.svg.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be gone (e.g. synthetic events).
    }
  }

  private selectEdge(id: string, toggle: boolean): void {
    const { selection } = this.store.get();
    if (toggle) {
      const relIds = selection.relIds.includes(id) ? selection.relIds.filter((r) => r !== id) : [...selection.relIds, id];
      this.store.setSelection({ nodeIds: selection.nodeIds, relIds });
    } else {
      this.store.setSelection({ nodeIds: [], relIds: [id] });
    }
  }

  private pressNode(id: string, e: PointerEvent, screen: Point, world: Point): void {
    const { selection } = this.store.get();
    let clickSelectId: string | null = null;
    let ids: readonly string[];
    if (e.shiftKey) {
      const selected = selection.nodeIds.includes(id);
      ids = selected ? selection.nodeIds.filter((n) => n !== id) : [...selection.nodeIds, id];
      this.store.setSelection({ nodeIds: ids, relIds: selection.relIds });
      if (selected) return;
    } else if (!selection.nodeIds.includes(id)) {
      ids = [id];
      this.store.setSelection({ nodeIds: ids, relIds: [] });
    } else {
      ids = selection.nodeIds;
      clickSelectId = id;
    }
    this.startMove(ids, screen, world, clickSelectId, e.altKey);
  }

  private startMove(ids: readonly string[], screen: Point, world: Point, clickSelectId: string | null, duplicate: boolean): void {
    this.interaction = {
      kind: 'move',
      startScreen: screen,
      startWorld: world,
      origin: this.store.get().diagram,
      ids: [...ids],
      moved: false,
      clickSelectId,
      duplicate,
      top: [],
      bounds: null,
      others: [],
      moving: new Set(),
    };
  }

  private onPointerMove = (e: PointerEvent): void => {
    const it = this.interaction;
    const screen = this.screenPoint(e);
    if (!it) {
      this.updateHover(e, screen);
      return;
    }
    const world = this.toWorld(screen);
    const snapping = !modKey(e);
    const zoom = this.store.get().viewport.zoom;
    switch (it.kind) {
      case 'pan':
        this.store.setViewport({
          ...it.startViewport,
          x: it.startViewport.x + screen.x - it.startScreen.x,
          y: it.startViewport.y + screen.y - it.startScreen.y,
        });
        return;
      case 'marquee': {
        it.current = world;
        if (!it.moved && distance(screen, it.startScreen) < DRAG_THRESHOLD) return;
        it.moved = true;
        const area = rectFromPoints(it.startWorld, world);
        const inside = this.store
          .get()
          .diagram.nodes.filter((n) => containsRect(area, rectOf(n)))
          .map((n) => n.id);
        const nodeIds = it.additive ? [...new Set([...it.base.nodeIds, ...inside])] : inside;
        this.store.setSelection({ nodeIds, relIds: it.additive ? it.base.relIds : [] });
        return;
      }
      case 'move':
        this.dragMove(it, screen, world, snapping, zoom);
        return;
      case 'resize': {
        const node = it.originDiagram.nodes.find((n) => n.id === it.nodeId);
        if (!node) return;
        this.store.preview(setNodeRect(it.originDiagram, it.nodeId, this.resizedRect(it, node, world, snapping)));
        return;
      }
      case 'connect':
        it.current = world;
        it.targetId = this.nodeAt(world, this.relatives(it.sourceId))?.id ?? null;
        this.highlightId = it.targetId;
        this.scheduleRender();
        return;
      case 'reconnect': {
        it.current = world;
        const rel = this.store.get().diagram.relationships.find((r) => r.id === it.relId);
        if (!rel) return;
        const fixed = it.end === 'source' ? rel.targetId : rel.sourceId;
        it.targetId = this.nodeAt(world, this.relatives(fixed))?.id ?? null;
        this.highlightId = it.targetId;
        this.scheduleRender();
        return;
      }
      case 'label': {
        if (!it.moved && distance(screen, it.startScreen) < DRAG_THRESHOLD) return;
        it.moved = true;
        const { t: along } = projectOnSegment(world, it.geometry.p1, it.geometry.p2);
        this.store.preview(patchRelationship(it.originDiagram, it.relId, { labelT: Math.min(0.95, Math.max(0.05, along)) }));
        return;
      }
      case 'insert':
        it.current = world;
        if (!it.moved && distance(screen, it.startScreen) >= DRAG_THRESHOLD) it.moved = true;
        this.scheduleRender();
        return;
    }
  };

  private dragMove(it: MoveInteraction, screen: Point, world: Point, snapping: boolean, zoom: number): void {
    if (!it.moved) {
      if (distance(screen, it.startScreen) < DRAG_THRESHOLD) return;
      it.moved = true;
      if (it.duplicate) {
        const { diagram, nodeIds } = insertClip(it.origin, extractClip(it.origin, it.ids), 0, 0);
        it.origin = diagram;
        it.ids = topLevelIds(diagram, nodeIds);
        it.clickSelectId = null;
      }
      it.top = topLevelIds(it.origin, it.ids);
      it.moving = collectDescendants(it.origin.nodes, it.top);
      it.bounds = unionRects(it.origin.nodes.filter((n) => it.top.includes(n.id)).map(rectOf));
      it.others = it.origin.nodes.filter((n) => !it.moving.has(n.id)).map(rectOf);
    }
    if (!it.bounds) return;
    let dx = world.x - it.startWorld.x;
    let dy = world.y - it.startWorld.y;
    this.guides = [];
    if (snapping) {
      const snap = snapToOthers(offsetRect(it.bounds, dx, dy), it.others, 6 / zoom);
      dx = snap.snappedX ? dx + snap.dx : snapToGrid(it.bounds.x + dx) - it.bounds.x;
      dy = snap.snappedY ? dy + snap.dy : snapToGrid(it.bounds.y + dy) - it.bounds.y;
      this.guides = snap.guides;
    }
    dx = Math.round(dx);
    dy = Math.round(dy);
    const moved = offsetRect(it.bounds, dx, dy);
    const c = centerOf(moved);
    let target: DiagramNode | null = null;
    for (const n of it.origin.nodes) {
      if (!isGroup(n) || it.moving.has(n.id) || areaOf(rectOf(n)) <= areaOf(moved) || !containsPoint(rectOf(n), c)) continue;
      if (!target || areaOf(rectOf(n)) < areaOf(rectOf(target))) target = n;
    }
    this.highlightId = target?.id ?? null;
    this.store.preview(moveNodes(it.origin, it.top, dx, dy), { nodeIds: it.ids, relIds: [] });
  }

  private resizedRect(it: Extract<Interaction, { kind: 'resize' }>, node: DiagramNode, world: Point, snapping: boolean): Rect {
    const snap = (v: number): number => (snapping ? snapToGrid(v) : Math.round(v));
    const min = MIN_SIZE[node.type];
    const o = it.origin;
    const dx = world.x - it.startWorld.x;
    const dy = world.y - it.startWorld.y;
    let left = o.x;
    let top = o.y;
    let right = o.x + o.w;
    let bottom = o.y + o.h;
    if (it.dir.includes('e')) right = Math.max(left + min.w, snap(right + dx));
    if (it.dir.includes('w')) left = Math.min(right - min.w, snap(left + dx));
    if (it.dir.includes('s')) bottom = Math.max(top + min.h, snap(bottom + dy));
    if (it.dir.includes('n')) top = Math.min(bottom - min.h, snap(top + dy));
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  private onPointerUp = (e: PointerEvent): void => {
    const it = this.interaction;
    if (!it) return;
    this.interaction = null;
    this.guides = [];
    this.highlightId = null;
    const state = this.store.get();
    switch (it.kind) {
      case 'pan':
        break;
      case 'marquee':
        if (!it.moved) {
          if (it.clickGroupId) {
            const selected = it.base.nodeIds.includes(it.clickGroupId);
            const nodeIds = !it.additive ? [it.clickGroupId] : selected ? it.base.nodeIds.filter((id) => id !== it.clickGroupId) : [...it.base.nodeIds, it.clickGroupId];
            this.store.setSelection({ nodeIds, relIds: it.additive ? it.base.relIds : [] });
          } else if (!it.additive) {
            this.store.setSelection({ nodeIds: [], relIds: [] });
          }
        }
        break;
      case 'move':
        if (!it.moved) {
          if (it.clickSelectId) this.store.setSelection({ nodeIds: [it.clickSelectId], relIds: [] });
        } else {
          this.store.commit(withComputedParents(state.diagram), { selection: { nodeIds: it.ids, relIds: [] } });
        }
        break;
      case 'resize':
        this.store.commit(withComputedParents(state.diagram));
        break;
      case 'label':
        if (it.moved) this.store.commit(state.diagram);
        break;
      case 'connect':
        if (it.targetId) {
          const rel = createRelationship(state.diagram, it.sourceId, it.targetId, t('default.relationship'));
          this.store.commit({ ...state.diagram, relationships: [...state.diagram.relationships, rel] }, { selection: { nodeIds: [], relIds: [rel.id] } });
          this.editor.start({ kind: 'edge', id: rel.id });
        }
        break;
      case 'reconnect':
        if (it.targetId) {
          const patch = it.end === 'source' ? { sourceId: it.targetId } : { targetId: it.targetId };
          this.store.commit(patchRelationship(state.diagram, it.relId, patch));
        }
        break;
      case 'insert':
        this.finishInsert(it, e);
        break;
    }
    this.updateCursor();
    this.scheduleRender();
  };

  private finishInsert(it: Extract<Interaction, { kind: 'insert' }>, e: PointerEvent): void {
    const preset = presetById(it.presetId);
    if (!preset) return;
    let node = nodeFromPreset(it.presetId, it.startWorld.x, it.startWorld.y);
    if (it.moved) {
      const r = rectFromPoints(it.startWorld, it.current);
      const min = MIN_SIZE[preset.type];
      const snap = (v: number): number => (modKey(e) ? Math.round(v) : snapToGrid(v));
      node = { ...node, x: snap(r.x), y: snap(r.y), w: Math.max(min.w, snap(r.w)), h: Math.max(min.h, snap(r.h)) };
    }
    this.store.commit(addNodes(this.store.get().diagram, [node]), { selection: { nodeIds: [node.id], relIds: [] } });
    this.store.setTool({ kind: 'select' });
    this.editor.start({ kind: 'node', id: node.id });
  }

  private onPointerCancel = (): void => {
    this.cancelInteraction();
  };

  private updateHover(e: PointerEvent, screen: Point): void {
    const state = this.store.get();
    let nodeId: string | null = null;
    let edgeId: string | null = null;
    if (state.tool.kind === 'select' && !this.spacePressed) {
      const hit = this.hitTest(e.target);
      if (hit?.kind === 'node' || hit?.kind === 'connect' || hit?.kind === 'resize') nodeId = hit.id;
      if (hit?.kind === 'edge' || hit?.kind === 'edge-label') edgeId = hit.id;
      // Keep the anchors of the hovered node while the pointer travels from the node to them.
      if (nodeId === null && this.hoverNodeId !== null) {
        const current = state.diagram.nodes.find((n) => n.id === this.hoverNodeId);
        const margin = (ANCHOR_OFFSET + 12) / state.viewport.zoom;
        if (current && containsPoint({ x: current.x - margin, y: current.y - margin, w: current.w + margin * 2, h: current.h + margin * 2 }, this.toWorld(screen))) {
          nodeId = current.id;
          if (isGroup(current) && containsPoint(rectOf(current), this.toWorld(screen))) {
            // Inside a group but not on its border: release it so that elements inside get the hover.
            const inner = { x: current.x + margin, y: current.y + margin, w: current.w - margin * 2, h: current.h - margin * 2 };
            if (inner.w > 0 && inner.h > 0 && containsPoint(inner, this.toWorld(screen))) nodeId = null;
          }
        }
      }
    }
    if (nodeId !== this.hoverNodeId || edgeId !== this.hoverEdgeId) {
      this.hoverNodeId = nodeId;
      this.hoverEdgeId = edgeId;
      this.scheduleRender();
    }
  }

  private onDoubleClick = (e: MouseEvent): void => {
    // Pointer capture retargets click events to the <svg>, so look up what is under the pointer.
    const hit = this.hitTest(document.elementFromPoint(e.clientX, e.clientY));
    if (hit?.kind === 'node') this.editor.start({ kind: 'node', id: hit.id });
    else if (hit?.kind === 'edge' || hit?.kind === 'edge-label') this.editor.start({ kind: 'edge', id: hit.id });
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.editor.commit();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.svg.clientHeight : 1;
    let dx = e.deltaX * unit;
    let dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) {
      const clamped = Math.max(-50, Math.min(50, dy));
      this.zoomAt(this.screenPoint(e), this.store.get().viewport.zoom * Math.exp(-clamped * 0.01));
      return;
    }
    if (e.shiftKey && dx === 0) {
      dx = dy;
      dy = 0;
    }
    const v = this.store.get().viewport;
    this.store.setViewport({ ...v, x: v.x - dx, y: v.y - dy });
  };

  private onDragOver = (e: DragEvent): void => {
    const types = e.dataTransfer?.types ?? [];
    if (types.includes(PRESET_MIME) || types.includes('Files')) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    }
  };

  private onDrop = (e: DragEvent): void => {
    const data = e.dataTransfer;
    if (!data) return;
    const presetId = data.getData(PRESET_MIME);
    if (presetId && presetById(presetId)) {
      e.preventDefault();
      this.insertPreset(presetId as PresetId, this.toWorld(this.screenPoint(e)));
      return;
    }
    if (data.files.length > 0) {
      e.preventDefault();
      this.host.openFiles(Array.from(data.files));
    }
  };

  // ---- rendering -------------------------------------------------------------------------------

  private scheduleRender(): void {
    if (this.framePending) return;
    this.framePending = true;
    const run = (): void => {
      this.framePending = false;
      this.render();
    };
    // Hidden documents get no animation frames; still keep the canvas current.
    if (document.hidden) setTimeout(run, 16);
    else requestAnimationFrame(run);
  }

  /** Fits the view on the first render with a size, or after `requestFit`. */
  private applyPendingFit(): void {
    const width = this.svg.clientWidth;
    if (width === 0 || (this.fitted && !this.pendingFit)) return;
    this.fitted = true;
    this.pendingFit = false;
    if (this.store.get().diagram.nodes.length > 0) this.zoomToFit();
    else this.store.setViewport({ x: width / 2, y: this.svg.clientHeight / 3, zoom: 1 });
  }

  private render(): void {
    this.applyPendingFit();
    const state = this.store.get();
    const { viewport } = state;
    this.world.setAttribute('transform', `translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`);
    const spacing = (viewport.zoom >= 0.5 ? 20 : 100) * viewport.zoom;
    this.gridPattern.setAttribute('width', String(spacing));
    this.gridPattern.setAttribute('height', String(spacing));
    this.gridPattern.setAttribute('x', String(((viewport.x % spacing) + spacing) % spacing));
    this.gridPattern.setAttribute('y', String(((viewport.y % spacing) + spacing) % spacing));
    this.gridDot.setAttribute('r', String(Math.max(0.7, Math.min(1.3, viewport.zoom))));
    this.renderNodes(state.diagram);
    this.renderEdges(state.diagram);
    this.renderOverlay(state);
    this.emptyState.hidden = state.diagram.nodes.length > 0;
    this.zoomLabel.textContent = `${Math.round(viewport.zoom * 100)}%`;
    this.updateCursor();
  }

  private renderNodes(d: Diagram): void {
    const groups: SVGGElement[] = [];
    const elements: SVGGElement[] = [];
    const alive = new Set<string>();
    for (const n of renderOrder(d.nodes)) {
      alive.add(n.id);
      let view = this.nodeViews.get(n.id);
      if (!view) {
        const g = svg('g', { 'data-node-id': n.id, class: 'node' });
        view = { g, key: '' };
        this.nodeViews.set(n.id, view);
      }
      const key = nodeContentKey(n);
      if (view.key !== key) {
        view.g.replaceChildren(...renderNodeBody(n, { editor: true }).map(toDom));
        view.key = key;
      }
      const transform = `translate(${n.x} ${n.y})`;
      if (view.g.getAttribute('transform') !== transform) view.g.setAttribute('transform', transform);
      (isGroup(n) ? groups : elements).push(view.g);
    }
    for (const [id, view] of this.nodeViews) {
      if (!alive.has(id)) {
        view.g.remove();
        this.nodeViews.delete(id);
      }
    }
    syncChildren(this.layers.groups, groups);
    syncChildren(this.layers.elements, elements);
  }

  private renderEdges(d: Diagram): void {
    const geometries = computeEdgeGeometries(d);
    const indexes = d.level === 'dynamic' ? dynamicIndexMap(d) : null;
    const lines: SVGGElement[] = [];
    const labels: SVGGElement[] = [];
    const alive = new Set<string>();
    for (const r of d.relationships) {
      alive.add(r.id);
      let view = this.edgeViews.get(r.id);
      if (!view) {
        view = { line: svg('g', { 'data-edge-id': r.id }), label: svg('g', { 'data-edge-id': r.id }), key: '' };
        this.edgeViews.set(r.id, view);
      }
      const g = geometries.get(r.id);
      const index = indexes?.get(r.id);
      const key = g ? edgeContentKey(r, g, index) : '';
      if (view.key !== key) {
        view.line.replaceChildren(...(g ? renderEdgeLine(r, g, { editor: true }) : []).map(toDom));
        view.label.replaceChildren(...((g && renderEdgeLabel(r, g, { editor: true }, index)?.nodes) || []).map(toDom));
        view.key = key;
      }
      lines.push(view.line);
      labels.push(view.label);
    }
    for (const [id, view] of this.edgeViews) {
      if (!alive.has(id)) {
        view.line.remove();
        view.label.remove();
        this.edgeViews.delete(id);
      }
    }
    syncChildren(this.layers.edges, lines);
    syncChildren(this.layers.labels, labels);
  }

  private renderOverlay(state: EditorState): void {
    const { diagram, selection, viewport } = state;
    const z = viewport.zoom;
    const px = (v: number): number => v / z;
    const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
    const out: VNode[] = [];
    const outline = (r: Rect, attrs: Record<string, string | number> = {}): VNode =>
      el('rect', {
        x: r.x,
        y: r.y,
        width: r.w,
        height: r.h,
        fill: 'none',
        stroke: ACCENT,
        'stroke-width': 1.5,
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'none',
        ...attrs,
      });
    const it = this.interaction;

    if (this.highlightId) {
      const n = byId.get(this.highlightId);
      if (n) {
        const grow = px(4);
        out.push(
          outline(
            { x: n.x - grow, y: n.y - grow, w: n.w + grow * 2, h: n.h + grow * 2 },
            { 'stroke-width': 2, fill: ACCENT, 'fill-opacity': isGroup(n) ? 0.05 : 0, rx: px(6) },
          ),
        );
      }
    }

    if (this.hoverNodeId && !selection.nodeIds.includes(this.hoverNodeId) && !it) {
      const n = byId.get(this.hoverNodeId);
      if (n) out.push(outline(rectOf(n), { 'stroke-opacity': 0.6 }));
    }

    const geometries = selection.relIds.length > 0 || this.hoverEdgeId || it?.kind === 'reconnect' ? computeEdgeGeometries(diagram) : null;
    if (this.hoverEdgeId && geometries && !selection.relIds.includes(this.hoverEdgeId)) {
      const g = geometries.get(this.hoverEdgeId);
      if (g) out.push(el('line', { x1: g.p1.x, y1: g.p1.y, x2: g.p2.x, y2: g.p2.y, stroke: ACCENT, 'stroke-opacity': 0.5, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    }

    for (const id of selection.nodeIds) {
      const n = byId.get(id);
      if (n) out.push(outline(rectOf(n)));
    }
    for (const id of selection.relIds) {
      const g = geometries?.get(id);
      if (!g) continue;
      out.push(el('line', { x1: g.p1.x, y1: g.p1.y, x2: g.p2.x, y2: g.p2.y, stroke: ACCENT, 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
      if (selection.relIds.length === 1 && !it) {
        for (const [end, p] of [['source', g.p1], ['target', g.p2]] as const) {
          out.push(
            el('circle', {
              cx: p.x,
              cy: p.y,
              r: px(6),
              fill: '#ffffff',
              stroke: ACCENT,
              'stroke-width': 1.5,
              'vector-effect': 'non-scaling-stroke',
              'data-hit': 'edge-end',
              'data-edge-id': id,
              'data-end': end,
              class: 'edge-end-handle',
            }),
          );
        }
      }
    }

    const single = selection.nodeIds.length === 1 && selection.relIds.length === 0 ? byId.get(selection.nodeIds[0]!) : undefined;
    if (single && (!it || it.kind === 'resize')) {
      const size = px(8);
      for (const dir of RESIZE_DIRS) {
        const hx = dir.includes('w') ? single.x : dir.includes('e') ? single.x + single.w : single.x + single.w / 2;
        const hy = dir.includes('n') ? single.y : dir.includes('s') ? single.y + single.h : single.y + single.h / 2;
        out.push(
          el('rect', {
            x: hx - size / 2,
            y: hy - size / 2,
            width: size,
            height: size,
            fill: '#ffffff',
            stroke: ACCENT,
            'stroke-width': 1,
            'vector-effect': 'non-scaling-stroke',
            'data-hit': 'resize',
            'data-node-id': single.id,
            'data-dir': dir,
            class: `resize-handle resize-${dir}`,
          }),
        );
      }
    }

    const anchorNodeId = it?.kind === 'connect' ? null : !it && state.tool.kind === 'select' ? this.hoverNodeId : null;
    const anchorNode = anchorNodeId ? byId.get(anchorNodeId) : undefined;
    if (anchorNode) {
      const c = centerOf(rectOf(anchorNode));
      const offset = px(ANCHOR_OFFSET);
      const points: Point[] = [
        { x: c.x, y: anchorNode.y - offset },
        { x: anchorNode.x + anchorNode.w + offset, y: c.y },
        { x: c.x, y: anchorNode.y + anchorNode.h + offset },
        { x: anchorNode.x - offset, y: c.y },
      ];
      for (const p of points) {
        out.push(
          el('g', { 'data-hit': 'connect', 'data-node-id': anchorNode.id, class: 'connect-anchor' }, [
            el('circle', { cx: p.x, cy: p.y, r: px(11), fill: 'transparent' }),
            el('circle', { cx: p.x, cy: p.y, r: px(5), fill: '#ffffff', stroke: ACCENT, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }),
          ]),
        );
      }
    }

    if (it?.kind === 'connect' || it?.kind === 'reconnect') {
      let from: Point | null = null;
      if (it.kind === 'connect') {
        const source = byId.get(it.sourceId);
        const target = it.targetId ? byId.get(it.targetId) : undefined;
        if (source) {
          const line = target ? edgeBetween(rectOf(source), rectOf(target), 0, true) : null;
          from = line?.p1 ?? centerOf(rectOf(source));
          const to = line?.p2 ?? it.current;
          out.push(this.previewLine(from, to, px));
        }
      } else {
        const rel = diagram.relationships.find((r) => r.id === it.relId);
        const g = rel ? geometries?.get(rel.id) : undefined;
        if (rel && g) {
          from = it.end === 'source' ? g.p2 : g.p1;
          out.push(this.previewLine(from, it.current, px));
        }
      }
    }

    for (const guide of this.guides) {
      const attrs = { stroke: GUIDE_COLOR, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' };
      out.push(
        guide.axis === 'x'
          ? el('line', { x1: guide.position, y1: guide.start - px(8), x2: guide.position, y2: guide.end + px(8), ...attrs })
          : el('line', { x1: guide.start - px(8), y1: guide.position, x2: guide.end + px(8), y2: guide.position, ...attrs }),
      );
    }

    if (it?.kind === 'marquee' && it.moved) {
      out.push(outline(rectFromPoints(it.startWorld, it.current), { fill: ACCENT, 'fill-opacity': 0.08, 'stroke-width': 1 }));
    }
    if (it?.kind === 'insert' && it.moved) {
      out.push(outline(rectFromPoints(it.startWorld, it.current), { 'stroke-dasharray': '6 4' }));
    }

    this.layers.overlay.replaceChildren(...out.map(toDom));
  }

  private previewLine(from: Point, to: Point, px: (v: number) => number): VNode {
    const len = Math.max(1, distance(from, to));
    const ux = (to.x - from.x) / len;
    const uy = (to.y - from.y) / len;
    const a = px(10);
    const w = px(5);
    return el('g', { 'pointer-events': 'none' }, [
      el('line', { x1: from.x, y1: from.y, x2: to.x - ux * a * 0.8, y2: to.y - uy * a * 0.8, stroke: ACCENT, 'stroke-width': 2, 'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke' }),
      el('polygon', {
        points: `${to.x},${to.y} ${to.x - ux * a - uy * w},${to.y - uy * a + ux * w} ${to.x - ux * a + uy * w},${to.y - uy * a - ux * w}`,
        fill: ACCENT,
      }),
    ]);
  }

  private updateCursor(): void {
    const tool = this.store.get().tool;
    const it = this.interaction;
    let cursor = '';
    if (it?.kind === 'pan') cursor = 'grabbing';
    else if (this.spacePressed || tool.kind === 'hand') cursor = 'grab';
    else if (tool.kind === 'insert' || it?.kind === 'connect' || it?.kind === 'reconnect') cursor = 'crosshair';
    else if (it?.kind === 'move' && it.moved) cursor = 'move';
    if (this.element.dataset.cursor !== cursor) this.element.dataset.cursor = cursor;
  }
}
