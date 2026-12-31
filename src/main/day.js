'use strict';
// What the start page has to say about this very day: what waits for the user, what is still to come, and what would
// fit now. Only sorting: it is given what the pages answered and asks nobody itself.
//
// Something that waits: { id, icon, title, sub, acts: [{ label, main?, go: page, part? | call: [page, handler, data] | say: words, done: what to say then }] }
const HOUR = 3600e3, DAY = 24 * HOUR;
const MOST_NEEDS = 4;
const PASSES = /try again (?:later|in a)|internet connection|(?:is|are) closed|ended the connection|stopped by itself|did not answer/i; // a hiccup is nothing for them to do
const short = (s, n = 70) => ((s = String(s || '').replace(/\s+/g, ' ').trim()), s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const list = (v) => (Array.isArray(v) ? v : []);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/**
 * What waits for the user, the most pressing first. Nothing that solves itself, and nothing twice.
 * @param s { hasKey, stopped: 'quota' | 'auth' when OpenAI turned him away, crew, rules, study, skills, connections, tasks }: what those pages answered; any of them may be missing
 */
function needs(s, now = Date.now()) {
  const out = [], put = (x) => out.push(x);
  if (!s.hasKey) put({ id: 'key', icon: 'key', title: 'I need a key to think with', sub: 'Until then I can’t do much. It takes about three minutes.', acts: [{ label: 'Set it up', main: true, go: 'welcome' }] });

  const again = { label: 'Check again', call: ['start', 'check'], done: 'That works. I can think again.' };
  if (s.hasKey && s.stopped === 'quota') put({ id: 'credit', icon: 'key', title: 'Your OpenAI account is out of credit', sub: 'I can’t think until there is some again. The smallest amount goes a long way.', acts: [{ label: 'Add credit', main: true, call: ['start', 'credit'] }, again] });
  if (s.hasKey && s.stopped === 'auth') put({ id: 'refused', icon: 'key', title: 'OpenAI does not take your key any more', sub: 'It may have been deleted there. A new one takes a minute.', acts: [{ label: 'Change the key', main: true, go: 'settings', part: 's-key' }, again] });

  const { ask, jobs, past } = s.crew || {};
  if (ask) {
    // A preview cannot authorize the omitted terms. Send longer questions
    // to the full approval card, and never collapse whitespace in a command.
    const question = typeof ask.question === 'string' ? ask.question : '';
    const review = !question.trim() || question.length > 140 || /[\r\n\t]| {2}/.test(question);
    put({ id: `ask-${ask.id}`, icon: 'bell', title: review ? 'Review a request' : question,
      sub: review ? 'Read the full question in Workshop before deciding.' : 'I wait for your word before I go on.',
      acts: review ? [{ label: 'Review in Workshop', main: true, go: 'crew' }]
        : [{ label: 'Yes', main: true, call: ['crew', 'answer', { id: ask.id, yes: true }] }, { label: 'No', call: ['crew', 'answer', { id: ask.id, yes: false }] }] });
  }
  for (const j of list(jobs).filter((x) => x.state === 'yours')) put({ id: `yours-${j.id}`, icon: 'spark', title: short(j.title), sub: `Your turn: ${short(j.step, 100)}`, acts: [{ label: 'Carry on', main: true, call: ['crew', 'on', j.id] }, { label: 'View', go: 'crew' }] });

  for (const t of list(s.tasks).filter((x) => x.on && !x.done && x.rang)) put({ id: `rang-${t.id}`, icon: 'bell', title: short(t.title), sub: `Was due ${since(t.rang, now)}.`, acts: [{ label: 'Done', main: true, call: ['start', 'tick', t.id] }, { label: 'My tasks', call: ['start', 'tasks'] }] });
  for (const t of list(s.tasks).filter((x) => x.on && !x.done && !x.rang && x.last && ['failed', 'asked', 'missed', 'limit'].includes(x.last.how) && now - x.last.at < DAY)) {
    const why = { failed: 'It did not work out.', asked: 'I have a question about it.', missed: 'The PC was off when it was due.', limit: 'It would have cost more than you allow for a day.' }[t.last.how];
    put({ id: `task-${t.id}`, icon: 'tasks', title: short(t.title), sub: why, acts: [{ label: 'My tasks', call: ['start', 'tasks'] }] });
  }

  const runs = list(s.rules?.runs).filter((r) => now - r.at < 3 * DAY);
  // The rule name and source file alone don't say where it will be moved,
  // how it will be renamed or which other records will change.
  for (const r of runs.filter((x) => x.state === 'asking')) {
    put({ id: `rule-${r.id}`, icon: 'bolt', title: short(r.name, 40) || 'Review an automation',
      sub: short(r.shown?.name, 60) || 'Check what this rule will change.',
      acts: [{ label: 'Review changes', main: true, go: 'rules' }] });
  }
  const stuck = runs.filter((x) => x.state === 'failed');
  if (stuck.length) put({ id: `stuck-${stuck[0].id}`, icon: 'bolt', title: stuck.length === 1 ? `${short(stuck[0].name, 40)} did not work out` : `${stuck.length} runs of your rules did not work out`, sub: stuck.length === 1 ? sentence(stuck[0].why || 'It stopped half way') : 'Have a look at what was in the way.', acts: [stuck.length === 1 && { label: 'Try again', main: true, call: ['rules', 'retry', stuck[0].id] }, { label: 'View', go: 'rules' }].filter(Boolean) });

  const failed = list(past).filter((p) => p.state === 'failed' && now - p.over < DAY);
  if (failed.length) {
    const [job] = failed, single = failed.length === 1;
    const retry = single && !job.noReplay && !job.retryBlocked;
    put({ id: `failed-${job.id}`, icon: 'flow', title: single ? short(job.title) : `${failed.length} jobs did not work out`,
      sub: single ? sentence(job.line || 'It did not work out') : 'They are in the Workshop, each with what was in the way.',
      acts: [retry && { label: 'Try again', main: true, call: ['crew', 'again', job.id], done: 'I’m on it again.' }, { label: 'View', go: 'crew' }].filter(Boolean) });
  }

  const c = s.connections, away = [...list(c?.mail), ...list(c?.calendar), ...list(c?.apps)].filter((a) => a.trouble && !PASSES.test(a.trouble));
  if (away.length) put({ id: `link-${away[0].id}`, icon: 'plug', title: `I can’t get into ${away.length === 1 ? short(away[0].name, 40) : `${away.length} of your accounts`}`, sub: sentence(away[0].trouble), acts: [{ label: 'Set it right', main: true, go: 'connections' }] });

  // One line for all goals: what is urgent has been named, and they have days.
  const goals = list(s.goals);
  if (goals.length) put({ id: 'goals', icon: 'goals', title: goals.length === 1 ? short(goals[0].title) : `${goals.length} goals wait for you`, sub: goals.length === 1 ? sentence(goals[0].sub) : sentence(goals.map((g) => short(g.title, 40)).slice(0, 3).join(', ')), acts: [{ label: 'View', main: true, go: goals.length === 1 ? `goals#${goals[0].id}` : 'goals' }] });

  const due = list(s.study?.decks).reduce((n, d) => n + (d.all || 0), 0);
  if (due > 0 && s.study.hasKey !== false) {
    const exam = s.study.decks.filter((d) => d.exam && d.all).sort((a, b) => a.exam.days - b.exam.days)[0];
    put({ id: 'study', icon: 'quiz', title: `${many(due, 'card is', 'cards are')} due today`, sub: exam ? `${short(exam.name, 40)}, exam ${exam.exam.text}.` : `About ${many(Math.max(1, Math.round(due / 3)), 'minute')}.`, acts: [{ label: 'Quiz me', main: true, go: 'study' }] });
  }
  return out.slice(0, MOST_NEEDS).map((x, i) => (i === MOST_NEEDS - 1 && out.length > MOST_NEEDS ? { ...x, more: out.length - MOST_NEEDS } : x));
}
const sentence = (text) => { const t = short(text, 150).replace(/^\p{Ll}/u, (x) => x.toUpperCase()); return /[.!?…]$/.test(t) ? t : `${t}.`; };
function since(at, now) {
  const min = Math.round((now - at) / 60e3);
  return min < 2 ? 'just now' : min < 60 ? `${min} minutes ago` : min < 90 ? 'an hour ago' : min < 24 * 60 ? `${Math.round(min / 60)} hours ago` : 'yesterday or before';
}

/** What of the calendar is still to come today, or is going on. */
function agenda(events, now = Date.now()) {
  const end = new Date(now).setHours(24, 0, 0, 0);
  return list(events).filter((e) => e.allDay || (e.end > now && e.start < end)).slice(0, 12).map((e) => ({ title: short(e.title || 'Something without a name', 100), start: e.start, end: e.end, allDay: !!e.allDay, now: !e.allDay && e.start <= now, place: short(e.place || '', 60) }));
}

/** "2 events and 3 tasks still to come today. Next: Stand-up at 10:30." As a sentence at the head of the page. With nothing
 *  for today it says how many wait without a date, as the list of tasks does; '' when there is nothing at all. */
function headline(events, tasks, now = Date.now(), clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), loose = 0) {
  const meet = list(events).filter((e) => !e.allDay), all = [meet.length && many(meet.length, 'event'), list(tasks).length && many(tasks.length, 'task')].filter(Boolean);
  if (!all.length) return loose ? `Nothing due today, ${loose} without a date.` : '';
  const next = [...meet.filter((e) => e.start > now), ...list(tasks).filter((t) => t.next > now).map((t) => ({ title: t.title, start: t.next }))].sort((a, b) => a.start - b.start)[0];
  return `${all.join(' and ')} still to come today.${next ? ` Next: ${short(next.title, 42)}, ${clock(next.start)}.` : ''}`;
}

