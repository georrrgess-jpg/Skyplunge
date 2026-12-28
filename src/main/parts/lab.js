'use strict';
// Discover: pictures one can go into, with handles that drive a small true model. What the topics tell is in ../lab/topics,
// how one is made for any other topic in ../lab/maker, what is said about them in ../lab/phrases. Here they get their page
// and their voice; the picture itself is drawn and reckoned in the window (renderer/home/lab.js), which tells what one sees.
const path = require('path');
const lab = require('../lab');
const { Kept } = require('../lab/store');
const { write, build, answer } = require('../lab/maker');
const { opening, within, question, partOf } = require('../lab/phrases');
const { lessonOf, command: inLesson } = require('../lab/teach');
const turnOf = require('../learn/turn');
const onBoard = require('../learn/board');

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const WORDS_A_SECOND = 2.5; // read out calmly
const AFTER_MS = 1300; // so long he waits to see what a handle has done
const NEAR_BY = new Set(['out', 'home', 'zoom', 'large', 'time', 'reset', 'what', 'more', 'task', 'answer', 'near', 'tour', 'stop']); // these could mean anything else as well

module.exports = (ctx) => {
  const { app, agent, talk, home, settings, onQuit, parts = {} } = ctx;
  const once = () => { const found = parts.learn?.once; if (!found) throw new Error('Learning did not start, so I can’t build pictures now.'); return found; }; // asked for when it is used: it starts after this part
  const kept = new Kept(path.join(app.getPath('userData'), 'discover.json'), ctx.lab);
  const built = new Map(); // topics out of what was written, by id
  const madeOf = (x) => { if (!built.has(x.id)) { let t = null; try { t = build(x.script, x.name); } catch (e) { console.error('Discover:', e.message); } built.set(x.id, t && { ...t, id: x.id, own: false, rev: x.at }); } return built.get(x.id); };
  const made = () => kept.made.map(madeOf).filter(Boolean);
  const topicOf = (id) => lab.topics().find((x) => x.id === id) || made().find((x) => x.id === id) || null;
  let now = null; // what is on the page: { id, place, part, v, t, out, show, playing, task, large, at }
  let show = null, n = 0, sent = 0; // what the page is to open as soon as it is there
  let from = null, making = null, tour = null, lesson = null, waiting = [];

  const tell = (text, voice) => void (talk.active && text && talk.emit('caption', { kind: 'done', text, ...(voice === undefined ? {} : { voice }), by: null }));
  const told = (text, voice) => ({ answer: text, ...(voice === undefined ? {} : { voice }) });
  const needKey = () => { if (!settings.key()) throw new Error('For that I need your OpenAI key. You can add it in Settings.'); };

  // --- the page ----------------------------------------------------------------------------------------
  const card = (x) => { const s = kept.of(x.id); return { id: x.id, own: !!x.own, lesson: !!lessonOf(x), taught: !!s?.taught?.length, title: x.title, subject: x.subject, hue: x.hue, idea: x.idea, words: x.words || '', near: x.near, vars: x.vars, layers: x.layers, time: x.time, places: x.places, made: x.made, rev: x.rev, tries: (x.tries || []).length, seen: s?.at || 0, done: s?.tries.length || 0 }; };
  const view = () => ({ topics: lab.topics().map(card), made: made().map(card), making: making && { name: making.name }, hasKey: !!settings.key(), undo: !!kept.bin, show, trouble: kept.trouble && `I can’t save what you find out: ${kept.trouble}` });
  const changed = () => home.tell('lab', view());
  const visible = () => { try { const w = home.window?.(); return !!w && w.isVisible?.() !== false; } catch { return false; } };
  const front = () => { try { return visible() && home.window().isFocused?.() !== false; } catch { return false; } };
  /** Does something on the page: at once if that topic is open, else as soon as it is. */
  function act(id, what = {}) {
    if (now?.id === id && visible()) return void home.tell('lab', { act: { id, ...what } });
    // Still on its way there: opened a second time, the page would come twice, and a card that shows them around would be gone.
    const coming = show?.id === id && Date.now() - sent < 2500;
    show = { id, n: ++n, ...(coming && show.reset && { reset: true }), ...what };
    if (!coming) (sent = Date.now()), home.open('lab');
    changed();
  }
  /** What the page tells next: so he can say what a handle has done. */
  const after = () => new Promise((done) => { const t = setTimeout(done, AFTER_MS * 2); t.unref?.(); setTimeout(() => waiting.push(() => (clearTimeout(t), done())), AFTER_MS).unref?.(); });

  // --- one that is made for them -------------------------------------------------------------------------
  async function make(name) {
    const topic = String(name).trim().slice(0, 120);
    if (topic.length < 2) throw new Error('What should it be about?');
    needKey();
    if (making) throw new Error('I’m still building the picture before this one.');
    const stop = new AbortController(), mine = (making = { name: cap(topic), stop });
    changed();
    try {
      const script = await write(once(), topic, { signal: stop.signal });
      if (stop.signal.aborted) return null;
      if (!script) throw new Error(`I couldn’t build a picture for “${topic}” that holds together. Say “explain ${topic}”, and I’ll show it on the board.`);
      const id = `made-${kept.now().toString(36)}`;
      kept.add({ id, name: cap(topic), at: kept.now(), script });
      return topicOf(id);
    } catch (e) {
      if (stop.signal.aborted) return null;
      throw e;
    } finally {
      if (making === mine) making = null;
      changed();
    }
  }
  /** Says at once that it is being done, and shows it when it is there. */
  function begin(name) {
    needKey();
    if (making) throw new Error('I’m still building the picture before this one.');
    make(name).then((t) => { if (t) act(t.id), tell(`Your picture for ${t.title} is ready. ${t.idea}`); }, (e) => (tell(e.message), home.tell('lab', { trouble: e.message })));
    return `I don’t have a picture for ${name} yet, so I’m building one. It takes about a minute and opens by itself.`;
  }

  // --- guided ---------------------------------------------------------------------------------------------
  const secondsOf = (text) => 1.4 + String(text).split(/\s+/).length / WORDS_A_SECOND;
  function endTour(quiet = false) {
    if (!tour) return false;
    clearTimeout(tour.timer);
    const { id } = tour;
    tour = null;
    if (!quiet && now?.id === id) home.tell('lab', { act: { id, say: null } });
    return true;
  }
  function step(i) {
    const { id, steps } = tour, x = steps[i];
    clearTimeout(tour.timer);
    if (!x) return void endTour();
    Object.assign(tour, { i, at: Date.now() });
    const { say, in: into, home: whole, ...rest } = x;
    act(id, { ...rest, ...(into && { in: into, part: rest.part ?? null }), ...(whole && { home: true }), say: { text: say, i, n: steps.length } });
    tell(say);
    const next = () => { if (!tour) return; if (ctx.speaker?.talking?.() && Date.now() - tour.at < 40e3) return void (tour.timer = setTimeout(next, 400)); if (tour.i + 1 < steps.length) step(tour.i + 1); else tour.timer = setTimeout(() => endTour(), 6000); };
    tour.timer = setTimeout(next, secondsOf(say) * 1000);
    tour.timer.unref?.();
  }
  function guide(id) {
    const t = topicOf(id);
    if (!t?.tour?.length) throw new Error('There is no tour for this one.');
    endTour(true);
    tour = { id, steps: t.tour, i: 0 };
    step(0);
  }

  // --- taught ---------------------------------------------------------------------------------------------
  // Three steps, an example, a question. Unlike the tour it waits: one goes on with "next", or by a press.
  const stepNow = () => lesson && { ...lesson.steps[lesson.i], solved: lesson.solved };
  const lessonView = () => { const { i, steps, wrong, solved, hint } = lesson, x = steps[i]; return { i, n: steps.length, kinds: steps.map((q) => q.kind), kind: x.kind, text: x.say || x.ask, sum: x.sum || '', options: x.options || null, wrong, solved, right: solved && x.options ? x.right : -1, hint: hint && !solved ? x.hint || '' : '', hints: !!x.hint, why: solved ? x.why : '' }; };
  const LETTERS = 'ABCD', orList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]);
  const spoken = (x) => (x.kind === 'quiz' && x.options ? `${x.ask} ${orList(x.options.map((o, i) => `${LETTERS[i]}, ${o.charAt(0).toLowerCase()}${o.slice(1)}`))}?` : x.say || x.ask);
  function endLesson(quiet = false) {
    if (!lesson) return false;
    const { id } = lesson;
    lesson = null;
    if (!quiet && now?.id === id) home.tell('lab', { act: { id, lesson: null } });
    return true;
  }
  /** Puts one step in front. @returns what is said with it */
  function lay(i, first = false) {
    Object.assign(lesson, { i, wrong: [], solved: false, hint: false, at: Date.now() });
    const x = lesson.steps[i], t = topicOf(lesson.id), into = x.in, rest = Object.fromEntries(['part', 't', 'play'].filter((k) => k in x).map((k) => [k, x[k]]));
    // Every step stands by itself, whichever one was in front before it and whatever has been moved meanwhile
    const before = lesson.steps.slice(0, i + 1).filter((q) => q.kind === 'step'), all = (key, own) => Object.assign({}, ...own.map((q) => q[key] || {}), x[key] || {});
    rest.set = { ...Object.fromEntries(t.vars.map((q) => [q.id, 'on' in q ? Number(q.on) : q.start])), ...all('set', x.kind === 'step' ? before : []) };
    rest.show = { ...Object.fromEntries((t.layers || []).map((l) => [l.id, !!l.on])), ...all('show', before) };
    act(lesson.id, { ...(first && { reset: true }), ...rest, ...(into ? { in: into, part: rest.part ?? null } : { home: true }), lesson: lessonView() });
    return spoken(x);
  }
  const relay = () => home.tell('lab', { act: { id: lesson.id, lesson: lessonView() } });
  function teach(id) {
    const steps = lessonOf(topicOf(id));
    if (!steps) throw new Error('There is no lesson for this one.');
    endTour(true);
    lesson = { id, steps };
    return lay(0, true);
  }
  /** One move in the lesson. @returns what he says to it */
  function learns({ do: what, pick, to }) {
    if (!lesson) return '';
    const { i, steps } = lesson, x = steps[i], of = (kind) => steps.findIndex((q, k) => q.kind === kind && (kind !== 'quiz' || k > i || x.kind !== 'quiz')), t = topicOf(lesson.id);
    if (what === 'to') return lay(Math.max(0, Math.min(steps.length - 1, Math.round(Number(to)) || 0)));
    if (what === 'back') return lay(Math.max(0, i - 1));
    if (what === 'over') return lay(0, true);
    if (what === 'again') return lay(i);
    if (what === 'example' || what === 'quiz') { const k = of(what); return k < 0 ? (what === 'quiz' ? 'That was the last question.' : 'There is no example for this one.') : lay(k); }
    if (what === 'stop') { endLesson(); return 'Okay. Move something, and see what follows.'; }
    if (what === 'next') {
      if (x.kind === 'quiz' && x.options && !lesson.solved) { lesson.hint = true; relay(); return `First the question. ${x.hint}`; }
      if (i + 1 < steps.length) return lay(i + 1);
      endLesson();
      const task = t?.tries?.[0]?.do;
      return `That was the lesson.${task ? ` Now you: ${task}` : ''}`;
    }
    if (x.kind !== 'quiz' || lesson.solved) return '';
    if (what === 'hint') { lesson.hint = true; relay(); return x.hint || 'Look at the picture once more.'; }
    if (what === 'reveal') { lesson.solved = true; relay(); return x.options ? `It is ${LETTERS[x.right]}: ${x.options[x.right]}. ${x.why}` : x.why; }
    if (what !== 'pick' || !x.options?.[pick]) return '';
    if (pick === x.right) { lesson.solved = true; kept.found(lesson.id, 'taught', steps.slice(0, i).filter((q) => q.kind === 'quiz').length); relay(); return `Right. ${x.why}`; }
    if (!lesson.wrong.includes(pick)) lesson.wrong.push(pick);
    lesson.hint = true;
    relay();
    return `Not that one. ${x.hint}`;
  }

  // --- what he says ------------------------------------------------------------------------------------------
  const said = (num, { unit = '', digits, options, ...x } = {}) => {
    if (options) return options[Math.round(num)] || '';
    if ('on' in x) return num ? 'on' : 'off';
    if (!Number.isFinite(num)) return 'nothing';
    const a = Math.abs(num), d = digits ?? (a >= 100 ? 0 : a >= 10 ? 1 : 2), w = (Math.abs(num) < 0.5 * 10 ** -d ? 0 : num).toLocaleString('en', { maximumFractionDigits: d });
    return unit ? `${w}${unit === '°' ? ' degrees' : unit === '%' ? ' percent' : ` ${unit}`}` : w;
  };
  /** Of the results the one that has changed most plainly. */
  function follows(t, was, is) {
    const all = Object.entries(t.out || {}).filter(([k, o]) => Number.isFinite(was?.[k]) && Number.isFinite(is?.[k]) && said(was[k], o) !== said(is[k], o)).map(([k, o], i) => ({ o, a: was[k], b: is[k], by: Math.min(3, Math.abs(is[k] - was[k]) / (Math.abs(was[k]) + Math.abs(is[k]) || 1)) - i * 0.04 })).sort((p, q) => q.by - p.by)[0];
    return all ? `${all.o.name}: ${said(all.b, all.o)}, before it was ${said(all.a, all.o)}.` : '';
  }
  const placeNow = (t) => t.places.find((p) => p.id === now?.place) || t.places[0];
  const partNow = (t) => placeNow(t).parts?.find((p) => p.id === now?.part) || null;
  const things = (p) => { const l = (p.parts || []).map((x) => x.name); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || ''; };
  const sentence = (p) => [p.what, p.does].filter(Boolean).join(' ');
  /** For the model: what they are looking at, in few words. */
  function about(t) {
    const p = placeNow(t), x = partNow(t), v = now?.v || {};
    return [`${t.title}. ${t.idea}`, `In front: ${p.name}, with ${(p.parts || []).map((q) => `${q.id}: ${q.name}${q.what ? ` (${q.what})` : ''}`).join('; ')}`, x && `They point at: ${x.name}`, `Handles: ${t.vars.map((q) => `${q.id}: ${q.name} = ${said(v[q.id], q)}${q.options ? ` (${q.options.map((o, i) => `${i} ${o}`).join(', ')})` : 'on' in q ? '' : ` (from ${q.min} to ${q.max})`}`).join('; ')}`, `It now shows: ${Object.entries(t.out || {}).map(([k, o]) => `${o.name} ${said(now?.out?.[k], o)}`).join('; ')}`, t.layers?.length && `Layers: ${t.layers.map((l) => l.id).join(', ')}`, t.simple && `Left out: ${t.simple}`].filter(Boolean).join('\n').slice(0, 3500);
  }
  function more(t, place, part) {
    const p = t.places.find((q) => q.id === place) || t.places[0], x = p.parts?.find((q) => q.id === part);
    onBoard(ctx, x ? `Explain “${x.name}” in ${t.title}` : `Explain ${t.title}`, 'the picture', x ? `${x.name}: ${sentence(x)}` : `${t.idea} ${sentence(p)}`);
  }
  async function reply(t, text) {
    needKey();
    const got = await answer(once(), text, about(t));
    if (!got) throw new Error('I couldn’t find a good answer to that. Try asking it in another way.');
    const set = {}, layers = {};
    for (const [k, x] of Object.entries(got.set && typeof got.set === 'object' ? got.set : {})) { const q = t.vars.find((y) => y.id === k), num = Number(x); if (q && Number.isFinite(num)) set[k] = 'min' in q ? Math.max(q.min, Math.min(q.max, num)) : num; }
    for (const [k, x] of Object.entries(got.show && typeof got.show === 'object' ? got.show : {})) if (t.layers?.some((l) => l.id === k)) layers[k] = !!x;
    const part = t.places.flatMap((p) => p.parts || []).find((p) => p.id === got.part);
    if (now?.id === t.id) act(t.id, { set, show: layers, ...(part && { part: part.id }) });
    return told(got.say.replace(/\s+/g, ' ').trim().slice(0, 600));
  }
  /** @returns what he answers */
  async function does(w, t) {
    if (w.act !== 'tour' && w.act !== 'what') endTour();
    if (w.act === 'tour') endLesson(true);
    switch (w.act) {
      case 'set': {
        const x = t.vars.find((q) => q.id === w.id), was = now?.out, v = now?.v?.[w.id];
        if (v === w.to) return told(`${x.name} is ${said(v, x)} already${w.how ? `, further it does not go` : ''}.`);
        const saw = after();
        act(t.id, { set: { [w.id]: w.to } });
        await saw;
        return told(`${x.name}: ${said(w.to, x)}.${w.beyond ? ' Further it does not go here.' : w.least ? ' That is as little as it can be here.' : ''} ${follows(t, was, now?.out)}`.trim());
      }
      case 'enter': {
        const p = t.places.find((q) => q.id === w.place);
        if (!p) return told(`Which part? You can go into ${(placeNow(t).parts || []).filter((q) => q.inside).map((q) => q.name).join(' or ') || 'nothing further from here'}.`);
        act(t.id, { in: p.id });
        return told(`${p.name}. Here you see ${things(p)}.`);
      }
      case 'part': { const p = t.places.flatMap((q) => q.parts || []).find((q) => q.id === w.part); act(t.id, { part: p.id }); return told(`${w.shut ? 'It has no inside of its own here. ' : ''}${p.name}: ${sentence(p)}`); }
      case 'layer': act(t.id, { show: { [w.id]: w.on } }); return told(w.on ? `Here is: ${w.name.toLowerCase()}.` : 'Gone.');
      case 'time': act(t.id, { ...(w.t !== undefined && { t: w.t }), ...(w.play !== undefined && { play: w.play }), ...(w.rate && { rate: w.rate }) }); return told(w.rate ? (w.rate > 0 ? 'Faster.' : 'Slower.') : w.play ? 'It runs.' : 'Paused.', '');
      case 'zoom': act(t.id, { zoom: w.by }); return true;
      case 'out': act(t.id, { out: true }); return true;
      case 'home': act(t.id, { home: true }); return told(`${t.places[0].name}.`, '');
      case 'large': act(t.id, { large: w.on }); return true;
      case 'reset': act(t.id, { reset: true }); return told('All handles are back where they were.');
      case 'near': act(t.id, { map: true }); return told(`It hangs together with ${(t.near || []).slice(0, 3).map(([id]) => topicOf(id)?.title || id).join(', ')}. Say “let me explore” and one of them.`);
      case 'task': {
        const all = t.tries || [], had = kept.of(t.id)?.tries || [], i = w.how === 'next' ? ((now?.task ?? -1) + 1) % (all.length || 1) : now?.task ?? 0, x = all[i];
        if (!x) return told('Move a handle and see what follows. That is all there is to do here.');
        act(t.id, { task: w.how });
        return told(w.how === 'hint' ? x.hint || 'Move the handles one by one, and watch the chart.' : had.length >= all.length ? `You have found out all of it here. Next to it is ${topicOf(t.near?.[0]?.[0])?.title || t.near?.[0]?.[0]}.` : `Try this: ${x.do}`);
      }
      case 'answer': { const seen = kept.of(t.id)?.noticed || [], i = Math.max(0, (t.notice || []).findIndex((_, k) => !seen.includes(k))), x = t.notice?.[i]; if (!x) return told('There is no question here that I could answer.'); act(t.id, { notice: i }); return told(`${x.ask} ${x.answer}`); }
      case 'what': { const p = placeNow(t), x = partNow(t); return told(x ? `${x.name}: ${sentence(x)}` : `${p === t.places[0] ? t.title : p.name}. ${p === t.places[0] ? t.idea : ''} You see ${things(p)}. Ask about one of them, or move a handle.`.replace(/ {2,}/g, ' ')); }
      case 'more': more(t, now?.place, now?.part); return true;
      case 'tour': guide(t.id); return true;
      case 'teach': return told(teach(t.id));
      case 'stop': return told('Okay.', '');
      case 'back': return back() ? true : told('There is no explanation to go back to.');
      default: return null;
    }
  }
  /** To the explanation they came from. */
  function back() {
    const to = from;
    from = null;
    changed();
    return !!to && !!parts.explain?.back?.(to);
  }

  // --- being heard ----------------------------------------------------------------------------------------------
  const run = (fn) => async () => { try { return await fn(); } catch (e) { return told(e.message); } };
  const current = () => (now && visible() ? topicOf(now.id) : null);
  /** What is said while he teaches: "next", "give me a hint", "B". */
  const moveOf = (text) => (lesson && !lesson.gone && front() && (!now || now.id === lesson.id) ? inLesson(text, stepNow()) : null); // without `now` the page is still on its way to it
  const turn = turnOf(agent);
  turn.add('lab', { at: () => (current() ? now.at : 0), takes: (text) => { const t = current(); return !!moveOf(text) || (!!t && front() && !!(within(text, t, now) || question(text, t))); } });
  const skill = {
    order: 8.3, // before the explanation and the cards, which only hear what is not about the picture in front
    match(text, info = {}) {
      if (info.wasAsked || info.practice) return null;
      const t = current(), move = !info.running && moveOf(text);
      if (move && !turn.later('lab', text, info)) return { care: move.do === 'stop' ? 'now' : 'soon', run: run(() => told(learns(move))) };
      const w = t && within(text, t, now);
      if (w && !(info.running && NEAR_BY.has(w.act)) && (front() || (!NEAR_BY.has(w.act) && w.act !== 'part')) && !turn.later('lab', text, info)) return { care: ['time', 'zoom', 'out', 'stop'].includes(w.act) ? 'now' : 'soon', run: run(() => does(w, t)) };
      const o = opening(text);
      if (o?.act === 'page') return { care: 'soon', run: run(async () => (home.open('lab'), told('Here is what you can explore.'))) };
      if (o?.act === 'teach') {
        const is = o.sure ? lab.find(o.topic, made()) : lab.named(o.topic);
        return is && lessonOf(is) ? { care: 'soon', run: run(() => ((from = null), told(teach(is.id)))) } : null; // what I have no picture for is explained on the board
      }
      if (o) {
        const is = lab.find(o.topic, made());
        if (is) return { care: 'soon', run: run(async () => (from = null, act(is.id), told(`${is.title}. ${is.idea} Move a handle, or say “guide me”.`))) };
        // Without words that can only mean a picture he asks nothing of the model
        if (o.sure || /\bexplore\b/i.test(text)) return { care: 'soon', run: run(async () => { home.open('lab'); return told(begin(o.topic)); }) };
      }
      if (t && front() && !info.running && question(text, t) && !turn.later('lab', text, info)) return { care: 'soon', run: run(() => reply(t, text)) };
      return null;
    },
  };
  talk.use(skill);
  talk.on?.('stopped', () => { making?.stop.abort(); endTour(); endLesson(); });

  home.page('lab', {
    view,
    topic(id) {
      const x = topicOf(String(id));
      if (!x) return null;
      kept.touch(x.id);
      return { ...lab.ready(x), lesson: !!lessonOf(x), kept: kept.of(x.id), from: from?.title || '' };
    },
    here(d = {}) {
      const x = topicOf(String(d.id));
      if (!x) return;
      const place = x.places.some((p) => p.id === d.place) ? d.place : x.places[0].id, num = (o, keys) => Object.fromEntries(keys.map((k) => [k, Number(o?.[k])]).filter(([, q]) => Number.isFinite(q)));
      now = { id: x.id, place, part: String(d.part || ''), v: num(d.v, x.vars.map((v) => v.id)), t: Number(d.t) || 0, out: num(d.out, Object.keys(x.out || {})), show: d.show || {}, playing: !!d.playing, task: Number(d.task) || 0, large: !!d.large, at: Date.now() };
      if (show?.id === x.id) show = null;
      if (tour && tour.id !== x.id) endTour(true);
      if (lesson && lesson.id !== x.id && Date.now() - lesson.at > 4000) endLesson(true); // the page may still be on its way to it
      if (lesson?.id === x.id) lesson.gone = false;
      kept.touch(x.id, { v: now.v });
      for (const fn of waiting.splice(0)) fn();
    },
    left(d = {}) { if (now?.id !== d.id) return; now = null; endTour(true); if (lesson?.id !== d.id) return; lesson.gone = true; setTimeout(() => { if (!now && lesson?.id === d.id) endLesson(true); }, 1500).unref?.(); }, // "where is …?" draws the same page once more
    done({ id, try: i, notice } = {}) { if (topicOf(String(id))) i !== undefined ? kept.found(id, 'tries', i) : kept.found(id, 'noticed', notice); },
    ask(words) { const x = lab.find(String(words), made()); return x ? { id: x.id } : (begin(String(words).trim().slice(0, 120)), null); },
    make: (name) => { begin(String(name)); },
    stop() { making?.stop.abort(); },
    remove(id) { kept.remove(String(id)); changed(); },
    undo() { kept.undo(); changed(); },
    guide: ({ id } = {}) => { endLesson(true); guide(String(id)); },
    teach: ({ id } = {}) => { tell(teach(String(id))); },
    lesson: (d = {}) => { const words = learns(d); if (words) tell(words); },
    tour({ to } = {}) { if (tour) to === null ? endTour() : step(Math.max(0, Math.min(tour.steps.length, Number(to) || 0))); },
    more({ id, place, part } = {}) { const x = topicOf(String(id)); if (x) needKey(), more(x, place, part); },
    back: () => back(),
  });
  onQuit?.(() => kept.close());

  return {
    kept, view, made, skill,
    /** What needs no key: a picture that is here, its handles and its lesson. @returns as match() of a skill does */
    offline(text, info) {
      const o = opening(text), t = current(), here = o ? o.act === 'page' || !!lab.find(o.topic, made()) : t && (moveOf(text) || within(text, t, now));
      return here ? skill.match(text, info) : null;
    },
    /** Begins the lesson on a topic that has one. @returns whether it does */
    teach(id) { if (!topicOf(id) || !lessonOf(topicOf(id))) return false; from = null; tell(teach(id)); return true; },
    /** A picture for these words, quickly and without the model. @returns { id, title } or null */
    find(words) {
      const is = lab.find(words, made());
      if (is) return { id: is.id, title: is.title };
      const want = lab.bare(words), by = want.length > 3 && lab.topics().find((t) => t.places.some((p) => (p.parts || []).some((x) => lab.bare(x.name) === want)));
      return by ? { id: by.id, title: by.title } : null;
    },
    /** @param part a word for the part that is meant  @param back where they came from, as explain gave it */
    open({ id, part = '', from: origin = null } = {}) {
      const t = topicOf(id);
      if (!t) return false;
      from = origin;
      const p = part && partOf(t, lab.plain(part), '');
      act(id, { ...(p && { part: p.part.id }), ...(origin && { from: String(origin.title || '') }) });
      return true;
    },
    here: () => { const t = current(); return t ? { id: t.id, title: t.title, part: partNow(t)?.name || placeNow(t).name } : null; },
  };
};
