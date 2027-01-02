'use strict';
// "Type it out like a person": gives the typing its keyboard and its eyes, shows on the bar how long it
// still takes, hears "faster", "80 words a minute", "back a sentence", "the rest simpler" or "British from here"
// meanwhile, and opens the panel with all of that in it when they ask for it. Also a text that stands in a document
// already is rewritten there by it. The typing is in ../pen.
const path = require('path');
const { Pen, minutes, sentenceStart } = require('../pen/pen');
const { wish, panelWish, leftWish } = require('../pen/steer');
const { amid } = require('../talk/amid');
const { STYLES, KINDS, LIMITS, styleOf, sound } = require('../pen/styles');
const { Typist, NOT_HERE, told } = require('../pen/typist');
const { PenPanel } = require('../pen/panel');
const { Left } = require('../pen/left');
const { isProtected } = require('../private-view');
const { isBrowser } = require('../apps');
const { appOf } = require('../guides');
const { toRich } = require('../markup');
const { tongueOf } = require('../text/tongue');
const { understand } = require('../text/wishes');
const { outOfBar } = require('../typing');
const manner = require('../manner');
const pack = require('../packs/live-typing');

const SAID = { faster: 'Faster.', slower: 'Slower.', wait: 'I’ll wait. Say go on.', on: '', rest: '' };
const BREAKS = { pause: 'wait', on: 'on', faster: 'faster', slower: 'slower' }; // what any job hears, as “wait a second” or “hurry up”
const JUST_MS = 3 * 60e3; // so long after he stopped "go on" means that text
const COPIES = new Set(['gdocs', 'lowriter']); // where what stands before the cursor can be read only by copying it
const ASIDE = /^\W*(?:(?:okay|ok|please|now|bob|hey)[ ,]+)*(?:(?:get|go|move|stay)(?: (?:it|that|this))? )?out of (?:the|my) way(?: please| now)?\W*$/i;
const SAVES_MS = 350;
const LEAST = 10; // letters read over the clipboard say something
const ASKED_MS = 30e3; // so long a yes is the answer to what he has asked
const YES = /^\W*(?:yes|yeah|yep|yup|sure|please do|do (?:it|that)|ok(?:ay)?|of course|change (?:it|that)(?: too)?)(?:[\s,]+(?:please|do(?: it| that)?|change (?:it|that)|bob|thanks))*\W*$/i, NO = /^\W*(?:no|nope|nah|don't|leave (?:it|that)(?: as it is)?|not now)(?:[\s,]+(?:thanks|thank you|please|leave it|it's fine|bob))*\W*$/i;
const READERS = /^\W*(?:for |the |it's |they're |as )*(?:readers?|first(?: one)?|grade \w+|(?:so )?(?:that )?(?:they|he|she) (?:can|understands?)\b.*)(?: of that (?:grade|age))?(?: please)?\W*$/i, CHILD = /^\W*(?:as |the |in |like |a |it's )*(?:child|kid|story|second(?: one)?|other(?: one)?)\b[^.!?]{0,30}\W*$/i;
const DECEIVES = 'I don’t help with making somebody believe that. I can help you put it in your own words.';
const KINDS_OF = { dialects: ['key', 'name', 'line', 'tongue'], levels: ['key', 'name', 'line', 'grade'], tones: ['key', 'name', 'line'] };

module.exports = (ctx) => {
  const { agent, input, settings, talk, uia, app } = ctx;
  const front = () => agent.front?.();
  /** What stands before the cursor, by way of the clipboard, which they get back. @param all from the beginning; else this line and the one before */
  const copied = async (all = false) => {
    const { clip } = agent, window = input.foreground();
    if (!clip?.take || !COPIES.has(agent.appInFront()) || isProtected(window)) return null;
    let picked = false;
    try {
      const text = await clip.take(async () => {
        if (String(input.foreground()) !== String(window)) return;
        picked = true;
        if (all) await input.combo(['ctrl', 'shift', 'home']);
        else for (const key of ['up', 'home']) await input.combo(['shift', key]);
        await input.combo(['ctrl', 'c']);
      }, { patience: all ? 2500 : 700 });
      return text && text.trim().length >= (all ? 1 : LEAST) ? text.replace(/\r\n?/g, '\n') : null;
    } finally {
      // Nothing may stay selected, or the next letter would take its place.
      if (picked && String(input.foreground()) === String(window)) await input.combo(['right']);
    }
  };
  const pen = new Pen({
    input, settings, copied,
    before: (text) => uia?.before?.(text) ?? null,
    behind: uia?.behind && ((letters, how) => uia.behind(letters, how)),
    beside: uia?.beside && ((text, letters) => uia.beside(text, letters)),
    again: uia?.again && ((text) => uia.again(text)),
    bar: uia?.focused && ((typed, signal) => outOfBar(agent, typed, signal)),
    whole: uia?.text && ((window) => uia.text(window)),
    field: uia?.focused && (async () => {
      const f = await uia.focused({ identity: true });
      return f?.type ? `${f.type} ${f.runtime || ''}` : null;
    }),
    secret: () => uia?.focusedIsPassword?.() ?? false,
    rows: () => input.keyRows?.(input.foreground()) || null,
    // The shortcuts of Word are others where Windows speaks another language.
    english: () => /^en\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale),
    agent: {
      app: () => agent.appInFront(),
      exe: () => String(front()?.exe || '').replace(/\.exe$/i, ''),
      title: () => front()?.title || input.foregroundTitle?.() || '',
      inBrowser: () => !!front() && isBrowser(front()),
      insert: (text, signal, { plain = false } = {}) => agent.insert(plain ? { text } : toRich(text), signal),
    },
  });
  const lane = () => ctx.parts?.text?.inside?.lane || null;
  /** In words, when nobody has asked just now: what came of something that took a while. */
  const tells = (text) => {
    if (!text) return;
    say(text);
    if (talk.active) talk.emit('caption', { kind: 'done', text, voice: '' });
  };
  const typist = new Typist({
    pen, talk, agent, input, uia, minutes, say: tells, lane, writer: () => ctx.parts?.text?.inside?.writer || null, craft: () => lane()?.craft || null,
    untouched: (s) => !lane()?.selected?.touchedSince?.(s.since),
    // What is selected, for programs that tell nobody: they get their clipboard back.
    picked: () => (agent.clip?.take ? agent.clip.take(() => input.combo(['ctrl', 'c']), { patience: 900 }) : null),
    keeps: (text, s) => (text ? store.keep({ rest: text, ends: '', own: true, title: s.win.title || '', words: text.split(/\s+/).length, at: Date.now() }) : store.keep(pen.left)),
  });

  // --- what was not finished ------------------------------------------------------------------------
  const store = new Left({ file: path.join(app.getPath('userData'), 'typing.json'), secret: () => !!ctx.parts?.recall?.secret?.() || isProtected(input.foreground()) });
  pen.left = store.load();
  let stoppedAt = 0;
  pen.on('left', (left) => {
    if (left) stoppedAt = Date.now();
    store.keep(left);
  });
  /** What he has typed is the last text now, so that "simpler" and "say the last sentence differently" are about it. */
  pen.on('done', (did) => {
    const w = (input.listWindows?.() || []).find((x) => String(x.id) === String(did.window));
    lane()?.adopt?.({ text: did.text, source: did.source, win: { id: did.window, title: did.title, exe: w?.exe || '' }, rich: did.rich, choice: did.choice });
  });
  const forget = () => pen.keepLeft(null);
  ctx.onQuit?.(() => {
    kept();
    panel.close();
    if (pen.now) pen.keep();
    try {
      store.flush();
    } catch (e) {
      console.error('The unfinished typing:', e.message);
    }
  });

  // --- the panel ----------------------------------------------------------------------------------------
  const dip = (r) => {
    if (!r) return null;
    const a = ctx.toDip({ x: r.x, y: r.y }), b = ctx.toDip({ x: r.x + r.w, y: r.y + r.h });
    return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
  };
  const theirs = () => (input.listWindows?.() || []).filter((w) => w.w > 0 && w.h > 0 && !w.minimized && w.title && input.programOf?.(w.id)?.pid !== process.pid);
  /** The window that he types in, or that they were in last. */
  const document = () => {
    const all = theirs(), id = pen.now?.window || (panel.typing && panel.before);
    return (id && all.find((w) => String(w.id) === String(id))) || all.find((w) => w.front) || all[0] || null;
  };
  /** Where a text could go, the one that they were in last first. */
  const places = () => {
    const first = document();
    return [first, ...theirs().filter((w) => w.id !== first?.id)].filter(Boolean).slice(0, 9).map((w) => ({ id: String(w.id), title: w.title, app: String(w.exe || '').replace(/\.exe$/i, ''), no: NOT_HERE[appOf(w)] || '' }));
  };
  const caret = async () => {
    const w = document();
    if (!w || String(input.foreground()) !== String(w.id)) return null;
    return dip((await uia?.writing?.(w.id, { letters: 1 }))?.caret);
  };
  let draft = null, saving = null; // a slider that is being pulled is not written to the disk at every step
  const chosen = () => (draft ? { ...styleOf(settings), ...draft, key: 'own' } : styleOf(settings));
  const styleNow = () => {
    const { now } = pen, set = chosen(), how = now ? { ...now.how, speed: Math.round(now.how.speed * now.pace) } : set;
    return { key: now ? now.how.key || '' : set.key, ...sound(how) };
  };
  let note = { text: pen.left?.own ? 'I was rewriting this text when I was closed. This is how it was.' : '', at: Date.now() }, asking = false, aiming = false, starting = false, given = false; // given: what he types was written in the panel
  const say = (text, tone = '') => {
    note = { text, tone, at: Date.now() };
    panel.tell();
  };
  const reworder = () => typist.reworder;
  /** Whether he has done something else for them since, which "undo that" is about then. */
  const lately = (since) => !!ctx.parts.last?.last?.all().some((e) => e.at > since && Date.now() - e.at < 60e3 && !e.keys && !e.job && !e.only);
  /** What he has asked and nobody has answered yet, for as long as an answer counts. */
  const offered = () => (Date.now() - typist.reworder.offer?.at < ASKED_MS ? typist.reworder.offer : null);
  /** Their yes or no to it, said or pressed. */
  const answered = (offer, yes) => {
    typist.reworder.offer = null;
    if (yes) offer.yes();
    return yes ? (pen.now ? 'I’ll change it once the rest is typed.' : '') : 'Okay, it stays.';
  };
  /** How it is to read, and how it does, for the choices on the panel. Measured once for each text. */
  const reads = { of: null, was: null };
  const readsNow = () => {
    const text = pen.now ? pen.all() : pen.left?.rest || '', key = `${text.length} ${text.slice(0, 80)}`;
    if (reads.of !== key && !(pen.now?.feed?.open && Date.now() - reads.at < 1000)) Object.assign(reads, { at: Date.now(), of: key, was: text.trim() ? manner.level(text) : null, tongue: text.trim() ? manner.dialect(text)?.key.slice(0, 2) || tongueOf(text) || 'en' : 'en' });
    const only = (list, kind) => list.map((x) => Object.fromEntries(KINDS_OF[kind].filter((k) => x[k] !== undefined).map((k) => [k, x[k]]))), view = ctx.parts?.manner?.view?.() || { levels: manner.LEVELS, dialects: manner.DIALECTS, tones: manner.TONES };
    return {
      choice: pen.now ? pen.now.choice : pen.left?.choice || {}, measured: reads.was, tongue: reads.tongue, held: offered()?.yes ? 'over' : typist.reworder.busy ? 'rest' : '',
      offers: { levels: only(view.levels, 'levels'), dialects: only(view.dialects, 'dialects').filter((d) => d.tongue === reads.tongue), tones: only(view.tones, 'tones') },
    };
  };
  const state = () => {
    const own = draft || sound(settings.get('liveOwn') || {}), { left, now } = pen;
    return {
      style: styleNow(), own: Number.isFinite(own.speed) ? own : null, typing: !!now, title: now?.title || '', asking, aiming, starting, given, note,
      left: left ? { words: left.words, ends: left.ends.slice(-90), rest: left.rest, title: left.title } : null, places: panel.shown ? places() : [], styles: Object.entries(STYLES).map(([key, s]) => ({ key, ...s })), limits: LIMITS, kinds: Object.keys(KINDS), manner: panel.shown ? readsNow() : null,
    };
  };
  /** Numbers of their own, kept, and for the text that he is typing as well. */
  function tune(value) {
    const set = sound(value), was = styleNow();
    if (!Object.keys(set).length) return;
    draft = { ...sound(chosen()), ...(pen.now ? sound(was) : {}), ...set };
    if (pen.now) pen.steer('style', set), (pen.now.how.key = 'own');
    clearTimeout(saving);
    saving = setTimeout(kept, SAVES_MS);
    panel.tell();
  }
  function kept() {
    clearTimeout(saving);
    if (!draft) return;
    settings.set({ liveStyle: 'own', liveOwn: draft });
    draft = null;
    ctx.broadcast?.();
  }
  function choose(key) {
    kept();
    if (!Object.hasOwn(STYLES, key) && !(key === 'own' && Number.isFinite(settings.get('liveOwn')?.speed))) return null;
    settings.set({ liveStyle: key });
    const style = styleOf(settings);
    if (pen.now) pen.steer('style', sound(style)), (pen.now.how.key = key);
    ctx.broadcast?.();
    panel.tell();
    return style;
  }
  /** From the panel. It says there what came of it, and on the bar when the panel is closed by then. */
  async function begin(text, { window = 0, rest = false, choice = null } = {}) {
    if (starting) return;
    note = { text: '', at: 0 };
    starting = true;
    given = !rest;
    panel.type(false);
    panel.tell();
    try {
      if (window === 'click') {
        aiming = true;
        window = await typist.clicked();
        aiming = false;
        if (!window) return;
      }
      const went = await typist.start(text, { window: rest && !window ? document()?.id : window, rest, choice }), words = went.refused || went.answer;
      say(went.stopped && pen.left && /^Stopped/.test(words) ? '' : words, went.refused || went.failed ? 'no' : note.tone); // the panel shows what is left anyway
      if (!panel.shown && !went.stopped && talk.active) talk.emit('caption', { kind: 'done', text: words, voice: '' });
    } catch (e) {
      say(e.message, 'no');
    } finally {
      starting = aiming = given = false;
      panel.tell();
    }
  }
  async function reword(words) {
    asking = true;
    panel.tell();
    const r = await typist.reword(words);
    asking = false;
    const cents = r.usd ? ` That cost ${r.usd < 0.001 ? 'less than 0.1' : (r.usd * 100).toFixed(1)}¢.` : '';
    if (r.answer) say(`${r.answer}${cents}`, r.failed ? 'no' : '');
    else panel.tell();
    return r;
  }
  const ACTS = {
    play: () => {
      if (!pen.now) return pen.left && begin('', { rest: true });
      const runs = ['types', 'rest', 'checks'].includes(pen.view().state);
      panel.type(false); // the keyboard goes back to the document, or he could not go on
      return pen.steer(runs ? 'wait' : 'on');
    },
    stop: () => (typist.busy || aiming ? typist.stop() : pen.now && talk.stopEverything()),
    back: () => pen.steer('back'),
    rest: () => pen.steer('rest'),
    style: (key) => choose(String(key)),
    tune: (v) => v && typeof v === 'object' && tune(v),
    text: (v) => {
      if (typeof v?.text !== 'string' || v.text.length > 200000 || !Number.isFinite(v.from)) return;
      if (!pen.rewrite(v.text, pen.now ? { from: v.from, fed: panel.since() } : {})) say('That part was typed already, so I left it.', 'no');
      else panel.tell();
    },
    // How what is still to come is to read. Ending a choice only ends it for what the model still writes.
    choose: (v) => {
      const choice = manner.clean(v), ends = Object.keys(manner.clean(v, { ends: true })).filter((k) => v[k] === null), { now } = pen;
      if (now) for (const k of ends) delete now.choice[k];
      if (now?.feed && ends.includes('dialect')) now.feed.dress = null;
      if (Object.keys(choice).length && (now || pen.left)) return reword({ choice, part: 'rest' });
      return panel.tell();
    },
    held: (yes) => offered()?.yes && say(answered(offered(), yes === true)),
    /** What they have selected, rewritten where it stands. */
    over: async (v) => {
      const to = document(), there = () => !to || String(input.foreground()) === String(to.id), l = lane(), choice = manner.clean(v?.choice), only = Object.keys(choice).join() === 'dialect';
      if (!l?.start || pen.now || starting) return null;
      panel.type(false);
      if (!there()) input.focusWindow?.(to.id);
      for (let i = 0; i < 20 && !there(); i++) await new Promise((r) => setTimeout(r, 25)); // Windows takes a moment
      // The same as the spoken wish, so that everything said of it afterwards is understood too.
      const w = understand(`rewrite this live${only ? ' in ' : Object.keys(choice).length ? ', ' : ''}${manner.inWords(choice)}`) || understand('rewrite this live');
      starting = true;
      panel.tell();
      const r = await l.start({ ...w, choice, live: true });
      starting = false;
      return r ? say(r.answer || '') : say('Select the text in your document first, then press this again.', 'no');
    },
    start: (v) => typeof v?.text === 'string' && v.text.length <= 200000 && begin(v.text, { choice: manner.clean(v.choice), window: v.window === 'click' ? 'click' : theirs().find((w) => String(w.id) === String(v.window))?.id || 0 }),
    left: () => pen.left && begin('', { rest: true }),
    forget,
    reword: (v) => {
      if (typeof v !== 'string' || !v.trim() || asking) return null;
      const w = wish(v.trim().slice(0, 400));
      if (w?.how === 'deceives') return say(DECEIVES, 'no');
      return reword(w?.how === 'reword' && w.part === 'rest' ? w : { wish: v.trim().slice(0, 400) });
    },
    places: () => panel.tell(),
  };
  const panel = new PenPanel(ctx, {
    pen, state, caret, act: (what, value) => (Object.hasOwn(ACTS, what) ? ACTS[what](value) : null), doc: () => dip(document()),
    others: () => (ctx.parts?.placing?.everything?.() || []).filter((x) => x.key !== 'typing' && x.key !== 'home').map((x) => x.box?.()).filter(Boolean),
  });
  const open = (o) => {
    ctx.parts?.placing?.about?.('typing', null);
    return panel.show(o);
  };

  ctx.home?.page?.('typing', { open: async () => !!(await open()) }, { of: 'settings#s-write' }); // the button on the settings page

  // --- what is said ------------------------------------------------------------------------------------------
  pen.on('state', (label) => agent.running && agent.emit('state', 'acting', label));
  pen.on('begin', () => ((note = { text: '', at: 0 }), (starting = false)));
  pen.on('done', (did) => say(told(did, minutes).answer, did.sure ? 'yes' : did.sure === null ? '' : 'no'));
  /** @returns what he answers, or null when there was nothing to change */
  async function steer(w) {
    const { reworder } = typist;
    if (SAID[w.how] !== undefined) return pen.steer(w.how) ? { answer: SAID[w.how] } : null;
    if (w.how === 'deceives') return { answer: DECEIVES };
    if (w.how === 'undo') return pen.now ? reworder.takeBack() : null;
    if (w.how === 'both') {
      const [first, second] = w.all, a = await steer(first), b = await steer(second);
      return { answer: [a, b].map((x) => x?.answer).filter(Boolean).join(' ') };
    }
    if (w.how === 'doubt') {
      const name = manner.say(w.level), go = (x) => steer({ how: 'reword', part: 'rest', step: 0, sentences: null, ...x });
      reworder.offer = { at: Date.now(), readers: () => go({ wish: '', choice: { level: w.level } }), child: () => go({ wish: `Tell it in the voice of a child in ${name}, as in a story`, choice: {} }) };
      return { answer: `For readers in ${name}, or as a child in a story?`, asks: true };
    }
    if (w.how === 'reword') {
      const r = await reword(w);
      if (w.always && ctx.parts?.manner?.set?.(w.choice, { hold: 'always' })) return { answer: `${r.answer} And so in every text from now on.`.trim() };
      return r.answer ? { answer: r.answer } : true;
    }
    if (w.how === 'takes') return { answer: pen.now.feed?.open ? 'The text is still being written, so I can’t tell yet.' : `${minutes(pen.msLeft())[0].toUpperCase()}${minutes(pen.msLeft()).slice(1)}.` };
    if (w.how === 'tells') {
      const { all, u, units } = pen.place(), next = units[u?.begun ? u.i + 1 : u?.i];
      return { answer: next ? `Next: “${all.slice(next.from, next.to).replace(/[*#`]/g, '').trim().slice(0, 240)}”` : 'This is the last sentence.' };
    }
    if (w.how === 'drop') return reworder.drop(w);
    if (w.how === 'until') return reworder.until(w.unit);
    if (w.how === 'add') return reworder.add(w.value, w.where);
    if (w.how === 'word') return reworder.word(w);
    if (w.how === 'all') return reworder.same();
    if (w.how === 'speed' || w.how === 'times') {
      const [low, high] = LIMITS.speed, wants = Math.round(w.how === 'speed' ? w.value : pen.view().speed * w.value), value = Math.max(low, Math.min(high, wants));
      pen.steer('speed', value);
      return { answer: value === wants ? w.say || `${value} words a minute.` : `${value} words a minute, which is as ${value === high ? 'fast' : 'slow'} as I go.` };
    }
    if (w.how === 'normal') {
      const { speed } = styleOf(settings);
      pen.steer('speed', speed);
      return { answer: `${speed} words a minute again.` };
    }
    if (w.how === 'style') pen.steer('style', w.value);
    if (w.how === 'named') {
      const { about: _, name, ...numbers } = STYLES[w.value];
      pen.steer('style', numbers);
      pen.now.how.key = w.value;
      panel.tell();
      return { answer: `${name}.` };
    }
    if (w.how === 'back') pen.steer('back', { value: w.value, unit: w.unit, asks: w.asks });
    if (w.how === 'ending') pen.steer('ending', w.value);
    return { answer: w.say || (w.how === 'back' ? (w.value > 1 ? `${w.value} sentences back.` : 'One sentence back.') : w.how === 'ending' ? 'I’ll end it like that.' : 'Okay.') };
  }
  // The panel by its name, and while he types all about the typing: before his settings (“type faster” from now on),
  // “Finish it” and the break of a job, which says that he waits and lets the keys go on.
  talk.use?.({
    heeds: 'words', order: 4.4,
    match(text) {
      const about = panelWish(text, !!pen.now || panel.shown);
      if (about === 'open') return { care: 'now', run: async () => (await open(), { answer: '' }) };
      const it = panel.shown && /^\W*(?:(?:okay|ok|please|now|bob)[ ,]+)*(?:close|hide|dismiss) (?:it|that|this)(?: please| now| again)?\W*$/i.test(text) && ctx.parts?.placing?.handled?.() === 'typing';
      if ((about === 'close' && panel.shown) || it) return { care: 'now', run: async () => (panel.hide(), { answer: '' }) };
      const offer = offered();
      if (offer?.readers) {
        const go = READERS.test(text) ? offer.readers : CHILD.test(text) ? offer.child : null;
        if (go) return { care: 'now', run: () => ((reworder().offer = null), go()) };
      } else if (offer && (YES.test(text) || NO.test(text))) return { care: 'now', run: async () => ({ answer: answered(offer, YES.test(text)) }) };
      const said = pen.now && wish(text), here = said?.how === 'word' && !typist.reworder.knows(said.was) ? null : said;
      if (here?.how === 'undo' && lately(reworder().past.at(-1)?.when || 0)) return null; // the timer that he has set since
      const w = pen.now && (here || (BREAKS[amid(text)?.kind] && { how: BREAKS[amid(text).kind] }));
      return w ? { care: 'now', run: () => steer(w) } : null;
    },
  });
  talk.use?.({
    order: 13, // before anything else that "go on" could mean
    match(text, { running, wasAsked } = {}) {
      if (pen.now || !pen.left || wasAsked) return null;
      const lately = !running && Date.now() - stoppedAt < JUST_MS, left = leftWish(text, lately);
      // The text that waits takes a wish as well: right after he has stopped, or when they say that they mean the rest.
      const how = !left && (lately || (!running && /\bthe (?:rest|remainder)\b/i.test(text))) ? wish(text) : null;
      const on = how?.how === 'both' && how.all[0].how === 'on' && how.all[1].how === 'reword' && how.all[1].part === 'rest' && how.all[1];
      // "Go on, but simpler"
      if (on) return { care: 'certain', run: async () => {
        const made = await steer(on), done = await typist.start('', { rest: true });
        return { answer: done.refused || done.answer || made?.answer || '' };
      } };
      if (how?.how === 'deceives' || (how?.how === 'reword' && how.part === 'rest')) return { care: 'soon', run: () => steer(how) };
      if (left === 'forget') return { care: 'soon', run: async () => (forget(), { answer: 'Okay, the rest is forgotten.' }) };
      if (left !== 'on' || running) return null;
      return { care: 'certain', run: async () => {
        const done = await typist.start('', { rest: true });
        return { answer: done.refused || done.answer };
      } };
    },
  });
  // Said to the panel while it is there: before the bar, which would go out of the way itself.
  talk.use?.({
    heeds: 'words', order: 1.5,
    match(text) {
      const { placing } = ctx.parts || {};
      if (!panel.shown || !(pen.now || placing?.handled?.() === 'typing') || !ASIDE.test(text)) return null;
      return { care: 'now', run: async () => ({ answer: (await placing.tell('typing panel', ['out of the way'])) ? 'Out of the way.' : '' }) };
    },
  });
  pack.pen = pen;
  pack.finish = (text) => ctx.parts?.manner?.finish?.(text, { app: agent.appInFront() }) ?? text;
  pack.holds = (text) => ctx.parts?.manner?.inForce?.({ app: agent.appInFront(), text: {}, open: true, tongue: tongueOf(text) || undefined }).choice || {};
  const left = () => (pen.left ? { id: String(pen.left.at), name: pen.left.rest.replace(/[*#|]/g, '').trim().split(/\s+/).slice(0, 8).join(' '), at: pen.left.at, here: stoppedAt > 0 } : null);
  /** For the rewriter: a new text takes the place of an old one in front of their eyes, see ../pen/over.js. */
  const over = (s, o, more) => typist.over(s, o, more);
  return { pen, panel, over, open, close: () => panel.hide(), left, forget, inside: { typist, store, state, steer, sentenceStart } };
};
