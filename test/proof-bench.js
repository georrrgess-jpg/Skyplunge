'use strict';
// How good the quiet proofreader is with what it does on the PC: 500 texts that were not looked at while it was made.
//   node test/proof-bench.js [folder for the texts] [--first] [--show]     (fetches 3 MB the first time; ten seconds)
// The texts are paragraphs of the English Web Treebank (mails, forums, reviews, blogs; CC BY-SA 4.0), in which linguists
// have marked the mistakes that people really made. 250 stand as they are. 250 without a mistake get one put in.
// "--first" takes 500 others, on which the rules were tuned after a look at what they missed. The 500 without it were
// only measured. The result goes into test/proof-bench.md by hand.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { check } = require('../src/main/proof/check');
const { Dictionaries, read } = require('../src/main/proof/dictionaries');

const FROM = 'https://raw.githubusercontent.com/UniversalDependencies/UD_English-EWT/master/en_ewt-ud-';
const where = process.argv[2]?.replace(/^--.*/, '') || path.join(os.tmpdir(), 'bob-proof-bench'), show = process.argv.includes('--show');
let seed = 80;
const chance = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pick = (l) => l[Math.floor(chance() * l.length)];
const mix = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(chance() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function texts(part) {
  const file = path.join(where, `ewt-${part}.conllu`);
  if (!fs.existsSync(file)) { fs.mkdirSync(where, { recursive: true }); fs.writeFileSync(file, await (await fetch(`${FROM}${part}.conllu`)).text()); }
  const out = [];
  let cur, doc = '';
  for (const block of fs.readFileSync(file, 'utf8').split('\n\n')) {
    if (!block.trim()) continue;
    const name = /^# newdoc id = (.*)$/m.exec(block);
    if (name) doc = name[1];
    if (/^# newpar/m.test(block) || name || !cur) out.push((cur = { doc, text: '', gold: [] }));
    const rows = block.split('\n').filter((l) => /^\d+(?:-\d+)?\t/.test(l)).map((l) => l.split('\t'));
    let s = cur.text ? `${cur.text} ` : '', skip = 0;
    for (const r of rows) {
      const span = /^(\d+)-(\d+)$/.exec(r[0]), from = s.length;
      if (!span && Number(r[0]) <= skip) continue;
      s += r[1];
      const inside = span ? rows.filter((q) => !q[0].includes('-') && Number(q[0]) >= span[1] && Number(q[0]) <= span[2]) : [r];
      if (span) skip = Number(span[2]);
      if (inside.some((q) => /CorrectForm=/.test(q[9]))) cur.gold.push({ from, to: s.length, wrong: r[1], right: inside.map((q) => /CorrectForm=([^|]*)/.exec(q[9])?.[1] ?? q[1]).join('').replace(/_/g, '') });
      else if (inside.some((q) => /Typo=Yes/.test(q[5]))) cur.gold.push({ from, to: s.length, wrong: r[1], right: '' });
      if (!/SpaceAfter=No/.test(r[9])) s += ' ';
    }
    cur.text = s.trimEnd();
  }
  return out.filter((p) => p.text.length >= 40 && p.text.length < 3000 && !/@ENRON|@ECT|_{4}/.test(p.text));
}

// --- the mistakes that are put in ---------------------------------------------------------------------------------
const KEYS = { a: 'sqw', b: 'vn', c: 'xv', d: 'sfe', e: 'wr', f: 'dg', g: 'fh', h: 'gj', i: 'uo', j: 'hk', k: 'jl', l: 'k', m: 'n', n: 'bm', o: 'ip', p: 'o', r: 'et', s: 'ad', t: 'ry', u: 'yi', v: 'cb', w: 'qe', y: 'tu' };
const PAIRS = [['there', 'their'], ['their', 'there'], ['you\'re', 'your'], ['your', 'you\'re'], ['it\'s', 'its'], ['its', 'it\'s'], ['than', 'then'], ['then', 'than'], ['too', 'to'], ['know', 'no'], ['week', 'weak'], ['hear', 'here'], ['were', 'where'], ['where', 'were'], ['whether', 'weather'], ['weather', 'whether'], ['which', 'witch'], ['buy', 'by'], ['by', 'buy'], ['new', 'knew'], ['right', 'write'], ['write', 'right'], ['see', 'sea'], ['piece', 'peace'], ['break', 'brake'], ['meet', 'meat'], ['whole', 'hole'], ['through', 'threw'], ['past', 'passed'], ['passed', 'past'], ['except', 'accept'], ['accept', 'except'], ['great', 'grate'], ['night', 'knight'], ['course', 'coarse'], ['made', 'maid'], ['lose', 'loose'], ['advice', 'advise'], ['whose', 'who\'s'], ['who\'s', 'whose'], ['patients', 'patience'], ['effect', 'affect'], ['one', 'won'], ['road', 'rode'], ['morning', 'mourning'], ['site', 'sight'], ['sent', 'scent'], ['current', 'currant'], ['fair', 'fare'], ['main', 'mane'], ['mail', 'male'], ['principal', 'principle'], ['board', 'bored'], ['role', 'roll'], ['led', 'lead'], ['plain', 'plane'], ['waste', 'waist'], ['quite', 'quiet'], ['quiet', 'quite']].filter(([a]) => a !== 'main');
const swap = (t, from, to, wrong) => ({ text: t.slice(0, from) + wrong + t.slice(to), gold: [{ from, to: from + wrong.length, wrong, right: t.slice(from, to) }] });
const cap = (w, like) => (/^[A-Z]/.test(like) ? w[0].toUpperCase() + w.slice(1) : w);
const PUT = {
  spelling(p, speller) {
    const words = [...p.text.matchAll(/(?<![\w'’@/.-])[a-z]{4,}(?![\w'’@/-]|\.\w)/g)];
    for (let i = 0; i < 60 && words.length; i++) {
      const m = pick(words), w = m[0], k = 1 + Math.floor(chance() * (w.length - 2)), how = Math.floor(chance() * 5);
      const wrong = [() => w.slice(0, k) + w[k + 1] + w[k] + w.slice(k + 2), () => w.slice(0, k) + w.slice(k + 1), () => w.slice(0, k) + w[k] + w.slice(k), () => w.slice(0, k) + pick([...(KEYS[w[k]] || 'e')]) + w.slice(k + 1), () => w.slice(0, k) + (({ a: 'e', e: 'a', i: 'e', o: 'u', s: 'c', c: 's' })[w[k]] || w[k] + w[k]) + w.slice(k + 1)][how]();
      if (wrong !== w && !wrong.includes('undefined') && !speller.knows(wrong)) return swap(p.text, m.index, m.index + w.length, wrong);
    }
  },
  double(p) {
    const m = pick([...p.text.matchAll(/(?<=\s)(?:the|to|and|of|a|in|is|for|with|we|you|on|be|have|this|will|my|at|from|when|about|because|people|there)(?=\s)/g)]);
    return m && { text: p.text.slice(0, m.index) + `${m[0]} ` + p.text.slice(m.index), gold: [{ from: m.index, to: m.index + m[0].length * 2 + 1, wrong: `${m[0]} ${m[0]}`, right: m[0] }] };
  },
  bracket(p) {
    const m = pick([...p.text.matchAll(/\((?![:;])[^()[\]\n]{4,120}\)(?!\))/g)]);
    if (!m) return;
    const open = chance() < 0.4, at = open ? m.index : m.index + m[0].length - 1;
    return { text: p.text.slice(0, at) + p.text.slice(at + 1), gold: [{ from: m.index, to: m.index + m[0].length, wrong: m[0], right: m[0] }] };
  },
  pair(p) {
    for (const [right, wrong] of mix(PAIRS)) {
      const all = [...p.text.matchAll(new RegExp(`(?<![\\w'’@/.-])${right.replace("'", "['’]")}(?![\\w'’@/-])`, 'gi'))].filter((m) => m[0] !== m[0].toUpperCase());
      if (all.length) { const m = pick(all); return swap(p.text, m.index, m.index + m[0].length, cap(wrong, m[0])); }
    }
  },
  date(p, _, now) {
    const at = new Date(now.getTime() + (3 + Math.floor(chance() * 120)) * 86400e3), day = (d) => d.toLocaleDateString('en-US', { weekday: 'long' }), off = new Date(at.getTime() + (1 + Math.floor(chance() * 6)) * 86400e3);
    const M = at.toLocaleDateString('en-US', { month: 'long' }), D = at.getDate(), wrong = day(off);
    const said = pick([(w) => `Could we meet on ${w}, ${M} ${D} at three?`, (w) => `The delivery is planned for ${w} ${D} ${M}.`, (w) => `We’re closed on ${w}, ${M} ${D}, ${at.getFullYear()}.`, (w) => `See you ${w.slice(0, 3)}, ${M.slice(0, 3)} ${D}!`, (w) => `Please send it by ${w} (${M} ${D}).`]);
    const a = said(wrong), use = /\(/.test(a) ? a : a, text = `${p.text} ${use}`, w = use.includes(wrong) ? wrong : wrong.slice(0, 3), from = p.text.length + 1 + use.indexOf(w);
    return { text, gold: [{ from, to: from + w.length, wrong: w, right: day(at).slice(0, w === wrong ? 99 : 3) }] };
  },
  name(p) {
    const NAMES = [['Paula Winter', 'Peter'], ['Marcus Reed', 'Mark'], ['Aisha Khan', 'Asha'], ['Tom Becker', 'Tim'], ['Lena Vogt', 'Lea'], ['Oscar Lindqvist', 'Hugo'], ['Grace Miller', 'Mr. Muller'], ['Noah Fischer', 'Jonah'], ['Emily Stone', 'Emma'], ['Rosa Marino', 'Rose Martin']];
    const [who, wrong] = pick(NAMES), hello = pick(['Hi', 'Dear', 'Hello', 'Good morning']), text = `${hello} ${wrong},\n${p.text}`, name = wrong.replace(/^Mr\. /, ''), from = text.indexOf(name);
    return { text, people: [{ name: who, address: `${who.toLowerCase().replace(' ', '.')}@example.com` }], gold: [{ from, to: from + name.length, wrong: name, right: who }] };
  },
};
// Marked by the proofreader and not by the linguists, but wrong on reading it. Judged one by one, by hand.
const RIGHT_TOO = new Set((fs.existsSync(path.join(__dirname, 'proof-bench-judged.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'proof-bench-judged.json'), 'utf8')) : []));

(async () => {
  const speller = read(new Dictionaries({ dir: where }).sources(['en-US', 'en-GB']));
  const all = mix([...(await texts('dev')), ...(await texts('test'))]);
  const first = process.argv.includes('--first'), natural = first ? all.slice(0, 250) : all.slice(500, 750), rest = (first ? all.slice(250, 500) : all.slice(750)).filter((p) => !p.gold.length && p.text.length < 900), clean = [...rest, ...rest], KINDS = Object.keys(PUT), now = new Date(2026, 9, 5);
  const put = [];
  // Every kind in its turn; a text with no bracket or pair in it gets the next kind.
  for (const p of clean) {
    if (put.length === 250) break;
    let made = null, kind;
    for (let i = 0; i < KINDS.length && !made; i++) { kind = KINDS[(put.length + i) % KINDS.length]; if (kind === 'bracket' || kind === 'pair' || i === 0) made = PUT[kind](p, speller, now); }
    if (!made && (made = PUT.spelling(p, speller))) kind = 'spelling';
    if (made) put.push({ ...made, kind, was: p.text });
  }
  const sum = {}, add = (k, f, n = 1) => { (sum[k] ??= { put: 0, found: 0, right: 0, wrong: 0, judged: 0 })[f] += n; };
  const wrongs = [], missed = [];
  console.log(`${all.length} paragraphs, ${natural.length} as they are, ${put.length} with a mistake put in`);
  let time = 0, words = 0, slowest = 0;
  for (const p of [...natural.map((x) => ({ ...x, kind: 'as it was' })), ...put]) {
    const y = /_(20\d\d)(\d\d)(\d\d)/.exec(p.doc || ''), t = performance.now();
    const marks = check(p.text, speller, { now: y ? new Date(+y[1], +y[2] - 1, +y[3]) : now, people: p.people }).filter((m) => m.kind !== 'date' || y || p.kind === 'date');
    const took = performance.now() - t;
    time += took; slowest = Math.max(slowest, took); words += p.text.split(/\s+/).length;
    add(p.kind, 'put', p.gold.length);
    for (const g of p.gold) {
      const m = marks.find((x) => x.from <= g.to && x.to >= g.from);
      if (!m) { missed.push(`${p.kind}: ${g.wrong} > ${g.right} | ${p.text.slice(Math.max(0, g.from - 30), g.to + 25)}`); continue; }
      add(p.kind, 'found');
      if (m.kind === 'double' || m.kind === 'bracket' || m.fix.some((f) => f.replace(/’/g, "'").toLowerCase() === g.right.replace(/’/g, "'").toLowerCase()) || (m.kind === 'name' && m.fix[0])) add(p.kind, 'right');
    }
    for (const m of marks) {
      if (p.gold.some((g) => m.from <= g.to && m.to >= g.from)) continue;
      const w = p.text.slice(m.from, m.to), id = `${w}>${m.fix[0]}`;
      if (RIGHT_TOO.has(id)) { add(p.kind, 'judged'); continue; }
      add(p.kind, 'wrong');
      wrongs.push(`${JSON.stringify(id.slice(0, 80))} ${m.kind} | ${p.text.slice(Math.max(0, m.from - 40), m.to + 40).replace(/\n/g, ' ')}`);
    }
  }
  console.table(Object.fromEntries(Object.entries(sum).map(([k, s]) => [k, { mistakes: s.put, found: s.found, missed: s.put - s.found, 'right word offered': s.right, 'also right, not in their list': s.judged, 'wrongly marked': s.wrong }])));
  const t = Object.values(sum).reduce((a, s) => { for (const k in s) a[k] = (a[k] || 0) + s[k]; return a; }, {});
  console.log(`${natural.length + put.length} texts, ${words} words. Found ${t.found} of ${t.put}, missed ${t.put - t.found}, wrongly marked ${t.wrong} (counts double: ${2 * t.wrong}), and ${t.judged} real mistakes that their list doesn’t have.`);
  console.log(`Points: ${t.found + t.judged} found − 2 × ${t.wrong} = ${t.found + t.judged - 2 * t.wrong}. ${(time / 500).toFixed(1)} ms a text, the slowest ${slowest.toFixed(0)} ms.`);
  if (show) console.log(`\n--- wrongly marked\n${wrongs.join('\n')}\n--- missed\n${missed.join('\n')}`);
})();
