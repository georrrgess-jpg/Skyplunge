'use strict';
// Honest times. How long jobs take and cost is noted quietly, as numbers (../crew/pace.js), and he only speaks of it when
// asked: "how long will that take?", "how far are you?", "tell me when it takes longer". Then the bar has a ring with the
// minutes for that job until it ends, and only then may he say that it takes longer than he said. Whoever wants it can have
// him say it before every long job, or have him wait for a yes above so many minutes or cents; both are off as he comes.
// Everything here is counted on this PC, no model is asked.
const { estimate, spoken, price, both, short, Ahead } = require('../crew/times');
const { kindOf, programOf, sizeOf, ENOUGH } = require('../crew/pace');
const { understand } = require('../crew/time-words');
const { byTurn } = require('../crew/claims');

const TICK_MS = 1000;
const AWAY_MS = 4 * 60e3; // so long without a hand on anything they are not there
const TOLD_MS = 3 * 60e3; // so long "go on" may be an answer to "it takes longer"
const LATELY_MS = 5 * 60e3; // "how long did that take" is about something from just now
const SMALL_MS = 30e3, SMALL_CENTS = 2; // less than that is not worth a word before a job
const CALL_MS = 30e3; // "I'll call you" makes no sense for something shorter
const QUICKLY = 'Take the quickest way from here: the fewest further steps, no second look, and say what you left out.';
const ENOUGH_NOW = 'That is enough. Finish now with `done` and what you have, and say in half a sentence what is missing.';
const NAMES = { web: 'jobs in my browser', research: 'research', writing: 'writing', files: 'jobs with files', office: 'documents', windows: 'jobs in other windows', hands: 'jobs on your screen', made: 'things I make in programs' };
const APPS = { word: 'Word', excel: 'Excel', powerpoint: 'PowerPoint', outlook: 'Outlook', chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', explorer: 'File Explorer', code: 'VS Code', files: '' };
const MANY = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

module.exports = (ctx, { times = {}, now = Date.now } = {}) => {
  const { talk, agent, settings, input } = ctx, { jobs } = talk;
  if (!jobs) return null;
  const ms = { tick: TICK_MS, away: AWAY_MS, gather: 350, ...times };
  let asked = null; // { jobs: Set, own: Map(job -> Ahead), whole: Ahead, from, said, choice, ring }
  let ticking = null, over = null, wanted = 0, gathered = null;

  // --- what is known ----------------------------------------------------------------------------------------------------------
  const about = (job) => ({ kind: kindOf(job), program: programOf(job), size: sizeOf(job) });
  const guess = (job) => { const a = about(job); return a.kind ? estimate(jobs.pace, a) : null; };
  /** What a job would be that nobody has begun yet. */
  const imagined = (text) => ({ text, kind: /^(?:please )?(?:research|find|look (?:up|into|for)|compare|write|draft|translate|summari[sz]e|analy[sz]e|plan)\b/i.test(text) ? 'think' : /\b(?:downloads|desktop|folders?|files?|zip|photos|pictures|word|excel|sheet|workbook|slides?|power ?point|document)\b/i.test(text) ? 'pc' : 'hands' });
  const seen = (job) => (jobs.pace.kept[kindOf(job)] || []).length;
  const unknown = (job) => { const n = seen(job); return `I can’t tell yet. ${n ? `I’ve done that kind of job only ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}.` : 'I haven’t done that kind of job before.'}`; };

  const current = () => (jobs.current && !jobs.current.moved ? jobs.current : null);
  const active = () => [...(current() ? [current()] : []), ...jobs.asides.filter((j) => !j.own && !j.goal && !j.ended), ...jobs.queue].filter((j) => !j.paused);
  const same = (job) => job.source || job; // the agent works on a copy of what stood in the queue
  /** Which jobs "that" are: all of what is going on. What goes on in one wish belongs together, and of the rest nobody says which. */
  const meant = () => active();

  /** How many steps are done out of how many, where that is known. */
  function steps(job) {
    if (job === current()) {
      const plan = agent.steps;
      return plan?.list?.length ? { n: plan.before.length + plan.at - 1, of: plan.before.length + plan.list.length } : { n: 0, of: 0 };
    }
    return job.tally || { n: 0, of: 0 };
  }

  // --- the job that they have asked about ---------------------------------------------------------------------------------------
  function follow(list) {
    if (!list.length) return null;
    if (!asked || !list.every((j) => asked.jobs.has(same(j)))) asked = { jobs: new Set(), own: new Map(), whole: null, from: now(), said: null, choice: 0, ring: null, title: '' };
    for (const j of list) {
      asked.jobs.add(same(j));
      same(j).awaitedByThem = true; // whoever asks how long it takes waits for it
      if (!asked.own.has(same(j))) asked.own.set(same(j), new Ahead({ known: guess(j) }));
    }
    asked.whole ||= new Ahead();
    asked.title = list.length === 1 ? list[0].title : `${list.length} jobs`;
    clearInterval(ticking);
    ticking = setInterval(tick, ms.tick);
    ticking.unref?.();
    return asked;
  }
  const alive = (job) => !job.ended && (active().some((j) => same(j) === job) || jobs.starting === job || jobs.awaiting === job || jobs.rendering === job || job.paused);
  const live = (job) => active().find((j) => same(j) === job) || job;

  /** How long until all of them are over, one place after the other as they will be free. @returns ms or null */
  function together(list, left) {
    const places = Math.max(1, jobs.places || 3), lanes = Array(places).fill(0), ends = new Map();
    let hands = 0;
    for (const j of [...list.filter((x) => x.state !== 'waiting'), ...byTurn(list.filter((x) => x.state === 'waiting'), { takes: (x) => left.get(x) })]) {
      const mine = left.get(j);
      if (mine === null) return null;
      const from = Math.max(0, ...(j.after || []).map((x) => ends.get(x) || 0));
      if ((j.kind || 'hands') === 'hands') ends.set(j, (hands = Math.max(hands, from) + mine));
      else {
        const i = lanes.indexOf(Math.min(...lanes));
        ends.set(j, (lanes[i] = Math.max(lanes[i], from) + mine));
      }
    }
    return Math.max(0, ...ends.values());
  }

  function look() {
    const all = [...asked.jobs], going = all.filter(alive).map(live);
    if (!going.length) return null;
    const waits = going.every((j) => j.asks || j.parked || j.paused || j.offline) || (!!agent.approval && !!current());
    if (all.length === 1) {
      const [j] = going, { n, of } = steps(j), v = asked.own.get(same(j)).look({ worked: j.state === 'waiting' ? 0 : jobs.worked(j), n, of });
      return { ...v, n, of, waits };
    }
    const left = new Map(going.map((j) => { const { n, of } = steps(j); return [j, asked.own.get(same(j)).look({ worked: j.state === 'waiting' ? 0 : jobs.worked(j), n, of }).left]; }));
    const n = all.length - going.length, of = all.length;
    return { ...asked.whole.look({ worked: now() - asked.from, n, of, raw: together(going, left) }), n, of, waits };
  }

  /** @returns { text, from, to, mid } what is left in words, or null when nobody can tell */
  function remaining() {
    const all = [...asked.jobs], going = all.filter(alive).map(live), v = look();
    if (!v || v.left === null) return null;
    if (all.length > 1) return { ...spoken({ from: v.left / 1.5, to: v.left * 1.6, mid: v.left }), mid: v.left };
    const [j] = going, { n, of } = steps(j), span = asked.own.get(same(j)).span(j.state === 'waiting' ? 0 : jobs.worked(j), n, of);
    return span && { ...spoken(span), mid: span.mid };
  }

  /** ms that one of them most likely still needs, or null. */
  const leftOf = (j) => { const e = guess(j); return e ? Math.max(1000, e.ms.mid - (j.state === 'waiting' ? 0 : jobs.worked(j))) : null; };
  /** "About 5 minutes" for these, without following them from now on; '' when nobody can tell. */
  function rest(list) {
    const left = new Map(list.map((j) => { const e = guess(j); return [j, e ? Math.max(0, e.ms.mid - (j.state === 'waiting' ? 0 : jobs.worked(j))) : null]; })), all = list.every((j) => left.get(j)) ? together(list, left) : null;
    return all > 20e3 ? spoken({ from: all / 1.5, to: all * 1.6, mid: all }).text : '';
  }

  function tick() {
    if (!asked) return clearInterval(ticking);
    const v = look();
    if (!v) return done();
    // Until it moves by a hundredth or another minute stands there, there is nothing new to draw.
    const ring = { title: asked.title, far: v.far === null ? null : Math.round(v.far * 100) / 100, text: v.waits ? 'waits' : short(v.left), n: v.n, of: v.of, why: v.why || (asked.ring?.text === short(v.left) ? asked.ring.why : '') };
    if (JSON.stringify(ring) !== JSON.stringify(asked.ring)) {
      asked.ring = ring;
      jobs.show();
      ctx.parts?.crew?.changed?.();
    }
    if (v.late && !asked.told && asked.said) late(v);
  }
  function done() {
    clearInterval(ticking);
    asked = null;
    jobs.show();
    ctx.parts?.crew?.changed?.();
  }
  jobs.ring = () => asked?.ring || null;

  // --- longer than he said ------------------------------------------------------------------------------------------------------
  function late(v) {
    if (agent.approval || !jobs.quiet?.()) return; // in a moment
    asked.told = true;
    for (const a of asked.own.values()) a.told = true;
    asked.whole.told = true;
    asked.choice = now() + TOLD_MS;
    const can = canHurry(), rest = spoken({ from: v.left / 1.2, to: v.left * 1.2, mid: v.left }).text;
    const ways = ['go on', ...(can.quick ? ['take the quick way'] : []), ...(can.stop ? ['stop with what’s there'] : [])];
    const question = ways.length < 2 ? '' : ` Shall I ${ways.slice(0, -1).join(', ')}${ways.length > 2 ? ',' : ''} or ${ways.at(-1)}?`;
    const text = `That takes longer than I said, ${rest} more.${question}`;
    talk.cameUp?.();
    agent.remember?.('bob', text);
    talk.emit('caption', { kind: 'say', text, ...(ways.length > 1 && { acts: ways.map((w) => ({ label: w.charAt(0).toUpperCase() + w.slice(1), send: 'island:submit', data: w, said: 'Okay' })) }) });
  }
  const going = () => (asked ? [...asked.jobs].filter(alive).map(live) : jobs.asides.filter((j) => j.state === 'background' && !j.own));
  /** What can be done about it: a helper hears what one says to it, a single long answer can only be cut off. */
  function canHurry() {
    const list = going();
    return { quick: list.some((j) => j.work && j.state === 'background') || list.includes(current()), stop: list.some((j) => j.state === 'background' && (j.work || jobs.ripe(j))) || list.includes(current()) };
  }
  function hurry(how) {
    const list = going();
    let n = 0, hands = false;
    for (const j of list) {
      if (j === current()) hands = true, agent.send(how === 'quick' ? QUICKLY : ENOUGH_NOW);
      else if (j.state === 'background' && j.work) n += jobs.steer(j.id, how === 'quick' ? QUICKLY : ENOUGH_NOW) ? 1 : 0;
      else if (how === 'stop' && j.state === 'background' && jobs.ripe(j)) (j.enough = true), j.ctl?.abort(), n++;
    }
    if (asked) asked.choice = 0;
    if (!n && !hands) return { answer: how === 'quick' ? 'There is no quicker way for this one. I can go on, or drop it.' : 'There is nothing to show yet. I can go on, or drop it.' };
    return { answer: how === 'quick' ? 'Okay, the quick way.' : 'Okay, I finish with what I have.' };
  }

  // --- what he answers -------------------------------------------------------------------------------------------------------------
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const callYou = (left) => (left >= CALL_MS ? ' I’ll call you.' : '');
  /** "About 6 minutes, 4 cents. I'll call you." */
  function howLong(list) {
    follow(list);
    const one = list.length === 1 ? list[0] : null, fresh = one && (one.state === 'waiting' || jobs.worked(one) < 3000) && !steps(one).n, e = fresh ? guess(one) : null, left = e ? { ...spoken(e.ms), mid: e.ms.mid } : remaining();
    if (left) {
      const before = one && one.state !== 'waiting' ? jobs.worked(one) : 0;
      asked.said = { from: left.from + before, to: left.to + before, mid: left.mid + before };
      (one ? asked.own.get(same(one)) : asked.whole).said = asked.said;
    }
    asked.ring = null;
    tick();
    if (!left) {
      const v = asked && look(), n = v?.of && (v.n || list.length === 1) ? ` ${cap(MANY[v.n] || String(v.n))} of ${MANY[v.of] || v.of} ${list.length > 1 ? 'jobs' : 'steps'} done.` : '';
      return `${one ? unknown(one) : 'I can’t tell yet. I haven’t done all of these kinds of jobs often enough.'}${n}`;
    }
    const v = look(), n = v?.of && v.n ? `${v.n} of ${v.of} done, ` : '', wait = v?.waits ? ', once I have your answer' : '';
    return `${cap(`${n}${e ? both(e) : `${left.text}${fresh ? '' : ' more'}`}`)}${wait}.${asked?.ring?.why ? ` ${asked.ring.why}.` : ''}${callYou(left.mid)}`;
  }

  const howFar = (list) => `${jobs.status('what')} ${howLong(list).replace(/ I’ll call you\.$/, '')}`.trim();
  /** While a question of his own is open: how long and how far is no answer to it. */
  jobs.timed = (text) => {
    const act = understand(text)?.act, list = meant();
    return !list.length ? null : act === 'long' ? { answer: howLong(list), thread: null } : act === 'far' ? { answer: howFar(list), thread: null } : null;
  };

  // --- before a job: only for those who want it, or above their limit -------------------------------------------------------------------
  const limits = () => ({ ms: (Number(settings.get('askOverMinutes')) || 0) * 60e3, cents: Number(settings.get('askOverCents')) || 0 });
  /** @returns the estimate when it goes over the limit that they have set, else null */
  function above(job) {
    const l = limits();
    if (!l.ms && !l.cents) return null;
    const e = guess(job);
    return e && ((l.ms && e.ms.mid > l.ms) || (l.cents && e.cents && e.cents.mid > l.cents)) ? e : null;
  }
  const line = (e, title = '') => `${title ? `“${title}” will` : 'That will'} probably take ${spoken(e.ms).text}${e.cents ? ` and ${price(e.cents)}` : ''}. Go ahead?`;
  const looks = new Set(), rested = (t) => { clearInterval(t); looks.delete(t); };
  /** Looks twice a second, until it is over or Bob is closed. */
  const every = (fn) => { const t = setInterval(fn, 500); t.unref?.(); looks.add(t); return t; };
  /** One on the side: it waits in its line, and its question comes where the questions of helpers come. @returns whether it has to wait */
  jobs.tooLong = (job) => {
    if (job.cleared || job.own || job.clearing) return !!job.clearing;
    const e = above(job);
    if (!e) return !(job.cleared = true);
    const { asking } = ctx.parts?.crew || {};
    if (!asking) return false;
    const ctl = new AbortController();
    job.clearing = true;
    const gone = every(() => !jobs.find(job.id) && ctl.abort());
    asking.put(line(e, job.title), ctl.signal, job).then((yes) => {
      job.clearing = false;
      if (yes) return (job.cleared = true), jobs.side(), jobs.pump();
      if (jobs.find(job.id)) jobs.drop(job.id);
    }).catch((err) => console.error('Times:', err.message)).finally(() => rested(gone));
    return true;
  };
  /** One with his hands. @returns true when he asks first, and then begins by himself */
  jobs.asksFirst = (text, go) => {
    if (jobs.starting || agent.running || agent.approval) return false;
    const e = above({ text, kind: 'hands', program: input.foregroundExe?.() || '' });
    if (!e) return false;
    const { request, epoch } = talk;
    agent.consent(line(e)).then(({ yes }) => {
      if (talk.request !== request || talk.epoch !== epoch || !talk.active || agent.running) return;
      if (yes) return go();
      talk.emit('caption', { kind: 'done', text: 'Okay, I leave it.' });
      talk.setState('ready');
    }).catch((err) => console.error('Times:', err.message));
    return true;
  };
  jobs.begun = (job) => {
    if (job.own || job.goal || (!settings.get('sayTimes') && now() - wanted > 20e3)) return;
    clearTimeout(gathered);
    gathered = setTimeout(() => {
      const list = active(), forced = now() - wanted <= 20e3;
      wanted = 0;
      if (!list.length || agent.approval || (asked && list.every((j) => asked.jobs.has(same(j))))) return;
      if (!forced) {
        const e = list.map(guess);
        if (e.includes(null) || !e.some((x) => x.ms.mid > SMALL_MS || x.cents?.mid > SMALL_CENTS)) return;
      }
      talk.emit('caption', { kind: 'say', text: howLong(list) });
    }, ms.gather);
    gathered.unref?.();
  };

  // --- when it is over ---------------------------------------------------------------------------------------------------------------------
  const here = () => input.userIdleFor() < ms.away, mode = () => settings.get('callMe') || 'word';
  const mine = (list) => !!asked && list.some((j) => asked.jobs.has(same(j)));
  const waited = new WeakSet(); // those that they had asked about, still when all is over and nobody asks any more
  /** What came of it is told when they are back, if they had asked for it. */
  jobs.away = (list) => list.some((j) => waited.has(same(j))) && !here();
  jobs.waits = (job) => waited.has(same(job)); // they had asked about it, so its end is told, see crew/endings.js
  /** With a sound or a light in place of words: what came of it stands on the bar all the same. */
  jobs.calls = (list) => {
    const how = mode();
    if (how === 'word') return false;
    ctx.parts?.signals?.signal('done', list.length === 1 ? `“${list[0].title}” is done.` : `${cap(MANY[list.length] || String(list.length))} jobs are done.`, { only: how });
    return true;
  };
  jobs.whenOver.push((job, state) => {
    if (job.goal) return;
    over = { job, state, at: now(), took: jobs.worked(job), usd: job.spent?.usd || 0 };
    if (!asked?.jobs.has(same(job))) return;
    waited.add(same(job));
    if (job.kind && job.kind !== 'hands') return; // the others are told of by jobs.js, see away() and calls()
    const how = mode(), took = over.took, title = job.title;
    if (how !== 'word' && took > CALL_MS) ctx.parts?.signals?.signal('done', `“${title}” is ${state === 'done' ? 'done' : 'not finished'}.`, { only: how });
    if (here()) return;
    const back = every(() => {
      if (!talk.active) return rested(back);
      if (!here() || !jobs.quiet?.() || agent.running) return;
      rested(back);
      talk.emit('caption', { kind: 'say', text: `While you were away: “${title}” is ${state === 'done' ? 'done' : 'not finished'}.` });
    });
  });
  // Waiting for a yes is no work, neither for the time that is left nor for what is learned.
  agent.on?.('approval', (a) => { const j = current(); if (j && a?.question && !j.awaySince) j.awaySince = Date.now(); });
  const goesOn = () => { const j = current(); if (j?.awaySince) (j.away = (j.away || 0) + Date.now() - j.awaySince), (j.awaySince = 0); };
  agent.on?.('approval-end', goesOn);
  ctx.onQuit?.(() => { clearInterval(ticking); clearTimeout(gathered); looks.forEach(rested); });

  // --- which are slow ------------------------------------------------------------------------------------------------------------------------
  /** The kinds of jobs, the slowest first: what one takes in the middle, how many there were, and what one costs. */
  function kinds() {
    const by = new Map();
    for (const x of jobs.pace.all()) {
      const app = APPS[x.program] ?? (x.kind === 'made' ? ctx.parts?.craft?.craft.tools.get(x.program)?.name || '' : ''), key = `${x.kind}|${app ? x.program : ''}`;
      if (!by.has(key)) by.set(key, { key, name: app ? (['office', 'files', 'windows'].includes(x.kind) ? app : `${NAMES[x.kind]}, ${app}`) : NAMES[x.kind], s: [], cents: [] });
      by.get(key).s.push(x.s);
      if (x.cents !== null) by.get(key).cents.push(x.cents);
    }
    const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] || 0;
    return [...by.values()].filter((k) => k.s.length >= ENOUGH).map((k) => ({ key: k.key, name: cap(k.name), n: k.s.length, ms: mid(k.s) * 1000, cents: k.cents.length >= ENOUGH ? mid(k.cents) : null })).sort((a, b) => b.ms - a.ms);
  }
  const plainly = (t) => (t < 55e3 ? `about ${Math.max(5, Math.round(t / 5000) * 5)} seconds` : t < 90e3 ? 'about a minute' : `about ${Math.round(t / 60e3)} minutes`);
  function slow() {
    const list = kinds();
    if (!list.length) return 'I can’t tell yet. I need at least three jobs of a kind.';
    const named = list.slice(0, 3).map((k) => `${k.name.charAt(0).toLowerCase() === k.name.charAt(0) || Object.values(APPS).some((a) => a && k.name.startsWith(a)) ? k.name : k.name.charAt(0).toLowerCase() + k.name.slice(1)}, ${plainly(k.ms)}`);
    return `The slowest: ${named.join('; ')}. The whole list is in the Workshop.`;
  }

  const took = () => `It took ${plainly(over.took)}${over.usd >= 0.005 ? ` and ${price({ from: over.usd * 100, to: over.usd * 100, mid: over.usd * 100 })}` : ''}.`;

  // --- by voice ---------------------------------------------------------------------------------------------------------------------------------
  const set = (patch) => talk.emit('prefer', patch);
  const word = { sound: 'Okay, a sound when a job is done.', light: 'Okay, a light when a job is done.', word: 'Okay, I’ll tell you when a job is done.' };
  talk.use?.({
    order: 8.5,
    match(text, { running = false, wasAsked = false, brief = false } = {}) {
      const it = understand(text);
      if (!it || agent.approval || (wasAsked && !['long', 'far'].includes(it.act))) return null; // the rest may be meant as the answer
      const does = (fn, care = 'soon') => ({ care, run: async () => { const a = await fn(); return typeof a === 'string' ? { answer: a, thread: null } : a; } });
      const list = meant(), busy = list.length > 0;
      if (it.act === 'on') return asked && asked.choice > now() ? does(() => ((asked.choice = 0), 'Okay, I go on.')) : null;
      if (it.act === 'quick' || it.act === 'stop') {
        // To the hands they say it themselves, in their own words; it is only taken here when he has asked, or for a helper.
        const can = busy && canHurry(), offered = asked?.choice > now();
        return can && (offered || (!running && jobs.asides.some((j) => j.state === 'background' && !j.own))) ? does(() => hurry(it.act)) : null;
      }
      if (it.act === 'long') {
        if (busy) return does(() => howLong(list), 'now');
        const offered = talk.wasOffered;
        if (offered?.request) return does(() => { const e = guess(imagined(offered.request)); agent.offered = offered; return e ? `${cap(both(e))}. Shall I?` : `${unknown(imagined(offered.request))} Shall I?`; });
        if (over && now() - over.at < LATELY_MS) return does(() => `It’s ${over.state === 'done' ? 'done' : 'over'}. ${took()}`);
        return now() - (talk.lastTalk || 0) < LATELY_MS ? null : does(() => 'I’m not working on anything just now.'); // "that" is something they talked about then
      }
      if (it.act === 'took') return over && now() - over.at < 6 * LATELY_MS ? does(took) : null;
      if (it.act === 'far') {
        if (busy) return does(() => howFar(list), 'now');
        const off = jobs.gone.filter((x) => now() - x.at < 2 * 60e3 && x.job.title); // stopped a moment ago, perhaps by closing him: the model would know nothing of it
        return off.length ? does(() => `Nothing is running. ${off.length > 1 ? `${off.length} jobs were` : `“${off[0].job.title}” was`} stopped a moment ago. Say “go on” and I start again.`) : null;
      }
      if (it.act === 'later') return busy ? does(() => { const how = howLong(list).replace(/ I’ll call you\.$/, ''); return `I will. ${how}`; }) : null;
      if (it.act === 'would') return does(() => { const j = imagined(it.rest), e = guess(j); return e ? `${cap(both(e))}, going by the ${seen(j)} I’ve done.` : unknown(j); });
      if (it.act === 'with') return brief ? null : does(() => { wanted = now(); talk.submit(it.rest).catch((e) => console.error('Times:', e.message)); return true; });
      if (it.act === 'slow') return does(slow);
      if (it.act === 'call') return does(() => (set({ callMe: it.how }), word[it.how]));
      if (it.act === 'say') return does(() => (set({ sayTimes: it.on }), it.on ? 'Okay, I say it before every job over half a minute.' : 'Okay, only when you ask.'));
      if (it.none) return does(() => (set({ askOverMinutes: 0, askOverCents: 0 }), 'Okay, I don’t ask about long jobs any more.'));
      return does(() => {
        const patch = it.cents ? { askOverCents: Math.min(1000, it.cents) } : { askOverMinutes: Math.min(240, Math.round(it.minutes * 100) / 100) };
        set(patch);
        return `Okay, I ask you before a job that will probably ${it.cents ? `cost more than ${it.cents === 1 ? 'a cent' : it.cents < 100 ? `${it.cents} cents` : `$${(it.cents / 100).toFixed(2)}`}${it.euros ? ', since I’m billed in dollars' : ''}` : `take longer than ${plainly(it.minutes * 60e3).replace(/^about /, '')}`}.`;
      });
    },
  });
  return { kinds, howLong, get asked() { return asked; }, inside: { tick, look: () => asked && look(), follow, guess, above, slow, meant, rest, leftOf } };
};
