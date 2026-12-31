'use strict';
// Every sentence that Bob says about goals; no other file has one. Short, true and in everyday words: a part is never “done”,
// a price is “about”, and nothing is counted that does not matter. Pure: goals and what has happened are given.
//
//   ASK { due, about }                           the one question while a plan is made: ask(kind, 'due', { again })
//   planned(goal, { now, lay, from, last, partial, unkept, fresh }) → '11 steps, 5 of them yours. … Shall I begin?'
//   began(goal, now)  next(goal, now, more)  far(goals, now, more)  needs(rows, wants, { goals })  made(goal, text)
//   changed(before, goal, did, now, { ops })     what a change has done, by name up to two; ends with a question when there is one
//   forget(goal, { tasks, files })  GONE         trouble(goal, step)  other(goal, row)      what waits for a word, with two ways on
//   dayLine(goals, now) → '' | 'For Lisbon, check your passport today, and two decisions are ready.'
//   refused(why, op, goal, now)                  why a change could not be made
//   short(goal) → 'Lisbon' | 'the science fair project';  label(goal) → 'Lisbon' at the head of a line;  cents(usd)
//   more: { doing, left, moved, guess, offline, awake } as run.js has them
const { nice, date, today } = require('./when');
const { over, stepOf, factOf } = require('./store');
const { fill, budget } = require('./plan');
const { strain } = require('./lay');
const { summary, whole } = require('./view');

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n) => NUMBERS[n] || String(n), many = (n, word) => `${count(n)} ${word}${n === 1 ? '' : 's'}`;
const up = (s) => s.replace(/^[“"]?\p{Ll}/u, (c) => c.toUpperCase());
/** The first word small, unless it is a name: “Check your passport” goes on in a sentence, “Mum’s cake” and “PDF of the form” stay. */
const low = (s, names = []) => (/^(?:I\b|\p{Lu}[\p{Lu}\d]|\p{Lu}\p{L}*['’]s\b)/u.test(s) || names.some((n) => s.startsWith(n)) ? s : s.replace(/^\p{Lu}/u, (c) => c.toLowerCase()));
const list = (all, word = 'and') => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} ${word} ${all.at(-1)}`);
const quoted = (s) => `“${s}”`, end = (s) => (/[.!?…]["”’)]?$/.test(s) ? s : `${s}.`);
const say = (...parts) => parts.flat().filter(Boolean).map((s) => end(up(String(s).trim()))).join(' ');

function cents(usd) {
  if (!(usd >= 0.005)) return 'less than a cent';
  const n = Math.round(usd * 100);
  return n < 100 ? `${n} cent${n === 1 ? '' : 's'}` : `$${(n / 100).toFixed(2).replace(/\.00$/, '')}`;
}

/** What they would call it: the place of a trip, or the title as a thing. */
function short(goal) {
  const place = goal.kind === 'trip' && /\b(?:to|in|through|around|across) (\p{Lu}.*)$/u.exec(goal.title)?.[1];
  if (place) return place;
  const { title } = goal;
  if (/^(?:the|my|our|a) /i.test(title)) return low(title);
  // A title in capitals throughout, with a name at its head, or that is an order (“Learn Spanish”) stands as it is.
  if (/^\p{Lu}[\p{L}]*['’]s\b/u.test(title) || /^(?:learn|move|run|finish|write|build|launch|open|get|pass|renovate|clear|set|start|make|plan|become|find|save|apply|train|swim|redecorate|clean)\b/i.test(title)) return /['’]s\b/.test(title.split(' ')[0]) ? title : quoted(title);
  return `the ${low(title, goal.names.filter((n) => /^\p{Lu}/u.test(n)))}`;
}
const label = (goal) => (goal.kind === 'trip' ? up(short(goal)) : goal.title);
const titleOf = (goal, s) => fill(s.title, goal).replace(/\{\w+\}/g, '…');

// --- his part in one half sentence: “I’m comparing three hotels” --------------------------------------------------------------------------
const DOES = new Set('compare find write make look check plan research calculate list collect sum summarise summarize gather draft prepare create suggest work estimate choose pick sort read translate turn put explain say show draw build design describe search explore outline review update get set note match map figure identify analyse analyze organise organize propose pull compile decide cook track lay'.split(' '));
const TWICE = new Set(['get', 'set', 'plan', 'put', 'sum', 'map']);
const ing = (w) => (w === 'lay' || !/e$/.test(w) ? `${w}${TWICE.has(w) ? w.at(-1) : ''}ing` : `${w.slice(0, -1)}ing`);
function doing(goal, s) {
  const title = titleOf(goal, s), [, verb, rest] = /^(\p{L}+)(.*)$/u.exec(title) || [];
  return verb && DOES.has(verb.toLowerCase()) ? `I’m ${ing(verb.toLowerCase())}${rest.replace(/\byour\b/g, 'your')}` : `I’m on ${quoted(title)}`;
}

// --- planning --------------------------------------------------------------------------------------------------------------------------------
const PLANNING = 'I’m planning it.';
const QUESTION = { trip: 'Which day do you leave?', event: 'When is it?', project: 'When is it due?', move: 'Which day do you move?', learn: 'When is it?', other: 'When should it be done?', about: 'What is it about?' };
/** @param what 'due' or 'about'; an answer about the topic is waited for, one about the day is not */
const ask = (kind, what, { first = true } = {}) => (what === 'about' ? QUESTION.about : `${first ? `${PLANNING} ` : 'And '}${first ? QUESTION[kind] || QUESTION.other : low(QUESTION[kind] || QUESTION.other)}`);

const yours = (goal) => goal.steps.filter((s) => s.who !== 'bob' && s.state !== 'skipped');
const size = (goal) => { const all = goal.steps.filter((s) => s.state !== 'skipped').length, n = yours(goal).length; return `${all} step${all === 1 ? '' : 's'}, ${n === all ? 'all of them yours' : n ? `${n} of them yours` : 'all of them mine'}`; };
const price = (goal) => (goal.guess >= 0.005 ? `About ${cents(goal.guess)}, never more than ${cents(goal.limit).replace(/ cents?$/, '')}` : 'It costs next to nothing');
const BEGIN = 'Shall I begin?';

const nth = (day) => { const n = Number(day.slice(8)); return `the ${n}${n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`; };
/** “The 9th to the 13th of March”. */
const range = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? `${nth(a)} to ${nth(b)} of ${date(b).split(' ')[1]}` : `${date(a)} to ${date(b)}`);

/** How it fits before the day: at most one sentence, the one that matters most. */
function fits(goal, lay, now) {
  if (!lay || !goal.due) return '';
  if (lay.fits === false && lay.cut?.length) return `It doesn’t fit before ${nice(goal.due.day, now)}. I’d leave out ${list(lay.cut.slice(0, 2).map((id) => quoted(titleOf(goal, stepOf(goal, id)))))}`;
  if (lay.fits === false) return `It doesn’t all fit before ${nice(goal.due.day, now)}`;
  const tight = (lay.tight || []).map((id) => stepOf(goal, id)).filter((s) => s && s.who !== 'bob' && s.day && !over(s)).sort((a, b) => a.day.localeCompare(b.day))[0];
  return tight ? `That’s tight: ${quoted(titleOf(goal, tight))} has to be done ${on(tight.day, now)}` : '';
}
const on = (day, now) => { const d = nice(day, now); return /^(?:today|tomorrow|yesterday)$/.test(d) ? d : `on ${d}`; };
const by = (day, now) => { const d = nice(day, now); return /^(?:today|tomorrow)$/.test(d) ? d : `by ${d}`; };

/** Four sentences at most; the page has the rest. */
function planned(goal, { now, lay = null, unkept = goal.private, fresh = true } = {}) {
  const { due } = goal, when = !fresh || !due ? '' : due.from === 'calendar' ? `I took ${due.last ? range(due.day, due.last) : nice(due.day, now)} from your calendar` : !due.sure ? `I’ve planned for ${nice(due.day, now)}, as you didn’t name a day` : '';
  const room = fits(goal, lay, now), kept = unkept ? 'I’ll keep it only until I’m closed' : '';
  return say(size(goal), room || when, kept && !(room || when) ? kept : '', `${price(goal)}. ${BEGIN}`);
}

const first = (goal, now) => whole(goal, { now }).next;
function began(goal, now, { runs = [] } = {}) {
  const mine = runs.length, { yours: step } = first(goal, now);
  if (mine) return say(`I’m on the first ${mine === 1 ? 'one' : count(mine)}`);
  if (step) return say(`Your turn first: ${low(titleOf(goal, stepOf(goal, step.id)))}${step.day ? `, ${by(step.day, now)}` : ''}`);
  return say('It has begun. I start on it as soon as I can');
}

// --- how it stands ------------------------------------------------------------------------------------------------------------------------------
function theirs(goal, now) {
  const id = first(goal, now).yours?.id, s = id && stepOf(goal, id);
  if (!s) return '';
  const title = titleOf(goal, s);
  return !s.day ? title : s.day < today(now) ? `${quoted(title)} was meant for ${nice(s.day, now)}` : `${title}, ${by(s.day, now)}`;
}
const ready = (n) => (n ? `${many(n, 'decision')} ${n === 1 ? 'is' : 'are'} ready` : '');
const decisions = (goal) => goal.steps.filter((s) => s.who === 'decide' && !over(s) && s.options.length).length;
const COME = { paused: (g) => `${up(short(g))} is on hold. Say “go on with ${short(g)}” when you want`, done: (g) => `${up(short(g))} is done. Nothing is left`, draft: (g) => `${up(short(g))} hasn’t begun. ${BEGIN}` };

function next(goal, now, more = {}) {
  if (COME[goal.state]) return say(COME[goal.state](goal));
  const mine = whole(goal, { now, ...more }).next.mine.filter((s) => s.state === 'going').map((s) => stepOf(goal, s.id))[0], own = theirs(goal, now), busy = mine && doing(goal, mine), n = decisions(goal);
  const wait = !mine && (more.offline ? 'My part waits for the internet' : more.left ? `My part waits, as its ${cents(goal.limit)} are used up` : '');
  return say(own || (n ? '' : 'Nothing for you right now'), busy || wait, ready(n));
}

function status(goal, now, more = {}) {
  if (goal.state === 'done') return 'done';
  if (goal.state === 'draft') return 'not begun yet';
  const s = summary(goal, now, more), { late } = strain(goal, now), n = decisions(goal), done = `${s.done} of ${s.all}`;
  const how = goal.state === 'paused' ? 'stopped' : more.offline ? 'waits for the internet' : more.left ? 'its money is used up' : n ? `${many(n, 'decision')} ${n === 1 ? 'waits' : 'wait'} for you` : s.needs ? 'waits for you' : late.size ? `${count(late.size)} step${late.size === 1 ? ' is' : 's are'} late` : goal.due ? 'on time' : '';
  return [done, how].filter(Boolean).join(', ');
}
/** @param more (goal) → what run.js knows of it */
function far(goals, now, more = () => ({})) {
  if (!goals.length) return 'You have no goals right now.';
  const open = goals.filter((g) => g.state !== 'done'), shown = (open.length ? open : goals).slice(0, 4), rest = (open.length ? open : goals).length - shown.length;
  return say(shown.map((g) => `${label(g)}: ${status(g, now, more(g))}`), rest > 0 && `${up(count(rest))} more ${rest === 1 ? 'is' : 'are'} on the page`);
}

// --- what he needs ----------------------------------------------------------------------------------------------------------------------------------
/** “Which hotel do you take?” is about the hotel; any other question stands for itself. */
const topic = (question) => { const m = /^(?:which|what) ([\p{L}-]+(?: for [^?]+)?)\b(?=.* (?:do|should|would|will|shall|is|are) )/iu.exec(question)?.[1]; return m && !/^(?:do|should|would|will|is|are|kind|time|day)\b/i.test(m) ? `The ${m}` : ''; };
const reason = (why) => why.replace(/[.!]+$/, '');
function pick(row, why) {
  const { label: name, why: because } = row.options[row.pick] || row.options[0], about = topic(row.question), kind = about.split(' ')[1]?.toLowerCase();
  const thing = kind && new RegExp(`^(?:the |a )?${kind}(?: (?=in|at|on|by|near|with))`, 'i').test(name) ? name.replace(new RegExp(`^(?:the |a )?${kind} `, 'i'), 'the one ') : /^the /i.test(name) ? low(name) : name;
  const text = about ? `${about}: I’d take ${thing}` : `${row.question} I’d take ${thing}`;
  return why && because ? `${end(text)} ${end(up(reason(because)))}` : end(text);
}
/**
 * @param rows of ask.batch(): the decisions that are read out;  wants: sentences of trouble() and other(), when nothing is to be decided
 * @returns { text, question } the question is what a yes answers
 */
function needs(rows, wants, goals, { more = 0 } = {}) {
  if (rows.length) {
    const named = [...new Set(rows.map((r) => r.id))].map((id) => goals.find((g) => g.id === id)).filter(Boolean), question = rows.length === 1 ? 'Shall I go with that?' : rows.length === 2 ? 'Shall I go with both?' : `Shall I go with these ${count(rows.length)}?`;
    const head = `${up(many(rows.length, 'thing'))} for ${list(named.map(short))}.`;
    return { text: [head, ...rows.map((r) => pick(r, rows.length < 3)), wants.length ? end(`${up(count(wants.length))} more ${wants.length === 1 ? 'thing is' : 'things are'} on the page`) : ''].filter(Boolean).join(' '), question };
  }
  if (wants.length) return { text: [wants[0].text, wants.length + more > 1 ? end(`${up(count(wants.length + more - 1))} more ${wants.length + more === 2 ? 'thing is' : 'things are'} on the page`) : ''].filter(Boolean).join(' '), question: wants[0].question, act: wants[0].act };
  return { text: 'Nothing right now.', question: '' };
}

/** What a step wants, with two ways on. @returns { text, question, act: what a yes does, as ops or 'press' } */
function trouble(goal, s) {
  const title = titleOf(goal, s), why = s.why ? `: ${low(reason(s.why))}` : '';
  if (s.state === 'failed') return { text: `${end(`I couldn’t ${low(title)}${why}`)} The rest goes on.`, question: 'Shall I try again, or do you want to look yourself?', act: [{ op: 'again', step: s.id }] };
  if (s.state === 'part') return { text: `${quoted(title)} is only half there${s.why ? `: ${low(reason(s.why))} is missing`.replace(/ (?:is|are) missing is missing$/, ' is missing').replace(/(missing\b.*) is missing$/, '$1') : ''}.`, question: 'Is it good enough like that?', act: [{ op: 'take', step: s.id }] };
  if (s.state === 'held' && s.why === 'press') return { text: `${quoted(title)} opens a program, so I wait for your word.`, question: 'Shall I do it now?', act: 'press' };
  if (s.state === 'held') return { text: `You stopped ${quoted(title)}.`, question: 'Shall I go on with it?', act: [{ op: 'again', step: s.id }] };
  if (s.look) return { text: `You’ve done ${quoted(title)}, but the ${low(s.look)} is another one since.`, question: '', act: null };
  return null;
}
/** One of `need.other` of the page. */
function other(goal, row) {
  if (row.kind === 'limit') return { text: `${up(short(goal))} has used its ${cents(goal.limit)}. ${end(`${up(many(Number(row.text), 'step'))} ${row.text === '1' ? 'is' : 'are'} left, about ${cents(row.usd)}`)}`, question: 'Go on?', act: 'limit' };
  if (row.kind === 'day') return { text: `Your calendar has ${short(goal)} on ${row.text} now.`, question: 'Shall I go by that?', act: [{ op: 'due', day: row.day, from: 'calendar', event: goal.due?.event || '' }] };
  return { text: `${end(`${list(goal.steps.filter((s) => s.state === 'stale' && !s.redo).slice(0, 2).map((s) => quoted(titleOf(goal, s))))} went by something that has changed`)} Doing that again costs about ${cents(row.usd)}.`, question: 'Shall I?', act: goal.steps.filter((s) => s.state === 'stale' && !s.redo).map((s) => ({ op: 'again', step: s.id })) };
}

// --- changes --------------------------------------------------------------------------------------------------------------------------------------------------
const REFUSED = {
  gone: () => 'That step is no longer there', over: (op, g) => `${quoted(titleOf(g, stepOf(g, op.step) || { title: 'That step' }))} is done already`, past: () => 'That day is over already', empty: () => 'I didn’t get what it should be',
  full: () => 'The plan is as long as it can be. Leave something out first', last: () => 'That is the only step left. Say “forget it” if you don’t want the goal any more', binds: (op, g) => `${quoted(titleOf(g, stepOf(g, op.step) || { title: 'That' }))} I leave to you, as it needs your name or your money. I can get it ready`,
  answer: () => 'I need to know what you take', first: () => 'Something else has to be done before that', 'no-result': () => 'There is no result for that yet', 'same-day': () => 'It is on that day already', wrong: () => 'I couldn’t make that change',
};
const refused = (why, op, goal) => end((REFUSED[why] || REFUSED.wrong)(op || {}, goal));

/** What was done, in a word, before what follows from it. */
function did(op, before, goal, now, all) {
  const s = op.step && typeof op.step === 'string' ? stepOf(goal, op.step) || stepOf(before, op.step) : null, name = s && quoted(titleOf(goal, s)), f = op.op === 'set' && (factOf(goal, op.key) || goal.facts.find((x) => x.label === op.label || x.key === String(op.key).toLowerCase()));
  return { due: () => (goal.due ? `${up(goal.due.is ? `the ${low(goal.due.is)}` : 'it')} is ${on(goal.due.day, now)} now` : 'It has no day now'), set: () => (f?.value ? `${f.label}: ${f.value}` : 'That’s taken out'), name: () => `It’s called ${quoted(goal.title)} now`, limit: () => `Up to ${cents(goal.limit)} for it now`,
    tick: () => (op.on === false ? `${name} is open again` : `${name} is ticked off`), drop: () => `${name} is out`, skip: () => (op.on === false ? `${name} is back in` : `${name} is skipped`), move: () => (s?.day ? `${name} is ${on(s.day, now)} now` : `${name} has a new place`), give: () => (s?.who === 'you' ? `${name} is yours now` : s?.who === 'decide' ? `I take ${quoted(s.answer)}` : `I do ${name}`),
    again: () => (s?.who === 'bob' ? `I do ${name} again` : `${name} is open again`), answer: () => (s?.answer ? s.answer.replace(/^(?:The|A|An) /, (w) => w.toLowerCase()) : ''), take: () => `${name} stays as it is`, edit: () => `${name} is changed`, add: () => `I’ve added ${quoted(goal.steps.find((x) => !stepOf(before, x.id) && all.added.has(x.id) && all.added.delete(x.id))?.title || 'a step')}` }[op.op]?.() || '';
}
/**
 * @param d the `did` of change.js apply()
 * @returns { text, question, act } act: ops of a yes, 'begin' for a draft
 */
function changed(before, goal, d, now, { ops = [], from = 'said' } = {}) {
  const fine = ops.filter((op) => !d.refused.some((r) => r.op === op)), no = d.refused.map((r) => refused(r.why, r.op, before));
  if (!fine.length && no.length) return { text: no[0], question: '' };
  const asks = d.asks && d.stale.length ? { text: `That would do ${d.stale.length < 3 ? list(d.stale.map((id) => quoted(titleOf(goal, stepOf(goal, id))))) : many(d.stale.length, 'step')} again, about ${cents(d.usd)}.`, question: 'Shall I?', act: d.stale.map((id) => ({ op: 'again', step: id })) } : null;
  if (goal.state === 'draft') return { text: say(no.length ? no[0] : 'Done', size(goal), fits(goal, d.lay, now)), question: BEGIN, act: 'begin' };
  const answers = fine.filter((op) => op.op === 'answer'), all = { added: new Set(d.added) };
  const head = answers.length && answers.length === fine.length ? `Noted: ${list(answers.map((op) => did(op, before, goal, now, all)).filter(Boolean))}` : fine.length <= 2 ? fine.map((op) => did(op, before, goal, now, all)).filter(Boolean) : 'Done';
  // By name what they would otherwise not expect: other steps than the ones that they have just spoken of.
  const spoken = new Set(fine.map((op) => op.step)), other = [...new Set([...d.stale, ...d.halt.filter((id) => stepOf(goal, id)), ...d.moved])].filter((id) => !spoken.has(id)), names = other.slice(0, 2).map((id) => quoted(titleOf(goal, stepOf(goal, id))));
  const touches = fine.some((op) => ['due', 'set', 'drop', 'edit', 'move', 'add'].includes(op.op));
  const more = other.length ? `${up(many(other.length, 'other step').replace(/^one other step$/, 'one step'))} ${other.length === 1 ? 'changes' : 'change'}${other.length < 3 ? `: ${list(names)}` : ''}. The rest stays` : touches ? 'Nothing else changes' : '';
  const step = fine.length === 1 && fine[0].op === 'tick' && fine[0].on !== false && goal.state === 'on' ? theirs(goal, now) : '';
  const over = before.state !== 'done' && goal.state === 'done' ? `That was the last step. ${up(short(goal))} is done` : '';
  return { text: [say(head, no[0], asks ? '' : more.replace('other steps', 'steps'), fine.some((op) => op.op === 'due') ? fits(goal, d.lay, now) : '', step && `Next: ${low(step)}`, over), asks?.text].filter(Boolean).join(' '), question: asks?.question || '', act: asks?.act };
}
const FROM_MODEL = 'I didn’t get what should change. Say it once more in other words?';

const made = (goal, text) => say(`I’ll make it with what we have, and keep it with ${short(goal)}`);
const calendar = (n) => (n ? say(`${up(many(n, 'step'))} ${n === 1 ? 'is' : 'are'} in your calendar`) : 'None of your steps has a day ahead that isn’t there already.');

// --- the end of one --------------------------------------------------------------------------------------------------------------------------------------------
function forget(goal, { tasks = 0, files = 0 } = {}) {
  const what = ['the plan', goal.steps.some((s) => s.out) && 'its results', tasks && `its ${tasks === 1 ? 'open task' : `${tasks} open tasks`}`].filter(Boolean);
  return `Delete ${list(what)}?${files ? ` The ${files === 1 ? 'file stays' : `${files} files stay`} in Documents.` : ''}`;
}

/** One line for all of them at the start of a day, and none when there is nothing for today. */
function dayLine(goals, now) {
  const here = today(now), rows = goals.filter((g) => g.state === 'on').map((g) => {
    const s = g.steps.filter((x) => x.who === 'you' && !over(x) && x.day && x.day <= here && x.needs.every((n) => over(stepOf(g, n) || { state: 'done' }))).sort((a, b) => a.day.localeCompare(b.day))[0];
    return { g, s, n: decisions(g) };
  }).filter((x) => x.s || x.n), own = rows.filter((x) => x.s).slice(0, 2), n = rows.reduce((sum, x) => sum + x.n, 0);
  if (!rows.length) return '';
  const parts = own.map(({ g, s }) => `for ${short(g)}, ${s.day < here ? `${quoted(titleOf(g, s))} was meant for ${nice(s.day, now)}` : `${low(titleOf(g, s))} today`}`);
  if (!parts.length) return say(`For ${list(rows.map((x) => short(x.g)).slice(0, 2))}, ${ready(n)}`);
  return say(`${parts.join('; ')}${n ? `, and ${ready(n)}` : ''}`);
}

/** One row for the start page and for “what needs me”: { title, sub } or null. */
function waiting(goal, now, more = {}) {
  if (goal.state !== 'on') return null;
  const n = summary(goal, now, more).needs, here = today(now), id = first(goal, now).yours?.id, s = id && stepOf(goal, id), due = s?.day && s.day <= here;
  if (!n && !due) return null;
  return { id: goal.id, title: goal.title, sub: [due && theirs(goal, now), n && ready(decisions(goal)) || (n && 'Something waits for your word')].filter(Boolean).map(up).join('. ') };
}

/** For the model, when they speak of a goal: what it is and how it stands. */
const lore = (goal, now) => `Their goal “${goal.title}”${goal.due ? `, ${goal.due.is || 'due'} ${goal.due.day}` : ''}: ${[goal.facts.filter((f) => f.value).slice(0, 5).map((f) => `${f.label} ${f.value}`).join('; '), theirs(goal, now) && `next for them: ${theirs(goal, now)}`, status(goal, now)].filter(Boolean).join('. ')}`.slice(0, 400);

/** Several at once: only what is theirs, one line each. */
const nexts = (goals, now) => say(goals.slice(0, 3).map((g) => `${label(g)}: ${theirs(g, now) ? low(theirs(g, now)) : 'nothing for you right now'}`), ready(goals.reduce((n, g) => n + decisions(g), 0)));

module.exports = { ask, nexts, planned, began, next, far, needs, trouble, other, changed, refused, made, calendar, forget, dayLine, waiting, lore, short, label, cents, status, doing, list, many, up, say, PLANNING, BEGIN,
  FROM_MODEL, NO_LINE: 'I can’t plan it without the internet. I’ve kept your wish; try again on the page.', NO_GOAL: 'That goal is no longer there.', KEEPS: (g) => say(`All right, ${short(g)} stays`), NO_WISH: 'All right, no plan then.',
  UNDONE: (g) => say(`Taken back. ${up(short(g))} is as it was before`), DAY: (day, now) => say(`${up(nice(day, now))}. The plan is nearly there`), GUESSED: 'All right, I guess a day and you can change it.', GOALS: 'Here are your goals.',
  PRESSED: (doing) => say(doing), NOTHING_TO: 'There is nothing for that right now.', OFFHAND: 'That didn’t work. Nothing has changed.',
  LEFT: (n) => say(`${up(many(n, 'decision'))} ${n === 1 ? 'stays' : 'stay'} open`), PAUSE: (goals) => say(`${up(list(goals.map(short)))} ${goals.length > 1 ? 'are' : 'is'} on hold`), GO: (goals) => say(`I go on with ${list(goals.map(short))}`), GONE: 'Gone.', BACK: 'It’s back.', NOTHING: 'There’s nothing to take back.', LATER: 'All right. It waits on the page.', THERE: (g) => say(`${up(short(g))} is there already`),
  WHICH: (goals) => `For ${list(goals.map(short), 'or')}?`, NO_PLAN: 'I couldn’t make a good plan just now. I’ve kept your wish; try again on the page.', TOPIC: 'Tell me what it should be, like “new goal: move to Leeds by June”.', NONE: 'You have no goals right now. Say “help me plan” and what it is, and I’ll begin one.',
  OFFER: 'Shall I make a goal of it? I plan the steps and do my part over the days.', OPEN: (g) => `Here is ${short(g)}.`, NOTED: 'Noted.', WAIT: 'All right. They wait on the page.', OFFLINE: 'I can’t do that without the internet. Nothing has changed.', DRAFT: (g) => say(`${up(short(g))} hasn’t begun`), REST: 'All right, I keep what we have.' };
