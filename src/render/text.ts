export const FONT_FAMILY =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Noto Sans CJK JP', 'Yu Gothic UI', Meiryo, Roboto, 'Helvetica Neue', Arial, sans-serif";

export interface Font {
  size: number;
  weight: number;
  italic?: boolean;
}

export type Measure = (text: string, font: Font) => number;

const WIDE =
  /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/;

export function isWide(ch: string): boolean {
  return WIDE.test(ch) || ch.length > 1;
}

/** Rough widths, used where no canvas is available (tests, workers). */
export const approximateMeasure: Measure = (text, font) => {
  let em = 0;
  for (const ch of text) {
    if (isWide(ch)) em += 1;
    else if (ch === ' ') em += 0.28;
    else if (/[A-Z0-9]/.test(ch)) em += 0.64;
    else em += 0.52;
  }
  return em * font.size * (font.weight >= 600 ? 1.06 : 1);
};

export function createCanvasMeasure(): Measure | null {
  if (typeof document === 'undefined') return null;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  let lastFont = '';
  return (text, font) => {
    const spec = `${font.italic ? 'italic ' : ''}${font.weight} ${font.size}px ${FONT_FAMILY}`;
    if (spec !== lastFont) {
      ctx.font = spec;
      lastFont = spec;
    }
    return ctx.measureText(text).width;
  };
}

let measureImpl: Measure = approximateMeasure;
const cache = new Map<string, number>();

export function setMeasure(measure: Measure): void {
  measureImpl = measure;
  cache.clear();
}

export function measureText(text: string, font: Font): number {
  const key = `${font.size}|${font.weight}|${font.italic ? 1 : 0}|${text}`;
  let width = cache.get(key);
  if (width === undefined) {
    width = measureImpl(text, font);
    if (cache.size > 20000) cache.clear();
    cache.set(key, width);
  }
  return width;
}

// Characters that must not start a line in Japanese typesetting (kinsoku).
const NO_LINE_START = new Set([...'、。，．,.)）]］}｝」』】〕〉》！？!?ー〜…・：；:;ゃゅょっャュョッぁぃぅぇぉァィゥェォ']);

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let word = '';
  for (const ch of text) {
    if (ch === ' ' || ch === '\t' || isWide(ch)) {
      if (word) tokens.push(word);
      word = '';
      tokens.push(ch === '\t' ? ' ' : ch);
    } else {
      word += ch;
    }
  }
  if (word) tokens.push(word);
  return tokens;
}

function ellipsize(line: string, maxWidth: number, font: Font): string {
  const chars = Array.from(line.trimEnd());
  while (chars.length > 0 && measureText(chars.join('') + '…', font) > maxWidth) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** Breaks text into lines that fit `maxWidth`, ending with "…" when it needs more than `maxLines`. */
export function wrapText(text: string, maxWidth: number, font: Font, maxLines = Infinity): string[] {
  if (text.trim() === '' || maxLines <= 0) return [];
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = '';
    for (const token of tokenize(paragraph)) {
      if (token === ' ' && line === '') continue;
      if (measureText((line + token).trimEnd(), font) <= maxWidth) {
        line += token;
        continue;
      }
      if (line !== '' && NO_LINE_START.has(token[0]!)) {
        line += token;
        continue;
      }
      if (line.trim() !== '') lines.push(line.trimEnd());
      line = '';
      if (token === ' ') continue;
      if (measureText(token, font) <= maxWidth) {
        line = token;
        continue;
      }
      for (const ch of token) {
        if (line !== '' && measureText(line + ch, font) > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    lines.push(line.trimEnd());
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = ellipsize(kept[maxLines - 1]!, maxWidth, font);
  return kept;
}

/**
 * Like CSS `text-wrap: balance`: the same number of lines as `wrapText`, but with lines of similar length,
 * so that a name does not end with a single character on its last line.
 */
export function wrapBalanced(text: string, maxWidth: number, font: Font, maxLines = Infinity): string[] {
  const lines = wrapText(text, maxWidth, font, maxLines);
  if (lines.length < 2 || lines.length > 4 || text.includes('\n')) return lines;
  if (wrapText(text, maxWidth, font).length > lines.length) return lines;
  let fits = maxWidth;
  let tooNarrow = maxWidth / 2;
  for (let i = 0; i < 8; i++) {
    const mid = (fits + tooNarrow) / 2;
    if (wrapText(text, mid, font).length <= lines.length) fits = mid;
    else tooNarrow = mid;
  }
  return wrapText(text, fits, font, maxLines);
}
