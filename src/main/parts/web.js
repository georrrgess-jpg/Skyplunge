'use strict';
// Web jobs that leave the user's mouse alone. Each is one more thing "on the
// side" in jobs.js, which keeps it in the list on the bar, in line, within the
// limit and stoppable. Here it gets its browser, its model, and a place for
// what it brings back: the page "web" in Bob's window.
//
//   agent.web.start(text, { title, own })   begins one, or puts it in line
//   showBrowser(), openPage()               for the user
const path = require('path');
const { read } = require('../web/phrases');
const { read: load, write } = require('../safe-file');
const { saveExport, shareExports } = require('../save-once');
const { plain, tsv, html } = require('../web/result');

const KEPT = 20; // results
const LINGER_MS = 5 * 60e3; // so long the last page stays, for "show me the browser"
const QUESTION_MS = 5 * 60e3;
const FRESH_MS = 3 * 60e3; // for so long "show me" is about the last result
const WAITS = [800, 3000, 8000]; // before it is tried again, when OpenAI or the line does not answer
const HINTS = 3; // times that he says how to see a result

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const bar = (s) => String(s || '').replace(/\|/g, '/').replace(/\s+/g, ' ');

/** The result as Markdown, for the model and for `insert`. */
function asText({ result, table }) {
  if (!table) return result;
  const named = table.head.some(Boolean), links = table.rows.some((r) => r.href);
  const line = (cells) => `| ${cells.map(bar).join(' | ')} |`;
  const head = [...(named ? table.head : table.head.map((_, n) => `Column ${n + 1}`)), ...(links ? ['Link'] : [])];
  return [result, [line(head), line(head.map(() => '---')), ...table.rows.slice(0, 100).map((r) => line([...r.cells, ...(links ? [r.href] : [])]))].join('\n')].filter(Boolean).join('\n\n');
}

