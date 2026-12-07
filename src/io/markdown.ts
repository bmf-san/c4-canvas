import { t, type Lang, type MessageKey } from '../i18n';
import { dynamicIndexMap } from '../render/edges';
import type { Diagram, DiagramNode } from '../model/types';
import { toMermaid } from './mermaid';
import { sortByLayout } from './layoutOrder';

export const MARKDOWN_MODEL_START = '<!-- c4-canvas:model';
const MARKDOWN_MODEL_END = '-->';

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim();
}

function typeName(n: DiagramNode, lang: Lang): string {
  const key: MessageKey = n.type === 'boundary' ? `boundary.${n.boundaryKind}` : `type.${n.type}`;
  const name = n.type === 'boundary' ? `${t(key, undefined, lang)} (${t('type.boundary', undefined, lang)})` : t(key, undefined, lang);
  return n.external ? `${name} (${t('md.external', undefined, lang)})` : name;
}

/**
 * A Markdown document that GitHub renders as a diagram. The diagram data is kept in an HTML comment
 * (invisible when rendered) so that the file can be opened again in C4 Canvas.
 */
export function toMarkdown(d: Diagram, lang: Lang): string {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const name = (id: string | null): string => (id === null ? '' : cell(byId.get(id)?.name ?? ''));
  const out: string[] = [];
  const title = d.title.replace(/\s+/g, ' ').trim();
  if (title) out.push(`# ${title}`, '');
  out.push('```mermaid', toMermaid(d).trimEnd(), '```', '');

  const elements = sortByLayout(d.nodes);
  if (elements.length > 0) {
    out.push(`## ${t('md.elements', undefined, lang)}`, '');
    out.push(
      `| ${['md.name', 'md.type', 'md.technology', 'md.description', 'md.parent'].map((k) => t(k as MessageKey, undefined, lang)).join(' | ')} |`,
      '| --- | --- | --- | --- | --- |',
    );
    for (const n of elements) {
      const hasTechnology = n.type !== 'person' && n.type !== 'system' && (n.type !== 'boundary' || n.boundaryKind === 'generic');
      const technology = hasTechnology ? n.technology : '';
      out.push(`| ${[cell(n.name), cell(typeName(n, lang)), cell(technology), cell(n.description), name(n.parentId)].join(' | ')} |`);
    }
    out.push('');
  }

  if (d.relationships.length > 0) {
    const index = dynamicIndexMap(d);
    const relationships = [...d.relationships].sort((a, b) => index.get(a.id)! - index.get(b.id)!);
    out.push(`## ${t('md.relationships', undefined, lang)}`, '');
    out.push(
      `| # | ${['md.from', 'md.to', 'md.description', 'md.technology'].map((k) => t(k as MessageKey, undefined, lang)).join(' | ')} |`,
      '| --- | --- | --- | --- | --- |',
    );
    relationships.forEach((r, i) => {
      const arrow = r.bidirectional ? ' ↔' : '';
      out.push(`| ${i + 1} | ${name(r.sourceId)}${arrow} | ${name(r.targetId)} | ${cell(r.description)} | ${cell(r.technology)} |`);
    });
    out.push('');
  }

  out.push(MARKDOWN_MODEL_START, escapeForComment(JSON.stringify(d, null, 2)), MARKDOWN_MODEL_END, '');
  return out.join('\n');
}

/** "--" never occurs in JSON outside strings, so escaping it there keeps the JSON valid and the comment closed. */
function escapeForComment(json: string): string {
  return json.replace(/--/g, '-\\u002d');
}

export function extractModelFromMarkdown(text: string): unknown {
  const start = text.indexOf(MARKDOWN_MODEL_START);
  if (start < 0) return null;
  const end = text.indexOf(MARKDOWN_MODEL_END, start + MARKDOWN_MODEL_START.length);
  if (end < 0) return null;
  return JSON.parse(text.slice(start + MARKDOWN_MODEL_START.length, end));
}

