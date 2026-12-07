import { t, type MessageKey } from '../i18n';
import { presetById, type PresetId } from '../model/defaults';
import { nodeColors } from '../render/style';
import { el, toDom, type VNode } from '../render/vnode';
import { PRESET_MIME } from './canvas';
import { h } from './dom';

const SECTIONS: ReadonlyArray<{ title: MessageKey; presets: PresetId[] }> = [
  { title: 'palette.section.systems', presets: ['person', 'person-ext', 'system', 'system-ext'] },
  { title: 'palette.section.containers', presets: ['container', 'container-db', 'container-queue', 'container-ext', 'component'] },
  { title: 'palette.section.groups', presets: ['boundary-system', 'boundary-container', 'boundary-enterprise', 'deployment-node'] },
];

function presetIcon(id: PresetId): SVGElement {
  const p = presetById(id)!;
  let shapes: VNode[];
  if (p.type === 'boundary') {
    shapes = [el('rect', { x: 3, y: 4, width: 26, height: 17, rx: 2, fill: 'none', stroke: '#444444', 'stroke-width': 1.3, 'stroke-dasharray': '3 2' })];
  } else if (p.type === 'deploymentNode') {
    shapes = [
      el('rect', { x: 3, y: 4, width: 26, height: 17, rx: 3, fill: 'none', stroke: '#888888', 'stroke-width': 1.3 }),
      el('rect', { x: 9, y: 10, width: 12, height: 7, rx: 1.5, fill: '#438DD5' }),
    ];
  } else {
    const c = nodeColors({ type: p.type, external: p.external });
    const paint = { fill: c.fill, stroke: c.stroke, 'stroke-width': 1 };
    if (p.type === 'person') {
      shapes = [el('circle', { cx: 16, cy: 7, r: 4.5, ...paint }), el('rect', { x: 8, y: 12.5, width: 16, height: 10, rx: 4, ...paint })];
    } else if (p.shape === 'database') {
      shapes = [
        el('path', { d: 'M7 6v12a9 3 0 0 0 18 0V6a9 3 0 0 0-18 0z', ...paint }),
        el('path', { d: 'M7 6a9 3 0 0 0 18 0', fill: 'none', stroke: c.stroke }),
      ];
    } else if (p.shape === 'queue') {
      shapes = [
        el('path', { d: 'M8 6.5h16a3 6 0 0 1 0 12H8a3 6 0 0 1 0-12z', ...paint }),
        el('path', { d: 'M24 6.5a3 6 0 0 0 0 12', fill: 'none', stroke: c.stroke }),
      ];
    } else {
      shapes = [el('rect', { x: 4, y: 5.5, width: 24, height: 15, rx: 2.5, ...paint })];
    }
  }
  return toDom(el('svg', { viewBox: '0 0 32 25', width: 32, height: 25, 'aria-hidden': 'true', class: 'preset-icon' }, shapes));
}

export class Palette {
  readonly element: HTMLElement;
  private active: PresetId | null = null;

  constructor(private readonly onAdd: (id: PresetId) => void) {
    this.element = h('aside', { class: 'palette' });
    this.render();
  }

  setActive(presetId: PresetId | null): void {
    if (this.active === presetId) return;
    this.active = presetId;
    for (const item of this.element.querySelectorAll<HTMLButtonElement>('.palette-item')) {
      item.classList.toggle('active', item.dataset.preset === presetId);
    }
  }

  render(): void {
    const sections = SECTIONS.map((section) =>
      h('section', { class: 'palette-section' }, [
        h('h3', { text: t(section.title) }),
        h(
          'div',
          { class: 'palette-items' },
          section.presets.map((id) => {
            const shortcut = presetById(id)?.shortcut;
            const label = t(`preset.${id}`);
            const item = h(
              'button',
              {
                class: `palette-item${this.active === id ? ' active' : ''}`,
                title: shortcut ? `${label} (${shortcut.toUpperCase()})` : label,
                attrs: { draggable: 'true', 'data-preset': id },
                on: {
                  click: () => this.onAdd(id),
                  dragstart: (e) => {
                    e.dataTransfer?.setData(PRESET_MIME, id);
                    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
                  },
                },
              },
              [presetIcon(id), h('span', { class: 'palette-label', text: label }), shortcut ? h('kbd', { text: shortcut.toUpperCase() }) : null],
            );
            return item;
          }),
        ),
      ]),
    );
    this.element.replaceChildren(
      h('h2', { class: 'panel-title', text: t('palette.title') }),
      ...sections,
      h('p', { class: 'palette-hint', text: t('palette.hint') }),
    );
  }
}
