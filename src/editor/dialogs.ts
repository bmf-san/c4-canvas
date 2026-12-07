import { getLang, t, type MessageKey } from '../i18n';
import {
  EXPORT_FORMATS,
  downloadBlob,
  exportBlob,
  exportSvg,
  exportText,
  fileName,
  isTextFormat,
  type ExportFormat,
  type ImageSettings,
} from '../io/exporters';
import { h, shortcutLabel } from './dom';
import { icon } from './icons';
import type { Store } from './store';
import { toast } from './toast';

interface ExportSettings {
  format: ExportFormat;
  scale: number;
  background: 'white' | 'transparent';
  includeTitle: boolean;
  includeLegend: boolean;
  selectionOnly: boolean;
  embed: boolean;
}

function modal(className: string): HTMLDialogElement {
  const dialog = h('dialog', { class: `dialog ${className}` });
  // Clicking the backdrop (outside the dialog box) closes the dialog.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
}

function dialogHeader(title: string, close: () => void): HTMLElement {
  return h('header', { class: 'dialog-header' }, [
    h('h2', { text: title }),
    h('button', { class: 'icon-button', title: t('export.close'), attrs: { type: 'button', 'aria-label': t('export.close') }, on: { click: close } }, [icon('close')]),
  ]);
}

export class ExportDialog {
  private readonly dialog: HTMLDialogElement;
  private previewUrl: string | null = null;
  private settings: ExportSettings = {
    format: 'png',
    scale: 2,
    background: 'white',
    includeTitle: true,
    includeLegend: false,
    selectionOnly: false,
    embed: true,
  };

  constructor(private readonly store: Store) {
    this.dialog = modal('export-dialog');
    this.dialog.addEventListener('close', () => this.releasePreview());
  }

  open(): void {
    const hasSelection = this.store.get().selection.nodeIds.length > 0;
    if (!hasSelection) this.settings.selectionOnly = false;
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
  }

  private releasePreview(): void {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = null;
  }

  private imageSettings(): ImageSettings {
    const s = this.settings;
    return {
      scale: s.scale,
      background: s.background,
      includeTitle: s.includeTitle,
      includeLegend: s.includeLegend,
      embed: s.embed,
      nodeIds: s.selectionOnly ? this.store.get().selection.nodeIds : undefined,
    };
  }

  private update(patch: Partial<ExportSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.render();
  }

  private render(): void {
    this.releasePreview();
    const { diagram, selection } = this.store.get();
    const s = this.settings;
    const lang = getLang();
    const empty = diagram.nodes.length === 0;

    const formats = h(
      'nav',
      { class: 'format-list', attrs: { 'aria-label': t('export.title') } },
      EXPORT_FORMATS.map((format) =>
        h('button', {
          class: 'format-item',
          text: t(`export.format.${format}`),
          attrs: { type: 'button', 'aria-pressed': String(format === s.format) },
          on: { click: () => this.update({ format }) },
        }),
      ),
    );

    const options: HTMLElement[] = [];
    const checkbox = (key: MessageKey, value: boolean, onChange: (v: boolean) => void, disabled = false): HTMLElement => {
      const input = h('input', { attrs: { type: 'checkbox', disabled }, on: { change: () => onChange(input.checked) } });
      input.checked = value;
      return h('label', { class: 'field checkbox' }, [input, h('span', { text: t(key) })]);
    };
    const segmented = <T extends string | number>(key: MessageKey, values: Array<{ value: T; label: string }>, current: T, onChange: (v: T) => void): HTMLElement =>
      h('div', { class: 'field' }, [
        h('span', { class: 'field-label', text: t(key) }),
        h(
          'div',
          { class: 'segmented' },
          values.map((v) =>
            h('button', { class: 'segment', text: v.label, attrs: { type: 'button', 'aria-pressed': String(v.value === current) }, on: { click: () => onChange(v.value) } }),
          ),
        ),
      ]);

    if (!isTextFormat(s.format)) {
      if (s.format === 'png') {
        options.push(segmented('export.scale', [1, 2, 3].map((v) => ({ value: v, label: `${v}x` })), s.scale, (scale) => this.update({ scale })));
      }
      options.push(
        segmented(
          'export.background',
          [
            { value: 'white' as const, label: t('export.background.white') },
            { value: 'transparent' as const, label: t('export.background.transparent') },
          ],
          s.background,
          (background) => this.update({ background }),
        ),
        checkbox('export.includeTitle', s.includeTitle, (includeTitle) => this.update({ includeTitle })),
        checkbox('export.includeLegend', s.includeLegend, (includeLegend) => this.update({ includeLegend })),
        checkbox('export.selectionOnly', s.selectionOnly, (selectionOnly) => this.update({ selectionOnly }), selection.nodeIds.length === 0),
        checkbox('export.embed', s.embed, (embed) => this.update({ embed })),
      );
    }

    let preview: HTMLElement;
    let text = '';
    if (empty) {
      preview = h('p', { class: 'muted', text: t('export.empty') });
    } else if (isTextFormat(s.format)) {
      text = exportText(diagram, s.format, lang);
      preview = h('textarea', { class: 'code-preview', attrs: { readonly: true, spellcheck: 'false', 'aria-label': t(`export.format.${s.format}`) } });
      (preview as HTMLTextAreaElement).value = text;
    } else {
      const { svg } = exportSvg(diagram, { ...this.imageSettings(), embed: false }, lang);
      this.previewUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      preview = h('div', { class: `image-preview ${s.background === 'transparent' ? 'checkerboard' : ''}` }, [
        h('img', { attrs: { src: this.previewUrl, alt: diagram.title } }),
      ]);
    }

    const copyLabel = s.format === 'png' ? t('export.copyImage') : t('export.copy');
    const footer = h('footer', { class: 'dialog-footer' }, [
      h('span', { class: 'muted', text: fileName(diagram, s.format) }),
      h('div', { class: 'button-row' }, [
        h('button', { class: 'button', attrs: { type: 'button', disabled: empty }, on: { click: () => void this.copy(text) } }, [icon('copy'), h('span', { text: copyLabel })]),
        h('button', { class: 'button primary', attrs: { type: 'button', disabled: empty }, on: { click: () => void this.download() } }, [
          icon('save'),
          h('span', { text: t('export.download') }),
        ]),
      ]),
    ]);

    this.dialog.replaceChildren(
      dialogHeader(t('export.title'), () => this.dialog.close()),
      h('div', { class: 'dialog-body export-body' }, [
        formats,
        h('div', { class: 'export-main' }, [h('p', { class: 'export-about', text: t(`export.about.${s.format}`) }), ...options, preview]),
      ]),
      footer,
    );
  }

