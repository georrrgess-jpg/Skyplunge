'use strict';
// The private visit owns both source handles, the ordered comparison and one
// optional explanation request. None of them goes into history or saved state.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { voice, page } = require('../daily/common');
const { legible } = require('../outside');
const { local, read, current, run, extensions } = require('../changes/read');
const { folders, threads, attachments, describe } = require('../changes/earlier');
const { prepare, available, explain } = require('../changes/explain');
const { save, draft } = require('../changes/output');
const { example } = require('../changes/example');

const ordinals = 'first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ');
function command(s) {
  const words = s.toLowerCase().trim().replace(/^(?:(?:hey )?bob[ ,]+)?(?:please )?/, '').replace(/(?:,? please)?[.?!]*$/, '');
  if (/^(?:(?:open|show me|show) )?(?:what did they change|what changed (?:in|between) (?:these|the) (?:files|versions|documents)|compare (?:these |the |my )?(?:two )?(?:versions|revisions)(?: of (?:a|the|this|my) (?:text|document|contract|file))?|compare (?:two|these two) (?:documents|files)|document comparison)$/.test(words)) return { action: 'open' };
  if (/^(?:write to them about (?:it|this|the changes)|draft (?:a |an )?(?:mail|email|reply) about (?:this|the changes))$/.test(words)) return { action: 'draft' };
  if (/^find (?:the |an )?(?:earlier|previous) version(?: in my folders)?$/.test(words)) return { action: 'folders' };
  if (/^(?:find|use|compare with) (?:the )?last attachment in (?:that|this|the) (?:e?mail )?thread$/.test(words)) return { action: 'threads' };
  const match = /^accept all(?: (?:the )?changes)? (?:but|except)(?: for)?(?: the)? (?:change (?:number )?)?(\w+)(?: change| one)?$/.exec(words);
  if (match) {
    const n = /^\d{1,5}(?:st|nd|rd|th)?$/.test(match[1]) ? parseInt(match[1], 10) : ordinals.indexOf(match[1]) + 1;
    if (n) return { action: 'save', n };
  }
}

