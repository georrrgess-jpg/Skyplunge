'use strict';
// Fills the gaps of a template from where somebody is: who gets the mail, the row of the sheet they are on, the open file, their
// calendar, the people Bob knows of, and what they copied last. Each value says where it comes from. `sure` is only what
// can hardly mean something else; everything else is a suggestion that they see before it goes into their text.
const { win32 } = require('node:path');
const { readDate, readAmount, dateFrom, showDate, settle } = require('./gaps');
const { receivers } = require('../proof/people');
const { intervals } = require('../calendar/planner');

const RECEIVER = /^(?:receiver|recipient|name|to|first name|last name|full name|customer|client|guest|person|contact|addressee|empfänger)(?: name)?(?: \d)?$/i, FIRST = /^first name/i, LAST = /^(?:last name|surname|family name)/i;
const ADDRESS = /\b(?:mail|e-?mail|address)\b/i, FILE = /\b(?:file|document|attachment|sheet|workbook)\b/i, EVENT = /\b(?:meeting|appointment|event|call|occasion)\b/i, COPIED = /\bcopied\b|\bclipboard\b/i;
// What is called differently at the top of a column and in a template, but means the same.
const SAME = [['receiver', 'name', 'customer', 'client', 'recipient', 'contact', 'person', 'guest', 'full name'], ['company', 'firm', 'customer', 'client', 'organization', 'account'], ['amount', 'price', 'total', 'cost', 'sum', 'value'], ['due date', 'due', 'deadline', 'until', 'valid until', 'pay by'], ['date', 'day', 'when', 'start date', 'start'], ['mail address', 'mail', 'email', 'e mail', 'address'], ['order number', 'order', 'order no'], ['invoice number', 'invoice', 'invoice no'], ['phone number', 'phone', 'telephone', 'mobile'], ['number', 'no', 'nr', 'id'], ['place', 'city', 'town', 'location'], ['item', 'product', 'article'], ['quantity', 'qty', 'number of items', 'count']];
const plain = (s) => String(s || '').toLowerCase().replace(/[_\W]+/gu, ' ').trim();
const within = (p, ms) => { let t; return Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => { t = setTimeout(r, ms, null); t.unref?.(); })]).finally(() => clearTimeout(t)); };

/** How well a column fits a gap: 2 the same words, 1 words that mean the same, 0 not at all */
function fits(gap, head) {
  const a = plain(gap), b = plain(head);
  if (!a || !b) return 0;
  return a === b ? 2 : SAME.some((g) => g.includes(a) && g.includes(b)) || (b.length > 3 && (a.startsWith(`${b} `) || a.endsWith(` ${b}`))) || (a.length > 3 && (b.startsWith(`${a} `) || b.endsWith(` ${a}`))) ? 1 : 0;
}
/** "2026-10-13T00:00" out of Excel as a date in the look of the gap; a number as an amount. */
function cell(g, v, now) {
  if (g.kind === 'date') { const d = /^\d{4}-\d{2}-\d{2}/.test(v) ? readDate(v.slice(0, 10))?.date : dateFrom(v, now); return d ? showDate(d, g.as) : ''; }
  if (g.kind === 'amount') return readAmount(v) === null ? '' : settle(g, v, now).text;
  return v.replace(/T00:00(?::00)?$/, '');
}
/** Names Bob knows of: from their people page if there is one, and from what they have told him. */
function people(ctx) {
  const out = [];
  try { for (const p of ctx.parts?.people?.known?.() || []) out.push(typeof p === 'string' ? { name: p } : p); } catch {}
  try { for (const n of ctx.parts?.names?.names?.() || []) out.push({ name: n }); } catch {}
  return out.filter((p) => p?.name && !out.some((x) => x !== p && x.address && x.name === p.name && !p.address));
}
/** "Miller" to "Paula Miller", if there is only one of them. */
function known(said, list) {
  const w = plain(said).split(' ').filter((x) => !/^(?:mr|mrs|ms|miss|dr|prof)$/.test(x)), all = new Map();
  if (!w[0]) return null;
  for (const p of list) if (w.every((x) => plain(p.name).split(' ').includes(x))) all.set(plain(p.name), p);
  const full = [...all.values()].filter((p) => / /.test(p.name));
  return full.length === 1 ? full[0] : all.size === 1 ? [...all.values()][0] : null;
}
const asPerson = (g, p) => (FIRST.test(g.name) ? p.name.split(' ')[0] : LAST.test(g.name) ? p.name.split(' ').at(-1) : ADDRESS.test(g.name) ? p.address : p.name) || '';

