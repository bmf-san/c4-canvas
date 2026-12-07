import type { Lang } from '../i18n';
import { renderDiagramSvg, subsetDiagram } from '../render/diagramSvg';
import type { Diagram } from '../model/types';
import { PNG_KEYWORD } from './files';
import { toAsciiJson, toJson } from './json';
import { toMarkdown } from './markdown';
import { toPlantUml } from './plantuml';
import { addTextChunk } from './png';
import { toStructurizr } from './structurizr';

export type ExportFormat = 'png' | 'svg' | 'markdown' | 'plantuml' | 'structurizr' | 'json';
export type TextFormat = Exclude<ExportFormat, 'png' | 'svg'>;

export const EXPORT_FORMATS: readonly ExportFormat[] = ['png', 'svg', 'markdown', 'plantuml', 'structurizr', 'json'];

export function isTextFormat(format: ExportFormat): format is TextFormat {
  return format !== 'png' && format !== 'svg';
}

export interface ImageSettings {
  scale: number;
  background: 'white' | 'transparent';
  includeTitle: boolean;
  includeLegend: boolean;
  embed: boolean;
  nodeIds?: readonly string[];
}

const EXTENSIONS: Record<ExportFormat, string> = {
  png: 'png',
  svg: 'svg',
  markdown: 'md',
  plantuml: 'puml',
  structurizr: 'dsl',
  json: 'json',
};

const MIME: Record<ExportFormat, string> = {
  png: 'image/png',
  svg: 'image/svg+xml',
  markdown: 'text/markdown',
  plantuml: 'text/plain',
  structurizr: 'text/plain',
  json: 'application/json',
};

export function fileBaseName(title: string): string {
  const cleaned = title
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80);
  return cleaned || 'c4-diagram';
}

export function fileName(d: Diagram, format: ExportFormat): string {
  return `${fileBaseName(d.title)}.${EXTENSIONS[format]}`;
}

export function exportText(d: Diagram, format: TextFormat, lang: Lang): string {
  switch (format) {
    case 'markdown':
      return toMarkdown(d, lang);
    case 'plantuml':
      return toPlantUml(d);
    case 'structurizr':
      return toStructurizr(d, lang);
    case 'json':
      return toJson(d);
  }
}

export function exportSvg(d: Diagram, settings: ImageSettings, lang: Lang): { svg: string; width: number; height: number } {
  return renderDiagramSvg(d, {
    background: settings.background,
    includeTitle: settings.includeTitle,
    includeLegend: settings.includeLegend,
    nodeIds: settings.nodeIds,
    embeddedModel: settings.embed ? JSON.stringify(subsetDiagram(d, settings.nodeIds)) : undefined,
    lang,
  });
}

// Browsers refuse canvases beyond these limits (Safari is the strictest).
const MAX_CANVAS_SIDE = 16384;
const MAX_CANVAS_AREA = 16384 * 16384 * 0.25;

export async function exportPng(d: Diagram, settings: ImageSettings, lang: Lang): Promise<Blob> {
  const { svg, width, height } = exportSvg(d, { ...settings, embed: false }, lang);
  let scale = settings.scale;
  scale = Math.min(scale, MAX_CANVAS_SIDE / width, MAX_CANVAS_SIDE / height, Math.sqrt(MAX_CANVAS_AREA / (width * height)));
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    ctx.scale(scale, scale);
    ctx.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the PNG'))), 'image/png'),
    );
    if (!settings.embed) return blob;
    const png = addTextChunk(new Uint8Array(await blob.arrayBuffer()), PNG_KEYWORD, toAsciiJson(subsetDiagram(d, settings.nodeIds)));
    return new Blob([png as BlobPart], { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportBlob(d: Diagram, format: ExportFormat, settings: ImageSettings, lang: Lang): Promise<Blob> {
  if (format === 'png') return exportPng(d, settings, lang);
  if (format === 'svg') return new Blob([exportSvg(d, settings, lang).svg], { type: MIME.svg });
  return new Blob([exportText(d, format, lang)], { type: `${MIME[format]};charset=utf-8` });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

