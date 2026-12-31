// The small card beside the text. All of it is built from words alone; what they press goes to main/writing/card.js.
import { applyTheme } from './themes.js';
import { say } from './live.js';
import { play } from './motion.js';

const api = window.bobApi, card = document.getElementById('card'), PAD = 16;
let now = null;
const el = (tag, cls, ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside.filter((x) => x != null && x !== '')); return e; };
const act = (what, data) => now && api.send('signs:carddo', { id: now.id, do: what, data });
const press = (words, cls, fn, key) => { const b = el('button', cls, words, key ? el('kbd', '', key) : ''); b.type = 'button'; b.onclick = fn; return b; };

const TITLES = {
  spelling: () => 'Spelling', double: () => 'Twice in a row', pair: () => 'Another word is meant here', date: () => 'That date is another day', name: (m) => `This goes to ${m.who || 'somebody else'}`,
  bracket: () => 'A bracket is missing', grammar: () => 'Grammar', missing: () => 'A word is missing', tone: () => 'This could hurt', promise: () => 'Nothing is attached',
};
const reason = (m) => m.why || (m.kind === 'spelling' ? (m.fix.length ? '' : 'I don’t know this word.') : m.kind === 'bracket' && !m.fix.length ? 'It is opened or closed only once.' : '');
const fixWords = (m, f) => (f ? f : `Without “${m.words.trim()}”`);
const neverWords = (m) => (m.kind === 'spelling' ? 'Add to my words' : 'Never mark this');

function fixes(m, key, keys) {
  return el('div', 'fixes', ...m.fix.map((f, i) => {
    const b = press(fixWords(m, f), `fix${i ? '' : ' main'}`, () => act('take', { key, fix: f }), !i && keys ? 'Ctrl + .' : '');
    b.setAttribute('aria-label', f ? `Write “${f}” instead of “${m.words}”` : `Take away “${m.words.trim()}”`);
    return b;
  }));
}
const KINDS = {
  dot(d) {
    const b = press('', '', () => act('open'));
    b.append(el('i', d.serious ? 'serious' : ''), String(d.count));
    b.setAttribute('aria-label', `${d.count} ${d.count === 1 ? 'place' : 'places'} to look at. Show the list`);
    return [b];
  },
  mark({ mark: m, keys }) {
    return [
      el('div', 'pad', el('p', 'why', TITLES[m.kind]?.(m) || 'Look at this', reason(m) ? `. ${reason(m)}` : ''), m.fix.length ? fixes(m, undefined, keys) : ''),
      el('div', 'foot', press('Hide', 'quiet', () => act('hide'), keys ? 'Ctrl + ,' : ''), el('span', 'space'), press(neverWords(m), 'quiet', () => act('never'))),
    ];
  },
  list(d) {
    return [
      el('div', 'rows', ...d.marks.map((m) => el('div', 'row',
        el('div', '', el('p', 'why', TITLES[m.kind]?.(m) || ''), m.fix.length ? el('s', '', m.words) : el('b', '', m.words)),
        el('div', 'fixes', ...(m.fix.length ? [fixes({ ...m, fix: m.fix.slice(0, 1) }, m.key)] : []), press('Hide', 'quiet', () => act('hide', { key: m.key })))))),
      el('div', 'foot', el('span', 'space'), press('Close', 'quiet', () => act('close'))),
    ];
  },
  /** Something he offers beside their work. It takes no key away from them. */
  offer(d) {
    return [el('div', 'pad', el('h1', '', d.title), el('p', d.whole ? 'why whole' : 'why', d.words || '')), el('div', 'foot', press(d.no, 'quiet', () => act('close')), el('span', 'space'), press(d.yes, 'act main', () => act('go')))];
  },
  hold(d) {
    const ask = !!d.question;
    return [
      ...(ask ? [] : [el('div', 'bar', el('i'))]),
      el('div', 'pad', el('h1', '', d.title), el('p', 'why', d.words || '')),
      el('div', 'foot', el('span', 'space'), press(ask ? d.yes || 'Send anyway' : 'Send now', ask ? 'act' : 'quiet', () => act('go')), press(d.no || 'Go back', 'act main', () => act('back'), 'Esc')),
    ];
  },
  gaps(d) {
    const form = el('form', 'pad'), fields = d.gaps.map((g) => field(g));
    form.noValidate = true;
    form.append(el('h1', '', d.name), el('div', 'holes', ...fields.map((f) => f.row)),
      el('div', 'ends', press('Cancel', 'act', () => act('cancel')), el('button', 'act main', d.go || 'Insert', el('kbd', '', 'Enter'))));
    form.onsubmit = (e) => { e.preventDefault(); act('done', Object.fromEntries(fields.map((f) => [f.key, f.input.value]))); };
    form.onkeydown = (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'TEXTAREA' && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
      if (e.key === 'Tab') { // round and round within the card: there is nothing outside it
        const all = [...form.querySelectorAll('input, textarea, select, button')], i = all.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0).focus(); }
      }
    };
    now.fields = fields;
    return [form];
  },
};
const HINT = { person: 'a name', date: 'such as “in two weeks”', amount: 'such as 1,250', text: '' };
function field(g) {
  const long = g.kind === 'text' && g.long, input = g.kind === 'choice' ? el('select') : el(long ? 'textarea' : 'input');
  if (g.kind === 'choice') input.append(...(g.value ? [] : [el('option', '', '')]), ...g.options.map((o) => el('option', '', o)));
  else { input.placeholder = HINT[g.kind] || ''; input.spellcheck = false; input.autocomplete = 'off'; }
  input.value = g.value || '';
  const from = el('em', '', g.from || ''), bad = el('small', '', ''), row = el('label', '', el('span', '', g.name, from), input, bad);
  input.oninput = () => { from.textContent = ''; row.classList.remove('bad'); bad.textContent = ''; };
  return { key: g.key, input, row, bad };
}