/**
 * @param at { hwnd, field: 'mail' | 'chat' | …, name: what the box is called } of the text they are in, or null
 * @param said a name they have said: "the offer mail for Miller"
 * @returns { key: { value, from, sure } }
 */
async function gather(ctx, gaps, { at = null, said = '', now = new Date(), title = '', patience = 1600 } = {}) {
  const out = {}, need = () => gaps.filter((g) => !out[g.key]?.sure), put = (g, value, from, sure = false) => { const v = String(value || '').trim(); if (v && v.length < 600 && (!out[g.key] || (sure && !out[g.key].sure))) out[g.key] = { value: v, from, sure }; };
  if (!gaps.length) return out;
  const persons = gaps.filter((g) => g.kind === 'person' || ADDRESS.test(g.name) || RECEIVER.test(g.name)), main = persons.filter((g) => RECEIVER.test(g.name) || ADDRESS.test(g.name)), list = people(ctx);

  // The date that the template itself says: "in two weeks".
  for (const g of gaps) if (g.kind === 'date' && g.when) { const d = dateFrom(g.when, now); if (d) put(g, showDate(d, g.as), g.when, true); }
  const office = ctx.parts?.office?.inside?.office, sheet = office?.on && gaps.length && office.can?.('excel');
  const [to, row, file, clip] = await Promise.all([
    main.length && at ? within(receivers(ctx, at), patience) : null,
    sheet ? within(office.ask('excel', 'here', {}), patience) : null,
    gaps.some((g) => FILE.test(g.name)) && office?.on ? within(open(office), patience) : null,
    within(copied(ctx), 500),
  ]);
  let who = to?.length === 1 ? { ...known(to[0].name || '', list), ...Object.fromEntries(Object.entries(to[0]).filter(([, v]) => v)) } : null;
  if (said) {
    const mine = known(said, [...(to || []), ...list]);
    if (mine) who = mine;
    else if (!who || !plain(`${who.name} ${who.address}`).includes(plain(said))) {
      // Whoever they have written to: a look into the mail, when there is one.
      const mail = ctx.parts?.connections?.mail, found = main.length && mail?.accounts?.().length ? await within(mail.who(said, mail.accounts()), patience) : null;
      who = found ? { name: found.name || said, address: found.address } : { name: said };
    }
  }
  if (who) {
    const firm = !main.some((g) => g.kind === 'person' || RECEIVER.test(g.name)) && gaps.find((g) => /\b(?:company|firm)\b/i.test(g.name));
    for (const g of main) { const v = asPerson(g, who); if (v && (g.kind !== 'person' || !/@/.test(v))) put(g, v, said ? 'what you said' : 'who gets it', true); }
    if (said && firm) put(firm, said, 'what you said', true);
  }
  if (row?.row?.length) {
    // A row of another person than the one it goes to is not the row that is meant.
    const other = who?.name && row.head.some((h, i) => fits('name', h) && row.row[i] && !plain(row.row[i]).split(' ').some((w) => plain(who.name).split(' ').includes(w)) && /^\p{Lu}[\p{L}'’.-]+(?: \p{Lu}[\p{L}'’.-]+)+$/u.test(row.row[i]));
    if (!other) for (const g of need()) {
      const best = row.head.map((h, i) => [fits(g.name, h), i]).filter(([n, i]) => n && row.row[i]).sort((a, b) => b[0] - a[0])[0];
      if (best) put(g, cell(g, row.row[best[1]], now), `row ${row.at} of ${row.sheet}`, best[0] === 2);
    }
  }
  for (const g of need()) if (FILE.test(g.name)) put(g, file || fileIn(title), 'the open file');
  const events = need().filter((g) => EVENT.test(g.name) || /^(?:date|time|day|start date|place|location)$/i.test(g.name));
  if (events.length && gaps.some((g) => EVENT.test(g.name) || /^time/i.test(g.name))) {
    const e = await within(next(ctx, now, who?.name), patience);
    if (e) for (const g of events) put(g, EVENT.test(g.name) ? e.title : g.kind === 'date' || /^(?:date|day|start date)$/i.test(g.name) ? showDate(new Date(e.start), g.as) : /^time$/i.test(g.name) ? (e.allDay ? '' : new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ')) : e.place, 'your calendar');
  }
  if (clip) {
    const left = need().filter((g) => !out[g.key]), only = (kind) => left.filter((g) => g.kind === kind).length === 1;
    for (const g of left) {
      const choice = g.kind === 'choice' && g.options.find((o) => plain(o) === plain(clip));
      if (COPIED.test(g.name)) put(g, clip, 'what you copied', true);
      else if (choice) put(g, choice, 'what you copied');
      else if (g.kind === 'date' && only('date') && readDate(clip)) put(g, showDate(readDate(clip).date, g.as), 'what you copied');
      else if (g.kind === 'amount' && only('amount') && clip.length < 24 && /^[^\p{L}]*\d[^\p{L}]*(?:EUR|USD|GBP|CHF)?$/u.test(clip) && !readDate(clip)) put(g, settle(g, clip, now).text, 'what you copied');
      else if (g.kind === 'person' && only('person') && known(clip, list)) put(g, known(clip, list).name, 'what you copied');
      else if (/\blink\b|\baddress\b/i.test(g.name) && (/^https?:\/\/\S+$/.test(clip) && /link/i.test(g.name) || /^\S+@\S+\.\w+$/.test(clip) && ADDRESS.test(g.name))) put(g, clip, 'what you copied');
    }
    const rest = gaps.filter((g) => !out[g.key]);
    if (rest.length === 1 && rest[0].kind === 'text' && clip.length < 200 && !/\n/.test(clip) && !readDate(clip) && !Object.values(out).some((v) => v.from === 'what you copied')) put(rest[0], clip, 'what you copied');
  }
  return out;
}

const fileIn = (title) => /([^\\/|–—*]+?\.(?:docx?|xlsx?|pptx?|pdf|txt|csv|odt))\b/i.exec(title || '')?.[1].trim() || '';
async function open(office) {
  const key = office.front?.() || ['word', 'excel', 'powerpoint'].find((k) => office.can(k));
  if (!['word', 'excel', 'powerpoint'].includes(key)) return '';
  const s = await office.ask(key, 'state', {});
  return s.name || win32.basename(s.full || '');
}
async function copied(ctx) {
  if (!ctx.clip || await ctx.clip.isSecret?.()) return '';
  const text = String(await ctx.clip.clipboard?.readText?.() || '').trim();
  return text.length < 600 && !require('../writing/context').secretive(text) ? text : '';
}
/** The next event of their calendar, one with that person before any other. */
async function next(ctx, now, name) {
  const items = ctx.parts?.calendar?.items?.() || [], from = +now, to = from + 21 * 864e5;
  const all = intervals(items, { from, to }).filter((r) => r.start >= from - 36e5).map((r) => { const it = items.find((x) => x.id === r.id); return { title: it.title, start: r.start, allDay: !it.time, place: it.place || it.location || '' }; });
  const words = plain(name).split(' ').filter((w) => w.length > 2);
  return all.find((e) => words.some((w) => plain(e.title).split(' ').includes(w))) || (words.length ? null : all[0]) || null;
}

module.exports = { gather, fits, known, people, fileIn };
