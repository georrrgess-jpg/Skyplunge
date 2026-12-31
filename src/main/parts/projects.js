'use strict';
// The user's own software projects: what is in them, what went wrong, a small change, their tests and git, all done from the
// files themselves, without the mouse and mostly without the model. The work is in ../code; this ties it to what is said,
// to the jobs beside others, to the one question before a change, and to "undo that".
//
//   ctx.parts.projects.list(), .drop(id)     which projects he has worked in, and what he may run there without asking again
//   ctx.parts.projects.engineer, .which      for other parts
const { late } = require('../late');
const path = require('path');
const { Finder } = require('../craft/find');
const { run } = require('../craft/run');
const { Git } = late(() => require('../code/git'));
const { Commands } = late(() => require('../code/commands'));
const { Which, flat } = require('../code/which');
const { Engineer } = late(() => require('../code/engineer'));
const { understand, plain } = require('../code/words');
const { key } = require('../code/files');
const { explain } = late(() => require('../code/trace'));
const { read: load, writeSync } = require('../safe-file');
const { stamp } = require('../undo/hands');
const { voice } = require('../daily/common');

const MOST = 30, WARM_MS = 40e3;
const THAT_MS = 5 * 60e3, ASK_MS = 2 * 60e3; // so long "undo that" and an answer to his question are about this
const BACK = /^(?:undo|revert|reverse|take back)(?: (?:that|it|this|the last (?:one|thing|step|change)))?$|^take (?:that|it) back$/i;
const YES = /^(?:yes|yeah|yep|sure|ok|okay|please|please do|go ahead|do it|do that)(?:[, ]+(?:please|do|do it|do that|go ahead|find out(?: why)?|bob))*$/i;
const DOING = { fix: 'Changing the code', why: 'Finding out why it fails', run: 'Running it', commit: 'Committing', settle: 'Settling the conflicts', hunt: 'Finding the commit that broke it', push: 'Pushing', pull: 'Getting the newest', error: 'Looking into the error' };
const mayPass = /^(?:branch|status|today|restore|push|pull|switch|where|run|why|error|look|stash|unstash|commit|discard|conflicts|settle|take|stop|finish|tag|merge|branches)$/;

/** What he keeps: the folders he has worked in, and for each the commands that were allowed as they were written then. */
class Store {
  constructor(file, now = Date.now) {
    Object.assign(this, { file, now });
    this.items = (load(file, { fits: (v) => Array.isArray(v?.projects) })?.projects || []).filter((p) => typeof p?.dir === 'string' && path.isAbsolute(p.dir)).map((p) => ({ dir: p.dir, at: Number(p.at) || 0, ok: Array.isArray(p.ok) ? p.ok.filter((o) => typeof o?.what === 'string' && typeof o.stamp === 'string') : [] }));
  }
  save() { writeSync(this.file, JSON.stringify({ version: 1, projects: this.items.map(({ dir, at, ok }) => ({ dir, at, ok })) })); }
  get(dir) { return this.items.find((p) => key(p.dir) === key(dir)) || null; }
  used(dir) {
    const p = this.get(dir) || { dir, ok: [] };
    p.used = this.now(); // since he was started, for "at their code right now"
    const old = this.items[0] !== p || this.now() - (p.at || 0) > 60e3;
    p.at = this.now();
    this.items = [p, ...this.items.filter((x) => x !== p)].slice(0, MOST);
    if (old) this.save();
  }
  ok(dir, cmd) { return !!this.get(dir)?.ok.some((o) => o.what === cmd.what && o.stamp === cmd.stamp); }
  allow(dir, cmd) {
    if (!this.get(dir)) this.used(dir);
    const p = this.get(dir);
    p.ok = [...p.ok.filter((o) => o.what !== cmd.what), { what: cmd.what, stamp: cmd.stamp }].slice(-20);
    this.save();
  }
  drop(id) { this.items = this.items.filter((p) => p.dir !== id); this.save(); }
}

