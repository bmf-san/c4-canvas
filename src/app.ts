import { getLang, onLangChange, setLang, t } from './i18n';
import { emptyDiagram, PRESETS } from './model/defaults';
import { withComputedParents } from './model/geometry';
import { deleteItems, extractClip, insertClip, moveNodes, topLevelIds, type Clip } from './model/ops';
import { sampleDiagram } from './model/sample';
import { DiagramFormatError, parseDiagram } from './model/validate';
import type { Diagram } from './model/types';
import { downloadBlob, fileName } from './io/exporters';
import { readDiagramFile } from './io/files';
import { toJson } from './io/json';
import { decodeShareFragment, encodeShareFragment, hasShareFragment } from './io/share';
import { loadStoredDiagram, storeDiagram } from './io/storage';
import { CanvasView } from './editor/canvas';
import { ExportDialog, HelpDialog } from './editor/dialogs';
import { h, isEditableTarget, modKey } from './editor/dom';
import { Inspector } from './editor/inspector';
import { Palette } from './editor/palette';
import { EMPTY_SELECTION, Store, type Tool } from './editor/store';
import { toast } from './editor/toast';
import { TopBar } from './editor/topbar';

const CLIP_FORMAT = 'c4-canvas-clip';
const LONG_URL = 8000;

function isActivatable(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a[href], summary, [role="button"]') !== null;
}

function errorReason(error: unknown): string {
  if (error instanceof DiagramFormatError) return t(`error.${error.reason}`);
  // Anything else is unexpected (a bug, or a corrupted file): keep the details for debugging.
  if (!(error instanceof SyntaxError)) console.error(error);
  return t('error.unknown');
}

