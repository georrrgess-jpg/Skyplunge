'use strict';
// Setting up the browser link, from the one question before it to the short test at its end. The same list of steps
// is done by Bob ("Do it for me") or by the person ("Guide me"), and is always worked out from what can be seen
// right now: what is done already is skipped, and it goes on from wherever it stands. Bob does each step once and
// looks whether it took. At the first one that he cannot confirm he hands over, at that very step, and says why.
const { setTimeout: sleep } = require('node:timers/promises');
const { randomUUID } = require('node:crypto');
const { older } = require('./folder');
const { choices } = require('./intent');
const { cannot, same } = require('./driver');

const ASK_MS = 5 * 60e3; // an answer after that is about something else
const WATCH_MS = 10 * 60e3; // so long without a step he watches for the next one
const LOOK_MS = 600, REST = 8; // a look when something has moved, and every eighth time all the same
const STILL_MS = 2500;
const WAIT = { link: 500, page: 8000, developer: 4000, folder: 10000, reload: 9000, connect: 9000 };

const KINDS = {
  setup: (firefox) => ['link', 'page', ...(firefox ? [] : ['developer']), 'folder', 'connect'],
  // Developer mode comes first: without it Reload stands there as well, but pressing it switches the extension off.
  // Turning the mode on brings it back. Most have it on already, and then this step is ticked off at once.
  reload: (firefox) => ['page', ...(firefox ? [] : ['developer']), 'reload', 'connect'],
  remove: () => ['page', 'gone'],
};

/** What stands in the list for each step: its name, and what the person does when it is theirs. */
function words(step, browser, seen) {
  const name = choices[browser], firefox = browser === 'firefox', edge = browser === 'edge';
  const pasted = seen?.picker && seen.pathIn, mine = firefox ? 'under “Bob for Browser”' : 'on the card “Bob for Browser”';
  const round = firefox ? 'press Reload ' + mine : 'press Reload, the round arrow, ' + mine;
  return {
    link: ['Register my link', 'For your Windows account only.'],
    page: [firefox ? 'Open Firefox’s add-on page' : 'Open ' + name + '’s extensions page', 'Click the address bar in ' + name + ', press Ctrl+V, then Enter. I’ve copied the address for you.'],
    developer: ['Turn on Developer mode', edge ? 'The switch on the left side of the page. In a narrow window, open the menu at the top left first.' : 'The switch at the top right of the page.'],
    folder: [firefox ? 'Load my extension' : 'Load my folder', pasted ? 'That’s the one. Press ' + (firefox ? 'Open.' : 'Select Folder.') :
      seen?.picker ? 'Press Ctrl+V. I’ve copied the folder for you.' :
        (firefox ? 'Press “Load Temporary Add-on…”, then Ctrl+V and Open.' : 'Press “Load unpacked”, then Ctrl+V and Select Folder.') + ' I’ve copied the place for you.'],
    reload: ['Reload my extension', round[0].toUpperCase() + round.slice(1) + '.'],
    connect: ['Connect', 'This happens by itself. If it takes long, ' + round + '.'],
    gone: ['Remove my extension', 'Press Remove ' + mine + (firefox ? '.' : ', and confirm it.')],
  }[step];
}
const UNSURE = {
  page: 'I couldn’t confirm that the page opened.', developer: 'The switch didn’t turn on.', folder: 'My extension hasn’t shown up on the page.',
  reload: 'I couldn’t confirm the reload.', connect: 'The extension is there, but it hasn’t connected.',
};

/**
 * @param host the link itself, from host.js  @param driver from driver.js
 * @param light the mark on the screen: spot(hit, text, how), pause(), done(), end()
 * @param copy puts a text on the clipboard  @param test looks once whether the link works: () => { site, tabs }
 * @param say tells the person a line  @param busy(on, text) shows that he is at it  @param occupied whether another job has the screen
 */
