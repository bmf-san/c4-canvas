import type { Diagram } from '../model/types';

export function toJson(d: Diagram): string {
  return `${JSON.stringify(d, null, 2)}\n`;
}

/** JSON with every non-ASCII character escaped, for containers that only take Latin-1 text (PNG tEXt chunks). */
export function toAsciiJson(d: Diagram): string {
  return JSON.stringify(d).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