module.exports = (ctx) => {
  const { app, agent, talk, home } = ctx, { jobs } = talk;
  const file = path.join(app.getPath('userData'), 'web.json');
  const live = new Map(); // job id -> { job, helper, waiting, step, picture }
  const saving = shareExports();
  const ready = new Map(); // result id -> a filled-in page; it is theirs until they close it, whatever else he does
  let browser = null, last = null, told = null, watching = null;
  let saved = { results: [], accounts: [], keep: true, hints: 0 };
  try {
    const { results, accounts, ...rest } = load(file) || {};
    const list = (all, fits) => (Array.isArray(all) ? all.filter(fits) : []);
    saved = { ...saved, ...rest, results: list(results, (r) => r?.id && typeof r.result === 'string'), accounts: list(accounts, (a) => typeof a === 'string') };
  } catch {}
  let writing = Promise.resolve();
  const save = () => (writing = writing.then(() => write(file, JSON.stringify(saved))).catch((e) => console.error('Web results:', e.message)));

  /** The browser is only started once there is something for it to do. */
  function engine() {
    if (browser) return browser;
    const { Browser } = ctx.Browser ? ctx : require('../web/browser');
    return (browser = new Browser({
      ask: askUser, downloads: () => app.getPath('downloads'),
      inspect: (item) => ctx.parts?.guard?.browser?.(item),
      allow: app.isPackaged ? [] : (process.env.BOB_WEB_ALLOW || '').split(',').filter(Boolean), // pages on this PC, for tests only
      workArea: () => ctx.eyes.current().workArea, icon: path.join(ctx.ROOT, 'assets', 'icon.png'),
      onSaved: ({ file: where, ok, reused }) => say(!ok ? 'That file could not be saved.' : reused ? `${short(path.basename(where), 60)} is already in your Downloads.` : `Saved ${short(path.basename(where), 60)} to your Downloads.`),
    }));
  }

  // --- talking to the user -------------------------------------------------------------
  const quiet = () => !talk.speaking && !talk.spoken.length && !talk.held && !agent.approval && !talk.voice?.talking?.();
  async function say(text, { signal, by } = {}) {
    for (let i = 0; i < 200 && talk.active && !signal?.aborted && !quiet(); i++) await sleep(150);
    if (!talk.active || signal?.aborted) return;
    agent.remember('bob', text);
    talk.lastTalk = Date.now();
    talk.cameUp?.();
    talk.emit('caption', { kind: agent.running ? 'say' : 'done', text, ...(by ? { by } : {}) });
  }

  /** There is one place for a question, so it waits until nothing else is asked or done. */
  async function askUser(question, signal) {
    if (ctx.parts.crew?.asking) return ctx.parts.crew.asking.ask(question, signal);
    for (const end = Date.now() + QUESTION_MS; agent.running || !quiet(); await sleep(200)) if (Date.now() > end || !talk.active || signal?.aborted) return false;
    if (!talk.active) return false;
    agent.halted = false; // an earlier stop is over
    const { yes } = await agent.askApproval(question);
    if (!agent.running) talk.setState('ready');
    return yes;
  }

  /** The limit counts for this as well. The job with the mouse asks about it itself when it gets there. */
  async function allowed(signal) {
    for (const end = Date.now() + 60e3; agent.spent >= agent.limit; await sleep(300)) {
      if (signal.aborted) return;
      if (!agent.running && quiet()) {
        agent.halted = false;
        const yes = await agent.withinBudget();
        if (!agent.running) talk.setState('ready');
        if (yes) return;
      }
      if (agent.running && Date.now() < end) continue;
      throw new Error('there was not enough left of the limit for it');
    }
  }

  // --- one job ----------------------------------------------------------------------------
  /** One reply of the model, in a lane of its own at the cheaper rate, as for research on the side. */
  async function think(job, body, { signal, asked, stuck, kind = 'browse' }) {
    const { thrift, socket } = agent;
    const { session, ledger } = thrift;
    for (let tries = 0; ; ) {
      await allowed(signal);
      signal.throwIfAborted();
      if (session !== thrift.session) throw new Error('The previous session ended.');
      // A body may be made anew for each try, as what OpenAI does not take is left out then, and may name its own model.
      const request = { model: thrift.pick({ asked, stuck, strong: stuck >= 2 }).model, store: false, service_tier: 'default', ...(typeof body === 'function' ? body() : body) }, { model } = request;
      let all = '', billed = false;
      const charge = (r) => {
        billed = true;
        jobs.charge(job, model, r, session, ledger);
      };
      try {
        const response = await socket.create(request, { signal, aside: true, onLate: charge, beforeSend: () => agent.checkBudget(), onDelta: (type, delta) => type === 'text' && (all += delta) });
        charge(response);
        thrift.proven(kind);
        return all || (response.output || []).filter((o) => o.type === 'message').flatMap((o) => o.content).map((c) => c.text || '').join(' ');
      } catch (e) {
        // The socket already reconnects once before the first event. Never
        // buy another copy of a charged step or act on a partial command.
        if (signal.aborted || billed) throw e;
        if (all.trim() || e.cut) {
          // Unless there is no internet at all: nothing of the reply has been acted on, so it can be had once more.
          if (e.code !== 'network' || job.scrapped || !(await jobs.line.gone())) throw e;
          job.scrapped = true;
          tries = Math.max(tries, 1);
        }
        if (thrift.concede(e, request, kind)) continue;
        if (e.code === 'rate') jobs.easeOff();
        if (e.code === 'network' && tries >= 1 && (job.outages || 0) < 3) {
          job.outages = (job.outages || 0) + 1;
          if (!(await jobs.online(job, signal))) throw Object.assign(new Error('the internet didn’t come back'), { code: 'network' });
          tries = 0;
          continue;
        }
        if (tries >= WAITS.length || !['network', 'incomplete', 'rate', 'busy'].includes(e.code)) throw e;
        job.detail = e.code === 'network' ? 'Waiting for the internet' : 'OpenAI is busy, trying again';
        jobs.show();
        await require('node:timers/promises').setTimeout(Math.max(WAITS[tries++], Math.min(20000, e.after || 0)), undefined, { signal });
      }
    }
  }

  /** Something that only they can do. The window comes up, and goes away again when it is done. */
  async function handOver(run, { what, tab, signing, most, over }, signal) {
    let answer;
    const answered = new Promise((resolve) => (answer = resolve));
    run.waiting = { what, on: () => answer('done') };
    run.tab = tab;
    tab.onClosed = () => answer('closed');
    tab.show([{ label: 'Carry on, Bob', click: () => answer('done') }]);
    const stop = () => answer('stopped');
    signal.addEventListener('abort', stop, { once: true });
    const by = setTimeout(() => answer('late'), most);
    let looking = false;
    const look = setInterval(async () => {
      if (looking) return;
      looking = true;
      if (await over().catch(() => false)) answer('done');
      looking = false;
    }, 1000);
    say(`I need you in my browser: ${what.replace(/[.\s]+$/, '')}. ${signing ? 'I never see your password. ' : ''}I’ll carry on when you’re done.`, { signal, by: run.job.by });
    changed();
    const how = await answered;
    clearTimeout(by);
    clearInterval(look);
    signal.removeEventListener('abort', stop);
    tab.onClosed = null;
    tab.hide();
    run.waiting = null;
    changed();
    return how;
  }

  async function work(job, signal) {
    const { Helper } = require('../web/helper');
    if (job.retried && job.card) saved.results = saved.results.filter((r) => r.id !== job.card.id), (job.card = null); // what the first try said is no result
    const run = { job, began: Date.now(), step: 'Starting', helper: null, waiting: null, picture: '' };
    live.set(job.id, run);
    const helper = (run.helper = new Helper({
      browser: engine(), accounts: () => saved.accounts, spent: () => job.spent.usd,
      ask: (body, options) => think(job, body, options),
      on: {
        step: (text) => {
          run.step = job.detail = text;
          jobs.show();
          changed();
        },
        turn: async () => (jobs.counted(job, helper), { waited: (await jobs.hold(job, signal)) + jobs.lostTime(job), said: jobs.heard(job) }),
        spot: (spot) => {
          job.spot = { ...spot, at: Date.now() };
          agent.crew?.changed();
        },
        user: (what) => jobs.duringWait(job, signal, () => handOver(run, what, signal)),
        touched: () => ((job.touched = true), jobs.show()), // noted before it presses anything, for after a crash
        account: (host) => {
          if (!host || saved.accounts.includes(host)) return;
          saved.accounts.push(host);
          save();
        },
      },
    }));
    job.found = () => helper.found(); // "what have you found so far?", see ../crew/stand.js
    job.satisfy = () => (helper.satisfied = true);
    changed();
    let kept = null;
    try {
      const out = await helper.run(job.text, signal, jobs.givenTo(job), job.opening);
      if (signal.aborted) throw new Error('stopped');
      kept = out.tab;
      return finish(run, out);
    } finally {
      job.harmless = !helper.touched;
      live.delete(job.id);
      helper.close(kept);
      changed();
      tidy();
    }
  }

  function finish({ job, began, helper }, out) {
    const result = {
      id: `${Date.now()}`, title: job.title, ask: job.text, at: Date.now(), kind: out.kind, spoken: out.spoken, result: out.result, table: out.table, sources: out.sources,
      usd: job.spent.usd, steps: helper.steps, seconds: Math.round((Date.now() - began) / 1000),
    };
    saved.results = [result, ...saved.results].slice(0, KEPT);
    if (out.kind === 'ready') {
      const { tab } = out;
      ready.set(result.id, tab);
      tab.onClosed = () => {
        ready.delete(result.id);
        tab.close();
        tidy();
        changed();
      };
      tab.show();
    } else {
      drop();
      const { tab } = out;
      if (tab) last = { tab, id: result.id, timer: setTimeout(() => last?.tab === tab && !tab.shown && drop(), LINGER_MS) };
    }
    told = { id: result.id, at: Date.now(), request: talk.request || 0 };
    job.data = { table: out.table, text: out.result }; // the rows themselves, for whoever goes on from here
    job.card = { type: 'web', id: result.id, title: result.title, rows: out.table?.rows.length || 0, ready: out.kind === 'ready' };
    // Nobody can guess that there is more to it than the sentence.
    const more = !job.group && out.kind === 'done' && !job.own && (out.table || out.result.length > 60) && saved.hints < HINTS;
    if (more) saved.hints++;
    save();
    const spoken = out.kind === 'ready' ? `${out.spoken.replace(/[.\s]*$/, '.')} The last press is yours.` : out.spoken;
    return `${spoken}${more ? ' Say “show me” to see it all.' : ''}\n\n${asText(out) || out.spoken}`;
  }

  /** Lets go of the page of the last job. */
  function drop() {
    if (!last) return;
    clearTimeout(last.timer);
    const { tab } = last;
    last = null;
    tab.close();
    tidy();
    changed();
  }
  /** When "Stay signed in" is off, nothing of a site is left once no page is in use. */
  function tidy() {
    if (saved.keep || live.size || ready.size) return;
    if (saved.accounts.length) saved.accounts = [];
    save();
    browser?.clear().catch((e) => console.error('Web browser:', e.message));
  }

  const start = (text, options = {}) => jobs.aside(text, { ...options, work, kind: 'web' });

  // --- the page in Bob's window ---------------------------------------------------------------
  const view = () => ({
    live: jobs.asides.filter((j) => j.work === work).map((j) => {
      const run = live.get(j.id);
      return { id: j.id, title: j.title, ask: j.text, step: run?.step || 'Waiting for its turn', steps: run?.helper?.steps || 0, usd: j.spent.usd, waiting: run?.waiting?.what || '', shown: !!shownTab(run), picture: run?.picture || '' };
    }),
    results: saved.results.map((r) => ({ ...r, open: last?.id === r.id, ready: ready.has(r.id) })),
    accounts: saved.accounts, keep: saved.keep,
  });
  const tabOf = (run) => run?.tab?.alive && run.waiting ? run.tab : run?.helper?.page?.tab;
  const shownTab = (run) => !!tabOf(run)?.shown;

  let due = null;
  function changed() {
    if (due || !home?.window()) return;
    due = setTimeout(() => {
      due = null;
      home.tell('web', view());
    }, 60);
  }
  /** Small pictures of what is going on, only while somebody has the page open. */
  function watch() {
    if (watching) return;
    watching = setInterval(async () => {
      if (!home.window() || !live.size) {
        clearInterval(watching);
        watching = null;
        return;
      }
      for (const run of live.values()) {
        const picture = await tabOf(run)?.picture(480, 62).catch(() => '');
        if (picture && picture !== run.picture) (run.picture = picture), changed();
      }
    }, 1500);
  }

  const openPage = () => home.open('web');
  /**
   * @param id of a job or a result; without it whatever is most worth seeing
   * @returns false when there is no such page
   */
  function showBrowser(id = null) {
    const runs = [...live.values()], run = id ? live.get(id) : runs.find((r) => r.waiting) || runs.find((r) => tabOf(r)?.alive);
    const tab = run ? tabOf(run) : id ? ready.get(id) || (last?.id === id && last.tab) : [...ready.values()].at(-1) || last?.tab;
    if (!tab?.alive) return false;
    if (last?.tab === tab) tab.onClosed = drop;
    tab.show(run?.waiting ? [{ label: 'Carry on, Bob', click: run.waiting.on }] : [{ label: 'Hide', click: () => tab.hide() }]);
    changed();
    return true;
  }
  function hideBrowser() {
    const shown = [...[...live.values()].filter((r) => !r.waiting).map(tabOf), ...ready.values(), last?.tab].filter((t) => t?.alive && t.shown);
    shown.forEach((t) => t.hide());
    changed();
    return shown.length > 0;
  }

  const find = (id) => {
    const r = saved.results.find((x) => x.id === String(id));
    if (!r) throw new Error('That result is no longer there.');
    return r;
  };
  const words = (r) => [r.spoken, plain(r.result)].filter(Boolean).join('\n\n');
  let gone = null; // the result that was taken away last
  const handlers = {
    /** It is there again, in its place. Its page was closed and stays so. */
    restore: () => {
      if (!gone) throw new Error('That can’t be brought back any more.');
      saved.results = saved.results.toSpliced(gone.at, 0, gone.result).slice(0, KEPT);
      gone = null;
      save();
      return view();
    },
    state: () => (watch(), view()),
    start: async (text) => {
      const t = String(text || '').trim().slice(0, 2000);
      if (t.length < 3) throw new Error('Say what I should look for.');
      if (!ctx.settings.key?.()) throw new Error('Add your OpenAI key in Settings first.');
      if (!talk.active) await ctx.wake({ quiet: true });
      if (!talk.active) throw new Error('Wake me first.');
      talk.by = null;
      start(t.charAt(0).toUpperCase() + t.slice(1));
      watch();
      return view();
    },
    drop: (id) => (jobs.drop(String(id)), view()),
    show: (id) => {
      if (!showBrowser(id ? String(id) : null)) throw new Error('That page is closed by now.');
    },
    hide: () => void hideBrowser(),
    on: (id) => void live.get(String(id))?.waiting?.on(),
    /** Only addresses that this result holds, in the user's own browser. */
    open: async ({ id, url }) => {
      const r = find(id), mine = new Set([...r.sources.map((s) => s.url), ...(r.table?.rows || []).map((x) => x.href), ...[...r.result.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1])]);
      if (!mine.has(url) || !/^https?:/.test(url)) throw new Error('That address is not in the result.');
      await (ctx.openLink || ((u) => ctx.shell.openExternal(u)))(url);
    },
    copy: async (id) => {
      const r = find(id);
      await (r.table ? ctx.clip.leave(tsv(r.table), html(r.table)) : ctx.clip.leave(words(r)));
    },
    /** Into Documents\\Bob. @param as the kind of file, or the plain one that everything opens  @param show opens it in its program */
    save: async (what) => {
      const { id, as = '', show = false } = typeof what === 'object' && what ? what : { id: what }, r = find(id);
      const result = { title: r.title, line: r.spoken, text: r.result, table: r.table, sources: r.sources, print: ctx.print };
      const format = String(as) || (r.table ? 'csv' : 'txt'), folder = path.join(app.getPath('documents'), 'Bob');
      const where = await saving(JSON.stringify([folder, format, result]), () => saveExport(folder, (dir) => require('../crew/save').save(result, { dir, as: format })));
      if (show) await require('../crew/save').show(where, ctx.files?.open || ctx.shell.openPath);
      return where;
    },
    remove: (id) => {
      const at = saved.results.findIndex((r) => r.id === String(id));
      if (at >= 0) gone = { at, result: saved.results[at] };
      saved.results = saved.results.filter((r) => r.id !== String(id));
      if (last?.id === String(id)) drop();
      ready.get(String(id))?.onClosed();
      save();
      return view();
    },
    signOut: async (host) => {
      if (!saved.accounts.includes(host)) throw new Error('That site is not in the list.');
      await engine().forget(require('../web/address').siteOf(`https://${host}`));
      saved.accounts = saved.accounts.filter((h) => h !== host);
      save();
      return view();
    },
    keep: (on) => {
      saved.keep = on === true;
      tidy();
      save();
    },
    clear: async () => {
      jobs.asides.filter((j) => j.work === work).forEach((j) => jobs.drop(j.id));
      drop();
      [...ready.values()].forEach((tab) => tab.onClosed());
      gone = null;
      saved = { ...saved, results: [], accounts: [] };
      await save();
      await engine().clear();
      return view();
    },
  };
  home?.page('web', handlers);

  // --- by voice -----------------------------------------------------------------------------------
  const waiting = () => [...live.values()].find((r) => r.waiting);
  const recent = () => told && Date.now() - told.at < FRESH_MS;
  talk.use({
    order: 18, // before jobs.js, which would ask the model alone
    match(text) {
      const said = read(text);
      if (!said) return null;
      const done = (answer) => ({ answer, voice: answer });
      if (said.act === 'start') return jobs.room ? { care: 'soon', run: async () => ({ spent: start(said.text).spent, answer: 'Sure, I’ll do that in my own browser. Carry on.' }) } : null;
      if (said.act === 'on') return waiting() ? { care: 'soon', run: async () => (waiting()?.waiting.on(), done('Thanks, I’ll carry on.')) } : null;
      if (said.act === 'browser') return live.size || last || ready.size ? { care: 'soon', run: async () => (showBrowser() ? done('Here it is.') : null) } : null;
      if (said.act === 'hide') return live.size || last || ready.size ? { care: 'soon', run: async () => (hideBrowser() ? done('Okay.') : null) } : null;
      // "Show me" alone can only be the result when that was the last thing that came up.
      if (!saved.results.length || !recent() || (said.act === 'it' && (talk.request || 0) - told.request > 1)) return null;
      return { care: 'soon', run: async () => (openPage(), done('Here you go.')) };
    },
  });

  ctx.onQuit?.(() => {
    clearInterval(watching);
    clearTimeout(last?.timer);
    browser?.close();
  });
  const api = { start, work, showBrowser, hideBrowser, openPage, view, handlers, live, engine, results: () => saved.results, close: () => browser?.close(), saving: () => writing, think, askUser, say, tabOf };
  agent.web = api;
  return api;
};
