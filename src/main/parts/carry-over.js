'use strict';
// Carry over: "put this invoice into my expenses sheet". What stands in one place goes into another: found on this PC, shown as
// one card with where each value comes from, written after one yes and read back. This part joins the engine (../carry-over) to
// what is said, to the bar and to the page. Values stay in the engine and on the card: none is spoken, and none gets into an
// answer, a job, the history or what the model is told.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { record, page, voice } = require('../daily/common');
const { understand, choose, source, target, retry } = require('../carry-over/phrases');
const follow = require('../carry-over/follow');
const { answer: answers, elsewhere } = require('../carry-over/answers');
const { classifyAnswer } = require('../risk');
const S = require('../carry-over/said');

const AGAIN_MS = 5 * 60e3; // and so long "it's open now" is about what he could not find
const NEAR_MS = 3 * 60e3;  // so long a card without an open question is what "put them in" and "the date is the fifth" are about
const SOON_MS = 400;       // the page waits this long for what comes next; what takes longer is told to it
const START_MS = process.env.BOB_TEST ? 50 : 5000;
const ACTS = ['set', 'pick', 'order', 'clear', 'swap', 'row', 'twin', 'sign', 'over', 'why', 'show'], HOWS = { twin: ['add', 'update', 'leave'], sign: ['plus', 'minus'] };
const SHEETS = ['xlsx', 'xlsm', 'csv', 'tsv'], PAPERS = ['pdf', 'docx', ...SHEETS, 'txt', 'md', 'eml', 'png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp'];
const oops = (text) => Object.assign(Error(text), { short: true });
const delay = (ms) => new Promise((r) => { setTimeout(r, ms); });
const word = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');

/** What a press on the bar or the page asks for, checked like any other input. */
function pressed(c) {
  if (!c || typeof c !== 'object' || typeof c.act !== 'string') return null;
  const [act, how = ''] = c.act.split(':');
  if (!ACTS.includes(act) || (how && !HOWS[act]?.includes(how))) return null;
  const out = { act: c.act };
  for (const k of ['key', 'id', 'a', 'b', 'order', 'how']) if (typeof c[k] === 'string') out[k] = c[k].slice(0, 80);
  if (typeof c.text === 'string') out.text = c.text.slice(0, 500);
  if (Number.isInteger(c.n)) out.n = c.n;
  for (const k of ['on', 'yes']) if (typeof c[k] === 'boolean') out[k] = c[k];
  if (Number.isInteger(c.at) || typeof c.at === 'string') out.at = typeof c.at === 'string' ? c.at.slice(0, 80) : c.at;
  return out;
}

