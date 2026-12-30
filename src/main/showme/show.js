'use strict';
// "Show me how" on the screen itself: lights up the thing that a step is about, follows it
// when its window is moved, and waits until they have done it. What it looks like is in
// src/renderer/overlay-spot.js. It works nothing itself: the hands are the user's.
const { sleep, Aborted } = require('../input');
const { guidePhrase } = require('./steps');

const PAD = 8; // so far beside it a click still counts
const WAIT_MS = 90000;
const PAUSE_MS = 900, LONG_PAUSE_MS = 2300; // without a key: they may have finished typing
const AWAY_MS = 900; // after a click beside it, for what it does to be seen
const AFTER_DOUBLE_MS = 420;
const LATE_MS = 12000; // without a step done, the way past it is said more clearly

const plain = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const size = (hit) => ({ w: Math.max(24, hit.w || 40), h: Math.max(20, hit.h || 28) });

module.exports = (ctx) => {
  const { agent, talk } = ctx;
  let steps = 0, did = 0, wish = '', waits = false, asked = 0;
  const mute = () => talk.muted === true;
  const overlay = () => ctx.windows?.().overlay;
  const tell = (d) => ctx.send(overlay(), 'draw', { op: 'spot', ...d });

  /** Where that is for the overlay, which moves to the monitor it is on. */
  function place(hit) {
    const win = overlay(), { w, h } = size(hit);
    const a = ctx.toDip({ x: hit.x - w / 2, y: hit.y - h / 2 }), b = ctx.toDip({ x: hit.x + w / 2, y: hit.y + h / 2 });
    const { bounds } = ctx.screen.getDisplayNearestPoint(a), at = win.getBounds();
    if (at.x !== bounds.x || at.y !== bounds.y) win.setBounds({ ...bounds, height: bounds.height - 1 });
    return { x: a.x - bounds.x, y: a.y - bounds.y, w: b.x - a.x, h: b.y - a.y };
  }

  /**
   * The screen goes dim but for one thing, and the pointer glides to it.
   * @param hit what was found: its middle and its size, in dots of the screen; null for keys to press, which are nowhere
   * @param how { n, total, act, text, keys } which step it is, of how many where that is known, and what is to be done
   */
  function spot(hit, words, { n = steps + 1, total = 0, act = 'click', text, keys } = {}) {
    steps = n;
    talk.inked = Date.now(); // so that it goes when marks on the screen go
    tell({ n, ...(mute() && { ways: 'Back and Skip are on my bar' }), ...(total && { total }), act, label: String(words || '').slice(0, 160), ...(text && { text: String(text).slice(0, 120) }), ...(keys && { keys }), ...(hit && place(hit)) });
  }

  function dark(on) {
    if (on) return;
    steps = did = 0;
    api.trail = [];
    tell({ off: true });
  }
  /** The light goes out, but the guide is not over. */
  const pause = () => tell({ off: true });

  agent.on?.('finished', () => {
    if (!steps) return;
    const n = steps, well = did === n && agent.ended?.op === 'done';
    if (!well) return dark(false);
    steps = did = 0;
    api.trail = [];
    tell({ end: true, count: n });
  });
  talk.on?.('clear', () => {
    steps = did = 0;
    api.trail = [];
  });

  /** Whether a click there was on a window of Bob's own. */
  const onBob = (p) => {
    const { input } = ctx, id = input.windowAt?.(p.x, p.y);
    return !!id && input.programOf?.(id)?.pid === process.pid;
  };

  /** What they typed stands there; with a program that does not say, a longer pause has to do. */
  async function typed(text, quietFor) {
    if (quietFor > 6000) return true;
    const now = text && (await Promise.resolve(agent.uia?.focused?.({ value: true })).catch(() => null));
    if (typeof now?.value === 'string' && now.value) return plain(now.value).includes(plain(text));
    return quietFor > LONG_PAUSE_MS;
  }

  /**
   * Waits until they have done it. Pointing at it is not clicking, and neither is moving about.
   * @param how { act, keys, text, words, total: () => how many steps there are, once that is known }
   * @returns 'there', 'back' or 'yours' as they say so, 'elsewhere' when they went another way, or 'nothing'
   */
  async function clicked(hit, signal, { act = 'click', keys = null, text = '', words = '', total = null } = {}) {
    const { input } = ctx, at = hit && { ...hit }, { w, h } = size(hit || {});
    const within = (p) => !!at && Math.abs(p.x - at.x) <= w / 2 + PAD && Math.abs(p.y - at.y) <= h / 2 + PAD;
    const title = input.foregroundTitle?.(), front = input.foreground?.(), mouse = act === 'click' || act === 'double' || act === 'right';
    let done = '', near = false, away = 0, misses = 0, key = 0, told = 0, frame = input.frame?.(front);
    // Enter or Space on it is as good as a click. What has the keyboard is asked at once, as the next page takes it away.
    let asking = false;
    const byKeys = async () => {
      const name = (hit?.name || hit?.wanted || '').trim().toLowerCase();
      if (!mouse || act === 'right' || !name || asking || !(input.holding?.(['enter']) || input.holding?.(['space']))) return;
      asking = true;
      const f = await Promise.race([Promise.resolve(agent.uia?.focused?.()).catch(() => null), sleep(400)]);
      if (!done && (f?.name || '').trim().toLowerCase() === name) done = 'there';
      asking = false;
    };
    const heard = (p) => {
      if (!p || !Number.isFinite(p.x)) return;
      near = within(p);
      if (!p.pressed) return;
      const button = input.raw?.buttonDown ? input.raw.buttonDown() : act !== 'type' && act !== 'press';
      if (!button) return void ((key = Date.now()), byKeys());
      if (!mouse) return void (act === 'look' && (done = 'there'));
      if (near) done = 'there';
      else if (!onBob(p)) away ||= Date.now();
    };
    input.on('user', heard);
    [wish, waits, asked] = ['', true, 0];
    bar(true);
    const since = Date.now();
    let late = false;
    try {
      const reading = act === 'look' && Date.now() + Math.max(3200, 1400 + words.length * 62);
      for (let end = Date.now() + WAIT_MS; !done && Date.now() < end; ) {
        await sleep(act === 'press' ? 15 : 60);
        if (signal.aborted) throw new Aborted();
        if (wish) {
          const what = wish;
          wish = '';
          end = Date.now() + WAIT_MS;
          if (what === 'again') {
            tell({ again: true });
            if (words) agent.emit('caption', { kind: 'say', text: words });
          } else if (what !== 'wait') return what === 'next' ? well('') : what;
        }
        if (!late && Date.now() - since > LATE_MS) (late = true), tell({ late: mute() ? 'Not there? Press Skip on my bar' : 'Not there? Say “skip”' });
        const all = total?.() || 0;
        if (all > 0 && all !== told) tell({ total: (told = all) });
        if (reading && Date.now() > reading) done = 'there';
        if (keys) {
          const down = input.holding?.(keys);
          if (down ?? (key && Date.now() - key > 250)) done = 'there';
          continue;
        }
        if (act === 'type') {
          const quietFor = Date.now() - key;
          if (key && (input.holding?.(['enter']) || (quietFor > PAUSE_MS && (await typed(text, quietFor))))) done = 'there';
          if (key) continue;
        }
        // The window was moved, and what is lit in it with it.
        const now = at && input.foreground?.() === front ? input.frame?.(front) : null;
        if (now && frame && now.w === frame.w && now.h === frame.h && (now.x !== frame.x || now.y !== frame.y)) {
          at.x += now.x - frame.x;
          at.y += now.y - frame.y;
          tell({ move: true, ...place(at) });
        }
        if (now) frame = now;
        if (!mouse) continue;
        // Another window or title while the pointer was on it: it was clicked between two looks.
        if (!done && !asking && (input.foregroundTitle?.() !== title || input.foreground?.() !== front)) done = near ? 'there' : 'elsewhere';
        // They clicked beside it. That matters only if it is gone from the screen since; else they are shown once more.
        if (!done && away && Date.now() - away > AWAY_MS) {
          const name = hit.name || hit.wanted;
          const still = name ? await agent.findNamed([name], signal, { tries: 1, exact: true }).catch((e) => {
            if (e instanceof Aborted) throw e;
          }) : misses < 1;
          if (!done && !still) done = 'elsewhere';
          else if (!done && misses++ < 3) tell({ miss: true });
          away = 0;
        }
      }
    } finally {
      input.off('user', heard);
      waits = false;
      bar(false);
    }
    if (done === 'there' && act === 'double') await sleep(AFTER_DOUBLE_MS); // the second click must not land on the next thing
    return done === 'there' ? well(done) : done || 'nothing';
  }
  function well() {
    did = steps;
    tell({ done: true });
    return 'there';
  }

  talk.use?.({
    order: 14.01, // before an explanation on the board, and before the jobs, for which "again" and "go on" mean something else
    match(text) {
      if (!waits) return null;
      const what = guidePhrase(text);
      if (!what || (what === 'again' && asked > 1)) return null; // shown three times and still lost: somebody has to look
      return { care: 'soon', run: async () => {
        if (!waits) return null;
        if (what === 'again') asked++;
        wish = what;
        return { answer: '' };
      } };
    },
  });

  // The same by hand: while he waits for a step, his bar has a key for each.
  const island = () => ctx.windows?.().island, bar = (on) => island() && ctx.send(island(), 'guide', on ? { back: steps > 1 } : null);
  ctx.listen?.(island, 'island:guide', (what) => waits && ['next', 'back', 'again'].includes(what) && (wish = what));

  const api = { spot, dark, pause, clicked, trail: [] };
  return api;
};
