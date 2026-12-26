'use strict';
// After the button has gone down: did the click arrive where it was meant to? Between the last look and the press a page can
// still move, and then something else was pressed. What was clicked has the keyboard right after that, which costs one question
// to Windows and no time, as it is asked while the next step gets ready. When it was the wrong thing, Bob takes that back once
// by himself, where that is safe, and presses the right one.
const { short, tidyName } = require('./outline');
const { labelRisk } = require('./risk');
const { Aborted, sleep } = require('./input');

const TOLD_MS = 25; // a program has moved the keyboard by then
const LATE_MS = 90; // so much later a busy browser tells of what has moved
const COMES_MS = 700; // so long a page or box that was opened by mistake may take to come
const CHECK = 50002, LINK = 50005, BUTTON = 50000, MENU = 50011, SPLIT = 50031;
const PRESSED = new Set([BUTTON, CHECK, LINK, MENU, SPLIT, 50007, 50013, 50019]);
const BROWSERS = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;

const BARE = { name: '' }; // nothing at all got the click

const covers = (r, p) => Math.abs(p.x - r.x) <= r.w / 2 + 1 && Math.abs(p.y - r.y) <= r.h / 2 + 1;
const same = (a, b) => a.type === b.type && tidyName(a.name) === tidyName(b.name);

/** Is this still the page from before, with something put in, and not the next one? */
function samePage(was, spots) {
  const names = new Set(spots.map((r) => `${r.type} ${tidyName(r.name)}`));
  return was.length >= 4 && was.filter((r) => names.has(`${r.type} ${tidyName(r.name)}`)).length >= was.length * 0.8;
}

/**
 * What got the click instead of `hit`, or null. It has to have been elsewhere before, or to have come into a page that is
 * otherwise the same, as an advert does: a new page may well put the cursor at that very place.
 */
async function other(bob, hit, spot, was) {
  await sleep(TOLD_MS);
  const now = await bob.uia.focused?.();
  if (!now?.name || !PRESSED.has(now.type) || same(now, hit) || !covers(now, spot)) return null;
  const before = was?.filter((r) => same(r, now)) || [];
  if (before.length > 1 || (before[0] && covers(before[0], spot))) return null;
  // A row that is gone lets the next one move up to where it was, and that one often gets the keyboard. Then all is well.
  const list = await bob.uia.outline?.(bob.input.foreground(), { patience: 400 });
  if (!list?.spots?.some((r) => same(r, hit) && !covers(r, spot))) return null;
  if (!before.length && !samePage(was || [], list.spots)) return null;
  return { ...now, from: before[0] };
}

/**
 * Did the click fall beside `hit` on bare ground, as the page moved it away at the last moment and the browser told of that too
 * late? Only when nothing but its place has changed: a press that did something changes more, and must not be made twice.
 */
async function missed(bob, hit, spot, was, title) {
  const { uia, input } = bob;
  if (!was || !uia.lookAt || !BROWSERS.test(input.foregroundExe?.() || '')) return false;
  const on = await uia.focused?.();
  if (on && same(on, hit)) return false; // what is pressed gets the keyboard
  await sleep(LATE_MS);
  const under = await uia.lookAt(spot.x, spot.y, hit);
  if (!under || under.mine || PRESSED.has(under.type)) return false;
  uia.seen = null;
  const now = (await uia.outline?.(input.foreground(), { patience: 400 }))?.spots || [], key = (r) => `${r.type} ${tidyName(r.name)} ${r.x},${r.y} ${r.value || ''}${r.on || ''}`;
  const there = now.filter((r) => same(r, hit)), before = was.filter((r) => same(r, hit));
  if (there.length !== 1 || before.length !== 1 || covers(there[0], spot) || !covers(before[0], spot)) return false;
  const rest = (list, it) => list.filter((r) => r !== it).map(key).sort().join('\n');
  return input.foregroundTitle() === title && was.length > 1 && rest(now, there[0]) === rest(was, before[0]);
}

