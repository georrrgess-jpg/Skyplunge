'use strict';
// Bob with every part that listens to what is said, as in the app: tasks, board, explanations,
// memory, undo, the browser of his own, skills, connections, documents, books and his name.
// Tells which of them a sentence goes to. What would leave this PC is only noted down.
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const { whole, sleep } = require('./whole');

const quietPower = { on() {}, off() {}, getSystemIdleTime: () => 0, isOnBatteryPower: () => false };
const pretend = {
  powerMonitor: quietPower, dialog: {}, Notification: { isSupported: () => false }, net: { fetch: async () => { throw new Error('no network here'); } }, utilityProcess: { fork: () => { throw new Error('no index here'); } },
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() }, BrowserWindow: class {}, Menu: {}, session: {},
};
const load = Module._load;
Module._load = function (name, ...rest) {
  return name === 'electron' ? pretend : load.call(this, name, ...rest);
};

const HOUR = 3600e3;
const MAILS = [{ n: 1, from: { name: 'Dana Fox', address: 'dana@example.com' }, subject: 'Budget', date: Date.now() - HOUR, text: 'Please look at the numbers.', files: [] }];
/** His papers: a sentence that has words of the first list finds a passage of that name. */
const PAPERS = [[/landlord|lease|deposit|pets|rent\b/i, 'Lease.pdf'], [/invoice/i, 'Invoice 114.pdf'], [/warranty|dishwasher/i, 'Warranty.pdf'], [/insurance|policy/i, 'Insurance policy.pdf']];

/**
 * @returns everything of whole(), and route(text, options): who took it, with what he said to it
 */
