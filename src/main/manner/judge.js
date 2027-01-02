'use strict';
// Holds a new text against the old one and against all that was wished, says to the model what it is to be and what is not
// right yet, puts right what can be put right without it, and knows what may truly be said to the user afterwards.
const { tongueOf } = require('../text/tongue');
const { countOf, paragraphs, sentences: cut, LINK } = require('../text/demands');
const { levelOf, dialectOf, toneOf, TONGUES, say: named } = require('./lists');
const { spans } = require('./spans');
const { level, against, moved } = require('./levels');
const { dialect, swap, spelt } = require('./dialects');
const { faults, LONG } = require('./sentences');
const { facts, even, core, alike } = require('./facts');

const quoted = (all) => all.slice(0, 6).map((x) => `“${x}”`).join(', ');
const few = (s, n = 11) => { const w = s.replace(/\s+/g, ' ').trim().split(' '); return w.length > n ? `${w.slice(0, n).join(' ')} …` : w.join(' '); };
const listOf = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const number = (n) => String(Math.round(n * 10) / 10);

/** How much of the wording is still there: the share of runs of three words, leaving out what has to stay. null for very short texts. */
function keptOf(was, is) {
  const runs = (text) => {
    let s = '', at = 0;
    for (const x of spans(text)) (s += `${text.slice(at, x.from)} \u0001 `), (at = x.to);
    const w = even(s + text.slice(at)).toLowerCase().match(/[\p{L}']+|\u0001/gu) || [], out = [];
    for (let i = 0; i + 2 < w.length; i++) if (!w.slice(i, i + 3).includes('\u0001')) out.push(w.slice(i, i + 3).join(' '));
    return out;
  };
  const a = runs(was), b = new Set(runs(is));
  return a.length < 8 ? null : a.filter((r) => b.has(r)).length / a.length;
}
/** How much of it may stay at most, or has to stay at least. Set with twelve written examples (lightly 0.87 to 0.93, clearly 0.29 to 0.44, wholly up to 0.02), see test/manner-judge.test.js. */
const LIMITS = { lightly: [0.5, 1], clearly: [0, 0.65], wholly: [0, 0.3] };

const CONTRACTED = /\b(?:\p{L}+n't|(?:i|we|you|they|he|she|it|that|there|what|who|let)'(?:s|m|re|ve|ll|d)|gonna|wanna|gotta|kinda|ain't)\b/giu, SLANG = /\b(?:guys|stuff|kids|awesome|super (?:cool|nice|good)|a lot of|lots of|okay|ok|yeah|cool|crazy|pretty (?:good|bad|much)|kind of|sort of|big deal)\b/gi;
const outside = (text, rule) => { const all = spans(text, { tongue: 'en' }).filter((s) => s.kind !== 'name'); return [...even(text).matchAll(rule)].filter((m) => !all.some((s) => s.from <= m.index && s.to > m.index)).map((m) => m[0]); };

/** Whether a dialect can be spoken of for this text at all: a Brazilian Portuguese that always holds says nothing about an English mail. */
const fitting = (key, text) => { const t = tongueOf(text); return !!dialectOf(key) && (!t || t === key.slice(0, 2)); };

// --- for the model ---------------------------------------------------------------------------------------------
const FOR = {
  plain: 'For readers who find reading hard: short words, one thing a sentence, up to about 10 words; explain a term that has to stay.',
  simple: 'For anybody at the first reading: sentences up to about 14 words, everyday words; explain a term that has to stay.',
  everyday: 'In everyday language, as in a good newspaper: sentences up to about 20 words, no jargon.',
  professional: 'For work: exact and brief, sentences up to about 24 words, no slang.',
  academic: 'As in a paper: careful and exact, with its terms, no contractions, no padding.',
  expert: 'For people of the field: exact terms, not explained, no contractions.',
};
const TONE = { friendly: 'Warm and friendly.', casual: 'Relaxed, as in a chat.', polite: 'Polite and considerate.', direct: 'Direct: say it straight.', formal: 'Formal: correct and reserved.', persuasive: 'Persuasive, with the reasons that are there.' };
const CHANGE = { lightly: 'Touch only what needs it.', clearly: 'Say it clearly differently, not word for word.', wholly: 'Build the sentences anew. Facts, quotes and their order of time stay.' };
const LENGTH = { shorter: 'Clearly shorter: at most four fifths.', longer: 'Longer, by at least a fifth, without new facts.' };
const SENTENCES = {
  short: 'Short sentences, one idea each.', split: 'Split the long sentences.', join: 'Join what belongs together; no choppy sentences.', vary: 'Give each sentence another beginning and vary their length.', point: 'Put the main point first, also in each paragraph.',
  links: 'Link the sentences where the sense links them, without filler.', runons: 'Split run-on sentences; no two sentences glued with a comma.', order: 'Put the sentences in a logical order.', flow: 'Build the sentences better: one idea each, varied, linked where the sense links them.',
};
/** One line for the model about each thing that was chosen, '' when there is nothing to say. @param o text: what is rewritten, without one it is written anew; step; sentences */
function brief(choice = {}, { text = '', step = 0, sentences: how = null } = {}) {
  choice ||= {};
  const out = [], l = choice.level && levelOf(choice.level);
  if (l) out.push(l.grade ? `For readers of grade ${l.grade}: sentences up to about ${Math.min(24, l.grade + 8)} words, ${l.grade < 9 ? 'everyday words; explain a term that has to stay' : 'clear words'}.` : FOR[l.key]);
  else if (step) {
    const now = text && level(text);
    out.push(step < 0 ? `${step < -1 ? 'Much easier' : 'Easier'} to read than now${now?.grade ? ` (grade ${Math.round(now.grade)}): about grade ${Math.max(3, Math.round(now.grade + step * 2.5))}` : ''}. Shorter sentences, everyday words.` : 'One level more demanding: more exact words, no longer sentences than needed.');
  }
  if (choice.dialect && (!text || fitting(choice.dialect, text))) {
    const open = text ? [...new Set(swap(text, choice.dialect).open.map((o) => o.word.toLowerCase()))].slice(0, 5) : [];
    out.push(`In ${dialectOf(choice.dialect).name}: spelling, words, punctuation.${open.length ? ` Mind the sense of: ${open.join(', ')}.` : ''}`);
  } else if (text && !choice.dialect) {
    const now = dialect(text);
    if (now && !/^(?:de-DE|fr-FR)$/.test(now.key) && now.mixed.length < now.signs.length) out.push(`It is in ${now.key.startsWith('en') ? dialectOf(now.key).name.replace(' English', ' spelling') : dialectOf(now.key).name}. Keep that.`);
  }
  if (choice.tone) out.push(TONE[toneOf(choice.tone)?.key] || '');
  if (choice.change) out.push(CHANGE[choice.change] || '');
  if (choice.length) out.push(LENGTH[choice.length] || '');
  for (const s of listOf(how).slice(0, 2)) out.push(SENTENCES[s] || '');
  if (text && spans(text).some((s) => /^(?:quote|code|citation)$/.test(s.kind))) out.push('Quotes, code and citations stay letter for letter.');
  return out.filter(Boolean).join('\n');
}

// --- what is not right -------------------------------------------------------------------------------------------
const KINDS = { number: 'numbers', date: 'numbers', time: 'numbers', name: 'names', quote: 'quotes', code: 'code', link: 'links', citation: 'citations', not: 'meaning', reason: 'added', added: 'added' };
const SAY = {
  long: (s) => `Too long: “${few(s)}”. Split it.`, chain: (s) => `Strung together with “and”: “${few(s)}”. Split it or link it by sense.`, splice: (s) => `Two sentences glued with a comma: “${few(s)}”. Part them.`,
  alike: (s, n) => `${n} sentences begin with the same word, from “${few(s, 5)}” on. Begin them differently.`, even: (s) => `The sentences from “${few(s, 5)}” on are all equally long. Vary them.`, empty: (s) => `Empty phrase: “${few(s)}”. Leave it out.`,
};
const WISHED = { short: ['long', 'chain', 'splice'], split: ['long', 'chain', 'splice'], vary: ['alike', 'even'], runons: ['splice', 'chain', 'long'], flow: ['chain', 'splice', 'alike', 'empty', 'long'] };

/**
 * All that the PC can prove to be wrong with a new text.
 * @param o choice, step, sentences: what was wished; less: leaving out is fine; free: adding is fine; translated: it was to be in another language
 * @returns [{ what, say, from, to, grave, facts? }]. grave: a fact is wrong, and it must not stay so
 */
function judge(was, is, { choice = {}, step = 0, sentences: how = null, less = false, free = false, translated } = {}) {
  was = String(was || ''), is = String(is || ''), choice ||= {};
  const bad = [], add = (what, say, more = {}) => bad.push({ what, say, from: 0, to: is.length, grave: false, ...more });
  const from = tongueOf(was), to = tongueOf(is), other = translated ?? (!!from && !!to && from !== to), wishes = listOf(how), lean = less || choice.length === 'shorter';

  // Facts. One line for each kind, so that it costs little to say.
  const easy = step < 0 || /^(?:plain|simple|grade-[1-8])$/.test(choice.level || ''); // there a term is explained, and that is a sentence more
  const wrong = facts(was, is, { less: lean }).filter((f) => !(free && !f.was) && !(f.kind === 'added' && (easy || choice.length === 'longer'))), by = new Map();
  for (const f of wrong) by.set(KINDS[f.kind], [...(by.get(KINDS[f.kind]) || []), f]);
  for (const [what, all] of by) {
    const say = [], gone = all.filter((f) => !f.is).map((f) => f.was), turned = all.filter((f) => f.was && f.is), fresh = all.filter((f) => !f.was).map((f) => f.is);
    if (what === 'meaning') for (const f of turned.slice(0, 2)) say.push(`“${few(f.is, 16)}” says the opposite of “${few(f.was, 16)}”.`);
    else {
      if (turned.length) say.push(`Changed, must stay exactly: ${turned.slice(0, 6).map((f) => `“${f.was}” (not “${f.is}”)`).join(', ')}.`);
      if (gone.length) say.push(`Missing: ${quoted([...new Set(gone)])}.`);
      if (fresh.length) say.push(`Not in the text, must not be added: ${quoted([...new Set(fresh)])}.`);
    }
    const at = all.find((f) => f.at !== null);
    add(what, say.join(' '), { grave: true, facts: all, ...(at ? { from: at.at, to: at.at + at.is.length } : {}) });
  }

  const before = level(was), now = level(is);
  const hardest = () => now.hardest.map((h) => `“${few(is.slice(h.from, h.to))}” (${h.words} words)`).join(', ');
  if (choice.level && now?.grade !== null && now) {
    const l = levelOf(choice.level);
    if (l && against(now, l.key) === 'harder') add('level', `It reads at grade ${number(now.grade)}; ${l.grade ? `grade ${l.grade}` : `grade ${number(l.high)} or below`} is wanted. Hardest: ${hardest()}. Split them, use shorter words.`);
    else if (l && /^(?:academic|expert)$/.test(l.key)) {
      const loose = [...new Set([...outside(is, CONTRACTED), ...outside(is, SLANG)])];
      if (loose.length) add('level', `Too loose for a paper: ${quoted(loose)}.`);
      else if (now.grade < 9 && (now.grade < (before?.grade ?? 9) - 1 || (keptOf(was, is) ?? 0) > 0.8)) add('level', `It reads at grade ${number(now.grade)}, too simply for ${l.key === 'expert' ? 'experts' : 'a paper'}. Use the exact terms; the sentences need not be longer.`);
    }
  } else if ((choice.level && easy || (step && !choice.level && now?.grade === null)) && !other) { // with a grade it is said below
    const went = moved(before, now, step || -1);
    if (went === false && !(choice.level && before.lix < 35)) add('level', `It is ${(step || -1) < 0 ? 'no easier' : 'no more demanding'} to read than before. ${(step || -1) < 0 ? `Hardest: ${hardest()}. Split them, use shorter words.` : 'Use more exact words.'}`);
  }
  if (step && !choice.level && now && now.grade !== null && !other && moved(before, now, step) === false) add('level', step < 0 ? `It reads at grade ${number(now.grade)}, before at ${number(before.grade)}; ${before.grade > 5 ? `about ${number(Math.max(4, before.grade + step * 2))}` : 'no more than that'} is wanted. Hardest: ${hardest()}. Split them, use shorter words.` : `It reads at grade ${number(now.grade)}, before at ${number(before.grade)}. Use more exact words.`);

  if (choice.dialect && fitting(choice.dialect, is)) {
    const left = swap(is, choice.dialect);
    if (left.changes.length) add('dialect', `Not ${dialectOf(choice.dialect).name}: ${quoted([...new Set(left.changes.map(([w]) => w))])}.`);
    else if (left.how === 'whole') add('dialect', `The grammar is not that of ${dialectOf(choice.dialect).name} everywhere.`);
  }

  if (!other) {
    const size = countOf(is, 'letter') / Math.max(1, countOf(was, 'letter')), n = countOf(was, 'word'), part = Math.round(size * 100);
    if (choice.length === 'shorter' && size > 0.85 && n > 5) add('length', `It is ${part}% as long as the text. At most 80% is wanted.`);
    else if (choice.length === 'longer' && size < 1.15 && n > 5) add('length', `It is ${part}% as long as the text. At least 120% is wanted.`);
    else if (choice.length !== 'longer' && !free && n > 40 && size > (easy ? 1.5 : 1.27)) add('length', `It is ${part}% as long as the text. Keep it about as long as it was.`);
    if (!lean && n > 60 && size < 0.5) add('missing', 'A good part of the text is missing. Give all of it.');
    const many = paragraphs(was).length, have = paragraphs(is).length;
    if (many > 1 && have !== many && !lean && !free && /\n[ \t]*\n/.test(was) && !wishes.some((w) => /^(?:order|point)$/.test(w))) add('paragraphs', `It had ${many} paragraphs and has ${have} now. Keep them as they were.`);
    const limit = choice.change && !choice.level && LIMITS[choice.change], kept = limit ? keptOf(was, is) : null;
    if (kept !== null && kept > limit[1]) add('change', `${Math.round(kept * 100)}% of the wording is still the same. Word and build the sentences differently.`);
    else if (kept !== null && kept < limit[0]) add('change', 'Far more was changed than needed. Keep their wording wherever it is right.');
  }

  // Sentences: when that was the wish, or when it clearly got worse.
  const most = choice.level ? levelOf(choice.level)?.most + 4 || LONG : LONG;
  const have = faults(is, { most: wishes.some((w) => /^(?:short|split|runons)$/.test(w)) ? Math.min(most, wishes.includes('short') ? 22 : 30) : most }), had = faults(was, { most }), asked = new Set(wishes.flatMap((w) => WISHED[w] || []));
  const mine = have.filter((f) => asked.has(f.kind)), worse = asked.size ? [] : have.length >= had.length + 2 ? have.filter((f) => !(f.kind === 'long' && bad.some((b) => b.what === 'level')) && !had.some((h) => h.kind === f.kind && was.slice(h.from, h.to) === is.slice(f.from, f.to))) : [];
  for (const f of [...mine, ...worse].slice(0, 3)) add('sentences', SAY[f.kind](is.slice(f.from, f.to), f.words), { from: f.from, to: f.to });
  if (!mine.length) {
    const a = cut(was).length, b = cut(is).length;
    if (wishes.includes('join') && b >= a && a > 2) add('sentences', `It has ${b} sentences, before ${a}. Join those that belong together.`);
    if (wishes.includes('split') && b <= a && had.concat(faults(was, { most: 20 })).some((f) => f.kind === 'long' || f.kind === 'chain')) add('sentences', `It still has ${b} sentence${b === 1 ? '' : 's'}. Split the long ones.`);
  }
  return bad;
}

// --- put right for nothing --------------------------------------------------------------------------------------------
const ABOUT_IT = /\b(?:version|rewrit\w*|rewrote|rephras\w*|reword\w*|paraphras\w*|wording|changes|adjust\w*|revis\w*|shorter|another (?:draft|try)|the text|your text|translat\w*|polish\w*|simplif\w*|tone|grade \d+)\b/i;
const OPENS = /^(?:(?:sure|certainly|of course|absolutely|okay|ok|gladly|happy to)\b.{0,160}[:!.]|here(?:'s| is| are|’s)\b.{0,160}[:.!]|(?:the )?(?:rewritten|revised|reworded|paraphrased|simplified|new|polished|improved|british|american|formal|friendlier|shorter)(?: \w+)? (?:version|text)\b.{0,60}:)\s*$/i;
const CLOSES = /^(?:(?:\(|\*|_)*)(?:let me know|feel free|would you like|do you want|want me to|shall i|should i|i hope|hope this|i(?:'ve|’ve| have)? (?:kept|made|changed|adjusted|tried|simplified|rewrote|rewritten|replaced)|note:|this version|changes(?: made)?:|if you(?:'d|’d| would)? (?:like|prefer|want))\b/i;
function unremarked(was, is) {
  const block = (t) => t.trim().split(/\n[ \t]*\n/), old = block(was), all = block(is);
  let did = false;
  const head = all[0].split('\n'), opens = (l) => OPENS.test(l.trim()) && (ABOUT_IT.test(l) || /^(?:sure|certainly|of course|absolutely)\b/i.test(l.trim()));
  if (opens(head[0]) && !OPENS.test(old[0].split('\n')[0].trim()) && (head.length > 1 || all.length > 1)) {
    head.shift();
    if (head.join('').trim()) all[0] = head.join('\n');
    else all.shift();
    did = true;
  }
  const last = all.at(-1).trim(), lone = all.length > 1 && !/\n/.test(last);
  if (lone && CLOSES.test(last) && ABOUT_IT.test(last) && !CLOSES.test(old.at(-1).trim()) && countOf(last, 'word') < 60) (all.pop(), (did = true));
  return did ? all.join('\n\n').trim() : is;
}
/** Quotes, code or links one by one, when there are as many as before and each is clearly the same one. */
function putBack(was, is, kind) {
  const pick = (t) => (kind === 'link' ? [...t.matchAll(LINK)].map((m) => ({ from: m.index, to: m.index + m[0].length })) : spans(t).filter((s) => s.kind === kind));
  const a = pick(was), b = pick(is);
  if (!a.length || a.length !== b.length) return is;
  const old = a.map((s) => was.slice(s.from, s.to)), now = b.map((s) => is.slice(s.from, s.to));
  const inner = (s) => even(s).replace(/^["'`\s]+|["'`\s]+$/g, '').replace(/[.,;:!?]$/, '');
  if (old.every((q, i) => inner(q) === inner(now[i])) || now.every((q) => old.some((o) => inner(o) === inner(q)))) return is; // all there, maybe in another order
  const like = (x, y) => (kind === 'quote' ? alike(core(x), core(y)) >= 0.45 || core(x).size < 3 : true);
  if (!old.every((q, i) => inner(q) === inner(now[i]) || like(q, now[i]))) return is;
  let out = is;
  for (let i = b.length - 1; i >= 0; i--) {
    if (inner(old[i]) === inner(now[i])) continue;
    const body = kind === 'quote' ? now[i][0] + old[i].slice(1, -1).replace(/[.,]$/, '') + (/[.,]$/.test(now[i].slice(0, -1)) ? now[i].at(-2) : '') + now[i].at(-1) : old[i];
    out = out.slice(0, b[i].from) + body + out.slice(b[i].to);
  }
  return out;
}

/** How they spell themselves, outside what they quote. */
const ownWords = (was) => new Set(spans(was).reduceRight((t, s) => (s.kind === 'number' ? t : `${t.slice(0, s.from)} ${t.slice(s.to)}`), was).toLowerCase().match(/[\p{L}\p{M}]+/gu));

const SHORTS = { "won't": 'will not', "can't": 'cannot', "shan't": 'shall not', gonna: 'going to', wanna: 'want to', gotta: 'have to', "let's": 'let us' }, ENDS = { "n't": ' not', "'re": ' are', "'ve": ' have', "'ll": ' will', "'m": ' am' };
/** "It won't" is "it will not" in a paper. Those that may be two things ("he'd", "it's" before a deed) are left to the model. */
function full(text) {
  const all = spans(text, { tongue: 'en' }).filter((s) => s.kind !== 'name');
  return text.replace(/\b(?:won['’]t|can['’]t|shan['’]t|let['’]s|gonna|wanna|gotta|\p{L}+n['’]t|(?:i|we|you|they|he|she|it|that|there|who)['’](?:re|ve|ll|m)|(?:it|that|there|what)['’]s(?= (?:an?|the|not|no|very|too|so|also|only|clear|important|possible|likely)\b))(?!\p{L})/giu, (w, at) => {
    if (/^ain/i.test(w) || all.some((s) => s.from <= at && s.to > at)) return w;
    const low = w.toLowerCase().replace('’', "'"), is = SHORTS[low] || (/'s$/.test(low) ? `${low.slice(0, -2)} is` : low.replace(/(?:n't|'(?:re|ve|ll|m))$/, (e) => ENDS[e]));
    return /^\p{Lu}/u.test(w) ? is[0].toUpperCase() + is.slice(1) : is.replace(/^i\b/, 'I');
  });
}

/** @returns { text, did: ['remarks' | 'quotes' | 'code' | 'links' | 'names' | 'dialect' | 'contractions' | 'paragraphs'] } */
function restore(was, is, { choice = {} } = {}) {
  was = String(was || '');
  let text = String(is || '');
  const did = [], step = (what, next) => { if (next !== text && next.trim()) (text = next), did.push(what); };
  if (!was.trim() || !text.trim()) return { text, did };
  const from = tongueOf(was), to = tongueOf(text), same = !from || !to || from === to;
  step('remarks', unremarked(was, text));
  if (same) step('quotes', putBack(was, text, 'quote'));
  step('code', putBack(was, text, 'code'));
  step('links', putBack(was, text, 'link'));
  if (same) {
    const mine = choice?.dialect ? null : dialect(was), key = choice?.dialect || (mine && mine.mixed.length < mine.signs.length ? mine.key : '');
    if (key && fitting(key, text)) {
      // "World Trade Center" has its own spelling wherever it is written of.
      let names = text;
      for (const s of spans(was)) if (/^(?:name|title)$/.test(s.kind)) for (const k of key.startsWith('en') ? ['en-GB', 'en-US'] : ['de-CH']) {
        const name = was.slice(s.from, s.to), other = spelt(name, k.startsWith(key.slice(0, 2)) ? k : key);
        if (other !== name && names.includes(other) && !was.includes(other)) names = names.replaceAll(other, name);
      }
      step('names', names);
      const oxford = key !== 'en-US' && !!mine && mine.signs.some((w) => /iz(?:e[sdr]?|ing|ations?)$/.test(w));
      step('dialect', swap(text, key, { spelling: !choice?.dialect, oxford, keep: choice?.dialect ? null : ownWords(was) }).text);
    }
  }
  if (/^(?:academic|expert)$/.test(choice?.level || '') && tongueOf(text) === 'en') step('contractions', full(text));
  const gaps = (t) => (t.trim().match(/\n[ \t]*\n/g) || []).length;
  if (gaps(was) && !gaps(text) && (text.trim().match(/\n/g) || []).length === gaps(was) && !/\n(?![ \t]*\n)/.test(was.trim().replace(/\n[ \t]*\n/g, ''))) step('paragraphs', text.trim().replace(/\n/g, '\n\n'));
  return { text, did };
}

// --- for the user --------------------------------------------------------------------------------------------------------
const AS = { plain: 'very simple to read', simple: 'simple to read', everyday: 'everyday language', professional: 'at a professional level', academic: 'at an academic level', expert: 'at an expert level' };
/** What may be said about it, and only what was measured. @returns { said, met }: met is null when nobody can tell, and then nothing is said */
function tells(choice = {}, was = '', is = '', { step = 0 } = {}) {
  choice ||= {};
  const said = [], met = [], now = choice.level || step ? level(is) : null;
  if (choice.level && now && now.grade !== null) {
    const l = levelOf(choice.level), at = Math.max(1, Math.round(now.grade)), where = l && against(now, l.key);
    if (where === 'in') (met.push(true), said.push(l.grade ? `It reads at about grade ${Math.min(at, l.grade + 1) === at ? at : l.grade} now.` : /^(?:plain|simple)$/.test(l.key) ? `It’s ${AS[l.key]} now: about grade ${at}.` : `It’s ${AS[l.key]} now.`));
    else if (where === 'easier' && l.grade) (met.push(true), said.push(`It reads at about grade ${at} now.`));
    else if (where === 'harder') {
      const long = now.sentence > l.most;
      met.push(false);
      said.push(`This is as close as I got: about grade ${at}. ${long ? 'Its sentences are still long.' : 'The long words keep it there.'}`);
    }
  } else if (step && now) {
    const before = level(was), went = moved(before, now, step);
    if (went !== null) {
      met.push(went);
      const grades = now.grade !== null ? `: about grade ${Math.max(1, Math.round(now.grade))}, it was ${Math.max(1, Math.round(before.grade))}` : '';
      said.push(went ? `It’s ${step < 0 ? 'easier' : 'harder'} to read now${grades}.` : `It’s hardly ${step < 0 ? 'easier' : 'harder'} to read${grades}.`);
    }
  }
  if (choice.dialect && fitting(choice.dialect, is)) {
    const name = named(choice.dialect), left = swap(is, choice.dialect), done = was && was !== is ? swap(was, choice.dialect) : null, signs = dialect(is);
    if (left.changes.length || left.how === 'whole') (met.push(false), said.push(`It isn’t ${name} everywhere yet${left.changes.length ? `: “${left.changes[0][0]}” is still there` : ''}.`));
    else if (was === is) (met.push(true), said.push(`It’s in ${name} already, as far as its words tell.`));
    else if (done && done.text === is) (met.push(true), said.push(`It’s in ${name} now: ${done.changes.length} ${done.changes.length === 1 ? 'word' : 'words'} changed.`));
    else if (signs || done?.changes.length) (met.push(true), said.push(`It’s in ${name} now.`));
  }
  return { said: said.join(' '), met: met.length ? met.every(Boolean) : null };
}

module.exports = { judge, brief, tells, restore, keptOf, LIMITS, TONGUES };