export class App {
  private readonly store: Store;
  private readonly canvas: CanvasView;
  private readonly palette: Palette;
  private readonly inspector: Inspector;
  private readonly topbar: TopBar;
  private readonly exportDialog: ExportDialog;
  private readonly helpDialog: HelpDialog;
  private readonly fileInput: HTMLInputElement;
  private clipboard: Clip | null = null;
  private pasteCount = 0;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(root: HTMLElement) {
    const initial = loadStoredDiagram() ?? emptyDiagram(t('default.title'));
    this.store = new Store({ diagram: initial, selection: EMPTY_SELECTION, viewport: { x: 0, y: 0, zoom: 1 }, tool: { kind: 'select' } });
    this.canvas = new CanvasView(this.store, {
      openFiles: (files) => void this.openFiles(files),
      openSample: () => this.loadSample(),
    });
    this.palette = new Palette((id) => this.canvas.insertPreset(id));
    this.inspector = new Inspector(this.store, {
      deleteSelection: () => this.deleteSelection(),
      duplicateSelection: () => this.duplicateSelection(),
    });
    this.topbar = new TopBar(this.store, {
      newDiagram: () => this.newDiagram(),
      open: () => this.fileInput.click(),
      save: () => this.save(),
      exportDialog: () => this.openExport(),
      share: () => void this.share(),
      help: () => this.helpDialog.open(),
      toggleLanguage: () => setLang(getLang() === 'ja' ? 'en' : 'ja'),
      undo: () => this.undo(),
      redo: () => this.redo(),
      setTool: (tool) => this.setTool(tool),
    });
    this.exportDialog = new ExportDialog(this.store);
    this.helpDialog = new HelpDialog();
    this.fileInput = h('input', {
      attrs: { type: 'file', accept: '.json,.md,.markdown,.svg,.png', hidden: true },
      on: {
        change: () => {
          const files = Array.from(this.fileInput.files ?? []);
          this.fileInput.value = '';
          if (files.length > 0) void this.openFiles(files);
        },
      },
    });
    root.replaceChildren(
      this.topbar.element,
      h('main', { class: 'workspace' }, [this.palette.element, this.canvas.element, this.inspector.element]),
      this.fileInput,
    );

    this.store.subscribe((state, previous) => {
      if (state.diagram !== previous.diagram) {
        this.scheduleSave();
        document.title = state.diagram.title.trim() ? `${state.diagram.title.trim()} - C4 Canvas` : 'C4 Canvas';
      }
      if (state.tool !== previous.tool) this.palette.setActive(state.tool.kind === 'insert' ? state.tool.presetId : null);
    });
    document.title = initial.title.trim() ? `${initial.title.trim()} - C4 Canvas` : 'C4 Canvas';
    onLangChange(() => {
      this.topbar.render();
      this.palette.render();
      this.inspector.update(true);
      this.canvas.refreshText();
    });

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (e) => {
      if (e.key === ' ') this.canvas.setSpacePressed(false);
    });
    window.addEventListener('blur', () => this.canvas.setSpacePressed(false));
    window.addEventListener('beforeunload', () => this.saveNow());
    window.addEventListener('hashchange', () => void this.loadSharedDiagram());
    document.addEventListener('copy', (e) => this.onCopy(e, false));
    document.addEventListener('cut', (e) => this.onCopy(e, true));
    document.addEventListener('paste', this.onPaste);
    void this.loadSharedDiagram();
  }

  // ---- documents -------------------------------------------------------------------------------

  private replaceDiagram(d: Diagram, message: string): void {
    this.canvas.cancelInteraction();
    this.canvas.editor.cancel();
    this.store.setTool({ kind: 'select' });
    this.store.commit(d, { selection: EMPTY_SELECTION });
    this.canvas.requestFit();
    toast(message);
  }

  private newDiagram(): void {
    this.replaceDiagram(emptyDiagram(t('default.title')), t('toast.newDiagram'));
  }

  private loadSample(): void {
    this.replaceDiagram(sampleDiagram(getLang()), t('toast.sampleLoaded'));
  }

  private async openFiles(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    try {
      const d = await readDiagramFile(file);
      this.replaceDiagram(d, t('toast.opened', { name: file.name }));
    } catch (error) {
      toast(t('toast.openFailed', { reason: errorReason(error) }), 'error');
    }
  }

  private save(): void {
    const d = this.store.get().diagram;
    const name = fileName(d, 'json');
    downloadBlob(new Blob([toJson(d)], { type: 'application/json' }), name);
    toast(t('toast.saved', { name }));
  }

  private openExport(): void {
    this.canvas.editor.commit();
    this.exportDialog.open();
  }

  private scheduleSave(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 400);
  }

  private saveNow(): void {
    clearTimeout(this.saveTimer);
    storeDiagram(this.store.get().diagram);
  }

  private async share(): Promise<void> {
    this.canvas.editor.commit();
    try {
      const fragment = await encodeShareFragment(JSON.stringify(this.store.get().diagram));
      const url = `${location.origin}${location.pathname}${location.search}${fragment}`;
      await navigator.clipboard.writeText(url);
      toast(t('toast.linkCopied'));
      if (url.length > LONG_URL) toast(t('toast.linkLong'));
    } catch (error) {
      console.error(error);
      toast(t('toast.copyFailed'), 'error');
    }
  }

  private async loadSharedDiagram(): Promise<void> {
    const hash = location.hash;
    if (!hasShareFragment(hash)) return;
    // Drop the data from the address bar so that a reload does not replace later edits.
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    try {
      this.replaceDiagram(parseDiagram(await decodeShareFragment(hash)), t('toast.sharedLoaded'));
    } catch (error) {
      toast(t('toast.openFailed', { reason: errorReason(error) }), 'error');
    }
  }

  // ---- editing ---------------------------------------------------------------------------------

  private setTool(tool: Tool): void {
    this.canvas.editor.commit();
    this.store.setTool(tool);
  }

  private undo(): void {
    this.canvas.cancelInteraction();
    this.canvas.editor.cancel();
    this.store.undo();
  }

  private redo(): void {
    this.canvas.cancelInteraction();
    this.canvas.editor.cancel();
    this.store.redo();
  }

  private deleteSelection(): void {
    const { diagram, selection } = this.store.get();
    if (selection.nodeIds.length === 0 && selection.relIds.length === 0) return;
    this.store.commit(deleteItems(diagram, selection.nodeIds, selection.relIds), { selection: EMPTY_SELECTION });
  }

  private duplicateSelection(): void {
    const { diagram, selection } = this.store.get();
    if (selection.nodeIds.length === 0) return;
    const { diagram: next, nodeIds } = insertClip(diagram, extractClip(diagram, selection.nodeIds), 20, 20);
    this.store.commit(next, { selection: { nodeIds: topLevelIds(next, nodeIds), relIds: [] } });
  }

  private selectAll(): void {
    this.store.setSelection({ nodeIds: this.store.get().diagram.nodes.map((n) => n.id), relIds: [] });
  }

  private nudge(dx: number, dy: number): void {
    const { diagram, selection } = this.store.get();
    if (selection.nodeIds.length === 0) return;
    const ids = topLevelIds(diagram, selection.nodeIds);
    const moved = moveNodes(diagram, ids, dx, dy);
    // Repeated nudges of the same selection are one undo step; nudging another selection is a new one.
    this.store.commit(withComputedParents(moved), { coalesceKey: `nudge:${[...ids].sort().join(',')}` });
  }

  private onCopy(e: ClipboardEvent, cut: boolean): void {
    if (isEditableTarget(document.activeElement) || document.querySelector('dialog[open]')) return;
    const { diagram, selection } = this.store.get();
    if (selection.nodeIds.length === 0) return;
    const clip = extractClip(diagram, selection.nodeIds);
    this.clipboard = clip;
    this.pasteCount = 0;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', JSON.stringify({ format: CLIP_FORMAT, version: 1, ...clip }));
    if (cut) this.deleteSelection();
  }

  private onPaste = (e: ClipboardEvent): void => {
    if (isEditableTarget(document.activeElement) || document.querySelector('dialog[open]')) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    let clip: Clip | null = null;
    try {
      const data: unknown = JSON.parse(text);
      if (typeof data === 'object' && data !== null && ((data as { format?: unknown }).format === CLIP_FORMAT || (data as { format?: unknown }).format === 'c4-canvas')) {
        // Run the pasted data through the same validation as files.
        const parsed = parseDiagram({ ...(data as object), format: 'c4-canvas', version: 1 });
        clip = { nodes: parsed.nodes, relationships: parsed.relationships };
      }
    } catch {
      clip = null;
    }
    if (!clip && text.trim() === '' && this.clipboard) clip = this.clipboard;
    if (!clip || clip.nodes.length === 0) {
      if (text.trim() !== '') toast(t('toast.pasteFailed'));
      return;
    }
    e.preventDefault();
    this.pasteCount += 1;
    const offset = 20 * this.pasteCount;
    const { diagram, nodeIds } = insertClip(this.store.get().diagram, clip, offset, offset);
    this.store.commit(diagram, { selection: { nodeIds: topLevelIds(diagram, nodeIds), relIds: [] } });
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (document.querySelector('dialog[open]')) return;
    const mod = modKey(e);
    const key = e.key.toLowerCase();
    if (mod && !e.altKey && (key === 's' || key === 'o' || key === 'e')) {
      e.preventDefault();
      if (key === 's') this.save();
      else if (key === 'o') this.fileInput.click();
      else this.openExport();
      return;
    }
    if (isEditableTarget(e.target) || e.isComposing) return;
    // Enter and Space activate a focused button; they only act on the canvas when nothing else has focus.
    if ((e.key === 'Enter' || e.key === ' ') && isActivatable(e.target)) return;
    if (mod) {
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      } else if (key === 'y') {
        e.preventDefault();
        this.redo();
      } else if (key === 'a') {
        e.preventDefault();
        this.selectAll();
      } else if (key === 'd') {
        e.preventDefault();
        this.duplicateSelection();
      } else if (key === '=' || key === '+' || key === ';') {
        e.preventDefault();
        this.canvas.zoomBy(1.25);
      } else if (key === '-') {
        e.preventDefault();
        this.canvas.zoomBy(0.8);
      } else if (key === '0') {
        e.preventDefault();
        this.canvas.zoomTo(1);
      }
      return;
    }
    const { selection } = this.store.get();
    if (e.key === ' ') {
      e.preventDefault();
      this.canvas.setSpacePressed(true);
      return;
    }
    if (e.key === 'Escape') {
      if (this.canvas.cancelInteraction()) return;
      if (this.store.get().tool.kind !== 'select') this.setTool({ kind: 'select' });
      else this.store.setSelection(EMPTY_SELECTION);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      this.deleteSelection();
      return;
    }
    if (e.key === 'Enter') {
      if (selection.nodeIds.length === 1 && selection.relIds.length === 0) {
        e.preventDefault();
        this.canvas.startEdit({ kind: 'node', id: selection.nodeIds[0]! });
      } else if (selection.relIds.length === 1 && selection.nodeIds.length === 0) {
        e.preventDefault();
        this.canvas.startEdit({ kind: 'edge', id: selection.relIds[0]! });
      }
      return;
    }
    const arrows: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    const arrow = arrows[key];
    if (arrow) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      this.nudge(arrow[0] * step, arrow[1] * step);
      return;
    }
    if (e.shiftKey && e.code === 'Digit1') return this.canvas.zoomToFit();
    if (e.shiftKey && e.code === 'Digit2') return this.canvas.zoomToSelection();
    if (e.shiftKey && e.code === 'Digit0') return this.canvas.zoomTo(1);
    if (e.key === '?') return this.helpDialog.open();
    if (e.shiftKey || e.altKey) return;
    if (key === 'v') return this.setTool({ kind: 'select' });
    if (key === 'h') return this.setTool({ kind: 'hand' });
    const preset = PRESETS.find((p) => p.shortcut === key);
    if (preset) this.setTool({ kind: 'insert', presetId: preset.id });
  };
}
