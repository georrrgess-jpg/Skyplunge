'use strict';
// "Turn this website into a table": the page is read in Bob's own browser, out of sight and at a calm pace. The logic is in
// ../webtable; here it gets the voice, the page in Bob's window, the job on the side, the saved lists and the way out.
const path = require('node:path');
const { ask: askModel, page, voice } = require('../daily/common');
const { small, hear } = require('../webtable/heard');
const { visitor } = require('../webtable/visit');
const { collect, ask, MOST } = require('../webtable/run');
const { report } = require('../webtable/checks');
const { compare, told, many } = require('../webtable/diff');
const recipes = require('../webtable/recipe');
const { store } = require('../webtable/store');
const { understand } = require('../webtable/voice');
const { wish: wishOf } = require('../sense/wish');
const { isBrowser } = require('../apps');
const { grid, forPaste, unsure, file: saveFile } = require('../webtable/export');

const FRESH_MS = 6 * 60e3; // so long "drop the price" and "start" without a word about tables are about this one
const sleep = (ms, signal) => require('node:timers/promises').setTimeout(ms, undefined, { signal });
const oops = (text, more) => Object.assign(Error(text), { short: true }, more);
const and = (list, word = 'and') => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`);
const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const SITE = /^(?:https?:\/\/)?(?:[a-z\d-]+\.)+[a-z\d-]+(?::\d+)?(?:[/?#]\S*)?$/i;

module.exports = (ctx) => {
  const { app, talk, agent, home, settings } = ctx;
  const lists = store(path.join(app.getPath('userData'), 'webtables')), pace = ctx.webtablePace || sleep;
  const web = () => ctx.parts.web, engine = () => web().engine();
  let visits = null, now = null, looking = null, sent = 0;
  const touched = () => { if (now) now.used = Date.now(), now.request = talk.request || 0; };

  // --- reading small files of a site, in the browser that he uses anyway ------------------------------------------
  async function get(url) {
    if (ctx.webtableGet) return ctx.webtableGet(url);
    return small(engine(), url);
  }
  const visit = () => (visits ||= visitor({ get }));
  function open() {
    const tab = engine().open();
    const deaf = hear(engine(), tab), close = tab.close;
    tab.close = (...a) => { deaf(); return close.apply(tab, a); };
    // The scam guard has its say before anything of the page is used.
    if (tab.look) tab.guard = async () => { await tab.look(); };
    return tab;
  }

  // --- choosing the columns ---------------------------------------------------------------------------------------
  function address(said) {
    const s = String(said || '').trim();
    if (!SITE.test(s) || s.length > 2000) throw oops('That is not the address of a web page.');
    const url = /^https?:/i.test(s) ? s : `https://${s}`;
    if (!URL.canParse(url)) throw oops('That is not the address of a web page.');
    return new URL(url).href;
  }
  async function front() {
    const w = agent.front?.(), info = w && ctx.input?.windowInfo?.(w.id), bar = info && ctx.uia?.address && await Promise.resolve(ctx.uia.address(w.id, info, { privacy: true })).catch(() => null);
    if (bar?.hidden) throw oops('That is a private window. I don’t read its address. Paste the address on my page if you want it as a table.');
    if (!bar?.address || !SITE.test(bar.address)) throw oops('I don’t see a web page in front. Open the page with the list, or say its address.');
    return address(bar.address);
  }
  const hidden = () => !!agent.assistPrivate?.();

  /** The first look: finds the list and suggests columns. Nothing is collected yet. */
  async function begin(said, { want = [], send = '', wish = '' } = {}) {
    if (hidden()) throw oops('In private mode I don’t read pages.');
    if (now && ['running', 'paused', 'asking'].includes(now.phase)) throw oops('I am still collecting a table. Say “stop the table” first, or wait until it is done.');
    const url = said ? address(said) : await front();
    looking?.abort();
    const mine = (looking = new AbortController()), it = (now = { phase: 'looking', url, host: new URL(url).hostname.replace(/^www\./, ''), title: '', step: 'Opening the page', rows: [], send, cost: 0 });
    touched();
    changed(true);
    let tab = null;
    try {
      tab = open();
      const model = settings.key?.() ? (instructions, payload) => askModel(ctx, instructions, payload, mine.signal, 1200, (usd) => { it.cost += usd; }) : null;
      const got = await visit().look(tab, url, { want, wish, model, wait: pace, step: (s) => { it.step = s; changed(); } }, mine.signal);
      Object.assign(it, got, { tab: null, phase: 'columns', host: new URL(got.url).hostname.replace(/^www\./, '') });
      await outline(tab, it);
      touched();
      return { answer: suggestion(it) };
    } catch (e) {
      if (mine.signal.aborted) { if (now === it) now = null; return { answer: '' }; }
      Object.assign(it, { phase: 'refused', step: '', why: e.short || e.cancelled ? e.message : said_(e), offers: e.offers || [], refused: e.refused || 'problem' });
      return { answer: it.why, failed: true };
    } finally {
      tab?.close();
      if (looking === mine) looking = null;
      changed(true);
    }
  }
  const said_ = (e) => `I can’t open that page: ${String(e.message || 'it did not load').replace(/[.\s]+$/, '')}.`;
  /** One entry, outlined on a picture of the page. */
  async function outline(tab, it) {
    try {
      const { ok } = await ask(tab, { op: 'mark', entry: it.recipe.entry, n: 0 });
      if (ok) await sleep(250), (it.picture = (await tab.picture?.(960, 74)) || '');
      await ask(tab, { op: 'unmark' });
    } catch { it.picture = ''; }
  }
  const names = (it) => it.recipe.columns.map((c) => c.name), listed = (it) => it.found.lists[it.at];
  const extras = (it) => recipes.candidates(it.at ? { ...it.found, fields: [] } : it.found, it.at).filter((c) => c.take !== 'image' && !it.recipe.columns.some((x) => (x.section && c.section) || (x.detail && JSON.stringify(x.detail) === JSON.stringify(c.detail)) || (x.at && c.at && x.take === c.take && JSON.stringify(x.at) === JSON.stringify(c.at))));
  function suggestion(it) {
    const { claim } = it.found, n = listed(it).count, more = extras(it).filter((c) => c.detail).slice(0, 3).map((c) => lower(c.name));
    const all = claim && claim.n > n ? `${many(n, 'entry')} on this page, ${claim.n.toLocaleString('en-US')} in all` : many(n, 'entry');
    return [`I found ${all}. I suggest these columns: ${and(names(it).map(lower))}.`, it.missing?.length ? `I don’t see ${and(it.missing.map((m) => `“${m}”`), 'or')} there.` : '', more.length ? `On the pages of the entries there is also ${and(more)}, which takes longer.` : '', claim?.n > MOST ? `I take ${MOST.toLocaleString('en-US')} at most.` : '', 'Say “start”, or add and drop columns first.'].filter(Boolean).join(' ');
  }
  function columnsOnly() { if (now?.phase !== 'columns') throw oops('There are no columns to change right now. Say “turn this website into a table” first.'); touched(); return now; }
  function change(act) {
    const it = columnsOnly(), done = [], missing = [];
    if (act.act === 'add') for (const n of act.names) { const c = recipes.add(it.recipe, it.found, it.at, n); (c ? done : missing).push(c?.name || n); }
    if (act.act === 'drop') for (const n of act.names) { const c = recipes.drop(it.recipe, n); (c ? done : missing).push(c?.name || n); }
    if (act.act === 'only') {
      const { only } = require('../webtable/visit'), all = recipes.candidates(it.found, it.at);
      for (const n of act.names) (recipes.named([...it.recipe.columns, ...all], n) ? done : missing).push(n);
      if (done.length) it.recipe = keepNames(it.recipe, only(it.found, it.at, act.names));
    }
    if (act.act === 'rename') { const r = recipes.rename(it.recipe, act.name, act.to); (r ? done : missing).push(r?.now || act.name); }
    if (act.act === 'other') {
      if (it.found.lists.length < 2) return { answer: 'I see only this one list on the page.' };
      it.at = (it.at + 1) % it.found.lists.length;
      it.recipe = recipes.draft(it.at ? { ...it.found, fields: [] } : it.found, it.at);
      it.picture = '';
      changed(true);
      return { answer: `The next list on the page has ${many(listed(it).count, 'entry')}, with ${and(names(it).map(lower))}. Is it that one? Say “start”, or “another list”.` };
    }
    changed(true);
    const left = extras(it).slice(0, 5).map((c) => lower(c.name));
    const not = missing.length ? `I don’t see ${and(missing.map((m) => `“${m}”`), 'or')} there.${act.act === 'add' && left.length ? ` There is still ${and(left)}.` : ''}` : '';
    return { answer: [done.length ? `The columns are now ${and(names(it).map(lower))}.` : '', not].filter(Boolean).join(' ') };
  }
  /** What was renamed before keeps its name. */
  const keepNames = (was, next) => { for (const c of next.columns) { const old = was.columns.find((o) => JSON.stringify([o.at, o.take, o.detail]) === JSON.stringify([c.at, c.take, c.detail])); if (old) { next.key = next.key.map((k) => (k === c.name ? old.name : k)); c.name = old.name; } } return next; };

  // --- collecting ---------------------------------------------------------------------------------------------------
  /** The round itself, as one more thing on the side: in the list on the bar, stoppable, and told when it is done. */
  function start(it = now) {
    if (!it || it.phase !== 'columns') throw oops('Say “turn this website into a table” first, with the page open.');
    if (!talk.jobs?.room) throw oops('So many things are going on already. Try again in a moment.');
    Object.assign(it, { phase: 'running', rows: [], step: 'Waiting for its turn', report: null, diff: null, gone: [], stopped: '', picture: it.picture });
    sent = 0;
    touched();
    it.job = talk.jobs.aside(`Website table: ${it.title} (${it.url})`, { title: `Table from ${it.host}`, kind: 'web', work: (job, signal) => round(it, job, signal) });
    changed(true);
    const deep = it.recipe.columns.some((c) => c.detail);
    return { answer: `I’m collecting it in my own browser, at a calm pace${deep ? ', and I open each entry' : ''}. Carry on.`, spent: it.job?.spent };
  }
  async function round(it, job, signal) {
    let tab = null, lastPicture = 0;
    const saved = it.saved && lists.get(it.saved), was = saved && lists.rows(it.saved);
    const step = (text) => { it.step = text; if (job) job.detail = text; talk.jobs.show?.(); changed(); };
    try {
      if (!it.rules) { step('Reading what the site allows'); const site = await visit().rulesOf(it.url); if (!site.rules?.allows(it.url)) throw oops(require('../webtable/allowed').refusal(site.rules ? 'robots' : 'unknown', { host: it.host }), { refused: 'robots' }); it.rules = site.rules; }
      tab = open();
      const out = await collect(tab, { recipe: it.recipe, url: it.url, rules: it.rules, rulesOf: async (u) => (await visit().rulesOf(u)).rules, lang: it.lang, wait: pace, known: was?.rows, judge: !it.found,
        hold: (s) => talk.jobs.hold(job, s),
        on: { step, rows: (rows) => { it.rows = rows; changed(); if (Date.now() - lastPicture > 4000 && home.window?.()) lastPicture = Date.now(), tab.picture?.(480, 62).then((p) => { if (p) it.live = p; }).catch(() => {}); },
          row: (n) => { (it.dirty ||= new Set()).add(n); changed(); }, odd: (o) => odd(it, job, signal, o) } }, signal);
      Object.assign(it, { recipe: out.recipe, rows: out.rows, claim: out.claim, stopped: out.stopped, pages: out.pages, lang: out.lang });
      const checked = report(out.recipe, out.rows.map((r) => r.cells), { claim: out.claim, doubles: out.doubles, stopped: out.stopped, apart: out.apart });
      it.report = checked.list;
      it.full = checked.full;
      const plain = { rows: out.rows.map((r) => r.cells), names: names(it), full: checked.full };
      if (was) { it.diff = compare(out.recipe, was, plain); it.gone = it.diff.gone; }
      // A round that broke off early must not make everything look new next time.
      if (out.rows.length && (checked.full || !was || out.rows.length >= was.rows.length)) it.saved = (await lists.put({ id: it.saved, name: it.name || it.title || it.host, url: it.url, recipe: out.recipe, rows: out.rows, full: checked.full })).id;
      it.phase = 'done';
      it.made = Date.now();
      it.last = null;
      it.step = '';
      touched();
      if (it.send) { const { answer } = await take(it.send).catch((e) => ({ answer: e.message })); return `${outcome(it)} ${answer}`; }
      return outcome(it);
    } catch (e) {
      const stopped = signal?.aborted;
      Object.assign(it, { phase: it.rows.length ? 'done' : 'refused', step: '', stopped: stopped ? 'user' : 'problem', why: stopped ? 'You stopped it.' : e.short || e.why ? why(e, it) : said_(e), refused: e.refused || e.why || 'problem', offers: [] });
      const failed = `I couldn’t do the table from ${it.host}. ${it.why}`, back = !stopped && it.last ? ` ${still(it)}` : '';
      if (it.last && now === it) now = Object.assign(it.last, { report: [{ kind: 'odd', text: stopped ? 'You stopped the new round, so this is the table from before.' : `The new round did not work, so this is the table from before. ${it.why}` }, ...it.last.report.filter((r) => !r.again)] }), (now.report[0].again = true), touched();
      if (stopped) throw e;
      return failed + back;
    } finally {
      tab?.close();
      it.live = '';
      changed(true);
    }
  }
  /** What they had before the new round, which did not come to anything. */
  const still = (it) => `I still have the table from ${from(it.last.made)}, with ${many(it.last.rows.length, 'entry')}.`;
  const from = (at) => { const d = when(at); return d === 'the last time today' ? new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d; };
  const why = (e, it) => (e.why === 'robots' ? require('../webtable/allowed').refusal('robots', { host: it.host }) : e.message);
  const lead = (it) => (d) => { const i = it.recipe.columns.findIndex((c) => !c.section && c.take === 'text'); return i < 0 ? '' : and(d.fresh.slice(0, 2).map((n) => `“${recipes.clip(it.rows[n].cells[i], 50)}”`)); };
  function outcome(it) {
    const n = many(it.rows.length, 'entry'), broke = { user: 'You stopped it there.', odd: 'I stopped where the page looked different.', refused: 'Then the site didn’t let me on.', busy: 'Then the site asked me to slow down, so I stopped.', away: 'The list goes on at another site, so I stopped there.', robots: 'The next page is off limits for programs, so I stopped there.', login: 'Then the site wanted a sign-in, so I stopped.', paywall: 'Then came a paywall, so I stopped.', robot: 'Then the site checked for robots, so I stopped.', asks: 'The next page asks programs to leave it alone, so I stopped there.', people: 'What came next was a list of private people, so I stopped there.' }[it.stopped] || '';
    const amiss = it.report?.find((r) => r.kind === 'odd');
    return [`The table from ${it.host} has ${n}.`, broke, it.diff ? told(it.diff, lead(it)) : '', amiss?.text || '', it.diff || it.send ? '' : 'Say “send it to Excel”, or open “Table from a website”.'].filter(Boolean).join(' ');
  }
  /** Something looks different: he waits for a word before he goes on. */
  async function odd(it, job, signal, { what, page: n, better, count }) {
    Object.assign(it, { phase: 'asking', step: 'Waiting for your answer' });
    changed(true);
    const at = n ? `Page ${n} of ${it.host} looks different: ${what}.` : `${it.host}: ${what}.`;
    const question = !better ? `${at} I can’t find the entries there any more. I have ${many(it.rows.length, 'entry')}. Stop here?` : better.same ? `${at} Go on all the same?` : `${at} I found the list again there${count ? `, with ${many(count, 'entry')}` : ''}${better.lost.length ? `, but not ${and(better.lost.map((l) => `“${l}”`))}` : ''}. Go on with the changed recipe?`;
    it.question = question;
    const yes = await talk.jobs.duringWait(job, signal, () => web().askUser(question, signal)).catch((e) => { if (signal?.aborted) throw e; return false; });
    it.question = '';
    it.phase = 'running';
    changed(true);
    return !!better && yes === true;
  }

  // --- the same again -----------------------------------------------------------------------------------------------
  function again(id) {
    const l = lists.get(id);
    if (!l) throw oops('I don’t have a saved list like that. “Table from a website” in my window shows them.');
    if (now && ['running', 'paused', 'asking'].includes(now.phase)) throw oops('I am still collecting a table. I can do that one after it.');
    looking?.abort();
    // The finished table stays until the new one has come: the site may be off today.
    const kept = now?.phase === 'done' && now.saved === l.id && now.made ? now : null, old = kept ? null : lists.rows(l.id);
    const last = kept || (old?.rows.length ? { phase: 'done', saved: l.id, name: l.name, url: l.url, host: new URL(l.url).hostname.replace(/^www\./, ''), title: l.name, recipe: structuredClone(l.recipe), rows: old.rows.map((cells) => ({ cells, from: l.url, at: l.at })), found: null, at: 0, cost: 0, full: l.full, report: [], gone: [], made: l.at } : null);
    now = { phase: 'columns', last, saved: l.id, name: l.name, url: l.url, host: new URL(l.url).hostname.replace(/^www\./, ''), title: l.name, recipe: structuredClone(l.recipe), rows: [], found: null, at: 0, cost: 0, rules: null, again: true };
    now.found = null;
    const { spent } = start(now);
    return { answer: `I’m getting “${l.name}” again and compare it with ${when(l.at)}.`, spent };
  }
  const when = (at) => { const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? 'the last time today' : days === 1 ? 'yesterday' : new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); };
  const prompt = (l) => `Do the website table “${l.name.replace(/["“”]/g, '')}” again and show me what’s new`;
  function plan(id, said) {
    const l = lists.get(id), tasks = ctx.parts.tasks;
    if (!l) throw oops('I have no saved list to do again.');
    if (!tasks?.add) throw oops('I can’t plan that here.');
    const { readWhen, whenText } = require('../tasks/when');
    const clock = /\b\d{1,2}(?::\d\d)?\s?(?:am|pm|o'?clock)\b|\bat \d|\bnoon\b|\bmorning\b|\bevening\b|\bafternoon\b|\btonight\b|^in \d/i.test(said) ? said : `${said} at 9 am`, read = readWhen(clock, { now: Date.now() });
    if (!read?.when) throw oops('I didn’t understand when. Say “the same again next Monday”, for example.');
    tasks.add({ title: `Website table: ${l.name}`.slice(0, 80), prompt: prompt(l), when: read.when, localOnly: true });
    changed(true);
    return { answer: `I’ll do “${l.name}” again ${lowered(whenText(read.when))} and show you what’s new.` };
  }
  const lowered = (s) => (/^(?:Every|On|At|In|Next|Tomorrow|Today)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : /^[A-Z][a-z]{2},? [A-Z]/.test(s) ? `on ${s}` : s);

  // --- out of the window ----------------------------------------------------------------------------------------------
  const folder = () => path.join(app.getPath('documents'), 'Bob');
  async function take(as, it = now) {
    if (!it?.rows.length && it?.last) { const got = await take(as, it.last); return { ...got, answer: `The new round is not done yet, so this is the table from ${from(it.last.made)}. ${got.answer}` }; }
    if (!it?.rows.length) throw oops('There is no table yet.');
    const cells = grid(it), name = it.name || it.title || it.host;
    if (as === 'sheets') {
      const { text, html } = forPaste(cells);
      await ctx.clip.leave(text, html);
      await (ctx.openLink || ((u) => ctx.shell.openExternal(u)))('https://sheets.new');
      return { answer: `I copied ${many(it.rows.length, 'row')} and opened a new Google Sheet. Press Ctrl and V in its first cell.` };
    }
    const file = await saveFile(cells, { name, as, dir: folder(), lang: it.lang }), open_ = as === 'xlsx' ? unsure(cells, it.lang) : { names: [] };
    it.file = file;
    changed(true);
    const problem = await Promise.resolve(ctx.shell?.openPath?.(file)).catch((e) => e.message);
    return { answer: `I saved “${path.basename(file)}” in Documents, Bob${problem ? ', but no program here opens it' : ''}.${open_.names.length ? ` I left ${and(open_.names.map((n) => `“${n}”`))} as text, because “${open_.sample}” can be read in two ways.` : ''}`, file };
  }

  // --- what is said -----------------------------------------------------------------------------------------------------
  const phase = () => (now?.phase === 'running' && now.job?.paused ? 'paused' : now?.phase || '');
  const recent = () => !!now && Date.now() - (now.used || 0) < FRESH_MS && (talk.request || 0) - (now.request || 0) <= 3;
  async function follow(wish) {
    const { act } = wish;
    if (act === 'open') { home.open('webtable'); return { answer: 'Here you go.' }; }
    if (act === 'make') return begin(wish.url, wish);
    if (act === 'start') return start();
    if (['add', 'drop', 'only', 'rename', 'other'].includes(act)) return change(wish);
    if (act === 'stop') { const last = now?.last; return stop() ? { answer: `I stopped the table.${last ? ` ${still({ last })}` : ''}` } : { answer: 'I’m not collecting a table right now.' }; }
    if (act === 'pause' || act === 'resume') return { answer: hold(act === 'pause') ? (act === 'pause' ? 'I’m pausing. Say “carry on” when you like.' : 'I’m going on.') : 'I’m not collecting a table right now.' };
    touched();
    if (act === 'export') return take(wish.as);
    if (act === 'save') return keepIt(wish.name);
    if (act === 'again') {
      const l = wish.name ? lists.named(wish.name) : (now?.saved && lists.get(now.saved)) || lists.named('');
      if (!l) return { answer: wish.name ? `I have no saved list called “${wish.name}”.` : 'I have no saved list yet. Open a page and say “turn this website into a table”.', failed: true };
      return wish.when ? plan(l.id, wish.when) : again(l.id);
    }
    return null;
  }
  function stop() {
    if (looking) return looking.abort(), true;
    if (!now?.job || !['running', 'asking'].includes(now.phase)) return false;
    talk.jobs.drop(now.job.id);
    return true;
  }
  function hold(on) { const ok = !!now?.job && now.phase === 'running' && talk.jobs.pause(now.job.id, on); if (ok) touched(), changed(true); return ok; }
  function keepIt(name) {
    if (!now?.saved) return { answer: now?.phase === 'columns' ? 'I save it with its rows as soon as I have collected them. Say “start”.' : 'There is no finished table to save.' };
    if (name) lists.rename(now.saved, name), (now.name = lists.get(now.saved).name);
    changed(true);
    return { answer: `“${lists.get(now.saved).name}” is saved. Say “the same again next Monday”, and I show you what’s new.` };
  }
  voice(talk, 'webtable', { order: 7.08, brief: 'turn the list on a website into a table', match(text, info = {}) {
    if (info.practice || info.wasAsked) return null;
    const wish = understand(text, { state: recent() ? phase() || '' : '' });
    if (!wish) return null;
    if (wish.web) { const w = agent.front?.(); if (!w || (w.exe && !isBrowser(w))) return null; }
    return { care: wish.sure ? 'soon' : 'certain', all: wish.act === 'again' && wishOf(text).parts.length === 2 && /\bwhat(?:['’]s| is| has) (?:new|changed)[.!?\s]*$/i.test(text), run: async () => {
      let got;
      try { got = await follow(wish); } catch (e) {
        if (!e.short) console.error('Website table:', e.message);
        got = { answer: e.short ? e.message : said_(e), failed: true };
      }
      if (['make', 'again'].includes(wish.act) && now && home.window?.()) home.open('webtable');
      return got?.answer ? got : true;
    } };
  } });

  // --- the page --------------------------------------------------------------------------------------------------------
  const flags = (it) => { const fresh = new Set(it.diff?.fresh || []); return (i) => (fresh.has(i) ? 'new' : it.diff?.changed.has(i) ? 'changed' : ''); };
  const row = (it) => { const kind = flags(it); return (r, i) => ({ cells: r.cells, from: r.from, at: r.at, ...(kind(i) && { kind: kind(i) }), ...(it.diff?.changed.has(i) && { was: it.diff.changed.get(i) }) }); };
  function state() {
    const it = now;
    return {
      cloud: !!settings.key?.(), tasks: !!ctx.parts.tasks?.add,
      now: it && { phase: phase(), url: it.url, host: it.host, title: it.name || it.title, step: it.step || '', why: it.why || '', refused: it.refused || '', offers: it.offers || [], question: it.question || '', by: it.by || '', odd: it.why && it.by === 'pc' ? it.why : '', cost: it.cost, picture: it.phase === 'columns' ? it.picture || '' : it.live || '',
        count: it.found ? listed(it)?.count : 0, claim: it.claim || it.found?.claim || null, lists: it.found?.lists.length || 0, most: MOST,
        columns: it.recipe?.columns.map((c) => ({ name: c.name, sample: c.sample || '', detail: !!c.detail, link: c.take === 'link', fill: c.fill })) || [], key: it.recipe?.key || [],
        extra: it.phase === 'columns' && it.found ? extras(it).slice(0, 14).map((c) => ({ id: c.id, name: c.name, sample: recipes.clip(c.samples[0], 60), detail: !!c.detail })) : [],
        terms: it.terms ? { read: !!it.terms.read } : null,
        total: it.rows.length, saved: !!it.saved, file: it.file ? path.basename(it.file) : '', stopped: it.stopped || '', report: it.report || [], full: !!it.full,
        diff: it.diff && { fresh: it.diff.fresh.length, changed: it.diff.changed.size, gone: it.diff.sure ? it.diff.gone.length : null, said: told(it.diff) } },
      saved: lists.list().map((l) => ({ ...l, host: new URL(l.url).hostname.replace(/^www\./, '') })),
    };
  }
  const view = () => { sent = now?.rows.length || 0; now?.dirty?.clear(); return { ...state(), rows: now?.rows.map(row(now)) || [], gone: now?.diff?.sure ? now.gone : [] }; };
  let due = null, whole = false;
  /** While it runs only what is new is told: two thousand rows twenty times a minute would hold everything up. */
  function changed(all = false) {
    whole ||= all;
    if (due || !visitor_.active()) { if (!visitor_.active()) whole = false; return; }
    due = setTimeout(() => {
      due = null;
      if (!visitor_.active()) return;
      if (whole) { whole = false; return home.tell('webtable', view()); }
      const made = now && row(now), more = now ? now.rows.slice(sent).map((r, i) => made(r, sent + i)) : [], from = sent, edit = [...(now?.dirty || [])].filter((i) => i < from).map((i) => [i, made(now.rows[i], i)]);
      now?.dirty?.clear();
      sent = now?.rows.length || 0;
      home.tell('webtable', { ...state(), more, from, edit });
    }, 150);
    due.unref?.();
  }
  const reply = (got) => { if (got?.failed && now?.phase !== 'refused') throw Error(got.answer); return { ...view(), said: got?.answer || '' }; }, quiet = (got) => ({ ...reply(got), said: '' }); // what the page shows itself is not said as well
  const mustRun = async () => { if (!talk.active) await ctx.wake?.({ quiet: true }); if (!talk.active) throw oops('Wake me first.'); };
  const visitor_ = page(ctx, 'webtable', {
    view,
    async begin({ url = '', wish = '' }) { await mustRun(); return quiet(await begin(String(url).slice(0, 2000), { wish: String(wish).slice(0, 300) })); },
    change({ act, name = '', to = '' }) {
      if (!['add', 'drop', 'rename', 'other'].includes(act)) throw oops('I don’t know that step.');
      const it = columnsOnly();
      if (act === 'add') { const c = extras(it).find((x) => x.id === name); if (!c) throw oops('That column is not there any more.'); return quiet(change({ act, names: [c.name] })); }
      if (act === 'drop' && it.recipe.columns.length < 2) throw oops('One column has to stay.');
      return quiet(change({ act, names: [String(name)], name: String(name), to: String(to).slice(0, 60) }));
    },
    async start() { await mustRun(); return quiet(start()); },
    pause({ on }) { hold(on === true); return view(); },
    stop() { stop(); return view(); },
    clear() { if (!now || !['running', 'asking'].includes(now.phase)) looking?.abort(), (now = null); return view(); },
    async take({ as }) { if (!['xlsx', 'csv', 'sheets'].includes(as)) throw oops('I don’t know that kind of file.'); return reply(await take(as)); },
    async again({ id }) { await mustRun(); return quiet(again(String(id))); },
    plan({ id, when: said }) { return reply(plan(String(id), String(said).slice(0, 80))); },
    name({ id, name }) { const l = lists.rename(String(id), name); if (l && now?.saved === l.id) now.name = l.name; return view(); },
    forget({ id }) { forgotten = lists.drop(String(id)); if (now?.saved === id) now.saved = ''; return view(); },
    restore() { if (forgotten) lists.restore(forgotten); forgotten = null; return view(); },
    /** Only addresses that stand in the table, or that the site offers itself. */
    async open({ url }) {
      const mine = now && (url === now.url || now.offers?.some((o) => o.url === url) || now.rows.some((r) => r.from === url || r.cells.includes(url)));
      if ((!mine && !lists.list().some((l) => l.url === url)) || !/^https?:/.test(url)) throw oops('That address is not in the table.');
      await (ctx.openLink || ((u) => ctx.shell.openExternal(u)))(url);
    },
  });
  let forgotten = null;

  talk.on('account-changed', () => { stop(); now = null; });
  ctx.onQuit?.(() => { looking?.abort(); clearTimeout(due); });
  agent.webtable = { begin: (url) => begin(url), show: () => home.open('webtable') }; // for ../packs/reading.js
  return {
    list: () => lists.list().map((l) => ({ id: l.id, name: l.name, at: l.at })), drop: (id) => lists.drop(id), restore: (x) => lists.restore(x),
    begin, start, change, take, again, follow, saved: () => lists.saved(), get now() { return now; },
  };
};
