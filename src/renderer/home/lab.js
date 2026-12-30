// Discover: one topic is one living picture. One goes into it, moves what matters and sees at once what follows, in the picture
// and in a chart; small tasks lead to what there is to find, and a map leads on to the neighbours. What a topic tells comes
// from src/main/lab, how it looks from ../lab/topics; ../lab/stage.js draws it.
import { ICONS } from '../icons.js';
import { onEase, ease } from '../ease.js';
import { knob, nearest } from '../knobs.js';
import { styled } from './learn.js';
import { Stage, W, ruler, still } from '../lab/stage.js';
import { Chart } from '../lab/chart.js';
import { said, work } from '../lab/sum.js';
import { ideas, whole } from '../lab/ideas.js';

await styled('knobs.css');
await styled('home/lab.css');

const painters = new Map(); // by topic
/** How a topic looks and what it reckons. One that was made has no file of its own. */
function painterOf(topic) {
  if (!painters.has(topic.id)) painters.set(topic.id, topic.own ? import(`../lab/topics/${topic.id}.js`) : import('../lab/made.js').then((m) => m.painter(topic)));
  return painters.get(topic.id).catch((e) => { painters.delete(topic.id); throw e; }); // the next visit may try again
}
const looks = () => ({ dark: document.documentElement.dataset.look !== 'light', text: ease().text || 1, strong: document.documentElement.dataset.contrast === 'high', font: getComputedStyle(document.body).fontFamily || 'Onest, sans-serif' });
const startOf = (topic) => Object.fromEntries(topic.vars.map((v) => [v.id, v.options ? Number(v.start) || 0 : 'on' in v ? Number(!!v.on) : v.start]));
const layersOf = (topic) => Object.fromEntries((topic.layers || []).map((l) => [l.id, !!l.on]));
const covers = new Map(); // finished ones, by topic and look
/** The cover: the picture itself, as it stands at the start. */
async function coverOf(topic, canvas, w, h) {
  const look = looks(), dpr = Math.min(2, devicePixelRatio || 1), key = `${topic.id} ${topic.rev || 0} ${look.dark} ${w}x${h}`;
  if (!covers.has(key)) {
    const paint = await painterOf(topic), c = document.createElement('canvas'), { cover = {} } = paint, v = { ...startOf(topic), ...cover.v }, t = cover.t ?? 0;
    still(topic, paint, c, { place: cover.place, frame: cover.frame, m: paint.sim(v).at(t), s: { v, t, show: { ...layersOf(topic), ...cover.show } }, look, w, h, dpr });
    covers.set(key, c);
  }
  const from = covers.get(key);
  Object.assign(canvas, { width: from.width, height: from.height });
  canvas.getContext('2d').drawImage(from, 0, 0);
}
/** Covers are drawn one after the other, so that the page answers meanwhile. */
let line = Promise.resolve();
const drawCover = (topic, canvas, w, h) => { line = line.then(() => new Promise((r) => setTimeout(r, 4))).then(() => canvas.isConnected && coverOf(topic, canvas, w, h)).catch((e) => console.error(e)); };

