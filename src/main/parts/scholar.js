'use strict';
// Real sources by voice, free and without the model: finding papers, citing them, checking whether a reference exists, a table of
// the literature, and the user's own Zotero. Only the search words or the number of a work go out, to the open catalogues in
// ../scholar/lookup.js; everything else happens on this PC.
//
//   ctx.parts.scholar.search(words, { since, until, limit, signal })   { works, … }, see ../scholar/lookup.js
//   ctx.parts.scholar.forWriting(request, { signal, step })           { works, bib, given }, see ../scholar/index.js
//   ctx.parts.scholar.last()                                          the works on the last list, for a while
const fs = require('fs');
const path = require('path');
const { voice } = require('../daily/common');
const { understand, idsIn } = require('../scholar/phrases');
const { tame } = require('../outside');
const { isSecret } = require('../memory/secrets');

const FRESH_MS = 20 * 60e3; // so long “the second one” is about the last list
const WHERE = 'Crossref, OpenAlex, arXiv, PubMed and Semantic Scholar', TOLD = `I’m looking in ${WHERE}. Only your search words go to those sites.`;
const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
const count = (n, one, many = `${one}s`) => `${n === 1 ? 'one' : n} ${n === 1 ? one : many}`;

module.exports = (ctx) => {
  const { app, agent, talk, settings } = ctx, given = ctx.scholar || {};
  let kit = null, lookup = null, zotero = null, last = null;
  const fetch = given.fetch || ((url, options) => require('electron').net.fetch(url, options)); // Electron's own goes through the proxy of the PC
  const s = () => (kit ||= require('../scholar')), look = () => (lookup ||= given.lookup || new (s().Lookup)({ fetch, ...given.polite })), zot = () => (zotero ||= given.zotero || new (s().Zotero)({ fetch }));
  const home = () => path.join(app.getPath('documents'), 'Bob'), fresh = () => (last && Date.now() - last.at < FRESH_MS ? last : null);
  const words = require('../scholar/words'), yearOf = (w) => words.when(w.issued).year, title = (w) => tame(words.bare(w.title)), who = (w) => s().listed(words.people(w.author));
  const remember = (works, about = '') => { last = { works, about, at: Date.now(), one: works[0], style: last?.style }; };
  const copy = async (text) => { try { await ctx.clipboard.writeText(text); return true; } catch { return false; } };
  const signal = () => talk.stopped?.signal;
  /** What goes out is said once, before the first search and not after it. It is no question: he looks at the same time. */
  const seek = (words, how) => {
    if (!settings.get('scholarTold')) {
      settings.set({ scholarTold: true });
      talk.emit('caption', { kind: 'say', text: TOLD, stock: true, aside: true });
    }
    return look().search(words, how);
  };
  const away = (failed = []) => (failed.length && failed.every((f) => f.kind === 'offline') ? 'I can’t reach the catalogues. Are you online?' : 'The catalogues don’t answer right now. Try again in a minute.');
  const line = (w, i) => `${i + 1}. **${title(w)}**${who(w) ? `, ${who(w)}` : ''}${yearOf(w) ? ` (${yearOf(w)})` : ''}${w['container-title'] ? `, ${w['container-title']}` : ''}${w.custom?.cited ? `, cited ${w.custom.cited} times` : ''}${w.custom?.retracted ? '. RETRACTED' : ''}${w.URL ? `\n   ${w.URL}` : ''}`;
  const kindly = (e) => { if (e.kind === 'stopped') return { answer: '' }; if (e.kind) return { answer: away([e]) }; if (e.state || e.said) return { answer: e.message }; throw e; };

  async function search({ query, since, until, limit, places }) {
    const r = await seek(query, { since, until, limit: limit || 8, places, signal: signal() });
    if (r.offline) return { answer: away(r.failed) };
    const when = since && until ? (since === until ? ` from ${since}` : ` from ${since} to ${until}`) : since ? ` since ${since}` : until ? ` up to ${until}` : '';
    if (!r.works.length) return { answer: `I found no papers about ${query}${when}${r.failed.length ? `, but ${list(r.failed.map((f) => f.name))} didn’t answer` : ''}.` };
    remember(r.works, query);
    const top = r.works[0], off = r.works.filter((w) => w.custom?.retracted).length, first = `The first is “${title(top)}”${who(top) ? ` by ${who(top)}` : ''}${yearOf(top) ? `, ${yearOf(top)}` : ''}.`, found = `I found ${count(r.works.length, 'paper')} about ${query}${when}.`, warn = off ? ` Careful: ${off === 1 ? 'one of them was' : `${off} of them were`} retracted.` : '';
    return { answer: `${found}${warn}\n\n${r.works.map(line).join('\n')}\n\nLooked in ${list(r.asked)}.${r.failed.length ? ` No answer from ${list(r.failed.map((f) => f.name))}.` : ''} You can say “cite the first one in APA” or “make a table of them”.`, voice: `${found} ${first}${warn}` };
  }

  /** The works that are meant: by number, from the last list, or by what was copied. missing: numbers nobody knows. */
  async function meant({ id, ids, pick, copied }) {
    if (pick) { const f = fresh(); return { works: !f ? [] : pick === 'all' ? f.works : pick.map((n) => (n === 1 && f.one && !f.works.includes(f.one) ? f.one : f.works.at(n < 0 ? n : n - 1))).filter(Boolean), missing: [], down: [] }; }
    if (copied) { ids = idsIn((await copiedText()).slice(0, 20000)); if (!ids.length) throw Object.assign(new Error('There are no DOIs in what you copied. Copy them and ask me again.'), { said: true }); }
    const works = [], missing = [], down = [];
    for (const x of (ids || [id]).slice(0, 60)) {
      try { const w = await look().find(x, { signal: signal() }); (w ? works : missing).push(w || x.id); } catch (e) { if (e.kind === 'stopped') throw e; down.push(x.id); if (e.kind === 'offline' && !works.length) throw e; }
    }
    return { works, missing, down };
  }
  const lost = ({ missing, down }) => [missing.length ? `Nobody knows ${list(missing.slice(0, 5))}, so ${missing.length === 1 ? 'it isn’t' : 'they aren’t'} in there.` : '', down.length ? `I couldn’t look up ${list(down.slice(0, 5))} right now.` : ''].filter(Boolean).join(' ');
  const styled = (style) => style || last?.style || 'apa';
  const plain = (works, style) => (style === 'bibtex' ? { name: 'BibTeX', text: s().toBib(works) } : style === 'ris' ? { name: 'RIS', text: s().toRis(works) } : works.length === 1 ? { name: s().NAMES[style], ...s().cite(works[0], style) } : s().bibliography(works, style));

  function cited(w, style) {
    const how = styled(style), c = plain([w], how);
    last = { ...(fresh() || { works: [w], about: '' }), at: Date.now(), one: w, style: how };
    return { w, how, c };
  }
  async function cite(q) {
    let w = null;
    if (q.title) {
      const r = await seek(q.title, { signal: signal(), limit: 5, places: ['crossref', 'openalex', 'arxiv'] });
      if (r.offline) return { answer: away(r.failed) };
      const { likeness, titleOf } = require('../scholar/lookup');
      w = r.works.map((x) => ({ x, ...likeness(q.title, x) })).filter((y) => y.title >= 0.85 && titleOf(q.title)).sort((a, b) => b.title - a.title)[0]?.x;
      if (!w) { if (r.works.length) remember(r.works, q.title); return { answer: r.works.length ? `I’m not sure which one you mean. The closest are:\n\n${r.works.map(line).join('\n')}\n\nSay which one, or give me its DOI.` : `I didn’t find “${q.title}”, so I won’t cite it. Do you have its DOI?`, ...(r.works.length && { voice: 'I’m not sure which one you mean. I put the closest ones there.' }) }; }
    } else {
      const m = await meant(q);
      w = m.works[0];
      if (!w) return { answer: m.down.length ? away([{ kind: 'busy' }]) : m.missing.length ? `Nobody knows ${m.missing[0]}. Is there a typo in it?` : 'I don’t know which one you mean.' };
    }
    const { c, how } = cited(w, q.style), there = await copy(c.text), off = w.custom?.retracted ? ' Careful: this work was retracted.' : '', named = `“${title(w)}”${yearOf(w) ? `, ${yearOf(w)}` : ''}`;
    return { answer: `${there ? `Copied, in ${c.name}.` : `In ${c.name}:`}${off}\n\n${c.html && how !== 'bibtex' ? c.html.replace(/<\/?i>/g, '*').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&amp;/g, '&') : c.text}${c.inText && !/ieee|vancouver/.test(how) ? `\n\n${how === 'notes' ? 'As a footnote' : 'In the text'}: ${c.inText}` : ''}`, voice: `${there ? `The ${c.name} citation of ${named} is copied.` : `Here is the ${c.name} citation of ${named}.`}${off}` };
  }
  async function many(q) {
    const m = await meant(q);
    if (!m.works.length) return { answer: lost(m) || 'I don’t know which ones you mean.' };
    if (!q.pick) remember(m.works);
    const how = styled(q.style), b = plain(m.works, how), there = await copy(b.text), off = m.works.filter((w) => w.custom?.retracted).length;
    last = { ...last, style: how };
    const said = `${there ? 'Copied: ' : 'Here '}${there ? '' : m.works.length === 1 ? 'is ' : 'are '}${count(m.works.length, 'reference')} in ${b.name}.${off ? ` Careful: ${off === 1 ? 'one was' : `${off} were`} retracted.` : ''}${lost(m) ? ` ${lost(m)}` : ''}`;
    return { answer: `${said}\n\n${b.text}`, voice: said };
  }

  /** What a password manager has marked as private is not looked at. */
  const copiedText = async () => ((await ctx.clip?.isSecret?.()) ? '' : String((await ctx.clipboard.readText?.()) || ''));
  async function verify({ refs, copied }) {
    if (copied) refs = (await copiedText()).slice(0, 20000).split(/\r?\n+/).map((x) => x.replace(/^\s*(?:\[\d+\]|\d+[.)]|[-•*])\s+/, '').trim()).filter((x) => x.length > 20 && !isSecret(x)).slice(0, 20);
    if (!refs.length) return { answer: 'Give me the reference, or copy it and ask me again.' };
    const all = [];
    for (const r of refs) all.push(await look().verify(r, { signal: signal() }));
    const works = all.map((v) => v.work).filter(Boolean);
    if (works.length) remember(works);
    if (all.length === 1) return { answer: `${all[0].say}${all[0].work?.URL ? `\n\n${all[0].work.URL}` : ''}`, voice: all[0].say };
    const n = (k) => all.filter((v) => v.status === k).length, said = [n('found') && `${n('found')} ${n('found') === 1 ? 'is' : 'are'} real`, n('differs') && `${n('differs')} ${n('differs') === 1 ? 'has' : 'have'} mistakes`, n('missing') && `${n('missing')} I didn’t find`, n('unsure') && `${n('unsure')} I couldn’t check`].filter(Boolean);
    return { answer: `Of ${all.length} references, ${list(said)}.\n\n${all.map((v, i) => `${i + 1}. ${refs[i].slice(0, 90)}${refs[i].length > 90 ? '…' : ''}\n   ${v.say}`).join('\n')}`, voice: `Of ${all.length} references, ${list(said)}.` };
  }

  async function table(q) {
    let works, about = q.query;
    if (q.pick) ({ works, about } = fresh() || { works: [] });
    else {
      const r = await seek(q.query, { since: q.since, until: q.until, limit: q.limit || 15, signal: signal() });
      if (r.offline) return { answer: away(r.failed) };
      works = r.works;
      if (works.length) remember(works, q.query);
    }
    if (!works.length) return { answer: `I found no papers about ${q.query}, so there’s nothing to put in a table.` };
    const undo = ctx.parts.undo?.inside, book = undo?.beside?.(`Literature table about ${about || 'papers'}`), go = () => s().table.save(works, { title: about || 'the papers you found', home: home() });
    let made = null;
    try {
      made = await (book ? book.run(go) : go());
      if (book) for (const to of made.files) await undo.journal.step(book.job, { op: 'made', how: 'scholar', time: Date.now(), to, stamp: await require('../undo/hands').stamp(to) });
    } finally { book?.over({ said: made ? 'Made a literature table' : '', outcome: made ? 'done' : 'failed', usd: 0, turns: 0 }); }
    const none = works.filter((w) => !w.abstract).length, said = `The table has ${count(works.length, 'paper')}. It’s in Documents, in Bob\\${path.basename(made.folder)}, with a .bib file next to it.`;
    return { answer: `${said}\n\nWhat was done and found is taken word for word from the abstracts.${none ? ` ${count(none, 'paper has', 'papers have')} no abstract, and the table says so.` : ''} Read the papers themselves before you rely on it.`, voice: said };
  }

  async function own(q) {
    const z = zot(), o = { signal: signal() };
    if (q.what === 'state') { const state = await z.state(o); return { answer: state === 'ready' ? 'Yes, I can look into your Zotero.' : require('../scholar/zotero').WORDS[state] }; }
    if (q.what === 'collections') { const all = await z.collections(o); return { answer: all.length ? `You have ${count(all.length, 'collection')} in Zotero.\n\n${all.slice(0, 60).map((c) => `- ${c.name}${c.count === null ? '' : ` (${c.count})`}`).join('\n')}` : 'There are no collections in your Zotero yet.', ...(all.length && { voice: `You have ${count(all.length, 'collection')} in Zotero${all.length < 6 ? `: ${list(all.map((c) => c.name))}` : ''}.` }) }; }
    if (q.what === 'tags') { const all = (await z.tags(o)).sort((a, b) => (b.count || 0) - (a.count || 0)); return { answer: all.length ? `Your tags in Zotero: ${list(all.slice(0, 25).map((t) => t.name))}.${all.length > 25 ? ` And ${all.length - 25} more.` : ''}` : 'There are no tags in your Zotero yet.', ...(all.length > 6 && { voice: `You have ${all.length} tags in Zotero.` }) }; }
    const works = await z.search(q.query || '', { collection: q.collection, limit: q.what === 'export' ? 2000 : 60, ...o }), about = `${q.query ? ` about ${q.query}` : ''}${q.collection ? ` in “${q.collection}”` : ''}`;
    if (!works.length) return { answer: q.query || q.collection ? `There’s nothing${about} in your Zotero.` : 'Your Zotero is empty.' };
    if (q.what === 'cite') {
      const exact = works.filter((w) => title(w).toLowerCase() === q.query.toLowerCase()), one = exact.length === 1 ? exact[0] : works.length === 1 ? works[0] : null;
      if (one) { remember(works, q.query); last.one = one; return cite({ pick: [works.indexOf(one) + 1], style: q.style }); }
    }
    remember(works, q.query);
    if (q.what === 'export') {
      const text = q.style ? s().bibliography(works, q.style).text : await z.export(works, q.format, o), name = q.style ? s().NAMES[q.style] : q.format === 'ris' ? 'RIS' : 'BibTeX', there = await copy(text);
      return { answer: `${there ? 'Copied: ' : ''}${count(works.length, 'reference')}${about} from your Zotero, in ${name}.\n\n${text.slice(0, 6000)}`, voice: `${count(works.length, 'reference')} from your Zotero ${works.length === 1 ? 'is' : 'are'} copied, in ${name}.` };
    }
    const said = q.what === 'cite' ? `There are ${works.length}${about} in your Zotero. Which one?` : `${works.length === 60 ? 'More than 59 things' : count(works.length, 'thing')}${about} ${works.length === 1 ? 'is' : 'are'} in your Zotero.`;
    return { answer: `${said[0].toUpperCase()}${said.slice(1)}\n\n${works.slice(0, 20).map(line).join('\n')}${works.length > 20 ? `\n\nAnd ${works.length - 20} more.` : ''}`, voice: `${said[0].toUpperCase()}${said.slice(1)}${q.what === 'cite' ? '' : ` The newest is “${title(works[0])}”.`}` };
  }
  async function add(q) {
    const z = zot(), state = await z.state({ signal: signal() });
    if (state === 'closed') return { answer: require('../scholar/zotero').WORDS.closed };
    const m = await meant(q);
    if (!m.works.length) return { answer: lost(m) || 'I don’t know which one you mean.' };
    const off = m.works.some((w) => w.custom?.retracted) ? ' Careful: it was retracted.' : '';
    if (settings.get('approval') !== 'never') {
      const { yes } = await agent.askApproval(`Add ${m.works.length === 1 ? `“${tame(title(m.works[0]))}”` : `${m.works.length} works`} to your Zotero?${off}`);
      if (!yes) return { answer: 'Okay, Zotero stays as it is.' };
    }
    const r = await z.add(m.works, { signal: signal() }), was = r.already.length ? `${r.already.length === 1 ? (m.works.length === 1 ? 'That one was' : 'One was') : `${r.already.length} were`} in there already.` : '';
    if (!r.added.length) return { answer: was };
    const what = r.added.length === 1 ? `“${title(r.added[0])}”` : `${r.added.length} works`;
    return { answer: [r.seen ? `${what} ${r.added.length === 1 ? 'is' : 'are'} in your Zotero now.` : `Zotero says it took ${what}. I can’t look inside to check.`, was, lost(m)].filter(Boolean).join(' ') };
  }

  async function check({ file, tex }) {
    const at = await locate(file), other = tex ? await locate(tex) : null;
    if (!at) return { answer: `I couldn’t find ${path.basename(file)}.` };
    const found = s().checkBib(fs.readFileSync(at, 'utf8').slice(0, 5e6), other ? fs.readFileSync(other, 'utf8').slice(0, 5e6) : null), name = path.basename(at);
    if (!found.length) return { answer: `${name} looks fine: nothing is missing and nothing is there twice.` };
    return { answer: `I found ${count(found.length, 'thing')} to mend in ${name}.\n\n${found.slice(0, 40).map((f) => `- ${f.say}`).join('\n')}${found.length > 40 ? `\n- and ${found.length - 40} more` : ''}`, voice: `I found ${count(found.length, 'thing')} to mend in ${name}. ${found[0].say}` };
  }
  /** Their file of that name, in the folders where people keep such things. */
  async function locate(name) {
    if (path.isAbsolute(name)) return fs.existsSync(name) ? name : null;
    const { all, rootsOf } = require('../craft/study/given'), want = path.basename(name).toLowerCase(), end = path.extname(want).replace('.', '\\.');
    return (await all(rootsOf(ctx), new RegExp(`${end}$`, 'i'))).find((f) => path.basename(f).toLowerCase() === want) || null;
  }
  async function tell({ id }) {
    const w = await look().find(id, { signal: signal() });
    if (!w) return { answer: `Nobody knows ${id.id}. Is there a typo in it?` };
    remember([w]);
    const said = `That’s “${title(w)}”${who(w) ? ` by ${who(w)}` : ''}${yearOf(w) ? `, ${yearOf(w)}` : ''}${w['container-title'] ? `, in ${w['container-title']}` : ''}.${w.custom?.retracted ? ' Careful: it was retracted.' : ''}`;
    return { answer: `${said}${w.abstract ? `\n\n${words.bare(w.abstract).slice(0, 1500)}` : ''}${w.URL ? `\n\n${w.URL}` : ''}`, voice: said };
  }

  const DO = { search, cite, list: many, verify, table, zotero: own, add, check, look: tell, again: ({ style }) => cite({ pick: [last.works.indexOf(last.one) + 1 || 1], style }) };
  const run = async (q) => { try { return await DO[q.do](q); } catch (e) { return kindly(e); } };
  voice(talk, 'scholar', {
    order: 7.156, brief: 'find and cite scientific papers, look into Zotero',
    match(text, info = {}) {
      if (info.practice || info.wasAsked) return null;
      const q = understand(text, { last: !!fresh() });
      return q ? { care: 'soon', run: () => run(q) } : null;
    },
  });

  const api = {
    search: seek, find: (id, o) => look().find(id, o), verify: (r, o) => look().verify(r, o), last: () => fresh()?.works || [], run, understand,
    forWriting: (request, o) => s().forWriting({ request, ...o, lookup: look() }), // shares the line of each site with everything else
    get lookup() { return look(); }, get zotero() { return zot(); }, remember,
  };
  require('../packs/scholar').scholar = api;
  return api;
};
