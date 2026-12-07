import { isGroup } from '../model/types';
import { patchNode, patchRelationship } from '../model/ops';
import { computeEdgeGeometries } from '../render/edges';
import { FONTS } from '../render/style';
import { FONT_FAMILY } from '../render/text';
import { h } from './dom';
import type { Store } from './store';

export type EditTarget = { kind: 'node'; id: string } | { kind: 'edge'; id: string };

interface Placement {
  left: number;
  width: number;
  /** Either the top edge, or the vertical center of the editor. */
  top?: number;
  centerY?: number;
  fontSize: number;
  fontWeight: number;
  align: 'left' | 'center';
}

/** Edits a name or a relationship label in place, on top of the canvas. */
export class InlineEditor {
  private input: HTMLTextAreaElement | null = null;
  private target: EditTarget | null = null;
  private original = '';
  private placement: Placement | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly store: Store,
  ) {}

  get active(): boolean {
    return this.input !== null;
  }

  start(target: EditTarget): void {
    this.commit();
    const { diagram, viewport } = this.store.get();
    const z = viewport.zoom;
    const toScreenX = (x: number): number => x * z + viewport.x;
    const toScreenY = (y: number): number => y * z + viewport.y;
    let value: string;
    let placement: Placement;
    if (target.kind === 'node') {
      const n = diagram.nodes.find((node) => node.id === target.id);
      if (!n) return;
      value = n.name;
      if (isGroup(n)) {
        placement = {
          left: toScreenX(n.x + 6),
          top: toScreenY(n.y + 6),
          width: Math.max(180, Math.min(n.w - 12, 360) * z),
          fontSize: FONTS.groupName.size * z,
          fontWeight: FONTS.groupName.weight,
          align: 'left',
        };
      } else {
        const width = Math.max(140, (n.w - 16) * z);
        const bodyTop = n.type === 'person' ? n.h * 0.38 : 0;
        placement = {
          left: toScreenX(n.x + n.w / 2) - width / 2,
          centerY: toScreenY(n.y + bodyTop + (n.h - bodyTop) / 2),
          width,
          fontSize: FONTS.name.size * z,
          fontWeight: FONTS.name.weight,
          align: 'center',
        };
      }
    } else {
      const r = diagram.relationships.find((rel) => rel.id === target.id);
      const g = r ? computeEdgeGeometries(diagram).get(r.id) : undefined;
      if (!r || !g) return;
      value = r.description;
      const width = Math.max(180, 200 * z);
      placement = {
        left: toScreenX(g.label.x) - width / 2,
        centerY: toScreenY(g.label.y),
        width,
        fontSize: FONTS.edgeDescription.size * z,
        fontWeight: FONTS.edgeDescription.weight,
        align: 'center',
      };
    }

    const input = h('textarea', {
      class: 'inline-editor',
      attrs: { rows: 1, spellcheck: 'false', 'aria-label': target.kind === 'node' ? 'name' : 'description' },
      on: {
        keydown: (e) => {
          e.stopPropagation();
          // Enter also confirms IME conversion (Japanese input); only a plain Enter finishes editing.
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            this.cancel();
          }
        },
        input: () => this.layout(),
        blur: () => this.commit(),
        pointerdown: (e) => e.stopPropagation(),
        wheel: (e) => e.stopPropagation(),
      },
    });
    input.value = value;
    input.style.fontFamily = FONT_FAMILY;
    input.style.fontSize = `${Math.min(28, Math.max(12, placement.fontSize))}px`;
    input.style.fontWeight = String(placement.fontWeight);
    input.style.textAlign = placement.align;
    input.style.width = `${placement.width}px`;
    input.style.left = `${placement.left}px`;

    this.input = input;
    this.target = target;
    this.original = value;
    this.placement = placement;
    this.host.append(input);
    this.layout();
    input.focus();
    input.select();
  }

  private layout(): void {
    const input = this.input;
    const placement = this.placement;
    if (!input || !placement) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
    const top = placement.top ?? (placement.centerY ?? 0) - input.offsetHeight / 2;
    input.style.top = `${top}px`;
  }

  commit(): void {
    const input = this.input;
    const target = this.target;
    if (!input || !target) return;
    const value = input.value;
    this.close();
    if (value === this.original) return;
    const d = this.store.get().diagram;
    if (target.kind === 'node') this.store.commit(patchNode(d, target.id, { name: value.replace(/\s*\n\s*/g, ' ').trim() }));
    else this.store.commit(patchRelationship(d, target.id, { description: value.trim() }));
  }

  cancel(): void {
    this.close();
  }

  private close(): void {
    const input = this.input;
    this.input = null;
    this.target = null;
    this.placement = null;
    input?.remove();
  }
}
