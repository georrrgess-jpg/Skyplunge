'use strict';
// Thinks along: mentions what matters to the job at hand, offers the one next step that is likely wanted, and comes back
// to what was left open. It looks at what this PC knows and asks no model. It changes nothing: a yes is needed for that,
// and what is risky asks again when it is done.
const fs = require('fs');
const path = require('path');
const { Offers } = require('../crew/offers');
const { hourOf, taken, dueSoon, unattached, cheaper } = require('../crew/notices');
const { nextAfter } = require('../tasks/when');
const { legible } = require('../outside');

const COMING = /\.(?:crdownload|part|partial|opdownload|download)$/i;
const TIMES = { look: 3000, most: 45 * 60e3, after: 2500, start: 20000 };
const short = (s, n = 60) => (String(s).length > n ? `${String(s).slice(0, n - 1).trim()}…` : String(s));

module.exports = (ctx, more = {}) => {
  const { agent, talk, settings, app } = ctx, { jobs } = talk, times = { ...TIMES, ...more.times };
  const how = () => settings.get('forward') || 'normal';
  let file = '';
  try {
    file = path.join(app.getPath('userData'), 'offers.json');
  } catch {} // then it is kept until he is closed
  const offers = (agent.offers = new Offers({ file, how }));

  /** Said when nobody talks and nothing else is open, or not at all: later it would be about something long past. */
  function mention(line, { offer = null, wait = 60e3, still = () => true } = {}) {
    const from = Date.now();
    const say = () => {
      if (!talk.active || !still() || Date.now() - from > wait) return;
      // A sentence may be said while a job runs. A question would be taken for a part of it.
      if (!jobs.quiet() || jobs.saying || agent.input.userIdleFor() < 1200 || (offer && (agent.running || agent.offered))) return void setTimeout(say, 200).unref?.();
      const text = [line, offer?.question].filter(Boolean).join(' ');
      agent.remember('bob', text);
      if (offer) (agent.offered = { next: true, ...offer, at: Date.now() }), offers.made();
      talk.lastTalk = Date.now();
      talk.cameUp?.();
      talk.emit('caption', { kind: agent.running ? 'say' : 'done', text, ...(jobs.inCall() ? { voice: '' } : {}) });
    };
    say();
  }

  // --- while he is at it ----------------------------------------------------------------------------------------
  let written = '', attached = false, begun = 0, coming = new Set();
  const told = new Set(); // no remark twice a day
  const once = (line) => !!line && !told.has(line) && !!told.add(line);
  const downloads = () => {
    try {
      return app.getPath('downloads');
    } catch {
      return '';
    }
  };
  const inFolder = async () => (await fs.promises.readdir(downloads()).catch(() => [])).filter((n) => COMING.test(n));

  agent.on('begin', ({ text = '', by } = {}) => {
    written = '';
    attached = false;
    begun = Date.now();
    inFolder().then((all) => (coming = new Set(all)));
    if (by || how() === 'quiet') return;
    look(text).catch((e) => console.error('Thinking along:', e.message));
  });
  /** The calendar and the list, as soon as the wish is there: early enough to change it. */
  async function look(text) {
    const mine = begun, still = () => mine === begun;
    const list = (ctx.parts.tasks?.list?.() || []).filter((t) => !t.done && t.when && t.when.type !== 'timer').map((t) => ({ title: t.title, at: nextAfter(t.when, Date.now()) || 0 }));
    const due = dueSoon(text, list);
    if (once(due)) return mention(due, { still });
    const at = hourOf(text), calendars = ctx.parts.connections?.has?.('calendar') && ctx.parts.connections.calendars;
    if (!at || !calendars) return;
    const { events } = await calendars.list(at - 4 * 3600e3, at + 4 * 3600e3), line = taken(events || [], at);
    if (!once(line)) return;
    agent.note(`Their calendar has “${short(events.find((e) => line.includes(short(e.title)))?.title || 'something')}” at that time, and they have just been told`);
    mention(line, { still });
  }
  agent.on('did', ({ cmd = {}, line = '' }) => {
    if (/^(?:type|write|paste|fill|office|mail|insert)$/.test(cmd.op) || cmd.text) written = `${written}\n${cmd.text || line}`.slice(-6000);
    if (/\battach:|\b(?:attach|insert) (?:file|a file)|[a-z]:\\[^"|]+\.\w{2,5}/i.test(line)) attached = true;
  });
  /** Put to a question before it is asked, as that is the moment to notice. */
  agent.beforeAsking = (question) => unattached(question, written, attached);

  // --- what came of the jobs ----------------------------------------------------------------------------------------
  const pastOf = (j) => ctx.parts.crew?.past.find((p) => p.id === j.id);
  jobs.remark = (list) => {
    if (how() === 'quiet') return '';
    const one = list.length <= 3 && list.map((j) => cheaper(pastOf(j)?.show, j.line || '')).find(Boolean);
    return one || '';
  };
  /** The step that is ready to go, by what the result is. */
  jobs.nextStep = (list) => {
    if (list.length !== 1 || list[0].by) return null;
    const p = pastOf(list[0]), { type, table } = p?.show || {};
    if (p?.state !== 'done' || p.kind === 'hands') return null;
    const offer = type === 'letter' && /\be-?mail\b/i.test(p.ask) ? { question: 'Should I put it in a new mail, as a draft?', request: `Put the mail from “${p.title}” into a new mail as a draft. Do not send it` }
      : type === 'letter' || type === 'report' ? { question: 'Should I save it as a Word document?', request: `save “${p.title}” as a Word document` }
      : table?.rows.length > 2 ? { question: 'Should I save it as an Excel sheet?', request: `save “${p.title}” as an Excel sheet` } : null;
    if (!offer || !offers.may(offer.question, { own: true })) return null;
    offers.made();
    return { ...offer, next: true, at: Date.now() };
  };

  // --- what was left open -------------------------------------------------------------------------------------------
  let following = null;
  agent.on('finished', () => {
    if (following || how() === 'quiet' || !begun || !downloads()) return;
    const wish = agent.wish || '', from = begun;
    setTimeout(async () => {
      const mine = (await inFolder()).filter((n) => !coming.has(n));
      if (mine.length && !following) follow(wish, from);
    }, times.after).unref?.();
  });
  /** A download that he has set going outlives the job. */
  function follow(wish, from) {
    const end = Date.now() + times.most, before = new Set();
    const dir = downloads();
    const round = async () => {
      following = null;
      if (Date.now() > end || !talk.active) return;
      const names = await fs.promises.readdir(dir).catch(() => []), still = names.some((n) => COMING.test(n) && !coming.has(n));
      if (still) return void (following = setTimeout(round, times.look)).unref?.();
      const all = await Promise.all(names.filter((n) => !COMING.test(n) && !before.has(n) && !/^(?:[.~]|desktop\.ini$)/i.test(n)).map(async (n) => ({ n, s: await fs.promises.stat(path.join(dir, n)).catch(() => null) })));
      const [got] = all.filter(({ s }) => s?.isFile() && s.size && Math.max(s.mtimeMs, s.birthtimeMs) >= from).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs);
      if (!got) return; // it was cancelled
      const setup = /\.(?:exe|msi|msix|appx)$/i.test(got.n), file = legible(got.n).replace(/[“”"]/g, ''), name = short(file); // a name with quotes in it could end the quote below and go on as the user's words
      const offer = setup ? { question: 'Should I go on with the install?', request: `Install “${file}” from my Downloads folder` } : { question: 'Should I open it?', request: `Open “${file}” from my Downloads folder` };
      mention(`The download “${name}” is ready.`, { wait: 10 * 60e3, offer: offers.may(offer.question, { own: !setup && !/\bopen\b/i.test(wish) }) ? offer : null });
    };
    following = setTimeout(round, times.look);
    following.unref?.();
  }
  /** Jobs that were cut off when he was closed: once, when they are back. */
  let asked = false;
  const leftOver = () => {
    const cut = (ctx.parts.crew?.past || []).filter((p) => String(p.id).startsWith('cut-') && Date.now() - p.over < 2 * 86400e3);
    if (asked || !cut.length || how() === 'quiet') return;
    asked = true;
    const [p] = cut;
    mention(`When I was closed, ${cut.length > 1 ? `${cut.length} jobs were` : `“${short(p.title)}” was`} not finished.`, { wait: 10 * 60e3, offer: { question: `Should I go on with ${cut.length > 1 ? `“${short(p.title)}”` : 'it'}?`, request: `try “${p.title}” again`, learn: false } });
  };
  talk.on('state', () => {
    if (!asked && talk.active) setTimeout(leftOver, times.start).unref?.();
  });

  // --- how forward he is ----------------------------------------------------------------------------------------------
  const LESS = /^(?:please |bob,? )*(?:(?:stop|quit) (?:offering|suggesting)(?: (?:me )?(?:things|stuff|next steps|so much))?|(?:don'?t|do not) (?:offer|suggest)(?: (?:me )?(?:things|stuff|next steps|anything))?(?: (?:any ?more|all the time))?|(?:no|fewer|less) (?:more )?(?:suggestions|offers)|(?:be )?less proactive|make fewer suggestions)(?: please)?$/i;
  const MORE = /^(?:please |bob,? )*(?:(?:be )?more proactive|(?:make|give me|offer) more (?:suggestions|offers)|suggest (?:things|more)(?: more often)?|think ahead more)(?: please)?$/i;
  const FORGET = /^(?:please |bob,? )*(?:forget|delete|clear|reset) (?:what|everything) you(?:'ve| have)? (?:learned|learnt|know|kept|saved) (?:about|from) (?:my (?:answers to )?|your )?(?:offers|suggestions|next steps)(?: please)?$/i;
  talk.use({
    order: 16.5,
    brief: true,
    match(text, { wasAsked = false } = {}) {
      const t = text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '');
      if (wasAsked) return null;
      const set = (forward, answer) => ({ care: 'certain', run: async () => (talk.emit('prefer', { forward }), { answer }) });
      if (LESS.test(t)) return set('quiet', 'Okay, I’ll keep my suggestions to myself. You can change that in Settings.');
      if (MORE.test(t)) return set('eager', 'Okay, I’ll think ahead more and say so. You can change that in Settings.');
      if (FORGET.test(t)) return { care: 'certain', run: async () => (offers.forget(), { answer: 'Forgotten. I start afresh with what I offer you.' }) };
      return null;
    },
  });

  return { offers, mention, leftOver, look };
};
