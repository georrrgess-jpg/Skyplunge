'use strict';
// A page in words, short enough to be paid for with every step: what it holds, and what has become new or gone since the
// last look. After a press this takes the place of a picture, which costs more and says less.

const LINKS = 25;     // links listed one by one with a whole page; the others stand in its text and in `list`
const LINES = 700, CONTROLS = 14;
const quote = (s) => `“${s}”`;
/** One control in a line: number, kind, name, and what else tells it apart or how it stands. */
function line(e) {
  return e.ref + ' · ' + e.role + ' · ' + e.name + (e.near ? ' · in ' + quote(e.near) : '') +
    (e.on === undefined ? '' : e.role === 'button' && !e.on ? '' : e.on ? ' · on' : ' · off') + (e.open === undefined ? '' : e.open ? ' · open' : ' · shut') +
    (e.kind || e.form ? ' · takes ' + (e.form || (e.kind === 'range' ? 'a number' : e.kind)) : '') + (e.full === true ? ' · filled' : '') +
    (e.to ? ' · leads to ' + e.to : '');
}
/** The controls of a page. Whole for `list`; with the text of the page the many links are only counted. */
function controls(p, { word = '', brief = false, normalize }) {
  const list = p.elements.filter((e) => !word || normalize(e.name).includes(word) || normalize(e.near || '').includes(word));
  if (!brief || !p.able) return list.map(line).join('\n');
  const links = list.filter((e) => e.role === 'link'), few = new Set(links.slice(0, links.length > LINKS + 5 ? LINKS : links.length));
  const rest = links.length - few.size;
  return list.filter((e) => e.role !== 'link' || few.has(e)).map(line).join('\n') + (rest ? `\n${rest} more links, named as in the text: list WORD shows them` : '');
}
/** Of a long page the lines about something, and the next one where a line is only a heading. */
function about(text, words, normalize) {
  const lines = text.split('\n'), keep = new Set();
  lines.forEach((l, i) => {
    const has = normalize(l);
    if (!words.some((w) => has.includes(normalize(w)))) return;
    keep.add(i);
    if (l.length < 50 && lines[i + 1] && !/^\d+ · /.test(lines[i + 1])) keep.add(i + 1);
  });
  return [...keep].sort((a, b) => a - b).map((i) => lines[i]).join('\n');
}
const count = (list) => list.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
/** What stands there now and did not before, in the order of the page. */
function since(old, now) {
  const had = count(old);
  return now.filter((x) => {
    const n = had.get(x) || 0;
    if (n) had.set(x, n - 1);
    return !n;
  });
}
const sign = (e) => JSON.stringify([e.role, e.name, e.near || '', e.on, e.open]);
/**
 * What is different between two reads of a tab.
 * @returns a few lines, or '' where nothing is
 */
function news(was, now) {
  const old = was.text.split('\n'), fresh = now.text.split('\n');
  const isNew = (a, b, of) => { const k = new Set(since(a.map(of), b.map(of))); return b.filter((x) => k.has(of(x))); };
  const names = new Set(now.elements.map((e) => e.name));
  let lines = since(old, fresh).filter((l) => !names.has(l));
  const made = isNew(was.elements, now.elements, sign), out = [];
  if (now.title !== was.title) out.push('Now: ' + now.title);
  if (lines.length) {
    // On a new page what is long says more than the menus at its head.
    if (lines.join('\n').length > LINES && lines.length > 12) {
      const long = lines.filter((l) => l.length > 30);
      if (long.length > 2) lines = long;
    }
    const text = lines.join('\n');
    out.push(text.length > LINES ? text.slice(0, LINES) + ' … (' + (text.length - LINES) + ' more letters: read)' : text);
  }
  if (made.length) {
    const first = made.filter((e) => e.role !== 'link'), some = [...first, ...made.filter((e) => e.role === 'link')].slice(0, CONTROLS);
    out.push(some.map(line).join('\n') + (made.length > some.length ? `\n${made.length - some.length} more controls: list` : ''));
  }
  const woke = (was.off || []).filter((n) => !(now.off || []).includes(n) && names.has(n));
  if (woke.length && !made.length) out.push(woke.map(quote).join(', ') + ' can be pressed now');
  if (!out.length) {
    const gone = since(fresh, old).filter(Boolean);
    if (gone.length) out.push('Gone from the page: ' + gone.map((l) => quote(l.slice(0, 60))).slice(0, 4).join(', '));
  }
  return out.join('\n');
}
module.exports = { line, controls, about, news };
