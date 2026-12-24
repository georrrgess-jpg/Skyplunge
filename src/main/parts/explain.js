'use strict';
// Plays an explanation on the board: draws a scene while its sentence is spoken,
// lights up the part that is spoken of, and goes on when the sentence is over.
// The voice sets the pace; without one the captions do. It plays by itself, so
// the model is long done with it, and stopping, going back or on costs nothing.
const { Story, mentions } = require('../drawing/story');
const { tourPhrase } = require('../drawing/tour');
const { sleep, Aborted } = require('../input');

const BYTES_PER_MS = 48;
const LETTER_MS = 58, SHORTEST = 2600; // for reading what is not spoken
const SPOKEN_MS = 66; // a letter, spoken, until the voice says how long it takes
const GROW_MS = 220; // between two looks at the scene that is being written
const GAP_MS = 320; // between two scenes
const LATE_MS = 7000; // a voice that has not begun by then will not
const COUGH_MS = 2600; // they said something, but asked for nothing
const TRAIL = 6;

module.exports = (ctx) => {
  const { agent, talk, speaker } = ctx, board = ctx.parts?.canvas;
  if (!board) return {};
  let tour = null, count = 0, own = false; // own: the voice was stopped from here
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
    quietDown();
    hush();
    tour = { id: `explain${++count}`, story: new Story(title), i: -1, playing: true, over: false, writing: true, lines: new Map(), values: {}, trail: deeper ? [...deeper.trail, deeper].slice(-TRAIL) : [] };
    deeper = null;
    agent.holo?.close?.(); // it would stand in front of the board
    board.warm();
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
      tour = null;
      throw new Error('the scenes are missing; write "| # Scene title", its lines, and "| say ..." for each');
    }
    proceed();
    if (there()) tell();
    return tour.story.problems;
  }

  /** More has been written: begins, or goes on where it had to wait. */
  function proceed() {
    const { story, writing } = tour;
    if (tour.away) return;
    if (tour.i < 0) return void (story.ready(0, !writing) ? enter(0) : grow());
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
        board.show({ id: mine.id, kind: 'diagram', title: mine.story.title || 'Explanation', source: mine.story.source(), svg: f.svg, scene: f.scene, parts: f.parts, talks: true, growing: true });
      } catch {} // half a scene may make no sense yet
    }, tour.grown ? GROW_MS : 0);
  }

  // ------------------------------------------------------------------- the clock ---
  /** Scene i, from its beginning. @param line the voice line that has begun with it */
  function enter(i, line = null) {
    if (!tour?.story.scenes[i]) return;
    quietDown();
    if (!line) tour.lines.clear();
    Object.assign(tour, { i, over: false, starved: false, wanted: 0, text: tour.story.spoken(i) });
    tour.started = tour.ended = 0;
    draw();
    if (line) clock(line.start, line.end ? line.ms : guess(), line);
    else if (tour.playing) speak();
    else (tour.ms = guess()), (tour.at = 0), tell();
  }

  function draw({ live = false } = {}) {
    const { story, i, id } = tour;
    const f = story.frame(i, { dark: board.isDark(), accent: board.accent(), values: tour.values, picture: tour.picture });
    tour.marks = mentions(tour.text, f.parts);
    tour.seen = f;
    board.show({ id, kind: 'diagram', title: story.title || 'Explanation', source: story.source(), svg: f.svg, scene: f.scene, parts: f.parts, talks: true, live, pages });
  }

  /** All of it, for a file. */
  function pages(look) {
    const { story, values } = tour;
    return story.scenes.map((s, i) => {
      const f = story.frame(i, { accent: board.accent(), values, picture: tour.picture, ...look });
      return { scene: f.scene, svg: f.svg, text: story.spoken(i), marks: mentions(story.spoken(i), f.parts), title: s.title };
    });
  }

  const guess = () => Math.max(SHORTEST, tour.text.length * (speaks() ? SPOKEN_MS : LETTER_MS) + 700);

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
    const line = { j, text: tour.story.spoken(j), start: 0, ms: 0 };
    tour.lines.set(speaker.next, line);
    tour.asked = j;
    speaker.say(line.text, { more: true });
    return line;
  }

  /** The next sentence is made while this one is still being spoken, so that there is no pause for it. */
  function ahead() {
    if (!tour.playing || !speaks() || speaker.mode() !== 'natural' || tour.byWindows || !tour.done || tour.asked > tour.i) return;
    if (tour.story.ready(tour.i + 1, !tour.writing)) order(tour.i + 1);
  }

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
      return void (tour.timer = later(() => tour?.playing && line && !line.start && ((tour.asked = tour.i), enter(tour.i + 1)), LATE_MS));
    }
    if (tour.story.ready(tour.i + 1, !tour.writing)) return enter(tour.i + 1);
    if (tour.writing) return void (tour.starved = true);
    end();
  }

  function end() {
    Object.assign(tour, { over: true, playing: false, starved: false });
    tell();
  }

  function tell(set = {}) {
    if (!tour || tour.i < 0) return;
    const { id, i, story, text, marks, ms, playing, over, writing, trail } = tour;
    if (tour.playing && tour.started) tour.at = Date.now() - tour.started;
    board.tell('canvas:talk', { id, i, n: story.scenes.length, titles: story.scenes.map((s) => s.title), text, marks, ms, at: tour.at || 0, playing, hold: playing && !tour.started, over, more: writing, home: trail.at(-1)?.story.title || '', ...set });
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
    line.ms = Math.max(SHORTEST, text.length * 72);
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
    if (!tour?.playing) return false;
    tell(); // so that `at` is right
    tour.at = tour.started ? Math.min(tour.ms, Date.now() - tour.started) : 0;
    tour.playing = false;
    quietDown();
    hush();
    tour.lines.clear();
    tell();
    return true;
  }

  function play() {
    if (!tour || tour.i < 0) return false;
    if (tour.over) return go(0);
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

  function act(name, i) {
    if (!tour) return false;
    if (name === 'pause') return pause();
    if (name === 'play') return play();
    if (name === 'again') return go(tour.over ? 0 : tour.i);
    if (name === 'start') return go(0);
    if (name === 'back') return go(Math.max(0, tour.i - 1));
    if (name === 'next') return go(tour.i + 1);
    if (name === 'go') return go(i);
    if (name === 'home') return home();
    if (name === 'deeper') return deepen('', i ?? tour.i), true;
    return false;
  }

  /** Back from a deeper explanation to the one it came from. */
  function home() {
    const was = tour?.trail.at(-1);
    if (!was) return false;
    quietDown();
    hush();
    tour = Object.assign(was, { lines: new Map(), playing: false, over: false, starved: false });
    enter(tour.i);
    return true;
  }

  /** Sent as if they had said it, so that it counts, costs and is remembered like anything they ask. */
  function deepen(name, i) {
    const { story } = tour, s = story.scenes[i];
    pause();
    deeper = tour;
    talk.submit?.(`Go deeper on ${name ? `“${name}” in ` : ''}step ${i + 1}${s?.title ? `, “${s.title}”,` : ''} of the explanation “${story.title}”`);
  }
  function question(name) {
    pause();
    talk.submit?.(`What is “${name}” in the explanation “${tour.story.title}”?`);
  }

  // They speak, or someone else has him say something: he falls silent. A cough is no reason to stop for good.
  speaker?.on('silence', () => {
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
    if (tour.i < 0) return void (tour.away = !!tour.grown); // put away before it had begun: it stays away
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
  board.listen('ask', ({ id, how, name }) => {
    if (tour?.id !== id || typeof name !== 'string') return;
    name = name.replace(/\s+/g, ' ').slice(0, 80);
    if (how === 'deeper') deepen(name, tour.i);
    else question(name);
  });

  talk.use?.({
    order: 15, // before the jobs, for which "again" and "go on" mean something else
    match(text) {
      if (!there()) return null;
      const found = tourPhrase(text, { playing: tour.playing, steps: tour.story.scenes.length });
      if (!found) return null;
      return { care: 'soon', run: async () => (act(found.act, found.i) ? { answer: '' } : null) };
    },
  });

  // ------------------------------------------------------------- show me how ---
  const PAD = 8, WAIT_MS = 90000;
  let steps = 0;
  const overlay = () => ctx.windows?.().overlay;
  /** The screen goes dim but for one thing, and the pointer glides to it. @param hit what was found: its middle and its size, in dots of the screen */
  function spot(hit, words) {
    const win = overlay(), w = Math.max(24, hit.w || 40), h = Math.max(20, hit.h || 28);
    const a = ctx.toDip({ x: hit.x - w / 2, y: hit.y - h / 2 }), b = ctx.toDip({ x: hit.x + w / 2, y: hit.y + h / 2 });
    const { bounds } = ctx.screen.getDisplayNearestPoint(a), at = win.getBounds();
    if (at.x !== bounds.x || at.y !== bounds.y) win.setBounds({ ...bounds, height: bounds.height - 1 });
    talk.inked = true; // so that it goes when marks on the screen go
    ctx.send(win, 'draw', { op: 'spot', n: ++steps, label: String(words || '').slice(0, 160), x: a.x - bounds.x, y: a.y - bounds.y, w: b.x - a.x, h: b.y - a.y });
  }
  function dark(on) {
    if (on) return;
    steps = 0;
    ctx.send(overlay(), 'draw', { op: 'spot', off: true });
  }
  agent.on?.('finished', () => steps && dark(false));
  talk.on?.('clear', () => (steps = 0));

  /**
   * Waits until they have clicked it. Pointing at it is not clicking, and neither is moving about.
   * @returns 'there', 'elsewhere' when they went another way, or 'nothing'
   */
  async function clicked(hit, signal) {
    const { input } = ctx, w = Math.max(24, hit.w || 40) / 2 + PAD, h = Math.max(20, hit.h || 28) / 2 + PAD;
    const within = (p) => Math.abs(p.x - hit.x) <= w && Math.abs(p.y - hit.y) <= h;
    const title = input.foregroundTitle?.(), front = input.foreground?.();
    let done = '', near = false, away = 0;
    const heard = (p) => {
      if (!p || !Number.isFinite(p.x)) return;
      near = within(p);
      if (!p.pressed) return;
      if (near) done = 'there';
      else away ||= Date.now();
    };
    input.on('user', heard);
    try {
      for (const end = Date.now() + WAIT_MS; !done && Date.now() < end; ) {
        await sleep(60);
        if (signal.aborted) throw new Aborted();
        // Another window or title while the pointer was on it: it was clicked between two looks.
        if (!done && (input.foregroundTitle?.() !== title || input.foreground?.() !== front)) done = near ? 'there' : 'elsewhere';
        // They clicked beside it. That matters only if it is gone from the screen since.
        if (!done && away && Date.now() - away > 900) {
          away = 0;
          const still = await agent.findNamed([hit.name || hit.wanted], signal, { tries: 1, exact: true }).catch((e) => {
            if (e instanceof Aborted) throw e;
          });
          if (!still && !done) done = 'elsewhere';
        }
      }
    } finally {
      input.off('user', heard);
    }
    return done || 'nothing';
  }

  const api = {
    begin, add, finish, act, spot, dark, clicked,
    writing: () => !!tour?.writing,
    now: () => (tour ? { id: tour.id, title: tour.story.title, i: tour.i, scenes: tour.story.scenes, playing: tour.playing, over: tour.over, text: tour.text, ms: tour.ms, marks: tour.marks } : null),
    /** From the shelf: plays it again. */
    reopen(source) {
      const [head, ...lines] = String(source).split('\n');
      begin(head.replace(/^explain\s*/, ''));
      lines.forEach((l) => tour.story.add(l.replace(/^\| ?/, '')));
      finish();
      return tour.id;
    },
  };
  agent.explainer = api;
  return api;
};