module.exports = (ctx) => {
  const { home, talk, settings, agent, parts } = ctx;
  const dialog = () => (ctx.electron || require('electron')).dialog;
  let sources = [null, null], session, work, ticket, generation = settings.keyGeneration;
  let options = new Map(), messages = new Map(), given = null;
  const tell = (text) => talk.emit('local-caption', { kind: 'say', text });
  const progress = (text) => home.tell('changes', { progress: text });
  function clear() {
    sources = [null, null];
    session = ticket = null;
    options.clear();
    messages.clear();
  }
  function stop() {
    work?.abort();
    work = ticket = null;
  }
  function dispose() { stop(); clear(); }
  function view() {
    return { files: sources.map((s) => s && describe(s)), cloud: !!settings.key?.(),
      library: !!parts.library?.library && settings.get?.('fileSearch') !== false,
      mail: !!parts.connections?.mail?.all?.size };
  }
  function choose(pair) {
    clear();
    sources = pair;
    return view();
  }
  /** What the door of Documents handed over, or the ready example: the older of two on the left. */
  async function take(signal) {
    const files = given;
    given = null;
    const list = await Promise.all(files.map((file) => local(file, signal)));
    // One file alone is taken for the new one. When a side is waiting for its file already, it goes there.
    const free = list.length === 1 && sources.filter(Boolean).length === 1 ? sources.indexOf(null) : -1;
    if (free >= 0) list.splice(free ? 0 : 1, 0, sources[1 - free]);
    if (list.length === 1) return choose([null, list[0]]);
    if (list[0].stamp === list[1].stamp) throw Error('That is the same file twice. Choose two different ones.');
    return { ...choose(free < 0 ? list.sort((a, b) => a.time - b.time) : list), begin: true };
  }
  const exclusive = (fn) => async (data, check) => {
    if (work) throw Error('Let me finish this first, or stop it.');
    const task = work = new AbortController();
    const valid = (focus = false) => {
      task.signal.throwIfAborted();
      check(focus);
      if (settings.keyGeneration !== generation) throw Error('Reopen this page for the current account.');
    };
    try {
      valid(true);
      const value = await fn(data || {}, valid, task.signal);
      valid();
      return value;
    } catch (err) {
      if (task.signal.aborted) throw Error('Stopped. Your files are as they were.');
      if (err.code && /^E[A-Z]+$/.test(err.code)) throw Error('I can’t open that file. Close it in other programs, or choose a copy on this PC.');
      throw err;
    } finally {
      if (work === task) work = null;
    }
  };
  function newer() {
    if (!sources[1]) throw Error('Choose the newer file first.');
    return sources[1];
  }
  function review(id) {
    if (!session || session.id !== id) throw Error('Compare the two versions again.');
    return session;
  }
  function choices(list) {
    options = new Map(list.map((item) => [randomUUID(), item]));
    return [...options].map(([id, item]) => ({ id, ...describe(item) }));
  }
  const visit = page(ctx, 'changes', {
    view: () => ({ ...view(), given: !!given }),
    stop,
    given: exclusive((_, check, signal) => (given ? take(signal) : view())),
    sample: exclusive(() => choose(example())),
    reset() { dispose(); return view(); },
    choose: exclusive(async ({ side }, check, signal) => {
      const both = side === 'both';
      if (!both && ![0, 1].includes(side)) throw Error('Choose a version.');
      const { canceled, filePaths } = await dialog().showOpenDialog(home.window(), {
        title: both ? 'Choose two versions' : side ? 'Choose the newer version' : 'Choose the earlier version',
        properties: both ? ['openFile', 'multiSelections'] : ['openFile'],
        filters: [{ name: 'Documents, scans and spreadsheets', extensions }],
      });
      check();
      if (canceled) return null;
      if (filePaths?.length !== (both ? 2 : 1)) throw Error('Choose ' + (both ? 'exactly two files.' : 'one version.'));
      const files = await Promise.all(filePaths.map((file) => local(file, signal)));
      check();
      const pair = both ? files.sort((a, b) => a.time - b.time) : sources.with(side, files[0]);
      if (pair[0] && pair[1] && pair[0].stamp === pair[1].stamp) throw Error('That is the same file twice. Choose two different ones.');
      return choose(pair);
    }),
    swap: exclusive(() => choose([...sources].reverse())),
    folders: exclusive(async (_, check, signal) => {
      const list = await folders(ctx, newer(), signal);
      check(true);
      return choices(list);
    }),
    threads: exclusive(() => {
      newer();
      messages = threads(parts.connections?.mail);
      return [...messages].map(([id, m]) => ({ id, name: legible(m.subject || 'No subject').slice(0, 150), time: m.date, number: m.n }));
    }),
    attachments: exclusive(async ({ id }, check, signal) => {
      try {
        const list = await attachments(parts.connections?.mail, messages.get(id), newer().time, signal, () => check(true));
        check(true);
        return choices(list);
      } catch { throw Error('I couldn’t look into this conversation. Try another one, or save the attachment and choose it here.'); }
    }),
    select: exclusive(async ({ id }, check, signal) => {
      let item = options.get(id);
      if (!item) throw Error('Find the earlier version again.');
      if (item.retrieve) {
        try {
          const data = await item.retrieve(signal, () => check(true));
          item = { name: item.name, time: item.time, folder: item.folder, kind: item.kind, data };
        } catch { throw Error('I couldn’t read that attachment. Try a saved copy instead.'); }
      }
      await current(item, signal);
      check(true);
      return choose([item, newer()]);
    }),
    compare: exclusive(async ({ key, id }, check, signal) => {
      if (sources.some((s) => !s)) throw Error('Choose both versions first.');
      const pair = sources, docs = [];
      if (key != null) {
        const old = review(id);
        if (!old.result.keys?.includes(key)) throw Error('Choose a listed row key.');
        docs.push(...old.docs);
      } else {
        for (const [i, source] of pair.entries()) {
          progress(i ? 'Reading the newer file…' : 'Reading the earlier file…');
          docs.push(await read(source, { signal, reader: parts.ocr?.reader, progress }));
          check();
        }
      }
      progress('Matching the two versions…');
      const original = ['docx', 'txt'].includes(pair[0].kind) && pair[0].file;
      if (original) await current(pair[0], signal);
      const result = await run({ before: docs[0], after: docs[1], key, original }, signal);
      for (const source of pair) await current(source, signal);
      check();
      ticket = null;
      session = { id: randomUUID(), sources: pair, docs: result.keys && docs, hash: docs[0].hash, result, tracked: result.tracked, used: false };
      if (pair.every((s) => s.file)) parts.documents?.used?.({ tool: 'changes', name: pair[0].name + ' and ' + pair[1].name, files: pair.map((s) => s.file) });
      return { id: session.id, ...result };
    }),
    preview: exclusive(({ id }) => {
      const s = review(id);
      if (s.used) throw Error('I have explained these already.');
      const prepared = prepare(ctx, s.result);
      available(ctx, prepared);
      ticket = { ...prepared, token: randomUUID(), until: Date.now() + 120000 };
      return { token: ticket.token, shown: ticket.shown, budget: ticket.budget };
    }),
    explain: exclusive(async ({ id, token }, check, signal) => {
      const s = review(id), ready = ticket;
      if (s.used || !ready || ready.token !== token || ready.until <= Date.now()) throw Error('Look at the passages once more before you send them.');
      available(ctx, ready);
      for (const source of sources) await current(source, signal);
      check(true);
      s.used = true;
      ticket = null;
      try { return await explain(ctx, ready, signal, check); }
      catch { throw Error('No explanation came back that fits the text. All the changes are still here.'); }
    }),
    draft: exclusive(({ id, omit }) => draft(review(id).result, omit)),
    save: exclusive(async ({ id, omit, tracked }, check, signal) => {
      const s = review(id);
      if (!s.result.changes.length || (tracked && !s.tracked)) throw Error('Look at the changes first, then choose the kind of copy.');
      const { canceled, filePath } = await dialog().showSaveDialog(home.window(), {
        title: 'Save a new copy with your decisions', defaultPath: path.parse(newer().name).name + ' - compared.docx',
        filters: [{ name: 'Word document', extensions: ['docx'] }],
      });
      check();
      if (!filePath || canceled) return null;
      const target = /\.docx$/i.test(filePath) ? filePath : filePath + '.docx';
      const saved = await save(s, target, { tracked: tracked === true, omit, check, signal });
      return { name: path.basename(saved.file), reused: saved.reused };
    }),
  }, dispose);
  voice(talk, 'changes', { order: 7.113, match(text, info = {}) {
    if (info.practice) return;
    const intent = command(text);
    if (!intent) return;
    const shown = session, pair = sources;
    return { care: 'certain', run() {
      if (!['typed', 'spoken'].includes(info.direct) || info.wasAsked || agent.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready to compare the files.');
        return true;
      }
      if (intent.action === 'open') {
        if (visit.active()) home.open();
        else home.open('changes');
      } else if (work || !visit.active() || !home.window().isFocused() || !home.window().isVisible() ||
          shown !== session || sources !== pair) tell('Bring the comparison to the front first.');
      else if (['draft', 'save'].includes(intent.action) && !shown?.result.changes.length) tell('Compare two different versions first.');
      else if (intent.n && !shown.result.changes[intent.n - 1]) tell('There’s no change with that number.');
      else home.tell('changes', { intent, id: shown?.id });
      return true;
    } };
  } });
  function expire() {
    if (visit.active()) home.tell('changes', { expired: true });
    visit.close();
    generation = settings.keyGeneration;
  }
  talk.on('stopped', stop);
  talk.on('account-changed', expire);
  ctx.onSettings?.(() => { if (generation !== settings.keyGeneration) expire(); });
  return { give(files) { given = files.slice(0, 2); } };
};
