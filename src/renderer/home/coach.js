// "Cost": first what he costs, in one sentence, then what was dearest in their own words, and one choice of three for how
// he works, with what this week would have come to. The limits stand below. The main process checks every change.
const LEVEL = {
  best: ['Best', 'I answer right away and think before anything hard. My natural voice.'],
  balanced: ['Balanced', 'Good for every day. I only pay for speed where it’s needed.'],
  cheapest: ['Cheapest', 'A smaller model for simple things, the Windows voice, and no live conversation. A little slower.'],
};
const NAME = { think: 'Thinking and looking', speak: 'Speaking', listen: 'Listening', call: 'Natural conversation', search: 'Web searches', picture: 'Pictures', other: 'Everything else' };
const KEPT = { voice: 'my natural voice', conversation: 'natural conversation', listening: 'live words' };

/** A small sum the way one says it. */
export function cents(usd) {
  const c = usd * 100;
  if (!(c > 0)) return '0 cents';
  if (c < 0.1) return 'under 0.1 cents';
  if (c < 99.5) {
    const n = Number(c < 9.95 ? c.toFixed(1) : c.toFixed(0));
    return `${n} cent${n === 1 ? '' : 's'}`;
  }
  return `$${usd.toFixed(2)}`;
}
const round = (usd) => cents(usd >= 0.1 && usd < 1 ? Math.round(usd * 20) / 20 : usd); // an estimate is not given to the cent
const dollars = (n) => `${Number(n.toFixed(2))} dollar${n === 1 ? '' : 's'}`;
const noon = (day) => new Date(`${day}T12:00:00`);
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

/** What is not there yet, right after the start, counts as nothing. */
const NONE = { days: [], week: [], dearest: [], kept: [], sums: {}, spent: 0, soFar: 0, rate: 0, level: 'balanced', usual: 'balanced', price: null };

