'use strict';
// Study guides: notes, a file, what is copied, a deck of cards or a topic becomes a guide that is good to read, with its cheat
// sheet; each part can be told simpler or deeper, and be explained back to him. How they are written, checked, kept and printed
// is in ../study-guides; here they get their voice and their page.
const fs = require('fs/promises');
const { saveExport, shareExports } = require('../save-once');
const os = require('os');
const path = require('path');
const { Guides, level, grasp, minutes } = require('../study-guides/store');
const { write, retell, mnemonic, WAYS } = require('../study-guides/maker');
const { listen, verdict } = require('../study-guides/teach');
const { flat } = require('../study-guides/check');
const { understand, within, teaching: heard, ending } = require('../study-guides/phrases');
const paper = require('../study-guides/paper');
const { plan } = require('../local');
const turnOf = require('../learn/turn');
const onBoard = require('../learn/board');

const LATELY_MS = 5 * 60e3; // so long after reading aloud, "next" is still about the guide
const IDLE_MS = 10 * 60e3; // so long he waits while they explain
const WAIT_MS = 25e3; // after so long a silence he asks whether that was all
const TYPED = 14; // words: an explanation that is typed in one go is a whole one
const NOTED = new Set(['notes', 'deck']);
const FOR_OTHERS = /^(?:(?:hey|ok|okay|please|bob|can you|could you|would you|will you)[ ,]+)*(?:open|close|play|pause|turn|stop|next|previous|skip|take|put|add|print|check|volume|louder|quieter|save|snooze|set|write|send|type|click|press|search|google|find|show|tell me|give|translate|summari[sz]e|remind|call|text|e-?mail|message|start|launch|switch|mute|delete|rename|draw|make|create|read|scroll|copy|paste|cancel|order|buy|book|schedule|what|who|when|where|how|which|is|are|do|does|did|can|will)\b/i;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const words = (s) => String(s).split(/\s+/).filter(Boolean).length;
/** Paper is Letter in some countries and A4 in the others. */
const a4 = (app) => !/^(?:US|CA|MX|PH)$/.test(app?.getLocaleCountryCode?.() || 'US');