/** Takes back what the wrong press did. @returns what was done, 'nothing' when there is nothing to take back, or '' when that is not safe */
async function takeBack(bob, it, was, signal) {
  const { input, uia } = bob;
  if (it.type === CHECK) {
    if (!(await uia.lookAt?.(it.x, it.y, it))?.mine) return '';
    await input.click(it.x, it.y, { signal });
    return 'set it back';
  }
  if (labelRisk(it.name)) return '';
  const boxes = () => (input.popupsOver?.(input.foreground()) || []).length, web = BROWSERS.test(input.foregroundExe?.() || '');
  for (const end = Date.now() + COMES_MS; Date.now() < end; await sleep(40)) {
    if (signal?.aborted) throw new Aborted();
    if (String(input.foreground()) !== String(was.hwnd) || input.listWindows().length !== was.windows) return ''; // a window of its own is not closed unasked
    if (it.type === LINK && web && input.foregroundTitle() !== was.title) {
      await input.combo(['alt', 'left'], signal);
      for (const till = Date.now() + 3000; Date.now() < till && input.foregroundTitle() !== was.title; ) await sleep(60);
      return input.foregroundTitle() === was.title ? 'went back' : '';
    }
    const top = await front(bob), more = top.filter((r) => !was.front.has(`${r.type} ${tidyName(r.name)}`));
    // In a box that was open before, esc would close that one, with all that they have filled in.
    if (was.front.size && boxes() <= was.boxes) {
      if (more.length > 1) return '';
    } else if (boxes() > was.boxes || top.length) {
      await input.combo(['esc'], signal);
      await sleep(80);
      return 'closed what it opened';
    }
  }
  return it.type === LINK && web ? '' : 'nothing';
}
const front = async (bob) => ((await bob.uia.outline?.(bob.input.foreground(), { patience: 400 }))?.items || []).filter((r) => r.front);

/** Keeps an eye on a click that has just been made. `bob.slip.settled(batch)` tells later how it went. */
function watch(bob, hit, spot, asked) {
  const { input, uia } = bob, p = bob.pressed;
  if (!uia.focused || !hit?.name || !p?.was) return;
  const was = { hwnd: p.hwnd, title: p.title, windows: p.windows, boxes: p.boxes || 0, front: new Set(p.was.filter((r) => r.front).map((r) => `${r.type} ${tidyName(r.name)}`)) };
  const answer = other(bob, hit, spot, p.was).then(async (it) => it || ((await missed(bob, hit, spot, p.was, p.title)) && BARE)).catch(() => null), tried = bob.tried;
  const slip = (bob.slip = {
    async settled(batch) {
      if (bob.slip !== slip) return false;
      bob.slip = null; // once
      const it = await answer, signal = batch?.signal;
      if (!it || signal?.aborted || (input.lastUserAt || 0) > p.at || bob.tried > tried + 1) return false;
      return putRight(bob, { it, hit, was, asked }, batch);
    },
  });
}

/** @returns true, so that whoever was about to click looks again */
async function putRight(bob, { it, hit, was, asked }, batch) {
  const { notes = [], signal } = batch || {}, name = short(it.name, 40), meant = short(hit.name, 40), bare = it === BARE;
  const did = bare ? 'nothing' : await takeBack(bob, it, was, signal);
  bob.uia.seen = bob.pressed = null;
  if (batch) (batch.touched = true), (batch.settled = false);
  if (!did) return notes.push(`“${name}” slid under the pointer and was pressed instead of “${meant}”. That is not taken back; look at what it did first.`), batch?.halt?.(), true;
  const said = bare ? `“${meant}” moved away as it was clicked, and nothing was hit` : `“${name}” slid under the pointer and was pressed instead of “${meant}”${did === 'nothing' ? '' : `, so I ${did}`}`;
  if (asked || labelRisk(hit.name)) return notes.push(`${said}. “${meant}” is still to be pressed.`), true;
  const { locate, hitIt } = require('./aim'); // which needs this
  try {
    await hitIt(bob, (again) => locate(bob, [hit.name], signal, { exact: true, again: true || again }), 'click', { signal, notes });
    notes.push(bare ? `${said}, so it was clicked where it is now.` : `${said} and pressed “${meant}”.`);
  } catch (e) {
    if (e instanceof Aborted) throw e;
    notes.push(`${said}. “${meant}” is still to be pressed.`);
  }
  return true;
}

module.exports = { watch };
