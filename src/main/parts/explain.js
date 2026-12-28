'use strict';
// Plays an explanation on the board: draws a scene while its sentence is spoken,
// lights up the part that is spoken of, and goes on when the sentence is over.
// The voice sets the pace; without one the captions do. It plays by itself, so
// the model is long done with it, and stopping, going back or on costs nothing.
// What they want to know beyond it goes out with a brief of what they have seen, see
// explain/more.js. At the end it says what to keep, and asks them something.
const { tourPhrase } = require('../drawing/tour');
const { moreOf, supposed, plain } = require('../explain/wishes');
const { briefOf, besideOf } = require('../explain/plans');
const { pointsOf, asksOf, termsOf, cardsOf, textOf } = require('../explain/ending');
const { readAsk, optionIn, markOpen, LETTERS } = require('../explain/ask');
const { LEVELS, ideaOf, wholeOf, levelIn, pairIn, partIn, besideIn, putBack } = require('../explain/levels');
const { net, about: knows, without, gistOf, near } = require('../explain/knows');
const { missingOf, worth, setIn, BRIEF } = require('../explain/whole');
const { wayOf, readyFor, STAYS } = require('../explain/ways');
const { makeTheme } = require('../drawing/theme');
const { dataIn } = require('../text/once');
const { isQuestion } = require('../quick');
const turnOf = require('../learn/turn');
// The player listens from startup. Only an actual tour needs the stage and its illustrations.
const stage = require('../later').later(() => require('../drawing/story'));

const BYTES_PER_MS = 48;
const LETTER_MS = 58, SHORTEST = 2600; // for reading what is not spoken
const SPOKEN_MS = 66; // a letter, spoken, until the voice says how long it takes
const GROW_MS = 220; // between two looks at the scene that is being written
const GAP_MS = 320; // between two scenes
const LATE_MS = 7000; // a voice that has not begun by then will not
const COUGH_MS = 2600; // they said something, but asked for nothing
const TRAIL = 6;
const SPEEDS = [0.75, 1, 1.25, 1.5];
const GUESS_MS = 11e3; // so long a question to guess at waits, then it goes on by itself
const POINT_MS = 9000; // so long "this" is what the pointer was on
const ASIDE_MS = 4 * 60e3; // so long after they last heard of it a question may be about it
/** What stands in the bar when they want more, in words that say which explanation it is about. */
const WANTS = {
  deeper: (at) => `Go deeper on ${at}`, simpler: (at) => `Explain ${at} more simply`, example: (at) => `Give me an example for ${at}`, another: (at) => `Explain ${at} another way`, lost: (at) => `I don’t get ${at} yet. Explain it another way`,
  analogy: (at) => `Give me a comparison from everyday life for ${at}`, steps: (at) => `Walk me step by step through ${at}`, exam: (at) => `Explain for an exam ${at}`, why: (at) => `Explain why, about ${at}`, on: (at) => `What comes after ${at}?`,
  whatif: (at, about) => `${/^without /.test(about) ? 'What would happen' : 'What if'} ${about}? About ${at}`, compare: (at, about) => `Compare ${at} with ${about}`,
};