module.exports = (ctx) => {
  const { app, agent, talk, settings, home, parts = {}, onQuit } = ctx;
  const { once, source, subject, figure, spoken } = parts.learn;
  const guides = new Guides(path.join(app.getPath('userData'), 'study-guides.json'), ctx.guides);
  const print = ctx.printGuide || paper.print;
  guides.sweep();
  let making = null; // { name, guide, done, all, stop }
  let reading = null; // { guide, part, shown: it is on the page, aloud: when it was read out last }
  let teach = null; // { guide, part, name, points, text, told, before, stage: 'tell' | 'judging' | 'ask' | 'done', result, was, at, stop }
  let fresh = null; // what the page is to open: { id, part, sheet, teach }
  const busy = new Map(), revs = new Map(), drawn = new Map();

  // --- being heard --------------------------------------------------------------------------------
  const tell = (text, voice) => void (talk.active && text && talk.emit('caption', { kind: 'done', text, ...(voice === undefined ? {} : { voice }), by: null }));
  const told = (text, voice) => ({ answer: text, ...(voice === undefined ? {} : { voice }) });
  const needKey = () => { if (!settings.key()) throw new Error('For that I need your OpenAI key. You can add it in Settings.'); };

  // --- how it looks on the page ----------------------------------------------------------------------
  /** Drawing takes a moment, and the same ones are asked for again and again. */
  function draw(f, hue = f?.hue) {
    if (!f) return null;
    const key = JSON.stringify([f.kind, f.title, f.lines, hue]);
    if (!drawn.has(key)) {
      if (drawn.size > 150) drawn.delete(drawn.keys().next().value);
      drawn.set(key, figure({ ...f, hue }));
    }
    const d = drawn.get(key);
    return d && { ...d, ...(f.own && { own: true }) };
  }
  const shownPart = (p, hue) => ({ ...p, figure: draw(p.figure, hue), level: level(p), ways: Object.fromEntries(Object.entries(p.ways).map(([k, w]) => [k, { ...w, figure: draw(w.figure, hue) }])) });
  const card = (g) => ({
    id: g.id, title: g.title, idea: g.idea, kind: g.kind, source: g.source, left: g.left, made: g.made, at: g.at, here: g.here, todo: g.todo !== null && making?.guide !== g.id,
    count: g.parts.length, seen: g.parts.filter((p) => p.seen).length, known: g.parts.filter((p) => p.know === 'yes' || level(p) >= 0.8).length, grasp: grasp(g), minutes: minutes(g), rev: revs.get(g.id) || 0,
  });
  const whole = (g, look = subject(g.title, g.idea)) => ({ ...card(g), look, noted: NOTED.has(g.kind), play: !!ctx.parts?.lab?.find(g.title), parts: g.parts.map((p) => shownPart(p, look.hue)) });
  const teachView = () => teach && {
    guide: teach.guide?.id || '', part: teach.part?.id || '', name: teach.name, stage: teach.stage, told: teach.told.join(' '), ask: teach.before?.ask || '', result: teach.result, was: teach.was,
    history: teach.part ? teach.part.taught.map((t) => t.score) : [],
  };
  const view = () => ({
    guides: guides.all.map(card), making: making && { name: making.name, guide: making.guide, done: making.done, all: making.all, sheet: making.sheet },
    teaching: teachView(), field: guides.field, hasKey: !!settings.key(), trouble: guides.trouble, undo: guides.bin.length > 0, show: fresh, practise: typeof parts.sheets?.ask === 'function',
    decks: (parts.study?.decks?.decks || []).map((d) => ({ id: d.id, name: d.name, count: d.cards.length })),
  });
  let telling = null;
  function changed(guide) {
    if (guide) revs.set(guide.id, (revs.get(guide.id) || 0) + 1);
    telling ||= setTimeout(() => ((telling = null), home.tell('guides', view())), 40);
  }
  guides.on('change', changed);
  function open(guide, more = {}) {
    fresh = { id: guide.id, ...more };
    home.open('guides');
    changed();
  }

  // --- writing one ---------------------------------------------------------------------------------
  const fromFile = (file) => async (signal) => ({ kind: 'notes', ...(await source.readFile(file, signal)), name: source.nameOf(file), source: path.basename(file) });
  const fromText = (text, name = 'Your notes') => async () => ({ kind: 'notes', text: String(text).slice(0, source.LONGEST), name, source: name });
  const fromTopic = (topic) => async () => ({ kind: 'topic', text: topic, name: cap(topic), source: topic });
  const fromDeck = (deck) => async () => ({ kind: 'deck', text: deck.cards.map((c) => `${c.q}\n${c.a}.${c.from ? ` ${c.from}` : ''}`).join('\n\n'), name: deck.name, source: deck.name });

  /**
   * Writes a guide. One at a time. It is there as soon as its first part is.
   * @param from (signal) gives { kind, text, left, name, source }  @param into the one that was interrupted, to go on with
   * @returns the guide, or null when it was cancelled before there was anything of it
   */
  async function build(from, { name = '', sheet = false, into = null, onFirst = () => {} } = {}) {
    if (making) throw new Error('I’m still writing the guide before this one.');
    needKey();
    if (!into) guides.spare();
    const stop = new AbortController(), mine = (making = { name: into?.title || name || 'your guide', guide: into?.id || null, done: 0, all: 0, sheet, stop });
    let guide = into, head = {}, got = null;
    changed();
    try {
      got = into ? { kind: into.kind, text: into.kind === 'topic' ? into.source : guides.notesOf(into), left: '' } : await from(stop.signal);
      if (stop.signal.aborted) return null;
      if (into && !got.text) throw new Error('The notes for it are not there any more, so I can’t go on with it.');
      if (!into) mine.name = name || got.name;
      changed();
      const { left } = await write(once, {
        kind: got.kind, text: got.text, had: into?.parts || [], from: into?.todo || 0, draws: (f) => !!draw(f), signal: stop.signal,
        onHead(h) {
          head = h;
          if (guide && !into) guides.edit(guide, { title: h.title || guide.title, idea: h.idea || guide.idea });
          if (guide && into && !into.idea && h.idea) guides.edit(guide, { idea: h.idea });
        },
        onPart(part, piece) {
          if (stop.signal.aborted) return;
          if (!guide) {
            guide = guides.add({ title: head.title || cap(got.name), idea: head.idea || '', kind: got.kind, source: got.source, left: got.left, todo: piece });
            mine.guide = guide.id;
            if (got.kind !== 'topic') keep(guide, got.text);
          }
          if (guides.grow(guide, part) && guide.parts.length === 1) onFirst(guide);
        },
        onPiece(done, all) {
          Object.assign(mine, { done, all });
          if (guide) guides.edit(guide, { todo: done });
          changed();
        },
      });
      if (stop.signal.aborted) return guide;
      if (guide) guides.edit(guide, { todo: null, left: [got.left, left].filter(Boolean).join('. ') || guide.left });
      return guide;
    } catch (e) {
      if (stop.signal.aborted) return guide;
      if (guide && !into) throw Object.assign(new Error(`${many(guide.parts.length, 'part')} of ${guide.title} ${guide.parts.length === 1 ? 'is' : 'are'} there, then something came in between: ${e.message} Press “Go on” and I’ll write the rest.`), { guide });
      throw e;
    } finally {
      if (making === mine) making = null;
      changed();
    }
  }
  /** Without its notes a guide is still there; only what needs them later is not. */
  function keep(guide, text) {
    try {
      guides.keepNotes(guide, text);
    } catch (e) {
      console.error('The notes of a study guide:', e.message);
    }
  }

  /** Tells at once that it is being done, shows it as soon as there is something to read, and says when it is ready. */
  /** From another part, such as an explanation: its own words, under its name. @returns what he says */
  const take = ({ title, text }) => begin(fromText(text, title), { name: title, of: `“${title}”` });
  function begin(from, { name = '', of, topic = false, sheet = false }) {
    needKey();
    if (making) throw new Error('I’m still writing the guide before this one.');
    build(from, { name, sheet, onFirst: (g) => open(g) }).then((g) => {
      if (!g || g.todo !== null) return;
      if (sheet) open(g, { sheet: true });
      tell(sheet ? `Your cheat sheet on ${g.title} is ready. Say “print the cheat sheet” and it goes on one page.` : `Your guide on ${g.title} is ready: ${many(g.parts.length, 'part')}, about ${many(Math.max(1, minutes(g)), 'minute')}.${g.left ? ` ${g.left}.` : ''} Say “read me the first part”, or take a look.`);
    }, (e) => tell(e.message));
    const what = sheet ? 'a cheat sheet' : 'a study guide';
    return told(topic ? `I’m writing ${what} on ${of}, from general knowledge. The first part is there in a moment.` : `I’m writing ${what} from ${of}. For that its text goes to OpenAI once; the guide stays on this PC.`);
  }

  const same = (name) => guides.all.find((g) => flat(g.title) === flat(name) && flat(name));
  async function make(said, text = '') {
    const { sheet } = said, what = sheet ? 'cheat sheet' : 'study guide', another = /\b(?:new|another|different|again)\b/i.test(text);
    const has = (g, how = `You have a guide on ${g.title}`) => (open(g, sheet ? { sheet: true } : {}), told(sheet ? `Here is the cheat sheet for ${g.title}.` : `${how}. Here it is.`));
    if (said.here) {
      const now = sheet && !said.copied && current();
      if (now) return has(now.guide);
      const { text: t, name, from } = await source.copied({ ...said, guides: false });
      return begin(fromText(t, name), { of: from, sheet });
    }
    if (said.none) {
      const now = sheet && (current(true)?.guide || null);
      if (now) return has(now);
      home.open('guides');
      return told(`${said.notes ? 'Which notes?' : 'What about?'} Give me the file on this page, copy a text and say “make a ${what} from what I copied”, or name a topic.`);
    }
    if (said.topic) return (!another && same(said.topic) ? has(same(said.topic)) : begin(fromTopic(said.topic), { name: cap(said.topic), of: said.topic, topic: true, sheet }));
    const name = said.exam || said.deck || said.name;
    const deck = parts.study?.decks?.named(name), known = !said.sum && !another && guides.named(name);
    if (said.deck && deck) return begin(fromDeck(deck), { of: `your ${deck.name} cards`, sheet });
    if (known) return has(known);
    const file = await source.noteFile(said.exam ? { name: `${name} notes`, file: name } : { file: said.file || name, name });
    if (file) return begin(fromFile(file), { of: path.basename(file), sheet });
    if (deck) return begin(fromDeck(deck), { of: `your ${deck.name} cards`, sheet });
    if (said.sum) return null; // it may be on their screen, or in what he can look up
    home.open('guides');
    return told(`I found no notes${name ? ` called “${name}”` : ''}. Give me the file on this page, or say “make a ${what} on ${said.exam || 'photosynthesis'}” and I’ll write it from general knowledge.`);
  }

  // --- the guide that is open -----------------------------------------------------------------------
  const windowIs = (how) => { try { const w = home.window?.(); return !!w && w.isVisible?.() !== false && (how !== 'front' || w.isFocused?.() !== false); } catch { return false; } };
  /** @param wide also one that was only open lately  @returns { guide, part, front } or null */
  function current(wide = false) {
    const now = guides.now(), live = reading && guides.get(reading.guide), aloud = reading && now - (reading.aloud || 0) < LATELY_MS;
    if (live && ((reading.shown && windowIs()) || aloud)) return { guide: live, part: guides.part(live, reading.part) || live.parts[0], front: aloud || windowIs('front') };
    const last = wide && guides.last;
    return last && last.parts.length && now - last.at < 24 * 3600e3 ? { guide: last, part: guides.part(last, last.here) || last.parts[0], front: false } : null;
  }
  const partSays = (p) => (p.way && p.ways[p.way] ? p.ways[p.way] : p);
  /** What is heard of a part: what is written, without what only the eye can take. */
  const aloud = (p) => [`${p.title}.`, ...partSays(p).say.map((x) => x.t), ...(p.way ? [] : [p.example && `${p.example.title || 'For example'}. ${p.example.t}`, p.hook && `To remember it: ${p.hook.t}`])].filter(Boolean).map(spoken).join('\n');
  function goTo(guide, part) {
    reading = { ...(reading?.guide === guide.id ? reading : { shown: false }), guide: guide.id, part: part.id, touched: Date.now() };
    guides.edit(guide, { here: part.id, at: guides.now() });
    fresh = { id: guide.id, part: part.id };
    changed();
  }
  function readOut(guide, part) {
    goTo(guide, part);
    reading.aloud = guides.now();
    guides.mark(guide, part, { seen: true });
    const i = guide.parts.indexOf(part);
    return told(`Part ${i + 1} of ${guide.parts.length}: ${part.title}`, `${aloud(part)}\n${i + 1 < guide.parts.length ? 'Say “next part” to go on.' : 'That was the last part.'}`);
  }
  function partAt({ guide, part }, which) {
    const i = guide.parts.indexOf(part), to = which === undefined ? i : which === 'next' ? i + 1 : which === 'previous' ? i - 1 : which === -1 ? guide.parts.length - 1 : which - 1;
    if (to < 0) throw new Error('This is the first part.');
    if (!guide.parts[to]) throw new Error(which === 'next' ? (making?.guide === guide.id ? 'I’m still writing the next part.' : 'That was the last part. Say “quiz me on this” to see what stayed.') : `This guide has ${many(guide.parts.length, 'part')}.`);
    return guide.parts[to];
  }

  /** A part told in another way: made once, then kept. */
  function another(guide, part, way, field = '') {
    const want = way === 'field' ? field.trim() || guides.field : '', had = part.ways[way];
    if (!Object.hasOwn(WAYS, way)) throw new Error('That I can’t do.');
    if (way === 'field' && !want) throw new Error('Tell me your field first, such as nursing or football. Say “an example from football”.');
    if (had && (way !== 'field' || flat(had.field) === flat(want))) return Promise.resolve((way === 'simpler' || way === 'deeper' ? guides.mark(guide, part, { way }) : null, had));
    const key = `${part.id} ${way}`;
    if (busy.has(key)) return busy.get(key);
    needKey();
    const run = (async () => {
      const got = await retell(once, { way, part, guide: guide.title, source: NOTED.has(guide.kind) ? guides.notesOf(guide) : '', field: want, draws: (f) => !!draw(f) });
      const kept = got && guides.tell(guide, part, way, { ...got, ...(want && { field: want }) });
      if (!kept) throw new Error('That didn’t work out this time. Try it again.');
      return kept;
    })().finally(() => busy.delete(key));
    busy.set(key, run);
    return run;
  }

  /** Its questions and terms become cards, and those of this part are asked now. @returns what he says */
  function quiz(guide, part = null) {
    const { decks, quiz: asker } = parts.study || {};
    if (!decks?.add || !asker?.start) throw new Error('Quizzes are not there just now.');
    if (parts.study.exam?.going) throw new Error('An exam is going on. Hand it in first, or leave it.');
    const from = part ? [part] : guide.parts, plain = parts.learn.plain;
    const cards = from.flatMap((p) => [...p.check.map((c) => ({ q: plain(c.q), a: plain(c.a), topic: p.title, from: c.from || '' })), ...p.terms.map((t) => ({ q: `What is meant by “${plain(t.w)}”?`, a: plain(t.m), topic: p.title, from: t.from || '' }))]);
    if (!cards.length) throw new Error('There is nothing to ask in this part.');
    let deck = guide.deck && decks.get(guide.deck);
    if (deck) decks.extend(deck, cards);
    else guides.edit(guide, { deck: (deck = decks.add({ name: guide.title, source: 'Your study guide', left: '', cards })).id });
    const asked = new Set(cards.map((c) => c.q)), some = part && guide.parts.length > 1, ids = some ? deck.cards.filter((c) => asked.has(c.q)).map((c) => c.id) : null;
    const first = asker.start([deck], { all: true, ids });
    if (!first) throw new Error('There is nothing to ask in this part.');
    return `${some ? part.title : deck.name}, ${many(some ? ids.length : asker.left ?? cards.length, 'card')}.\n${first}`;
  }
  const materialOf = (p) => [p.title, ...p.say.map((x) => x.t), ...p.formulas.map((f) => `$${f.f}$`), p.example?.t, ...p.terms.map((t) => `${t.w}: ${t.m}`)].filter(Boolean).join('\n\n');
  function practise(guide, part) {
    if (typeof parts.sheets?.ask !== 'function') throw new Error('Worksheets are not there just now.');
    return parts.sheets.ask({ topic: part ? `${guide.title}: ${part.title}` : guide.title, text: (part ? [part] : guide.parts).map(materialOf).join('\n\n') }, `I’m making exercises on ${(part || guide).title}. The first are there in a moment.`);
  }
  function board(guide, part) {
    if (agent.running) throw new Error('I’m busy just now. Try again when I’m done.');
    const points = part.points.slice(0, 4).join('; ');
    onBoard(ctx, 'Explain this part of my study guide on the board, with drawings, step by step', 'part', `“${part.title}” from ${guide.title}${points ? `, so that these become clear: ${points}` : ''}`);
  }

  // --- on paper --------------------------------------------------------------------------------------
  const dressed = (g) => paper.dress(g, { subject, figure: draw }, a4(app));
  const rendering = shareExports();
  async function toPdf(guide, kind) {
    const page = dressed(guide), { save, show } = require('../crew/save');
    const title = kind === 'sheet' ? `${guide.title}, cheat sheet` : `${guide.title}, study guide`;
    const bytes = await rendering(JSON.stringify([page, kind]), () => print(page, kind));
    const where = await saveExport(path.join(app.getPath('documents'), 'Bob'), (dir) => save({ title, text: ' ', print: async () => bytes }, { dir, as: 'pdf' }));
    await show(where, ctx.files?.open || ctx.shell.openPath);
    return `“${path.basename(where)}” is in Documents, in the folder Bob.`;
  }
  const toPrinter = (guide, kind) => print(dressed(guide), kind, { dialog: true });

  // --- they explain it to him ------------------------------------------------------------------------------
  /** The part or guide that is meant by "how mitosis works". */
  function meant(name) {
    const want = flat(name.replace(/^(?:how|what|why)\s+(?:do(?:es)? |is |are )?|\s+(?:works?|is|are|means?|happens?)$/gi, ''));
    if (!want) return null;
    for (const g of guides.all) for (const p of g.parts) if (flat(p.title) === want || (words(want) > 1 && flat(p.title).includes(want))) return { guide: g, part: p };
    const g = guides.all.find((x) => flat(x.title) === want);
    return g ? { guide: g, part: null } : null;
  }
  function startTeach({ guide = null, part = null, name = '' }) {
    needKey();
    teach?.stop.abort();
    clearTimeout(teach?.timer);
    const of = part ? [part] : guide ? guide.parts : [];
    // For a whole guide: the first points of every part, and whose they are.
    const each = part ? 5 : Math.max(1, Math.floor(8 / Math.max(1, of.length))), pairs = of.flatMap((p) => p.points.slice(0, each).map((point) => ({ p, point }))).slice(0, 8);
    teach = {
      guide, part, name: part?.title || guide?.title || cap(name), points: pairs.map((x) => x.point), owners: pairs.map((x) => x.p), text: part ? materialOf(part) : '', told: [], before: null, stage: 'tell', result: null,
      was: part?.taught.at(-1)?.score ?? null, at: guides.now(), stop: new AbortController(), timer: null,
    };
    changed();
    return `Go ahead, explain ${part || guide ? `“${teach.name}”` : name} to me as if I had never heard of it. Say “that’s it” when you’re done.`;
  }
  function endTeach() {
    clearTimeout(teach?.timer);
    teach?.stop.abort();
    teach = null;
    changed();
  }
  /** Holds what they said against the points. @returns what he says about it */
  async function judge(more = '') {
    const t = teach;
    if (more) t.told.push(more);
    if (!t.told.length) throw new Error('I haven’t heard anything yet. Tell me in your own words, a few sentences will do.');
    clearTimeout(t.timer);
    const was = t.stage, second = !!t.before;
    Object.assign(t, { stage: 'judging', at: guides.now() });
    changed();
    let r = null;
    try {
      r = await listen(once, { title: t.name, points: t.points, text: t.text, told: t.told.join(' '), before: t.before, signal: t.stop.signal });
    } catch (e) {
      if (teach === t) (t.stage = was), more && t.told.pop(), changed();
      if (t.stop.signal.aborted) return '';
      throw e;
    }
    if (teach !== t || t.stop.signal.aborted) return '';
    if (!r) {
      Object.assign(t, { stage: was });
      changed();
      throw new Error('I couldn’t judge that just now. Say “that’s it” and I’ll try once more.');
    }
    if (!t.points.length) t.points = r.points.map((p) => p.point);
    const before = t.was;
    if (t.part) guides.taught(t.guide, t.part, r.score);
    else if (t.guide) for (const p of new Set(t.owners)) guides.taught(t.guide, p, average(r.points.filter((_, i) => t.owners[i] === p).map((x) => ({ right: 1, partly: 0.5, missing: 0 })[x.state])));
    if (second) r.ask = ''; // one question back is enough
    Object.assign(t, { result: r, stage: r.ask ? 'ask' : 'done', before: r.ask ? { ask: r.ask, answer: r.answer } : t.before, at: guides.now(), was: r.score });
    changed();
    return verdict(r, { name: t.name, was: before });
  }
  const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  /** They don't know: a nudge while they explain, the answer to his question afterwards. */
  function stuck() {
    const t = teach;
    t.at = guides.now();
    if (t.stage === 'ask') {
      const { answer } = t.before;
      t.stage = 'done';
      changed();
      return `That’s fine. ${answer} ${t.part ? 'Read the part once more, and explain it to me again tomorrow.' : ''}`.trim();
    }
    const said = flat(t.told.join(' ')), open = t.points.find((p) => !flat(p).split(' ').filter((w) => w.length > 4).some((w) => said.includes(w)));
    return open ? `Here’s a nudge: think of this. ${spoken(open).split(/\s+/).slice(0, 4).join(' ')} …` : 'Say in one sentence what it is, and then why it matters.';
  }
  const collecting = () => teach && teach.stage !== 'done' && guides.now() - teach.at < IDLE_MS;
  function listenOn(said, isSpoken) {
    const t = teach, act = heard(said);
    if (act === 'stop') return does(async () => (endTeach(), told('Okay, another time.')), 'now');
    if (t.stage === 'judging') return act ? does(async () => told('One moment, I’m still thinking about what you said.')) : null;
    if (act === 'done') return does(async () => (t.stage === 'ask' ? (endTeach(), told('Good. Say “let me explain it” whenever you want to try again.')) : told(await judge())));
    if (act === 'again') return does(async () => ((t.told = []), told(startTeach(t))));
    if (act === 'blank') return does(async () => told(stuck()));
    if (t.asked && /^(?:yes|yeah|yep|yup|that was all)\b/i.test(said.trim()) && words(said) < 6) return does(async () => told(await judge()));
    if (THANKS.test(said.trim()) || forOthers(said)) return null;
    const { text, done } = ending(said);
    if (t.stage === 'ask' || done || (!isSpoken && words(said) >= TYPED)) return does(async () => told(await judge(text)));
    return does(async () => {
      if (teach !== t) return null;
      t.told.push(text);
      Object.assign(t, { at: guides.now(), asked: false });
      clearTimeout(t.timer);
      t.timer = setTimeout(() => teach === t && t.stage === 'tell' && ((t.asked = true), tell('Was that all? Say “that’s it”, or go on.')), WAIT_MS);
      t.timer.unref?.();
      changed();
      return told(words(t.told.join(' ')) < 25 ? 'I’m listening.' : 'Go on. Say “that’s it” when you’re done.', ''); // read, not heard: they are speaking
    });
  }
  const THANKS = /^(?:ok(?:ay)?[ ,]+)?(?:thanks|thank you|cheers)\b.{0,20}$/i;
  /** An order or a question to him, in the middle of an explanation: both how it begins and who would take it must say so. */
  function forOthers(text) {
    const t = text.trim();
    if (!FOR_OTHERS.test(t) || words(t) > 16) return false;
    if (/\?\s*$/.test(t) || plan(t, talk.env).steps.length) return true;
    return talk.skills.some((s) => { try { return s !== skill && !!s.match(t, { running: false, wasAsked: false, practice: true }); } catch { return false; } });
  }

  // --- what is said -----------------------------------------------------------------------------------
  const does = (run, care = 'soon') => ({ care, run: () => run().catch((e) => told(e.message)) });
  async function inside({ act, part: which, field }, now) {
    const { guide } = now, part = ['read', 'go'].includes(act) ? partAt(now, which) : now.part;
    switch (act) {
      case 'read': return readOut(guide, part);
      case 'go': case 'next': case 'back': {
        const to = act === 'go' ? part : partAt(now, act === 'next' ? 'next' : 'previous');
        if (reading?.aloud && guides.now() - reading.aloud < LATELY_MS) return readOut(guide, to);
        goTo(guide, to);
        return told(`Part ${guide.parts.indexOf(to) + 1}: ${to.title}.`);
      }
      case 'asis': guides.mark(guide, part, { way: '' }); return told('Back to how it was.');
      case 'simpler': case 'deeper': case 'another': case 'field': {
        const w = await another(guide, part, act, field);
        fresh = { id: guide.id, part: part.id, way: act };
        changed();
        return told(`${part.title}, ${{ simpler: 'simpler', deeper: 'in more depth', another: 'put another way', field: `an example from ${w.field}` }[act]}`, w.say.map((x) => spoken(x.t)).join('\n'));
      }
      case 'quiz': return told(quiz(guide, part));
      case 'practise': return practise(guide, part);
      case 'board': return board(guide, part), true;
      case 'know': guides.mark(guide, part, { know: 'yes' }); return told('Marked as known.');
      case 'not': guides.mark(guide, part, { know: 'not' }); return told('Okay, I’ll keep it marked for later.');
      case 'check': return told(part.check.length ? 'Say it in your own words first, then press the question to see the answer.' : 'There is no question in this part.');
      case 'sheet': open(guide, { sheet: true }); return told(`The cheat sheet for ${guide.title}.`);
      case 'print': toPrinter(guide, 'guide').catch((e) => tell(e.message)); return told('The print window opens in a moment.');
      default: return null;
    }
  }
  const NEAR = new Set(['next', 'back', 'simpler', 'deeper', 'asis', 'another', 'field', 'quiz', 'practise', 'board', 'know', 'not', 'check', 'print']); // these could mean anything else as well
  /** While he is at something else "next" and "shorter" are about that; "test me on this" is not. */
  const whichAct = (text, running) => { const act = within(text); return act && (!running || ['quiz', 'practise'].includes(act.act)) ? act : null; };
  const skill = {
    order: 8.8, // before the cards and the timers, for which "next" and "simpler" would do as well
    match(text, about = {}) {
      const { wasAsked = false, spoken: aloudSaid = false, running = false, practice = false } = about;
      if (wasAsked) return null;
      const said = understand(text), hears = collecting() && !practice && !(said && ['make', 'page', 'open', 'print'].includes(said.act)), act = whichAct(text, running);
      const others = (hears || act) && turn.later(hears ? 'teach' : 'guide', text, about);
      if (hears && !others) return listenOn(text, aloudSaid);
      const now = act && !others && !drawing() && current();
      if (now && (now.front || !(NEAR.has(act.act) || (act.act === 'read' && act.part === undefined)))) return does(() => inside(act, now), act.act === 'next' ? 'now' : 'soon');
      if (act && ['read', 'go'].includes(act.act) && act.part !== undefined && !now && !others && reading && current(true)) return does(() => inside(act, current(true)));
      if (!said) return null;
      switch (said.act) {
        case 'page': return does(async () => (home.open('guides'), told('Here are your study guides.')));
        case 'open': {
          const g = guides.named(said.name);
          if (!g) return null;
          return does(async () => (said.aloud ? readOut(g, guides.part(g, g.here) || g.parts[0]) : (open(g, said.sheet ? { sheet: true } : {}), told(said.sheet ? `The cheat sheet for ${g.title}.` : `Here is your guide on ${g.title}.`))));
        }
        case 'print': {
          const g = said.name ? guides.named(said.name) : current(true)?.guide, kind = said.sheet ? 'sheet' : 'guide';
          if (!g) return said.name || !guides.all.length ? null : does(async () => (home.open('guides'), told(`Open the guide first, then I’ll print its ${said.sheet ? 'cheat sheet' : 'pages'}.`)));
          return does(async () => {
            if (said.pdf) return told(await toPdf(g, kind));
            toPrinter(g, kind).catch((e) => tell(e.message));
            return told(said.sheet ? `The cheat sheet for ${g.title}, on one page. The print window opens in a moment.` : `Your guide on ${g.title}. The print window opens in a moment.`);
          });
        }
        case 'teach': {
          const at = said.name ? meant(said.name) : current(true);
          if (!at && !said.name) return null;
          return does(async () => {
            const line = startTeach(at || { name: said.name });
            fresh = at ? { id: at.guide.id, part: at.part?.id || '', teach: true } : { teach: true };
            home.open('guides');
            changed();
            return told(line);
          });
        }
        case 'memo': {
          const at = said.topic ? null : current(true);
          if (!said.topic && !at) return null;
          if (at?.part.hook) return does(async () => told(at.part.hook.t));
          return does(async () => {
            needKey();
            const m = await mnemonic(once, said.topic || `${at.part.title}: ${at.part.points.join('; ')}`);
            if (!m) throw new Error('I found no good one for that. Tell me the words in their order, and I’ll try with those.');
            const row = m.list.length > 1 ? `\n${m.fits ? 'It stands for' : 'The letters don’t fit all of'} ${m.list.slice(0, -1).join(', ')} and ${m.list.at(-1)}.` : '';
            return told(`${m.t}${/[.!?]$/.test(m.t) ? '' : '.'}${row}${m.how ? ` ${m.how}` : ''}`);
          });
        }
        default: return said.none && !/\b(?:make|create|write|build|prepare|give|generate|put|need|want|turn|help)\b/i.test(text) ? null : does(() => make(said, text));
      }
    },
  };
  /** Something else on the board than an explanation, of which nobody knows when they looked at it last. */
  const drawing = () => { const on = parts.canvas?.current?.(); return !!on && !/^explain\d/.test(on.id); };
  talk.use(skill);
  const turn = turnOf(agent);
  turn.add('guide', { at: () => (current() ? Math.max(reading.touched || 0, reading.aloud || 0) : 0), takes: (text, about) => !!whichAct(text, about.running) && !drawing() && !!current()?.front });
  turn.add('teach', { at: () => (collecting() ? teach.at : 0), takes: () => true });
  talk.on('stopped', () => {
    making?.stop.abort();
    if (reading) reading.aloud = 0;
    if (!collecting()) return;
    endTeach();
    tell('Okay, another time.', ''); // read, not heard: they want quiet
  });

  // --- the page --------------------------------------------------------------------------------------
  const one = (id) => guides.get(String(id)) || (() => { throw new Error('That guide is no longer there.'); })();
  const both = ({ guide, part } = {}) => { const g = one(guide), p = guides.part(g, String(part)); if (!p) throw new Error('That part is no longer there.'); return { g, p }; };
  const built = async (from, { sheet } = {}) => {
    const g = await build(from, { sheet: !!sheet });
    return g?.id || null;
  };
  /** From the page: he says it as well when he is up. */
  const says = (text) => (tell(text), text);
  home.page('guides', {
    view,
    save: () => guides.save(),
    room: () => void ctx.shell.openExternal('ms-settings:storagesense'),
    look: (id) => subject(one(id).title, one(id).idea),
    guide(id) {
      if (fresh?.id === id) fresh = null;
      return whole(one(id));
    },
    play: (id) => { const found = ctx.parts.lab?.find(one(id).title); return found ? ctx.parts.lab.open({ id: found.id }) : false; }, // the picture to try it with
    shown: () => void (fresh = null),
    /** Where they are reading, so that "read this" means that part, and the guide opens there again. */
    here({ guide, part } = {}) {
      const g = one(guide), p = guides.part(g, String(part));
      const same = reading?.guide === g.id;
      reading = { aloud: same ? reading.aloud : 0, guide: g.id, part: p?.id || g.here || g.parts[0]?.id, shown: true, touched: Date.now() };
      Object.assign(g, { at: guides.now(), ...(p && { here: p.id }) });
      guides.timer ||= setTimeout(() => guides.save(), 2000); // kept, without telling the page what it has just told
    },
    shut: () => void (reading && (reading.shown = false)),
    async topic({ text, sheet } = {}) {
      const t = String(text || '').trim();
      if (t.length < 2) throw new Error('Tell me what it is to be about.');
      return built(t.length > 200 || /\n.*\n/.test(t) ? fromText(t) : fromTopic(t.replace(/[.?!]+$/, '')), { sheet });
    },
    async file({ sheet } = {}) {
      const { dialog } = require('electron');
      const { filePaths } = await dialog.showOpenDialog(home.window(), { title: 'Choose your notes', properties: ['openFile'], filters: [{ name: 'Notes', extensions: ['docx', 'pdf', 'pptx', 'txt', 'md', 'rtf', 'html', ...(parts.ocr?.reader?.able ? ['png', 'jpg', 'jpeg'] : [])] }] });
      return filePaths?.[0] ? built(fromFile(filePaths[0]), { sheet }) : null;
    },
    /** One that was dropped on the page: only its content comes along, so it is laid down for the moment it is read. */
    async drop({ name, bytes, sheet } = {}) {
      const file = path.basename(String(name || ''));
      if (!(bytes instanceof Uint8Array) || !file || bytes.length > 40e6) throw new Error('I can’t read that.');
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bob-guide-')), at = path.join(dir, file);
      try {
        await fs.writeFile(at, bytes);
        return await built(fromFile(at), { sheet });
      } finally {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    },
    deck({ id, sheet } = {}) {
      const deck = parts.study?.decks?.get(String(id));
      if (!deck) throw new Error('That deck is no longer there.');
      return built(fromDeck(deck), { sheet });
    },
    async copied({ sheet } = {}) {
      const { text, name } = await source.copied({ copied: true });
      return built(fromText(text, name), { sheet });
    },
    async more(id) {
      const g = one(id);
      if (g.todo === null) return g.id;
      return (await build(null, { into: g }))?.id || null;
    },
    /** It stays as it is: what is there is enough for them. */
    enough: (id) => guides.edit(one(id), { todo: null }),
    cancel: () => void making?.stop.abort(),
    mark(d = {}) {
      const { g, p } = both(d);
      guides.mark(g, p, Object.fromEntries(['seen', 'know', 'way'].filter((k) => k in d).map((k) => [k, d[k]])));
    },
    async way(d = {}) {
      const { g, p } = both(d);
      if (d.way === '') return guides.mark(g, p, { way: '' });
      if (typeof d.field === 'string' && d.field.trim()) guides.field = d.field.trim().slice(0, 80);
      await another(g, p, String(d.way), String(d.field || ''));
    },
    read(d = {}) {
      const { g, p } = both(d);
      if (!talk.active) throw new Error('Wake me first, then I can read it to you.');
      const { answer, voice } = readOut(g, p);
      fresh = null;
      tell(answer, voice);
    },
    quiet: () => void ctx.speaker?.stop?.(),
    teach({ guide, part } = {}) {
      const g = guide ? one(guide) : null;
      startTeach({ guide: g, part: g && part ? both({ guide, part }).p : null });
    },
    async explain(text) {
      if (!teach) throw new Error('Choose a part first.');
      const t = String(text || '').trim().slice(0, 6000);
      if (teach.stage === 'judging') return;
      says(await judge(t));
    },
    stuck: () => (teach && ['tell', 'ask'].includes(teach.stage) ? says(stuck()) : ''),
    leave: () => void (teach && endTeach()),
    quiz({ guide, part } = {}) {
      if (agent.running) throw new Error('I’m busy just now. Try again when I’m done.');
      const g = one(guide);
      says(quiz(g, part ? both({ guide, part }).p : null));
    },
    practise({ guide, part } = {}) { const g = one(guide); return says(practise(g, part ? both({ guide, part }).p : null).answer); },
    board(d = {}) { const { g, p } = both(d); board(g, p); },
    paper: ({ guide } = {}) => dressed(one(guide)),
    async print({ guide, kind } = {}) { await toPrinter(one(guide), kind === 'sheet' ? 'sheet' : 'guide'); },
    pdf: ({ guide, kind } = {}) => toPdf(one(guide), kind === 'sheet' ? 'sheet' : 'guide'),
    rename({ id, title } = {}) { guides.edit(one(id), { title: String(title || '') }); },
    remove(id) {
      if (making?.guide === id) making.stop.abort();
      if (teach?.guide?.id === id) endTeach();
      guides.remove(one(id));
    },
    undo: () => guides.undo(),
    afresh: (id) => guides.afresh(one(id)),
  });

  onQuit?.(() => {
    clearTimeout(telling);
    making?.stop.abort();
    clearTimeout(teach?.timer);
    teach?.stop.abort();
    guides.bin = [];
    guides.sweep();
    guides.close();
  });
  /** The part that is open before them, as material for cards and worksheets, or null. */
  function reads() {
    const { guide, part, front } = current() || {};
    return front && part ? { text: materialOf(part), name: `${guide.title}: ${part.title}`, from: `“${part.title}” in your guide` } : null;
  }
  return { guides, skill, view, make, current, reads, from: take };
};