export async function mount(el, { call, on, ui, go, open: first, detail }) {
  const { h, button } = ui, sign = (name) => ui.icon(...ICONS[name]);
  const icon = (name, label, onclick, cls = '') => h('button', { class: `icon-btn ${cls}`.trim(), 'aria-label': label, title: label, onclick }, sign(name));
  let state = await call('view'), now = null, map = false, words = '', gone = false, asked = 0; // now: the topic that is open; gone: the page was left
  const attempt = async (fn) => { try { return (await fn()) ?? true; } catch (e) { ui.toast(e.message); return false; } };
  const cards = () => [...state.topics, ...state.made];

  // --- all of them -----------------------------------------------------------------------------------
  function shelf() {
    asked++;
    now?.end();
    now = null;
    if (gone) return;
    const want = h('input', { class: 'input', type: 'text', placeholder: 'What would you like to look into?', 'aria-label': 'What would you like to look into?', value: words, oninput: () => ((words = want.value), sift()), onkeydown: (e) => e.key === 'Enter' && ask() });
    const does = button('Open', () => ask(), 'main'), note = h('p', { class: 'note' }), box = h('div', { class: 'lab-all' });
    const hits = () => { const s = words.trim().toLowerCase(); return s.length < 2 ? cards() : cards().filter((c) => `${c.title} ${c.words} ${c.subject}`.toLowerCase().includes(s)); };
    const making = () => state.making && h('div', { class: 'lab-making', role: 'status' }, h('i', { class: 'spin', 'aria-hidden': 'true' }), h('span', {}, `I’m building a picture for “${state.making.name}”. It opens by itself.`), button('Stop', () => attempt(() => call('stop')), 'quiet'));
    async function ask() {
      const s = words.trim();
      if (s.length < 2) return want.focus();
      const got = await attempt(() => call('ask', s));
      if (got?.id) (words = ''), open(got.id);
    }
    const card = (c) => {
      const canvas = h('canvas', { 'aria-hidden': 'true' }), sofar = c.tries ? `${c.done} of ${c.tries} found` : '';
      const b = h('button', { class: 'lab-card', onclick: () => open(c.id) }, canvas, h('span', { class: 'lab-card-text' }, h('small', {}, c.subject), h('b', {}, c.title), h('span', {}, c.idea)), c.seen ? h('span', { class: 'lab-so-far' }, c.taught || (c.done >= c.tries && c.tries) ? sign('check') : null, c.taught ? `Learned, ${sofar}` : sofar) : null);
      drawCover(c, canvas, 340, 190);
      return c.own ? b : h('div', { class: 'lab-mine' }, b, icon('bin', `Delete ${c.title}`, () => attempt(async () => { await call('remove', c.id); ui.toast(`“${c.title}” is deleted.`, ['Undo', () => attempt(() => call('undo'))]); })));
    };
    function sift() {
      const list = hits(), mine = list.filter((c) => !c.own), own = list.filter((c) => c.own), last = !words.trim() && cards().filter((c) => c.seen).sort((a, b) => b.seen - a.seen)[0];
      const none = words.trim().length > 1 && !list.length;
      does.textContent = none ? 'Make it' : 'Open';
      note.textContent = none ? (state.hasKey ? 'There is no picture for that yet. I can build one: your words go to OpenAI once, and it takes about a minute.' : 'There is no picture for that yet. To build one I need your OpenAI key, see Settings.') : '';
      note.hidden = !none;
      box.replaceChildren(...[making(),
        last && h('button', { class: 'lab-on', onclick: () => open(last.id) }, h('span', {}, h('small', {}, 'Go on where you were'), h('b', {}, last.title)), h('span', { class: 'lab-dots', role: 'img', 'aria-label': `${last.done} of ${last.tries} found` }, ...Array.from({ length: last.tries }, (_, i) => h('i', { class: i < last.done ? 'on' : '' }))), sign('next')),
        mine.length && h('section', { class: 'lab-part' }, h('h2', {}, 'Made for you'), h('div', { class: 'lab-shelf' }, ...mine.map(card))),
        own.length && h('section', { class: 'lab-part' }, mine.length ? h('h2', {}, 'From me') : null, h('div', { class: 'lab-shelf' }, ...own.map(card)))].filter(Boolean));
    }
    const views = ui.seg('How to show them', [[false, 'Pictures'], [true, 'Map of ideas']], map, (v) => ((map = v), show()));
    function show() {
      if (map) (box.replaceChildren(whole({ h, topics: cards(), open, cover: drawCover, look: looks() }))), (note.hidden = true);
      else sift();
    }
    el.replaceChildren(ui.head('Discover', 'Pictures you can go into. Move something and see what follows, or press “Teach me”.'), h('form', { class: 'lab-ask', onsubmit: (e) => e.preventDefault() }, sign('search'), want, does), note, h('div', { class: 'lab-how' }, views), box);
    show();
    shelf.again = () => (map ? null : sift());
  }

  // --- one of them --------------------------------------------------------------------------------------
  async function open(id, act) {
    if (now?.topic.id === id) return act && now.act(act);
    const mine = ++asked, late = () => gone || mine !== asked; // something else is wanted by now, or nobody is here any more
    const topic = await attempt(() => call('topic', id));
    if (late()) return;
    if (!topic?.id) return shelf();
    let paint;
    try {
      paint = await painterOf(topic);
    } catch (e) {
      console.error(e);
      if (late()) return;
      ui.toast('That picture could not be opened.');
      return now ? null : shelf();
    }
    if (late()) return;
    now?.end();
    now = view(topic, paint);
    detail({ title: topic.title, key: topic.id, close: () => shelf(), open: () => open(topic.id) });
    if (act) now.act(act);
  }

  function view(topic, paint) {
    let v = { ...startOf(topic), ...topic.kept?.v }, t = topic.time?.start ?? 0, playing = false, rate = 1, alive = true, before = 0, touched = false, sim = null, m = null, told = 0;
    const show = layersOf(topic), done = new Set(topic.kept?.tries || []), knew = new Set(topic.kept?.noticed || []), been = new Set();
    const calm = () => ui.calm(), time = topic.time, names = { ...Object.fromEntries(topic.vars.map((x) => [x.id, x])), ...topic.out };
    const env = () => ({ ...v, ...m?.out, t });
    const reckon = () => { sim = paint.sim(v); m = sim.at(t); };
    reckon();

    // The picture, with what stands on it
    const stage = new Stage({ topic, paint, look: looks(), calm, v: () => v, onpick: picked, onplace: placed, ondrag: (id, value) => set(id, value), onmove: moved });
    stage.show = show;
    stage.canvas.setAttribute('aria-label', `${topic.title}. ${topic.idea} Arrow keys move, plus and minus go closer, Enter goes in, Backspace comes out.`);
    const crumbs = h('nav', { class: 'lab-crumbs', 'aria-label': 'Where you are' }), card = h('div', { class: 'lab-part-card', role: 'group', hidden: true }), scale = h('div', { class: 'lab-scale', hidden: true }, h('i', {}), h('span', {})), little = h('canvas', { class: 'lab-map', 'aria-hidden': 'true', hidden: true });
    const chips = (topic.layers || []).map((l) => {
      const b = h('button', { class: 'lab-chip', 'aria-pressed': String(show[l.id]), title: l.say, onclick: () => layer(l.id, !show[l.id]) }, h('i', {}), l.name);
      b.dataset.id = l.id;
      return b;
    });
    const large = icon('open', 'Larger', () => grow());
    stage.el.append(h('div', { class: 'lab-top' }, crumbs, h('span', { class: 'grow' }), ...chips), h('div', { class: 'lab-zoom', role: 'group', 'aria-label': 'Closer and further' }, icon('plus', 'Closer', () => stage.zoom(1.6, undefined, true)), icon('minus', 'Further away', () => stage.zoom(1 / 1.6, undefined, true)), icon('whole', 'All of it', () => (stage.pick(null), stage.fly(stage.root))), large), card, scale, little);

    // What he says while he guides
    const words0 = h('p', { role: 'status' }), told0 = h('div', { class: 'lab-says', hidden: true }), nth = h('span', { class: 'lab-nth' });
    const turnTo = (d) => attempt(() => call('tour', { to: d === null ? null : told0.i + d }));
    const before0 = icon('back', 'Before', () => turnTo(-1)), next0 = button('Next', () => turnTo(1), 'main');
    told0.append(words0, h('div', { class: 'acts' }, nth, before0, next0, icon('close', 'Stop guiding', () => turnTo(null))));
    function says(x) {
      told0.hidden = !x;
      stage.el.classList.toggle('told', !!x);
      if (!x) return room();
      told0.i = x.i;
      words0.textContent = x.text;
      nth.textContent = `${x.i + 1} of ${x.n}`;
      before0.disabled = !x.i;
      next0.textContent = x.i + 1 < x.n ? 'Next' : 'Done';
      room();
    }
    /** The picture moves up, so that the words do not lie on it. */
    function room() {
      const low = told0.hidden ? 10 : told0.offsetHeight + 18;
      if (stage.inset.bottom === low) return;
      stage.inset = { ...stage.inset, bottom: low };
      stage.fly(stage.cur);
    }

    // Time
    const run = icon('play', 'Play', () => play(!playing), 'lab-play'), pace = button('1×', () => faster(), 'quiet'), when = h('output', { class: 'lab-when' });
    pace.title = 'How fast it runs';
    const slide = time && h('input', { type: 'range', class: 'knob-slide', min: '0', max: String(time.span), step: String(time.span / 1000), 'aria-label': time.name || 'Time', oninput: () => (play(false), at(Number(slide.value)), touch()) });
    const bar = time && h('div', { class: 'lab-time' }, run, h('div', { class: 'lab-track' }, slide, time.marks?.length ? h('div', { class: 'lab-marks', 'aria-hidden': 'true' }, ...time.marks.map(([from, name], i, all) => { const to = all[i + 1]?.[0] ?? time.span, x = h('span', { title: name }, name); x.style.left = `${(from / time.span) * 100}%`; x.style.width = `${((to - from) / time.span) * 100}%`; return x; })) : null), when, pace);

    // Handles
    const rows = new Map(), hint = h('p', { class: 'lab-hint' });
    const handles = h('section', { class: 'lab-handles', 'aria-label': 'What you can change' }, h('div', { class: 'lab-title' }, h('h2', {}, 'Change something'), button('Reset', () => reset(), 'quiet')), ...topic.vars.map(row), hint);
    function row(x) {
      const { el: line, put: shows } = knob(h, x, { words: (n) => said(n, x), set: (n) => ((hint.textContent = x.say || ''), set(x.id, n)) });
      shows(v[x.id]);
      rows.set(x.id, shows);
      return line;
    }

    // Charts
    const charts = (topic.charts || []).slice(0, 2).map((spec) => ({ spec, c: new Chart({ h, look: looks(), spec: { name: spec.name, x: spec.x || (spec.of === 'time' ? { unit: time?.unit, name: time?.name } : names[spec.of]), y: spec.y || topic.out[spec.lines?.[0]?.[0]] || {} } }), was: null, data: null }));
    const side = h('aside', { class: 'lab-side' }, handles, h('div', { class: 'lab-charts' }, ...charts.map((x) => x.c.el)));
    const linesOf = (spec, from, to, n, get) => spec.lines.map(([key, hue, dash], i) => { const pts = []; for (let k = 0; k <= n; k++) { const x = from + ((to - from) * k) / n; pts.push([x, get(x)[key]]); } return { name: names[key]?.short || names[key]?.name, hue, dash, pts, fill: spec.fill && i === 0 }; });
    function chart({ spec }) {
      if (spec.of === 'own') return sim.own[spec.id](m);
      if (spec.of === 'time') return { lines: linesOf(spec, 0, time.span, spec.n || 160, (x) => sim.at(x).out), at: t, marks: spec.marks ? time.marks : [], y: spec.y?.from !== undefined ? [spec.y.from, spec.y.to] : null };
      const x = names[spec.of];
      return { lines: linesOf(spec, x.min, x.max, spec.n || 48, (q) => paint.sim({ ...v, [spec.of]: q }).at(t).out), at: v[spec.of], y: spec.y?.from !== undefined ? [spec.y.from, spec.y.to] : null };
    }
    /** @param fresh something else than time has changed */
    function plot(fresh) {
      for (const x of charts) {
        if (fresh || !x.data) (x.data = chart(x)), x.c.set(x.data, x.was);
        else if (x.spec.of === 'time') x.c.move(t);
        else if (x.spec.live) (x.data = chart(x)), x.c.set(x.data, x.was);
        else if (x.spec.of === 'own') x.c.move(sim.own[x.spec.id](m, true).at, sim.own[x.spec.id](m, true).dots);
      }
    }

    // Try this
    let task = Math.max(0, (topic.tries || []).findIndex((_, i) => !done.has(i))), hinted = false;
    const tries = h('section', { class: 'lab-try', 'aria-label': 'Try this' });
    function tasks(fresh = false) {
      const all = topic.tries || [], x = all[task];
      if (!x) return (tries.hidden = true);
      const is = done.has(task), next = all.findIndex((_, i) => !done.has(i)), dots = h('div', { class: 'lab-steps' }, ...all.map((q, i) => h('button', { class: `${done.has(i) ? 'on' : ''}${i === task ? ' here' : ''}`.trim(), 'aria-label': `Task ${i + 1}${done.has(i) ? ', found' : ''}`, 'aria-current': i === task ? 'step' : null, onclick: () => ((task = i), (hinted = false), tasks()) }, done.has(i) ? sign('check') : String(i + 1))));
      tries.className = `lab-try${is ? ' done' : ''}`;
      tries.replaceChildren(h('span', { class: 'mark', 'aria-hidden': 'true' }, sign(is ? 'check' : 'spark')), h('div', { class: 'grow' }, h('b', {}, is ? x.do : `Try this: ${x.do}`), is ? h('p', {}, x.so) : hinted ? h('p', {}, x.hint) : null),
        h('div', { class: 'acts' }, dots, is ? (next >= 0 ? button('Next', () => ((task = next), (hinted = false), tasks()), 'main') : null) : !hinted && x.hint ? button('Hint', () => ((hinted = true), tasks()), 'quiet') : null));
      if (fresh && !calm()) ui.arrive(tries, { y: 6 });
    }
    function judge() {
      const x = topic.tries?.[task];
      if (!x || done.has(task) || !touched) return;
      const ok = (x.when ? work(x.when, env()) > 0 : true) && (x.in ? been.has(x.in) && stage.cur.id === x.in : true) && (x.show ? show[x.show] : true);
      if (!ok) return;
      done.add(task);
      ui.tell(`Found it. ${x.so}`);
      call('done', { id: topic.id, try: task }).catch(() => {});
      tasks(true);
    }

    // The lesson: where the tasks stand else, so that it never lies on the picture. It waits for whoever learns.
    const lesson = h('section', { class: 'lab-lesson', 'aria-label': 'Lesson', hidden: true }), go = (d) => attempt(() => call('lesson', d));
    const NAMES = { step: 'Step', example: 'Example', quiz: 'Question' };
    function learns(x) {
      const was = lesson.x, moved = !was || !x || was.i !== x.i, held = lesson.contains(document.activeElement);
      lesson.x = x;
      lesson.hidden = !x;
      tries.hidden = !!x || !topic.tries?.length;
      teach.textContent = x ? 'Stop the lesson' : 'Teach me';
      teach.prepend(sign(x ? 'close' : 'bulb'));
      teach.classList.toggle('main', !x);
      stage.el.classList.toggle('taught', !!x);
      if (!x) { lesson.replaceChildren(); return void (held && teach.focus()); }
      const nth = {}, way = h('nav', { class: 'lab-way', 'aria-label': 'Steps of the lesson' }, ...x.kinds.map((k, i) => { nth[k] = (nth[k] || 0) + 1; const many = x.kinds.filter((q) => q === k).length > 1, name = `${NAMES[k]}${many ? ` ${nth[k]}` : ''}`; return h('button', { class: i < x.i ? 'was' : '', 'aria-current': i === x.i ? 'step' : null, onclick: () => go({ do: 'to', to: i }) }, k === 'step' ? String(nth[k]) : name, k === 'step' ? h('span', { class: 'sr' }, 'step') : null); }));
      if (x.kinds.filter((k) => k === 'step').length) for (const [i, b] of [...way.children].entries()) if (x.kinds[i] === 'step') b.setAttribute('aria-label', `Step ${b.firstChild.textContent}`);
      const options = x.options && h('div', { class: 'lab-options', role: 'group', 'aria-label': x.text }, ...x.options.map((o, i) => {
        const how = x.right === i ? 'right' : x.wrong.includes(i) ? 'wrong' : '';
        return h('button', { class: how, disabled: x.solved || how === 'wrong', 'aria-label': `${'ABCD'[i]}: ${o}${how ? `, ${how}` : ''}`, onclick: () => go({ do: 'pick', pick: i }) }, h('i', { 'aria-hidden': 'true' }, how ? sign(how === 'right' ? 'check' : 'close') : 'ABCD'[i]), h('span', {}, o));
      }));
      const more = x.solved ? x.why : x.hint, open0 = x.kind === 'quiz' && !x.solved;
      lesson.replaceChildren(h('div', { class: 'lab-lesson-top' }, way, h('span', { class: 'grow' }), x.i ? button('Before', () => go({ do: 'back' }), 'quiet') : null, open0 && x.options ? (x.hint ? button('Show the answer', () => go({ do: 'reveal' }), 'quiet') : x.hints && button('Hint', () => go({ do: 'hint' }), 'quiet')) : null,
        open0 && !x.options ? button('Show the answer', () => go({ do: 'reveal' }), 'main') : button(x.i + 1 < x.n ? 'Next' : 'Done', () => go({ do: 'next' }), open0 ? '' : 'main')),
      h('div', { class: 'lab-lesson-says' }, h('p', { role: 'status', class: x.kind === 'quiz' ? 'ask' : '' }, x.text), x.sum ? h('p', { class: 'lab-sum' }, x.sum) : null), options || '', more ? h('p', { class: `lab-why${x.solved ? ' right' : ''}`, role: 'status' }, more) : '');
      if (held) (lesson.querySelector('.lab-options button:not(:disabled)') || lesson.querySelector('.btn.main') || lesson.querySelector('.btn'))?.focus();
      if (moved && !calm()) ui.arrive(lesson.lastElementChild === lesson.firstChild ? lesson : lesson.querySelector('.lab-lesson-says'), { y: 8 });
      if (!was) lesson.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    }

    // What do you notice?, and how it hangs together
    const notices = (topic.notice || []).map((x, i) => {
      const a = h('p', { class: 'lab-answer', hidden: !knew.has(i) }, x.answer), b = button(knew.has(i) ? 'Hide' : 'Show the answer', () => reveal(i, a.hidden), 'quiet');
      const box = h('div', { class: 'lab-notice' }, h('b', {}, x.ask), a, b);
      return { box, a, b };
    });
    function reveal(i, yes) {
      const x = notices[i];
      if (!x) return;
      x.a.hidden = !yes;
      x.b.textContent = yes ? 'Hide' : 'Show the answer';
      if (yes) knew.add(i), call('done', { id: topic.id, notice: i }).catch(() => {});
    }
    const near = ideas({ h, topic, cards: cards(), open: (id, name) => (id ? open(id) : make(name)), cover: drawCover, look: looks() });
    const below = h('div', { class: 'lab-below' }, notices.length ? h('section', { class: 'lab-part' }, h('h2', {}, 'What do you notice?'), ...notices.map((x) => x.box)) : null, near && h('section', { class: 'lab-part' }, h('h2', {}, 'How it hangs together'), near), topic.simple ? h('p', { class: 'lab-simple' }, h('b', {}, 'What is simplified here: '), topic.simple) : null);
    const make = async (name) => { if (await attempt(() => call('make', name))) ui.toast(`I’m building a picture for “${name}”. It opens by itself.`); };

    const home0 = button('Back to the explanation', () => attempt(() => call('back')), 'quiet');
    home0.prepend(sign('back'));
    home0.hidden = !topic.from;
    const guide = button('Guide me', () => attempt(() => call('guide', { id: topic.id })));
    guide.prepend(sign('speak'));
    const teach = button('Teach me', () => attempt(() => (lesson.x ? call('lesson', { do: 'stop' }) : call('teach', { id: topic.id }))), 'main');
    teach.prepend(sign('bulb'));
    teach.hidden = !topic.lesson;
    const main = h('div', { class: 'lab-main' }, h('div', { class: 'lab-view' }, h('div', { class: 'lab-frame' }, stage.el, told0), bar, lesson, tries), side);
    const listen = paint.voice && listener(); // a sound one can hear
    const root = h('div', { class: `lab hue-${topic.hue || 'blue'}` }, main, below);
    el.replaceChildren(ui.head(topic.title, topic.idea, ui.acts({ main: teach, other: [home0, listen, topic.tour?.length ? guide : null] })), root);

    // --- what can be heard: pure tones, quiet, as long as the button is down ---
    let hush = null, tones = null;
    function listener() {
      const b = button('Listen', () => (hush ? hush() : sound()), 'quiet');
      b.prepend(sign('speak'));
      b.setAttribute('aria-pressed', 'false');
      function sound() {
        const ac = new AudioContext(), all = ac.createGain(), voices = [];
        all.gain.value = 0;
        all.gain.setTargetAtTime(0.16, ac.currentTime, 0.04);
        all.connect(ac.destination);
        tones = () => {
          const wanted = paint.voice(m).slice(0, 16);
          // What sounded for a tone that is no longer there would go on beside the others.
          for (const { o, e } of voices.splice(wanted.length)) e.gain.setTargetAtTime(0, ac.currentTime, 0.03), o.stop(ac.currentTime + 0.3);
          wanted.forEach(([f, g], i) => {
            const x = (voices[i] ||= (() => { const o = ac.createOscillator(), e = ac.createGain(); e.gain.value = 0; o.connect(e).connect(all); o.start(); return { o, e }; })());
            x.o.frequency.setTargetAtTime(Math.max(20, Math.min(16000, f)), ac.currentTime, 0.02);
            x.e.gain.setTargetAtTime(Math.max(0, Math.min(1, g)), ac.currentTime, 0.03);
          });
        };
        tones();
        b.setAttribute('aria-pressed', 'true');
        b.lastChild.textContent = 'Stop the sound';
        const over = setTimeout(() => hush?.(), 20000);
        hush = () => { clearTimeout(over); hush = tones = null; b.setAttribute('aria-pressed', 'false'); b.lastChild.textContent = 'Listen'; all.gain.setTargetAtTime(0, ac.currentTime, 0.04); setTimeout(() => ac.close(), 260); };
      }
      return b;
    }

    // --- what changes it ---
    let still0 = 0;
    const glides = new Map(); // what is on its way, by handle: a step may move several at once
    function touch() { touched = true; stage.dirty = true; report(); }
    /** @param slowly it goes there, so that one sees it change  @param keep the time is set by whoever asks */
    function set(id, value, { slowly = false, keep = false } = {}) {
      const x = topic.vars.find((q) => q.id === id);
      if (!x || !Number.isFinite(value)) return;
      const to = x.options ? Math.max(0, Math.min(x.options.length - 1, Math.round(value))) : 'on' in x ? Number(!!value) : nearest(x, value);
      if (slowly && !x.options && !('on' in x) && !calm()) return void (to === v[id] ? glides.delete(id) : glides.set(id, { x, from: v[id], to, keep, start: performance.now() }));
      glides.delete(id);
      put(x, to, keep);
    }
    function put(x, to, keep = false) {
      if (to === v[x.id]) return;
      const at0 = performance.now();
      if (at0 - still0 > 900) for (const c of charts) c.was = c.spec.of !== x.id && !c.data?.bars && !c.spec.live ? c.data?.lines : null;
      still0 = at0;
      v = { ...v, [x.id]: to };
      rows.get(x.id)(to);
      reckon();
      tones?.();
      if (time && x.restart && !keep && !calm()) at(0), play(true);
      plot(true);
      touch();
    }
    function at(to) { t = time ? Math.max(0, Math.min(time.span, to)) : 0; m = sim.at(t); stage.dirty = true; clock(); }
    function clock() {
      if (!time) return;
      if (document.activeElement !== slide || playing) slide.value = String(t);
      slide.style.setProperty('--at', `${(t / time.span) * 100}%`);
      const mark = time.marks?.findLast(([from]) => t >= from - 1e-9)?.[1], words = paint.when?.(t, v) || `${said(t, { unit: time.unit, digits: time.digits })}`;
      if (when.textContent !== words) when.textContent = words, slide.setAttribute('aria-valuetext', `${words}${mark ? `, ${mark}` : ''}`);
      if (bar.lit !== mark && time.marks) (bar.lit = mark), [...bar.querySelectorAll('.lab-marks span')].forEach((s) => s.classList.toggle('on', s.textContent === mark));
    }
    function play(yes) {
      if (!time || yes === playing) return;
      if (yes && !time.loop && t >= time.span - 1e-9) at(0);
      playing = yes;
      run.replaceChildren(sign(yes ? 'pause' : 'play'));
      run.setAttribute('aria-label', yes ? 'Pause' : 'Play');
      run.title = yes ? 'Pause' : 'Play';
      report();
    }
    const PACES = [0.25, 0.5, 1, 2, 4];
    function faster(to) { rate = to ?? PACES[(PACES.indexOf(rate) + 1) % PACES.length]; pace.textContent = `${{ 0.25: '¼', 0.5: '½' }[rate] || rate}×`; pace.setAttribute('aria-label', `Speed ${pace.textContent}`); }
    function layer(id, yes) {
      if (!(id in show)) return;
      show[id] = yes;
      chips.find((c) => c.dataset.id === id)?.setAttribute('aria-pressed', String(yes));
      touch();
    }
    function reset() { const was = startOf(topic); glides.clear(); for (const x of topic.vars) put(x, was[x.id]); at(topic.time?.start ?? 0); plot(true); }
    let grown = false, back = null;
    function grow(yes = !grown) {
      if (yes === grown) return;
      grown = yes;
      large.setAttribute('aria-label', yes ? 'Smaller' : 'Larger');
      large.title = yes ? 'Smaller (Esc)' : 'Larger';
      if (yes) (back = main.nextSibling), document.body.append((root.over = h('div', { class: `lab lab-over hue-${topic.hue || 'blue'}`, role: 'dialog', 'aria-label': topic.title }, main)));
      else root.insertBefore(main, back), root.over.remove();
      large.focus();
      stage.size();
      stage.fly(stage.cur, { quick: true });
      plot(true);
    }
    const keys = (e) => {
      if (!now || now.topic !== topic || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input[type=text], input[type=search], textarea, dialog, [role=menu]')) return;
      if (e.key === 'Escape' && (grown || stage.picked || stage.cur.up)) {
        e.preventDefault();
        e.stopPropagation();
        if (stage.picked) stage.pick(null); else if (stage.cur.up) stage.out(); else grow(false);
      }
      if (e.key === ' ' && time && (e.target === stage.canvas || e.target === document.body)) e.preventDefault(), play(!playing);
    };
    addEventListener('keydown', keys, true);

    // --- what it answers with ---
    function picked(part) {
      card.hidden = !part;
      if (part) {
        const p = stage.cur.parts.find((q) => q.id === part.id) || part;
        card.setAttribute('aria-label', p.name);
        card.replaceChildren(h('b', {}, p.name), p.out ? (card.value = h('output', {}, said(m.out[p.out], topic.out[p.out]))) : ((card.value = null), ''), h('p', {}, [p.what, p.does].filter(Boolean).join(' ')),
          h('div', { class: 'acts' }, p.inside ? button('Go inside', () => stage.enter(p.inside), 'main') : null, h('button', { class: 'btn quiet', onclick: () => attempt(() => call('more', { id: topic.id, place: stage.cur.id, part: p.id })) }, 'Tell me more'), icon('close', 'Close', () => stage.pick(null))));
        card.out = p.out;
      }
      touch();
    }
    function placed(place) {
      been.add(place.id);
      const way = [];
      for (let p = place; p; p = p.up) way.unshift(p);
      crumbs.replaceChildren(...way.flatMap((p, i) => [i ? h('i', { 'aria-hidden': 'true' }, '›') : null, h('button', { 'aria-current': p === place ? 'location' : null, onclick: () => (stage.pick(null), stage.fly(p)) }, p.name)]).filter(Boolean));
      stage.values((id) => said(m.out[id], topic.out[id]));
      touch();
    }
    let mapped = 0, cornered = '';
    /** Where the buttons and the small map stand no name is written. */
    function corners() {
      const sig = `${stage.w} ${stage.h} ${little.hidden} ${told0.hidden || told0.i} ${stage.cur.id} ${stage.look.text}`;
      if (sig === cornered) return;
      cornered = sig;
      const o = stage.el.getBoundingClientRect();
      stage.keep = [...stage.el.querySelectorAll('.lab-crumbs, .lab-chip, .lab-zoom, .lab-map:not([hidden]), .lab-scale:not([hidden])')].map((x) => x.getBoundingClientRect()).concat(told0.hidden ? [] : [told0.getBoundingClientRect()]).filter((r) => r.width).map((r) => ({ x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height }));
      stage.dirty = true;
    }
    function moved() {
      const place = stage.cur, r = ruler(place.size, W * stage.cam.z, Math.min(130, stage.w * 0.2));
      scale.hidden = !r;
      if (r) (scale.firstChild.style.width = `${r.px}px`), scale.lastChild.textContent !== r.words && (scale.lastChild.textContent = r.words);
      const z = stage.cam.z / (stage.fit().z * stage.lay().k), at0 = performance.now(), deep = place.up || z > 1.35;
      little.hidden = !deep || stage.w < 520;
      corners();
      if (!little.hidden && (at0 - mapped > 420 || little.of !== place)) {
        mapped = at0;
        little.of = place;
        const over = place.up && z < 1.5 ? place.up : place, lay = stage.lay(over), c = stage.abs;
        still(topic, paint, little, { place: over.id, m, s: { v, t, show }, look: { ...looks() }, w: 148, h: 84, dpr: Math.min(2, devicePixelRatio || 1) });
        const g = little.getContext('2d'), k = 148 / W, cx = ((c.x - lay.x) / lay.k) * k, cy = ((c.y - lay.y) / lay.k) * k, vw = Math.max(7, (stage.w / c.z / lay.k) * k), vh = Math.max(7, (stage.h / c.z / lay.k) * k);
        g.setTransform(Math.min(2, devicePixelRatio || 1), 0, 0, Math.min(2, devicePixelRatio || 1), 0, 0);
        g.beginPath(); g.roundRect(cx - vw / 2, cy - vh / 2, vw, vh, 2); g.lineWidth = 3.5; g.strokeStyle = 'rgba(5,6,11,.6)'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffcf6e'; g.stroke();
      }
    }
    let due = null;
    /** Bob knows what they are looking at, so that he can answer about it. */
    function report() {
      due ||= setTimeout(() => { due = null; if (alive) call('here', { id: topic.id, place: stage.cur.id, part: stage.picked?.id || '', v, t, out: m.out, show, playing, task, large: grown }).catch(() => {}); }, 180);
    }

    // --- the clockwork ---
    let last = performance.now(), sent = 0, there = false; // there: it has stood on the page, which comes a moment after it was made
    const pace0 = (time?.rate || 1);
    function tick(at0) {
      if (!alive) return;
      if (el.isConnected) there = true;
      else if (there && !root.isConnected && !grown) return void end();
      requestAnimationFrame(tick);
      const dt = Math.max(0, Math.min(0.05, (at0 - last) / 1000));
      const moves = playing || paint.lives || (!time && !!stage.picked); // whatever stands still is not drawn again
      if (moves) stage.keepUp(at0 - last);
      last = at0;
      for (const g of glides.values()) {
        const q = Math.min(1, (at0 - g.start) / 700), e = 1 - (1 - q) ** 3, { x, from, to } = g, n = x.log ? from * (to / from) ** e : from + (to - from) * e;
        put(x, q >= 1 ? to : n, g.keep);
        if (q >= 1 && glides.get(x.id) === g) glides.delete(x.id);
      }
      if (playing && !stage.held) {
        let next = t + dt * pace0 * rate * (paint.pace?.(v) ?? 1);
        if (next >= time.span) time.loop ? (next %= time.span) : ((next = time.span), play(false));
        at(next);
      }
      const drew = stage.frame({ m, v, t, moving: moves }, dt * rate);
      if (drew && at0 - told > 110) {
        told = at0;
        if (playing) plot(false);
        else plot(charts.some((c) => !c.data));
        stage.values((id) => said(m.out[id], topic.out[id]));
        if (card.value) card.value.textContent = said(m.out[card.out], topic.out[card.out]);
        judge();
      }
      if (playing && at0 - sent > 2500) (sent = at0), report();
    }
    const watch = new ResizeObserver(() => { stage.size(); charts.forEach((c) => c.c.draw()); });
    watch.observe(stage.el);
    charts.forEach((c) => watch.observe(c.c.el));
    const dress = () => { const look = looks(); stage.dress(look); charts.forEach((c) => c.c.dress(look)); stage.labels.forEach((l) => (l.stale = 0)); mapped = 0; };
    const looked = new MutationObserver(dress), off = onEase(dress);
    looked.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look', 'data-contrast', 'data-text'] });
    function end() {
      if (!alive) return;
      alive = false;
      if (grown) root.over?.remove();
      hush?.();
      off();
      looked.disconnect();
      watch.disconnect();
      removeEventListener('keydown', keys, true);
      clearTimeout(due);
      call('left', { id: topic.id }).catch(() => {});
    }

    /** What Bob is told to do here. */
    function act(a) {
      if (!a) return;
      if ('say' in a) says(a.say);
      if ('lesson' in a) learns(a.lesson);
      if (a.from) home0.hidden = false;
      if (a.reset) reset();
      for (const [id, value] of Object.entries(a.set || {})) set(id, value, { slowly: true, keep: 't' in a });
      for (const [id, yes] of Object.entries(a.show || {})) layer(id, yes);
      if (a.in) stage.enter(a.in);
      if (a.out) stage.out();
      if (a.home) stage.pick(null), stage.fly(stage.root);
      if (a.zoom) stage.zoom(a.zoom, undefined, true);
      if (a.part) { const f = stage.find(a.part); if (f) (f.place !== stage.cur ? stage.fly(f.place) : null), setTimeout(() => alive && stage.cur === f.place && stage.pick(f.place.parts.find((p) => p.id === f.part.id)), f.place !== stage.cur ? 1700 : 0); }
      if (a.part === null) stage.pick(null);
      if ('t' in a) at(a.t);
      if ('play' in a) play(a.play);
      if (a.rate) faster(PACES[Math.max(0, Math.min(PACES.length - 1, PACES.indexOf(rate) + a.rate))]);
      if (a.task) { const all = topic.tries?.length || 0; if (all) (task = a.task === 'next' ? (task + 1) % all : task), (hinted = a.task === 'hint'), tasks(); }
      if ('notice' in a) { const i = a.notice ?? notices.findIndex((x) => x.a.hidden); reveal(Math.max(0, i), true); notices[Math.max(0, i)]?.box.scrollIntoView({ block: 'nearest' }); }
      if (a.large !== undefined) grow(a.large);
      if (a.map) near?.scrollIntoView({ block: 'center' });
      touch();
    }

    placed(stage.root);
    tasks();
    clock();
    requestAnimationFrame(tick);
    if (time && !calm() && time.auto !== false) play(true);
    touched = false;
    return { topic, act, end, stage, times: () => stage.times, set, get v() { return v; }, get m() { return m; }, at, play, charts };
  }

  on((data) => {
    if (gone) return;
    if (data.act) return void (now?.topic.id === data.act.id ? now.act(data.act) : open(data.act.id, data.act));
    const was = state;
    state = { ...state, ...data };
    if (!now && el.isConnected) (was.making?.name !== state.making?.name || was.made.length !== state.made.length || was.undo !== state.undo) && shelf.again?.();
    if (data.trouble) ui.toast(data.trouble);
    if (state.show && state.show.n !== was.show?.n) open(state.show.id, state.show);
  });
  if (state.show || first) await open(state.show?.id || first, state.show);
  else shelf();
  mount.now = () => now; // for the pictures that are taken of it
  return () => {
    gone = true;
    now?.end();
    now = null;
  };
}