module.exports = (ctx) => {
  const { agent, talk, speaker } = ctx, board = ctx.parts?.canvas;
  if (!board) return {};
  const more = require('../explain/more')(ctx), { levelAfter } = require('../explain/more');
  let tour = null, count = 0, own = false; // own: the voice was stopped from here
  // One that comes while its drawing is on the board takes its place.
  const photos = require('../explain/photo').photosOf(() => ctx.parts?.refs, (name) => tour?.i >= 0 && tour.seen?.wants === name && draw());
  let speed = 1; // times his usual one
  let left = null; // the one they went from to try it by hand
  let deeper = null; // the explanation that a deeper one was asked for
  const timers = new Set();
  const later = (fn, ms) => {
    const t = setTimeout(() => (timers.delete(t), fn()), Math.max(0, ms));
    timers.add(t);
    return t;
  };
  const quietDown = () => {
    timers.forEach(clearTimeout);
    timers.clear();
  };
  const there = () => !!tour && board.current()?.id === tour.id;
  const speaks = () => !!speaker && speaker.mode() !== 'off' && talk.active !== false;

  // -------------------------------------------------------- what the model writes ---
  function begin(title) {
    const { Story } = stage();
    quietDown();
    hush();
    tour = { id: `explain${++count}`, story: new Story(title), i: -1, playing: true, over: false, writing: true, lines: new Map(), values: {}, trail: deeper ? [...deeper.trail, deeper].slice(-TRAIL) : [], wishes: deeper?.next?.wishes || [], level: deeper?.next?.level || '', fine: !!deeper?.next?.fine, view: 3 };
    if (deeper) (deeper.below = tour), (tour.way = tour.came = deeper.next.way), (deeper.kids ||= new Map()).set(deeper.next.way?.key, tour);
    deeper = null;
    if (!ctx.parts?.placing?.both()) agent.holo?.close?.(); // it would stand in front of the board
    board.warm();
    // Something is there from the first word on: what it is about, large, until the first scene takes its place.
    try {
      const f = tour.story.cover({ dark: board.isDark(), accent: board.accent() });
      if (f) (tour.covered = true), board.show({ id: tour.id, kind: 'diagram', title: tour.story.title, source: '', svg: f.svg, scene: f.scene, parts: [], talks: true, growing: true, way: tour.way });
    } catch {} // then it begins with the first scene, as ever
  }

  function add(line) {
    if (!tour?.writing) throw new Error('a line starting with | belongs under an explain command');
    tour.story.add(line);
    proceed();
  }

  /** @returns what went wrong, for the model; throws when there is nothing to show */
  function finish() {
    if (!tour?.writing) return [];
    tour.writing = false;
    if (!tour.story.scenes.length) {
      const { covered } = tour;
      tour = null;
      if (covered) board.close?.(); // a title alone explains nothing
      throw new Error('the scenes are missing; write "| # Scene title", its lines, and "| say ..." for each');
    }
    proceed();
    if (there()) tell();
    complete();
    return tour.story.problems;
  }

  /** What a good explanation has and this one lacks is asked for once, while it is being told. */
  function complete() {
    const mine = tour, { story } = tour, missing = missingOf(story), once = ctx.parts?.learn?.once;
    if (!once || (ctx.settings?.key && !ctx.settings.key()) || tour.old || tour.level === 'beginner' || tour.trail.length || !worth(missing)) return;
    const stop = (mine.stop = new AbortController());
    once.data(BRIEF(missing), { explanation: story.source() }, `Write the missing pieces: ${missing.join(', ')}.`, { signal: stop.signal, read: (t) => dataIn(t) || {} }).then((data) => {
      if (stop.signal.aborted || mine.over || !setIn(story, data, Math.max(mine.i, mine.asked ?? 0))) return;
      mine.known = null;
      if (tour === mine && there()) tell();
    }).catch((e) => console.error('An explanation stays as it was:', e.message));
  }

  /** More has been written: begins, or goes on where it had to wait. */
  function proceed() {
    const { story, writing } = tour;
    if (tour.away) return;
    if (tour.i < 0) return void (story.ready(0, !writing) ? enter(tour.from || 0) : grow());
    const next = writing ? tour.wanted || tour.i + 1 : Math.min(tour.wanted || tour.i + 1, Math.max(tour.i + 1, story.scenes.length - 1));
    if (!story.ready(next, !writing)) {
      if (!writing && tour.starved) end();
      return;
    }
    if (tour.starved && tour.playing) enter(next);
    else ahead();
  }

  /** The first scene is seen while it is being written. The words begin when it is whole. */
  function grow() {
    const mine = tour, lines = tour.story.scenes[0]?.lines?.length;
    if (!lines || lines === tour.grown || tour.growing) return;
    tour.growing = later(() => {
      mine.growing = null;
      if (tour !== mine || mine.i >= 0 || mine.away) return; // begun by now, or put away
      mine.grown = mine.story.scenes[0].lines.length;
      try {
        const f = mine.story.frame(0, { dark: board.isDark(), accent: board.accent(), picture: mine.picture });
        board.show({ id: mine.id, kind: 'diagram', title: mine.story.title || 'Explanation', source: mine.story.source(), svg: f.svg, scene: f.scene, parts: f.parts, talks: true, growing: true, way: tour.way });
      } catch {} // half a scene may make no sense yet
    }, tour.grown ? GROW_MS : 0);
  }

  // ------------------------------------------------------------------- the clock ---
  /** Scene i, from its beginning. @param line the voice line that has begun with it */
  function enter(i, line = null) {
    if (!tour?.story.scenes[i]) return;
    quietDown();
    if (!line) tour.lines.clear();
    Object.assign(tour, { i, over: false, starved: false, wanted: 0, aside: null, gone: null, rested: false, scrubbed: false, text: tour.view === 1 ? gistOf(tour.story) : tour.story.spoken(i) });
    tour.started = tour.ended = 0;
    draw();
    if (line) clock(line.start, line.end ? line.ms : guess(), line);
    else if (tour.playing) speak();
    else (tour.ms = guess()), (tour.at = 0), tell();
  }

  function draw({ live = false } = {}) {
    const { mentions, cues } = stage();
    const { story, i, id } = tour;
    photos.want(require('../drawing/media').photosIn(story));
    const o = { dark: board.isDark(), accent: board.accent(), photos }, f0 = story.frame(i, { ...o, values: tour.values, picture: tour.picture });
    const f = tour.gone ? require('../drawing/missing').taken(f0, makeTheme({ ...o, world: story.setting() }), tour.gone) : f0;
    if (!live) f.parts = f.parts.map((p) => ({ ...p, ...told(p.name) }));
    tour.marks = mentions(tour.text, f.parts);
    tour.seen = f;
    board.show({ id, kind: 'diagram', title: story.title || 'Explanation', source: story.source(), svg: f.svg, scene: f.scene, parts: f.parts, talks: true, live, way: tour.way, pages, cues: tour.playing && !live && tour.view !== 1 ? cues(tour.text, f, tour.marks) : null });
  }
  /** What the explanation itself says of a part, for the card beside it. */
  function told(name) {
    const { story } = tour, n = `${story.scenes.length} ${tour.writing}`;
    if (tour.known?.n !== n) tour.known = { n, net: net(story), by: new Map() };
    const { by } = tour.known;
    if (!by.has(name)) {
      const k = knows(story, name, tour.known.net);
      by.set(name, { what: k.what || (k.like ? `Here it is like ${k.like}.` : ''), takes: k.takes, gives: k.gives, away: !!without(story, name) });
    }
    return by.get(name);
  }

  /** All of it, for a file. */
  function pages(look) {
    const { mentions, cues } = stage();
    const { story, values } = tour;
    return story.scenes.map((s, i) => {
      const f = story.frame(i, { accent: board.accent(), photos, values, picture: tour.picture, ...look });
      const text = story.spoken(i), marks = mentions(text, f.parts);
      return { scene: f.scene, svg: f.svg, text, marks, cues: cues(text, f, marks), title: s.title, terms: s.terms };
    });
  }

  const guess = () => Math.max(SHORTEST, (tour.text.length * (speaks() ? SPOKEN_MS : LETTER_MS) + 700) / speed);

  /** Says the sentence of the scene that is on, or lets it be read. */
  function speak() {
    tour.at = 0;
    tour.ms = guess();
    if (!speaks()) return clock(Date.now(), tour.ms);
    tell(); // the words begin to move when the voice does
    const line = order(tour.i);
    later(() => line.start || !tour || clock(Date.now(), tour.ms), LATE_MS);
  }

  function order(j) {
    const line = { j, text: j === tour.i ? tour.text : tour.story.spoken(j), start: 0, ms: 0 };
    tour.lines.set(speaker.next, line);
    tour.asked = j;
    speaker.say(line.text, { more: true, ...(speed === 1 ? {} : { tempo: speed }) });
    return line;
  }

  /** The next sentence is made while this one is still being spoken, so that there is no pause for it. */
  function ahead() {
    if (!tour.playing || !speaks() || speaker.mode() !== 'natural' || tour.byWindows || !tour.done || tour.asked > tour.i) return;
    const j = after(tour.i);
    if (j >= 0 && !guessAt(j) && tour.story.ready(j, !tour.writing)) order(j);
  }

  /** What comes after a scene on the way they have chosen, or -1. */
  const after = (i) => (tour.view === 1 ? -1 : tour.view === 2 ? ideaOf(tour.story).find((k) => k > i) ?? -1 : i + 1);

  function clock(start, ms, line = null) {
    if (!tour) return;
    Object.assign(tour, { started: start, ms, done: !line || !!line.end });
    tell();
    ahead();
    clearTimeout(tour.timer);
    tour.timer = later(turn, start + ms + GAP_MS - Date.now());
  }

  /** The sentence is over. */
  function turn() {
    if (!tour?.playing) return;
    // The voice of Windows does not say how long it needs, only when it is silent.
    if (tour.byWindows && speaker.playing && Date.now() < tour.started + tour.ms * 2) return void (tour.timer = later(turn, 200));
    if (tour.asked > tour.i && speaks()) {
      // Its voice is on the way.
      const line = [...tour.lines.values()].find((l) => l.j === tour.asked);
      return void (tour.timer = later(() => tour?.playing && line && !line.start && enter(line.j), LATE_MS));
    }
    const next = after(tour.i);
    if (next < 0) return rest();
    if (guessAt(next) && tour.story.ready(next, !tour.writing)) return wonder(next);
    if (tour.story.ready(next, !tour.writing)) return enter(next);
    if (tour.writing) return void (tour.starved = true);
    end();
  }

  /** The end of a shorter way: it stays there, and going on means going further in. */
  function rest() {
    Object.assign(tour, { playing: false, rested: true, at: tour.ms, pausedAt: Date.now(), heardAt: Date.now() });
    tell();
  }

  function end() {
    Object.assign(tour, { over: true, playing: false, starved: false, heardAt: Date.now() });
    tour.check ||= { list: asksOf(tour.story), k: 0, got: [], sheet: true };
    tour.check.sheet = true;
    tell();
    place();
    if (speaks() && tour.check.list.length && !tour.check.asked) (tour.check.asked = true), speaker.say(`${tour.check.list.length > 1 ? 'Now you.' : 'One question for you.'} ${tour.check.list[0].q}`, { more: true });
  }

  function tell(set = {}) {
    if (!tour || tour.i < 0) return;
    const { id, i, story, text, marks, ms, playing, over, writing, trail } = tour, { terms = [] } = story.scenes[i];
    if (tour.playing && tour.started) tour.at = Date.now() - tour.started;
    board.tell('canvas:talk', { id, title: story.title, i, n: story.scenes.length, titles: story.scenes.map((s) => s.title), text, marks, ms, at: tour.at || 0, playing, hold: playing && !tour.started, over, more: writing, home: trail.at(-1)?.story.title || '', path: trail.map((t) => t.story.title), terms: tour.view === 1 ? [] : terms.slice(0, 4), speed, level: tour.fine && tour.view === 3 ? 4 : tour.view, way: tour.view === 2 ? ideaOf(story) : null, rested: !!tour.rested, aside: tour.aside, guessed: tour.guessed?.i === i ? tour.guessed : null, lab: !!toTry(), end: over && tour.check?.sheet ? ending() : null, ...set });
  }

  speaker?.on('audio', ({ id, pcm }) => {
    const line = tour?.lines.get(id);
    if (!line) return;
    const ms = pcm.length / BYTES_PER_MS;
    line.ms += ms;
    if (line.start) return;
    line.start = Math.max(Date.now(), speaker.playedBy - ms); // when it will be heard
    const mine = tour, begin = () => {
      if (tour !== mine || !tour.playing) return;
      if (line.j === tour.i) clock(line.start, line.end ? line.ms : guess(), line);
      else enter(line.j, line);
    };
    if (line.j === tour.i) begin();
    else clearTimeout(tour.timer), (tour.timer = later(begin, line.start + GAP_MS / 3 - Date.now()));
  });
  speaker?.on('end', (id) => {
    const line = tour?.lines.get(id);
    if (!line) return;
    line.end = true;
    if (line.j === tour.i && tour.playing && line.start) clock(line.start, line.ms, line);
  });
  speaker?.on('windows', (text) => {
    if (!tour?.playing) return;
    const line = [...tour.lines.values()].find((l) => !l.start && l.text === text);
    if (!line) return;
    line.start = Date.now();
    line.end = true;
    tour.byWindows = true;
    line.ms = Math.max(SHORTEST, text.length * 72) / speed;
    if (line.j === tour.i) return clock(line.start, line.ms, line);
    // It was ordered ahead and comes after the sentence that is being spoken.
    const mine = tour;
    clearTimeout(tour.timer);
    tour.timer = later(() => {
      if (tour !== mine || !tour.playing) return;
      line.start = Date.now();
      enter(line.j, line);
    }, tour.started + tour.ms + GAP_MS - Date.now());
  });

  // ------------------------------------------------------------- stopping, going on ---
  function hush() {
    if (!speaker || !tour?.lines.size) return;
    own = true;
    speaker.stop();
    own = false;
  }

  function pause() {
    if (tour?.aside?.kind === 'guess') return quietDown(), hush(), true; // then it waits as long as they like
    if (!tour?.playing) return false;
    tell(); // so that `at` is right
    tour.at = tour.started ? Math.min(tour.ms, Date.now() - tour.started) : 0;
    tour.playing = false;
    tour.pausedAt = Date.now();
    quietDown();
    hush();
    tour.lines.clear();
    tell();
    place();
    return true;
  }
  /** Where they are is kept with it, so that it can go on there tomorrow. */
  const place = () => ctx.parts?.shelf?.place?.(tour.id, { i: tour.over || tour.i < 1 ? 0 : tour.view === 3 ? tour.i : tour.stay || 0, n: tour.story.scenes.length });

  function play() {
    if (!tour || tour.i < 0) return false;
    if (tour.over) return go(0);
    if (tour.rested) return level(tour.view + 1);
    if (tour.aside?.kind === 'guess') return pass();
    if (tour.gone) whole();
    tour.scrubbed = false;
    if (tour.playing) return true;
    tour.playing = true;
    tour.asked = tour.i;
    // Read, it goes on where it was; spoken, the sentence begins again.
    if (!speaks()) clock(Date.now() - (tour.at || 0), tour.ms || guess());
    else speak();
    return true;
  }

  function go(i) {
    if (!tour) return false;
    const n = tour.story.scenes.length;
    if (i < 0 || (i >= n && !tour.writing)) return false;
    quietDown();
    hush();
    // Not written to its end yet: it falls silent and goes there as soon as it can.
    if (tour.writing && !tour.story.ready(i, false)) {
      tour.lines.clear();
      Object.assign(tour, { playing: true, over: false, starved: true, wanted: i, started: 0, at: 0 });
      tell();
      return true;
    }
    tour.playing = true;
    tour.asked = i;
    enter(i);
    return true;
  }

  // ------------------------------------------------------------- how deep they want it ---
  /** In a sentence, the idea, how it works, the details. They come back to where they were. */
  function level(to) {
    if (!tour || tour.i < 0 || !LEVELS[to - 1]) return false;
    const own = tour.fine && tour.view === 3 ? 4 : tour.view;
    if (to === own && !tour.rested) return play();
    if (to === 4) {
      if (tour.fine) return deepen('', tour.i), true;
      if (tour.below?.fine && tour.below.story.scenes.length && !tour.below.writing) return (tour.below.way = tour.below.came), into(tour.below) && play(); // it was written before
      return deepen('', tour.over || tour.view < 3 ? -1 : tour.i, { fine: true }), true;
    }
    if (tour.fine && tour.trail.length) {
      home();
      if (to === 3) return true;
    }
    if (tour.view === 3) tour.stay = tour.over ? 0 : tour.i;
    if (tour.writing && to < 3) return false; // the end of it is not there yet
    tour.view = to;
    return go(to === 1 ? wholeOf(tour.story) : to === 2 ? ideaOf(tour.story)[0] : tour.stay || 0);
  }
  /** One on or back, on the way they have chosen. */
  function step(by) {
    if (tour.aside?.kind === 'guess' && by > 0) return pass();
    if (tour.view === 3) return by > 0 ? go(tour.i + 1) || last() : go(Math.max(0, tour.i - 1));
    if (tour.view === 1) return by > 0 ? level(2) : go(tour.i);
    const way = ideaOf(tour.story), k = by > 0 ? way.find((q) => q > tour.i) : way.findLast((q) => q < tour.i);
    return k === undefined ? (by > 0 ? level(3) : go(tour.i)) : go(k);
  }
  /** Another explanation of the same family, as it was left. */
  function into(other) {
    quietDown();
    hush();
    tour = Object.assign(other, { lines: new Map(), playing: false, over: false, starved: false });
    return enter(tour.i < 0 ? 0 : tour.i), true;
  }

  /** Any moment of a scene, held still. @param k 0 to 1 of its sentence */
  function scrub(i, k) {
    if (tour.writing && !tour.story.ready(i, false)) return false;
    if (!tour.story.scenes[i] || !Number.isFinite(k)) return false;
    if (tour.playing) pause();
    quietDown();
    if (i !== tour.i || tour.over || tour.gone || tour.aside || tour.view !== 3) (tour.view = 3), (tour.playing = false), enter(i);
    Object.assign(tour, { at: Math.max(0, Math.min(1, k)) * tour.ms, scrubbed: true, pausedAt: Date.now() });
    tell({ scrub: stage().cues(tour.text, tour.seen, tour.marks) || {} });
    return true;
  }

  // ----------------------------------------------------- a guess before they are shown ---
  /** The question that comes before scene i, if they have not had it. */
  function guessAt(i) {
    const s = tour.story.scenes[i], g = tour.view === 3 && s?.guess && !tour.guesses?.has(i) && !tour.old ? readAsk(s.guess) : null;
    return g?.options.length > 1 ? g : null;
  }
  function wonder(i) {
    const g = guessAt(i), mine = tour;
    (tour.guesses ||= new Set()).add(i);
    Object.assign(tour, { playing: false, at: tour.ms, heardAt: Date.now(), aside: { kind: 'guess', i, q: g.q, options: g.options, ms: GUESS_MS }, truth: g });
    quietDown();
    tell();
    if (speaks()) speaker.say(`What do you think? ${g.q}`, { more: true });
    later(() => tour === mine && tour.aside?.i === i && there() && pass(), GUESS_MS + (speaks() ? g.q.length * SPOKEN_MS : 0));
  }
  /** What they think. It is no test: the next scene shows what is so. */
  function guessed(k) {
    const { aside, truth } = tour || {};
    if (aside?.kind !== 'guess' || !truth.options[k]) return null;
    tour.guessed = { i: aside.i, said: truth.options[k], right: k === truth.right, answer: truth.answer };
    tour.aside = { ...aside, got: k };
    quietDown();
    tell();
    later(() => tour?.aside?.i === aside.i && pass(), 700);
    return 'Let’s see.';
  }
  function pass() {
    const i = tour.aside.i;
    tour.aside = null;
    return go(i);
  }

  // --------------------------------------------------------------- what if it were gone ---
  /** The picture without a part. It is read out of the arrows, so it costs nothing. @returns what follows, in words, or '' */
  function take(name) {
    const w = tour && without(tour.story, name);
    if (!w) return '';
    pause();
    const has = (k) => tour.story.together(k).some(({ s, k: q }) => q <= k && net({ scenes: [s] }).nodes.some((n) => n.id === w.id)), { i } = tour, all = tour.story.scenes;
    let at = i;
    if (w.id && (all[i].kind || !all[i].lines.length || !has(i))) at = all.findLastIndex((s, k) => !s.kind && s.lines.length && tour.story.ready(k, !tour.writing) && has(k));
    const back = tour.aside?.back ?? i;
    (tour.playing = false), (tour.over = false), (tour.view = 3);
    if (at >= 0 && at !== i) enter(at);
    tour.gone = w.id ? w : null;
    tour.aside = { kind: 'without', name: w.name, text: w.text, sure: w.sure, back };
    tour.heardAt = Date.now();
    draw();
    tell();
    return `Without ${w.name}: ${w.text}`;
  }
  function whole() {
    if (tour?.aside?.kind !== 'without') return false;
    const { back } = tour.aside;
    if (back !== tour.i && tour.story.scenes[back]) return enter(back), true;
    (tour.gone = null), (tour.aside = null);
    draw();
    tell();
    return true;
  }
  /** The part they mean: by its name, or the one under the pointer. */
  function partOf(name) {
    if (!name) return tour.pointed && Date.now() - tour.pointed.at < POINT_MS ? tour.pointed.name : '';
    const g = net(tour.story).nodes.map((n) => n.label), all = [...new Set([...(tour.seen?.parts || []).map((p) => p.name), ...g, ...tour.story.without.map((w) => w.of)])];
    return all.find((n) => near(n, name)) || all.filter((n) => near(n.split(' ').at(-1), name)).find((n, _, l) => l.length === 1) || '';
  }

  /** What "that" is when they point at nothing: the part he has just spoken of, else the only one that could be meant. */
  function spokenOf() {
    const asked = recentPart(), { text = '', marks = [], ms = 0, seen } = tour;
    if (asked && partOf(asked)) return partOf(asked);
    const done = tour.over || !ms ? 1 : Math.min(1, (tour.playing && tour.started ? Date.now() - tour.started : tour.at || 0) / ms), upTo = Math.max(1, Math.ceil(text.length * done));
    const named = (list) => list.map((m) => (seen?.parts || []).find((p) => p.ids.join() === m.ids.join())?.name).filter(Boolean), told2 = named(marks.filter((m) => m.from < upTo)), all = told2.length ? told2 : named(marks), story = { title: tour.story.title, words: tour.story.world };
    // Among what was named, one whose inside is known; the latest first.
    return [...all].reverse().find((n) => readyFor('deeper', n, story)) || all.at(-1) || '';
  }

  function act(name, i) {
    if (!tour) return false;
    if (tour.over) tour.heardAt = Date.now();
    if (name === 'pause') return pause();
    if (name === 'play') return play();
    if (name === 'again') return go(tour.over ? 0 : tour.i);
    if (name === 'start') return (tour.view = 3), go(0);
    if (name === 'back') return step(-1);
    if (name === 'next') return step(1);
    if (name === 'go') return (tour.view = 3), go(i);
    if (name === 'level') return level(i);
    if (name === 'scrub') return scrub(i?.i, i?.k);
    if (name === 'guess') return !!guessed(i);
    if (name === 'whole') return whole();
    if (name === 'try') return tryIt();
    if (name === 'pair') return pair(i);
    if (name === 'lack') return deepen('', tour.i, { kind: 'whatif', about: `without ${String(i).slice(0, 80)}` }), true;
    if (name === 'home') return home(i);
    if (WANTS[name]) return deepen('', i ?? (tour.over ? -1 : tour.i), { kind: name }), true;
    if (name === 'ask') return invite(''), true;
    if (name === 'slower' || name === 'faster') return pace(SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(speed) + (name === 'faster' ? 1 : -1)))]);
    if (name === 'speed') return pace(SPEEDS.includes(i) ? i : SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]);
    if (name === 'usual') return pace(1);
    if (name === 'earlier') return go(tour.over ? tour.i : Math.max(0, tour.i - 1));
    if (name === 'answer') return !!answer(i);
    if (name === 'skip') return !!reveal();
    if (name === 'mine') return !!judged(!!i);
    if (name === 'another-ask') return ask(1);
    if (name === 'sheet') return sheet(!!i);
    if (['quiz', 'guide', 'practise'].includes(name)) return void keep(name), true;
    return false;
  }

  /** Two scenes beside each other. */
  function pair(two) {
    const all = tour.story.scenes;
    if (!Array.isArray(two) || two.length !== 2 || !two.every((k) => all[k]) || tour.writing) return false;
    pause();
    const seen = pages({ dark: board.isDark(), still: true });
    board.tell('canvas:spread', { i: tour.i, pair: two, scenes: seen.map(({ svg, title }) => ({ svg, title })) });
    return true;
  }

  /** The scenes in another order. @param o { from, to: 1 or -1 } | { from, before | after: another one } | { swap: [a, b] }, counted from 1, -1 is the last @returns the scene that was moved, where it is now, or null */
  function reorder({ from, to, before, after, swap }) {
    const all = tour?.story.scenes, n = all?.length || 0, at = (k) => (k === -1 ? n : k) - 1, ok = (k) => all[at(k)];
    if (!all || tour.writing || tour.i < 0 || ![from, before, after, ...(swap || [])].every((k) => k === undefined || ok(k))) return null;
    const now = all[tour.i], moved = all[at(swap ? swap[0] : from)], list = [...all];
    if (swap) [list[at(swap[0])], list[at(swap[1])]] = [all[at(swap[1])], moved];
    else {
      const next = before !== undefined ? all[at(before)] : after !== undefined ? all[at(after)] : null;
      if (next === moved) return null;
      list.splice(at(from), 1);
      list.splice(next ? list.indexOf(next) + (after !== undefined ? 1 : 0) : to === -1 ? list.length : 0, 0, moved);
    }
    all.splice(0, n, ...list);
    tour.i = all.indexOf(now);
    if (tour.playing && tour.lines.size > 1) go(tour.i); // the voice has the sentence already that would have come next
    else draw(), tell();
    return { title: moved.title, n: all.indexOf(moved) + 1, of: n };
  }

  /** On from the last scene, before it is all said: to the end. */
  function last() {
    if (tour.writing || tour.i < 0 || (tour.over && tour.check?.sheet)) return false;
    quietDown();
    hush();
    tour.lines.clear();
    end();
    return true;
  }

  /** How fast it is told, from here on. A sentence that is being spoken begins again. */
  function pace(to) {
    if (to === speed) return true;
    const was = speed;
    speed = to;
    if (!tour || tour.i < 0) return true;
    if (!tour.playing) {
      tour.ms = (tour.ms * was) / speed;
      tour.at = ((tour.at || 0) * was) / speed;
      tell();
    } else if (!speaks()) {
      const at = tour.started ? ((Date.now() - tour.started) * was) / speed : 0;
      clock(Date.now() - at, guess());
    } else {
      quietDown();
      hush();
      tour.lines.clear();
      tour.started = tour.at = 0;
      tour.asked = tour.i;
      speak();
    }
    return true;
  }

  /** Back from a deeper explanation to the one it came from, or to an earlier one on the way. */
  function home(k = (tour?.trail.length || 0) - 1) {
    const was = tour?.trail[k];
    if (!was) return false;
    quietDown();
    hush();
    const from = tour;
    was.way = { how: 'out' }; // the camera goes back the way it came
    into(was);
    if (from !== was) was.below = from; // they may want it again
    return true;
  }

  /**
   * More of it, their way: deeper, simpler, an example. What they have seen goes along, and what is to come of it.
   * @param name the part of the picture that is meant, if it is one  @param i the scene, or -1 for all of it
   */
  function deepen(name, i, { kind = 'deeper', about = '', said = '', fine = false } = {}) {
    const { story, trail } = tour, s = story.scenes[i], all = kind === 'on' || !s;
    const level = levelAfter(tour.level, kind), wishes = [...tour.wishes, said || WANTS[kind]('this', about)].slice(-4);
    const at = `${name ? `“${name}” in ` : ''}${all ? '' : `step ${i + 1}${s?.title ? `, “${s.title}”,` : ''} of `}the explanation “${story.title}”`;
    const scenes = story.scenes.map((x, k) => ({ title: x.title, kind: x.kind, say: x.say, parts: k === i ? story.frame(k, {}).parts.map((p) => p.name) : [] }));
    const brief = briefOf({ title: story.title, world: story.world, scenes, i: all ? -1 : i, part: name, trail: trail.map((t) => t.story.title), asked: tour.wishes, level, kind, about });
    const way = wayOf(kind, { name, i: all ? -1 : i, about, title: story.title, ids: name ? tour.seen?.parts.find((p) => p.name === name)?.ids : [] });
    pause();
    // They were in there before, or it is known here: nothing has to be asked for that.
    const kid = tour.kids?.get(way.key), ready = !kid && readyFor(kind, name, { fine, title: story.title, words: story.world + ' ' + scenes.map((x) => x.title).join(' ') });
    if (kid?.story.scenes.length) return (kid.way = way), into(kid), void play();
    deeper = Object.assign(tour, { next: { wishes, level, fine, way } });
    if (ready) return begin(ready.title), ready.lines.forEach((l) => tour.story.add(l)), (tour.old = true), void finish();
    board.tell('canvas:near', { ids: way.how === 'in' ? way.ids : [] });
    more.send(WANTS[kind](at, about), way.how === 'beside' ? `${brief}\n${STAYS[kind] || STAYS.all}` : brief);
  }
  /** Where the same can be turned and tried by hand, if there is a place for it. Asked once for each explanation. */
  function toTry() {
    const { lab } = ctx.parts, { story } = tour;
    if (!lab?.find) return null;
    if (tour.tries?.of !== story.title) {
      let is = null;
      try { is = lab.find(story.title); } catch (err) { console.error('explain:', err.message); }
      tour.tries = { of: story.title, is };
    }
    return tour.tries.is;
  }
  function tryIt() {
    const it = toTry();
    if (!it) return false;
    if (tour.playing) pause();
    tour.heardAt = Date.now();
    left = { title: tour.story.title, source: tour.story.source(), scene: tour.i };
    ctx.parts.lab.open({ id: it.id, part: partOf('') || undefined, from: { kind: 'explain', scene: tour.i, title: tour.story.title } });
    return true;
  }
  /** From there they come back to the scene they left. @param from what was given along */
  function back(from) {
    const scene = Number.isInteger(from?.scene) ? from.scene : 0;
    if (tour && tour.story.title === from?.title && there()) return go(tour.story.scenes[scene] ? scene : 0);
    if (!left || left.title !== from?.title) return false;
    return !!api.reopen(left.source, scene);
  }
  /** They want to ask something of their own: he listens, and there is a place to write it. */
  function invite(name) {
    pause();
    tour.heardAt = Date.now();
    tour.meant = name;
    const about = name || tour.story.scenes[tour.i]?.title;
    talk.emit('caption', { kind: 'say', text: about ? `What would you like to know about “${about}”?` : 'What would you like to know?' });
    ctx.type?.();
  }
  function question(name) {
    pause();
    tour.heardAt = Date.now();
    talk.submit?.(`What is “${name}” in the explanation “${tour.story.title}”?`);
  }

  // -------------------------------------------------------------------- at the end ---
  function ending() {
    const { story, check } = tour, a = check.list[check.k], got = check.got[check.k] || null;
    return {
      points: pointsOf(story), n: check.list.length, k: check.k, right: check.got.filter((g) => g?.state === 'right').length,
      ask: a ? { q: a.q, options: a.options } : null, got: got && { ...got, right: a.right, answer: a.answer, why: a.why },
      can: { quiz: canQuiz(), guide: !!ctx.parts['study-guides']?.from, practise: !!ctx.parts.sheets?.ask, try: !!toTry(), print: true },
    };
  }
  const canQuiz = () => !!ctx.parts.study?.decks && cardsOf(tour.story).length > 2;
  /** The question that waits for an answer. */
  const waits = () => (tour?.over && tour.check?.sheet && !tour.check.got[tour.check.k] && tour.check.list[tour.check.k]) || null;

  /** @param said the number of an option, or their words  @returns what he says to it, or null when it was no answer */
  function answer(said) {
    const a = waits(), { check } = tour || {};
    if (!a) return null;
    let state, chosen = -1;
    if (a.options.length) {
      chosen = Number.isInteger(said) ? said : optionIn(said, a.options);
      if (!a.options[chosen]) return null;
      state = chosen === a.right ? 'right' : 'wrong';
    } else if (typeof said !== 'string' || !said.trim()) return null;
    else state = markOpen(a, said);
    tour.heardAt = Date.now();
    check.got[check.k] = { state, chosen, said: typeof said === 'string' ? said.trim().slice(0, 200) : '' };
    tell();
    return words(a, state);
  }
  function words(a, state) {
    const why = a.why ? ` ${a.why}` : '', it = a.options.length ? `It’s ${LETTERS[a.right]}: ${a.answer}.`.replace(/([.!?])\.$/, '$1') : `The answer: ${a.answer}.`.replace(/([.!?])\.$/, '$1');
    if (state === 'right') return `Right.${why}`;
    if (state === 'almost') return `That’s a part of it. ${it}${why}`;
    if (state === 'unsure') return `I can’t tell for sure, so compare it yourself. ${it}${why}`;
    return `${state === 'wrong' ? 'Not quite. ' : ''}${it}${why}`;
  }
  /** They would rather see it. */
  function reveal() {
    const a = waits();
    if (!a) return null;
    tour.check.got[tour.check.k] = { state: 'shown', chosen: -1, said: '' };
    tell();
    return words(a, 'shown');
  }
  /** Where he could not tell, they say themselves whether they had it. */
  function judged(right) {
    const got = tour?.check?.got[tour.check.k];
    if (!tour?.over || !['unsure', 'almost'].includes(got?.state)) return null;
    got.state = right ? 'right' : 'wrong';
    got.own = true;
    tell();
    return right ? 'Good.' : 'Then it’s worth another look.';
  }
  function ask(by) {
    const { check } = tour, k = check ? check.k + by : -1;
    if (!check?.list[k]) return false;
    Object.assign(check, { k, sheet: true });
    tell();
    if (speaks() && !check.got[k]) speaker.say(check.list[k].q, { more: true });
    return true;
  }
  /** The ending over the last picture, or the picture alone again. */
  function sheet(on) {
    if (!tour?.over || !tour.check) return false;
    tour.check.sheet = on;
    tell();
    return true;
  }
  /** Something to keep of it, where the part for that is there. @returns what he says */
  async function keep(what) {
    const { story } = tour, title = story.title || 'Explanation', { study, sheets, 'study-guides': guides } = ctx.parts;
    pause();
    const told = (text) => (talk.emit('caption', { kind: 'done', text }), text);
    try {
      // Both take a while: they say so at once, and tell themselves when it is there.
      if (what === 'guide') return told((await guides.from({ title, text: textOf(story) }))?.answer || `“${title}” is among your study guides.`);
      if (what === 'practise') return told(sheets.ask({ topic: title, text: textOf(story) }, `I’m making a worksheet on “${title}”. The first questions are there in a moment.`).answer);
      if (study.exam?.going) throw new Error('An exam is going on. Hand it in first, or leave it.');
      const { decks, quiz } = study, cards = cardsOf(story), name = title.slice(0, 80);
      const had = decks.named?.(name), deck = had?.name === name ? had : null, known = new Set(deck?.cards.map((c) => c.q)), fresh = cards.filter((c) => !known.has(c.q));
      if (deck && fresh.length) decks.extend(deck, fresh);
      const q = quiz.start([deck || decks.add({ name, source: 'An explanation', left: '', cards })], { all: true });
      ctx.home?.open?.('study');
      return told(`${cards.length} cards on “${title}”, which come back when it’s time. The first one:\n${q}`);
    } catch (e) {
      console.error('After an explanation:', e.message);
      return told(e.spoken || (e.name === 'Error' && !e.code) ? e.message : 'That didn’t work just now. The explanation is still here.'); // what the others say is for them to read
    }
  }

  // They speak, or someone else has him say something: he falls silent. A cough is no reason to stop for good.
  speaker?.on('silence', () => {
    if (!own && tour?.aside?.kind === 'guess') {
      const mine = tour, { i } = tour.aside;
      quietDown(); // perhaps they answer
      return void later(() => tour === mine && tour.aside?.i === i && there() && !talk.speaking && pass(), GUESS_MS);
    }
    if (own || !tour?.playing || !there()) return;
    const mine = tour, { epoch, request } = talk, from = Date.now();
    pause();
    const look = () => {
      if (tour !== mine || tour.playing || talk.epoch !== epoch || talk.request !== request || !there() || Date.now() - from > 20000) return;
      if (talk.speaking || talk.held || talk.spoken?.length || agent.running) return void later(look, 700);
      play();
    };
    later(look, COUGH_MS);
  });
  talk.on?.('stopped', () => {
    if (!tour) return;
    tour.stop?.abort();
    pause();
    quietDown(); // stopped is stopped
  });
  agent.on?.('finished', () => {
    if (!tour?.writing) return;
    try {
      finish(); // cut off: what there is can still be told
    } catch {}
  });
  board.onChange((now) => {
    if (!tour || now?.id === tour.id) return;
    if (tour.i < 0) return void (tour.away = !!(tour.grown || tour.covered)); // put away before it had begun: it stays away
    if (tour.playing) pause();
  });
  board.onLook(() => there() && !tour.writing && draw());
  board.onValue(({ id, name, value, done }) => {
    if (!there() || id !== tour.id || done) return;
    tour.values = { ...tour.values, [name]: value };
    if (tour.playing) pause(); // they are trying something out
    draw({ live: true });
  });
  board.listen('play', ({ id, name, i }) => tour?.id === id && act(name, i));
  board.listen('point', ({ id, name }) => {
    if (tour?.id === id && typeof name === 'string') tour.pointed = { name: name.slice(0, 80), at: Date.now() };
  });
  board.listen('ask', ({ id, how, name }) => {
    if (tour?.id !== id || typeof name !== 'string') return;
    name = name.replace(/\s+/g, ' ').slice(0, 80);
    if (how === 'without') return void take(name);
    if (WANTS[how]) deepen(name, tour.i, { kind: how });
    else if (how === 'own') invite(name);
    else question(name);
  });

  // ------------------------------------------------------------------ what they say ---
  const about = () => there() && tour.i >= 0;
  const latest = turnOf(agent);
  /** Is it still what they talk about, or has he told them something else meanwhile? */
  const itsTurn = () => {
    const told = more.lastTold();
    return !told || told.board || !told.tells || tour.playing || /\bexplanation “/.test(told.asked);
  };
  const says = (answer) => ({ care: 'soon', run: async () => (typeof answer === 'function' ? { answer: (await answer()) || '' } : { answer }) });

  /** "What does that word mean?" The new words of an explanation have their meaning with them. */
  function wordOf(text) {
    const t = plain(text), all = termsOf(tour.story), here = tour.story.scenes[tour.i]?.terms || [];
    const that = /^(?:what(?:'s| is| does| did)?|explain|define)(?: the meaning of)? (?:that|this|the)(?: last| new)? (?:word|term|name)(?: (?:mean|again))?$/.test(t);
    if (that) {
      const so = tour.text.toLowerCase().slice(0, tour.playing && tour.ms ? Math.ceil((tour.text.length * (Date.now() - tour.started)) / tour.ms) : undefined);
      return here.map((w) => ({ w, at: so.lastIndexOf(w.of.toLowerCase()) })).sort((a, b) => b.at - a.at)[0]?.w || all.filter((w) => w.i <= tour.i).at(-1) || null;
    }
    const m = /^(?:what(?:'s| is| are| does| do)|define|explain|meaning of|the meaning of)(?: the meaning of)?(?: (?:a|an|the))? (.{2,50}?)(?: (?:mean|means|again|stand for))?$/.exec(t);
    return (m && all.find((w) => [w.of.toLowerCase(), `${w.of.toLowerCase()}s`].includes(m[1]))) || null;
  }

  const KEEPS = [
    [/^(?:quiz|test|check|examine) me(?: (?:on|about) (?:this|that|it|the explanation|what (?:you|i|we) (?:just )?(?:explained|learned|told me|said)))?$|^(?:ask me (?:some |a few )?questions(?: (?:on|about) (?:this|that|it))?)$|^(?:make|turn) (?:me )?(?:flash ?cards?|cards)(?: (?:of|from|out of|on|about) (?:this|that|it|the explanation))?$|^(?:make|turn) (?:this|that|it) into (?:flash ?)?cards$/, 'quiz'],
    [/^(?:save|keep|turn|make) (?:(?:this|that|it|the explanation) )?(?:as |into )?(?:me )?an? study guide(?: (?:of|from|out of|on|about) (?:this|that|it))?$/, 'guide'],
    [/^(?:practi[sc]e(?: (?:this|that|it))?|(?:let me|i want to) practi[sc]e(?: (?:this|that|it))?|(?:give|make) me (?:some |a few )?(?:practi[sc]e (?:problems|questions|tasks)|exercises|(?:a )?worksheet)(?: (?:on|about|for|of) (?:this|that|it))?|(?:make )?an? worksheet (?:on|about|of|from) (?:this|that|it))$/, 'practise'],
  ];
  const keeps = {
    order: 8.4, // before the cards, for which "quiz me on this" is about what is marked or in front
    match(text, { running } = {}) {
      if ((running && tour?.writing) || !about() || !itsTurn()) return null;
      const what = KEEPS.find(([re]) => re.test(plain(text)))?.[1];
      if (!what || latest.later('explain', text)) return null;
      if (what === 'quiz' ? canQuiz() : what === 'guide' ? ctx.parts['study-guides']?.from : ctx.parts.sheets?.ask) return { care: 'soon', run: async () => (await keep(what), true) };
      if (what !== 'quiz') return null;
      // Too little for cards: its own questions then.
      return tour.writing || !asksOf(tour.story).length ? null : says(() => {
        Object.assign(tour, { check: { list: asksOf(tour.story), k: 0, got: [], sheet: false } });
        if (!tour.over) pause(), tour.lines.clear(), Object.assign(tour, { over: true });
        tour.check.sheet = true;
        tour.heardAt = Date.now();
        tell();
        return tour.check.list[0].q;
      });
    },
  };
  talk.use?.(keeps);
  const TRY = /^(?:(?:can|could|may) i (?:try|play with|do) (?:it|this|that)(?: (?:myself|out|out myself|for myself))?|(?:let|i want to|i'd like to|i would like to)(?: me)? (?:try|play with) (?:it|this|that)(?: (?:myself|out|out myself|for myself))?|try (?:it|this|that) (?:myself|out)|try it yourself)$/;
  let wondering = false; // whoever is asked whether he knows a sentence asks the explanation as well
  const knownElsewhere = (text) => {
    if (wondering) return true;
    wondering = true;
    try {
      return !!talk.knows?.(text);
    } finally {
      wondering = false;
    }
  };
  const steers = {
    order: 15, // before the jobs, for which "again" and "go on" mean something else
    match(text, { running } = {}) {
      if (!there()) return null;
      if (about() && !running && itsTurn()) {
        if (TRY.test(plain(text)) && toTry()) return { care: 'soon', run: async () => (tryIt() ? { answer: '' } : null) };
        const depth = levelIn(text), two = pairIn(text), it = partIn(text), part = it && (partOf(it.name) || (it.here ? spokenOf() : ''));
        if (tour.aside?.kind === 'guess' && optionIn(text, tour.truth.options) >= 0) return says(() => guessed(optionIn(text, tour.truth.options)));
        if (putBack(text) && tour.aside?.kind === 'without') return says(() => (whole(), ''));
        if (two && tour.story.scenes[two[0]] && tour.story.scenes[two[1]]) return says(() => (pair(two), ''));
        if (depth) return { care: 'soon', run: async () => (level(depth) ? { answer: '' } : null) };
        // A part by its name, or "this" for the one they point at.
        if (part && it.how === 'without' && without(tour.story, part)) return says(() => take(part));
        if (it?.how === 'deeper' && !part && it.name && !/^(?:open|look into|go into)\b/.test(plain(text)) && (it.name.match(/\p{L}{3,}/gu) || ['']).every(ofThis)) return { care: 'soon', run: async () => (deepen(it.name, tour.i, { said: text }), true) }; // it was told of, though it is no part of this picture
        if (besideIn(text)) return { care: 'soon', run: async () => (deepen('', tour.over ? -1 : tour.i, { kind: 'compare', about: besideIn(text), said: text }), true) };
        if (part && it.how === 'deeper') return { care: 'soon', run: async () => (deepen(part, tour.i, { said: text }), true) };
        if (part && it.how === 'what' && (!it.name || (told(part).what && !tour.story.scenes.some((q) => q.terms?.some((w) => near(w.of, part)))))) return { care: 'soon', run: async () => {
          const k = told(part);
          if (!k.what) return question(part), true;
          pause();
          return { answer: `${part}: ${k.what}` };
        } };
      }
      const found = tourPhrase(text, { playing: tour.playing, over: tour.over, steps: tour.story.scenes.length, titles: tour.story.scenes.map((s) => s.title), asks: tour.over && tour.check?.sheet });
      if (found && !(found.act === 'home' && !tour.trail.length)) {
        if (found.act === 'skip' && !waits()) return null;
        return { care: 'soon', run: async () => (found.act === 'skip' ? { answer: reveal() } : act(found.act, found.i) ? { answer: '' } : found.act === 'another-ask' ? { answer: 'That was the last question.' } : null) };
      }
      if (!about() || !itsTurn()) return null;
      const word = wordOf(text);
      if (word) return says(`${word.of.charAt(0).toUpperCase()}${word.of.slice(1)}: ${word.text.replace(/([^.!?…])$/, '$1.')}`);
      const lately = Date.now() - (tour.heardAt || 0) < 10 * 60e3; // later on a "B" is about something else
      const got = tour.over && lately && tour.check?.got[tour.check.k], open = lately ? waits() : null;
      if (['unsure', 'almost'].includes(got?.state)) {
        const mine = /^(?:(?:i (?:had|got) (?:it|that)|that's what i (?:said|meant)|(?:count (?:it|that) (?:as )?)?(?:right|correct)|yes i had it)|(no|not (?:yet|really|quite)|i didn't|wrong|count (?:it|that) (?:as )?wrong))$/.exec(plain(text) || String(text).toLowerCase().trim());
        if (mine) return says(() => judged(!mine[1]));
      }
      if (open?.options.length && optionIn(text, open.options) >= 0) return says(() => answer(text));
      // More of it, one way or another.
      const wish = moreOf(text), if_ = !wish && supposed(text);
      if (wish?.kind === 'meaning' && !running) return { care: 'soon', run: async () => (pause(), (tour.heardAt = Date.now()), talk.answer?.(text), true) }; // a short answer, which knows what is on the board
      // A simpler way through it may be there already.
      if (wish?.kind === 'simpler' && wish.i === undefined && tour.view === 3 && !tour.writing && !tour.eased && tour.story.scenes.some((s) => s.kind === 'like')) return { care: 'soon', run: async () => ((tour.eased = true), level(2) ? { answer: '' } : null) };
      if (wish && (wish.i === undefined || tour.story.scenes[wish.i])) return { care: 'soon', run: async () => (deepen(wish.i === undefined ? recentPart() : '', wish.i ?? (tour.over && !recentPart() ? -1 : tour.i), { kind: wish.kind === 'on' && !tour.over ? 'deeper' : wish.kind, about: wish.about, said: text }), true) };
      if (if_ && !running && ofThis(if_)) return { care: 'soon', run: async () => (deepen('', tour.over ? -1 : tour.i, { kind: 'whatif', about: if_, said: text }), true) };
      // In their own words, when a question is open that asks for it, and nobody else knows what to do with it.
      if (open && !open.options.length && !running && !/\?\s*$/.test(text) && text.length < 200 && !HELP.test(plain(text)) && !knownElsewhere(text) && !isQuestion(text)) {
        const state = markOpen(open, text), theirs = Date.now() - (tour.heardAt || 0) < 90e3;
        if (state !== 'unsure' || (theirs && !COMMAND.test(plain(text)))) return says(() => answer(text));
      }
      return null;
    },
  };
  talk.use?.(steers);
  // While it is being told, nothing is nearer to them.
  latest.add('explain', { at: () => (!about() ? 0 : tour.playing ? Infinity : Math.max(tour.heardAt || 0, tour.pausedAt || 0)), takes: (text, o) => !!(keeps.match(text, o) || steers.match(text, o)) });
  const HELP = /^(?:(?:give me |i need )?(?:an?(?:other)? |some |the )?(?:little )?(?:hint|clue|help)|help me)$/;
  const COMMAND = /^(?:open|close|play|stop|start|show|send|write|type|search|find|look|go|make|create|set|turn|call|remind|add|delete|move|copy|paste|click|press|scroll|put|take|save|read|tell|give|check|mute|remove|rename|print|book|buy|order)\b/;
  /** The part they have just asked about, which "tell me more" means then. */
  function recentPart() {
    const m = /^What is “(.+)” in the explanation “/.exec(more.lastTold()?.asked || '');
    return m && Date.now() - (tour.heardAt || 0) < ASIDE_MS ? m[1] : '';
  }
  const COMMON = /^(?:the|and|for|was|are|but|not|you|how|why|who|can|had|has|did|all|any|one|two|out|off|now|get|got|too|its|our|his|her|say|see|use|way|new|old|big|than|over|does|will|there|were|have|that|this|them|they|then|when|with|would|could|never|always|more|less|only|into|from|what|about|your|does|just|some|step|works?|make[sn]?|much|many|very)$/;
  /** Does a sentence speak of what is on the board? */
  function ofThis(text) {
    const t = String(text).toLowerCase(), { story } = tour;
    if (/\b(?:it|its|that|this|they|them|these|those)\b/.test(t)) return true;
    const known = new Set(`${story.title} ${story.scenes.map((s) => `${s.title} ${s.lines.join(' ')} ${s.say}`).join(' ')}`.toLowerCase().match(/[\p{L}]{3,}/gu) || []);
    return (t.match(/[\p{L}]{3,}/gu) || []).some((w) => !COMMON.test(w) && (known.has(w) || known.has(w.replace(/s$/, ''))));
  }
  // A small question in between is answered shortly, by one who knows what they are looking at.
  if (talk.chat) {
    const before = talk.chat.lore;
    talk.chat.lore = (text) => {
      const line = about() && (tour.playing || Date.now() - Math.max(tour.heardAt || 0, tour.pausedAt || 0) < ASIDE_MS) && (/\bexplanation “/.test(text) || ofThis(text)) ? besideOf({ title: tour.story.title, i: tour.i, scene: tour.story.scenes[tour.i] }) : '';
      if (line) tour.heardAt = Date.now();
      return [before?.(text), line].filter(Boolean).join(' ');
    };
  }

  const showing = require('../showme/show')(ctx); // the steps that are shown on the screen itself
  const api = {
    begin, add, finish, act, reorder, take,
    writing: () => !!tour?.writing,
    now: () => (tour ? { id: tour.id, title: tour.story.title, i: tour.i, scenes: tour.story.scenes, playing: tour.playing, over: tour.over, view: tour.view, aside: tour.aside, text: tour.text, ms: tour.ms, marks: tour.marks } : null),
    /** Something else for the board: the wish as they see it, and what it is about for the one who draws. */
    about: (text, brief) => more.send(text, brief),
    lastTold: () => more.lastTold(),
    /** From the shelf: plays it again. */
    reopen(source, from = 0) {
      const [head, ...lines] = String(source).split('\n');
      begin(head.replace(/^explain\s*/, ''));
      tour.old = true; // it was whole then, and they have had its questions
      lines.forEach((l) => tour.story.add(l.replace(/^\| ?/, '')));
      if (tour.story.scenes[from]) tour.from = from;
      finish();
      return tour.id;
    },
    back,
  };
  return (agent.explainer = Object.assign(showing, api));
};
