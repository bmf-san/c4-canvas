import type { Diagram, DiagramNode, Relationship } from '../src/model/types';

export function node(id: string, type: DiagramNode['type'], rect: [number, number, number, number], extra: Partial<DiagramNode> = {}): DiagramNode {
  return {
    id,
    type,
    name: id,
    description: '',
    technology: '',
    external: false,
    shape: 'box',
    boundaryKind: 'system',
    alias: '',
    x: rect[0],
    y: rect[1],
    w: rect[2],
    h: rect[3],
    parentId: null,
    ...extra,
  };
}

export function rel(id: string, sourceId: string, targetId: string, extra: Partial<Relationship> = {}): Relationship {
  return { id, sourceId, targetId, description: 'Uses', technology: '', bidirectional: false, order: 1, labelT: 0.5, ...extra };
}

export function diagram(nodes: DiagramNode[], relationships: Relationship[] = [], extra: Partial<Diagram> = {}): Diagram {
  return { format: 'c4-canvas', version: 1, title: 'Test', level: 'container', nodes, relationships, ...extra };
}
