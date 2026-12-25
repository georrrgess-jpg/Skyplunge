// A worksheet as it stands on paper: the same for the page, the printer and a PDF. It knows no window: `doc` makes the
// elements, on the page the document itself, in the main process a small stand-in that writes them down (sheets/paper.js).
import { prose, rich } from './maths.js';

const LETTERS = 'ABCDEFGH';
const small = (s, n) => String(s).replace(/[$*\\{}]|frac/g, '').length <= n;
const many = (n, one) => `${n % 1 ? n.toFixed(1) : n} ${n === 1 ? one : `${one}s`}`;

/**
 * @param sheet { title, subject, kindName, intro, minutes, points, texts, questions, note }
 * @param o { doc, draw(figure) => node, key: the answers with their working instead of the questions, work: what they have written, by question }
 * @returns an article
 */
export function paper(sheet, { doc = document, draw = () => null, key = false, work = null } = {}) {
  const el = (tag, cls, ...kids) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    e.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false && k !== ''));
    return e;
  };
  const words = (text) => prose(text, { doc }), line = (text) => rich(text, { doc }), ink = (text) => (text ? el('span', 'ink', String(text)) : null);
  const lines = (n, text = '') => el('div', 'lines', ...(text ? [el('div', 'written', String(text))] : Array.from({ length: Math.ceil(n / 4) }, (_, b) => el('div', '', ...Array.from({ length: Math.min(4, n - b * 4) }, () => el('i', ''))))));
  /** A gap as wide as its word, so that it is no hint which one it is: they all go by the longest. */
  const wide = (gaps) => `w${Math.min(6, Math.max(2, Math.ceil(Math.max(...gaps) / 4)))}`;
  const bank = (list) => list?.length ? el('div', 'bank', ...list.map((w) => el('span', '', ...line(w)))) : null;
  /** The question with places to write in it: prose() leaves "___" to a gap of its own. */
  const gapped = (q, a) => {
    let n = 0;
    const size = wide(q.sizes);
    return String(q.q).split(/\n\s*\n/).map((p) => el('p', 'gapped', ...rich(p, { doc, gap: () => el('span', `blank ${size}`, ink(a?.[n++])) })));
  };

  function body(q, a) {
    switch (q.type) {
      case 'choice': case 'many': {
        const short = q.choices.every((c) => small(c, 26)), on = [].concat(a ?? []);
        return el('ul', `choices${short ? ' two' : ''}`, ...q.choices.map((c, i) => el('li', on.includes(i) ? 'on' : '', el('b', q.type === 'many' ? 'box' : '', LETTERS[i]), el('span', '', ...line(c)))));
      }
      case 'true': return [el('ul', 'choices two', ...[true, false].map((v) => el('li', a?.v === v ? 'on' : '', el('b', '', v ? 'T' : 'F'), el('span', '', v ? 'True' : 'False')))), el('p', 'ask', 'Because'), lines(2, a?.why)];
      case 'short': return lines(q.room || 1, a);
      case 'gaps': return bank(q.bank);
      case 'match': return el('div', 'match', el('ul', '', ...q.left.map((l, i) => el('li', '', el('span', '', ...line(l)), Number.isInteger(a?.[i]) ? el('b', 'ink', LETTERS[q.mix.indexOf(a[i])]) : el('b', 'box', '')))), el('ul', '', ...q.mix.map((n, i) => el('li', '', el('b', '', LETTERS[i]), el('span', '', ...line(q.pairs[n]))))));
      case 'order': return el('ul', 'sort', ...q.mix.map((n) => el('li', '', el('b', 'box', ink(a ? a.indexOf(n) + 1 : '')), el('span', '', ...line(q.items[n])))));
      case 'number': return [a ? null : el('div', `room r${q.room || 2}`), el('p', 'answer', 'Answer ', el('span', 'blank w4', ink(a)), q.unit && !/[a-z°%]/i.test(a || '') ? [' ', ...line(q.unit)] : '')];
      case 'solve': return [a?.work ? el('div', 'written', a.work) : el('div', `room squared r${q.room || 4}`), el('p', 'answer', 'Answer ', el('span', 'blank w5', ink(a?.final)))];
      case 'table': {
        let n = 0;
        return el('table', '', q.head.length ? el('thead', '', el('tr', '', ...q.head.map((c) => el('th', '', ...line(c))))) : null, el('tbody', '', ...q.rows.map((r) => el('tr', '', ...r.map((c) => (c === null ? el('td', 'open', ink(a?.[n++])) : el('td', '', ...line(c))))))));
      }
      case 'label': return [bank(q.bank), el('ol', 'names', ...q.sizes.map((_, i) => el('li', '', el('span', 'blank w5', ink(a?.[i])))))];
      default: return [q.rubric?.length ? el('p', 'counts', el('b', '', 'What counts: '), q.rubric.map((r) => `${r.what} (${r.points})`).join('; ')) : null, lines(q.room || 12, a)];
    }
  }
  const number = (q, i) => el('span', 'number', q.number || String(i + 1));
  const question = (q, i) => el('section', `question q-${q.type}`, number(q, i), el('div', '', el('div', 'asked', el('div', '', ...(q.type === 'gaps' ? gapped(q, work?.[q.id]?.a) : words(q.q))), el('small', '', many(q.points, 'point'))), q.note && el('p', 'hint', q.note), q.figure && draw(q.figure), body(q, work?.[q.id]?.a)));
  const reading = (n) => {
    const t = sheet.texts[n - 1];
    return t ? el('section', 'reading', el('h2', '', t.title || 'Read this first'), ...words(t.text)) : null;
  };

  /** The answer as it belongs into the question. */
  const right = (q) => {
    switch (q.type) {
      case 'gaps': return gapped(q, q.fill);
      case 'table': return body(q, q.fill);
      case 'label': return el('p', 'right', q.fill.map((a, n) => `${n + 1}  ${a}`).join(',  '));
      case 'match': return el('ul', 'joined', ...q.left.map((l, n) => el('li', '', el('span', '', ...line(l)), el('b', '', LETTERS[q.mix.indexOf(n)]), el('span', '', ...line(q.pairs[n])))));
      case 'order': return el('ol', 'joined', ...q.items.map((x, n) => el('li', '', el('b', '', String(n + 1)), el('span', '', ...line(x)))));
      case 'write': return [el('p', 'counts', 'A good answer could be:'), ...words(q.key)];
      default: return el('p', 'right', ...line(q.key));
    }
  };
  const solved = (q, i) => el('section', 'question solved', number(q, i), el('div', '', right(q), q.because && el('p', '', ...line(q.because)),
    q.steps?.length ? el('ol', 'steps', ...q.steps.map((s) => el('li', '', ...line(s.do), s.why ? el('small', '', ...line(s.why)) : null))) : null,
    q.rubric && el('p', 'counts', el('b', '', 'What counts: '), q.rubric.map((r) => `${r.what} (${r.points})`).join('; ')), q.mistake && el('p', 'mistake', el('b', '', 'Common mistake: '), ...line(q.mistake)), q.unsure && el('p', 'mistake', el('b', '', 'Not checked: '), 'compare this one with your class.')));

  const title = el('div', 'name', el('small', '', [sheet.subject, key ? 'Answer key' : sheet.kindName].filter(Boolean).join('  ·  ')), el('h1', '', ...line(sheet.title)));
  if (key) return el('article', 'paper key', el('header', '', title), sheet.note && el('p', 'intro', sheet.note), ...sheet.questions.map(solved));
  const seen = new Set(), about = [sheet.minutes && `About ${many(sheet.minutes, 'minute')}`, many(sheet.points, 'point')].filter(Boolean).join(', ');
  return el('article', 'paper', el('header', '', title, el('div', 'who', ...[['Name', ''], ['Date', ''], ['Points', ` / ${sheet.points}`]].map(([t, after]) => el('p', '', el('span', '', t), el('i', ''), after)))),
    el('p', 'intro', ...line(sheet.intro || ''), sheet.intro ? ' ' : '', el('span', 'about', about)),
    ...sheet.questions.flatMap((q, i) => {
      const first = q.text && !seen.has(q.text);
      seen.add(q.text);
      return [first ? reading(q.text) : null, question(q, i)];
    }).filter(Boolean));
}
