import { parseDiagram } from '../model/validate';
import type { Diagram } from '../model/types';

const DOCUMENT_KEY = 'c4-canvas.document.v1';

export function loadStoredDiagram(): Diagram | null {
  try {
    const raw = localStorage.getItem(DOCUMENT_KEY);
    return raw ? parseDiagram(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function storeDiagram(d: Diagram): boolean {
  try {
    localStorage.setItem(DOCUMENT_KEY, JSON.stringify(d));
    return true;
  } catch {
    // Quota exceeded or storage disabled: the diagram is still in memory.
    return false;
  }
}
