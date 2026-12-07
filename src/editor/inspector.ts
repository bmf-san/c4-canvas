import { getLang, t, type MessageKey } from '../i18n';
import { MIN_SIZE } from '../model/defaults';
import { withComputedParents } from '../model/geometry';
import { alignNodes, distributeNodes, moveNodes, patchNode, patchRelationship, setNodeRect, topLevelIds, type AlignMode } from '../model/ops';
import {
  DIAGRAM_LEVELS,
  ELEMENT_TYPES,
  isGroup,
  supportsDescription,
  supportsShape,
  supportsTechnology,
  type Diagram,
  type DiagramNode,
  type Relationship,
  type Shape,
} from '../model/types';
import { ALIAS_PATTERN, isReservedAlias } from '../io/aliases';
import { h } from './dom';
import { icon, type IconName } from './icons';
import type { Store } from './store';

export interface InspectorActions {
  deleteSelection(): void;
  duplicateSelection(): void;
}

type Refresher = () => void;

const GROUP_KINDS = ['boundary:enterprise', 'boundary:system', 'boundary:container', 'boundary:generic', 'deploymentNode'] as const;

export class Inspector {
  readonly element: HTMLElement;
  private signature = '';
  private refreshers: Refresher[] = [];

  constructor(
    private readonly store: Store,
    private readonly actions: InspectorActions,
  ) {
    this.element = h('aside', { class: 'inspector' });
    store.subscribe(() => this.update());
    this.update();
  }

  update(force = false): void {
    const { diagram, selection } = this.store.get();
    const nodes = diagram.nodes.filter((n) => selection.nodeIds.includes(n.id));
    const signature = [
      getLang(),
      diagram.level,
      selection.nodeIds.join(','),
      selection.relIds.join(','),
      nodes.map((n) => `${n.type}/${n.boundaryKind}`).join(','),
    ].join('|');
    if (force || signature !== this.signature) {
      this.signature = signature;
      this.rebuild();
    } else {
      for (const refresh of this.refreshers) refresh();
    }
  }

  private diagram(): Diagram {
    return this.store.get().diagram;
  }

  private rebuild(): void {
    this.refreshers = [];
    const { diagram, selection } = this.store.get();
    const total = selection.nodeIds.length + selection.relIds.length;
    let content: HTMLElement[];
    if (total === 0) content = this.diagramSection();
    else if (selection.nodeIds.length === 1 && selection.relIds.length === 0) {
      const node = diagram.nodes.find((n) => n.id === selection.nodeIds[0]);
      content = node ? this.nodeSection(node) : [];
    } else if (selection.relIds.length === 1 && selection.nodeIds.length === 0) {
      const rel = diagram.relationships.find((r) => r.id === selection.relIds[0]);
      content = rel ? this.relationshipSection(rel) : [];
    } else content = this.multiSection(total);
    this.element.replaceChildren(...content);
  }

  // ---- sections --------------------------------------------------------------------------------

  private diagramSection(): HTMLElement[] {
    const stats = h('p', { class: 'muted' });
    const refreshStats = (): void => {
      const d = this.diagram();
      stats.textContent = t('inspector.stats', { nodes: d.nodes.length, relationships: d.relationships.length });
    };
    refreshStats();
    this.refreshers.push(refreshStats);
    return [
      h('h2', { class: 'panel-title', text: t('inspector.diagram') }),
      this.textField('inspector.title', () => this.diagram().title, (title) => this.commitDiagram({ ...this.diagram(), title }, 'diagram:title')),
      this.selectField(
        'inspector.level',
        DIAGRAM_LEVELS.map((level) => ({ value: level, label: t(`level.${level}`) })),
        () => this.diagram().level,
        (level) => this.commitDiagram({ ...this.diagram(), level: level as Diagram['level'] }),
      ),
      stats,
      h('section', { class: 'tips' }, [h('h3', { text: t('inspector.tipsTitle') }), h('p', { text: t('inspector.tips') })]),
    ];
  }

