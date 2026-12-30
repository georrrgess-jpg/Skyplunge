'use strict';
// "Work through comments": one document at a time, read in a thread of its own. Every yes is kept on the page until the
// copy is written; the document itself is never changed, and nothing of it is kept.
const path = require('node:path');
const { voice, page, ask } = require('../daily/common');
const { responseCost } = require('../openai');
const { legible } = require('../outside');
const { Room } = require('../doctor/room');
const { local, bytes, current, save, plainly } = require('../doctor/source');
const { example } = require('../comments/example');
const { address, arrived } = require('../comments/google');
const { SORT, ONE } = require('../comments/sort');
const { command } = require('../comments/voice');

const RULES = { kinds: ['docx', 'pdf'], most: 60, wrong: (kind) => (/^(?:doc|rtf|odt|dotx?|docm)$/.test(kind) ? `I can’t read .${kind} files. Save it as .docx first.` : 'Choose a Word document (.docx) or a PDF.') };
const MANY = 90; // conversations in one request

module.exports = (ctx) => {
  const { home, talk, settings, agent, parts } = ctx;
  const electron = () => ctx.electron || require('electron'), office = () => parts.office?.inside?.office;
  let source = null, room = null, session = null, work = null, given = null, wish = null, saved = '', author = 'Bob', generation = settings.keyGeneration;
  const tell = (text) => talk.emit('local-caption', { kind: 'say', text }), aloud = (s) => talk.emit('local-caption', { kind: 'say', text: legible(s), read: true });
  const progress = (text) => home.tell('comments', { progress: text });
  const clear = () => { room?.close(); source = room = session = null; saved = ''; };
  function stop() { work?.abort(); work = null; }
  function dispose() { stop(); clear(); wish = null; }
  const view = () => ({ file: source && { name: source.name, example: !!source.example, google: !!source.google }, session, cloud: !!settings.key?.(), word: !!office()?.can('word'), given: !!given, wish, author });
  const keep = (got) => { session = got.view || got; return got; };

  const exclusive = (fn) => async (data, check) => {
    if (work) throw Error('Let me finish this first, or stop it.');
    const task = work = new AbortController();
    const valid = (focus = false) => {
      task.signal.throwIfAborted();
      check(focus);
      if (settings.keyGeneration !== generation) throw Error('Open this page again for the current account.');
    };
    try {
      valid(true);
      const value = await fn(data || {}, valid, task.signal);
      valid();
      return value;
    } catch (err) { throw plainly(err, task.signal.aborted); } finally { if (work === task) work = null; }
  };
  const need = () => { if (!room || room.over) throw Error('Open the document again.'); return room; };
  async function open(next, valid, signal) {
    clear();
    progress('Reading the comments…');
    const data = await bytes(next, signal), own = new Room({ data, kind: next.kind, file: next.name, script: path.join(__dirname, '../comments/worker.js'), what: 'document' });
    try {
      const got = await own.ask('open', {}, { signal });
      valid();
      source = next;
      room = own;
      session = next.answer ? (await own.ask('sort', { answer: next.answer }, { signal })).view : got;
      if (next.file) parts.documents?.used?.({ tool: 'comments', name: next.name, files: [next.file] });
      return view();
    } catch (e) { own.close(); throw e; }
  }
  /** The document that is open in Word, as it was saved last. */
  async function live(signal) {
    const o = office();
    if (!o?.can('word')) throw Error('I see no open document in Word. Choose the file instead.');
    const now = await o.ask('word', 'state', {}, { signal });
    if (!/^(?:[a-z]:[\\/]|\/)/i.test(now.full || '')) throw Error(now.folder ? 'This document lies in the cloud. Save a copy on this PC, then choose that one.' : 'Save the document in Word first, then I can read it.');
    if (now.saved === false) throw Error('There are changes in Word that are not saved yet. Save them first, so that I read the newest text.');
    return local(now.full, RULES, signal);
  }
  async function packet(only, extra, signal) {
    const { payload, left } = await need().ask('packet', { style: parts.writing?.options?.().style || '', only, extra }, { signal });
    return { payload, left };
  }
  function budget(text, out) {
    const { model, tier } = agent.thrift.pick({ asked: '', stuck: 0 });
    try { return responseCost(model, { input_tokens: Math.ceil(Buffer.byteLength(text) / 3.5), output_tokens: out }, tier); } catch { return 0; }
  }
  const length = (n) => Math.min(16000, 900 + n * 190); // words for the answer
  function mustKey() { if (!settings.key?.()) throw Error('Add your OpenAI key in Settings for that. You can still use your own words.'); }
  /** One request, and an answer that is no JSON is none. */
  async function model(rules, payload, signal, most) {
    let cost = 0, answer = null;
    try { answer = await ask(ctx, rules, payload, signal, most, (usd) => { cost += usd; }); } catch (e) { signal.throwIfAborted(); if (!(e instanceof SyntaxError)) throw e; }
    return { answer, cost };
  }

  const visit = page(ctx, 'comments', {
    view: () => view(),
    stop,
    reset() { dispose(); return view(); },
    given: exclusive(async (_, valid, signal) => { const file = given; given = null; return file ? open(await local(file, RULES, signal), valid, signal) : view(); }),
    sample: exclusive((_, valid, signal) => open(example(), valid, signal)),
    live: exclusive(async (_, valid, signal) => open(await live(signal), valid, signal)),
    google: exclusive(async ({ link }, valid, signal) => {
      const url = address(link);
      if (!url) throw Error('Paste the address of a Google document. It begins with docs.google.com/document.');
      const dir = ctx.app.getPath('downloads'), since = Date.now();
      progress('Google is handing the document out as a Word file…');
      if (!await agent.browserOpen?.(url)) await electron().shell.openExternal(url);
      const file = await arrived(dir, since, signal);
      return open({ ...await local(file, RULES, signal), google: true }, valid, signal);
    }),
    preview: exclusive(async (_, valid, signal) => {
      mustKey();
      const { payload, left } = await packet(null, null, signal), n = Math.min(MANY, payload.groups.length);
      if (!n) throw Error('There is nothing here that I could send.');
      return { groups: payload.groups.slice(0, MANY).map((g) => ({ passage: g.passage.join(' … '), says: g.comments.map((c) => c.says) })), left: left.length, more: payload.groups.length - n, price: budget(SORT + JSON.stringify(payload), 150 * n + 400) };
    }),
    sort: exclusive(async (_, valid, signal) => {
      mustKey();
      const { payload } = await packet(null, null, signal);
      payload.groups = payload.groups.slice(0, MANY);
      const { answer, cost } = await model(SORT, payload, signal, length(payload.groups.length));
      const got = await need().ask('sort', { answer }, { signal });
      if (!got.n) throw Error('No sorting came back that fits the comments. What I found myself is still here.');
      keep(got);
      return { ...view(), sorted: got.n, cost };
    }),
    decide: exclusive(async (data, valid, signal) => { keep(await need().ask('decide', data, { signal })); return view(); }),
    all: exclusive(async ({ ids }, valid, signal) => { const got = keep(await need().ask('all', { ids }, { signal })); return { ...view(), done: got.done }; }),
    back: exclusive(async ({ ids }, valid, signal) => { keep(await need().ask('back', { ids }, { signal })); return view(); }),
    /** Another version, or one that follows from what the person has answered. */
    other: exclusive(async ({ id, answer, now }, valid, signal) => {
      mustKey();
      const said = String(answer || '').trim().slice(0, 1500), { payload } = await packet(id, said ? { answer: said } : { not: (Array.isArray(now) ? now : []).map((s) => String(s).slice(0, 1600)) }, signal);
      if (!payload.groups.length) throw Error('There is something in this passage that looks like a password or a number to keep private. I don’t send that. Use your own words here.');
      const got = await model(ONE, payload, signal, 1600), next = got.answer && await need().ask('version', { id, answer: got.answer, said }, { signal });
      if (!next) throw Error('No version came back that keeps to the passage. Use your own words, or try once more.');
      session = next;
      return { ...view(), cost: got.cost };
    }),
    text: exclusive((data, valid, signal) => need().ask('text', data, { signal })),
    save: exclusive(async ({ name }, valid, signal) => {
      author = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || 'Bob';
      if (source.file) await current(source, signal);
      const got = await need().ask('save', { author }, { signal }), about = path.parse(source.name);
      const { canceled, filePath } = await electron().dialog.showSaveDialog(home.window(), { title: 'Save the reviewed copy', defaultPath: path.join(source.folder || '', `${about.name} - answered.docx`), filters: [{ name: 'Word document', extensions: ['docx'] }] });
      valid();
      if (canceled || !filePath) return null;
      const done = await save(source, /\.docx$/i.test(filePath) ? filePath : `${filePath}.docx`, Buffer.from(got.bytes), { signal, check: valid });
      saved = done.file;
      return { name: path.basename(done.file), changes: got.changes, replies: got.replies, resolved: got.resolved, open: got.open };
    }),
    show() { if (!saved) throw Error('Save the copy first.'); electron().shell.showItemInFolder(saved); return true; },
    wish({ done }) { const w = wish; wish = null; if (done && w && session) aloud(summary()); return w; },
  }, dispose);
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  function summary() {
    const { list, settled } = session, n = list.reduce((k, d) => k + d.threads.length, 0), small = session.small.length, ask = list.filter((d) => d.kind === 'question').length;
    if (!n) return settled.length ? `All ${count(settled.length, 'comment')} in here ${settled.length === 1 ? 'is' : 'are'} resolved already.` : 'I found no comments in this document.';
    return `There ${n === 1 ? 'is' : 'are'} ${count(n, 'open comment')}.${small ? ` ${small} of them ${small === 1 ? 'is' : 'are'} clear and small.` : ''}${ask ? ` ${ask} ${ask === 1 ? 'is a question' : 'are questions'} to you.` : ''}`;
  }
  function still() {
    const open = session.list.filter((d) => d.state !== 'yes' && d.kind !== 'praise');
    if (!open.length) return 'Nothing is open anymore. Save the copy, and you’re through.';
    const t = open[0].threads[0];
    return `${open.length === 1 ? 'One is' : `${open.length} are`} still open. ${open.length === 1 ? 'It is' : 'The first is'} from ${t.who}: ${t.text.slice(0, 160)}`;
  }

  voice(talk, 'comments', { order: 7.151, brief: 'go through the comments in a document', match(text, info = {}) {
    if (info.practice) return;
    const active = visit.active() && !!session, front = office()?.front?.() === 'word', intent = command(text, { page: active, front });
    if (!intent) return;
    return { care: 'certain', run() {
      if (!['typed', 'spoken'].includes(info.direct) || info.wasAsked || agent.approval || talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready to go through the comments.');
        return true;
      }
      if (active && !(front && intent.action === 'work')) {
        home.open();
        if (intent.action === 'still') aloud(still()); else if (intent.action === 'open' || intent.action === 'work') aloud(summary()); else home.tell('comments', { intent });
        return true;
      }
      if (work) { tell('I’m still busy with the last document.'); return true; }
      if (intent.action === 'open') { home.open('comments'); return true; }
      wish = { ...intent, live: !!office()?.can('word') };
      if (!wish.live) tell('Choose the document, and I’ll go through its comments.');
      if (visit.active()) { home.open(); home.tell('comments', { wish: true }); } else home.open('comments');
      return true;
    } };
  } });
  function expire() {
    if (visit.active()) home.tell('comments', { expired: true });
    visit.close();
    generation = settings.keyGeneration;
  }
  talk.on('stopped', stop);
  talk.on('account-changed', expire);
  ctx.onSettings?.(() => { if (generation !== settings.keyGeneration) expire(); });
  return { give(files) { given = files[0]; } };
};
