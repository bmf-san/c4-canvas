import { DiagramFormatError } from '../model/validate';

/** Share links carry the diagram in the URL fragment, which browsers never send to the server. */

const PREFIX = '#d=';
// Diagrams are small; the limits stop crafted links from exhausting memory (e.g. a "zip bomb").
const MAX_ENCODED_LENGTH = 2_000_000;
const MAX_DECODED_BYTES = 5_000_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new DiagramFormatError('tooLarge');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function transform(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): ReadableStream<Uint8Array> {
  return new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
}

export async function encodeShareFragment(json: string): Promise<string> {
  const compressed = await readAll(transform(new TextEncoder().encode(json), new CompressionStream('deflate-raw')), Infinity);
  return `${PREFIX}${toBase64Url(compressed)}`;
}

export function hasShareFragment(hash: string): boolean {
  return hash.startsWith(PREFIX) && hash.length > PREFIX.length;
}

export async function decodeShareFragment(hash: string): Promise<unknown> {
  if (hash.length > MAX_ENCODED_LENGTH) throw new DiagramFormatError('tooLarge');
  const bytes = await readAll(transform(fromBase64Url(hash.slice(PREFIX.length)), new DecompressionStream('deflate-raw')), MAX_DECODED_BYTES);
  return JSON.parse(new TextDecoder().decode(bytes));
}
