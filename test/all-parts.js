'use strict';
// Bob with every part that listens to what is said, as in the app: tasks, board, explanations,
// memory, undo, the browser of his own, skills, connections, documents, books and his name.
// Tells which of them a sentence goes to. What would leave this PC is only noted down.
require('./by-day'); // before anything else looks at the clock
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
  const b = await whole(t, options), { ctx, talk, agent } = b, seen = Object.assign([], { tried: [] });
  const name = (part, skill) => {
    const { match } = skill;
    skill.part = part;
    skill.match = function (...args) {
      const found = match.apply(this, args);
      if (!found || found.by) return found; // somebody else's, whom this one only asked
      return { ...found, by: part, run: async () => {
        seen.begun = part;
        const turn = seen.turn, was = b.captions.length, told = await (async () => found.run())().catch((e) => {
          if (turn === seen.turn) seen.tried.push(part); // what is only pretended here is too little for it
          throw e;
        });
        if (turn !== seen.turn) return told; // it took so long that the next sentence has been said
        if (told === null || told === undefined) seen.tried.push(part);
        if (told !== null) seen.push(part);
        if (told === true && b.captions.length > was) seen.said = b.captions.at(-1);
        else if (told?.answer) seen.said = told.answer;
        if (told?.given) seen.said = 'given';
        return told;
      } };
    };
    return skill;
  };
  const known = new Map([[8.7, 'widgets'], [9.5, 'music'], [10, 'tasks'], [19.5, 'jobs'], [20, 'jobs'], [30, 'books'], [50, 'board']]);
  for (const s of talk.skills) name({ MoneySkill: 'money', Later: 'music' }[s.constructor.name] || (s === b.widgets.inside.skill ? 'widgets' : s === b.music.skill ? 'music' : known.get(s.order ?? 50)) || `order ${s.order}`, s);
  const use = talk.use.bind(talk), opened = [], beside = new Map();
  let part = '';
  talk.use = (skill) => use(name(part, skill));
  Object.assign(ctx, {
    speaker: { on() {}, off() {}, rest() {}, say() {}, stop() {}, cut() {}, left: () => 0, talking: () => false, playing: () => false, mode: () => 'off' }, apps: b.agent.apps, uia: b.uia, files: options?.files || { ...b.files, roots: () => [] }, isWin: false, wake: async () => {}, rest() {}, toDip: (p) => p,
    shell: { trashItem: async () => {}, showItemInFolder() {}, openExternal: async () => {} },
    home: { page: (n, handlers, { of } = {}) => (options?.pages?.set(n, handlers), of && beside.set(n, of)), pages: () => [...(options?.pages?.keys() || [])].filter((n) => !beside.has(n)), tell() {}, open: (n) => opened.push(n), ask: async (p, n, d) => options?.pages?.get(p)?.[n]?.(d), window: () => options?.homeWindow?.() || null },
  });
  if (options?.pages) Object.assign(ctx.app, { getVersion: () => '3.8.0', getLocale: () => 'en-US', getLoginItemSettings: () => ({}), on() {} });
  ctx.pc = { power: async () => true, setDark: async () => true, ...options?.pc }; // never this very PC
  if (options?.pc?.getVolume) b.uia.sound = async (mic) => (mic ? null : options.pc.getVolume()); // the way trouble.js asks
  const { mixer, hardware } = require('./pretend-pc')();
  Object.assign(ctx, { mixer, hardware, electron: { powerSaveBlocker: { start: () => 1, stop() {} } } });
  // without: parts that a test puts in itself
  const add = (n, more) => !options?.without?.includes(n) && ((part = n), (ctx.parts[n] = require(`../src/main/parts/${n}`)(ctx, more) || {}));
  const { jobs } = talk;
  // In the order of the app, which goes by the names of the files.
  add('aides');
  add('around');
  add('unsaved');
  add('able');
  add('begun');
  add('hush');
  add('bar');
  add('browsers');
  add('called-off');
  add('company', { system: null });
  add('calendar');
  add('camera');
  add('captions');
  if (options?.carrySides) ctx.carrySides = options.carrySides; // a pretend source and target for “Carry over”
  add('carry-over');
  add('coach');
  add('compose');
  add('pc-doctor');
  add('trips');
  add('detective');
  add('compare-tabs');
  add('connections');
  add('drive');
  add('crew');
  add('craft');
  add('lacking');
  add('critic');
  add('producer');
  add('formulas');
  add('deck');
  add('desk');
  add('dictation');
  add('ears');
  add('easier');
  add('dinner');
  add('quick');
  add('quicker');
  add('times');
  add('paper');
  add('finish');
  add('footprint');
  add('evidence');
  add('documents');
  add('explain');
  add('features');
  add('forward');
  add('goals');
  add('guard');
  add('hand');
  add('handy');
  add('many');
  add('heard');
  add('in-front');
  add('holo');
  add('buildplan');
  add('last');
  add('lab');
  add('learn');
  add('just-now');
  add('awaiting');
  add('plainly');
  add('learned');
  add('lens');
  add('here');
  add('library');
  add('map');
  add('live-typing');
  add('manner');
  add('live', { fetch: options?.fetch });
  add('long');
  add('memory');
  add('marks');
  add('webtable');
  add('movies');
  add('browserlink');
  add('changes');
  add('manuscript');
  add('comments');
  add('doctor');
  add('programs');
  add('names');
  add('terms');
  add('notice', { make: null });
  add('numbers');
  add('ocr');
  add('office');
  add('photoshop');
  add('own');
  add('paperwork');
  add('pc');
  add('pdf');
  add('photos');
  add('placing');
  add('play');
  add('recall');
  add('refs');
  add('review');
  add('rewind');
  add('right-click');
  add('ring');
  add('rules');
  add('saved');
  add('scholar');
  add('self');
  add('sense');
  add('sheets');
  add('shelf');
  add('sidekick');
  add('signals');
  add('skills');
  add('slides');
  add('spaces');
  add('speech');
  add('study-guides');
  add('study');
  add('talk');
  add('tell');
  add('text');
  add('threads');
  add('toolkit');
  add('translation');
  add('trouble');
  add('tutorials');
  add('video');
  add('undo');
  add('untold');
  add('updates', options?.pages && { fetch: async () => { throw new Error('no network here'); } });
  add('visual');
  add('wake');
  add('web');
  add('workspace');
  add('writing');
  add('projects');
  add('proof');
  add('templates');
  add('collect');
  add('dates');
  add('zones');
  // A request containing a personal answer now has its own route before
  // ordinary conversation, separate from the registered skill.
  if (talk.paperwork) name('paperwork', talk.paperwork);
  // So do the shortcuts of Desktop tools, which open a page before its own part is asked.
  if (talk.desktopCommand) {
    const shortcut = name('desktop tools', { match: talk.desktopCommand });
    talk.desktopCommand = (...args) => shortcut.match(...args);
  }
  // With `pages` (a Map) the pages of his window are wanted too, see access.test.js.
  if (options?.pages) add('start'), add('privacy');
  talk.use = use;

  // What he knows, has and has been taught.
  const { vault, mail, calendars, skill: post } = ctx.parts.connections;
  if (!options?.bare) {
    const inbox = { id: 'm', kind: 'mail', name: 'Gmail', address: 'me@example.com' };
    const calendar = { id: 'c', kind: 'ical', name: 'Work' };
    vault.all.push(inbox, calendar);
    // Real listing results carry their account. Keep fixture data separate
    // per session and exercise the read-only calendar path on an edit.
    const mails = MAILS.map((m) => ({ ...m, account: inbox, to: [{ address: inbox.address }] }));
    Object.assign(mail, { list: async (q) => ({ mails: q?.folder === 'sent' ? [] : mails, failed: [] }), read: async () => mails[0] });
    const event = { n: 1, title: 'Standup', start: Date.now() + HOUR, end: Date.now() + 2 * HOUR, busy: true, account: { ...calendar, cal: { writable: false } } };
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
  if (options?.approval) {
    b.script.push({ text: 'confirm Send it?\nkey f5\n' });
    talk.submit('send the letter to Ana');
    await sleep(20);
  }

  if (options?.real) return { ...b, parts: ctx.parts, post, opened, beside }; // what he does is wanted here, and not only who takes it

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
  tap(talk.review, 'begin', 'review', () => {});
  tap(agent, 'answer', 'approval');
  tap(jobs, 'enqueue', 'in line');
  tap(jobs, 'aside', (_, o) => (o?.work ? 'web' : 'alongside'), () => ({ id: 'x', spent: {} }));
  tap(jobs, 'question', 'alongside', () => {});
  tap(talk.answers, 'put', 'question', () => ({ over: Promise.resolve() })); // answered beside a job
  tap(agent, 'follow', (r) => (/by the skill/.test(r.how) ? 'skills' : 'again'), () => {});
  tap(b.studio, 'told', 'art');
  tap(talk, 'perform', (s) => ((seen.said = s.note || s.doing || s.kind), 'here'));
  tap(talk, 'answer', 'question', () => {});
  tap(talk, 'sky', 'quick', async () => true);
  tap(agent, 'send', 'agent', () => {});
  tap(talk, 'say', (_, told) => ((seen.said ??= told.answer), 'quick'));

  /** @returns { who, said, tried, asks }: the first that did something about it, what he said or did, who had a go at it and passed it on, and what he waits for a yes to */
  async function route(text, { spoken = true, direct = null, wait = 0 } = {}) {
    seen.length = 0;
    seen.said = seen.begun = undefined;
    seen.turn = {};
    seen.tried = [];
    let over = false;
    const was = agent.approval, done = talk.submit(text, { spoken, direct, during: was }).finally(() => (over = true));
    // What asks for a yes first is not over before there is one. What he does himself, as to open a program, is always over some time, on a slow PC later.
    for (const from = Date.now(); !over && !(agent.approval && agent.approval !== was) && Date.now() - from < (seen[0] === 'here' ? 30000 : 4000);) await Promise.race([done, sleep(4)]);
    if (wait) await sleep(wait);
    return { who: seen[0] || (over ? '' : seen.begun) || 'nobody', all: [...seen], said: seen.said, tried: seen.tried, asks: agent.approval && agent.approval !== was ? agent.approval.question || agent.approval.text || true : '' };
  }
  return { ...b, parts: ctx.parts, post, opened, beside, route };
}

module.exports = { everyone, sleep };
