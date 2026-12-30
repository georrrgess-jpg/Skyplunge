// “Compare my open tabs.” A private visit holds the selection and the live tab handles. Saved tables have neither.
'use strict';
const { page, voice, ask } = require('../daily/common');
const { ownerOf } = require('../browser-link/activity');
const sources = require('../compare-tabs/sources');
const { instructions, prepare, verify, display } = require('../compare-tabs/table');
const { exchange } = require('../compare-tabs/numbers');
const { saved, track } = require('../compare-tabs/saved');

const name = 'compare-tabs';
const numbers = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
function followUp(text) {
  const s = text.trim().toLowerCase().replace(/^(?:(?:hey )?bob[, ]+)?(?:please )?/, '').replace(/(?:,? please)?[.!?]*$/, '');
  if (/^save (?:this|the) (?:table|comparison)$/.test(s)) return { action: 'save' };
  if (/^(?:tell|notify) me when (?:it|this) gets cheaper$/.test(s)) return { action: 'watch' };
  if (/^stop (?:the )?price alerts$/.test(s)) return { action: 'stop' };
  if (/^close the other(?:s| tabs)$/.test(s)) return { action: 'close' };
  const keep = /^keep column ([1-8]|\w+) and close the other(?:s| tabs)$/.exec(s);
  if (keep) return { action: 'close', index: /^[1-8]$/.test(keep[1]) ? Number(keep[1]) - 1 : numbers.indexOf(keep[1]) };
}
function command(text) {
  const s = text.trim().replace(/^(?:(?:hey )?bob[, ]+)?(?:please )?/i, '').replace(/[.!?]+$/, '');
  if (/^compare (?:all )?(?:(?:my|these|the) )?(?:open |browser )?tabs(?: in this window| i have open)?$/i.test(s)) return 'tabs';
  if (/^compare (?:my |the )?(?:copied links|links (?:i copied|on (?:my |the )?clipboard))$/i.test(s)) return 'clipboard';
  if (/^compare (?:my files|(?:the )?options in (?:my |these )?files)$/i.test(s)) return 'files';
  const list = /^compare (?:these (?:options|offers|items)|this list|my list)[:, ]+(.+)$/i.exec(s);
  if (list) return { text: list[1].replace(/\s+and\s+(?=[^,;]+$)/i, '\n').replace(/,\s+(?=[^\d])/g, '\n') };
  if (/^(?:show|open) (?:my |the )?(?:tab comparison|saved comparisons)$/i.test(s)) return 'show';
}
module.exports = (ctx, deps = {}) => {
  const { home, talk, agent } = ctx, store = saved(ctx, deps), read = deps.read || sources.read;
  let items = [], table, savedId, running, activeOwner = ownerOf(ctx);
  const stop = () => running?.abort();
  function clear() {
    stop();
    items = [];
    table = savedId = null;
    activeOwner = ownerOf(ctx);
  }
  function safe() {
    if (activeOwner !== ownerOf(ctx)) clear();
    if (agent.assistPrivate?.() || talk.fromPreviousAccount?.()) throw Error('Leave private mode and open this page again.');
  }
  const available = () => items.filter((i) => i.tab && table?.columns.some((c) => c.id === i.id));
  function view() {
    safe();
    return { items: items.map(({ id, kind, source, title, tab }) => ({ id, kind, source, title, active: !!tab?.active, permission: tab?.permission })),
      groups: sources.group(items), table: table && display(table), saved: store.list(), savedId,
      live: available().map((i) => i.id), watchable: table?.columns.filter(track).map((c) => c.source),
      status: savedId && store.status(savedId), cloud: !!ctx.settings.key?.() };
  }
  function notify() { if (visit.active()) home.tell(name, { refresh: true }); }
  async function run(check, work) {
    safe();
    if (running) throw Error('Let me finish the current step first.');
    const task = running = new AbortController(), signal = task.signal;
    const guard = (focus) => { check(focus); safe(); signal.throwIfAborted(); };
    try {
      await work(signal, guard);
      guard();
      return view();
    } catch (e) {
      if (signal.aborted) throw Error('Comparison stopped.');
      throw e;
    } finally { running = null; }
  }
  async function add(kind, text, signal, guard, replace = false) {
    const choices = kind === 'tabs' ? await sources.tabs(ctx, signal, !replace) : kind === 'files' ? await sources.files(ctx) :
      kind === 'clipboard' ? sources.options(ctx.clipboard.readText(), true) : sources.options(text);
    guard();
    if (!choices.length) return;
    if (kind === 'tabs' && !replace) home.window()?.focus?.();
    const previous = replace ? [] : items;
    const unique = (x) => x.tab ? [x.tab.browser, x.tab.doc].join('/') : x.url || x.file || x.text;
    const known = new Set(previous.map(unique));
    items = previous.concat(choices.filter((c) => !known.has(unique(c))).map(sources.identify)).slice(0, 120);
    table = savedId = null;
  }
  async function compare(ids, signal, guard) {
    if (!Array.isArray(ids) || ids.length < 2 || ids.length > sources.LIMIT || new Set(ids).size !== ids.length) throw Error('Choose two to eight different options.');
    const chosen = ids.map((id) => items.find((x) => x.id === id));
    if (chosen.includes(undefined)) throw Error('Choose the options again.');
    if (!ctx.settings.key?.()) throw Error('Add a key in Settings before comparing.');
    const input = [];
    for (const item of chosen) {
      guard();
      let got;
      try { got = await read(ctx, item, signal); }
      catch (e) { throw Error('Couldn’t read ' + item.source + '. ' + (item.kind === 'tab' ? e.message : 'Check access or leave it out.')); }
      input.push({ ...item, ...got });
    }
    const packet = prepare(input);
    // The browser may have taken focus to obtain a site grant. The private visit must still be the same one.
    guard();
    // Send explicit sentence numbers so a long source does not require the model to count paragraphs.
    const payload = { labels: packet.labels, input: packet.input.map((lines) => Object.fromEntries(lines.entries())) };
    const result = await (deps.ask || ask)(ctx, instructions, payload, signal, 10000);
    guard();
    table = verify(input, packet, result);
    savedId = null;
  }
  function choose({ months, label, direction, value }) {
    if (!table) throw Error('Compare a few options first.');
    if (months != null) {
      if (!Number.isInteger(months) || months < 1 || months > 120) throw Error('Choose 1 to 120 months.');
      table.months = months;
    }
    if (label != null) {
      const row = display(table).rows.find((r) => r.label === label && !r.empty);
      if (!row || (direction === 'match' ? !table.columns.some((c) => c.cells[label]?.value === value && value) : !row.numeric || !['low', 'high'].includes(direction))) throw Error('Choose a priority in this table.');
      table.priority = { label, direction, value: direction === 'match' ? value : null };
    }
    return view();
  }
  function saveTable(startAlerts = false) {
    safe();
    if (!table) throw Error('Compare a few options first.');
    savedId = store.put(table, savedId, startAlerts);
  }
  async function closeTabs(id, signal, guard) {
    if (!table) throw Error('Compare a few options first.');
    const { columns, best } = display(table);
    const index = columns.findIndex((c) => c.id === id);
    const description = (best === id ? 'the top choice in ' : '') + 'column ' + (index + 1);
    const told = {}, closed = await sources.closeOthers(ctx, available(), id, signal, guard, description, told);
    items = items.filter((item) => !closed.includes(item.id));
    guard();
    if (!closed.length) throw Error('No tab closures confirmed. Check for a changed page or a browser prompt.');
    return { count: closed.length, left: told.left || 0 };
  }
  async function alerts(on, guard) {
    const original = savedId, watching = original && store.status(original).watching;
    if (!on) {
      if (!watching) return 'There are no price alerts for this table.';
      store.watch(savedId, false);
      return 'Price alerts stopped for this table.';
    }
    if (watching) return 'Price alerts are already on for this table.';
    const pages = table.columns.map(track).filter(Boolean);
    if (!pages.length) return 'I need a public page with a verifiable price to watch.';
    const sites = [...new Set(pages.map((p) => new URL(p.url).hostname))].join(', ');
    const question = (savedId ? 'Check ' : 'Save this comparison on this PC and check ') + pages.length +
      ' public page' + (pages.length === 1 ? '' : 's') + ' on ' + sites + ' every six hours while I run, without signing in, and notify you of price drops?';
    const { yes } = await agent.askApproval(question, { local: true });
    guard();
    if (original !== savedId) throw Error('The saved comparison changed. Ask again.');
    if (yes !== true) return 'I left price alerts off.';
    if (savedId) store.watch(savedId, true);
    else saveTable(true);
    return 'I’ll check for lower prices every six hours while I run.';
  }
  const focused = () => visit.active() && home.window().isVisible() && home.window().isFocused();
  function follow({ action, index }, info) {
    // Bind the command to what was in front when heard. A sort or page change invalidates an outstanding approval.
    const shown = table, { priority, fx, months } = shown;
    const check = () => {
      if (!['spoken', 'typed'].includes(info.direct) || info.wasAsked || info.running || agent.running || agent.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) throw Error('Ask me directly when the current request is finished.');
      if (!focused() || table !== shown || priority !== table.priority || fx !== table.fx || months !== table.months)
        throw Error('Bring the comparison to the front and ask again.');
    };
    return { care: 'certain', run: async () => {
      let answer;
      try {
        await run(check, async (signal, guard) => {
          guard();
          if (action === 'save') {
            saveTable();
            answer = 'Comparison saved on this PC.';
          } else if (action === 'close') {
            const live = available(), { best, columns } = display(table);
            const keep = index === undefined ? best : columns[index]?.id;
            if (live.length < 2) answer = 'I need at least two live tabs in this comparison.';
            else if (!live.some((i) => i.id === keep)) answer = 'Which tab should I keep? Say “keep column two and close the others” or press “Keep this tab” in its column.';
            else {
              const { count, left } = await closeTabs(keep, signal, guard);
              answer = 'I closed ' + count + ' compared tab' + (count === 1 ? '.' : 's.') +
                (left ? ' ' + (left === 1 ? 'One stays' : left + ' stay') + ' open, because a page changed or the browser asked something.' : '');
            }
          } else answer = await alerts(action === 'watch', guard);
        });
        notify();
        return { answer };
      } catch (e) { return { answer: e.message, failed: true }; }
    } };
  }
  const visit = page(ctx, name, {
    view,
    add({ kind, text }, check) { return run(check, (signal, guard) => add(kind, text, signal, guard)); },
    compare({ ids }, check) { return run(check, (signal, guard) => compare(ids, signal, guard)); },
    choose(data) { safe(); return choose(data); },
    rates({ fx }) {
      safe();
      if (!table) throw Error('Compare a few options first.');
      table.fx = exchange(table, fx);
      return view();
    },
    save() {
      saveTable();
      return view();
    },
    watch({ on }) {
      safe();
      if (!savedId) throw Error('Save this table first.');
      store.watch(savedId, on === true);
      return view();
    },
    load({ id }) {
      safe();
      const data = store.read(id);
      clear();
      table = data.table;
      savedId = id;
      return view();
    },
    async forget({ id }, check) {
      safe();
      if ((await agent.askApproval('Delete this saved comparison and its price alerts?', { local: true })).yes === true) {
        check();
        safe();
        drop(id);
      }
      return view();
    },
    close({ id }, check) {
      return run(check, (signal, guard) => closeTabs(id, signal, guard));
    },
    clear() { clear(); return view(); },
    stop() { stop(); },
  }, clear);
  function drop(id) {
    store.drop(id);
    if (id === savedId) clear();
    notify();
  }
  voice(talk, name, { order: 7.075, brief: 'compare my open tabs', match(text, info = {}) {
    if (info.practice) return null;
    const next = followUp(text);
    if (next && focused()) return table ? follow(next, info) :
      { care: 'certain', run: () => ({ answer: 'Open or make a comparison first.' }) };
    if (info.wasAsked) return null;
    const what = command(text);
    if (!what) {
      if (!visit.active() || !table || !home.window()?.isFocused?.()) return null;
      const request = /^(?:prioriti[sz]e |sort by |i care (?:most )?about |)(?:the )?(lowest|highest|best|longest|shortest|smallest|largest) (.+?)[.!?]*$/i.exec(text.trim());
      const row = request && display(table).rows.find((r) => r.numeric && r.label.toLowerCase() === request[2].toLowerCase().replace('total cost', 'total'));
      if (!row) return null;
      return { care: 'certain', run: () => {
        safe();
        const { table: next } = choose({ label: row.label, direction: /^best$/i.test(request[1]) ? row.direction : /highest|longest|largest/i.test(request[1]) ? 'high' : 'low' });
        notify();
        return { answer: (next.best ? 'I’d choose the first column. ' : 'No clear choice. ') + next.reason };
      } };
    }
    return { care: 'certain', run: async () => {
      try {
        if (what !== 'show') await run(() => {}, (signal, guard) => add(typeof what === 'string' ? what : 'list', what.text, signal, guard, true));
        if (!visit.active()) home.open(name);
        else home.window()?.focus?.();
        notify();
        return { answer: what === 'show' ? 'Here are your comparisons.' : 'Choose up to eight options, then press Compare.' };
      } catch (e) { return { answer: e.message, failed: true }; }
    } };
  } });
  talk.on('stopped', stop);
  talk.on('account-changed', () => { clear(); visit.close(); });
  ctx.onQuit?.(clear);
  return { list: store.list, drop };
};