  private nodeSection(node: DiagramNode): HTMLElement[] {
    const id = node.id;
    const current = (): DiagramNode | undefined => this.diagram().nodes.find((n) => n.id === id);
    const patch = (values: Partial<DiagramNode>, field?: string): void =>
      this.commitDiagram(patchNode(this.diagram(), id, values), field ? `node:${id}:${field}` : undefined);
    const out: HTMLElement[] = [h('h2', { class: 'panel-title', text: t(`type.${node.type}`) })];

    if (isGroup(node)) {
      out.push(
        this.selectField(
          'inspector.kind',
          GROUP_KINDS.map((kind) => ({
            value: kind,
            label: kind === 'deploymentNode' ? t('type.deploymentNode') : t(`boundary.${kind.split(':')[1] as DiagramNode['boundaryKind']}`),
          })),
          () => {
            const n = current();
            return n?.type === 'deploymentNode' ? 'deploymentNode' : `boundary:${n?.boundaryKind ?? 'system'}`;
          },
          (value) => {
            if (value === 'deploymentNode') patch({ type: 'deploymentNode' });
            else patch({ type: 'boundary', boundaryKind: value.split(':')[1] as DiagramNode['boundaryKind'] });
          },
        ),
      );
    } else {
      out.push(
        this.selectField(
          'inspector.type',
          ELEMENT_TYPES.map((type) => ({ value: type, label: t(`type.${type}`) })),
          () => current()?.type ?? node.type,
          (type) => patch({ type: type as DiagramNode['type'] }),
        ),
      );
    }

    out.push(this.textField('inspector.name', () => current()?.name ?? '', (name) => patch({ name }, 'name')));
    if (supportsTechnology(node)) {
      const label: MessageKey = node.type === 'boundary' ? 'inspector.typeLabel' : 'inspector.technology';
      out.push(this.textField(label, () => current()?.technology ?? '', (technology) => patch({ technology }, 'technology')));
    }
    if (supportsDescription(node)) {
      out.push(
        this.textField('inspector.description', () => current()?.description ?? '', (description) => patch({ description }, 'description'), {
          multiline: true,
        }),
      );
    }
    if (!isGroup(node)) {
      out.push(this.checkboxField('inspector.external', () => current()?.external ?? false, (external) => patch({ external })));
    }
    if (supportsShape(node)) {
      out.push(
        this.segmentedField<Shape>(
          'inspector.shape',
          [
            { value: 'box', label: t('shape.box') },
            { value: 'database', label: t('shape.database') },
            { value: 'queue', label: t('shape.queue') },
          ],
          () => current()?.shape ?? 'box',
          (shape) => patch({ shape }),
        ),
      );
    }
    out.push(
      this.textField('inspector.alias', () => current()?.alias ?? '', (alias) => patch({ alias }, 'alias'), {
        placeholder: t('inspector.aliasPlaceholder'),
        hint: t('inspector.aliasHint'),
        monospace: true,
        validate: (value) => {
          if (value === '') return null;
          if (!ALIAS_PATTERN.test(value)) return t('inspector.aliasInvalid');
          if (isReservedAlias(value)) return t('inspector.aliasReserved');
          const taken = this.diagram().nodes.some((n) => n.id !== id && n.alias.toLowerCase() === value.toLowerCase());
          return taken ? t('inspector.aliasDuplicate') : null;
        },
      }),
    );
    out.push(this.geometryField(id));
    out.push(
      h('div', { class: 'button-row' }, [
        this.actionButton('duplicate', t('action.duplicate'), () => this.actions.duplicateSelection()),
        this.actionButton('trash', t('action.delete'), () => this.actions.deleteSelection(), 'danger'),
      ]),
    );
    return out;
  }

  private relationshipSection(rel: Relationship): HTMLElement[] {
    const id = rel.id;
    const current = (): Relationship | undefined => this.diagram().relationships.find((r) => r.id === id);
    const patch = (values: Partial<Relationship>, field?: string): void =>
      this.commitDiagram(patchRelationship(this.diagram(), id, values), field ? `rel:${id}:${field}` : undefined);
    const ends = h('div', { class: 'relationship-ends' });
    const refreshEnds = (): void => {
      const r = current();
      if (!r) return;
      const name = (nodeId: string): string => this.diagram().nodes.find((n) => n.id === nodeId)?.name || '—';
      ends.replaceChildren(
        h('span', { class: 'end-name', text: name(r.sourceId) }),
        h('span', { class: 'end-arrow', text: r.bidirectional ? '↔' : '→' }),
        h('span', { class: 'end-name', text: name(r.targetId) }),
        h('button', {
          class: 'icon-button',
          title: t('inspector.swap'),
          attrs: { 'aria-label': t('inspector.swap') },
          on: {
            click: () => {
              const latest = current();
              if (latest) patch({ sourceId: latest.targetId, targetId: latest.sourceId });
            },
          },
        }, [icon('swap')]),
      );
    };
    refreshEnds();
    this.refreshers.push(refreshEnds);

    const out: HTMLElement[] = [
      h('h2', { class: 'panel-title', text: t('inspector.relationship') }),
      ends,
      this.textField('inspector.description', () => current()?.description ?? '', (description) => patch({ description }, 'description'), {
        multiline: true,
      }),
      this.textField('inspector.technology', () => current()?.technology ?? '', (technology) => patch({ technology }, 'technology')),
      this.checkboxField('inspector.bidirectional', () => current()?.bidirectional ?? false, (bidirectional) => patch({ bidirectional })),
    ];
    if (this.diagram().level === 'dynamic') {
      out.push(
        this.numberField('inspector.order', () => current()?.order ?? 1, (order) => patch({ order: Math.max(0, Math.round(order)) }), t('inspector.orderHint')),
      );
    }
    out.push(h('div', { class: 'button-row' }, [this.actionButton('trash', t('action.delete'), () => this.actions.deleteSelection(), 'danger')]));
    return out;
  }

