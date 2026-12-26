'use strict';
// Programs that draw everything themselves tell Windows nothing of what is in them. What has words on it can still be
// named: the picture of the window is read on this PC, by the reader in ../ocr/, and gives names with their places.
const { missing, workIn } = require('../aim');
const { Aborted, sleep } = require('../input');
const { short } = require('../outline');
const { bare, key, match } = require('./names');

const MOST = 60;
const SETTLE = [90, 180, 340]; // an animated submenu may not have its words on the first frame

/** A moving document behind a menu doesn't create new commands. Count names before comparing positions. */
function appeared(before, now) {
  if (!before.length) return now;
  const had = new Map(), has = new Map();
  for (const r of before) {
    const name = key(r.name);
    if (!had.has(name)) had.set(name, []);
    had.get(name).push(r);
  }
  for (const r of now) {
    const name = key(r.name);
    has.set(name, (has.get(name) || 0) + 1);
  }
  return now.filter((r) => {
    const name = key(r.name), old = had.get(name);
    return !old || (has.get(name) > old.length && !old.some((o) => Math.hypot(o.x - r.x, o.y - r.y) < 8));
  });
}

/** OCR has no element handles. Follow a moving menu only when a second, distinct entry moves with it. */
function together(one, next, was, now) {
  const dx = next.x - one.x, dy = next.y - one.y;
  return was.some((r) => {
    if (r.name === one.name || was.filter((o) => o.name === r.name).length !== 1) return false;
    const row = Math.abs(r.y - one.y) <= 5 && Math.abs(r.x - one.x) <= 250;
    const column = Math.abs((r.x - r.w / 2) - (one.x - one.w / 2)) <= 8 && Math.abs(r.y - one.y) <= 100;
    if (!row && !column) return false;
    const same = now.filter((o) => o.name === r.name);
    return same.length === 1 && Math.hypot(same[0].x - r.x - dx, same[0].y - r.y - dy) <= 5;
  });
}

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
  const live = () => {
    if (signal?.aborted) throw new Aborted();
    if (String(workIn(bob)) !== String(hwnd)) throw missing('the window changed while reading the menu. Look again', { waited: true, keep: true });
  };
  const read = async () => {
    live();
    const all = await written(bob, hwnd, batch.shot?.bounds);
    live();
    return all;
  };
  for (const names of path) {
    let all, some, hit;
    for (const wait of from ? SETTLE : [0]) {
      if (wait) await sleep(wait);
      all = await read();
      if (!all && !from) return null;
      // A word in the document behind a slow menu is never a submenu entry.
      some = appeared(before, all || []);
      hit = match(some, names, { loose: false });
      if (hit) break;
    }
    if (hit?.many) throw missing(`Several places say "${short(bare(names[0]), 50)}". Look at the picture to tell them apart`, { waited: true, keep: true });
    let one = hit?.item;
    if (!one) {
      if (from && input.menuOpen?.(hwnd)) await input.combo(['esc'], signal);
      throw missing(`"${names[0]}" is not written ${done.length ? `in ${done.join(' > ')}` : 'in this window'}${some.length ? `. There is: ${some.slice(0, 20).map((r) => short(bare(r.name), 30)).join(', ')}` : ''}`, { waited: true });
    }
    const label = short(bare(one.name), 60);
    if (!always) await bob.permit(await bob.risk({ op: 'click', mods: [], label }, () => one, label), signal);
    // OCR has no live element handle. Re-read at the end of the glide, after
    // consent, so a menu that closed or moved cannot redirect the press.
    const changed = missing(`"${label}" moved or disappeared before the click. Look again`, { waited: true, keep: true });
    for (let turn = 0; ; turn++) {
      let retry;
      const sure = async () => {
        const view = await read(), now = appeared(before, view || []), next = match(now, names, { loose: false })?.item;
        if (!next || next.name !== one.name) throw changed;
        all = view;
        if (Math.hypot(next.x - one.x, next.y - one.y) <= 5) return;
        if (!turn && together(one, next, some, now)) retry = next;
        throw changed; // stops the input before the button goes down
      };
      live();
      try {
        await input.click(one.x, one.y, { button: 'left', signal, sure });
        break;
      } catch (e) {
        if (e !== changed || !retry) throw e;
        one = retry;
      }
    }
    bob.granted = false;
    uia.seen = null;
    done.push(label);
    [before, from] = [all, one];
  }
  batch.notes.push(`Went by what is written there: ${done.join(' > ')}. Look whether it is what you wanted.`);
  return { names: done };
}

module.exports = { written, told, walkWritten, pieces };
