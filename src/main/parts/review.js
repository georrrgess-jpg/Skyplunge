'use strict';
// "Show me first" can cover several local instructions, the foreground agent or a job that waits for a lane.
const { AsyncLocalStorage } = require('node:async_hooks');
const { request, outline, Reviews, LIMIT } = require('../review');

module.exports = (ctx) => {
  const { talk, home, agent } = ctx;
  const reviews = new Reviews(home);
  const scope = new AsyncLocalStorage();
  const planning = new Set();
  const turns = new WeakMap();
  let armed = false;
  const current = () => scope.getStore();
  const run = (context, fn) => scope.run(context, fn);
  const cancel = () => {
    armed = false;
    for (const ctl of planning) ctl.abort();
    reviews.clear();
  };
  talk.on('stopped', cancel);
  talk.on('state', ({ state }) => { if (state === 'off') cancel(); });
  ctx.onQuit?.(cancel);

  // The home window must get out of the way before typing or clicking in the original app.
  const front = () => talk.input.front?.() || talk.input.listWindows().find((w) => w.front);
  const same = (a, b) => !!a && !!b && String(a.id) === String(b.id) && a.exe === b.exe && a.title === b.title;
  const relative = (text) => /\b(?:this|that|current|here|it|active|selected|the (?:window|tab|menu|file|page))\b|^(?:click|type|paste|press|scroll|dismiss|close$|resize$|minimi[sz]e$|maximi[sz]e$)/i.test(text);
  const atTarget = (target) => same(target, front()) && target.pid === talk.input.programOf?.(target.id)?.pid;
  function targetWindow() {
    const w = front() || (home.window?.()?.isFocused?.() && talk.input.listWindows().find((w) => !w.minimized));
    return w ? { ...w, pid: talk.input.programOf?.(w.id)?.pid } : null;
  }

  // A speech engine can replace the transcript while a plan or its checkboxes are visible.
  function revise(turn, text) {
    const was = turns.get(turn);
    if (!was) return false;
    if (!was.done) {
      was.ctl.abort();
      begin(request(text, true), was.options, was.target).catch(failed);
    }
    return true;
  }
  const failed = () => talk.emit('caption', { kind: 'error', text: 'I couldn’t finish the reviewed request.' });

  async function begin(task, options = {}, target = targetWindow()) {
    const state = { ctl: new AbortController(), options, target };
    if (options.turn) turns.set(options.turn, state);
    try {
      return await reviewTask(task, state);
    } finally {
      state.done = true;
    }
  }

  async function reviewTask({ text }, state) {
    const { ctl, options, target } = state;
    if (!text) {
      if (reviews.queue.length) {
        home.open('review');
        return;
      }
      armed = true;
      return talk.say('Show me first', { answer: 'I’ll show you the next request before I start. What should I do?' });
    }
    armed = false;
    if (talk.early.length) {
      talk.early = [];
      return talk.say(text, { answer: 'I already started a shortcut while you spoke. I stopped the rest. Say “show me first” before the task.' });
    }
    const epoch = talk.epoch;
    let items = outline(text, talk);
    // Don't ask a model to split a known shortcut, literal dictation or a local file command.
    if (items.length === 1 && text.length >= 40 && !/^(?:type|paste|dictate|say|take a note)\b/i.test(text) &&
        !talk.understand(text).complete && !talk.skillFor(text) && ctx.parts.web?.think) {
      const win = home.window?.();
      const stop = () => ctl.abort();
      planning.add(ctl);
      win?.once?.('closed', stop);
      home.tell('review', { ...reviews.view(), planning: true });
      try {
        const rows = await require('../review-plan').plan(ctx, text, ctl.signal);
        if (rows.length) items = rows;
      } finally {
        planning.delete(ctl);
        win?.off?.('closed', stop);
        home.tell('review', reviews.view());
      }
      if (ctl.signal.aborted || epoch !== talk.epoch || !talk.active) return;
    }
    for (const row of items) if (relative(row.title) && target?.title) row.detail = `In “${target.title}” · ${row.detail}`;
    const picked = await reviews.ask('task', items, ctl.signal);
    if (ctl.signal.aborted || epoch !== talk.epoch || !talk.active) return;
    state.done = true;
    if (!picked || picked.length < items.length) talk.jobs.declinedPreview?.();
    if (!picked) return talk.say(text, { answer: 'Cancelled. I left that request alone.' });
    const chosen = picked.map((i) => items[i].title);
    const needsFront = chosen.some(relative);
    if (needsFront) {
      // A window can lose focus, close, or navigate to a different tab during review.
      if (target && !front()) await new Promise((resolve) => setTimeout(resolve, 80));
      if (epoch !== talk.epoch || !talk.active) return;
      if (!atTarget(target)) return talk.say(text, { answer: 'The original window isn’t in front. Focus it and ask again.' });
    }
    return run({ review: true, limited: picked.length < items.length, target: needsFront ? target : null }, () => chosen.length === 1 ? talk.submit(chosen[0], { ...options, reviewed: true }) : talk.together(chosen, { ...options, reviewed: true }));
  }

  function stopped() {
    return Object.assign(new Error('Cancelled in the preview. Leave those changes alone.'), { cancelled: true, refused: true, said: true, pushedBack: true });
  }

  async function disk(plan, signal, { force = false, beside = false, job } = {}) {
    if (!plan.count || (!force && !current()?.review && plan.count <= LIMIT)) return;
    const items = plan.items?.length ? plan.items : [{ title: plan.say }];
    if (beside) talk.emit('caption', { kind: 'say', text: `Before I change ${items.length === 1 ? 'that' : `these ${items.length} things`}, have a look at them in my window.` });
    const chosen = await reviews.ask('files', items, signal, (ids) => plan.choose ? plan.choose(ids) : plan, { quiet: beside });
    if (!chosen || signal?.aborted) {
      talk.jobs.declinedPreview?.(job);
      throw stopped();
    }
    Object.assign(plan, chosen);
    const n = chosen.items?.length ?? chosen.count;
    if (n < items.length) {
      talk.jobs.declinedPreview?.(job);
      const execute = plan.run;
      plan.run = async (...args) => `${await execute(...args)} The user left out ${items.length - n}. Do not repeat those changes.`;
    }
  }

  async function files(items, signal, kind = 'files') {
    if (!items.length || (!current()?.review && items.length <= LIMIT)) return null;
    const picked = await reviews.ask(kind, items, signal);
    if (!picked || picked.length < items.length || signal?.aborted) talk.jobs.declinedPreview?.();
    if (!picked || signal?.aborted) throw stopped();
    return new Set(picked);
  }

  // The native handles can be reused. Recheck the program, title and process after every decision.
  async function windows(list, signal) {
    if (list.length < 2 || (!current()?.review && list.length <= LIMIT)) return null;
    const snapshot = () => new Map(talk.input.listWindows().map((w) => [String(w.id), { ...w }]));
    const pid = (id) => talk.input.programOf?.(id)?.pid;
    const before = snapshot();
    const rows = list.map((w) => ({ w: before.get(String(w.id)), pid: pid(w.id) }));
    if (!rows.every(({ w }) => w)) throw stopped();
    const keep = await files(rows.map(({ w }) => ({ title: w.title, detail: `Close window · ${w.exe || 'App'}` })), signal, 'windows');
    const targets = list.filter((_, i) => keep.has(i));
    const valid = () => {
      const now = snapshot();
      return !signal?.aborted && [...keep].every((i) => {
        const item = rows[i], { id } = item.w;
        return same(item.w, now.get(String(id))) && item.pid === pid(id);
      });
    };
    return { targets, valid };
  }

  // An unnamed repetition has no stable item identities. Offer it as one operation instead of
  // pretending that unchecking round 3 would leave the third record on screen untouched.
  agent.reviewRounds = async (cmd, batch) => {
    if (cmd.count <= LIMIT && !current()?.review) return;
    const detail = cmd.command || agent.wish || agent.request || 'Repeat the same steps';
    const items = cmd.items ? cmd.items.map((parts) => ({ title: parts.join(' → '), detail }))
      : [{ title: `Repeat ${cmd.words ? 'up to ' : ''}${cmd.count} times`, detail }];
    const picked = await reviews.ask('rounds', items, batch.signal);
    if (!picked || picked.length < items.length || batch.signal.aborted) talk.jobs.declinedPreview?.();
    if (!picked || batch.signal.aborted) return false;
    if (cmd.items && picked.length < items.length) {
      const keep = new Set(picked), tally = agent.ledger.tally;
      cmd.items.forEach(([name], i) => {
        const item = tally?.find(name);
        if (!keep.has(i) && item?.state === 'open') tally.set(item, 'left', 'Left out in the preview');
      });
      cmd.items = cmd.items.filter((_, i) => keep.has(i));
      cmd.count = cmd.items.length;
      cmd.numbers = picked.map((i) => i + 1);
      agent.granted = false;
      batch.notes.push('The user chose a subset. Never run the omitted items.');
    }
    return true;
  };

  const api = {
    current, run, disk, files, windows, begin, revise,
    checkTarget: () => {
      const scope = current();
      if (!scope?.target) return;
      if (!atTarget(scope.target)) throw stopped();
      scope.target = null; // subsequent steps can deliberately change focus
    },
    match: (text) => request(text, armed),
    hold: (text) => armed || planning.size || reviews.queue.length || !!request(text),
  };
  talk.review = api;
  home.page('review', {
    view: () => ({ ...reviews.view(), planning: !!planning.size }),
    stop: () => { for (const ctl of planning) ctl.abort(); },
    decide: (data) => reviews.decide(data),
    preview: async (text) => {
      if (typeof text !== 'string' || !text.trim() || text.length > 4000) throw new Error('Enter a request first.');
      if (planning.size || reviews.queue.length || agent.approval) throw new Error('Finish the open question first.');
      if (!talk.active) await ctx.wake({ quiet: true });
      if (!talk.active) throw new Error('Wake me first.');
      begin({ text: request(text)?.text || text.trim() }).catch(failed);
      return { ...reviews.view(), planning: !!planning.size };
    },
  });
  return api;
};
