'use strict';
// Finds earlier texts like this one, in their documents (src/main/library) and in the mail they have sent (src/main/connect),
// and keeps only those that really go the same way. Reading happens on this PC; a mail server is asked for their own sent mail,
// with words that stand in it. The model isn't asked anything.
const { tokens } = require('./align');

const ENOUGH = 0.4, MOST = 6, LONGEST = 12000, WAIT = 9000;
const words = (s) => tokens(s.slice(0, LONGEST)).filter((t) => /[\p{L}\p{N}]/u.test(t.s)).map((t) => t.s.toLowerCase());
const pairsOf = (w) => new Set(w.map((x, i) => (i ? `${w[i - 1]} ${x}` : x)));
/** Which part of the pairs of words of the shorter one the other has too, less where they differ much in length. */
function like(a, b) {
  const x = pairsOf(words(a)), y = pairsOf(words(b));
  if (x.size < 6 || y.size < 6) return 0;
  let n = 0;
  for (const p of x) if (y.has(p)) n++;
  return (2 * n) / (x.size + y.size);
}
/** Out of a long document only what goes along with the text: other pages of it would all be "changes". */
function part(whole, text) {
  if (whole.length < text.length * 1.8) return whole;
  const paras = whole.split(/\n{1,}/), own = pairsOf(words(text)), hits = paras.map((p) => { const w = pairsOf(words(p)); let n = 0; for (const x of w) if (own.has(x)) n++; return w.size > 3 && n / w.size > 0.3; });
  const from = hits.indexOf(true), to = hits.lastIndexOf(true);
  return from < 0 ? '' : paras.slice(Math.max(0, from - 1), to + 2).join('\n');
}
const COMMON = new Set('about after again also because been before being between could dear does from have hello here into just kind like look many more most much need only other over please regards should since some soon than thank thanks that their them then there these they this those time very want well were what when where which while will with would your yours best know meet send'.split(' '));
/** Words that a similar text is likely to have as well: longer ones, none that could be a name or a number. */
function telling(text, n = 8) {
  const count = new Map();
  for (const m of text.matchAll(/(?<![\p{L}\p{N}@./-])\p{Ll}{5,}(?![\p{L}\p{N}@/-])/gu)) if (!COMMON.has(m[0])) count.set(m[0], (count.get(m[0]) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, n).map(([w]) => w);
}
const within = (p, ms) => { let t; return Promise.race([p, new Promise((r) => { t = setTimeout(r, ms, null); t.unref?.(); })]).finally(() => clearTimeout(t)); };

/**
 * @param own the text itself, or a file it comes from, which is no earlier one
 * @returns { found: [{ text, from: 'file' | 'mail', name, when }], failed: [sentences] }, the likest first
 */
async function earlier(ctx, text, { file = '', signal, patience = WAIT } = {}) {
  const found = [], failed = [], key = telling(text), add = (t, about) => { const p = part(String(t || '').replace(/\r\n?/g, '\n'), text), score = like(text, p); if (score >= ENOUGH && p.replace(/\s+/g, ' ').trim() !== text.replace(/\s+/g, ' ').trim()) found.push({ text: p.trim(), score, ...about }); };
  if (key.length < 2) return { found, failed };
  const library = async () => {
    const lib = ctx.parts?.library?.library;
    if (!lib || ctx.settings.get?.('fileSearch') === false) return;
    const list = await lib.search(key.join(' '), { most: 14, each: 1 }), seen = new Set([file.toLowerCase()]);
    for (const p of list) {
      if (signal?.aborted || seen.has(p.path.toLowerCase())) continue;
      seen.add(p.path.toLowerCase());
      const got = await lib.words(p.path).catch(() => null);
      add(got?.passages?.map((x) => x.text).join('\n') || p.text, { from: 'file', name: p.name, when: p.mtime });
    }
  };
  const mail = async () => {
    const m = ctx.parts?.connections?.mail;
    if (!m?.all || !m.accounts?.().length) return;
    const lists = await Promise.allSettled([m.list({ folder: 'sent', words: key[0] }, { count: 8 }), m.list({ folder: 'sent', words: key[1] }, { count: 8 })]);
    if (lists.every((l) => l.status === 'rejected')) throw lists[0].reason;
    const seen = new Set();
    for (const it of lists.flatMap((l) => l.value?.mails || []).slice(0, 14)) {
      const id = `${it.account?.id} ${JSON.stringify(it.ref) || it.n}`;
      if (signal?.aborted || seen.has(id)) continue;
      seen.add(id);
      const whole = await m.read(it.n).catch(() => null);
      if (whole) add(whole.text, { from: 'mail', name: it.subject || 'A mail you sent', when: +it.date });
    }
  };
  await within(Promise.all([library().catch(() => failed.push('I couldn’t look into your files.')), mail().catch(() => failed.push('I couldn’t look into the mail you sent.'))]), patience);
  signal?.throwIfAborted?.();
  const best = [];
  for (const f of found.sort((a, b) => b.score - a.score)) if (best.length < MOST && !best.some((b) => b.text === f.text)) best.push(f);
  return { found: best, failed };
}

module.exports = { earlier, like, part, telling, ENOUGH };