module.exports = (ctx) => {
  const { talk, agent, home } = ctx, bar = () => ctx.windows?.().island, electron = () => ctx.electron || require('electron');
  let made = null, job = null, working = null, last = { at: 0 }, instead = null, gathered = null, silent = 0, missed = null, step = '', forgotten = null, folders = new Map();

  // --- the two sides ---------------------------------------------------------------------------------------------------
  /** They are read when they are first needed. `carrySides` is for tests: a pretend source and target. */
  const side = (name, keys, about = {}) => {
    let real = null;
    const get = () => (real ||= ctx.carrySides?.[name] || (name === 'from' ? require('../carry-over/from') : require('../carry-over/to'))(ctx));
    return Object.fromEntries(keys.map((key) => [key, async (...args) => (about[key] ? about[key](get(), ...args) : get()[key](...args))]));
  };
  /** The state of the bar, but only while nothing else of his is under way. */
  const doing = (text) => { if (talk.active && !agent.running && !agent.approval && !made?.batch?.running && !silent) talk.setState('thinking', text); };
  const rest = () => { if (talk.active && !agent.running && !agent.approval && !talk.busy) talk.setState('ready'); };
  const from = side('from', ['find', 'read', 'files', 'fresh'], {
    read: (real, ref, how = {}) => real.read(ref, { ...how, step: (text) => { if (made?.batch?.running || step === text) return; step = word(text); tell(); } }),
  });
  const to = side('to', ['find', 'open', 'write', 'show', 'has', 'takeOut'], {
    write: (real, ...args) => { doing('Putting it in'); return real.write(...args); },
  });

  /** Made a little after the start, or when it is first needed: until then nothing can wait and nothing is open. */
  function engine() {
    if (made) return made;
    const { Engine } = require('../carry-over/engine');
    made = new Engine({ ctx, from, to, record: (id) => record(ctx, id), follow: heard, question: S.question, ...ctx.carrySides?.more });
    made.on('change', () => {
      const b = made?.batch;
      if (job && b?.running) { const v = b.view(); job.detail = `${v.done} of ${v.total}`; job.tally = { n: v.done, of: v.total }; talk.jobs.show?.(); }
      tell();
    });
    made.on('card', (card) => ctx.send(bar(), 'carry', card));
    made.on('said', (out) => comment(out));
    // Said while a batch was running: it is its turn now.
    made.on('later', (wish) => { const at = moment(); many(wish).then((out) => utter(out, wish, at)).catch((e) => console.error('Carry over:', e.message)); });
    return made;
  }

  // --- what is said -----------------------------------------------------------------------------------------------------
  const moment = () => ({ request: talk.request, epoch: talk.epoch, stops });
  /** @returns what the caller hands on as his answer; where they have said something else since, he says it by himself */
  function utter(out, wish, at) {
    const got = S.said(out, { from: wish?.from?.kind === 'mail' ? 'mail' : wish?.from?.what || '' });
    // "Something else" leaves the card on the page, and a stop has had its word already.
    if (out.code === 'asked' || (out.code === 'stopped' && at.stops !== stops && stopped)) { rest(); return { answer: '' }; }
    missed = wish && ['no-source', 'no-target', 'open-elsewhere', 'locked', 'closed'].includes(out.code) ? { wish, at: Date.now(), request: talk.request } : null;
    const asks = out.code === 'which-source' || out.code === 'which-target';
    if (asks) last = { at: Date.now() };
    if (!talk.active) return { answer: '' };
    if (!asks && talk.request === at.request && talk.epoch === at.epoch) return got;
    talk.emit('caption', { kind: asks ? 'ask' : 'done', text: got.answer, voice: got.voice });
    rest();
    return { answer: '' };
  }
  /** What came of a correction, with the question once more: it is still open. */
  function comment(out) {
    const e = made, { code, data = {} } = out;
    let text = code === 'changed' ? S.CHANGED : data.said || '';
    if (instead !== null) [text, instead] = [instead, null];
    if (gathered) { if (text) gathered.push(text); return; }
    if (silent || !text || !talk.active) return;
    if (e.asking) talk.emit('caption', { kind: 'ask', text: `${text} ${S.again(e.card())}`, voice: `${text} ${S.again(e.card())}` });
    else if (code === 'changed') talk.emit('caption', { kind: 'busy', text });
  }

  // --- corrections -------------------------------------------------------------------------------------------------------
  /** Reads it only; nothing is changed by that. */
  function reads(text, card) {
    const { plan } = made || {};
    if (!plan || !card) return null;
    const Plan = require('../carry-over/plan'), { shape } = require('../carry-over/shape'), p = Plan.inner(plan);
    const values = plan.rows.length === 1 ? [...p.rows.values()][0]?.values || [] : [], field = (key) => p.target.fields.find((f) => f.key === key);
    return follow.read(text, card, { asking: !!made.asking, near: new Date().toISOString().slice(0, 10), values, show: (key, v) => shape(v, field(key)).show || v.value });
  }
  /** Several in one sentence: all but the first are done here, the first by the engine. "Leave it out" agrees to what he proposes. */
  function heard(text, card) {
    const said = answers(text, card), id = made.asking?.id;
    if (said && id) {
      // A bare "yes" goes the way of every other question, which knows when it was meant for something else.
      if (said !== 'wait' && classifyAnswer(text) === said) return null;
      if (said === 'wait') { if (talk.active) talk.emit('caption', { kind: 'ask', text: S.WAIT, voice: S.WAIT }); }
      else setImmediate(() => agent.answer(said === 'yes', '', id));
      return { act: 'hush' };
    }
    const change = reads(text, card);
    if (!change) {
      const place = id && elsewhere(text, card);
      if (!place || place.same) return null;
      setImmediate(() => move(place).then((out) => out.answer && still(out.answer)).catch((e) => { console.error('Carry over:', e.message); still('I couldn’t change where it goes.'); }));
      return { act: 'hush' };
    }
    const { more = [], ...first } = change, twin = first.act === 'twin' && card.rows.find((r) => r.id === first.id);
    if (first.act === 'which') instead = S.WHICH;
    else if (twin && first.how === 'leave' && !twin.on && card.rows.length === 1) {
      instead = '';
      const { id } = made.asking || {};
      if (id) setImmediate(() => agent.answer(true, '', id));
    } else if (more.length) {
      gathered = [];
      try { for (const c of more) made.change(c); } finally { const all = gathered; gathered = null; if (all.some((t) => !/^(?:Changed|Left out|It goes along)\.$/.test(t))) instead = [...new Set(all)].join(' '); }
    }
    return first;
  }
  /** Something about the card that is open, with its question once more. */
  function still(text) {
    if (!talk.active) return;
    const words = made?.asking ? `${text} ${S.again(made.card())}` : text;
    talk.emit('caption', { kind: made?.asking ? 'ask' : 'done', text: words, voice: words });
  }
  /** "No, into the travel sheet": the same paper, and a new card for the other place. The old one stays until that is found. */
  async function move(place) {
    const e = made, id = e.asking?.id, was = e.origin || e.wish, at = moment(), many_ = was?.act === 'many';
    if (place.which || !e.refs) return { answer: 'Where does it go, then? Say the name, or open it.' };
    const { ref, same, ...from } = was.from, wish = { ...was, from: many_ || !e.refs.from ? was.from : { ...from, ref: e.refs.from }, to: { ...place }, want: place.kind === 'calendar' ? 'dates' : was.want === 'dates' ? '' : was.want };
    let found;
    try { found = await to.find(wish, {}); } catch (err) { if (!err.code) throw err; return { answer: err.message }; }
    if (!found.length) return { answer: S.said({ code: 'no-target', data: { name: place.name, kind: place.kind } }).answer };
    if (found.length === 1) wish.to.ref = found[0];
    if (id && e.asking?.id === id) agent.answer(false, 'they said something else instead', id);
    await new Promise(setImmediate);
    const got = utter(await (many_ ? many(wish) : one(wish)), wish, { ...at, request: id ? -1 : at.request });
    return got;
  }
  /** A card that stands there without a question. */
  const resting = () => (made && !made.asking && made.stage === 'ready' && ['look', 'ready'].includes(made.plan?.state) && !agent.running && !agent.approval && (Date.now() - last.at < NEAR_MS || (visitor?.active() && home.window()?.isFocused?.())) ? made.card() : null);
  function correct(text, card) {
    if (made.asking) { made.heard(text); return { answer: '' }; }
    const change = reads(text, card);
    if (!change || change.act === 'which') return { answer: S.WHICH };
    const { more = [], ...first } = change, all = [];
    silent++;
    try { for (const c of [first, ...more]) all.push(made.change(c).data); } finally { silent--; }
    last = { at: Date.now() };
    const said = [...new Set(all.map((d) => d.said).filter(Boolean))].join(' ');
    if (all.some((d) => d.changed)) made.unanswered = true; // he asks for a word, so a plain "yes" is one
    return { answer: all.some((d) => d.changed) ? `${said} Say “put them in” when it’s right.` : said || (first.act === 'show' ? '' : 'I can’t change that one.') };
  }

  // --- one, and many -----------------------------------------------------------------------------------------------------
  const READS = { invoice: 'invoice', receipt: 'receipt', letter: 'letter', mail: 'mail', form: 'form', table: 'table' };
  async function one(wish, signal) {
    const e = engine();
    step = '';
    doing(`Reading ${READS[wish.from?.what] || (wish.from?.kind === 'mail' && 'mail') ? `the ${READS[wish.from?.what] || 'mail'}` : 'it'}`);
    if (wish.to?.same) { if (!e.fresh()) return { code: 'no-target', data: {} }; wish = { ...wish, want: wish.want || e.done.want, to: { ...wish.to, ref: e.done.refs.to } }; }
    const out = await e.begin(wish, { signal });
    last = { at: Date.now() };
    return out;
  }
  async function many(wish, signal) {
    const e = engine();
    step = '';
    if (!e.batch?.running) doing('Looking through the folder');
    const out = await e.many(wish, { signal });
    if (['batch', 'too-many'].includes(out.code)) return alongside(out.data) || out;
    return out;
  }
  /** The rest of a folder is a job beside, which he can be asked about, and which can be held and stopped like the others. */
  function alongside({ id, count, to: name, what }) {
    const e = engine(), title = `${S.papers(count, what)} into ${name}`;
    if (e.batch?.running) return { code: 'busy', data: { name: e.batch.name } };
    let done;
    const over = new Promise((r) => (done = r));
    try {
      job = talk.jobs.aside(title, { title, kind: 'pc', mark: { noReplay: true }, work: async (mine, signal) => {
        const out = await e.goOn(id, { job: { hold: (s) => talk.jobs.hold(mine, s || signal) }, signal });
        done(out);
        if (job === mine) job = null;
        const { answer } = S.said(out);
        if (out.failed) throw oops(answer);
        return answer;
      } });
    } catch (err) {
      job = null;
      done(null);
      return { code: 'trouble', data: { text: 'Too much is going on beside already. They wait on the page “Carry over”.' }, failed: true, why: err.message };
    }
    job.over?.then?.(() => done(null)); // it may be dropped before it has begun
    working = over;
    return null;
  }
  /** What is left of a batch: the ones that were settled, and those that a stop has left. */
  function onward() {
    const e = engine(), b = e.batch;
    if (!b?.left()) return { code: 'nothing', data: {} };
    if (b.running) { if (job) talk.jobs.pause?.(job.id, false); e.pause(false); return null; }
    return alongside({ id: b.id, count: b.count('waiting', 'read', 'ready', 'writing') || b.count('look'), to: b.ref.name, what: '' });
  }
  async function halt() {
    const e = made, mine = job, was = working;
    if (!e || (!e.batch?.running && !e.going)) return e?.batch ? S.status(e.batch.view()) : { answer: 'Nothing is being carried over.' };
    if (mine) talk.jobs.drop(mine.id);
    e.stop();
    const out = mine ? await Promise.race([was, delay(5000)]) : null;
    job = null;
    return S.said(out || { code: 'stopped', data: {} });
  }

  async function forget(wish) {
    const e = engine(), all = e.ways.list(), name = (wish.to?.name || '').toLowerCase();
    if (!all.length) return { answer: 'I remember no way of carrying over.' };
    if (wish.all) {
      const { yes } = await agent.askApproval(`Forget ${all.length === 1 ? 'the one way' : `all ${S.number(all.length)} ways`} of carrying over that I remember?`);
      if (!yes) return { answer: 'Okay, I keep them.' };
      for (const w of all) e.forget(w.id);
      return { answer: 'I’ve forgotten them. What I have written stays.' };
    }
    const words = name.split(/\s+/).filter(Boolean), fits = all.filter((w) => words.every((x) => `${w.name} ${w.to}`.toLowerCase().includes(x)));
    if (!fits.length) return { answer: `I remember no way into “${wish.to.name}”.` };
    if (fits.length > 1) { home.open?.('carry-over'); return { answer: `I remember ${S.number(fits.length)} like that. Each has its own Delete on the page “Carry over”.` }; }
    forgotten = e.forget(fits[0].id);
    return { answer: `I’ve forgotten how I fill ${fits[0].to}. What I have written stays.` };
  }

  async function follows(wish, info) {
    const at = moment(), e = engine();
    switch (wish.act) {
      case 'open': { home.open?.('carry-over'); const v = e.batch?.view(); return v?.wait ? S.doubts(v) : true; }
      case 'ways': return S.ways(e.ways.list());
      case 'forget': return forget(wish);
      case 'stop': return halt();
      case 'pause': if (job) talk.jobs.pause?.(job.id, true); return e.pause(true) ? { answer: 'I’ve paused it. Say “go on” when you want the rest.' } : e.batch ? S.status(e.batch.view()) : { answer: 'Nothing is being carried over.' };
      case 'go': {
        const v = e.batch?.view(), next = !e.batch?.left() && e.further();
        if (next) return utter(await one(next), wish, at);
        if (v && !v.running && !v.left) return v.wait ? { answer: `None is ready yet. ${S.doubts(v).answer}` } : S.status(v);
        const no = onward(); return no ? utter(no, wish, at) : { answer: 'I go on with them.' }; }
      case 'status': return e.batch ? S.status({ ...e.batch.view(), paused: !!(e.paused || job?.paused) }) : null;
      case 'doubts': return e.batch ? S.doubts(e.batch.view()) : null;
      case 'all': return allOf(e);
      case 'write': return utter(await (['typed', 'spoken'].includes(info.direct) && !(e.plan && require('../carry-over/plan').open(e.plan).length > 1) ? e.write() : e.only((s) => e.agree(s))), wish, at);
      default: {
        const next = wish.act === 'many' && !wish.folder && !wish.from.name && e.further(), out = await (next ? one(next) : wish.act === 'many' ? many(wish) : one(wish));
        // Neither the paper nor the place is anywhere, so it may be meant another way. The longer one sees more.
        if (out.data?.both && !wish.from.ref && !wish.to.ref) { rest(); return null; }
        return utter(out, wish, at);
      }
    }
  }
  /** "Put them all in": those that wait, as he has read them. He says what that means before he does it. */
  async function allOf(e) {
    const v = e.batch?.view();
    if (!v?.wait) return v ? S.status(v) : null;
    const { yes } = await agent.askApproval(`${S.doubts(v).answer.replace(/ (?:They’re|It’s) on the page.*$/, '')} ${v.wait === 1 ? 'Shall I put it in as I read it?' : `Shall I put in all ${S.number(v.wait)} as I read them?`}`);
    if (!yes) return { answer: 'Okay, they wait on the page “Carry over”.' };
    const n = await e.putAll({});
    if (!n) return { answer: 'Each of them still has something open. They’re on the page “Carry over”.' };
    const no = onward();
    return no ? S.said(no) : { answer: `I put in ${S.number(n)}.${n < v.wait ? ` ${v.wait - n} still ${v.wait - n === 1 ? 'has' : 'have'} something open.` : ''}` };
  }
  async function settle(order) {
    const n = await made.settle({ act: 'order', order }), v = made.batch.view();
    return { answer: `${order === 'dmy' ? 'Day first' : 'Month first'}, for ${n === 1 ? 'one paper' : `${S.number(n)} papers`}. ${v.ready ? 'Say “put in the ready ones”.' : S.doubts(v).answer}` };
  }
  /** Never an error to the outside: an answer that says what is the matter. */
  const safely = (fn) => async () => {
    try { return await fn(); } catch (e) {
      if (!e.short) console.error('Carry over:', e);
      rest();
      return { answer: e.short ? e.message : 'Something went wrong on my side, and nothing was written.', failed: true };
    }
  };

  // What he waits for, or has just read, may be there a moment later: a no from before counts for nothing then.
  const skill = { order: 7.105, fickle: true, brief: 'put what stands in one place into another', match(text, info = {}) {
    if (info.practice || typeof text !== 'string') return null;
    lapsed();
    // Just after he was started: what waited since the last time is known as soon as somebody asks about it.
    if (!made && understand(text, { waiting: true })?.act && !understand(text)) engine();
    const e = made, open = e?.asking ? e.card() : null;
    // "Which list: Guests or Club members?"
    if (e?.waiting && Date.now() - last.at < NEAR_MS) {
      const o = choose(text, e.waiting.refs);
      if (o) return { care: 'soon', run: safely(async () => { const at = moment(), wish = e.chosen(o.id); return wish ? utter(await (wish.act === 'many' ? many(wish) : one(wish)), wish, at) : { answer: '' }; }) };
    }
    const again = missed && Date.now() - missed.at < AGAIN_MS && retry(text);
    if (again && !open && !info.wasAsked && talk.request - missed.request <= (again === 'open' ? 3 : 1)) { const { wish } = missed; return { care: 'soon', whole: true, run: safely(() => follows(wish, info)) }; }
    const card = open || (info.wasAsked ? null : resting());
    if (card && !open) {
      // Something else came in between, and the card was not answered: a yes is still about it.
      const said = answers(text, card), place = !said && !understand(text) && elsewhere(text, card);
      if (said === 'yes' && (e.unanswered || /\b(?:put|enter|write|add|fill)\b/i.test(text))) return { care: 'soon', whole: true, run: safely(() => follows({ act: 'write' }, info)) };
      if (place && !place.same && !place.which) return { care: 'soon', whole: true, run: safely(async () => (await move(place)) || { answer: '' }) };
    }
    if (!card && e?.batch?.items.some((i) => i.state === 'look' && i.reasons.some((r) => r.kind === 'order'))) {
      const order = follow.orderIn(text);
      if (order) return { care: 'soon', whole: true, run: safely(() => settle(order)) };
    }
    if (card && !understand(text) && reads(text, card)) return { care: 'now', whole: true, run: safely(() => correct(text, card)) };
    if (info.wasAsked && !e?.waiting) return null;
    const wish = understand(text, { fresh: !!e?.fresh(), waiting: !!e?.batch, ready: !!card && !open });
    // `passes`: a null is no answer but means that it is not for him, and then the longer way has its turn.
    return wish && { care: wish.act === 'carry' || wish.act === 'many' ? 'certain' : 'soon', passes: true, run: safely(() => follows(wish, info)) };
  } };
  voice(talk, 'carry-over', skill);
  // While his card is open, what is said is first of all about the card. The others are asked right after it.
  const first = () => { if (talk.daily && Object.keys(talk.daily)[0] !== 'carry-over') { const { 'carry-over': mine, ...others } = talk.daily; talk.daily = { 'carry-over': mine, ...others }; } };
  first();

  // --- stops -------------------------------------------------------------------------------------------------------------
  let stops = 0, stopped = false;
  talk.on('stopped', (wasBusy) => { stops++; stopped = !!wasBusy; made?.stop(); });
  /** The card is put away, and what was read is let go of. */
  function away() {
    const e = made;
    if (!e) return;
    if (e.asking) agent.answer(false, 'they pressed stop', e.asking.id);
    e.ctl?.abort();
    e.plan = e.source = e.done = e.entry = e.waiting = null;
    e.trouble = '';
    e.at(e.batch ? 'batch' : 'empty', { names: null });
  }
  talk.on('account-changed', () => { made?.stop(); away(); folders.clear(); });
  /** "Undo that" took the entry back: the card says so, and it is no example for others any more. */
  function lapsed() { if (made?.entry?.undone && made.done) { made.entry = null; made.undone(); } made?.batch?.lapse(); }
  talk.on('caption', () => lapsed());

  // --- the bar -----------------------------------------------------------------------------------------------------------
  ctx.listen?.(bar, 'island:carry', (c) => {
    const change = pressed(c), e = made;
    if (!change || !e?.asking) return;
    silent++;
    let data;
    try { ({ data } = e.change(change)); } finally { silent--; }
    if (!data.changed && e.asking && change.act !== 'show') ctx.send(bar(), 'carry', { ...e.card(), said: data.said || 'I can’t change that one.' });
  });
  ctx.listen?.(bar, 'island:ready', () => { if (made?.asking) setTimeout(() => made?.asking && ctx.send(bar(), 'carry', made.card()), 100).unref?.(); });

  // --- the page ----------------------------------------------------------------------------------------------------------
  const view = (said = '') => { lapsed(); const v = engine().view(); return { ...v, ...(v.stage === 'reading' && step && { step }), asking: !!made.asking, paused: !!(made.paused || job?.paused), ...(said && { said }) }; };
  function tell(said = '') { if (visitor?.active()) home.tell('carry-over', view(said)); }
  const awake = async () => { if (!talk.active) await ctx.wake?.({ quiet: true }); if (!talk.active) throw oops('Wake me first.'); };
  /** What was begun on the page: it hears at once what is known, and later what came of it. */
  async function begun(work, wish) {
    const at = moment();
    let out = null, late = false;
    const over = work().then((o) => {
      out = o;
      last = { at: Date.now() };
      const good = ['written', 'partly', 'twin', 'cloud-sheet', 'which-source', 'which-target'].includes(o.code), { answer } = S.said(o, { from: wish?.from?.what || '' });
      // What went well is said as if they had asked aloud; what did not stands on the page, in front of them.
      if (good && !o.code.startsWith('which')) { const got = utter(o, wish, { ...at, request: -1 }); if (got.answer) talk.emit('caption', { kind: 'done', text: got.answer, voice: got.voice }); }
      if (late) tell(good ? '' : answer);
      return good || o.code === 'asked' ? '' : answer;
    }).catch((e) => { if (!e.short) console.error('Carry over:', e); if (late) tell(e.message); else throw e; });
    const asked = new Promise((r) => { const on = (card) => { if (card) { made.off('card', on); r(''); } }; engine().on('card', on); over.finally(() => made?.off('card', on)).catch(() => {}); });
    const said = await Promise.race([over, asked, delay(SOON_MS)]);
    late = !out;
    return view(said || '');
  }
  /** What was chosen in the dialog. Whoever writes there makes the Ref, so that the target is known as such and is never its own source. */
  async function chosenSide(what, v) {
    const c = folders.get(word(v.ref)), kind = c?.kind;
    if (!c || c.folder) throw oops('Choose it once more.');
    if (what === 'from') return { kind: 'file', name: '', what: '', ref: { id: `file:${c.file}`, kind: 'file', name: c.name, file: c.file } };
    const [ref] = await engine().to.find({ from: { kind: '', name: '', what: '' }, to: { kind, name: c.file, sheet: '' } }, {});
    if (!ref) throw oops(`I don’t find “${c.name}” there any more.`);
    return { kind: ref.kind, name: '', sheet: '', ref };
  }
  const sideOf = (what, v, e) => {
    const empty = { kind: '', name: '', ...(what === 'from' ? { what: '' } : { sheet: '' }) };
    if (v?.ref) return chosenSide(what, v);
    if (v?.way) { const w = e.ways.get(word(v.way)); if (!w) throw oops('I don’t remember that one any more.'); return { ...empty, kind: w.to.kind || '', name: w.to.name }; }
    if (v?.say) { const words = word(v.say, 120).trim(), got = what === 'from' ? source(words, {}) : target(words, {}) || target(`my ${words}`, {}); return { ...empty, name: words, ...(got && Object.fromEntries(Object.keys(empty).map((k) => [k, got[k] || '']))) }; }
    return { ...empty, behind: true }; // what is in front, behind his own window
  };
  const wishOf = (more) => ({ act: 'carry', want: '', only: [], folder: '', count: 0, from: { kind: '', name: '', what: '' }, to: { kind: '', name: '', sheet: '' }, ...more });

  const visitor = page(ctx, 'carry-over', {
    view: () => view(),
    async begin({ from: a, to: b } = {}) {
      await awake();
      const e = engine(), wish = wishOf({ from: await sideOf('from', a, e), to: await sideOf('to', b, e) });
      return begun(() => one(wish), wish);
    },
    async again() {
      await awake();
      const e = engine(), { refs, wish } = e;
      if (!refs) throw oops('Tell me what goes where first.');
      const next = wishOf({ want: wish?.want || '', only: wish?.only || [], from: { kind: '', name: '', what: '', ref: refs.from }, to: { kind: '', name: '', sheet: '', ref: refs.to } });
      return begun(() => one(next), next);
    },
    async pick({ id } = {}) {
      await awake();
      const wish = engine().chosen(word(id, 400));
      if (!wish) throw oops('That is no longer open. Begin once more.');
      return begun(() => (wish.act === 'many' ? many(wish) : one(wish)), wish);
    },
    change({ change: c } = {}) {
      const change = pressed(c);
      if (!change) throw oops('I don’t know that step.');
      silent++;
      try {
        const { data } = engine().change(change);
        last = { at: Date.now() };
        return view(data.changed || change.act === 'show' ? '' : data.said || 'I can’t change that one.');
      } finally { silent--; }
    },
    async write() { await awake(); return begun(() => engine().write(), null); },
    close() { away(); return view(); },
    async choose({ what } = {}, check) {
      if (!['source', 'target', 'folder'].includes(what)) throw oops('I don’t know that kind.');
      const { canceled, filePaths } = await electron().dialog.showOpenDialog(home.window(), {
        title: { source: 'What shall I take it from?', target: 'Where shall it go?', folder: 'Which folder?' }[what],
        properties: [what === 'folder' ? 'openDirectory' : 'openFile'],
        ...(what !== 'folder' && { filters: [{ name: what === 'source' ? 'Documents, scans and spreadsheets' : 'Spreadsheets and documents', extensions: what === 'source' ? PAPERS : [...SHEETS, 'docx'] }] }),
      });
      check();
      if (canceled || !filePaths?.[0]) return null;
      const file = path.resolve(filePaths[0]), id = randomUUID(), ext = path.extname(file).slice(1).toLowerCase(), name = path.basename(file);
      folders.set(id, { id, file, name, folder: what === 'folder', kind: what === 'folder' ? 'folder' : what === 'source' ? 'file' : ext === 'docx' ? 'document' : 'sheet-file' });
      if (folders.size > 20) folders.delete(folders.keys().next().value);
      return { ref: id, name };
    },
    async many({ ref } = {}) {
      await awake();
      const e = engine(), c = ref ? folders.get(word(ref)) : null;
      if (ref && !c?.folder) throw oops('Choose the folder once more.');
      if (!e.fresh() && !e.refs) throw oops('Show me one first. Then I do the others the same way.');
      const wish = wishOf({ act: 'many', folder: c ? c.file : 'this', to: { kind: '', name: '', sheet: '', ...(!e.fresh() && { ref: e.refs.to }) } });
      return begun(() => many(wish), wish);
    },
    goOn() { const no = onward(); return view(no ? S.said(no).answer : ''); },
    pause() { const on = !(made?.paused || job?.paused); if (job) talk.jobs.pause?.(job.id, on); engine().pause(on); return view(); },
    async stop() { await halt(); return view(); },
    drop() { if (job) talk.jobs.drop(job.id); job = null; engine().drop(); return view(); },
    open: ({ id } = {}) => engine().open(word(id)),
    async take({ id, change: c } = {}) {
      const change = pressed(c);
      if (!change) throw oops('I don’t know that step.');
      const { data } = await engine().take({ id: word(id), change });
      return view(data.changed ? '' : data.said || 'I can’t change that one.');
    },
    async putAll({ why, id } = {}) {
      const n = await engine().putAll({ why: word(why, 200), id: word(id) }), no = n && !made.batch.running ? onward() : null;
      return view(!n ? 'There is still something open in them.' : no ? S.said(no).answer : '');
    },
    retry({ id } = {}) { const e = engine(); if (e.retry(word(id)) && !e.batch.running) onward(); return view(); },
    // Not `leave`: the page has one of its own (daily/common.js), which ends the visit.
    skip({ id } = {}) { engine().leave(word(id)); return view(); },
    async show({ at } = {}) { await engine().show(Number.isInteger(at) ? at : word(at)); return view(); },
    async undo() {
      const e = engine(), undo = ctx.parts.undo?.inside, many = ['batch', 'batch-done'].includes(e.stage), { entry } = e;
      // A folder that went on after an answer has one entry for each time, the last one first.
      const all = many ? e.batch.entries.map((x) => x.job).reverse() : entry ? [entry] : [], said = [];
      if (!undo || !all.length) throw oops('There is nothing left to take back.');
      for (const x of all) said.push(await undo.undoJob(x.id));
      if (!many && entry.undone && e.entry === entry) { e.entry = null; e.undone(); }
      return view(said.filter((x) => typeof x === 'string').join(' '));
    },
    rename({ id, name } = {}) { return view(engine().rename(word(id), word(name)) ? '' : 'That name won’t do.'); },
    forget({ id } = {}) { forgotten = engine().forget(word(id)); return view(); },
    restore() { forgotten?.(); forgotten = null; return view(); },
    lines: () => engine().sent(),
  });

  const starting = setTimeout(() => { if (!talk.closed) try { engine(); } catch (e) { console.error('Carry over:', e.message); } }, START_MS);
  starting.unref?.();
  ctx.onQuit?.(() => { clearTimeout(starting); made?.close(); });

  /** For the model: it only says from what and into what. It hears how that went, without a value. */
  agent.carryOver = async (a, b, signal) => {
    const wish = understand(`put ${/^(?:the|this|that|these|those|my|an?)\b/i.test(a) ? a : `the ${a}`} into ${/^(?:the|this|that|my|our|an?)\b/i.test(b) ? b : `my ${b}`}`, {}) || wishOf({ from: sideOf('from', { say: a }, engine()), to: sideOf('to', { say: b }, engine()) });
    if (wish.from.behind) delete wish.from.behind;
    const out = await (wish.act === 'many' ? many(wish, signal) : one(wish, signal));
    return { code: out.code, failed: !!out.failed, ...S.said(out, { from: wish.from.kind === 'mail' ? 'mail' : wish.from.what || '' }) };
  };

  return {
    inside: { get engine() { return engine(); }, get job() { return job; }, skill },
    list: () => engine().list(), drop: (id) => !!(forgotten = engine().forget(id)), restore: () => { const back = forgotten?.() || false; forgotten = null; return back; },
    understand,
  };
};