  private multiSection(count: number): HTMLElement[] {
    const { diagram, selection } = this.store.get();
    const top = topLevelIds(diagram, selection.nodeIds);
    const align = (mode: AlignMode, name: IconName): HTMLButtonElement =>
      this.iconButton(name, t(`align.${mode}`), top.length < 2, () =>
        this.commitDiagram(alignNodes(this.diagram(), this.store.get().selection.nodeIds, mode)),
      );
    const distribute = (axis: 'horizontal' | 'vertical'): HTMLButtonElement =>
      this.iconButton(`distribute-${axis}`, t(`distribute.${axis}`), top.length < 3, () =>
        this.commitDiagram(distributeNodes(this.diagram(), this.store.get().selection.nodeIds, axis)),
      );
    return [
      h('h2', { class: 'panel-title', text: t('inspector.selected', { count }) }),
      h('div', { class: 'field' }, [
        h('span', { class: 'field-label', text: t('inspector.align') }),
        h('div', { class: 'icon-row' }, [
          align('left', 'align-left'),
          align('hcenter', 'align-hcenter'),
          align('right', 'align-right'),
          align('top', 'align-top'),
          align('vcenter', 'align-vcenter'),
          align('bottom', 'align-bottom'),
        ]),
      ]),
      h('div', { class: 'field' }, [
        h('span', { class: 'field-label', text: t('inspector.distribute') }),
        h('div', { class: 'icon-row' }, [distribute('horizontal'), distribute('vertical')]),
      ]),
      h('div', { class: 'button-row' }, [
        this.actionButton('duplicate', t('action.duplicate'), () => this.actions.duplicateSelection()),
        this.actionButton('trash', t('action.delete'), () => this.actions.deleteSelection(), 'danger'),
      ]),
    ];
  }

  // ---- fields ----------------------------------------------------------------------------------

  private commitDiagram(d: Diagram, coalesceKey?: string): void {
    this.store.commit(d, coalesceKey ? { coalesceKey } : {});
  }

  private textField(
    label: MessageKey,
    get: () => string,
    set: (value: string) => void,
    options: { multiline?: boolean; placeholder?: string; hint?: string; monospace?: boolean; validate?: (value: string) => string | null } = {},
  ): HTMLElement {
    const input = options.multiline
      ? h('textarea', { attrs: { rows: 4, placeholder: options.placeholder } })
      : h('input', { attrs: { type: 'text', placeholder: options.placeholder, spellcheck: 'false' } });
    if (options.monospace) input.classList.add('monospace');
    input.value = get();
    const message = h('span', { class: 'field-hint', text: options.hint ?? '' });
    input.addEventListener('input', () => {
      const error = options.validate?.(input.value) ?? null;
      input.classList.toggle('invalid', error !== null);
      input.setAttribute('aria-invalid', String(error !== null));
      message.textContent = error ?? options.hint ?? '';
      message.classList.toggle('error', error !== null);
      if (error === null) set(input.value);
    });
    input.addEventListener('blur', () => {
      // Drop an invalid value instead of keeping it on screen.
      if (input.classList.contains('invalid')) {
        input.value = get();
        input.classList.remove('invalid');
        input.removeAttribute('aria-invalid');
        message.textContent = options.hint ?? '';
        message.classList.remove('error');
      }
    });
    this.refreshers.push(() => {
      if (document.activeElement !== input && input.value !== get()) input.value = get();
    });
    return h('label', { class: 'field' }, [h('span', { class: 'field-label', text: t(label) }), input, options.hint || options.validate ? message : null]);
  }

