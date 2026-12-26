'use strict';
// Programs that draw everything themselves tell Windows nothing of what is in them. What has words on it can still be
// named: the picture of the window is read on this PC, by the reader in ../ocr/, and gives names with their places.
const { missing, workIn } = require('../aim');
const { Aborted, sleep } = require('../input');
const { short } = require('../outline');
const { bare, match } = require('./names');

const MOST = 60;
const OPENS_MS = 260; // a menu that such a program draws, before it is read again

/** The words of a line with a wide gap between them are different things: "File   Edit   View". */
function pieces(line) {
  const out = [];
  for (const w of [...line].sort((a, b) => a.x - b.x)) {
    const last = out.at(-1);
    if (last && w.x - (last.x + last.w) < Math.max(last.h, w.h) * 0.75) {
      const y = Math.min(last.y, w.y), end = Math.max(last.y + last.h, w.y + w.h);
      Object.assign(last, { name: `${last.name} ${w.text}`, w: w.x + w.w - last.x, y, h: end - y });
    } else out.push({ name: w.text, x: w.x, y: w.y, w: w.w, h: w.h });
  }
  return out;
}

/** @returns [{ name, type, x, y, w, h }] of what is written in a window, x and y the middle in pixels of the screen; null when nothing can be read here */
async function written(bob, hwnd, bounds) {
  const { reader, screen, input } = bob, a = input.area?.(hwnd);
  if (!reader || !screen.full || !a || !bounds) return null;
  const x = Math.max(a.x, bounds.x), y = Math.max(a.y, bounds.y), rect = { x: x - bounds.x, y: y - bounds.y, w: Math.min(a.x + a.w, bounds.x + bounds.width) - x, h: Math.min(a.y + a.h, bounds.y + bounds.height) - y };
  if (rect.w < 40 || rect.h < 30) return null;
  const read = await Promise.resolve(screen.full()).then((data) => reader.read({ data, rect, plain: true })).catch((e) => void console.error('Could not read the window:', e.message));
  if (!read) return null;
  return read.lines.flatMap(pieces).filter((p) => /[\p{L}\p{N}]/u.test(p.name)).map((p) => ({ name: p.name, type: 50020, x: Math.round(bounds.x + p.x + p.w / 2), y: Math.round(bounds.y + p.y + p.h / 2), w: p.w, h: p.h }));
}

/** The same as lines for the model. @param toShot from pixels of the screen to those of the picture it has */
function told(things, shot, only = null) {
  const b = shot.bounds, at = (r) => `${Math.round(((r.x - b.x) / b.width) * shot.w)},${Math.round(((r.y - b.y) / b.height) * shot.h)}`;
  const some = only ? things.filter(only) : things;
  if (!some.length) return '';
  return `This program tells nothing about itself, so this was read from the picture; the pair is the middle, for \`click X Y\`:\n${some.slice(0, MOST).map((r) => `${short(r.name, 50)} ${at(r)}`).join('\n')}${some.length > MOST ? `\nand ${some.length - MOST} more` : ''}`;
}

/** Goes a way through menus that only show in the picture: reads, clicks the word, reads again. */
async function walkWritten(bob, path, batch) {
  const { input, uia } = bob, { signal } = batch, hwnd = workIn(bob), always = bob.settings.get('approval') === 'always', done = [];
  let before = [], from = null;
  for (const names of path) {
    const all = await written(bob, hwnd, batch.shot?.bounds);
    if (signal?.aborted) throw new Aborted();
    if (!all) return null;
    const fresh = all.filter((r) => !before.some((o) => o.name === r.name && Math.hypot(o.x - r.x, o.y - r.y) < 8));
    const some = from && fresh.length ? fresh : all, hit = match(some, names);
    // In a text the word may stand anywhere. A menu is at the top, or near what was pressed.
    const one = hit?.item || hit?.many?.sort((p, q) => (from ? Math.hypot(p.x - from.x, p.y - from.y) - Math.hypot(q.x - from.x, q.y - from.y) : p.y - q.y))[0];
    if (!one) {
      if (from) await input.combo(['esc'], signal);
      throw missing(`"${names[0]}" is not written ${done.length ? `in ${done.join(' > ')}` : 'in this window'}${some.length ? `. There is: ${some.slice(0, 20).map((r) => short(bare(r.name), 30)).join(', ')}` : ''}`, { waited: true });
    }
    const label = short(bare(one.name), 60);
    if (!always) await bob.permit(await bob.risk({ op: 'click', mods: [], label }, () => one, label), signal);
    await input.click(one.x, one.y, { button: 'left', signal });
    bob.granted = false;
    uia.seen = null;
    done.push(label);
    [before, from] = [all, one];
    if (names !== path.at(-1)) await sleep(OPENS_MS);
  }
  batch.notes.push(`Went by what is written there: ${done.join(' > ')}. Look whether it is what you wanted.`);
  return { names: done };
}

module.exports = { written, told, walkWritten, pieces };
