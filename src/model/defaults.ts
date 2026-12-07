import { newId } from './ids';
import type { BoundaryKind, Diagram, DiagramLevel, DiagramNode, NodeType, Shape } from './types';

export const GRID_SIZE = 10;

export const DEFAULT_SIZE: Readonly<Record<NodeType, { w: number; h: number }>> = {
  person: { w: 220, h: 200 },
  system: { w: 240, h: 150 },
  container: { w: 240, h: 150 },
  component: { w: 220, h: 130 },
  boundary: { w: 560, h: 380 },
  deploymentNode: { w: 560, h: 380 },
};

export const MIN_SIZE: Readonly<Record<NodeType, { w: number; h: number }>> = {
  person: { w: 100, h: 120 },
  system: { w: 100, h: 60 },
  container: { w: 100, h: 60 },
  component: { w: 100, h: 60 },
  boundary: { w: 160, h: 100 },
  deploymentNode: { w: 160, h: 100 },
};

export type PresetId =
  | 'person'
  | 'person-ext'
  | 'system'
  | 'system-ext'
  | 'container'
  | 'container-db'
  | 'container-queue'
  | 'container-ext'
  | 'component'
  | 'boundary-enterprise'
  | 'boundary-system'
  | 'boundary-container'
  | 'deployment-node';

export interface NodePreset {
  id: PresetId;
  type: NodeType;
  external: boolean;
  shape: Shape;
  boundaryKind: BoundaryKind;
  /** Single key that switches to the insert tool for this preset. */
  shortcut?: string;
}

function preset(id: PresetId, type: NodeType, extra: Partial<NodePreset> = {}): NodePreset {
  return { id, type, external: false, shape: 'box', boundaryKind: 'system', ...extra };
}

export const PRESETS: readonly NodePreset[] = [
  preset('person', 'person', { shortcut: 'p' }),
  preset('person-ext', 'person', { external: true }),
  preset('system', 'system', { shortcut: 's' }),
  preset('system-ext', 'system', { external: true }),
  preset('container', 'container', { shortcut: 'c' }),
  preset('container-db', 'container', { shape: 'database', shortcut: 'd' }),
  preset('container-queue', 'container', { shape: 'queue', shortcut: 'q' }),
  preset('container-ext', 'container', { external: true }),
  preset('component', 'component', { shortcut: 'o' }),
  preset('boundary-system', 'boundary', { boundaryKind: 'system', shortcut: 'b' }),
  preset('boundary-container', 'boundary', { boundaryKind: 'container' }),
  preset('boundary-enterprise', 'boundary', { boundaryKind: 'enterprise' }),
  preset('deployment-node', 'deploymentNode', { shortcut: 'n' }),
];

export function presetById(id: string): NodePreset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function snapToGrid(value: number, grid = GRID_SIZE): number {
  return Math.round(value / grid) * grid;
}

/** Creates a node of the preset's default size whose center is at (cx, cy). */
export function createNode(p: NodePreset, cx: number, cy: number, name: string): DiagramNode {
  const size = DEFAULT_SIZE[p.type];
  return {
    id: newId('n_'),
    type: p.type,
    name,
    description: '',
    technology: '',
    external: p.external,
    shape: p.shape,
    boundaryKind: p.boundaryKind,
    alias: '',
    x: snapToGrid(cx - size.w / 2),
    y: snapToGrid(cy - size.h / 2),
    w: size.w,
    h: size.h,
    parentId: null,
  };
}

export function emptyDiagram(title: string, level: DiagramLevel = 'container'): Diagram {
  return { format: 'c4-canvas', version: 1, title, level, nodes: [], relationships: [] };
}
