export type ElementType = 'person' | 'system' | 'container' | 'component';
export type GroupType = 'boundary' | 'deploymentNode';
export type NodeType = ElementType | GroupType;
export type Shape = 'box' | 'database' | 'queue';
export type BoundaryKind = 'enterprise' | 'system' | 'container' | 'generic';
export type DiagramLevel = 'context' | 'container' | 'component' | 'dynamic' | 'deployment';

export const ELEMENT_TYPES: readonly ElementType[] = ['person', 'system', 'container', 'component'];
export const NODE_TYPES: readonly NodeType[] = [...ELEMENT_TYPES, 'boundary', 'deploymentNode'];
export const SHAPES: readonly Shape[] = ['box', 'database', 'queue'];
export const BOUNDARY_KINDS: readonly BoundaryKind[] = ['enterprise', 'system', 'container', 'generic'];
export const DIAGRAM_LEVELS: readonly DiagramLevel[] = ['context', 'container', 'component', 'dynamic', 'deployment'];

export interface DiagramNode {
  id: string;
  type: NodeType;
  name: string;
  description: string;
  /** Technology for containers, components and deployment nodes; the type label of a generic boundary. */
  technology: string;
  external: boolean;
  shape: Shape;
  boundaryKind: BoundaryKind;
  /** Identifier used in the exported code. Empty means "generate one from the name". */
  alias: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Derived from the geometry: the smallest boundary or deployment node that contains the node's center. */
  parentId: string | null;
}

export interface Relationship {
  id: string;
  sourceId: string;
  targetId: string;
  description: string;
  technology: string;
  bidirectional: boolean;
  /** Step number in dynamic diagrams. */
  order: number;
  /** Position of the label along the line, from 0 (source) to 1 (target). */
  labelT: number;
}

export interface Diagram {
  format: 'c4-canvas';
  version: 1;
  title: string;
  level: DiagramLevel;
  nodes: DiagramNode[];
  relationships: Relationship[];
}

export function isGroup(node: Pick<DiagramNode, 'type'>): boolean {
  return node.type === 'boundary' || node.type === 'deploymentNode';
}

export function isElement(node: Pick<DiagramNode, 'type'>): boolean {
  return !isGroup(node);
}

export function supportsShape(node: Pick<DiagramNode, 'type'>): boolean {
  return node.type === 'system' || node.type === 'container' || node.type === 'component';
}

export function supportsTechnology(node: Pick<DiagramNode, 'type' | 'boundaryKind'>): boolean {
  if (node.type === 'boundary') return node.boundaryKind === 'generic';
  return node.type === 'container' || node.type === 'component' || node.type === 'deploymentNode';
}

export function supportsDescription(node: Pick<DiagramNode, 'type'>): boolean {
  return node.type !== 'boundary';
}