module.exports = ({ host, driver, input, light, copy, test, say, changed, busy = () => {}, occupied = () => false, pause = sleep, now = Date.now }) => {
  let state = null, run = null;
  /** What the person has to paste at a step: the address first, then the folder. */
  const paste = (s) => (s?.step === 'page' ? host.place(s.browser)?.page : s?.step === 'folder' ? s.path : '') || '';
  const put = async (text) => { if (text) await copy?.(text); };

  const connected = (b) => host.status().connected.includes(b);
  function view() {
    if (!state) return null;
    if (state.phase === 'ask' && now() - state.at > ASK_MS) return null;
    const { id, phase, kind, browser, mode, why, result, seen, done, step, path } = state;
    // How far they are in the window for choosing a folder, for the drawing on the page.
    const picking = step === 'folder' && seen?.picker ? (seen.pathIn ? 'choose' : 'paste') : '';
    return { id, phase, kind, browser, name: choices[browser], mode, why, result, path, picking,
      steps: KINDS[kind](browser === 'firefox').map((s) => {
        const [label, hint] = words(s, browser, seen);
        return { id: s, label, hint, state: done.has(s) ? 'done' : phase === 'going' && s === step ? 'now' : 'todo' };
      }) };
  }

  /** @param reason kept on the page, so that they can go on from there; without one it is over */
  function stop(reason = '') {
    const was = state;
    run?.abort.abort();
    run = state = null;
    if (was?.phase === 'going') {
      light.off();
      busy(false);
      if (reason) state = { ...was, phase: 'stopped', why: reason, step: null };
    }
    changed();
  }

  /** The one question. Nothing has been touched yet. */
  function ask(browser) {
    stop();
    state = fresh('setup', browser, 'ask');
    state.done = ticks(state, null);
    changed();
    return view();
  }
  function fresh(kind, browser, phase) {
    return { id: randomUUID(), kind, browser, phase, mode: null, why: '', result: null, seen: null, done: new Set(), loaded: false, reloaded: false, absent: 0, step: null, at: now(), path: host.place(browser)?.path || '' };
  }

  /** @param mode 'do' or 'guide'. An answer has to be to the question that is still there. */
  function begin(mode, id) {
    if (!view() || (id && id !== state.id) || state.phase === 'done') return false;
    if (state.phase !== 'going' || state.mode !== mode) go(state, mode); // also the other way round, in the middle of it
    return true;
  }
  /** What needs no question, as it only takes up what was allowed before: a reload after an update, or taking Bob out. */
  function start(kind, browser, mode, { open = false } = {}) {
    stop();
    state = fresh(kind, browser, 'going');
    state.open = open; // they want to be shown, but the way to the page is his
    go(state, mode);
  }

  /** What is done, as far as it can be seen. */
  function ticks(s, seen) {
    const { browser } = s, done = new Set(), card = seen?.card, info = host.detail(browser);
    const old = !!card?.version && older(card.version, info.latest), on = card?.on?.on !== false;
    if (connected(browser) && !info.reload) s.loaded = s.reloaded = true;
    if (card && on && !old) s.loaded = true;
    if (old) s.old = true;
    else if (card && (s.old || s.pressed)) s.reloaded = true;
    if (host.status().configured.includes(browser)) done.add('link');
    if (seen?.page || seen?.picker) done.add('page');
    if (seen?.developer?.on || seen?.picker || (s.kind === 'reload' && seen?.card?.reload)) done.add('developer');
    if (s.loaded && s.kind === 'setup') ['page', 'developer', 'folder'].forEach((n) => done.add(n));
    if (s.reloaded) ['page', 'developer', 'reload'].forEach((n) => done.add(n));
    if (connected(browser) && !info.reload) done.add('connect');
    // A page that is still being drawn has no cards either, so it has to be missing twice.
    const bare = s.kind === 'remove' && seen?.page && (seen.load || seen.developer) && !card && !seen.named;
    s.absent = bare ? s.absent + 1 : 0;
    if (s.absent > 1) done.add('gone');
    return done;
  }
  function take(s, seen) {
    if (seen) s.seen = { ...seen, pathIn: !!seen.picker && same(seen.picker.value, s.path) };
    const done = ticks(s, seen), before = [...s.done].join() + s.step + s.hint;
    s.done = done;
    s.step = KINDS[s.kind](s.browser === 'firefox').find((n) => !done.has(n)) || null;
    s.hint = s.step ? words(s.step, s.browser, s.seen)[1] : '';
    if (before !== [...done].join() + s.step + s.hint) changed();
    return s.step;
  }

  async function go(s, mode) {
    run?.abort.abort();
    const mine = run = { abort: new AbortController() }, { signal } = mine.abort;
    Object.assign(s, { phase: 'going', mode, why: '', at: now() });
    const alive = () => run === mine && state === s && !signal.aborted;
    const tried = new Set();
    busy(mode === 'do', 'Setting up ' + choices[s.browser]);
    changed();
    const hand = (why) => {
      if (!alive()) return;
      Object.assign(s, { mode: 'guide', why });
      busy(false);
      say((why ? why + ' ' : '') + 'I’ll show you where to press.');
      changed();
    };
    try {
      // Nothing to look at yet: his own part comes first, and it is his in either case.
      if (s.kind === 'setup' && !connected(s.browser)) {
        s.step = 'link';
        changed();
        const r = await host.setup(s.browser);
        if (!alive()) return;
        if (!r.ok) return fail(s, r.message);
        s.path = r.path || s.path;
      }
      if (s.open) {
        s.open = false;
        // Where it doesn't work, the first step says how they get there themselves.
        if (!(await driver.look(s.browser)).page && alive()) await act.page(s, null, signal).catch(() => {});
        if (!alive()) return;
      }
      const watch = watcher(s);
      while (alive()) {
        const seen = s.mode === 'do' ? await driver.look(s.browser) : await watch.look();
        if (!alive()) return;
        const step = seen === undefined ? take(s, s.seen) : take(s, seen);
        if (!step) return await finish(s, alive);
        if (s.mode === 'do') {
          if (tried.has(step)) { hand(UNSURE[step] || ''); continue; }
          tried.add(step);
          if (seen.unread) { hand('I can’t read that page.'); continue; }
          try {
            await act[step](s, seen, signal);
            await confirm(s, step, alive);
          } catch (e) {
            if (!alive()) return;
            // "user" means that they have taken the mouse or the keyboard.
            hand(e.cannot ? e.message : e.refused ? 'I left that to you.' : e.message === 'user' ? 'You took over, so go ahead.' : UNSURE[step]);
          }
          continue;
        }
        watch.show(step);
        if (now() - s.at > WATCH_MS) return fail(s, 'I stopped watching. Press Go on when you’re back.');
        await pause(LOOK_MS, undefined, { signal }).catch(() => {});
      }
    } catch (e) {
      if (alive()) fail(s, 'Something went wrong while I was looking at the browser. Try again.');
      if (!signal.aborted) console.error('Browser setup stopped:', e.message);
    }
  }

  /** After a press: the page needs a moment, and nothing counts before it can be seen. */
  async function confirm(s, step, alive) {
    for (const end = now() + (WAIT[step] || 4000); alive() && now() < end;) {
      await pause(250);
      if (!alive()) return;
      // The link answers by itself. Only the page has to be looked at.
      const seen = step === 'connect' ? s.seen : await driver.look(s.browser);
      if (!alive() || take(s, seen) !== step) return;
    }
  }

  const act = {
    page: (s, _seen, signal) => driver.open(s.browser, host.place(s.browser).page, signal),
    async developer(s, seen, signal) {
      const it = seen.developer;
      // At set-up the question before it names this switch. Whoever has turned it off since then decides that anew.
      if (it && !it.off && s.kind === 'reload') throw cannot('Developer mode is off, and without it Reload would switch my extension off. I leave that switch to you.');
      if (!it) throw cannot('I can’t find the Developer mode switch.');
      if (it.off) throw cannot('The Developer mode switch is locked. Whoever looks after this PC may have turned it off.');
      await driver.press(seen.page.id, it, 'Turn on Developer mode in ' + choices[s.browser], signal);
    },
    async folder(s, seen, signal) {
      if (!seen.picker) {
        const off = seen.card?.on;
        if (off && off.on === false) return driver.press(seen.page.id, off, 'Turn on Bob for Browser', signal);
        if (!seen.load) throw cannot('I can’t find the button for loading a folder.');
        await driver.press(seen.page.id, seen.load, 'Load my own folder in ' + choices[s.browser], signal);
        for (const end = now() + 6000; now() < end;) {
          await pause(200, undefined, { signal });
          if ((await driver.look(s.browser)).picker) break;
        }
      }
      await driver.choose(s.browser, s.path, signal);
    },
    async reload(s, seen, signal) {
      if (!seen.card?.reload) throw cannot('I can’t find the reload arrow on my card.');
      await driver.press(seen.page.id, seen.card.reload, 'Reload Bob for Browser', signal);
      s.pressed = true;
    },
    // It connects by itself when it is loaded. Loaded earlier, it does so once it is loaded again.
    async connect(s, seen, signal) {
      for (const end = now() + 5000; now() < end && !connected(s.browser);) await pause(250, undefined, { signal });
      if (connected(s.browser) || !seen.card?.reload) return;
      await driver.press(seen.page.id, seen.card.reload, 'Reload Bob for Browser', signal);
    },
    gone() { throw cannot('Removing it is yours to confirm.'); },
  };

  /** Looks only when something may have changed, and lights up what the step is about. */
  function watcher(s) {
    let front = '', n = 0, shown = '', copied = '', last = s.step;
    return {
      async look() {
        const w = input.front?.(), key = [w?.id, w?.title, connected(s.browser)].join('|');
        const stirred = key !== front || (input.userIdleFor?.() ?? 0) < STILL_MS;
        front = key;
        if (!stirred && n++ % REST) return undefined;
        return driver.look(s.browser);
      },
      show(step) {
        if (step !== last) {
          s.at = now();
          if (last && s.done.has(last)) light.done();
          last = step;
        }
        const { seen, browser } = s;
        const text = paste(s);
        if (text && text !== copied) (copied = text), put(text).catch(() => {});
        const it = !seen ? null : step === 'developer' ? seen.developer : step === 'folder' ? (seen.picker ? (seen.pathIn ? seen.picker.button : seen.picker.field) : seen.card?.on?.on === false ? seen.card.on : seen.load) :
          step === 'reload' || step === 'connect' ? (seen.card || seen.near)?.reload : step === 'gone' ? (seen.card || seen.near)?.remove : null;
        // An address to type has no place on the screen, but the words for it have to be seen in the browser as well.
        const typing = step === 'page' && seen?.front, visible = (typing || (it && !it.off && (seen.picker?.front || seen.page?.front))) && !occupied();
        const key = visible ? [step, it?.x, it?.y, s.hint].join() : '';
        if (key === shown) return;
        shown = key;
        if (!visible) return light.pause();
        const list = KINDS[s.kind](browser === 'firefox');
        const [label, hint] = words(step, browser, seen), pasting = typing || (seen.picker && !seen.pathIn);
        light.spot(typing ? null : it, step === 'developer' ? label + '.' : hint, { n: list.indexOf(step) + 1, total: list.length, act: pasting ? 'press' : 'click', ...(pasting && { keys: ['ctrl', 'v'] }) });
      },
    };
  }

  function fail(s, message) {
    run = null;
    light.off();
    busy(false);
    Object.assign(s, { phase: 'stopped', why: message, step: null });
    say(message);
    changed();
  }

  async function finish(s, alive) {
    let result = null;
    if (s.kind !== 'remove') result = await test(s.browser).catch(() => null);
    if (!alive()) return;
    run = null;
    if (s.mode === 'guide') light.end(KINDS[s.kind](s.browser === 'firefox').length);
    else light.off();
    busy(false);
    const text = s.kind === 'remove' ? 'Removed. Nothing of mine is left in ' + choices[s.browser] + '.' :
      !result ? 'Connected to ' + choices[s.browser] + '. I couldn’t list its tabs yet.' :
        result.site ? 'Connected. I can see that you have ' + result.site + ' open' + (result.tabs > 1 ? ', and ' + (result.tabs - 1) + ' more.' : '.') :
          'Connected. No web page is open in ' + choices[s.browser] + ' that I may see yet.';
    Object.assign(s, { phase: 'done', step: null, why: '', result: { text, ...result } });
    say(text);
    changed();
  }

  return { view, ask, begin, start, stop, copy: () => put(paste(state)), asking: () => view()?.phase === 'ask', going: () => state?.phase === 'going' };
};
module.exports.words = words;
module.exports.KINDS = KINDS;