async function everyone(t, options) {
  const b = await whole(t, options), { ctx, talk, agent } = b, seen = [];
  const name = (part, skill) => {
    const { match } = skill;
    skill.match = function (...args) {
      const found = match.apply(this, args);
      return found && { ...found, run: async () => {
        const was = b.captions.length, told = await found.run();
        if (told !== null) seen.push(part);
        if (told === true && b.captions.length > was) seen.said = b.captions.at(-1);
        else if (told?.answer) seen.said = told.answer;
        if (told?.given) seen.said = 'given';
        return told;
      } };
    };
    return skill;
  };
  const known = new Map([[10, 'tasks'], [20, 'jobs'], [30, 'books'], [50, 'board']]);
  for (const s of talk.skills) name(known.get(s.order ?? 50) || `order ${s.order}`, s);
  const use = talk.use.bind(talk), opened = [];
  let part = '';
  talk.use = (skill) => use(name(part, skill));
  Object.assign(ctx, {
    speaker: { on() {}, rest() {}, mode: () => 'off' }, apps: b.agent.apps, uia: b.uia, files: { ...b.files, roots: () => [] }, isWin: false, wake: async () => {}, rest() {}, toDip: (p) => p,
    shell: { trashItem: async () => {}, showItemInFolder() {}, openExternal: async () => {} },
    home: { page: (n, handlers) => options?.pages?.set(n, handlers), tell() {}, open: (n) => opened.push(n), ask: async (p, n, d) => options?.pages?.get(p)?.[n]?.(d), window: () => null },
  });
  ctx.pc = { power: async () => true, setDark: async () => true }; // never this very PC
  Object.assign(ctx.clipboard, { readText: async () => '' });
  // without: parts that a test puts in itself
  const add = (n, more) => !options?.without?.includes(n) && ((part = n), (ctx.parts[n] = require(`../src/main/parts/${n}`)(ctx, more) || {}));
  const { jobs } = talk;
  add('bar');
  add('browsers');
  add('captions');
  add('connections');
  add('desk');
  add('easier');
  add('explain');
  add('learned');
  add('library');
  add('live', { fetch: options?.fetch });
  add('memory');
  add('numbers');
  add('ocr');
  add('pc');
  add('rewind');
  add('rules');
  add('sense');
  add('shelf');
  add('signals');
  add('skills');
  add('spaces');
  add('study');
  add('tell');
  add('text');
  add('tutorials');
  add('undo');
  add('wake');
  add('web');
  // With `pages` (a Map) the pages of his window are wanted too, see access.test.js.
  if (options?.pages) Object.assign(ctx.app, { getVersion: () => '3.8.0', getLocale: () => 'en-US', getLoginItemSettings: () => ({}), on() {} }), add('crew'), add('start'), add('updates', { fetch: async () => { throw new Error('no network here'); } }), add('privacy');
  talk.use = use;

  // What he knows, has and has been taught.
  const { vault, mail, calendars, skill: post } = ctx.parts.connections;
  if (!options?.bare) {
    vault.all.push({ id: 'm', kind: 'mail', name: 'Gmail', address: 'me@example.com' }, { id: 'c', kind: 'ical', name: 'Work' });
    Object.assign(mail, { list: async () => ({ mails: MAILS, failed: [] }), read: async () => MAILS[0] });
    const event = { n: 1, title: 'Standup', start: Date.now() + HOUR, end: Date.now() + 2 * HOUR, busy: true };
    Object.assign(calendars, { list: async () => ({ events: [event], failed: [], old: NaN }), free: async (from) => ({ days: [{ day: from, open: true, gaps: [], allDay: [] }], hours: [540, 1020], failed: [], old: NaN }) });
    const { memory } = ctx.parts.memory;
    for (const f of ['Dana is my manager', 'My sister is Anna', 'I drink my coffee black', 'The spare key is in the shed']) memory.add(f);
    const lines = ['open https://example.com/invoice', 'expect Invoice'], text = (key, label) => ({ key, label, kind: 'text', value: 'Baker', ask: true });
    const { store } = ctx.parts.skills;
    store.add({ name: 'weekly invoice', about: '', wordings: [], lines: [...lines, 'type {customer}'], params: [text('customer', 'Customer')] });
    store.add({ name: 'morning routine', about: '', wordings: [], lines, params: [] });
    ctx.parts.library.library.search = async (q) => PAPERS.filter(([re]) => re.test(q)).map(([, n]) => ({ path: `/docs/${n}`, name: n, place: '', head: '', text: `About ${n}`, mtime: 0, covers: 0.9 }));
  }

  await talk.start();
  b.input.windows = [{ id: 2, title: 'Letter - Word', exe: 'winword', front: true }, { id: 3, title: 'Inbox - Google Chrome', exe: 'chrome', front: false }];
  b.list.add({ title: 'Milk' });
  if (options?.moved) {
    const { journal } = ctx.parts.undo.inside, job = journal.begin({ text: 'move the bills to a folder', how: 'job' });
    journal.step(job, { op: 'move', how: 'move', from: '/nowhere/bill.pdf', to: '/nowhere/Bills/bill.pdf' });
    journal.patch(job, { end: Date.now(), said: 'The bills are in a folder.', outcome: 'done' });
  }
  if (options?.busy) {
    b.script.push({ text: 'say On it.\n', ms: 60000 });
    talk.submit('format the letter nicely');
    await sleep(20);
  }

  // The others that a sentence can go to.
  const tap = (o, method, label, instead) => {
    const was = o[method].bind(o);
    o[method] = (...args) => {
      const said = typeof label === 'function' ? label(...args) : label;
      if (said) seen.push(said);
      return instead ? instead(...args) : was(...args);
    };
  };
  tap(talk, 'stopEverything', 'stop');
  tap(agent, 'answer', 'approval');
  tap(jobs, 'enqueue', 'in line');
  tap(jobs, 'aside', (_, o) => (o?.work ? 'web' : 'alongside'), () => ({ id: 'x', spent: {} }));
  tap(jobs, 'question', 'alongside', () => {});
  tap(agent, 'follow', (r) => (/by the skill/.test(r.how) ? 'skills' : 'again'), () => {});
  tap(b.studio, 'told', 'art');
  tap(talk, 'perform', (s) => ((seen.said = s.note || s.doing || s.kind), 'here'));
  tap(talk, 'answer', 'question', () => {});
  tap(talk, 'sky', 'quick', async () => true);
  tap(agent, 'send', 'agent', () => {});
  tap(talk, 'say', (_, told) => ((seen.said ??= told.answer), 'quick'));

  /** @returns { who, said }: the first that did something about it, and what he said or did */
  async function route(text, { spoken = true, wait = 0 } = {}) {
    seen.length = 0;
    seen.said = undefined;
    await talk.submit(text, { spoken });
    if (wait) await sleep(wait);
    return { who: seen[0] || 'nobody', all: [...seen], said: seen.said };
  }
  return { ...b, parts: ctx.parts, post, opened, route };
}

module.exports = { everyone, sleep };
