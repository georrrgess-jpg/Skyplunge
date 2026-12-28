// The reference board as one picture to keep: the same wall on light paper, with the credits below it, since the
// licences ask that they go wherever the pictures go.
import { wall } from './refs-layout.js';

const W = 2400, EDGE = 72, GAP = 22, INK = '#1b1c20', SOFT = '#5c5f67';
const FACE = "Onest, 'Segoe UI', sans-serif";
const load = (src) => new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('a picture could not be read')); i.src = src; });

/** As many of the words as fit. */
function fitting(g, words, room) {
  if (g.measureText(words).width <= room) return words;
  let n = words.length;
  while (n > 1 && g.measureText(`${words.slice(0, n)}…`).width > room) n--;
  return `${words.slice(0, n).trimEnd()}…`;
}

/**
 * @param o { title, items: [{ src, w, h }], credits: [{ n, title, by, licence, from, url }] }
 * @returns the bytes of a PNG
 */
export async function shoot({ title, items, credits }) {
  await Promise.all([document.fonts.load(`650 64px ${FACE}`), document.fonts.load(`450 22px ${FACE}`)]).catch(() => {});
  const there = (await Promise.all(items.map(async (x, i) => ({ x, credit: credits[i], img: x.src ? await load(x.src).catch(() => null) : null })))).filter((t) => t.img);
  if (!there.length) throw new Error('there is no picture yet');
  const wide = W - EDGE * 2, foot = 40, top = 206, shapes = there.map((t) => ({ w: t.img.naturalWidth, h: t.img.naturalHeight }));
  // On paper there is no screen to fill: it is as high as is best for the pictures.
  let high = 0, best = null;
  for (let h = there.length > 3 ? 1080 : 700; h <= 1900; h += 40) {
    const got = wall(shapes, { w: wide, h, gap: GAP, foot, unit: 2, all: true, most: 16 });
    if (!best || got.off < best.off) (best = got), (high = h);
  }
  const { places } = best;
  const cols = there.length > 6 ? 3 : 2, rows = Math.ceil(there.length / cols), LINE = 92, under = top + high + 44, H = under + rows * LINE + EDGE;
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: Math.round(H) }), g = canvas.getContext('2d');
  g.fillStyle = '#fbfaf8';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  g.fillStyle = INK;
  g.font = `650 72px ${FACE}`;
  g.letterSpacing = '-2.2px';
  g.fillText(fitting(g, title, wide), EDGE - 3, 138);
  g.letterSpacing = '0px';
  g.imageSmoothingQuality = 'high';
  for (const p of places) {
    const { img, credit } = there[p.i], x = EDGE + p.x, y = top + p.y, k = Math.max(p.w / img.naturalWidth, p.h / img.naturalHeight), sw = p.w / k, sh = p.h / k;
    g.save();
    g.beginPath();
    g.roundRect(x, y, p.w, p.h, p.i ? 22 : 30);
    g.clip();
    g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * (img.naturalWidth < img.naturalHeight ? 0.28 : 0.5), sw, sh, x, y, p.w, p.h);
    g.restore();
    g.font = `650 22px ${FACE}`;
    g.fillStyle = INK;
    g.fillText(String(credit.n), x + 4, y + p.h + 30);
  }
  g.fillStyle = 'rgba(20, 21, 26, 0.12)';
  g.fillRect(EDGE, under - 22, wide, 2);
  const room = (wide - 48 * (cols - 1)) / cols;
  there.forEach(({ credit: c }, i) => {
    const x = EDGE + (i % cols) * (room + 48), y = under + 34 + Math.floor(i / cols) * LINE, in_ = 44;
    g.fillStyle = INK;
    g.font = `650 24px ${FACE}`;
    g.fillText(String(c.n), x, y);
    g.fillText(fitting(g, c.title, room - in_), x + in_, y);
    g.fillStyle = SOFT;
    g.font = `450 21px ${FACE}`;
    g.fillText(fitting(g, `${c.by}, ${c.licence}`, room - in_), x + in_, y + 28);
    g.fillText(fitting(g, c.url, room - in_), x + in_, y + 54);
  });
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('it is too large');
  return new Uint8Array(await blob.arrayBuffer());
}