export async function mount(el, { ui, call, go, on }) {
  const { h, head, button, section, card, row, columns, bars, note, field, fields, input, input: Input, toast, link, ICONS, icon } = ui;
  let view = { ...NONE, ...(await call('view')) }, left = false, only = !!view.today, turn = 0, stamp = new Date().toDateString();
  const said = h('p', { class: 'co-said', role: 'status' }, view.report || ''), first = h('div'), dear = h('div'), way = h('div'), sums = h('div');
  el.classList.add('cost-page');
  el.append(head('Cost', 'What I cost you, and how to pay less.'), said, first, dear, way, sums,
    note('I count this on your PC, from OpenAI’s price list. The exact bill is in your OpenAI account.', 'cost'));

  function summary() {
    const limit = view.sums.easyAfter, some = view.soFar > 0, week = view.days.reduce((n, d) => n + d.usd, 0);
    const line = !some ? 'Nothing yet this month' : `${view.spent > 0 ? cents(view.spent) : 'Nothing'} today, about ${round(Math.max(view.rate, view.soFar))} this month at this rate`;
    const small = view.easy ? `You passed ${dollars(limit)} today, so I go the cheapest way until midnight.`
      : !limit ? 'You have set no limit for a day.' : `Your limit is ${dollars(limit)} a day. After that I go the cheapest way until midnight.`;
    first.replaceChildren(card(h('div', { class: 'co-first' }, h('div', {}, h('p', { class: 'co-line' }, line, '.'), h('p', { class: 'co-small' }, small)),
      week > 0 && h('div', { class: 'co-week' }, columns('The last seven days', view.days.map(({ day, usd }) => ({
        value: usd, text: cents(usd).replace(/ cents?$/, '¢'), name: noon(day).toLocaleDateString('en', { weekday: 'short' }), long: noon(day).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' }),
      })))))));
  }
  function dearest() {
    const rows = view.week.map(({ kind, usd }) => ({ kind, usd })), whole = rows.reduce((n, r) => n + r.usd, 0);
    dear.replaceChildren(...[
      view.dearest.length && section('What cost the most this week', {}, card(...view.dearest.map(({ text, usd, at }) => row({
        title: text, sub: new Date(at).toLocaleDateString('en', { weekday: 'long' }), acts: [h('b', { class: 'co-price' }, cents(usd))],
      })))),
      rows.length && h('details', { class: 'co-more' }, h('summary', {}, 'What the money of this week went on'), card(h('div', { class: 'co-kinds' }, bars(rows.map(({ kind, usd }) => ({ name: NAME[kind] || NAME.other, share: usd / whole, value: usd, text: cents(usd) })))))),
      !view.soFar && !rows.length && note('A simple request costs less than a cent. What I can do on this PC, like opening programs, is free.', 'tip'),
    ].filter(Boolean));
  }
  const save = async (name, data, then) => {
    turn++; // what was read before this press is out of date
    try {
      const got = await call(name, data);
      if (left) return;
      view = got;
      show();
      then?.();
    } catch (e) {
      if (!left) toast(e.message), show();
    }
  };
  // Made once, like the boxes for the sums: who stands on it with the keyboard is still there after a choice.
  const box = h('input', { type: 'checkbox', onchange: (e) => {
    only = e.target.checked;
    // Taken away while a step for today is on, it goes on for good; that is what the words say.
    if (!only && view.today) save('level', { level: view.today, only: false });
    else if (only && !view.today) said.textContent = '';
  } });
  const tick = h('label', { class: 'co-only' }, box, h('span', {}, 'Only for today'));
  function choice() {
    const focus = document.activeElement?.dataset?.level, ticked = document.activeElement === box;
    const one = (level) => {
      const [title, text] = LEVEL[level], here = view.level === level;
      const pick = () => save('level', { level, only }, () => (said.textContent = ''));
      const b = h('button', { class: 'co-level', type: 'button', role: 'radio', 'aria-checked': String(here), 'data-level': level, tabindex: here ? '0' : '-1', onclick: () => (here && !(level === 'cheapest' && view.kept.length) && !(level === 'best' && view.careful) ? null : pick()) },
        h('span', { class: 'co-dot', 'aria-hidden': 'true' }), h('b', {}, title), h('span', {}, text),
        h('em', {}, view.price ? view.price.plain === level ? `This week: ${cents(view.price[level])}` : `This week it would have been about ${round(view.price[level])}${view.price.mute && level !== 'cheapest' ? ', and my voice on top' : ''}` : { best: 'Nearly twice as much for thinking', balanced: 'About 20 cents on a busy day', cheapest: 'About a third less for thinking, and no voice to pay' }[level]));
      return b;
    };
    const all = Object.keys(LEVEL).map(one);
    const group = h('div', { class: 'co-levels', role: 'radiogroup', 'aria-label': 'How I work', onkeydown: (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = all.indexOf(document.activeElement);
      if (!step || i < 0) return;
      e.preventDefault();
      all[(i + step + 3) % 3].focus();
      all[(i + step + 3) % 3].click();
    } }, all);
    box.checked = only;
    const until = view.today && h('p', { class: 'co-small' }, `${LEVEL[view.today][0]} until midnight, then ${LEVEL[view.usual][0]} again. `, link('Back to it now', () => { only = false; save('level', { level: '', only: true }); }));
    way.replaceChildren(section('How I work', {}, group, h('div', { class: 'co-under' }, tick, until),
      view.kept.length > 0 && note(`You kept ${list(view.kept.map((k) => KEPT[k]))}. Press Cheapest again to leave that out too.`, 'tip'),
      view.careful && note('You have “Careful” from an earlier version: I think before every step. It stays until you choose. Press Best for quicker answers.', 'tip')));
    if (focus) all.find((b) => b.dataset.level === focus)?.focus({ preventScroll: true });
    if (ticked) box.focus({ preventScroll: true });
  }
  const boxes = new Map();
  function limits() {
    if (boxes.size && boxes.has('talkLimit') === !!view.natural) {
      for (const [key, box] of boxes) if (box !== document.activeElement) box.value = String(view.sums[key]); // not while they write
      return;
    }
    boxes.clear();
    const sum = (key, label, help) => {
      const box = h('input', { class: 'input', inputmode: 'decimal', value: String(view.sums[key]), autocomplete: 'off', maxlength: 7 });
      const f = field(label, h('span', { class: 'co-sum' }, box, h('span', { 'aria-hidden': 'true' }, 'dollars')), help);
      box.setAttribute('aria-label', `${label}, in dollars`);
      const keep = async () => {
        const text = box.value.trim().replace(/^\$/, '').replace(',', '.'), usd = text === '' ? NaN : Number(text);
        if (usd === view.sums[key]) return f.wrong('');
        try {
          if (!Number.isFinite(usd)) throw Error('A number, please, for example 5.');
          turn++;
          view = await call('sum', { key, usd });
          if (left) return;
          f.wrong('');
          box.value = String(view.sums[key]);
          summary();
        } catch (e) { if (!left) f.wrong(e.message); }
      };
      box.addEventListener('change', keep);
      box.addEventListener('keydown', (e) => e.key === 'Enter' && keep());
      boxes.set(key, box);
      return f;
    };
    sums.replaceChildren(section('Limits', {}, card(fields(...[
      sum('easyAfter', 'In a day', 'After that I go the cheapest way until midnight. 0 for no limit.'),
      sum('budget', 'In one go', 'Then I stop and ask you first.'),
      view.natural && sum('talkLimit', 'Natural conversation, in a day', 'After that we talk in turns.'),
    ].filter(Boolean)))));
  }
  function show() { summary(); dearest(); choice(); limits(); }
  async function update() {
    if (left) return;
    const mine = turn;
    try {
      const got = await call('view');
      if (left || mine !== turn) return;
      view = got;
      if (view.report) said.textContent = view.report;
      only = !!view.today || only;
      const open = dear.querySelector('details')?.open;
      show();
      if (open) dear.querySelector('details')?.setAttribute('open', '');
    } catch {} // the figures from before stay, and the next receipt tries again
  }
  on(update);
  // What is spent tells itself. Only a new day does not, and is looked for when they come back to the window.
  const again = () => { if (!document.hidden && stamp !== new Date().toDateString()) { stamp = new Date().toDateString(); only = false; update(); } };
  document.addEventListener('visibilitychange', again);
  window.addEventListener('focus', again);
  show();
  return () => { left = true; document.removeEventListener('visibilitychange', again); window.removeEventListener('focus', again); };
}
