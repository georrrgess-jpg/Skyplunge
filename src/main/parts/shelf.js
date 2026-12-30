'use strict';
// Keeps the boards that Bob has drawn, so that they can be opened again: the last
// forty, each in a file of its own beside his settings. They stay on this computer.
// Also what can be asked of the board without a model: charts of what was copied, and
// pulling a handle by saying its value.
const fs = require('fs');
const path = require('path');
const { write } = require('../safe-file');
const { shelfPhrase, resumePhrase, chartPhrase, valuePhrase } = require('../drawing/wishes');
const { chartOf } = require('../drawing/data');

const MOST = 40, LARGEST = 3 << 20;
const REST_MS = 2500; // a diagram that is still being changed is kept once
const NAME = /^[a-z0-9]{6,20}$/;

module.exports = (ctx) => {
  const { app, agent, talk } = ctx, board = ctx.parts?.canvas;
  if (!board) return {};
  const dir = path.join(app.getPath('userData'), 'boards');
  const fileOf = (id) => path.join(dir, `${id}.json`);
  let kept = null, at = new Map(), timer = null, next = null, steps = new Map(); // at: which file belongs to what is on the board
  let queue = Promise.resolve();
  const inTurn = (fn) => (queue = queue.then(fn, fn));

  async function load() {
    if (kept) return kept;
    const names = (await fs.promises.readdir(dir).catch(() => [])).filter((f) => f.endsWith('.json') && NAME.test(f.slice(0, -5)));
    const all = await Promise.all(names.map(async (f) => {
      try {
        const b = JSON.parse(await fs.promises.readFile(path.join(dir, f), 'utf8'));
        return typeof b.svg === 'string' && typeof b.source === 'string' && Number(b.at) ? { id: f.slice(0, -5), title: String(b.title || 'Board').slice(0, 120), at: Number(b.at), source: b.source, svg: b.svg, ...(Number.isInteger(b.step?.i) && b.step.i > 0 && b.step.n > b.step.i ? { step: { i: b.step.i, n: b.step.n } } : {}) } : null;
      } catch {
        return null; // damaged, or not one of ours
      }
    }));
    return (kept = all.filter(Boolean).sort((a, b) => b.at - a.at));
  }

  async function keep({ id, title, source, svg }) {
    if (!source || !svg || svg.length > LARGEST) return;
    await load();
    const same = kept.find((b) => b.source === source) || kept.find((b) => b.id === at.get(id));
    // What was kept while it was still being written is this one.
    const early = kept.filter((b) => b !== same && b.id === at.get(id));
    const name = same?.id || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    at.set(id, name);
    const b = { id: name, title: String(title || 'Board').slice(0, 120), at: Math.max(Date.now(), (kept[0]?.at || 0) + 1), source, svg, ...(steps.get(id) ? { step: steps.get(id) } : {}) };
    kept = [b, ...kept.filter((x) => x.id !== name && !early.includes(x))];
    const gone = [...early, ...kept.splice(MOST)];
    await write(fileOf(name), dataOf(b));
    await Promise.all(gone.map((x) => fs.promises.unlink(fileOf(x.id)).catch(() => {})));
  }
  const dataOf = ({ title, at: when, source, svg, step }) => JSON.stringify({ title, at: when, source, svg, ...(step ? { step } : {}) });
  /** Where they stopped in an explanation, so that it goes on there. @param step { i, n }, i 0 when they are through with it */
  function place(id, { i, n }) {
    const step = i > 0 && i < n ? { i, n } : null, name = at.get(id);
    if (step) steps.set(id, step);
    else steps.delete(id);
    if (!name) return queue; // it is kept in a moment, with its place
    return inTurn(async () => {
      const b = (await load()).find((x) => x.id === name);
      if (!b || String(b.step?.i) === String(step?.i)) return;
      b.step = step || undefined;
      await write(fileOf(name), dataOf(b));
    }).catch((e) => console.error('Could not keep the place:', e.message));
  }
  const keepNow = () => {
    clearTimeout(timer);
    const it = next;
    next = null;
    return it ? inTurn(() => keep(it)).catch((e) => console.error('Could not keep the board:', e.message)) : queue;
  };

  board.onDone((it) => {
    if (it.kind !== 'diagram' || !it.source || /^diagram (?:shot|screen)/i.test(it.source)) return; // a picture of their screen is not kept unasked
    if (next && next.id !== it.id) keepNow();
    // An explanation is kept as it stands at the end of its first scene, or later.
    next = { id: it.id, title: it.title, source: it.source, svg: it.svg };
    clearTimeout(timer);
    timer = setTimeout(keepNow, REST_MS);
  });
  ctx.onQuit?.(() => clearTimeout(timer));

  /** Draws it again from what it was made of, so that it moves, plays and can be changed; or shows the drawing. */
  function open(b) {
    const again = (id) => (at.set(id, b.id), id);
    try {
      if (/^explain\s/.test(b.source) && agent.explainer) return again(agent.explainer.reopen(b.source, b.step?.i));
      const [head, ...lines] = b.source.split('\n');
      if (/^diagram\s/.test(head) && !/data:image\//.test(b.svg)) {
        agent.sketch.begin(head.replace(/^diagram\s+/, ''));
        lines.forEach((l) => agent.sketch.add(l.replace(/^\| ?/, '')));
        agent.sketch.finish();
        return again(agent.sketch.last.id);
      }
    } catch (e) {
      console.error('Drawing it again did not work:', e.message);
    }
    return again(board.show({ kind: 'diagram', title: b.title, source: b.source, svg: b.svg }));
  }

  async function forget(id) {
    await keepNow();
    await load();
    const gone = id === undefined ? kept : kept.filter((b) => b.id === id);
    kept = kept.filter((b) => !gone.includes(b));
    await Promise.all(gone.map((b) => fs.promises.unlink(fileOf(b.id)).catch(() => {})));
  }

  async function show() {
    await keepNow();
    const list = await load();
    if (!board.current()) {
      if (!list.length) return false;
      open(list[0]); // the shelf opens in the board, so there has to be one
      agent.explainer?.act('pause');
      await new Promise((r) => setTimeout(r, 400));
    }
    board.tell('canvas:shelf', { font: board.font(), list: list.map(({ id, title, at: when, svg, step }) => ({ id, title, at: when, svg, ...(step ? { step } : {}) })) });
    return true;
  }

  board.listen('act', ({ name }) => name === 'shelf' && show().catch((e) => console.error('Your boards could not be shown:', e.message)));
  board.listen('shelf', async ({ name, id }) => {
    if (name === 'open') {
      const b = (await load()).find((x) => x.id === id);
      if (b) open(b);
      return;
    }
    if (name === 'forget' && NAME.test(id)) await forget(id);
    else if (name === 'clear') await forget();
    else return;
    show().catch(() => {});
  });

  // -------------------------------------------------------- said, not clicked ---
  async function copied() {
    if (await ctx.clip.isSecret()) return '';
    return String((await ctx.clipboard.readText().catch(() => '')) || '');
  }
  talk.use?.({
    order: 20.01,
    match(text) {
      const on = resumePhrase(text);
      if (on && !agent.explainer?.now?.()?.playing) {
        return { care: 'soon', run: async () => {
          await keepNow();
          const words = on.title.toLowerCase().split(/\s+/).filter(Boolean), today = new Date().setHours(0, 0, 0, 0);
          const all = (await load()).filter((b) => /^explain\s/.test(b.source) && words.every((w) => b.title.toLowerCase().includes(w)) && (!on.day || (b.at < today && b.at >= today - 864e5 * 1.2)));
          const b = all.find((x) => x.step) || all[0];
          if (!b) return null;
          open(b);
          return { answer: b.step ? `We were at step ${b.step.i + 1} of ${b.step.n}.` : '' };
        } };
      }
      const shelf = shelfPhrase(text);
      if (shelf) {
        return { care: 'soon', run: async () => {
          if (!shelf.title) return { answer: (await show()) ? '' : 'There are no boards yet. What I draw for you will be kept.' };
          await keepNow();
          const words = shelf.title.toLowerCase().split(/\s+/), found = (await load()).filter((b) => words.every((w) => b.title.toLowerCase().includes(w)));
          if (!found.length) return null; // the model may know what they mean
          open(found[0]);
          return { answer: '' };
        } };
      }
      const chart = chartPhrase(text);
      if (chart && agent.sketch) {
        return { care: 'soon', run: async () => {
          let made;
          try {
            made = chartOf(await copied(), chart);
          } catch {
            return chart.sure ? { answer: 'What you copied is not a table. Copy the cells first, with their headings.' } : null;
          }
          agent.sketch.begin(made.head);
          made.lines.forEach((l) => agent.sketch.add(l));
          agent.sketch.finish();
          return { answer: made.says };
        } };
      }
      const handles = board.current() ? board.handles() : [], pull = handles.length ? valuePhrase(text, handles) : null;
      return pull ? { care: 'soon', run: async () => (board.pull(pull.name, pull.value), { answer: '' }) } : null;
    },
  });
  return { show, forget, place, open: async (id) => open((await load()).find((b) => b.id === id)), list: async () => (await keepNow(), (await load()).map(({ svg, ...b }) => b)) };
};