module.exports = (ctx) => {
  const { app, agent, talk, settings, input } = ctx, { jobs } = talk;
  const folder = (n) => { try { return app.getPath(n) || ''; } catch { return ''; } }, home = ctx.code?.home || folder('home') || require('os').homedir();
  const store = new Store(path.join(app.getPath('userData'), 'projects.json')), finder = ctx.code?.finder || new Finder(), roaming = process.env.APPDATA || path.join(home, '.config');
  const git = new Git({ finder }), commands = new Commands({ finder, start: run });
  const which = new Which({
    home, places: ctx.code?.places || [folder('documents')].filter(Boolean), windows: () => { const all = input?.listWindows?.() || []; return [...all.filter((w) => w.front), ...all.filter((w) => !w.front)]; },
    recent: () => store.items, editors: ctx.code?.editors || ['Code', 'Cursor', 'Code - Insiders', 'Windsurf', 'VSCodium'].map((n) => path.join(roaming, n, 'User', 'workspaceStorage')),
  });
  const engineer = new Engineer({ git, commands, which, store, start: run });
  if (!process.env.BOB_TEST) {
    const timer = setTimeout(() => which.warm().catch(() => {}), WARM_MS); // so that a name of a project is known when it is said
    timer.unref?.();
    ctx.onQuit?.(() => clearTimeout(timer));
  }

  // --- undo ---------------------------------------------------------------------------------------------------------
  const undo = () => ctx.parts.undo?.inside;
  /** An entry in the history that only begins with the first change. */
  function book(text) {
    let entry = null, said = '';
    const { journal } = undo() || {}, open = () => (entry ||= undo().beside(text));
    return {
      get keeps() { return !!journal && journal.days() > 0; }, get job() { return entry?.job || null; },
      async before(p) {
        if (!journal) return null;
        if (p.fresh) return journal.step(open().job, { op: 'made', how: 'text', to: p.file, time: Date.now() });
        const before = { ...(await stamp(p.file)), hash: p.was.hash }, copy = await journal.keep(open().job, p.file);
        return copy ? journal.step(entry.job, { op: 'doc', file: p.file, copy, before }) : null;
      },
      async after(p, step) {
        if (!step) return;
        const now = await stamp(p.file);
        journal.mark(entry.job, step, step.op === 'made' ? { stamp: now } : { after: { ...now, hash: require('../code/files').hash(p.data) } });
      },
      failed(step) { if (step) journal.mark(entry.job, step, { failed: true }); },
      say(text) { said = text; },
      over(outcome, usd = 0) { entry?.over({ said, outcome, usd, turns: 0 }); },
    };
  }

  let last = null; // what was done last here, for "undo that": { dir, name, got, entry, request, at }
  let waiting = null; // what he has asked back: { among, wish, text } which project, { offer } whether to go on, { branch }
  const fresh = (x, ms) => x && Date.now() - x.at < ms && talk.request - x.request <= 1;
  const always = () => settings.get('approval') === 'always', never = () => settings.get('approval') === 'never';
  /** Whether a question has to be put at all: `always` ones whatever the settings say, `small` ones only when they want to be asked everything. */
  const needless = ({ always: must = false, small = false } = {}) => (small ? !always() : never() && !must);

  /** The end of one wish: what is said, and what "undo that" and "yes" would mean now. */
  function over(wish, p, got, entry, text) {
    if (got && (got.undo || entry)) last = { ...p, got, entry, request: talk.request, at: Date.now() };
    if (got?.offer) waiting = { offer: { do: got.offer }, p, text, request: talk.request, at: Date.now() };
    return got;
  }
  const plainly = (e) => { const t = String(e.message || e).replace(/[.\s]*$/, '.'); return t.charAt(0).toUpperCase() + t.slice(1); };

  // --- in the middle of the talk --------------------------------------------------------------------------------------
  async function now(text, wish, p) {
    const { epoch } = talk, ctl = new AbortController(), watch = setInterval(() => talk.epoch !== epoch && ctl.abort(), 100), b = book(text);
    const ask = async (q, how) => {
      if (needless(how)) return true;
      if (!agent.running) agent.halted = false; // an earlier stop is over
      return (await agent.askApproval(q)).yes;
    };
    talk.setState('acting', DOING[wish.do] || (p.name ? `Looking into ${p.name}` : 'Looking at it'));
    let got = null;
    try {
      got = await engineer.run(wish, { ...p, ask, signal: ctl.signal, book: b, show, step: (s) => talk.epoch === epoch && talk.setState('acting', s) });
      if (talk.epoch !== epoch) return true;
      b.say(got?.said || '');
      if (!got) return { answer: 'Okay, I left it.' };
    } catch (e) {
      if (talk.epoch !== epoch || ctl.signal.aborted) return true;
      if (!e.said) console.error('Projects:', e);
      return { answer: e.said ? plainly(e) : 'Something went wrong there. Look at it before you go on, I’m not sure how far it got.', mood: 'sad' };
    } finally {
      clearInterval(watch);
      b.over(got ? 'done' : 'stopped');
    }
    over(wish, p, got, b.job, text);
    return got.missing && !got.said ? null : { answer: got.detail ? `${got.said}\n\n${got.detail}` : got.said, voice: got.said };
  }
  const show = (text) => talk.emit('caption', { kind: 'say', text, voice: '' });

  // --- as a job beside the others ---------------------------------------------------------------------------------------
  const work = (wish, p) => async (job, signal) => {
    const b = book(job.text), step = (text) => { job.detail = text; (job.steps ||= []).push(text); jobs.show(); };
    const ask = async (q, how) => {
      if (needless(how)) return true;
      const yes = await jobs.duringWait(job, signal, () => ctx.parts.crew.ask(q, signal, job));
      if (!yes && job.unanswered) throw Object.assign(new Error('I needed your answer.'), { cancelled: true });
      return yes;
    };
    const think = settings.key?.() ? (messages, { first, stuck }) => ctx.parts.web.think(job, { input: messages, reasoning: { effort: first || stuck ? 'low' : 'none' } }, { signal, asked: job.text, stuck, kind: 'code' }) : null;
    let got = null;
    try {
      if (!think && /^(?:fix|why|settle|error)$/.test(wish.do)) throw Object.assign(new Error('I need your OpenAI key for that, in the settings'), { said: true });
      got = await engineer.run(wish, { ...p, ask, think, step, show, signal, book: b });
    } catch (e) {
      if (signal.aborted || e.cancelled) throw e;
      if (!e.said) { console.error('Projects:', e); throw e; }
      got = { said: plainly(e), failed: true };
    } finally {
      b.say(got?.said || '');
      b.over(signal.aborted ? 'stopped' : got && !got.failed ? 'done' : 'failed', job.spent.usd);
      if (b.job) Object.assign(job, { book: b.job, changed: true });
    }
    if (got?.changed || got?.undo) job.changed = true;
    over(wish, p, got, b.job, job.text);
    if (!got) return 'Okay, I left it.';
    job.data = { table: null, text: got.known || '', files: (got.changed || []).map((f) => path.join(p.dir, f)) };
    return got.detail ? `${got.said}\n\n${got.detail}` : got.said;
  };
  const start = (text, wish, p, more = {}) => jobs.aside(text, { title: `${DOING[wish.do] || 'Working'} in ${p.name}`, ...more, kind: 'craft', work: work(wish, p), mark: { ...more.mark, answers: true } });

  // --- what is said -----------------------------------------------------------------------------------------------------
  const HINT = /\b(?:cron\w*|regex\w*|regular expression|docker\w*|json|workflows?|pipeline|requirements|git\w*|commit\w*|branch\w*|tests?|testing|code\w*|repo\w*|project|push\w*|pull|stash|unstash|unstage|merge|rebase|conflicts?|tag|build|builds|compile|lint\w*|npm|error|exception|trace\w*|crash|fail\w*|switch|check ?out|change[ds]?|changes|edits|work|deleted|restore|recover|where|which file|what file|history|version|went wrong|in|to|from)\b/i;

  /** @returns { wish, p: { dir, name } } or { wish, ask } or null when it is none of this */
  function meant(text, { quick = false } = {}) {
    if (!HINT.test(text)) return null;
    const among = which.known(), names = which.named(text, among).filter((x) => !x.path).map((x) => x.name), wish = understand(text, { names });
    if (!wish || (wish.near && !which.coding())) return null;
    if (wish.do === 'error' && !/^(?:code|cursor|windsurf|vscodium|windowsterminal|powershell|pwsh|cmd|conhost|openconsole|bash|mintty|git-bash|alacritty|wezterm-gui|devenv|\w+64)$/i.test(front()?.exe || '')) return null;
    if (quick) return { wish };
    if (wish.free) return { wish, p: { dir: '', name: '' } }; // it is all in the sentence
    const p = which.pick(text);
    if (wish.do === 'error') return { wish, p: p.dir ? p : { dir: '', name: '' } }; // what stands in the terminal says the rest
    if (p.dir) return { wish, p };
    // Without a project to be found, only what can be nothing else is worth a question.
    return wish.near || !p.among.length && mayPass.test(wish.do) && !/\bgit\b|\bcommit|\bbranch/i.test(text) ? null : { wish, ask: p.ask, among: p.among };
  }
  const front = () => (input?.listWindows?.() || []).find((w) => w.front);

  async function begin(text, wish, p) {
    waiting = null;
    if (wish.do === 'error') {
      const w = front(), shown = w && (await ctx.uia?.text?.(w.id, { tail: true }).catch(() => '')) || '', there = which.inText(shown);
      if (there) p = there;
      const e = explain(shown, p.dir ? { dir: p.dir, files: await engineer.files(p.dir) } : { files: [], dir: '' });
      if (!e.known && (!p.dir || !e.own)) return null; // for whoever can look at the screen
      if (e.known) return { answer: e.known.say };
      Object.assign(wish, { text: shown, deep: true });
    }
    if (wish.do === 'moveCommit' && !wish.to) return asked({ branch: { ...wish }, p, text }, 'Which branch should it go to? Say the name of one, or of a new one.');
    if (!engineer.long(wish)) return now(text, wish, p);
    start(text, wish, p);
    const said = { fix: `I’ll look into it in ${p.name} and show you the change first.`, why: `I’ll find out, in ${p.name}.`, run: '', commit: '', settle: 'I’ll go through them, and ask you about each that isn’t clear.', hunt: 'I’ll look for it. That can take a few minutes; you can go on working.', error: 'I’ll look into it.' }[wish.do];
    return said ? { answer: said } : true;
  }
  function asked(what, question, acts) {
    waiting = { ...what, request: talk.request, at: Date.now() };
    return { answer: question, ...(acts?.length ? { acts } : {}) };
  }

  /** Whether this is the answer to what he has just asked back. */
  function reply(text) {
    if (!fresh(waiting, ASK_MS)) return null;
    const t = plain(text), w = waiting;
    if (w.offer) return YES.test(t) || YES.test(String(text).trim().replace(/[.!]$/, '')) ? { care: 'certain', run: () => begin(w.text, w.offer, w.p) } : null;
    if (w.branch) { const m = /^(?:(?:to|on|onto) )?(?:the |a )?(?:new )?(?:branch )?(?:called |one called )?["“]?([\w][\w./#-]*(?: [\w-]+){0,2}?)["”]?(?: branch)?$/i.exec(t); return m && !/^(?:no|nope|never|cancel|stop|forget|leave|nothing|none|what|why|how|open|show)\b/i.test(t) ? { care: 'certain', run: () => begin(w.text, { ...w.branch, to: m[1] }, w.p) } : null; }
    const said = ` ${flat(t)} `, hits = (w.among || []).filter((p) => p.words && said.includes(` ${p.words} `)), hit = hits.sort((a, b) => b.words.length - a.words.length)[0];
    return hit ? { care: 'certain', run: () => begin(w.text, w.wish, { dir: hit.dir, name: path.basename(hit.dir) }) } : null;
  }

  /** "Undo that", right after something of this kind. A change of files is in the history, git goes back its own way. */
  function back(text) {
    if (!BACK.test(plain(text)) || agent.running || !fresh(last, THAT_MS)) return null;
    const { entry, got, dir, name } = last, { journal, takeBack } = undo() || {};
    if (entry) return journal?.jobs[0] === entry && !entry.undone ? { care: 'certain', run: async () => { last = null; return { answer: await takeBack().catch(plainly) }; } } : null;
    if (!got.undo || got.undo === 'branch') return null;
    return { care: 'certain', run: async () => {
      const l = last;
      last = null;
      const r = await engineer.deeds.takeBack(dir, got, { ask: async (q, how) => { if (needless(how)) return true; agent.halted = false; return (await agent.askApproval(q)).yes; } }).catch((e) => ({ said: plainly(e) }));
      if (!r) last = l;
      return { answer: r?.said || `Okay, ${name} stays as it is.` };
    } };
  }

  voice(talk, 'projects', {
    order: 5.75, // before “explain this” (5.8), which would send a picture of the terminal, and the everyday words for files and undo
    brief: 'their own code: find something in it, run its tests, git, small changes',
    match(text, info = {}) {
      if (info.wasAsked) return null;
      const quick = info.practice || info.running;
      if (!quick) { const r = reply(text) || back(text); if (r) return r; }
      const found = meant(text, { quick: info.practice });
      if (!found) return null;
      if (info.running && !engineer.long(found.wish) && !/^(?:status|branch|today|log|where|look|check|branches)$/.test(found.wish.do)) return null; // for the job in hand
      return { care: 'certain', run: () => (found.p ? begin(text, found.wish, found.p) : found.ask ? asked({ among: found.among, wish: found.wish, text }, found.ask, found.among.slice(0, 3).map((p) => ({ label: p.name, send: 'island:submit', data: p.words || p.name }))) : null) };
    },
  });

  // --- for the model that works on the screen -----------------------------------------------------------------------------
  let chosen = '';
  agent.on?.('finished', () => (chosen = ''));
  const projectFor = (name, wish) => {
    const p = name ? which.pick(`in the project ${name}`) : chosen ? { dir: chosen, name: path.basename(chosen) } : which.pick(wish);
    if (!p.dir || (name && !['named', 'only'].includes(p.how) && flat(p.name) !== flat(name))) throw new Error(name ? `there is no project “${name}”; known are ${which.all().slice(0, 12).map((x) => x.name).join(', ') || 'none'}. A whole path works too` : `it is not clear which project; write \`code look NAME\`. Known are ${which.all().slice(0, 12).map((x) => x.name).join(', ') || 'none'}`);
    chosen = p.dir;
    return p;
  };
  require('../packs/projects').desk = {
    there: () => which.known().length > 0 || which.coding(),
    /** @returns { known } what the model is told, or { left: true } after a no */
    async run(wish, { ask, signal }) {
      const p = wish.free ? { dir: '', name: '' } : projectFor(wish.project, agent.wish || agent.request || '');
      if (engineer.long(wish) && wish.do !== 'run' && !(wish.do === 'push' || wish.do === 'pull')) {
        start(wish.wish || wish.said, wish, p, { own: !agent.interrupted });
        return { known: `“${wish.do}” is being done in the background in ${p.name}, with its own question to the user; it tells by itself when it is ready.` };
      }
      const b = book(agent.wish || wish.said), inJob = undo()?.current && agent.running;
      // A step of the job in hand belongs to that job in the history.
      if (inJob) { const { journal } = undo(), j = undo().current(); Object.assign(b, { before: async (x) => { if (x.fresh) return journal.step(j, { op: 'made', how: 'text', to: x.file, time: Date.now() }); const copy = await journal.keep(j, x.file); return copy ? journal.step(j, { op: 'doc', file: x.file, copy, before: { ...(await stamp(x.file)), hash: x.was.hash } }) : null; }, after: async (x, s) => s && journal.mark(j, s, s.op === 'made' ? { stamp: await stamp(x.file) } : { after: { ...(await stamp(x.file)), hash: require('../code/files').hash(x.data) } }), failed: (s) => s && journal.mark(j, s, { failed: true }) }); }
      const got = await engineer.run(wish, { ...p, signal, book: b, show, ask: async (q, how) => needless(how) || ask(q) });
      if (!inJob) b.over('done');
      return got ? { known: [got.said, got.known && got.known !== got.said ? got.known : ''].filter(Boolean).join('\n') } : { left: true };
    },
  };

  return {
    engineer, which, store, start, meant,
    /** The project that they have just worked at, in one line: for "a landing page for it". */
    about() {
      const p = [...store.items].sort((a, b) => b.at - a.at)[0];
      if (!p || Date.now() - p.at > 10 * 60e3) return '';
      let said = '';
      try { said = JSON.parse(require('fs').readFileSync(path.join(p.dir, 'package.json'), 'utf8')).description || ''; } catch {}
      return `${path.basename(p.dir)}${said ? `, “${String(said).slice(0, 200)}”` : ''}`;
    },
    list: () => store.items.map((p) => ({ id: p.dir, name: `the project ${path.basename(p.dir)}${p.ok.length ? `, and that I may run ${p.ok.map((o) => o.what).join(', ')} there` : ''}`, at: p.at })), drop: (id) => store.drop(id),
  };
};
module.exports.Store = Store;