  private selectField(label: MessageKey, options: Array<{ value: string; label: string }>, get: () => string, set: (value: string) => void): HTMLElement {
    const select = h(
      'select',
      { on: { change: () => set(select.value) } },
      options.map((o) => h('option', { text: o.label, attrs: { value: o.value } })),
    );
    select.value = get();
    this.refreshers.push(() => {
      if (select.value !== get()) select.value = get();
    });
    return h('label', { class: 'field' }, [h('span', { class: 'field-label', text: t(label) }), select]);
  }

  private checkboxField(label: MessageKey, get: () => boolean, set: (value: boolean) => void): HTMLElement {
    const input = h('input', { attrs: { type: 'checkbox' }, on: { change: () => set(input.checked) } });
    input.checked = get();
    this.refreshers.push(() => {
      input.checked = get();
    });
    return h('label', { class: 'field checkbox' }, [input, h('span', { text: t(label) })]);
  }

  private segmentedField<T extends string>(label: MessageKey, options: Array<{ value: T; label: string }>, get: () => T, set: (value: T) => void): HTMLElement {
    const buttons = options.map((o) =>
      h('button', { class: 'segment', text: o.label, attrs: { type: 'button', 'data-value': o.value }, on: { click: () => set(o.value) } }),
    );
    const refresh = (): void => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.value === get()));
    };
    refresh();
    this.refreshers.push(refresh);
    return h('div', { class: 'field' }, [h('span', { class: 'field-label', text: t(label) }), h('div', { class: 'segmented', attrs: { role: 'group' } }, buttons)]);
  }

  private numberField(label: MessageKey, get: () => number, set: (value: number) => void, hint?: string): HTMLElement {
    const input = h('input', { attrs: { type: 'number', step: 1 } });
    input.value = String(get());
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (Number.isFinite(value)) set(value);
      else input.value = String(get());
    });
    this.refreshers.push(() => {
      if (document.activeElement !== input) input.value = String(get());
    });
    return h('label', { class: 'field' }, [h('span', { class: 'field-label', text: t(label) }), input, hint ? h('span', { class: 'field-hint', text: hint }) : null]);
  }

  private geometryField(id: string): HTMLElement {
    const current = (): DiagramNode | undefined => this.diagram().nodes.find((n) => n.id === id);
    const field = (name: 'x' | 'y' | 'w' | 'h'): HTMLElement => {
      const input = h('input', { attrs: { type: 'number', step: 10, 'aria-label': name.toUpperCase() } });
      const get = (): string => String(current()?.[name] ?? 0);
      input.value = get();
      input.addEventListener('change', () => {
        const n = current();
        const value = Math.round(Number(input.value));
        if (!n || !Number.isFinite(value)) {
          input.value = get();
          return;
        }
        const d = this.diagram();
        let next: Diagram;
        if (name === 'x') next = moveNodes(d, [id], value - n.x, 0);
        else if (name === 'y') next = moveNodes(d, [id], 0, value - n.y);
        else {
          const min = MIN_SIZE[n.type];
          next = setNodeRect(d, id, { x: n.x, y: n.y, w: name === 'w' ? Math.max(min.w, value) : n.w, h: name === 'h' ? Math.max(min.h, value) : n.h });
        }
        this.commitDiagram(withComputedParents(next));
        input.value = get();
      });
      this.refreshers.push(() => {
        if (document.activeElement !== input) input.value = get();
      });
      return h('label', { class: 'geometry-input' }, [h('span', { text: name.toUpperCase() }), input]);
    };
    return h('div', { class: 'field' }, [
      h('span', { class: 'field-label', text: t('inspector.geometry') }),
      h('div', { class: 'geometry-grid' }, [field('x'), field('y'), field('w'), field('h')]),
    ]);
  }

  private iconButton(name: IconName, label: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
    return h('button', { class: 'icon-button', title: label, attrs: { type: 'button', 'aria-label': label, disabled }, on: { click: onClick } }, [icon(name)]);
  }

  private actionButton(name: IconName, label: string, onClick: () => void, variant = ''): HTMLButtonElement {
    return h('button', { class: `button ${variant}`.trim(), attrs: { type: 'button' }, on: { click: onClick } }, [icon(name), h('span', { text: label })]);
  }
}
