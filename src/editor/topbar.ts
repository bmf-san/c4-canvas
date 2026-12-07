import { getLang, t } from '../i18n';
import { h, shortcutLabel } from './dom';
import { icon, type IconName } from './icons';
import type { Store, Tool } from './store';

export interface TopBarActions {
  newDiagram(): void;
  open(): void;
  save(): void;
  exportDialog(): void;
  share(): void;
  help(): void;
  toggleLanguage(): void;
  undo(): void;
  redo(): void;
  setTool(tool: Tool): void;
}

export class TopBar {
  readonly element: HTMLElement;
  private titleInput!: HTMLInputElement;
  private undoButton!: HTMLButtonElement;
  private redoButton!: HTMLButtonElement;
  private selectButton!: HTMLButtonElement;
  private handButton!: HTMLButtonElement;

  constructor(
    private readonly store: Store,
    private readonly actions: TopBarActions,
  ) {
    this.element = h('header', { class: 'topbar' });
    this.render();
    store.subscribe(() => this.update());
  }

  private button(name: IconName, label: string, onClick: () => void, shortcut?: string, extraClass = ''): HTMLButtonElement {
    const title = shortcut ? `${label} (${shortcutLabel(shortcut)})` : label;
    return h('button', { class: `icon-button ${extraClass}`.trim(), title, attrs: { type: 'button', 'aria-label': label }, on: { click: onClick } }, [icon(name)]);
  }

  render(): void {
    const a = this.actions;
    this.titleInput = h('input', {
      class: 'title-input',
      attrs: { type: 'text', placeholder: t('title.placeholder'), 'aria-label': t('inspector.title'), spellcheck: 'false' },
      on: {
        input: () => {
          const d = this.store.get().diagram;
          this.store.commit({ ...d, title: this.titleInput.value }, { coalesceKey: 'diagram:title' });
        },
        keydown: (e) => {
          // Safari reports the Enter that confirms an IME conversion with isComposing = false but keyCode 229.
          if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) this.titleInput.blur();
        },
      },
    });
    this.undoButton = this.button('undo', t('action.undo'), () => a.undo(), 'Mod+Z');
    this.redoButton = this.button('redo', t('action.redo'), () => a.redo(), 'Mod+Shift+Z');
    this.selectButton = this.button('select', t('tool.select'), () => a.setTool({ kind: 'select' }), 'V', 'tool');
    this.handButton = this.button('hand', t('tool.hand'), () => a.setTool({ kind: 'hand' }), 'H', 'tool');

    const brand = h('div', { class: 'brand' }, [
      h('img', { attrs: { src: './favicon.svg', alt: '', width: 22, height: 22 } }),
      h('span', { class: 'brand-name', text: t('app.name') }),
    ]);
    const exportButton = h('button', { class: 'button primary', title: `${t('action.export')} (${shortcutLabel('Mod+E')})`, attrs: { type: 'button' }, on: { click: () => a.exportDialog() } }, [
      icon('export'),
      h('span', { text: t('action.export') }),
    ]);
    const shareButton = h('button', { class: 'button', title: t('action.share'), attrs: { type: 'button' }, on: { click: () => a.share() } }, [
      icon('link'),
      h('span', { text: t('action.share') }),
    ]);
    const languageButton = h('button', {
      class: 'button ghost',
      title: t('action.languageLabel'),
      attrs: { type: 'button', 'aria-label': t('action.languageLabel'), lang: getLang() === 'ja' ? 'en' : 'ja' },
      on: { click: () => a.toggleLanguage() },
    }, [icon('globe'), h('span', { text: t('action.language') })]);

    this.element.replaceChildren(
      brand,
      h('div', { class: 'toolbar-group' }, [
        this.button('file', t('action.new'), () => a.newDiagram()),
        this.button('open', t('action.open'), () => a.open(), 'Mod+O'),
        this.button('save', t('action.save'), () => a.save(), 'Mod+S'),
      ]),
      h('div', { class: 'toolbar-group' }, [this.undoButton, this.redoButton]),
      h('div', { class: 'toolbar-group' }, [this.selectButton, this.handButton]),
      h('div', { class: 'title-wrap' }, [this.titleInput]),
      h('div', { class: 'toolbar-group end' }, [
        shareButton,
        exportButton,
        this.button('help', t('action.help'), () => a.help(), '?'),
        languageButton,
      ]),
    );
    this.update();
  }

  update(): void {
    const state = this.store.get();
    if (document.activeElement !== this.titleInput && this.titleInput.value !== state.diagram.title) {
      this.titleInput.value = state.diagram.title;
    }
    this.undoButton.disabled = !this.store.canUndo();
    this.redoButton.disabled = !this.store.canRedo();
    this.selectButton.setAttribute('aria-pressed', String(state.tool.kind === 'select'));
    this.handButton.setAttribute('aria-pressed', String(state.tool.kind === 'hand'));
  }
}
