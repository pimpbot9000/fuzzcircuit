// Taking the circuit elsewhere: as a picture, or as a link that holds the whole circuit.
import { validate } from './model.js';
import { PALETTES, drawCircuit } from './symbols.js';

/** The circuit as an SVG picture in the colors of a theme: { w, h, paper, text } */
export function toSvg(doc, { tone = 'light', ...options }) {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  holder.style.cssText = 'position:absolute;visibility:hidden';
  holder.innerHTML = drawCircuit(doc, PALETTES[tone], { ...options, live: false });
  document.body.append(holder);
  const box = holder.firstChild.getBBox();
  holder.remove();
  const [x, y, w, h] = [box.x - 12, box.y - 12, box.width + 24, box.height + 24].map((v) => Math.round(v));
  return { w, h, paper: PALETTES[tone].paper, text: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${holder.innerHTML}</svg>` };
}

/** Turns the picture that toSvg gives into a PNG file. */
export async function toPng({ w, h, paper, text }) {
  const image = new Image(), url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    await new Promise((done, failed) => { image.onload = done; image.onerror = failed; image.src = url; });
    const canvas = document.createElement('canvas'), scale = Math.min(3, 8000 / Math.max(w, h));
    canvas.width = w * scale; canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = paper; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done, failed) => canvas.toBlob((blob) => blob ? done(blob) : failed(new Error('No picture')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

/** Packs or unpacks bytes. Stops if there are more of them than the limit. */
async function through(stream, bytes, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > limit) { reader.cancel(); throw new Error('Too large'); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** A link that carries the whole circuit. value = { doc, window, speed } */
export async function toLink(value, address) {
  const bytes = await through(new CompressionStream('deflate'), new TextEncoder().encode(JSON.stringify(value)), 1e6);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const url = `${address}#c=v1.${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
  if (url.length > 8000) throw Object.assign(new Error('Too long'), { code: 'too_long' });
  return url;
}

/** What toLink packed, from the # part of the address. Null if there is no circuit in it. Throws if the circuit is broken. */
export async function fromLink(hash) {
  const code = hash.match(/^#c=v1\.([\w-]+)$/)?.[1];
  if (!code) return null;
  const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0));
  const value = JSON.parse(new TextDecoder().decode(await through(new DecompressionStream('deflate'), bytes, 1e6)));
  return { ...value, doc: validate(value.doc) };
}
