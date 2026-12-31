'use strict';
// When a sentence is more than Bob can take apart himself: "we're having a farewell party on the fifth of March, can you
// get us the blue room for that?". Whether that is so, and what the model is told then: which jobs were taught, what each
// of them needs, and that one line does it. Without this the model would do by hand what he has learned already.
const { keyOf } = require('../teach/store');
const { dates } = require('../teach/dates');

const FULL = 3, SHORT = 12;
const LINKS = /\s(?:with|in|on|at|from|to|and|for|about|by|this|next)\s+\S/i;
const words = (s) => keyOf(s).split(' ').filter((w) => w.length > 2);
const told = (p) => !p.made;
// These stand in every sentence and say nothing of what it is about.
const FILLER = /^(?:the|and|for|you|your|our|with|this|that|these|those|what|when|where|which|who|how|are|was|were|has|have|had|can|could|would|will|should|please|from|into|out|off|all|any|not|but|then|them|they|she|her|his|him|its|get|got|make|made|open|write|send|put|new|one|two|just|now|some|there|here|about|does|did|goes|want|need|like|show|tell|give|let|job|jobs|print|file|name|date|text|line)$/;
const AGAIN = /\b(?:same|again|another|also|too|next|instead|once more|one more)\b/i;

/** Whether one of the values has swallowed what belongs to others: "a board meeting on January 28th, in the blue room" as the purpose. */
function crowded(skill, values) {
  const open = skill.params.filter((p) => told(p) && values[p.key] === undefined);
  // "low priority" as the subject, and another thing as the priority: they were said in another order.
  const named = (p, o) => o !== p && !['date', 'file'].includes(o.kind) && o.label.length > 3 && ` ${keyOf(values[p.key])} `.includes(` ${keyOf(o.label)} `) && !` ${keyOf(p.value || '')} `.includes(` ${keyOf(o.label)} `);
  if (skill.params.some((p) => p.kind !== 'file' && typeof values[p.key] === 'string' && values[p.key].length < 60 && skill.params.some((o) => told(o) && named(p, o)))) return true;
  if (!open.length) return false;
  const must = open.some((p) => p.ask);
  return skill.params.some((p) => {
    const v = values[p.key];
    if (v === undefined || p.kind === 'file' || p.kind === 'date' || /^["“].*["”]$/.test(v)) return false;
    // "Miller, Baker" where a comma was shown as well is one value.
    if (/[,;]/.test(v) && !/[,;]/.test(p.value || '')) return true;
    const said = ` ${keyOf(v)} `;
    if (open.some((o) => (o.kind === 'date' ? dates(v).length > 0 || /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today)\b/i.test(v) : [o.value, ...(o.options || [])].some((x) => x && said.includes(` ${keyOf(String(x))} `)) || said.includes(` ${keyOf(o.label)} `)))) return true;
    return (must ? LINKS : /\swith\s+\S/i).test(v) && !LINKS.test(p.value || '');
  });
}

/**
 * "6 boxes of envelopes" where "Please send 20 boxes of paper." was shown: only that part of the sentence is another one.
 * @returns the whole sentence with it, or what was said when it does not go into the shown one
 */
function fitted(shown, said) {
  // "milk, bread and tea" for a list that stood one below the other
  // "opening at 9:00" where "8:30" was: the time is meant, and not the words around it.
  const form = (w) => w.replace(/\d+/g, '0');
  if (/^\d[\d:.,/-]*$/.test(shown.trim()) && /\s/.test(said.trim())) { const like = said.trim().split(/\s+/).filter((w) => form(w) === form(shown.trim())); if (like.length === 1) return like[0]; }
  // The same words without their line breaks are the shown text, passed on by somebody who saw it on one line.
  if (/\n/.test(shown) && !/\n/.test(said) && shown.trim().split(/\s+/).join(' ') === said.trim().split(/\s+/).join(' ')) return shown;
  const lines = shown.split('\n').filter((l) => l.trim());
  if (lines.length > 1 && lines.every((l) => l.length < 40 && !/[.!?,]$/.test(l.trim())) && !/\n/.test(said) && /,/.test(said)) return said.split(/\s*,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean).map((x) => (/^\p{Lu}/u.test(lines[0]) ? x.charAt(0).toUpperCase() + x.slice(1) : x)).join('\n');
  const a = shown.trim().split(/\s+/), b = said.trim().split(/\s+/), bare = (w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (b.length < 3 || b.length >= a.length || /\n/.test(shown)) return said;
  let best = -1, most = 0;
  for (let i = 0; i + b.length <= a.length; i++) {
    const n = b.filter((w, k) => bare(w) === bare(a[i + k]) || (/^\d+$/.test(bare(w)) && /^\d+$/.test(bare(a[i + k])))).length;
    if (n > most) [best, most] = [i, n];
  }
  if (most < 2 || most * 2 < b.length) return said;
  const end = /[.,;:!?]+$/.exec(a[best + b.length - 1])?.[0] || '';
  return [...a.slice(0, best), ...b.slice(0, -1), b.at(-1).replace(/[.,;:!?]+$/, '') + end, ...a.slice(best + b.length)].join(' ');
}

const SMALL = /^(?:for|with|on|at|from|to|till|until|and|by|in|of|the|a|an|is|starting|beginning|as|please|now|new|next|name|number|date|time|times|mail|email|hours|it|s)$/;
const nth = (p) => ['time', 'second time', 'third time'].indexOf(p.label.toLowerCase());
const SHAPES = [
  ['mail', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (p) => /@/.test(p.value || '')],
  ['date', null, (p) => p.kind === 'date'],
  ['time', /(?<![\d:.,/])\d{1,2}:\d{2}(?![\d:])/g, (p) => /^\d{1,2}:\d{2}$/.test(p.value || '')],
  ['name', /\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){0,2}/gu, (p) => p.kind === 'text' && /^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,2}$/u.test(p.value || '')],
];
/**
 * "My job interview with Kim Baker, kim@example.com, on 01/19/2027 at 14:30": each value tells by its shape where it belongs,
 * and nothing else was said. @returns { skill, values }, or null as soon as anything is left over or could go to two places
 */
