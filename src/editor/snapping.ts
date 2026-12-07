import type { Rect } from '../model/geometry';

export interface Guide {
  axis: 'x' | 'y';
  /** x of a vertical guide, or y of a horizontal guide. */
  position: number;
  start: number;
  end: number;
}

export interface SnapResult {
  dx: number;
  dy: number;
  snappedX: boolean;
  snappedY: boolean;
  guides: Guide[];
}

const xs = (r: Rect): number[] => [r.x, r.x + r.w / 2, r.x + r.w];
const ys = (r: Rect): number[] => [r.y, r.y + r.h / 2, r.y + r.h];

function best(values: number[], targets: number[], threshold: number): number | null {
  let delta: number | null = null;
  for (const v of values) {
    for (const t of targets) {
      const d = t - v;
      if (Math.abs(d) <= threshold && (delta === null || Math.abs(d) < Math.abs(delta))) delta = d;
    }
  }
  return delta;
}

/** Smart guides: aligns the edges and centers of `moving` with those of `others`. */
export function snapToOthers(moving: Rect, others: readonly Rect[], threshold: number): SnapResult {
  const dx = best(xs(moving), others.flatMap(xs), threshold);
  const dy = best(ys(moving), others.flatMap(ys), threshold);
  const snapped = { ...moving, x: moving.x + (dx ?? 0), y: moving.y + (dy ?? 0) };
  const guides: Guide[] = [];
  if (dx !== null) {
    for (const x of xs(snapped)) {
      const matches = others.filter((o) => xs(o).some((ox) => Math.abs(ox - x) < 0.5));
      if (matches.length === 0) continue;
      const all = [snapped, ...matches];
      guides.push({ axis: 'x', position: x, start: Math.min(...all.map((r) => r.y)), end: Math.max(...all.map((r) => r.y + r.h)) });
    }
  }
  if (dy !== null) {
    for (const y of ys(snapped)) {
      const matches = others.filter((o) => ys(o).some((oy) => Math.abs(oy - y) < 0.5));
      if (matches.length === 0) continue;
      const all = [snapped, ...matches];
      guides.push({ axis: 'y', position: y, start: Math.min(...all.map((r) => r.x)), end: Math.max(...all.map((r) => r.x + r.w)) });
    }
  }
  return { dx: dx ?? 0, dy: dy ?? 0, snappedX: dx !== null, snappedY: dy !== null, guides };
}
