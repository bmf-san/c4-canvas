import { SVG_MODEL_TAG } from '../render/diagramSvg';
import { DiagramFormatError, parseDiagram } from '../model/validate';
import type { Diagram } from '../model/types';
import { extractModelFromMarkdown } from './markdown';
import { readTextChunk } from './png';

export const PNG_KEYWORD = 'c4-canvas';
// Exported files are far smaller; this keeps a wrong (huge) file from freezing the tab.
const MAX_FILE_BYTES = 20_000_000;

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };

function unescapeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|lt|gt|quot|apos|amp);/gi, (_, entity: string) => {
    if (entity[0] !== '#') return ENTITIES[entity.toLowerCase()] ?? '';
    const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : '';
  });
}

export function extractModelFromSvg(text: string): unknown {
  const open = text.indexOf(`<${SVG_MODEL_TAG}`);
  if (open < 0) return null;
  const start = text.indexOf('>', open);
  const end = text.indexOf(`</${SVG_MODEL_TAG}>`, start);
  if (start < 0 || end < 0) return null;
  return JSON.parse(unescapeXml(text.slice(start + 1, end)));
}

/** Finds diagram data in JSON, an exported Markdown document or an exported SVG. */
export function extractModelFromText(text: string): unknown {
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<svg')) return extractModelFromSvg(trimmed);
  return extractModelFromMarkdown(trimmed);
}

export async function readDiagramFile(file: File): Promise<Diagram> {
  if (file.size > MAX_FILE_BYTES) throw new DiagramFormatError('tooLarge');
  let model: unknown;
  if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) {
    const text = readTextChunk(new Uint8Array(await file.arrayBuffer()), PNG_KEYWORD);
    model = text === null ? null : JSON.parse(text);
  } else {
    model = extractModelFromText(await file.text());
  }
  if (model === null) throw new DiagramFormatError('notDiagram');
  return parseDiagram(model);
}
