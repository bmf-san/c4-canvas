import { describe, expect, it } from 'vitest';
import { addTextChunk, crc32, readTextChunk } from '../src/io/png';
import { decodeShareFragment, encodeShareFragment, hasShareFragment } from '../src/io/share';
import { toAsciiJson } from '../src/io/json';
import { sampleDiagram } from '../src/model/sample';
import { parseDiagram, DiagramFormatError } from '../src/model/validate';
import { Store } from '../src/editor/store';
import { wrapText } from '../src/render/text';
import { diagram, node } from './helpers';

// A 1x1 transparent PNG.
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0),
);

describe('PNG text chunks', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
  });

  it('round-trips the diagram, including non-ASCII text', () => {
    const d = sampleDiagram('ja');
    const png = addTextChunk(PNG, 'c4-canvas', toAsciiJson(d));
    expect(png.length).toBeGreaterThan(PNG.length);
    expect(Array.from(png.subarray(png.length - 12))).toEqual(Array.from(PNG.subarray(PNG.length - 12)));
    expect(parseDiagram(JSON.parse(readTextChunk(png, 'c4-canvas')!))).toEqual(d);
    expect(readTextChunk(PNG, 'c4-canvas')).toBeNull();
  });
});

describe('share links', () => {
  it('round-trips the diagram through the URL fragment', async () => {
    const d = sampleDiagram('en');
    const fragment = await encodeShareFragment(JSON.stringify(d));
    expect(hasShareFragment(fragment)).toBe(true);
    expect(fragment).toMatch(/^#d=[A-Za-z0-9_-]+$/);
    expect(parseDiagram(await decodeShareFragment(fragment))).toEqual(d);
  });

  it('refuses links that expand to a huge payload', async () => {
    const bomb = await encodeShareFragment(`{"nodes":[],"padding":"${' '.repeat(6_000_000)}"}`);
    expect(bomb.length).toBeLessThan(20_000);
    await expect(decodeShareFragment(bomb)).rejects.toThrow(DiagramFormatError);
  });
});

describe('Store history', () => {
  const base = diagram([node('a', 'system', [0, 0, 100, 60])]);

  it('undoes and redoes commits, restoring the selection', () => {
    const store = new Store({ diagram: base, selection: { nodeIds: ['a'], relIds: [] }, viewport: { x: 0, y: 0, zoom: 1 }, tool: { kind: 'select' } });
    const moved = { ...base, nodes: [{ ...base.nodes[0]!, x: 50 }] };
    store.commit(moved, { selection: { nodeIds: [], relIds: [] } });
    store.undo();
    expect(store.get().diagram).toBe(base);
    expect(store.get().selection.nodeIds).toEqual(['a']);
    store.redo();
    expect(store.get().diagram).toBe(moved);
  });

  it('merges typing in one field into a single undo step', () => {
    const store = new Store({ diagram: base, selection: { nodeIds: [], relIds: [] }, viewport: { x: 0, y: 0, zoom: 1 }, tool: { kind: 'select' } });
    store.commit({ ...base, title: 'A' }, { coalesceKey: 'title' });
    store.commit({ ...base, title: 'AB' }, { coalesceKey: 'title' });
    store.undo();
    expect(store.get().diagram.title).toBe('Test');
    expect(store.canUndo()).toBe(false);
  });

  it('records a drag once, when it is committed', () => {
    const store = new Store({ diagram: base, selection: { nodeIds: [], relIds: [] }, viewport: { x: 0, y: 0, zoom: 1 }, tool: { kind: 'select' } });
    store.preview({ ...base, title: 'step 1' });
    store.preview({ ...base, title: 'step 2' });
    store.commit(store.get().diagram);
    store.undo();
    expect(store.get().diagram).toBe(base);
  });
});

describe('wrapText', () => {
  const font = { size: 10, weight: 400 };

  it('breaks Japanese text between characters but keeps punctuation off the start of a line', () => {
    const lines = wrapText('ハッシュ化した認証情報を保存する。', 40, font);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => !l.startsWith('。'))).toBe(true);
    expect(lines.join('')).toBe('ハッシュ化した認証情報を保存する。');
  });

  it('breaks English text between words and marks cut text with an ellipsis', () => {
    expect(wrapText('Makes API calls to', 60, font)).toEqual(['Makes API', 'calls to']);
    const cut = wrapText('one two three four five six seven', 40, font, 2);
    expect(cut).toHaveLength(2);
    expect(cut[1]!.endsWith('…')).toBe(true);
  });
});