const plain = (s) => String(s || '').toLowerCase().replace(/[.!?,“”"]/g, '').replace(/\s+/g, ' ').trim();
/** Things to try that fit nothing in particular. Those with a page need that page. */
const IDEAS = [
  ['clock', 'Help me focus for 25 minutes', 'Work and breaks in turn, on your screen', 'widgets'],
  ['tasks', 'Make a checklist for a weekend trip', 'It stays on your screen while you pack', 'widgets'],
  ['eye', 'What’s on my screen?', 'I look and explain it'],
  ['flow', 'Draw how a bill becomes a law', 'A diagram that builds up while I explain'],
  ['globe', 'Compare three good laptops for me', 'In the background, while you go on working', 'web'],
  ['folder', 'Tidy my Downloads folder by kind', 'You can take it all back'],
  ['bell', 'Remind me to stretch in an hour', 'Any time, in your own words'],
  ['chart', 'Chart the ten tallest mountains', 'Numbers as a picture you can save'],
  ['teach', 'Show me how to split my screen', 'I point, you do it'],
  ['folder', 'What do my files say about rent?', 'I search in what is written in them', 'files'],
  ['brush', 'Draw a lighthouse at sunset', 'By my own hand, before your eyes'],
  ['sun', 'What’s the weather this weekend?', 'For your town'],
  ['open', 'Open YouTube and find lo-fi music', 'In your own browser'],
];

/**
 * What would fit now, the best first: what he is often asked at this hour, what the hour and the day suggest, what they
 * have set up themselves, and then things to try, other ones each day.
 * @param s { pages, jobs: from the history, newest first, events, skills, setups, mail: whether one is connected }
 */
function ideas(s, now = Date.now()) {
  const has = (page) => list(s.pages).includes(page), jobs = list(s.jobs).filter((j) => j.text && !j.running && j.outcome !== 'failed');
  const d = new Date(now), hour = d.getHours(), work = d.getDay() > 0 && d.getDay() < 6, today = new Date(now).setHours(0, 0, 0, 0);
  const lately = new Set(jobs.filter((j) => now - j.at < 3 * HOUR).map((j) => plain(j.text))), saidToday = (t) => jobs.some((j) => j.at >= today && plain(j.text) === plain(t));
  const out = [], put = (icon, text, why, weight, draft = false) => out.push({ icon, text, why, weight, draft });

  // Their own habits come first: the same words on two days or more, best at about this hour.
  const often = new Map();
  for (const j of jobs) {
    const key = plain(j.text), at = new Date(j.at), o = often.get(key) || { text: j.text.trim(), days: new Set(), near: new Set() };
    o.days.add(at.toDateString());
    if (Math.min(Math.abs(at.getHours() - hour), 24 - Math.abs(at.getHours() - hour)) <= 2) o.near.add(at.toDateString());
    often.set(key, o);
  }
  for (const [key, o] of often) if (o.days.size > 1 && key.length > 5 && o.text.length <= 90 && !lately.has(key) && !/^(?:yes|no|stop|undo|again|do it)\b/.test(key)) put('clock', o.text, o.near.size > 1 ? 'You often ask for this about now' : `Asked for on ${o.days.size} days`, 60 + o.near.size * 8 + o.days.size, true);

  if (has('widgets') && hour >= 5 && hour < 11 && !saidToday('Start my day')) put('sun', 'Start my day', 'Weather, calendar and a list for the morning', 58);
  if (has('widgets') && hour >= 17 && jobs.some((j) => j.at >= today) && !saidToday('Wrap up my day')) put('check', 'Wrap up my day', 'What got done, and what moves to tomorrow', 57);
  const soon = list(s.events).find((e) => !e.allDay && e.start > now - 5 * 60e3 && e.start - now < 25 * 60e3);
  if (soon && has('widgets')) put('text', 'Start a meeting', `“${short(soon.title, 34)}” is about to begin`, 90);
  if (s.mail && hour >= 6 && !saidToday('Which of my mails need an answer?')) put('mail', 'Which of my mails need an answer?', work ? 'From the last day or two' : 'Only if you feel like it', hour < 12 ? 50 : 40);
  for (const x of list(s.setups).slice(0, 1)) put('layout', `Open my ${x.name} setup`, 'Every window back in its place', 45, true);
  for (const x of list(s.skills).filter((k) => !k.runs || now - (k.last || 0) > DAY).slice(0, 1)) put('teach', `Do my ${x.name}`.replace(/^Do my my /i, 'Do my '), x.runs ? 'You taught me this' : 'You taught me this, and it waits for its first go', 44, true);
  if (d.getDay() === 5 && hour >= 12) put('sun', 'What’s the weather this weekend?', 'For your town', 36);

  const fit = IDEAS.filter(([, , , page]) => !page || has(page)), turn = Math.floor((now - d.getTimezoneOffset() * 60e3) / DAY) * 3;
  fit.forEach((_, i) => { const [icon, text, why] = fit[(turn + i) % fit.length]; put(icon, text, why, 20 - i); });
  const seen = new Set();
  return out.sort((a, b) => b.weight - a.weight).filter((x) => !seen.has(plain(x.text)) && seen.add(plain(x.text))).slice(0, 18).map(({ icon, text, why, draft }) => ({ icon, text, why, ...(draft && { draft }) }));
}

module.exports = { needs, agenda, headline, ideas, IDEAS };
