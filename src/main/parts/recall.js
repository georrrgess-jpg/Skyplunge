'use strict';
// Bob knows his earlier tasks and how far each of them got: "carry on with the budget from yesterday" goes on at the
// first open part, "do the same as last time but for March" does it once more, "did you ever finish that comparison"
// is answered with parts and numbers. It is all told from the history (parts/undo.js), which is on this PC only and as
// old as they allow; how far a job got is written beside it there. The words are in ../recall.
const fs = require('fs');
const path = require('path');
const { farOf, picture, worth, cut } = require('../recall/picture');
const { recognise, rank, choose } = require('../recall/match');
const { asked, flat } = require('../recall/ask');
const tell = require('../recall/tell');
const { gist } = require('../undo/tell');
const { wishes } = require('../asked');
const { isBrowser } = require('../apps');
const { isPrivate } = require('../hearing');
const { pageTitle } = require('../guides');
const { CARRY_ON, REVIEW_AGAIN } = require('../jobs');
const pack = require('../packs/recall');

const OPEN_DAYS = 14; // what was left open longer ago is only told when they ask for it by name
const OFFER_DAYS = 3;
const TIMES = { meet: 1500, offer: 20e3, look: 20e3, rest: 30 * 60e3, every: 4000, stat: 1500 };
const BROKE = 'Go on with this, which broke off: ';

