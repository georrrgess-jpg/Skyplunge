'use strict';
// The idle part owns only its phrases and a private page. The workbook reader,
// SQLite and the query worker exist only while the user has a selection open.
const { page, voice, ask } = require('../daily/common');
const { randomUUID } = require('node:crypto');
const NAME = 'detective';
const input = (s) => {
  if (typeof s !== 'string' || !s.trim() || s.length > 400 || /[\p{Cc}\p{Cf}]/u.test(s)) throw Error('Use one short question, up to 400 characters.');
  return s.trim();
};

module.exports = (ctx, deps = {}) => {
  const { settings, talk, home, agent } = ctx;
  let store, work, room, info, answer, pending, recipe, timer, preview, generation = settings.keyGeneration;
  const questions = () => require('../detective/questions');
  const saved = () => store ||= require('../detective/saved').saved(ctx);
  const stop = () => work?.abort();
  const release = () => {
    clearTimeout(timer);
    room?.close();
    room = info = answer = recipe = preview = null;
  };
  function dispose() { stop(); release(); }
  function checkAccount() {
    if (generation !== settings.keyGeneration || talk.fromPreviousAccount?.() || agent.assistPrivate?.()) throw Error('Open Number Detective again for the active account.');
  }
  function rest() {
    clearTimeout(timer);
    if (room && !work) {
      timer = setTimeout(() => {
        release();
        if (visit.active()) home.tell(NAME, { idle: true });
      }, deps.idle ?? 300000);
      timer.unref?.();
    }
  }
  function view() {
    checkAccount();
    const next = pending?.until > Date.now() ? pending.text : '';
    pending = null;
    return {
      report: info?.report, answer, question: recipe?.question || '', saved: saved().list(true), cloud: !!settings.key?.(),
      suggestions: info ? questions().suggestions(info.report) : [], wish: next,
    };
  }
  const exclusive = (fn) => async (data, check) => {
    if (work) throw Error('Wait for the current question, or stop it first.');
    const task = work = new AbortController(), { signal } = task;
    const valid = (focus) => { signal.throwIfAborted(); check(focus); checkAccount(); };
    clearTimeout(timer);
    try {
      valid(true);
      const result = await fn(data || {}, signal, valid);
      valid();
      return result || view();
    } catch (e) {
      if (signal.aborted) throw Error('Stopped. Your files are unchanged.');
      if (/^E[A-Z]+$/.test(e.code || '')) throw Error('I couldn’t open the selected files. Choose a local copy you can read.');
      throw e;
    } finally {
      if (work === task) {
        work = null;
        if (room?.closed) {
          release();
          if (visit.active()) home.tell(NAME, { closed: true });
        }
        rest();
      }
    }
  };
  function ready() {
    if (!info || !room || room.closed) throw Error('Choose the files to analyze first.');
  }
  async function run(question, plan, signal, valid, cost = 0) {
    ready();
    const result = await room.ask({ plan }, signal);
    valid();
    recipe = { plan, schema: info.schema, question };
    answer = { ...result, cost };
    preview = null;
  }

  const visit = page(ctx, NAME, {
    view, stop, active: rest,
    reset() { dispose(); return view(); },
    open: exclusive(async (data, signal, valid) => {
      const read = require('../detective/read');
      const files = data.sample ? read.sample() : await read.chosen(ctx, data, signal);
      valid();
      if (!files) return;
      release();
      const candidate = new (require('../detective/room').Room)(files);
      try {
        const data = await candidate.ask({ open: true }, signal);
        valid();
        info = data;
        room = candidate;
      } catch (e) { candidate.close(); throw e; }
    }),
    ask: exclusive(async ({ text, model }, signal, valid) => {
      ready();
      const question = input(text);
      preview = null;
      const next = !model && questions().local(info.report, question, recipe?.plan);
      if (next) {
        const refined = recipe && /^(?:only|without|exclude|in |for |just |by |group by|clear |remove |break down by)/i.test(question);
        const title = refined ? (recipe.question + ' · ' + question).slice(-400) : question;
        await run(title, next, signal, valid);
        return;
      }
      if (!settings.key?.()) throw Error('Try a suggested question or add an OpenAI key in Settings for other wording.');
      const { body, tokens, held, glue } = questions().packet(info.report, question);
      preview = { id: randomUUID(), question, body, tokens, glue };
      return { preview: { id: preview.id, body, held } };
    }),
    confirm: exclusive(async ({ id }, signal, valid) => {
      ready();
      if (!preview || preview.id !== id) throw Error('Review the request again before sending.');
      const candidate = preview;
      preview = null;
      valid(true);
      let cost = 0, response;
      try {
        response = await (deps.ask || ask)(ctx, questions().instructions, candidate.body, signal, 800, (amount) => { cost += amount; });
      } catch (e) {
        if (e instanceof SyntaxError) throw Error('The answer was not a query I could check. Try a suggested question.');
        throw e;
      }
      valid(true);
      await run(candidate.question, questions().unpack(response, candidate.tokens, info.report, candidate.glue), signal, valid, cost);
    }),
    cancel() { preview = null; },
    save: exclusive(async (_, signal, valid) => {
      ready();
      if (!recipe) throw Error('Ask a question before saving it.');
      valid(true);
      saved().put(recipe);
    }),
    repeat: exclusive(async ({ id }, signal, valid) => {
      ready();
      const x = saved().read(id);
      if (x.schema !== info.schema) throw Error('The headings, units or kinds have changed. Check the new columns and ask again.');
      await run(x.question, x.plan, signal, valid);
    }),
    remove: exclusive(async ({ id }, signal, valid) => { valid(true); saved().drop(id); }),
  }, dispose);

  const focused = () => visit.active() && home.window().isVisible() && home.window().isFocused();
  voice(talk, NAME, { order: 7.13, brief: 'ask about numbers in CSV and Excel files', match(text, info = {}) {
    if (info.practice) return;
    const s = text.trim().replace(/^(?:(?:hey )?bob[, ]+)?(?:please )?/i, '').replace(/[.?!]$/, '');
    const start = /^(?:(?:open|show|start|ask|run) (?:me )?(?:the )?)?number detective(?:[, ]+(.+))?$/i.exec(s);
    const open = !!start || /^(?:analy[sz]e|explore|ask about) (?:my |these |the )?(?:numbers|csv files|excel files|spreadsheets)$/i.test(s);
    if (!open && !(focused() && recipe && /^(?:only \d{4}|without returns?|clear filters|by (?:month|year|day)|save (?:this|the) question)$/i.test(s))) return;
    const target = recipe;
    return { care: 'certain', run() {
      if (!['spoken', 'typed'].includes(info.direct) || info.wasAsked || info.running || agent.approval || agent.running ||
          talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.() || talk.fromPreviousAccount?.()) return true;
      if (!open && (!focused() || target !== recipe)) return true;
      const text = open ? start?.[1] || '' : s;
      if (visit.active()) {
        if (open) home.open();
        if (text) home.tell(NAME, { wish: text });
      } else if (open) {
        pending = { text, until: Date.now() + 12000 };
        home.open(NAME);
      }
      return true;
    } };
  } });
  function expire() {
    if (visit.active()) home.tell(NAME, { expired: true });
    pending = null;
    visit.close();
    generation = settings.keyGeneration;
    store = null;
  }
  talk.on('stopped', stop);
  talk.on('account-changed', expire);
  ctx.onSettings?.(() => { if (generation !== settings.keyGeneration) expire(); });
  return {
    list: () => saved().list(),
    drop(id) { saved().drop(id); if (visit.active()) home.tell(NAME, { refresh: true }); },
  };
};
