'use strict';
// From the text of a document to what ./page.js prints and ./word.js writes: the look, the words Bob adds himself, sums, numbers
// of headings, places for pictures. All that is wrong with the text is said here, before anything is made.
const { late } = require('../../late');
const { parse, reckon, summed, amount, money, signIn, TYPES } = require('./source');
const { look, known, words, paper, OWN } = require('./look');
const { runs, plain } = late(() => require('../slides/source'));
const { LOOKS } = require('../slides/themes');
const { number, cells } = late(() => require('../slides/source'));
const { KINDS } = require('../slides/chart');
const { meant } = late(() => require('../pictures'));

const yes = (v) => /^(?:yes|true|on|ja|oui|si|sí|1)$/i.test(v || '');
const no = (v) => /^(?:no|false|off|none|0)$/i.test(v || '');
/** What stands for something that only they know. */
const GAP = /\[\[([^\]]{1,80})\]\]/g;
const gapsOf = (source) => [...new Set([...String(source).matchAll(GAP)].map((m) => m[1].trim()))];

/** @param o { options, request, letter: whether their country uses Letter paper }  @returns the model of the document */
function build(source, { options = {}, request = '', us = false } = {}) {
  const { head, blocks, faults } = parse(source), bad = [...faults];
  const type = (head.type || options.type || 'report').toLowerCase().trim();
  if (!TYPES.includes(type)) bad.push(`type: there is no "${type}"; there are ${TYPES.join(', ')}`);
  if (!known(head.theme)) bad.push(`theme: there is no "${head.theme}"; there are ${Object.keys(OWN).join(', ')}, or a feeling: ${Object.keys(LOOKS).join(', ')}`);
  const size = paper(head.size || options.size, us ? 'letter' : 'a4');
  if (!size) bad.push(`size: "${head.size}" is not a4, letter, a5 or a3, with "landscape" behind it`);
  for (const k of ['accent', 'second']) if (head[k] && !/^#?[0-9a-f]{6}$/i.test(head[k])) bad.push(`${k}: write it as #1f6f5c`);
  const lang = (head.lang || 'en').slice(0, 5), say = words(lang), own = look(known(head.theme) ? head.theme : '', { accent: head.accent || '', second: head.second || '' });
  const doc = { type, head, lang, say, look: own, size: size || paper('', us ? 'letter' : 'a4'), blocks, columns: Math.max(1, Math.min(3, Number(head.columns) || 1)), cover: yes(head.cover), contents: yes(head.contents), numbered: head.numbered ? yes(head.numbered) : type === 'agreement', shots: [], charts: 0, gaps: gapsOf(source) };
  const at = (b) => `line ${b.line}: `, all = blocks.map((b) => [...(b.rows || []).flat(), b.text || ''].join(' ')).join(' '), sign = head.currency || signIn(all), show = money(sign, lang);
  if (!blocks.length) bad.push('there is nothing in it but the first lines');
  if (['report', 'agreement', 'handout', 'newsletter', 'programme', 'manual', 'recipes', 'form', 'cv'].includes(type) && !head.title) bad.push(type === 'cv' ? 'title: the name of the person' : 'title: it needs one');
  if (['invoice', 'quote', 'receipt'].includes(type) && !blocks.some((b) => b.kind === 'items')) bad.push('an invoice or a quote needs "== items"');
  if (type === 'letter' && head.title && !head.subject) { head.subject = head.title; }
  if (head.picture) doc.shots.push({ line: head.picture, w: 16, h: 7, for: 'head' });
  if (head.logo) doc.shots.push({ line: head.logo, w: 1, h: 1, for: 'logo', alone: true });
  let n1 = 0, n2 = 0, n3 = 0, top = null;
  for (const b of blocks) {
    if (b.kind === 'h') {
      if (doc.numbered && !b.how.includes('plain')) {
        if (b.level === 1) { n1++; n2 = n3 = 0; b.n = `${n1}`; } else if (b.level === 2) { n2++; n3 = 0; b.n = `${n1}.${n2}`; } else { n3++; b.n = `${n1}.${n2}.${n3}`; }
      }
      top = b;
    } else if (b.kind === 'p' && type === 'agreement' && doc.numbered && top && top.n && top.level === 1) { n2++; b.n = `${n1}.${n2}`; }
    if (['tip', 'note', 'warning'].includes(b.kind) && !b.items.length && !b.paras.length && !b.args.length) bad.push(`${at(b)}"== ${b.kind}" is empty`);
    if (b.kind === 'table') {
      const wide = Math.max(...b.rows.map((r) => r.length));
      if (b.rows.length < 2) bad.push(`${at(b)}a table needs a head and at least one row`);
      const off = b.rows.findIndex((r) => r.length !== wide);
      if (off > 0) bad.push(`${at(b)}row ${off + 1} of the table has ${b.rows[off].length} cells, others have ${wide}`);
      if (wide > 9 && doc.size[0] < doc.size[1]) bad.push(`${at(b)}${wide} columns do not fit an upright page: fewer, or size: ${us ? 'letter' : 'a4'} landscape`);
      b.nums = (b.rows[0] || []).map((_, i) => i > 0 && b.rows.slice(1).every((r) => !String(r[i] ?? '').trim() || /^[-–—]$/.test(r[i]) || number(plain(r[i])) !== null || /^[^\p{L}]*\d[^\p{L}]*(?:\s?\p{L}{1,3})?$/u.test(plain(r[i]))) && b.rows.slice(1).some((r) => /\d/.test(r[i] ?? '')));
      if (b.sum !== undefined) b.last = summed(b.rows, b.sum, lang);
    }
    if (b.kind === 'items') {
      const got = reckon(b, { show, words: say });
      if (got.fault) bad.push(`${at(b)}${got.fault}`); else Object.assign(b, got);
      doc.total = got.total;
    }
    if (b.kind === 'chart') {
      const [names, ...rows] = b.rows, kind = (b.fields.kind || 'column').toLowerCase().replace(/^stacked$/, 'stacked column');
      if (!names || rows.length < 2) { bad.push(`${at(b)}a chart needs "| | Name of the figures", then at least two rows`); continue; }
      if (!KINDS.includes(kind)) bad.push(`${at(b)}kind: there is no "${kind}"; there are ${KINDS.join(', ')}`);
      const wrong = rows.flatMap((r) => names.slice(1).map((_, i) => r[i + 1])).find((v) => String(v ?? '').trim() && !/^[-–—]$/.test(v) && number(v) === null);
      if (wrong) bad.push(`${at(b)}"${wrong}" in the chart is no number`);
      if (/pie|doughnut/.test(kind) && rows.length > 7) bad.push(`${at(b)}a pie has at most 6 pieces; take a bar chart`);
      b.kindOf = kind;
      doc.charts++;
    }
    if (b.kind === 'figures' && (b.items.length < 1 || b.items.length > 5)) bad.push(`${at(b)}"== figures" holds 2 to 5 lines "- 41 % | what it is"`);
    if (b.kind === 'columns' && (b.groups.length < 2 || b.groups.length > 4)) bad.push(`${at(b)}"== columns" holds 2 to 4 parts, each beginning with "# Heading"`);
    if (['entries', 'steps', 'times', 'facts', 'check', 'fill', 'sources'].includes(b.kind) && !b.items.length) bad.push(`${at(b)}"== ${b.kind}" needs lines that begin with "- "`);
    if (b.kind === 'picture') {
      const line = b.args.length ? b.args.join(' | ') : b.paras.join(' ');
      if (!line) { bad.push(`${at(b)}"== picture | photo: what is on it"`); continue; }
      b.place = /left|right|wide|small/.exec(b.fields.place || '')?.[0] || 'wide';
      b.shot = doc.shots.push({ line, w: b.place === 'wide' ? 16 : 4, h: b.place === 'wide' ? 8 : 4, for: 'body', alone: meant(line).how === 'draw' }) - 1;
    }
    if (b.kind === 'recipe' && (!b.items.some((i) => !i.ordered) || !b.items.some((i) => i.ordered))) bad.push(`${at(b)}a recipe needs ingredients ("- 200 g | flour") and steps ("1. …")`);
  }
  // Several short lists to tick, one after the other, stand in two columns: a packing list is one page and not two.
  for (let i = 0; i < blocks.length && size && size[0] > 450; i++) {
    let n = i;
    while (blocks[n]?.kind === 'check' && blocks[n].args[0] && blocks[n].items.every((x) => plain(x.parts.join(' ')).length < 42)) n++;
    const run = blocks.slice(i, n), high = (l) => l.reduce((k, b) => k + b.items.length + 1.8, 0);
    if (run.length < 2 || high(run) < 14) { i = Math.max(i, n - 1); continue; }
    const at = run.map((_, k) => k).slice(1).sort((a, b) => Math.max(high(run.slice(0, a)), high(run.slice(a))) - Math.max(high(run.slice(0, b)), high(run.slice(b))))[0];
    blocks.splice(i, run.length, { ...run[0], args: [], items: run.flatMap((b) => b.items), beside: [run.slice(0, at), run.slice(at)] });
  }
  doc.sides = blocks.some((b) => b.kind === 'h' && b.how.includes('side'));
  if (type === 'letter' && !head.to && !head.from) bad.push('a letter needs from: and to:, with [[…]] for what is not known');
  if (/lorem ipsum|\bTODO\b|\bTBD\b|xxx+/i.test(source)) bad.push('write out what is not finished, or [[what is missing]] where only they can know it');
  return { doc, bad: [...new Set(bad)].slice(0, 12) };
}

module.exports = { build, runs, plain, amount, number, GAP, cells };