module.exports = (ctx, more = {}) => {
  const { app, agent, talk, input, uia, settings, home, shell } = ctx, times = { ...TIMES, ...more.times };
  const undo = () => ctx.parts.undo?.inside, books = () => undo()?.journal;
  const request = () => talk.request || 0;

  // --- how far the job that runs has got, beside it in the history ------------------------------------------
  let mine = null, wrote = 0, last = '', from = null; // `from`: the task that it goes on with
  let secret = false, job = {}; // `job.at`: where the one that runs is noted, for an answer that comes when the next has begun
  const met = new Map(); // windows of browsers -> whether they are private
  let first = []; // what waits until a step has been done
  const next = () => first.splice(0).forEach((go) => go());
  /** A private window leaves no trace here either. Its title does not always say what it is. */
  function meet() {
    const w = input.listWindows?.().find((x) => x.front);
    if (!w || !isBrowser(w)) return;
    if (isPrivate(w.title) || met.get(w.id)) secret = true;
    if (met.has(w.id)) return;
    met.set(w.id, false);
    const of = job;
    // A page with thousands of things keeps Windows busy for a second with that, and the first step is on its way: that one goes first,
    // however slow the PC is. Only an answer that takes long to come is not waited for.
    new Promise((go) => (first.push(go), setTimeout(go, times.meet))).then(() => uia?.address?.(w.id, input.windowInfo?.(w.id), { aside: true })).then((a) => {
      if (!a?.hidden) return;
      if (of === job) {
        met.set(w.id, true);
        secret = true;
      }
      if (of.at) books().far(of.at, null); // what was written before this was known goes, also when the job is over already
    }).catch(() => {});
  }
  function note(over = false) {
    const at = undo()?.current?.() || mine;
    if (!at) return;
    mine = job.at = at;
    if (secret) return void books().far(at, null);
    const far = { ...farOf(agent, { over }), ...(from ? { of: from } : {}) }, text = JSON.stringify(far);
    if (text === last || text === '{}') return;
    last = text;
    wrote = Date.now();
    books().far(at, far);
  }
  agent.on('begin', () => {
    [mine, last, wrote, secret] = [null, '', 0, false];
    job = {};
    met.clear();
    meet();
    if (agent.trail?.noReplay) note();
  });
  agent.on('plan', (p) => p && agent.running && note());
  const often = () => agent.running && Date.now() - wrote > times.every && note();
  agent.on('did', () => (next(), meet(), agent.steps || agent.ledger?.tally ? often() : null));
  agent.on('turned', often);
  agent.on('previewNarrowed', (job) => {
    if (job?.book) books()?.far(job.book, { ...job.book.far, noReplay: true });
    if (agent.trail?.noReplay && agent.running) note();
  });
  agent.on('finished', () => {
    next();
    note(agent.ended?.op === 'done' && !agent.halted);
    from = null;
  });

  // --- the tasks --------------------------------------------------------------------------------------------------
  function tasks({ live = true } = {}) {
    const journal = books();
    if (!journal) return [];
    journal.load();
    const { jobs } = talk, now = agent.running ? undo().current() : null;
    const waiting = live ? [...(jobs?.queue || []).map((j) => ({ text: j.text, title: j.title, state: 'waiting' })), ...(jobs?.asides || []).filter((j) => !j.own).map((j) => ({ text: j.text, title: j.title, state: 'beside', at: j.at, doing: jobs.standing?.(j) || '' }))] : [];
    return picture({ jobs: journal.jobs, past: ctx.parts.crew?.past || [], now, waiting, unfinished: ctx.parts.long?.unfinished?.() || null });
  }
  const open = (days = OPEN_DAYS) => tasks({ live: false }).filter((t) => worth(t) && !t.far?.no && Date.now() - t.touched < days * 864e5);
  const get = (id) => tasks().find((t) => t.ids.includes(id) || t.id === id) || null;
  const jobOf = (t) => books().get(t.id);

  // --- whether what he made is still there ------------------------------------------------------------------------------
  const folder = (name) => {
    try {
      return app.getPath(name);
    } catch {
      return null;
    }
  };
  const statOf = (file) => Promise.race([fs.promises.stat(file).catch(() => null), new Promise((r) => setTimeout(r, times.stat, undefined))]);
  /** @returns a Map: the name of a result -> { there, changed, open }. Nothing is said of what cannot be looked up. */
  async function check(t) {
    const out = new Map(), titles = (input.listWindows?.() || []).map((w) => w.title.toLowerCase());
    await Promise.all(t.results.filter((r) => r.kind === 'file' || r.kind === 'folder' || r.kind === 'window').slice(-12).map(async (r) => {
      const name = r.name.toLowerCase(), up = titles.some((x) => x.includes(name) || (/\.\w{2,5}$/.test(name) && x.includes(name.replace(/\.\w{2,5}$/, ''))));
      if (r.kind === 'window') return void (up && out.set(r.name, { open: true }));
      let s;
      if (r.file) s = await statOf(r.file);
      else {
        // Only its name was told, so it is looked for where he saves things.
        for (const dir of ['documents', 'desktop', 'downloads', 'pictures'].map(folder).filter(Boolean).flatMap((d) => [d, path.join(d, 'Bob')])) if ((s = await statOf(path.join(dir, path.basename(r.name))))) { r.file = path.join(dir, path.basename(r.name)); break; }
        s ||= undefined;
      }
      if (s === undefined) return void (up && out.set(r.name, { open: true })); // it cannot be told, or a drive that does not answer
      if (s && r.file) r.folder = undo()?.where?.name?.(path.dirname(r.file)) || path.basename(path.dirname(r.file));
      out.set(r.name, s ? { there: true, changed: s.isFile() && s.mtimeMs > t.touched + 90e3, open: up } : { there: false });
    }));
    return out;
  }

  // --- going on ------------------------------------------------------------------------------------------------------------------
  /** Where the agent is put: at the first open part, with what he knew then. parts/long.js does the same with `from`. */
  function takeUp(t) {
    const { plan, facts = [], made = [], deeds = [] } = t.far || {};
    // What was asked then holds what is done already: `settle` sees to that. The wish itself belongs to goal.js alone.
    Object.assign(agent, { facts: [...facts], made: [...made], deeds: [...deeds] });
    if (plan?.list?.length) Object.assign(agent, { steps: { list: plan.list, proof: plan.proof || plan.list.map(() => []), before: plan.before || [], at: plan.at, shown: false }, planned: plan.list.length + (plan.before || []).length > 2 });
  }
  /** What was done the other day is in no line of today, and must not be asked for again before he may say "done". */
  const settle = (t) => t.count && agent.goal?.raised && wishes(agent.goal.text).forEach((w) => agent.goal.raised.add(w));

  async function goOn(t) {
    if (t.noReplay) return { answer: REVIEW_AGAIN };
    if (t.past) return again(t); // only the Workshop knows it, and not how it was done
    const checks = await check(t), now = Date.now();
    if (agent.running) return { answer: 'I’m in the middle of something. Say it once more when I’m done.' };
    const gone = tell.files(t).filter((r) => checks.get(r.name)?.there === false);
    // The parts that are done were in a file that is no longer there, so there is nothing to go on with.
    const afresh = gone.length > 0 && gone.length === tell.files(t).length && !t.listed && t.far?.plan;
    const far = afresh ? { ...t.far, plan: { ...t.far.plan, list: [...(t.far.plan.before || []), ...t.far.plan.list], proof: undefined, before: [], at: 1 }, made: [] } : t.far;
    const it = { ...t, far }, first = far?.plan?.list?.[far.plan.at - 1] || tell.open(t) && t.parts.find((p) => p.state === 'open')?.what || '';
    const line = afresh ? `You begin your job “${cut(t.text, 300)}” once more: ${gone.map((r) => `“${r.name}”`).join(' and ')}, which held what was done of it ${tell.day(t.touched, now)}, is gone` : tell.line(t, 'on', { now, checks });
    shown = { task: t, at: request() };
    from = t.id;
    talk.jobs.begin(t.text);
    const text = BROKE + t.text, ledger = far?.ledger, resumes = typeof agent.takeUp === 'function';
    if (!resumes) agent.once('begin', () => takeUp(it));
    agent.note(line);
    agent.send(text, resumes ? { from: { wish: t.text, said: (far?.words || []).map((w) => ({ text: w, how: 'add' })), at: t.touched, facts: far?.facts || [], made: far?.made || [], deeds: far?.deeds || [], plan: far?.plan ? { ...far.plan, proof: far.plan.proof || far.plan.list.map(() => []), before: far.plan.before || [] } : null, ledger: ledger || {} } } : {});
    settle(t);
    if (ctx.parts.long?.unfinished?.() && t.kept) ctx.parts.long.drop();
    const far1 = tell.sum(t), said = afresh ? `The file from ${tell.day(t.touched, now).replace(/^on /, '')} is gone, so I begin again.` : `Going on with ${tell.quoted(t)}${far1 ? `: ${far1.toLowerCase()}` : ''}${first && !t.listed ? `. Next: ${first.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/[.\s]+$/, '')}` : ''}.`;
    talk.emit('caption', { kind: 'say', text: said });
    return true;
  }

  /** The same once more, with a change or more of it: the model does that, and gets what there was. */
  async function again(t, change = '', how = 'again', words = '') {
    if (t.noReplay) return { answer: REVIEW_AGAIN };
    if (agent.running) return { answer: 'I’m in the middle of something. Say it once more when I’m done.' };
    shown = { task: t, at: request() };
    const plain = how === 'again' && !change;
    // Exactly the same, and he knows the way: then it needs no model, see routines.js.
    if (!plain || !agent.routines?.ready?.(t.text, {})) agent.note(tell.line(t, how, { checks: await check(t), change }));
    if (agent.running) return true;
    talk.work(plain ? t.text : words || t.text, { fresh: plain });
    return true;
  }

  // --- answers -------------------------------------------------------------------------------------------------------------
  let shown = null; // the task that was spoken of last: { task, others, want, at }
  let which = null; // the open question which one is meant: { tasks, got, at }
  let sure = null; // what a yes to his own offer stands for: { text, id }
  const recent = () => (shown && request() - shown.at <= 2 ? shown : null);
  const actsOf = (t, checks) => tell.files(t).filter((r) => r.kind === 'file' && r.file && checks?.get(r.name)?.there).slice(-1).map((r) => ({ label: `Open ${cut(r.name, 28)}`, send: 'island:open', data: r.file }));

  /** @returns the question "Should I go on with it?", ready for a yes */
  function offerOf(t) {
    const text = `carry on with ${t.title}`, question = 'Should I go on with it?';
    sure = { text: flat(text), id: t.id };
    return { question, request: text, at: Date.now() };
  }
  async function about(t, ask, unnamed) {
    const checks = await check(t), job = jobOf(t);
    const did = ask === 'changed' && job ? gist(t.ids.flatMap((id) => books().get(id)?.steps || []), undo().where.name.bind(undo().where)).slice(0, 4) : [];
    const { answer, offer } = tell.answer(t, ask, { checks, did, unnamed });
    shown = { task: t, at: request() };
    const goes = offer && !agent.running && !t.far?.no && !t.noReplay;
    if (goes) agent.offered = offerOf(t);
    return { answer: goes ? `${answer} ${agent.offered.question}` : answer, acts: actsOf(t, checks), voice: goes ? `${answer} ${agent.offered.question}` : answer };
  }
  async function show(t) {
    const checks = await check(t), all = tell.files(t).filter((r) => r.kind === 'file'), r = all.filter((x) => checks.get(x.name)?.there).at(-1);
    shown = { task: t, at: request() };
    if (!r) return { answer: `“${all.at(-1).name}” is no longer where I put it. It may have been moved or renamed. Should I look for it?`, ...((agent.offered = { question: 'Should I look for it?', request: `find the file ${all.at(-1).name}`, at: Date.now() }), {}) };
    const problem = await (ctx.files?.open ? ctx.files.open(r.file) : shell.openPath(r.file));
    if (typeof problem === 'string' && problem) return { answer: `“${r.name}” could not be opened.` };
    return { answer: `Here is “${r.name}”.`, voice: 'Here it is.', acts: [{ label: 'Show in folder', send: 'island:show', data: r.file }] };
  }
  function askWhich(got) {
    const question = tell.which(got.tasks);
    which = { tasks: got.tasks, got, at: request() };
    talk.told(talk.said?.text || '', question);
    talk.asked = true;
    talk.lastTalk = Date.now();
    talk.emit('caption', { kind: 'ask', text: question });
    talk.setState('ready');
    return true;
  }
  /** Does what was wanted with the task that was meant. */
  async function act(got, t, text) {
    const how = got.want || got.how;
    if (how === 'on') return got.more ? again(t, '', 'more', text) : goOn(t);
    if (how === 'again') return again(t, got.change, 'again', text);
    if (how === 'open') return show(t);
    if (how === 'forget') return forget(t);
    if (how === 'leave') return page.leave(t.id), { answer: `Okay, I leave ${tell.quoted(t)} as it is and won’t bring it up again.`, voice: 'Okay, I leave that.' };
    return about(t, got.ask, got.unnamed);
  }
  async function forget(t) {
    if (!agent.running) agent.halted = false;
    const { yes, why } = await agent.askApproval(`Take ${tell.quoted(t)} out of my history? What I did in it can’t be taken back after that.`);
    if (!yes) return why ? true : { answer: 'Okay, it stays.' };
    return drop(t), { answer: `Forgotten: ${tell.quoted(t)}.`, voice: 'Forgotten.' };
  }
  const drop = (t) => {
    t.ids.map((id) => books().get(id)).filter(Boolean).forEach((j) => books().drop(j));
    if (t.kept) ctx.parts.long?.drop?.();
    home?.tell('history', {});
  };
  /** "You already did that." @returns the finished task that is the same as what he is at, or was asked for last */
  function twin(when) {
    const all = tasks(), at = agent.running ? all.find((t) => t.state === 'running') : all.find((t) => t.state !== 'waiting' && t.state !== 'beside');
    if (!at) return null;
    const got = recognise(at.text, all.filter((t) => t !== at && t.state === 'done'), {});
    return got?.how === 'like' && (!when || got.task.touched >= when.from) ? got.task : null;
  }

  // The words are looked at first, for next to nothing; the history only when they may be about it.
  const skill = {
    order: 14.5, // after the tasks and cards, which know their own; before the last job and the jobs in hand
    match(text, { running = false, wasAsked = false, practice = false } = {}) {
      if (agent.approval) return null;
      const does = (run, care = 'soon') => ({ care, run });
      if (which && wasAsked && request() - which.at <= 1) {
        const { tasks: all, got } = which, one = choose(text, all);
        if (one === 'none') return does(async () => ((which = null), { answer: 'Okay.' }), 'certain');
        if (one) return does(async () => {
          which = null;
          const back = await act(got, one, talk.said?.text || text);
          shown = { task: one, others: all.filter((t) => t !== one), want: got, at: request() };
          return back;
        }, 'certain');
      }
      if (wasAsked) return null;
      if (sure && flat(text) === sure.text) {
        const t = !running && get(sure.id);
        if (t) return does(() => ((sure = null), goOn(t)), 'certain');
      }
      // "Carry on", and nothing else, right after he has been started again: there is no other job that it could be for.
      if (!running && !practice && CARRY_ON.test(flat(text)) && !talk.jobs.last && !agent.parked && !agent.offered) {
        const [t] = open(OFFER_DAYS);
        if (t && !ctx.parts.long?.unfinished?.()) return does(() => goOn(t), 'certain');
      }
      const said = asked(text);
      if (!said || practice) return null;
      if (said.how === 'other') {
        const s = recent();
        return s?.others?.length === 1 && !running ? does(() => act(s.want, s.others[0], text), 'certain') : null;
      }
      const all = tasks();
      if (!all.length) return said.how === 'unfinished' ? does(async () => ({ answer: tell.unfinished([]) })) : null;
      if (said.how === 'did') {
        const t = twin(said.when);
        return t ? does(async () => {
          if (agent.running) agent.halt();
          const { answer } = tell.answer(t, 'done', { checks: await check(t) });
          return { answer: answer.replace(/^Yes, that/, 'You’re right, that'), acts: actsOf(t, await check(t)) };
        }, 'certain') : null;
      }
      const got = recognise(text, all, { last: recent()?.task, open: open() });
      if (!got || got.how === 'like') return null;
      if (got.how === 'unfinished') return does(async () => {
        const [one] = got.tasks;
        if (got.tasks.length > 1) home?.open('history');
        else if (one && !running && !one.noReplay) agent.offered = offerOf(one);
        if (one) shown = { task: one, at: request() };
        return { answer: `${tell.unfinished(got.tasks)}${got.tasks.length === 1 && !running && !one.noReplay ? ` ${agent.offered.question}` : ''}` };
      });
      // What has just been stopped is known better by those who hold it, see ../jobs.js.
      if (said.how === 'left off' && (running || agent.parked || talk.jobs.last)) return null;
      if (got.how === 'which') return running ? null : does(async () => askWhich(got));
      const t = got.task;
      if (t.noReplay && ['again', 'on'].includes(got.how)) return does(async () => ({ answer: REVIEW_AGAIN }), 'certain');
      // What runs is told by those who know it best, and what waits for its turn needs no push.
      if (t.state === 'running' || (['waiting', 'beside'].includes(t.state) && got.how !== 'about')) return null;
      if (running && got.how === 'on') return does(async () => (talk.jobs.enqueue(text, { said: true }), { answer: `After this I go on with ${tell.quoted(t)}.` }), 'certain');
      if (running && got.how !== 'about') return null;
      // Where something was moved to is told by the history itself, see undo.js.
      if (got.ask === 'where' && !t.results.length) return null;
      return does(() => act(got, t, text), got.how === 'about' ? 'soon' : 'certain');
    },
  };
  talk.use(skill);

  // --- a wish as if for the first time that he has had before ---------------------------------------------------------------
  const told = new Map(); // task -> the words for which it was mentioned already
  agent.lore?.push(({ texts, wish }) => {
    const text = texts.join(' ');
    if (!text || !books()?.loaded || text.startsWith(BROKE) || from || agent.by) return '';
    const all = tasks({ live: false }).filter((t) => t.state !== 'running'), got = asked(text) ? null : recognise(text, all, {});
    if (got?.how !== 'like' || got.task.noReplay) return '';
    const t = got.task, often = all.filter((x) => recognise(text, [x], {})?.how === 'like').length;
    // What they have done every day wants no remark, nor does what has left nothing behind.
    if (often > 2 || (t.state === 'open' ? !worth(t) || t.far?.no : !tell.files(t).length && !t.results.some((r) => r.kind === 'sent'))) return '';
    const line = tell.line(t, 'like');
    if (told.get(t.id) !== text) {
      told.set(t.id, text);
      const place = tell.where(t)[0], day = tell.day(t.touched);
      talk.emit('caption', { kind: 'say', voice: '', text: t.state === 'done' ? `I did this ${day} before.${place ? ` ${place}.` : ''}`.replace('just now before', 'just now') : `I began this ${day}${t.count ? `: ${tell.sum(t).toLowerCase()}` : ''}. I’ll go on from there.` });
    }
    return line;
  });

  // --- unasked, and seldom ---------------------------------------------------------------------------------------------------------
  const quiet = () => talk.active && talk.state === 'ready' && !(agent.running || agent.approval || talk.asked || talk.speaking || talk.busy > 0 || talk.held || agent.offered || talk.jobs?.queue.length || talk.jobs?.asides.length) && (agent.declined || 0) < 2 && settings.get('forward') !== 'quiet';
  let offers = 0;
  /** Once for each task, whatever they say to it. */
  function offer(t, words) {
    if (t.noReplay || !quiet() || offers >= 2) return false;
    const job = jobOf(t);
    if (!job || job.far?.offered) return false;
    offers++;
    books().far(job, { ...job.far, offered: true });
    agent.offered = offerOf(t);
    shown = { task: t, at: request() };
    talk.lastTalk = Date.now();
    talk.emit('caption', { kind: 'say', text: `${words}${t.count ? `: ${tell.sum(t).toLowerCase()}` : ''}. ${agent.offered.question}` });
    return true;
  }
  const candidates = () => (books()?.days() > 0 ? open(OFFER_DAYS).filter((t) => !t.far?.offered && t.stop !== 'ask') : []);
  /** When he is there again after a break. The job that a crash has cut off is brought up by parts/long.js. */
  function welcome() {
    if (ctx.parts.long?.unfinished?.()) return false;
    const [t] = candidates().filter((x) => jobOf(x)?.old);
    return !!t && offer(t, `${tell.quoted(t)} is not finished yet`);
  }
  /** They are back at the file or page that it was about. */
  function look() {
    if (!quiet() || offers >= 2) return false;
    const w = input.listWindows?.().find((x) => x.front), title = w && !isPrivate(w.title) ? pageTitle(w.title).toLowerCase().replace(/^[*●•]\s*/, '') : '';
    if (title.length < 4) return false;
    const t = candidates().find((x) => Date.now() - x.touched > times.rest && x.results.some((r) => ['file', 'window'].includes(r.kind) && r.name.replace(/\.\w{2,5}$/, '').length > 3 && title.startsWith(r.name.toLowerCase().replace(/\.\w{2,5}$/, ''))));
    return !!t && offer(t, `I did not finish ${tell.quoted(t)} here`);
  }
  let begun = false;
  talk.on('state', () => {
    if (begun || !talk.active) return;
    begun = true;
    setTimeout(welcome, times.offer).unref?.();
  });
  const looking = setInterval(look, times.look);
  looking.unref?.();
  ctx.onQuit?.(() => clearInterval(looking));

  // --- for the model, and for the page ----------------------------------------------------------------------------------------------
  pack.recall = {
    any: () => books()?.jobs.some((j) => j.how === 'job') === true,
    find(words) {
      const all = tasks({ live: false }).filter((t) => t.state !== 'running' && !t.noReplay), hits = words ? rank(words, all).filter((x) => x.fit >= 0.45).map((x) => x.task) : all;
      return hits.slice(0, 4).map((t) => `${tell.line(t, 'on').replace(/^You go on with your job /, '').replace(/(?:Begin with “.*” and do nothing of the rest again|Look how far it is, and do nothing twice)$/, t.state === 'done' ? 'Finished.' : t.state === 'back' ? 'Taken back.' : 'Not finished.')}${t.said ? ` You said: “${cut(t.said, 160)}”.` : ''}`);
    },
  };
  const awake = async () => {
    if (!settings.key?.()) throw new Error('Add your OpenAI key in Settings first.');
    if (!talk.active) await ctx.wake?.({ quiet: true });
    if (!talk.active) throw new Error('Wake me first.');
    if (agent.running) throw new Error('I’m in the middle of something. Try again when I’m done.');
  };
  const page = {
    /** What stands at the top of the history: tasks with something open. */
    left: () => open().slice(0, 6).map((t) => ({ id: t.id, title: t.title, at: t.touched, done: t.count?.done ?? null, of: t.count?.of ?? null, far: tell.sum(t), open: tell.open(t), stop: tell.stop(t) })),
    async goOn(id) {
      const t = open().find((x) => x.id === String(id));
      if (!t) throw new Error('That is no longer open.');
      await awake();
      const told1 = await goOn(t);
      return told1 === true ? `Going on with ${tell.quoted(t)}.` : told1.answer;
    },
    /** It stays in the history, and is not brought up again. */
    leave(id, back = false) {
      const job = books().get(String(id));
      if (job) books().far(job, { ...job.far, no: !back });
      home?.tell('history', {});
    },
  };
  /** For ../parts/saved.js: what is told of earlier jobs and can be deleted one by one. */
  const kept = () => tasks({ live: false }).filter((t) => t.state !== 'running' && !t.past).map((t) => ({ id: t.id, name: t.title, at: t.touched }));
  return { secret: () => (meet(), secret), tasks, open, kept, get, check, goOn, about, drop, offer, welcome, look, page, inside: { skill, note } };
};