  private async download(): Promise<void> {
    const d = this.store.get().diagram;
    try {
      const blob = await exportBlob(d, this.settings.format, this.imageSettings(), getLang());
      const name = fileName(d, this.settings.format);
      downloadBlob(blob, name);
      toast(t('toast.exported', { name }));
    } catch (error) {
      console.error(error);
      toast(t('toast.copyFailed'), 'error');
    }
  }

  private async copy(text: string): Promise<void> {
    const d = this.store.get().diagram;
    try {
      if (this.settings.format === 'png') {
        // Safari needs the promise passed to ClipboardItem synchronously within the click.
        const blob = exportBlob(d, 'png', this.imageSettings(), getLang());
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } else if (this.settings.format === 'svg') {
        await navigator.clipboard.writeText(exportSvg(d, this.imageSettings(), getLang()).svg);
      } else {
        await navigator.clipboard.writeText(text);
      }
      toast(t('toast.copied'));
    } catch (error) {
      console.error(error);
      toast(t('toast.copyFailed'), 'error');
    }
  }
}

const SHORTCUTS: Array<[string, MessageKey]> = [
  ['V / H', 'shortcut.tools'],
  ['P / S / C / D / Q / O / B / N', 'shortcut.insert'],
  ['Space + {drag}', 'shortcut.pan'],
  ['Mod + {wheel}', 'shortcut.zoom'],
  ['Shift+1 / Shift+2 / Shift+0', 'shortcut.fit'],
  ['Mod+Z / Mod+Shift+Z', 'shortcut.undo'],
  ['Mod+C / Mod+X / Mod+V / Mod+D', 'shortcut.clipboard'],
  ['Mod+A', 'shortcut.selectAll'],
  ['Delete', 'shortcut.delete'],
  ['← ↑ → ↓', 'shortcut.nudge'],
  ['Enter', 'shortcut.edit'],
  ['Alt + {drag}', 'shortcut.duplicateDrag'],
  ['Mod + {drag}', 'shortcut.noSnap'],
  ['Mod+S / Mod+O / Mod+E', 'shortcut.file'],
  ['Esc', 'shortcut.escape'],
  ['?', 'shortcut.help'],
];

const REPOSITORY_URL = 'https://github.com/bmf-san/c4-canvas';

function link(text: string, href: string): HTMLAnchorElement {
  return h('a', { text, attrs: { href, target: '_blank', rel: 'noopener noreferrer' } });
}

export class HelpDialog {
  private readonly dialog: HTMLDialogElement;

  constructor() {
    this.dialog = modal('help-dialog');
  }

  open(): void {
    const basics: MessageKey[] = ['help.basic.add', 'help.basic.connect', 'help.basic.edit', 'help.basic.group', 'help.basic.boundary', 'help.basic.open'];
    this.dialog.replaceChildren(
      dialogHeader(t('help.title'), () => this.dialog.close()),
      h('div', { class: 'dialog-body help-body' }, [
        h('section', {}, [h('h3', { text: t('help.basics') }), h('ul', {}, basics.map((key) => h('li', { text: t(key) })))]),
        h('section', {}, [
          h('h3', { text: t('help.shortcuts') }),
          h(
            'table',
            { class: 'shortcuts' },
            SHORTCUTS.map(([keys, key]) => {
              const label = shortcutLabel(keys)
                .replace(/(\S)\+(\S)/g, '$1 + $2')
                .replace('{drag}', t('key.drag'))
                .replace('{wheel}', t('key.wheel'));
              return h('tr', {}, [h('td', {}, [h('kbd', { text: label })]), h('td', { text: t(key) })]);
            }),
          ),
        ]),
        h('section', {}, [
          h('p', { class: 'muted', text: t('help.privacy') }),
          h('p', { class: 'muted' }, [
            t('help.credits'),
            ' ',
            link('c4model.com', 'https://c4model.com/'),
            ' / ',
            link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
          ]),
          h('p', { class: 'muted' }, [t('help.source'), ' ', link('github.com/bmf-san/c4-canvas', REPOSITORY_URL)]),
          h('p', { class: 'muted', text: t('help.version', { version: __APP_VERSION__ }) }),
        ]),
      ]),
    );
    if (!this.dialog.open) this.dialog.showModal();
  }
}
