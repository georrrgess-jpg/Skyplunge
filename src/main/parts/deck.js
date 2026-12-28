'use strict';
// What he does at the same time, seen: this part feeds what hangs from the bar (renderer/deck.js), and holds the full view
// (renderer/deck-view.js), one sheet of glass over the screen with the large job in the middle and everything else round
// it. It makes up nothing: what goes on comes from talk.threads and from the jobs of parts/crew.js, and what is pressed
// goes back to the same two. The window of the full view exists only while it is wanted, and a little while afterwards.

const GONE_MS = 60e3; // so long the window is kept after it was closed, should they want it again
const LOOK_MS = 3000; // how often the pictures of his windows are asked for, while the view is open and there are any
const LEAVE_MS = 220;
const HEY = '(?:(?:ok(?:ay)?|hey|and|so|now|alright|bob|please|can you|could you|would you)[, ]+)*';
const OPEN = new RegExp(`^${HEY}(?:(?:show|let) me (?:see )?(?:(?:absolutely )?everything|all(?: the things| of it| that)?)(?: that)?(?: you(?:'re| are| have|'ve)(?: got)? (?:doing|working on|up to|busy with|going|going on))(?: right now| at the moment| at once| now)?|(?:open|show(?: me)?|bring up|pull up) (?:the|your) (?:deck|threads))$`, 'i');
const SHUT = new RegExp(`^${HEY}(?:close|hide|put away|get rid of|leave) (?:the|your) (?:deck|threads|full view)(?: again)?$`, 'i');
const plain = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob|thanks|thank you)$/i, '');

