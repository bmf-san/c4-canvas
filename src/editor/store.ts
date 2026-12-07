import type { PresetId } from '../model/defaults';
import type { Diagram } from '../model/types';

export interface Selection {
  nodeIds: readonly string[];
  relIds: readonly string[];
}

export const EMPTY_SELECTION: Selection = { nodeIds: [], relIds: [] };

/** screen = world * zoom + (x, y) */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export type Tool = { kind: 'select' } | { kind: 'hand' } | { kind: 'insert'; presetId: PresetId };

export interface EditorState {
  diagram: Diagram;
  selection: Selection;
  viewport: Viewport;
  tool: Tool;
}

interface Snapshot {
  diagram: Diagram;
  selection: Selection;
}

export interface CommitOptions {
  selection?: Selection;
  /** Consecutive commits with the same key (e.g. typing in one field) become a single undo step. */
  coalesceKey?: string;
}

type Listener = (state: EditorState, previous: EditorState) => void;

const HISTORY_LIMIT = 200;
const COALESCE_MS = 1500;

export function sanitizeSelection(selection: Selection, d: Diagram): Selection {
  const nodeIds = selection.nodeIds.filter((id) => d.nodes.some((n) => n.id === id));
  const relIds = selection.relIds.filter((id) => d.relationships.some((r) => r.id === id));
  return nodeIds.length === selection.nodeIds.length && relIds.length === selection.relIds.length
    ? selection
    : { nodeIds, relIds };
}

export class Store {
  private state: EditorState;
  /** The last diagram in the history; differs from state.diagram while a drag is being previewed. */
  private committed: Diagram;
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private lastCoalesce: { key: string; at: number } | null = null;
  private readonly listeners = new Set<Listener>();

  constructor(initial: EditorState) {
    this.state = initial;
    this.committed = initial.diagram;
  }

  get(): EditorState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(next: EditorState): void {
    const previous = this.state;
    this.state = next;
    for (const listener of this.listeners) listener(next, previous);
  }

  setSelection(selection: Selection): void {
    this.emit({ ...this.state, selection: sanitizeSelection(selection, this.state.diagram) });
  }

  setViewport(viewport: Viewport): void {
    this.emit({ ...this.state, viewport });
  }

  setTool(tool: Tool): void {
    this.emit({ ...this.state, tool });
  }

  /** Shows an in-progress change (e.g. while dragging) without recording it. */
  preview(diagram: Diagram, selection?: Selection): void {
    this.emit({ ...this.state, diagram, selection: selection ?? this.state.selection });
  }

  cancelPreview(): void {
    if (this.state.diagram !== this.committed) {
      this.emit({ ...this.state, diagram: this.committed, selection: sanitizeSelection(this.state.selection, this.committed) });
    }
  }

  commit(diagram: Diagram, options: CommitOptions = {}): void {
    const selection = sanitizeSelection(options.selection ?? this.state.selection, diagram);
    if (diagram === this.committed) {
      this.emit({ ...this.state, diagram, selection });
      return;
    }
    const now = Date.now();
    const coalesce =
      options.coalesceKey !== undefined &&
      this.lastCoalesce !== null &&
      this.lastCoalesce.key === options.coalesceKey &&
      now - this.lastCoalesce.at < COALESCE_MS;
    if (!coalesce) {
      this.past.push({ diagram: this.committed, selection: this.state.selection });
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
    }
    this.lastCoalesce = options.coalesceKey !== undefined ? { key: options.coalesceKey, at: now } : null;
    this.future = [];
    this.committed = diagram;
    this.emit({ ...this.state, diagram, selection });
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): void {
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push({ diagram: this.committed, selection: this.state.selection });
    this.restore(previous);
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push({ diagram: this.committed, selection: this.state.selection });
    this.restore(next);
  }

  private restore(snapshot: Snapshot): void {
    this.lastCoalesce = null;
    this.committed = snapshot.diagram;
    this.emit({ ...this.state, diagram: snapshot.diagram, selection: sanitizeSelection(snapshot.selection, snapshot.diagram) });
  }
}
