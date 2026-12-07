import { describe, expect, it } from 'vitest';
import { computeParentMap, withComputedParents } from '../src/model/geometry';
import { alignNodes, deleteItems, distributeNodes, extractClip, insertClip, moveNodes } from '../src/model/ops';
import { parseDiagram, DiagramFormatError } from '../src/model/validate';
import { diagram, node, rel } from './helpers';

describe('computeParentMap', () => {
  it('puts a node in the smallest group that contains its center', () => {
    const nodes = [
      node('outer', 'boundary', [0, 0, 1000, 1000]),
      node('inner', 'deploymentNode', [100, 100, 400, 400]),
      node('a', 'container', [150, 150, 100, 80]),
      node('b', 'container', [700, 700, 100, 80]),
      node('c', 'container', [2000, 0, 100, 80]),
    ];
    const parents = computeParentMap(nodes);
    expect(parents.get('a')).toBe('inner');
    expect(parents.get('inner')).toBe('outer');
    expect(parents.get('b')).toBe('outer');
    expect(parents.get('c')).toBeNull();
    expect(parents.get('outer')).toBeNull();
  });

  it('never nests a group inside a smaller one, so overlaps cannot form cycles', () => {
    const parents = computeParentMap([node('big', 'boundary', [0, 0, 600, 600]), node('small', 'boundary', [200, 200, 300, 300])]);
    expect(parents.get('small')).toBe('big');
    expect(parents.get('big')).toBeNull();
  });

  it('keeps the contents of a duplicated boundary in the copy, also after a reload', () => {
    const d = withComputedParents(diagram([node('b', 'boundary', [0, 0, 500, 500]), node('x', 'container', [50, 50, 100, 80])]));
    const { diagram: duplicated, nodeIds } = insertClip(d, extractClip(d, ['b']), 0, 0);
    const copyOf = (type: string): string => nodeIds.find((id) => duplicated.nodes.find((n) => n.id === id)!.type === type)!;
    const reloaded = parseDiagram(JSON.parse(JSON.stringify(duplicated)));
    expect(reloaded.nodes.find((n) => n.id === copyOf('container'))!.parentId).toBe(copyOf('boundary'));
    expect(reloaded.nodes.find((n) => n.id === 'x')!.parentId).toBe('b');
  });
});

describe('ops', () => {
  const d = withComputedParents(
    diagram(
      [node('b', 'boundary', [0, 0, 500, 500]), node('x', 'container', [50, 50, 100, 80]), node('y', 'container', [900, 0, 100, 80])],
      [rel('r1', 'x', 'y'), rel('r2', 'y', 'x')],
    ),
  );

  it('moves nested nodes together with their group', () => {
    const moved = moveNodes(d, ['b'], 10, 20);
    expect(moved.nodes.find((n) => n.id === 'x')).toMatchObject({ x: 60, y: 70 });
    expect(moved.nodes.find((n) => n.id === 'y')).toMatchObject({ x: 900, y: 0 });
  });

  it('deletes nested nodes and the relationships attached to deleted nodes', () => {
    const after = deleteItems(d, ['b'], []);
    expect(after.nodes.map((n) => n.id)).toEqual(['y']);
    expect(after.relationships).toEqual([]);
  });

  it('pastes copies with new ids, keeping the relationships between copied nodes only', () => {
    const withAlias = { ...d, nodes: d.nodes.map((n) => (n.id === 'x' ? { ...n, alias: 'api' } : n)) };
    const { diagram: pasted, nodeIds } = insertClip(withAlias, extractClip(withAlias, ['b']), 20, 20);
    expect(nodeIds).toHaveLength(2);
    const copies = pasted.nodes.filter((n) => nodeIds.includes(n.id));
    const copiedBoundary = copies.find((n) => n.type === 'boundary')!;
    const copiedContainer = copies.find((n) => n.type === 'container')!;
    expect(copiedContainer.parentId).toBe(copiedBoundary.id);
    expect(copiedContainer.alias).toBe('');
    expect(pasted.relationships).toHaveLength(2);
  });

  it('aligns and distributes the outermost selected nodes', () => {
    const row = diagram([node('a', 'system', [0, 0, 100, 50]), node('b', 'system', [130, 40, 100, 50]), node('c', 'system', [500, 90, 100, 50])]);
    expect(alignNodes(row, ['a', 'b', 'c'], 'top').nodes.map((n) => n.y)).toEqual([0, 0, 0]);
    expect(distributeNodes(row, ['a', 'b', 'c'], 'horizontal').nodes.map((n) => n.x)).toEqual([0, 250, 500]);
  });
});

describe('parseDiagram', () => {
  it('rejects data that is not a diagram', () => {
    expect(() => parseDiagram({ hello: 'world' })).toThrow(DiagramFormatError);
    expect(() => parseDiagram({ format: 'c4-canvas', version: 2, nodes: [] })).toThrow(DiagramFormatError);
  });

  it('repairs untrusted input instead of trusting it', () => {
    const d = parseDiagram({
      format: 'c4-canvas',
      nodes: [
        { id: 'a', type: 'container', name: 'A\u0007', x: 'NaN', w: 1 },
        { id: 'a', type: 'person' },
        { id: 'bad id!', type: 'system' },
        { id: 'b', type: 'unknown', alias: '1-not-valid' },
      ],
      relationships: [
        { id: 'r1', sourceId: 'a', targetId: 'b' },
        { id: 'r2', sourceId: 'a', targetId: 'missing' },
        { id: 'r3', sourceId: 'a', targetId: 'a' },
      ],
    });
    expect(d.nodes.map((n) => n.id)).toEqual(['a', 'b']);
    expect(d.nodes[0]).toMatchObject({ name: 'A', x: 0, type: 'container' });
    expect(d.nodes[0]!.w).toBeGreaterThanOrEqual(100);
    expect(d.nodes[1]).toMatchObject({ type: 'system', alias: '' });
    expect(d.relationships.map((r) => r.id)).toEqual(['r1']);
  });
});