module.exports = (ctx) => {
  const { talk, agent, input, screen, settings, send, listen, windows, eyes } = ctx, parts = () => ctx.parts || {};
  let win = null, ready = false, shown = false, focus = '', last = '', looking = null, gone = null, closing = false, before = null;
  let rects = [], over = false, asked = '', quiet = false, plan = null, began = [];
  const bar = () => windows().island;

  // --- what goes on ------------------------------------------------------------------------------------
  const threads = () => talk.threads?.list?.() || [];
  const crew = () => parts().crew;
  /** The questions that wait for a yes, by their job. */
  function asks() {
    const out = {};
    for (const q of crew()?.asking?.open || []) if (q.job && !q.answered) out[q.job.id] = { id: q.id, question: q.question };
    return out;
  }
  // The plan as he goes through it, with the moment at which each stage began: that is where a question falls on the line.
  talk.on?.('plan', (p) => {
    if (!p) return tellAll(); // it is over; its stages stay until the next one, so that the view can show how it went
    const again = !plan || p.at < plan.at || p.steps[0] !== plan.steps[0];
    if (again) began = [];
    for (let i = 0; i < p.at; i++) began[i] ||= Date.now();
    plan = { steps: [...p.steps], at: p.at, left: [...(p.left || [])], title: talk.jobs?.current?.title || '' };
    tellAll();
  });
  /** For the Workshop, which shows the same: see parts/crew.js. */
  const extra = () => {
    const list = threads(), main = talk.jobs?.current?.id || '', live = plan && (!plan.title || !talk.jobs?.current || plan.title === talk.jobs.current.title);
    return { threads: list, main, plan: live ? { steps: plan.steps, at: plan.at, left: plan.left } : null, began: live ? began : [] };
  };
  const told = ({ now, revision, ...rest }) => JSON.stringify(rest); // the time alone is no news
  const state = () => ({ ...(crew()?.view?.() || { jobs: [], past: [], ask: null }), ...extra(), asks: asks(), now: Date.now() });

  // --- the bar ----------------------------------------------------------------------------------------------
  let due = null;
  function tellAll() {
    if (due) return;
    due = setTimeout(() => {
      due = null;
      if (closing) return;
      const now = JSON.stringify(asks()), game = !!parts().sidekick?.isGame?.();
      if (now !== asked) (asked = now), send(bar(), 'deck:asks', JSON.parse(now));
      if (game !== quiet) send(bar(), 'deck:quiet', (quiet = game)); // over a match nothing opens by itself
      if (shown && ready) {
        const next = state(), of = told(next);
        if (of !== last) (last = of), send(win, 'deck:state', next);
        look();
      }
    }, 60);
    due.unref?.();
  }
  for (const name of ['jobs', 'approval', 'approval-end', 'state']) agent.on?.(name, tellAll);
  // Whoever keeps the list may load after this part.
  const attach = () => talk.threads?.on?.('change', () => (tellAll(), crew()?.changed?.()));
  if (talk.threads) attach();
  else setImmediate(attach);

  listen(bar, 'deck:rects', (list) => (rects = Array.isArray(list) ? list.slice(0, 40).filter((r) => r && [r.x, r.y, r.w, r.h].every(Number.isFinite)) : []));
  /** The user's own pointer is at this place of the bar's window. @returns whether something of ours lies there and wants the mouse */
  function felt(x, y) {
    const on = rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    if (on !== over) send(bar(), 'deck:over', (over = on));
    return on;
  }
  listen(bar, 'deck:answer', ({ id, yes, ask } = {}) => reply(String(id), yes === true, ask));
  listen(bar, 'deck:open', ({ id } = {}) => open({ id: String(id || '') }));
  /** @param ask the question that stood there when they pressed, '' without one: a yes counts for that and for no other */
  function reply(id, yes, ask) {
    const q = asks()[id], up = crew()?.view?.().ask, now = q || (up?.job === id ? up : null);
    if (ask !== undefined && ask !== (now?.question || '')) return tellAll();
    if (q) crew().asking.answer(q.id, yes);
    else if (up?.job === id) agent.answer(yes, yes ? '' : 'they said no', up.id);
    else if (yes) crew()?.handlers?.on?.(id); // he waited for something that they did themselves
    tellAll();
  }

  // --- the full view --------------------------------------------------------------------------------------------
  const mine = () => win && !win.isDestroyed() && win;
  const area = () => (parts().bar?.seat?.() || eyes.current()).workArea;
  function create() {
    clearTimeout(gone);
    if (mine()) return;
    ready = false;
    win = ctx.makeWindow('deck-view', { ...ctx.FLOATING, ...area(), title: 'Everything Bob is doing' });
    win.setAlwaysOnTop(true, 'screen-saver', 1); // below the bar
    win.setContentProtection(!settings.get('seen')); // Bob has to see the screen underneath
    win.on('close', (e) => {
      if (closing) return;
      e.preventDefault(); // Alt+F4
      close();
    });
  }
  /** With the mouse or the keyboard he works on this very screen: then neither is taken from him. */
  const handsBusy = () => !!agent.running && !talk.jobs?.current?.moved;
  // It sees to the keyboard itself, since the program they came from gets it back in whatever way it is closed.
  const one = { name: 'everything I’m doing', win: () => win, shown: () => shown, take: (on, how) => keyboard(on, how), before: (id) => (id ? (before = id) : before) };
  ctx.reach?.add(one);

  /** @param o { id: the job or question that is looked at } */
  function open({ id = '' } = {}) {
    focus = id;
    create();
    if (shown) return ready && send(win, 'deck:focus', id), true;
    shown = true;
    win.setBounds(area());
    if (ready) begin();
    return true;
  }
  function begin() {
    send(win, 'settings', settings.view?.() || {});
    const now = state();
    last = told(now);
    send(win, 'deck:show', { focus, state: now });
    win.setIgnoreMouseEvents(false);
    win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    bar()?.moveTop?.();
    send(bar(), 'deck:shown', true);
    if (!handsBusy()) keyboard(); // who writes in his own box asks for it by a click
    look();
  }
  function keyboard(on = true, { back = true } = {}) {
    if (!mine() || (on && !shown)) return;
    if (on) before ||= input.foreground?.() || null;
    win.setFocusable?.(on);
    if (on) input.focusOwn?.(win);
    win.setAlwaysOnTop(true, 'screen-saver', 1); // changing focusability can drop this
    if (on) return;
    if (back && before) input.focusWindow?.(before);
    before = null;
  }
  function close() {
    if (!shown) return false;
    shown = false;
    clearInterval(looking);
    clearInterval(passing);
    looking = passing = null;
    crew()?.handlers?.look?.('');
    send(bar(), 'deck:shown', false);
    if (!mine()) return true;
    if (win.isFocused?.() !== false) keyboard(false);
    else before = null;
    win.setIgnoreMouseEvents(true);
    send(win, 'deck:hide');
    clearTimeout(gone);
    gone = setTimeout(() => {
      if (shown || !mine()) return;
      win.hide();
      gone = setTimeout(() => {
        if (shown || !mine()) return;
        win.destroy();
        win = null;
        ready = false;
      }, GONE_MS);
      gone.unref?.();
    }, LEAVE_MS);
    gone.unref?.();
    return true;
  }
  /** The pictures of the windows that he is in are only made while somebody looks, so somebody has to say so now and then. */
  function look() {
    const some = shown && (crew()?.view?.().jobs || []).some((j) => j.state === 'working');
    if (!some) {
      clearInterval(looking);
      looking = null;
    } else if (!looking) {
      const ask = () => crew()?.handlers?.look?.(focus || talk.jobs?.current?.id || 'all');
      ask();
      looking = setInterval(ask, LOOK_MS);
      looking.unref?.();
    }
  }
  // He may have to press something that lies beneath. The view lets him through, and is back as soon as the hand on the mouse is theirs.
  let passing = null;
  input.on?.('glide', () => {
    if (!shown || !mine() || passing) return;
    win.setIgnoreMouseEvents(true);
    passing = setInterval(() => {
      if (input.gliding || (input.bobMovedLast && handsBusy())) return;
      clearInterval(passing);
      passing = null;
      if (shown && mine()) win.setIgnoreMouseEvents(false);
    }, 90);
    passing.unref?.();
  });

  const hear = (name, fn) => listen(() => win, `deck:${name}`, fn);
  hear('ready', () => {
    ready = true;
    if (shown) begin();
  });
  hear('close', () => close());
  hear('keys', ({ box } = {}) => (box || !handsBusy()) && keyboard());
  hear('look', (id) => ((focus = String(id || '')), crew()?.handlers?.look?.(focus)));
  function act(id, action, value) {
    const got = talk.threads?.act?.(String(id), String(action), value);
    if (got?.ok === false && got.why) throw new Error(got.why);
  }
  hear('thread', ({ id, action, value } = {}) => tried(() => act(id, action, value)));
  hear('answer', ({ id, yes, ask } = {}) => reply(String(id), yes === true, ask));
  const DOES = new Set(['pause', 'resume', 'pauseAll', 'drop', 'first', 'now', 'tell', 'move', 'on', 'show', 'start', 'open', 'copy', 'again']);
  hear('do', ({ what, data } = {}) => DOES.has(what) && tried(() => crew()?.handlers?.[what]?.(data)));
  hear('order', (ids) => tried(() => order(Array.isArray(ids) ? ids.slice(0, 40).map(String) : [])));
  async function tried(fn) {
    try {
      await fn();
    } catch (e) {
      send(win, 'deck:said', { text: e.message });
    }
    tellAll();
  }
  /** Those that wait, in the order in which they were laid. */
  function order(ids) {
    const waiting = new Set((crew()?.view?.().jobs || []).filter((j) => j.can?.first).map((j) => j.id));
    for (const id of ids.filter((x) => waiting.has(x)).reverse()) crew().handlers.first(id);
  }

  // --- by asking -----------------------------------------------------------------------------------------------------
  talk.use?.({
    order: 4.45, brief: true, own: true, // before his own pages, of which the Workshop keeps "what you're doing"; it is nothing to a job in hand
    match(text, { wasAsked = false } = {}) {
      const t = plain(text);
      if (SHUT.test(t)) return shown ? { care: 'now', run: async () => (close(), { answer: 'Okay.', voice: '' }) } : null;
      if (wasAsked || !OPEN.test(t)) return null;
      const some = threads().length || crew()?.view?.().jobs?.length || talk.jobs?.current;
      if (!some) return /deck|threads/i.test(t) ? null : { care: 'soon', run: async () => (crew()?.openPage?.(), { answer: 'Nothing is going on just now. Here is what I did before.' }) }; // a deck may be their slides
      return { care: 'now', run: async () => (open(), { answer: 'Here is everything.' }) };
    },
  });

  ctx.onSettings?.((s) => {
    if (!mine()) return;
    send(win, 'settings', s || settings.view?.() || {});
    win.setContentProtection(!settings.get('seen'));
  });
  for (const change of ['display-metrics-changed', 'display-removed']) screen.on?.(change, () => shown && mine() && win.setBounds(area()));
  ctx.onQuit?.(() => {
    closing = true;
    for (const t of [due, gone]) clearTimeout(t);
    for (const t of [looking, passing]) clearInterval(t);
  });

  return {
    open, close, felt, act, extra, state, tell: tellAll, shown: () => shown,
    /** For parts/crew.js: the window that somebody looks at his pictures in, and where to send them. */
    window: () => (shown ? mine() || null : null),
    shot: (shot) => shown && ready && send(win, 'deck:shot', shot),
  };
};