api.on('settings', (s) => s.accent && applyTheme(s.accent, s.look));
api.on('signs:card', (d) => {
  if (!d) return gone();
  if (d.again && now?.id === d.id && d.kind === 'gaps') { // what is wrong with what they wrote
    for (const f of now.fields) { const w = d.wrong?.[f.key]; f.row.classList.toggle('bad', !!w); f.bad.textContent = w || ''; }
    now.fields.find((f) => d.wrong?.[f.key])?.input.focus();
    say(Object.values(d.wrong || {}).join('. '));
    return void requestAnimationFrame(tell);
  }
  now = d;
  card.inert = false;
  card.getAnimations?.().forEach((a) => a.cancel()); // the one before may still be fading
  if (!card.hidden) (card.hidden = true), void card.offsetWidth; // so that this one comes in as well
  card.className = `${d.kind}${['list', 'gaps', 'hold', 'offer'].includes(d.kind) ? ' wide' : ''}`;
  card.setAttribute('role', d.kind === 'hold' ? 'alertdialog' : 'group');
  card.setAttribute('aria-label', ['hold', 'offer'].includes(d.kind) ? d.title : d.kind === 'gaps' ? d.name : 'Bob’s corrections');
  card.replaceChildren(...KINDS[d.kind](d));
  card.hidden = false;
  tell();
  if (d.kind === 'gaps') requestAnimationFrame(() => { const f = now?.fields?.find((x) => !x.input.value) || now?.fields?.[0]; f?.input.focus(); f?.input.select?.(); });
  if (['hold', 'offer'].includes(d.kind)) say(`${d.title}. ${d.words || ''}`);
});
/** What is on it can't be pressed any more, and for a moment it is still seen. */
async function gone() {
  now = null;
  if (card.hidden) return;
  card.inert = true;
  const { opacity } = getComputedStyle(card);
  await play(card, [{ opacity }, { opacity: 0 }], { time: 110, curve: 'linear' });
  if (!now) (card.hidden = true), card.replaceChildren();
}
function tell() {
  if (!now) return;
  const b = card.getBoundingClientRect();
  api.send('signs:cardsize', { id: now.id, width: Math.ceil(b.width) + 2 * PAD, height: Math.ceil(b.height) + 2 * PAD });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && now) act(now.kind === 'hold' ? 'back' : now.kind === 'gaps' ? 'cancel' : 'close'); });
document.fonts?.ready.then(() => now && tell());
api.send('signs:cardready');