function shaped(text, skills) {
  const plain = String(text).replace(/\s+/g, ' '), skill = [...skills].sort((a, b) => b.name.length - a.name.length).find((s) => plain.toLowerCase().includes(s.name.toLowerCase()));
  if (!skill) return null;
  let rest = plain.slice(plain.toLowerCase().indexOf(skill.name.toLowerCase()) + skill.name.length);
  const values = {}, open = skill.params.filter((p) => told(p) && !p.of);
  for (const [kind, re, fits] of SHAPES) {
    const said = re ? [...rest.matchAll(re)].map((m) => m[0]) : dates(rest).map((d) => d.text), places = open.filter((p) => values[p.key] === undefined && fits(p));
    if (kind === 'time') places.sort((a, b) => nth(a) - nth(b));
    if (!said.length) continue;
    // Two names could be either way round; the hours of a day are said in their order.
    if (said.length !== places.length || (said.length > 1 && kind !== 'time')) return null;
    said.forEach((v, i) => { values[places[i].key] = v; rest = rest.replace(v, ' '); });
  }
  if (!Object.keys(values).length || keyOf(rest).split(' ').filter(Boolean).some((w) => !SMALL.test(w))) return null;
  return { skill, values };
}

const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** The lines of a text in their order. */
const ordered = (params) => { const lines = params.filter((p) => /^Line \d$/.test(p.label)).sort((a, b) => a.label.localeCompare(b.label)); return params.map((p) => (lines.includes(p) ? null : p)).flatMap((p) => p || lines.splice(0, 1)); };
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[|`]/g, '/').trim();
const line = (s) => {
  const params = ordered(s.params.filter(told)), needs = params.filter((p) => p.ask).map((p) => p.label);
  return `\`${['skill ' + flat(s.name), ...params.slice(0, 8).map((p) => `${flat(p.label)}: ${short(flat(p.value) || '?', 60)}${p.of ? ' (made from the others unless they say one)' : ''}`)].join(' | ')}\`${needs.length ? ` (new each time: ${needs.join(', ')})` : ''}`;
};

/** What the model is told of the taught jobs that a wish may be about, or ''. */
function offer(text, skills, { latest = null } = {}) {
  if (!skills.length) return '';
  const said = new Set(words(text).filter((w) => !FILLER.test(w))), near = (s) => {
    const name = new Set([s.name, ...s.wordings].flatMap(words)), more = new Set([s.about || '', ...s.params.flatMap((p) => [p.label, p.value || '']), ...(s.master?.stages || []).map((x) => x.name)].flatMap(words));
    return [...said].reduce((n, w) => n + ([...name].some((x) => x === w || (w.length > 3 && x.length > 3 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5))))) ? 3 : more.has(w) ? 1 : 0), s.id === latest?.id && AGAIN.test(text) ? 1 : 0);
  };
  const all = skills.map((s) => ({ s, n: near(s) })).sort((a, b) => b.n - a.n || (b.s.last || 0) - (a.s.last || 0));
  // What was filled in last time may be a customer or a sum: it leaves this PC only for a wish that has to do with that job.
  const full = all.filter((x, i) => i < FULL && x.n > 0).map((x) => x.s), rest = all.map((x) => x.s).filter((s) => !full.includes(s)).slice(0, SHORT);
  const lined = full.some((s) => s.params.some((p) => /^Line \d$/.test(p.label)));
  return [
    'Jobs that the user taught Bob, with the values of last time. If they want one of these done, also when they call it something else, answer with that one `skill` line and `done`, and nothing else: he does all of it himself and checks it, from whatever is on the screen.',
    ...full.map(line),
    rest.length ? `${full.length ? 'Also: ' : ''}${rest.map((s) => `\`skill ${flat(s.name)}${ordered(s.params.filter(told)).slice(0, 5).map((p) => ` | ${flat(p.label)}: …`).join('')}\``).join(', ')}` : '',
    'Put in the values they say now, each bare and written the way the last one was (dates too). Leave out those they do not mention: he asks for what he needs. Do not ask whether you should. Only when they said something that has no place in the line, `ask` about that, once. If no job fits, forget this',
    lined ? '“Line 2”, “Line 3” are the lines of a text. If they name a thing without saying which line it takes the place of, `ask` “Instead of which one: …?” with the lines there are' : '',
  ].filter(Boolean).join('\n');
}

module.exports = { crowded, fitted, offer, shaped };
