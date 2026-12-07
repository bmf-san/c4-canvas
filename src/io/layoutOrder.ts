import { childrenMap } from '../model/geometry';
import type { Diagram, DiagramNode } from '../model/types';

interface Placed {
  n: DiagramNode;
  cx: number;
  cy: number;
}

/** Groups nodes into visual rows (top to bottom), each sorted left to right. */
export function layoutRows(nodes: readonly DiagramNode[]): DiagramNode[][] {
  const items: Placed[] = nodes
    .map((n) => ({ n, cx: n.x + n.w / 2, cy: n.y + n.h / 2 }))
    .sort((a, b) => a.cy - b.cy);
  const rows: Placed[][] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    const first = row?.[0];
    if (row && first && item.cy - first.cy <= Math.max(40, first.n.h / 2)) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => row.sort((a, b) => a.cx - b.cx).map((p) => p.n));
}

/** Text-based layouts (Mermaid, PlantUML) place shapes in statement order, so follow the canvas reading order. */
export function sortByLayout(nodes: readonly DiagramNode[]): DiagramNode[] {
  return layoutRows(nodes).flat();
}

export interface TreeNode {
  node: DiagramNode;
  children: TreeNode[];
}

export function layoutTree(d: Diagram): TreeNode[] {
  const children = childrenMap(d.nodes);
  const build = (parentId: string | null): TreeNode[] =>
    sortByLayout(children.get(parentId) ?? []).map((node) => ({ node, children: build(node.id) }));
  return build(null);
}
