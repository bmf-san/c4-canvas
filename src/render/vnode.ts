/**
 * A tiny SVG tree that renders either to DOM (the editor) or to markup (exports),
 * so that exported images match what is on the canvas.
 */
export type AttrValue = string | number | undefined | null | false;
export type Attrs = Record<string, AttrValue>;
export type Child = VNode | string;

export interface VNode {
  tag: string;
  attrs: Attrs;
  children: Child[];
}

export function el(tag: string, attrs: Attrs = {}, children: Child[] = []): VNode {
  return { tag, attrs, children };
}

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function toDom(v: VNode): SVGElement {
  const node = document.createElementNS(SVG_NS, v.tag);
  for (const [name, value] of Object.entries(v.attrs)) {
    if (value === undefined || value === null || value === false) continue;
    node.setAttribute(name, String(value));
  }
  for (const child of v.children) {
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : toDom(child));
  }
  return node;
}

// Characters that are not allowed in XML 1.0 documents.
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

export function escapeXml(text: string): string {
  return text
    .replace(INVALID_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function serializeAttrs(attrs: Attrs): string {
  return Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([name, value]) => ` ${name}="${escapeXml(String(value))}"`)
    .join('');
}

function toCompactXml(v: VNode): string {
  const inner = v.children.map((c) => (typeof c === 'string' ? escapeXml(c) : toCompactXml(c))).join('');
  return inner === '' ? `<${v.tag}${serializeAttrs(v.attrs)}/>` : `<${v.tag}${serializeAttrs(v.attrs)}>${inner}</${v.tag}>`;
}

export function toXml(v: VNode, indent = ''): string {
  // Whitespace inside <text> would be rendered, so text is never pretty-printed.
  if (v.tag === 'text' || v.children.every((c) => typeof c === 'string')) return indent + toCompactXml(v);
  const inner = v.children
    .map((c) => (typeof c === 'string' ? `${indent}  ${escapeXml(c)}` : toXml(c, `${indent}  `)))
    .join('\n');
  return `${indent}<${v.tag}${serializeAttrs(v.attrs)}>\n${inner}\n${indent}</${v.tag}>`;
}
