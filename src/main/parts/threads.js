'use strict';
// Everything that Bob has going, for those who show it (talk/threads.js has the list): the bar gets it with each change,
// the page in his window asks for it, and what is pressed there is done here as far as it takes the PC: copy an answer,
// open where it is from, pin it to the screen. It also puts a drawing on the board for a question that is asked beside a
// job, where it does not cover what he works on.
const lay = require('../placing/layout');

const LEAST = 340; // a drawing that is narrower than that can't be read
const BUSY_MS = 250, TRIES = 40; // the job itself may be drawing at that moment
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = (ctx) => {
  const { talk, agent, input, screen, send, listen, windows, home, clipboard, shell } = ctx, { threads, answers } = talk;
  if (!threads) return {};
  const parts = () => ctx.parts || {}, go = ctx.openLink || ((u) => shell.openExternal(u));
  /** What takes a while is under way. If it doesn't work out they hear why. */
  const soon = (promise, why) => void Promise.resolve(promise).catch((e) => (console.error('Threads:', e?.message), talk.emit('caption', { kind: 'error', text: why, aside: true })));

  // --- for the bar and the window ---------------------------------------------------------------------------
  let last = '';
  function tell() {
    const list = threads.list(), now = JSON.stringify(list);
    if (now === last) return;
    last = now;
    send(windows().island, 'threads', { list });
    if (home?.window?.()) home.tell('threads', { refresh: true });
  }
  threads.on('change', tell);
  const act = ({ id, action, value } = {}) => threads.act(String(id || ''), String(action || ''), typeof value === 'string' ? value.slice(0, 400) : undefined);
  listen(() => windows().island, 'island:thread', (d) => {
    const { ok, why } = act(d);
    if (!ok && why) talk.emit('caption', { kind: 'say', text: why, aside: true, voice: '' });
  });
  home?.page('threads', { list: () => ({ list: threads.list() }), act }, { of: 'crew' });

  // --- what is pressed ------------------------------------------------------------------------------------------
  /** Only an address that this answer names, never one that the page sends. */
  const link = (t, value) => t.sources.find((s) => s.url === value) || t.sources[0];
  Object.assign(threads.does.answer, {
    copy: (t) => void soon(clipboard.writeText(t.text), 'I couldn’t copy that.'),
    open(t, value) {
      const to = link(t, value);
      if (!/^https?:/.test(to?.url || '')) return { ok: false, why: 'There is no page to open for this one.' };
      soon(go(to.url), 'I couldn’t open that page.');
    },
    /** A note on the screen, which is theirs to move, change and throw away. */
    pin(t) {
      const id = parts().widgets?.put?.('note', { text: `${t.title}\n${t.text}` }, { key: `answer-${t.id}-${t.started}`, title: '' });
      if (!id) return { ok: false, why: 'I couldn’t pin that.' };
      threads.change(t, { pinned: true });
    },
  });
  const crew = () => parts().crew?.handlers;
  Object.assign(threads.does.job, {
    open(t, value) {
      const to = t.sources.length && value && link(t, value);
      if (to?.url === value) return soon(go(to.url), 'I couldn’t open that page.');
      home?.open('crew');
    },
    copy: (t) => void soon((async () => (crew()?.copy ? crew().copy(t.id) : clipboard.writeText(t.text)))().catch(() => clipboard.writeText(t.text)), 'I couldn’t copy that.'),
    retry: (t) => {
      if (!crew()?.again) return { ok: false, why: 'That can’t be done here.' };
      soon(crew().again(t.id).then(() => threads.forget(t)), 'I couldn’t start that again.');
    },
  });

  // --- a drawing beside the job -----------------------------------------------------------------------------------
  const all = () => screen.getAllDisplays?.() || [];
  /** Where he works with the mouse, on the desktop, or null when nothing of him is to be seen. */
  function work() {
    if (!agent.running || talk.jobs.current?.moved) return null;
    const w = input.front?.(), a = w && (input.area?.(w.id) || (w.w > 0 && w.h > 0 && w)), { toDip = (p) => p } = ctx;
    if (!a) return null;
    const from = toDip({ x: a.x, y: a.y }), to = toDip({ x: a.x + a.w, y: a.y + a.h });
    return { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y };
  }
  /** The board goes to another monitor, beside the job, or small into a corner when the job fills the only screen. For this once: the next drawing stands where they usually have it. */
  async function aside() {
    const board = parts().canvas, job = work();
    await board.warm?.();
    await sleep(0); // the page hears of the drawing first
    const box = board.box?.();
    if (!job || !board.seat) return;
    const here = screen.getDisplayNearestPoint({ x: job.x + job.width / 2, y: job.y + job.height / 2 }), other = all().find((d) => d.id !== here.id);
    if (other) return void (await board.seat({ place: 'middle middle', still: true }, other));
    const area = here.workArea, free = lay.clear(box || { x: area.x + area.width * 0.2, y: area.y + area.height * 0.2, width: area.width * 0.6, height: area.height * 0.6 }, [job], area, { least: LEAST });
    await board.seat(free ? { box: free.box, still: true } : { share: Math.max(0.28, LEAST / area.width), place: 'bottom right', still: true });
  }
  answers.board = async (head, lines, signal) => {
    const off = () => !!signal?.aborted; // they have let go of it, or said stop
    const { sketch } = agent;
    if (!sketch || !parts().canvas) return false;
    for (let i = 0; sketch.draft && i < TRIES && !off(); i++) await sleep(BUSY_MS);
    if (sketch.draft || off()) return false;
    sketch.begin(head);
    for (const l of lines) sketch.add(l);
    sketch.finish(); // what is not quite right with it is for whoever drew it, and the job didn't
    await aside();
    return true;
  };

  return { tell, act, aside };
};
