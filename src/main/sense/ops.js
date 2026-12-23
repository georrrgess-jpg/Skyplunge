'use strict';
// The rest of what the model can put on the screen, next to the lists and notes of ../packs/widgets.js:
// widget interval | pomodoro | stopwatch | clock | progress | table | week | cards | weather | pick.
const { readSpan, cap } = require('../tasks/when');

const FORMS = {
  interval: 'widget interval 30 sec / 15 sec x 8 | NAME',
  pomodoro: 'widget pomodoro 25 / 5 x 4 | WHAT FOR',
  stopwatch: 'widget stopwatch',
  clock: 'widget clock | PLACE | PLACE',
  progress: 'widget progress TITLE | 40%',
  table: 'widget table TITLE | head, head | cell, cell | cell, cell',
  week: 'widget week TITLE | 9:00: Mon Math, Wed Art | 10:00: Fri Gym',
  cards: 'widget cards TITLE | question = answer | question = answer',
  weather: 'widget weather | PLACE',
  pick: 'widget pick | name | name',
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const lasts = (s, unit) => (/^\d+(?:\.\d+)?$/.test(s) ? Number(s) * unit : readSpan(s)?.ms || 0);
/** "30 sec / 15 sec x 8" */
function rhythm(said, unit) {
  const m = /^(.+?)(?:\s*[/,]\s*(.+?))?(?:\s*[x×]\s*(\d{1,2}))?$/i.exec(said.trim());
  return { work: m ? lasts(m[1].trim(), unit) : 0, rest: m?.[2] ? lasts(m[2].trim(), unit) : 0, rounds: Number(m?.[3]) || 0 };
}
/** "a, b, c" as cells; a semicolon is taken where a cell has commas of its own. */
const cells = (row) => row.split(row.includes(';') ? ';' : ',').map((s) => s.trim());

function weekRow(said) {
  const m = /^(\d{1,2}(?:[:.]\d\d)?(?: ?[ap]m)?|[^:]{1,20}?)\s*:\s*(.+)$/i.exec(said), row = [m ? m[1].trim() : ''];
  for (const part of (m ? m[2] : said).split(/[,;]/)) {
    const d = /^\s*([a-z]{3})[a-z]*\.?:?\s+(.+?)\s*$/i.exec(part), at = d ? DAYS.indexOf(cap(d[1].toLowerCase())) : -1;
    if (at >= 0) row[at + 1] = cap(d[2]);
  }
  return row.some((x, i) => i && x) ? row : null;
}
/** The same hour twice is one row. */
function weekRows(old, rows) {
  const all = old.map((r) => [...r]);
  for (const r of rows) {
    const same = all.find((x) => x[0] && x[0] === r[0]);
    if (same) r.forEach((c, i) => c && (same[i] = c));
    else all.push(r);
  }
  return Array.from(all, (r) => Array.from({ length: 8 }, (_, i) => r[i] || ''));
}

/** Checks one before anything is made. @throws with the form it should have */
function check({ how, title, items }) {
  const bad = () => new Error(`write it like: ${FORMS[how]}`);
  if ((how === 'interval' || how === 'pomodoro') && title && !rhythm(title, how === 'interval' ? 1e3 : 60e3).work) throw bad();
  if (how === 'interval' && !title) throw bad();
  if (how === 'progress' && (!title || !/^\d+/.test(items[0] || '0'))) throw bad();
  if (how === 'cards' && items.some((c) => !/.\s*(?:=|→)\s*./.test(c))) throw bad();
  if (how === 'table' && !items.length) throw bad();
  if (how === 'week' && items.length && !items.some(weekRow)) throw bad();
  if (how === 'pick' && items.length < 2) throw bad();
}

/** @param on { store, skill, sense }  @returns what the model is told */
async function make({ how, title, items }, { store, skill, sense }) {
  const base = { where: 'screen', sure: 1 };
  const made = (s) => sense.make({ ...base, ...s });
  if (how === 'interval' || how === 'pomodoro') {
    const r = rhythm(title, how === 'interval' ? 1e3 : 60e3);
    await made(how === 'interval' ? { thing: how, ...r, name: items[0] || 'Intervals' } : { thing: how, ...r, goal: items[0] || '' });
    return 'It is running.';
  }
  if (how === 'stopwatch') {
    await made({ thing: how, show: true });
    return 'It is on their screen, not running yet.';
  }
  if (how === 'clock') {
    const zones = items.filter((n) => sense.zoneOf(n)), odd = items.filter((n) => !zones.includes(n));
    await made({ thing: how, zones, world: zones.length > 1 });
    return `It is on their screen.${odd.length ? ` I do not know the time in ${odd.join(', ')}.` : ''}`;
  }
  if (how === 'weather') {
    await made({ thing: how, place: items[0] || title || '' });
    return 'It is on their screen.';
  }
  if (how === 'pick') return `It says ${(await made({ thing: how, mode: 'choice', options: items })).answer.split('. Say')[0]}.`;

  const kind = { progress: 'progress', cards: 'cards' }[how] || 'table', name = title || { week: 'My week', cards: 'Flashcards', table: 'Table' }[how];
  const there = store.items.findLast((w) => w.kind === kind && (kind !== 'table' || w.data.week === (how === 'week')) && (plain(w.title) === plain(name) || (how === 'week' && w.key === 'week')));
  let data;
  if (how === 'progress') {
    const m = /^(\d+)\s*(%|percent)?(?:\s*(?:of|\/)\s*(\d+))?\s*(.*)$/i.exec(items[0] || '0');
    data = { value: Number(m[1]), ...(m[3] ? { goal: Number(m[3]), unit: m[4].trim() } : {}) };
  } else if (how === 'cards') {
    const fresh = items.map((c) => /^(.+?)\s*(?:=|→)\s*(.+)$/.exec(c)).map(([, front, back]) => ({ front, back }));
    data = { cards: [...(there?.data.cards || []).filter((c) => !fresh.some((f) => plain(f.front) === plain(c.front))), ...fresh] };
  } else if (how === 'week') {
    const rows = items.map(weekRow).filter(Boolean), old = (there?.data.rows || []).filter((r) => r.some((c, i) => i && c));
    data = { week: true, cols: ['', ...DAYS], rows: weekRows(old, rows.length ? rows : ['9:00', '10:00', '11:00', '13:00', '14:00'].map((h) => [h])) };
    if (!data.rows.some((r) => r[6] || r[7])) data = { ...data, cols: data.cols.slice(0, 6), rows: data.rows.map((r) => r.slice(0, 6)) };
  } else data = { cols: cells(items[0]), rows: items.slice(1).map(cells) };
  const w = there ? store.edit(there.id, { open: true, folded: false, data }) : store.add({ kind, title: cap(name), foreign: true, key: how === 'week' && !store.items.some((x) => x.key === 'week') ? 'week' : '', data });
  skill.touch(w.id);
  return `"${w.title}" is on their screen.`;
}

module.exports = { FORMS, MORE: Object.keys(FORMS), check, make, rhythm };
