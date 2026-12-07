import type { DiagramNode } from '../model/types';
import type { Font } from './text';

export interface NodeColors {
  fill: string;
  stroke: string;
  text: string;
}

// The palette used by C4-PlantUML and Structurizr's default C4 styles.
const ELEMENT_COLORS: Record<'person' | 'system' | 'container' | 'component', { internal: NodeColors; external: NodeColors }> = {
  person: {
    internal: { fill: '#08427B', stroke: '#073B6F', text: '#FFFFFF' },
    external: { fill: '#686868', stroke: '#8A8A8A', text: '#FFFFFF' },
  },
  system: {
    internal: { fill: '#1168BD', stroke: '#3C7FC0', text: '#FFFFFF' },
    external: { fill: '#999999', stroke: '#8A8A8A', text: '#FFFFFF' },
  },
  container: {
    internal: { fill: '#438DD5', stroke: '#3C7FC0', text: '#FFFFFF' },
    external: { fill: '#B3B3B3', stroke: '#A6A6A6', text: '#FFFFFF' },
  },
  component: {
    internal: { fill: '#85BBF0', stroke: '#78A8D8', text: '#000000' },
    external: { fill: '#CCCCCC', stroke: '#BFBFBF', text: '#000000' },
  },
};

export const BOUNDARY_COLOR = '#444444';
export const DEPLOYMENT_NODE_COLOR = '#888888';
export const EDGE_COLOR = '#707070';
export const EDGE_TEXT_COLOR = '#555555';

export function nodeColors(n: Pick<DiagramNode, 'type' | 'external'>): NodeColors {
  if (n.type === 'boundary') return { fill: 'none', stroke: BOUNDARY_COLOR, text: BOUNDARY_COLOR };
  if (n.type === 'deploymentNode') return { fill: '#FFFFFF', stroke: DEPLOYMENT_NODE_COLOR, text: '#000000' };
  const palette = ELEMENT_COLORS[n.type];
  return n.external ? palette.external : palette.internal;
}

export const FONTS = {
  name: { size: 15, weight: 700 },
  meta: { size: 11, weight: 400 },
  description: { size: 12, weight: 400 },
  groupName: { size: 14, weight: 700 },
  groupMeta: { size: 11, weight: 400 },
  edgeDescription: { size: 12, weight: 400 },
  edgeTechnology: { size: 11, weight: 400, italic: true },
  title: { size: 22, weight: 700 },
  subtitle: { size: 13, weight: 400 },
  legend: { size: 12, weight: 400 },
} satisfies Record<string, Font>;

export const LINE_HEIGHT = 1.3;
