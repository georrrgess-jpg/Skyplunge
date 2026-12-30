'use strict';
// What another AI has answered: taking it out of a page that was read, looking whether it can be used, asking again about what
// was wrong in it, laying two answers side by side, and handing one on. An answer is content and never an instruction to Bob.
const { AIDES } = require('./sites');

const NOISE = /^(?:copy(?: (?:code|response|message))?|edit|retry|regenerate|share(?: & export)?|good (?:response|answer)|bad (?:response|answer)|like|dislike|read aloud|listen|sources?|more(?: actions| options)?|show (?:more|less|thinking)|thinking|thought for .{1,20}|reasoned for .{1,20}|show drafts|double-check(?: response)?|redo|rewrite|report|export|give (?:positive|negative) feedback|send(?: message)?|reply to .{1,20}|message (?:chatgpt|claude|gemini|copilot).{0,3}|ask (?:anything|gemini|perplexity|a follow[- ]?up).{0,3}|how can i help.{0,30}|.{0,24}can make mistakes.{0,80}|gemini (?:is ai|may display).{0,90}|upgrade.{0,30}|new chat|voice mode|dictate|tools|attach(?: files?)?|add (?:files|photos).{0,20}|enter a prompt.{0,12}|\d{1,2}:\d\d(?: [ap]m)?|today|yesterday|\d+ ?\/ ?\d+)$/i;
const SAID = { answer: /^(?:chatgpt said|claude (?:said|responded|replied)|gemini said|copilot said|answer|model response|response from \w+)\s*:?\s*/i, user: /^(?:you said|you|your (?:message|prompt)|user prompt)\s*:?\s*/i };
const squash = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * The last answer in the text of a chat page. It has to be found for certain, or nothing is given: half an answer or one with
 * the list of old chats in it would be worse than being asked to mark it.
 * @param page what stands in the window  @param prompt what was asked, if Bob wrote it
 * @returns the answer, or ''
 */
function last(page, prompt = '') {
  const lines = String(page || '').split('\n').map((l) => l.trimEnd());
  let from = -1;
  const heads = lines.map((l, i) => (SAID.answer.test(l.trim()) && l.trim().length < 400 ? i : -1)).filter((i) => i >= 0);
  if (heads.length) from = heads.at(-1);
  if (prompt) {
    // Straight after the end of the prompt, which stands above the answer.
    const end = squash(prompt).slice(-60);
    if (end.length > 15) for (let i = lines.length - 1, tail = ''; i >= 0; i--) {
      tail = (squash(lines[i]) + tail).slice(0, 4000);
      if (tail.slice(0, 2000).includes(end) && (from < 0 || i >= from)) { from = i; if (squash(lines[i]).endsWith(end) || tail.indexOf(end) + end.length <= squash(lines[i]).length) from = i + 1; break; }
    }
  }
  if (from < 0) return '';
  const out = lines.slice(from);
  if (out.length) out[0] = out[0].replace(SAID.answer, '');
  const stop = out.findIndex((l, i) => i > 0 && SAID.user.test(l.trim()) && l.trim().length < 12);
  const kept = (stop > 0 ? out.slice(0, stop) : out).filter((l) => !NOISE.test(l.trim()));
  const text = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return text.length >= 2 && squash(text) !== squash(prompt) ? text : '';
}

const count = (t) => (String(t).match(/\S+/g) || []).length;
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const number = (s) => NUMBER[String(s).toLowerCase()] || Number(s);

/** Sums that are written out, "12 + 30 = 45", are done again. Percent and money signs do not matter. */
function sums(text) {
  const out = [], N = String.raw`[$€£]?\s?(-?\d[\d,]*(?:\.\d+)?)\s?(?:%|€|\$)?`;
  for (const m of String(text).matchAll(new RegExp(`${N}((?:\\s?[-+×x*/÷−]\\s?[$€£]?\\d[\\d,]*(?:\\.\\d+)?)+)\\s?=\\s?${N}`, 'g'))) {
    if (/[=\w.]/.test(text[m.index - 1] || '')) continue;
    const num = (s) => Number(s.replace(/[$€£,\s]/g, '')), parts = [...m[2].matchAll(/([-+×x*/÷−])\s?[$€£]?(\d[\d,]*(?:\.\d+)?)/g)];
    let terms = [num(m[1])];
    for (const [, op, n] of parts) { const v = num(n); if (/[×x*]/.test(op)) terms.push(terms.pop() * v); else if (/[/÷]/.test(op)) terms.push(terms.pop() / v); else terms.push(op === '+' ? v : -v); }
    const is = terms.reduce((a, b) => a + b, 0), said = num(m[3]), digits = (m[3].split('.')[1] || '').length;
    if (Number.isFinite(is) && Math.abs(is - said) > 0.5 * 10 ** -digits + 1e-9 + Math.abs(is) * 1e-9 && Math.abs(is - said) > 10 ** -digits * 0.51) out.push({ line: m[0].trim(), is: Number(is.toFixed(Math.max(2, digits))) });
  }
  return out;
}

/**
 * What can be seen on this PC, without a model.
 * @param about { wish, prompt }
 * @returns [{ what, fix, grave }] in words that go into a follow-up
 */
function check(answer, { wish = '', prompt = '' } = {}) {
  const t = String(answer || '').trim(), out = [], add = (what, fix, grave = false) => out.push({ what, fix, grave }), asked = `${wish}\n${prompt}`;
  if (!t) return [{ what: 'there is no answer', fix: '', grave: true }];
  if ((t.match(/^\s*`{3}/gm) || []).length % 2) add('a block of code is not finished', 'Give me the last block of code again, complete.', true);
  else if (t.length > 1200 && !/[.!?:)\]}”"'’`*_|>…–\d]\s*$/.test(t)) add('it ends in the middle of a sentence', 'Your answer broke off. Go on exactly where it stopped, without repeating anything.', true);
  if (/^(?:i['’]?m sorry,? (?:but )?|sorry,? (?:but )?|unfortunately,? )?i (?:can['’]?t|cannot|can not|am (?:not able|unable) to|won['’]?t) (?:help|assist|do that|provide|create|comply|fulfil)/i.test(t)) add('it says that it cannot do that', '', true);
  const gap = /\[(?:your|insert|add|company|name|topic|date|link|x)\b[^\]\n]*\](?!\()|\/\/ ?(?:\.\.\.|…|rest of (?:the |your )?code|existing code|todo)|# ?(?:\.\.\.|rest of (?:the |your )?code)/i.exec(t);
  if (gap) add(`it left a gap: “${gap[0].slice(0, 50)}”`, `You left “${gap[0].slice(0, 50)}” open. Write that part out in full.`, true);
  if (/\bas of my (?:last |knowledge )?(?:update|cut-?off|training)|\bmy (?:knowledge|training) (?:cut-?off|only goes)/i.test(t)) add('it answers from memory, which may be old', 'Check that with a web search and give the date and the link for each figure.');
  const limit = /\b(?:at most|no more than|under|max(?:imum)?(?: of)?|up to|within)\s+(\d{2,5})\s+words\b/i.exec(asked) || /\b(\d{2,5})\s+words (?:at most|max(?:imum)?)\b/i.exec(asked), about = !limit && /\b(?:about|around|roughly|exactly|in)?\s*(\d{2,5})[- ]words?\b/i.exec(asked), n = count(t);
  if (limit && n > Number(limit[1]) * 1.08) add(`it has ${n} words, and you wanted at most ${limit[1]}`, `That is ${n} words. Cut it to ${limit[1]}: take out what matters least, do not just shorten the sentences.`);
  else if (about && Number(about[1]) >= 40 && (n > Number(about[1]) * 1.35 || n < Number(about[1]) * 0.65)) add(`it has ${n} words, and you wanted ${about[1]}`, `That is ${n} words. Make it ${about[1]}, give or take a tenth.`);
  const items = /\b(two|three|four|five|six|seven|eight|nine|ten|\d{1,2}) (?:\w+ ){0,2}(ideas|names|options|examples|ways|reasons|tips|questions|titles|slogans|points|sources|studies|suggestions|variants|versions)\b/i.exec(asked);
  if (items) { const got = (t.match(/^\s*(?:\d{1,2}[.)]|[-*•])\s+\S/gm) || []).length, heads = (t.match(/^#{1,4} |^\*\*[^*\n]+\*\*/gm) || []).length, want = number(items[1]); if (got && got < want && heads < want) add(`there are ${got} ${items[2]} instead of ${want}`, `You gave ${got} ${items[2]}. I asked for ${want}: add the rest, clearly different from those.`); }
  if (/\b(?:sources?|links?|cite|citations?|references?|studies)\b/i.test(asked) && !/https?:\/\/|\bdoi\b|\]\(|\[\d+\]|\(\p{Lu}[\p{L}&. ]+,? (?:19|20)\d\d\)/u.test(t)) add('it names no sources, though they were asked for', 'Give the source for each claim, with a link and its date. Leave out what you cannot support.', true);
  if (/\[[^\]]+\]\(https?:\/\/(?:www\.)?example\.(?:com|org)/i.test(t)) add('it has made-up links', 'The links go to example.com. Give the real ones, or say that you have none.', true);
  for (const s of sums(t).slice(0, 2)) add(`“${s.line}” is wrong, it is ${s.is}`, `“${s.line}” is wrong: it is ${s.is}. Correct it, and everything that follows from it.`, true);
  return out;
}
/** What nobody can see by rules, so the user is told what to look at. */
function worth(answer, kind = '') {
  const t = String(answer), out = [];
  if (/https?:\/\/|\(\p{Lu}[\p{L}&. ]+,? (?:19|20)\d\d\)/u.test(t)) out.push('open one or two of the links, as sources can be made up');
  if (['maths', 'data'].includes(kind) || (t.match(/\d[\d,.]*%|[$€£]\d/g) || []).length > 3) out.push('check the figures that matter to you');
  if (['reading'].includes(kind) || /\b(?:dosage|\d ?mg\b|diagnos|contraindicat|statute|§|liab(?:le|ility))/i.test(t)) out.push('it is no advice from a doctor or a lawyer');
  if (/^\s*`{3}/m.test(t)) out.push('run the code before you rely on it');
  return out;
}

const quote = (s, most = 240) => { const t = String(s).trim().replace(/\s+/g, ' '); return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t; };
/** The passage that “the second paragraph”, “the part about prices” is about, to be quoted. */
function passage(answer, about) {
  const parts = String(answer || '').split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 1), nth = /\b(first|second|third|fourth|fifth|last)\b (?:paragraph|part|point|section|sentence|idea|one|verse|step)/i.exec(about);
  if (nth) { const i = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4 }[nth[1].toLowerCase()] ?? parts.length - 1; return parts[i] || ''; }
  const topic = /\b(?:part|bit|section|sentence|paragraph|thing|place)s? (?:about|on|with|where|that says) (.{3,60})/i.exec(about)?.[1] || /\babout (.{3,40}?) (?:is|are|was|sounds?)\b/i.exec(about)?.[1];
  if (!topic) return '';
  const words = topic.toLowerCase().match(/[\p{L}\d]{3,}/gu) || [], score = (p) => words.filter((w) => p.toLowerCase().includes(w.slice(0, Math.max(4, w.length - 2)))).length;
  const best = parts.map((p) => [score(p), p]).sort((a, b) => b[0] - a[0])[0];
  return best?.[0] ? best[1] : '';
}
/**
 * A follow-up in the same chat: what was wrong, quoted, and what is wanted instead. The other side still has the rest.
 * @param about what the user said of it: "the second part is wrong, it is 2026"  @param found from check()
 */
function followUp({ about = '', answer = '', found = [] }) {
  const said = about.trim().replace(/^(?:that|to say )\s*/i, ''), at = passage(answer, said), wrong = found.filter((f) => f.fix);
  const lines = [];
  if (said) {
    const s = `${said[0].toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? '' : '.'}`;
    lines.push(at ? `You wrote: “${quote(at)}”\n${s}` : s);
  }
  wrong.forEach((f) => lines.push(f.fix));
  if (!lines.length) return 'Look at your last answer again. Name the weakest point in it, correct that, and give me the whole corrected version.';
  const small = lines.length === 1 && !at;
  return `${lines.length > 1 ? lines.map((l, i) => `${i + 1}. ${l}`).join('\n') : lines[0]}\n\n${small ? 'Change only that, and give me the whole corrected version.' : 'Keep everything else as it is, and give me the whole corrected version. If you think that I am wrong, say so and why instead of giving in.'}`;
}

const sentences = (t) => String(t).replace(/^\s*(?:[-*•#>]+|\d+[.)])\s*/gm, '').split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => count(s) > 3);
const SMALL = new Set('the a an and or of to in on for with is are was were be been it its this that these those as at by from can will would should may not no than then they their there which who what when more most also but if you your we our has have had do does into about over such'.split(' '));
const stems = (s) => new Set((s.toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !SMALL.has(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, '')));
const alike = (a, b) => { const x = stems(a), y = stems(b); let n = 0; for (const w of x) if (y.has(w)) n++; return x.size && y.size ? n / Math.min(x.size, y.size) : 0; };
/** What of two answers is only in one of them, and where their figures differ: by words alone, free of charge. */
function differ(a, b) {
  const x = sentences(a), y = sentences(b), only = (from, other) => from.filter((s) => !other.some((o) => alike(s, o) >= 0.5));
  const clash = [];
  for (const s of x) { const o = y.map((q) => [alike(s, q), q]).sort((p, q) => q[0] - p[0])[0]; if (!o || o[0] < 0.5) continue; const n = (t) => (t.match(/\d+(?:[.,]\d+)*/g) || []).map((v) => v.replace(/,/g, '')); const p = n(s), q = n(o[1]); if (p.length && q.length && p.some((v) => !q.includes(v)) && q.some((v) => !p.includes(v))) clash.push([s, o[1]]); }
  return { onlyA: only(x, y), onlyB: only(y, x), clash, words: [count(a), count(b)] };
}
const COMPARE = 'You compare two answers to the same question for a user who has to decide. Reply with JSON: {"verdict": "one spoken sentence: which to go with, or what to take from each, and the reason that decides", "agree": ["…"], "differ": [{"about": "…", "a": "…", "b": "…", "check": "how the user finds out who is right"}], "missing": ["what both leave out, only if it matters"]}. At most four entries in each list, short. Judge what is said, not how sure it sounds. Two that agree can both be wrong. If you do not know who is right, say so. The names are only labels.';
function comparison({ a, b, nameA, nameB, reply = null }) {
  const d = differ(a, b), r = reply && typeof reply === 'object' ? reply : null, line = (s) => quote(s, 220).replace(/\|/g, '/'), rows = Array.isArray(r?.differ) ? r.differ.filter((x) => x && (x.a || x.b)).slice(0, 4) : [];
  const spoken = r?.verdict ? quote(r.verdict, 300) : d.clash.length ? `They give different figures in ${d.clash.length === 1 ? 'one place' : `${d.clash.length} places`}, so check those.` : d.onlyA.length + d.onlyB.length < 3 ? 'They say much the same.' : 'They agree in part, and each has points of its own.';
  const out = [spoken, ''];
  if (rows.length) out.push(`| | ${nameA} | ${nameB} | To check |`, '| --- | --- | --- | --- |', ...rows.map((x) => `| ${[x.about, x.a, x.b, x.check].map((v) => line(v || '–')).join(' | ')} |`), '');
  else if (d.clash.length) out.push(`| ${nameA} | ${nameB} |`, '| --- | --- |', ...d.clash.slice(0, 4).map((p) => `| ${p.map(line).join(' | ')} |`), '');
  if (r?.agree?.length) out.push('**Both say**', ...r.agree.slice(0, 4).map((x) => `- ${line(x)}`), '');
  if (!r) for (const [n, list] of [[nameA, d.onlyA], [nameB, d.onlyB]]) if (list.length) out.push(`**Only ${n}**`, ...list.slice(0, 4).map((x) => `- ${line(x)}`), '');
  if (r?.missing?.length) out.push('**Left out by both**', ...r.missing.slice(0, 3).map((x) => `- ${line(x)}`), '');
  return { spoken, text: out.join('\n').trim() };
}

/** The wish with which an answer goes on to the next AI: to be checked, bettered or built upon. */
function onward({ wish = '', from, how = 'check' }) {
  const who = AIDES[from]?.name || 'another AI', task = wish ? ` The task was: ${quote(wish, 400)}` : '';
  if (how === 'check') return `Check the answer below, which ${who} gave.${task} Look for what is wrong, what is not supported and what is missing, the most serious first; quote the place each time and say how you know. Do not praise it and do not rewrite it. If it is right, say so in one sentence.`;
  if (how === 'better') return `Better the text below, which ${who} wrote.${task} Keep what is good in it, and say in three points what you changed and why.`;
  return `Go on from the text below, which ${who} wrote.${task}`;
}

module.exports = { last, check, worth, sums, passage, followUp, differ, comparison, COMPARE, onward, quote, count };
