'use strict';
// Videos: questions about the one in front, and "do what this video does". Finds out which video is meant, listens to what
// is said about it, shows its page and the small card beside the work, and hands what was learned to the skills.
// The pieces are in ../video. They are loaded when somebody first speaks of a video.
const path = require('node:path');
const { spawn } = require('node:child_process');
const { read, onList, onWait, onKeep } = require('../video/phrases');
const { Aborted, sleep } = require('../input');
const pack = require('../packs/video');

const TOO_LONG = 600;
const YES = /^(?:(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|go ahead|do it|do that|go on|listen|alright|fine|of course)[\s,.!]*(?:please|do(?: it| that)?|go ahead|listen(?: to it)?|bob|then)?)[\s.!]*$/i;
const NO = /^(?:no|nope|nah|don'?t|not now|never ?mind|forget it|no thanks?|no thank you|leave it|cancel)\b/i;
const RESUME = /^(?:(?:ok(?:ay)?|yes|now|then|please)[\s,]+)*(?:go on|continue|carry on|try (?:it )?again|once more|resume|keep going|start again|from there)(?:[\s,]+(?:from there|now|please|with the (?:steps|video)|bob))*[\s.!]*$/i;

module.exports = (ctx) => {
  const { talk, agent, input, settings, home, apps, files } = ctx, electron = () => ctx.electron || require('electron');
  let made = null, op = null, wantFile = 0, wantKeep = 0, resumeUntil = 0, loose = null, closed = false;

  // --- which video --------------------------------------------------------------------------------------------------
  const { which } = require('../browser-link/intent');
  const problem = (...a) => require('../video/player').problem(...a);
  async function front(signal, before) {
    const { LinkPlayer, FilePlayer, PLAYS } = require('../video/player'), own = home?.window?.()?.isFocused?.();
    let w = own ? null : agent.front();
    if (!w) {
      // Asked from his own window: the video is behind it.
      if (before && (await before.open())) return before;
      w = input.listWindows().find((x) => !x.min && !x.minimized && x.title && (which(x.exe) || PLAYS.test(x.title.split(/\s[-–—|]\s/)[0])));
      if (!w) throw problem('novideo', 'I don’t see a video. Open it, or give me its link.');
      input.focusWindow(w.id);
      await sleep(300);
      w = agent.front() || w;
    }
    signal?.throwIfAborted();
    if (which(w.exe)) {
      const link = ctx.parts.browserlink, reach = link?.reach?.();
      if (!reach) throw problem('nolink', link?.supported?.() ? 'To read a video in your browser I need the browser link. Say “connect to my browser”, or give me the link of the video and I’ll open it in my own browser.' : 'I can’t look into your browser on this computer. Give me the link of the video and I’ll open it in my own browser.');
      const { foreground } = require('../browser-link/channel');
      let tab;
      try { tab = await foreground(ctx, reach.ch, w); } catch (e) { void reach.ch.close?.(); throw e.video ? e : problem('link', e.message || 'I couldn’t tell which tab is in front. Click into the video and ask me again.'); }
      if (before?.kind === 'link' && before.tab.tabId === tab.tabId && before.tab.browser === tab.browser) { void reach.ch.close?.(); return before; }
      return new LinkPlayer(ctx, reach, tab);
    }
    const film = await FilePlayer.inFront(ctx, w);
    if (film) { if (before?.key === film.key) { film.close(); return before; } return film; }
    if (before && (await before.open())) return before; // it goes on behind another window
    throw problem('novideo', 'I don’t see a video in front. Open it, or give me its link.');
  }

  /** The words on a still, read on this PC, or null when it can't. */
  async function words(shot) {
    if (!agent.reader?.able || !/^data:image\/\w+;base64,/.test(shot.image)) return null;
    const got = await agent.reader.read({ data: Buffer.from(shot.image.split(',')[1], 'base64'), plain: true });
    return got?.lines?.map((l) => l.text || (l.words || []).map((x) => x.s || x.text).join(' ')).join(' ') || null;
  }

  // --- the two halves -----------------------------------------------------------------------------------------------
  function core() {
    if (made) return made;
    const { Session } = require('../video/session'), { Lesson } = require('../video/lesson'), { askModel } = require('../video/model'), { listenThrough } = require('../video/listen');
    const { OwnPlayer } = require('../video/player');
    const ask = (request, signal, paid) => askModel(ctx, request, signal, paid);
    const visit = (url, signal) => OwnPlayer.visit(ctx, url, signal);
    const session = new Session({
      front, visit, ask, read: words, tell, changed, settings: () => ({ jump: settings.get('videoJump') !== false, stills: settings.get('videoStills') !== false }),
      listen: (player, o) => { if (!settings.key()) throw new Error('For that I need your OpenAI key. You can add it in Settings.'); const session = agent.thrift?.session; return listenThrough({ player, key: settings.key(), ...o, spent: (usd) => { talk.addCost(usd, true, null, 'hear', session); o.spent(usd); } }); },
    });
    const lesson = new Lesson({
      agent, ask, visit, tell, changed, card, allow: () => settings.get('videoStills') !== false, keyed: () => !!settings.key(),
      find: (name, also) => files.find(name, { also }),
      way: (exe, name) => ctx.parts.programs?.way?.(exe, name) || [],
      program: (name) => apps.find(name, 60),
      where: (id) => input.programOf?.(id)?.path || '',
      launch: (exe, file, app) => (app ? apps.launch(app) : start(exe, file)),
      open: (file) => files.open(file),
      alone: (text, title) => { const web = agent.web || ctx.parts.web; if (!web?.start) throw new Error('My own browser isn’t there just now.'); return web.start(text, { title }); },
      follow({ lines, failed, worked, done }) {
        talk.emit('caption', { kind: 'clear' });
        agent.screen?.followCursor?.();
        talk.jobs.begin('Do what the video shows', { known: true });
        agent.follow({ text: 'Do what the video shows', lines, done, how: 'from a video that he has read', failed, worked });
      },
      save: (raw) => skills().add(raw),
      update(id, how, values) {
        const s = skills().get(id);
        if (!s) return;
        skills().update(id, { how, params: s.params.map((p) => { const m = /^v_(s\d+)$/.exec(p.key); return m && values[m[1]] ? { ...p, value: values[m[1]] } : p; }) });
        skills().ran(id);
      },
    });
    return (made = { session, lesson });
  }
  const skills = () => { const s = ctx.parts.skills?.store; if (!s) throw new Error('I can’t keep skills just now.'); return s; };
  const start = (exe, file) => new Promise((resolve, reject) => {
    const child = spawn(exe, [file], { detached: true, stdio: 'ignore', windowsHide: false });
    child.once('error', () => reject(new Error(`I couldn’t open ${path.basename(file)} there.`)));
    child.once('spawn', () => { child.unref(); resolve(); });
  });

  // --- what he says by himself --------------------------------------------------------------------------------------
  /** Something that nobody has asked for this minute: it is time, it is done, or he needs them. */
  function tell({ answer, voice = answer, ask = false }) {
    if (closed) return;
    const say = () => {
      if (!talk.active) return void ctx.parts.tasks?.say?.(answer, voice);
      const open = ask && !agent.running;
      if (open) { talk.asked = true; if (made?.lesson.offerKeep) wantKeep = talk.request || 0; }
      talk.emit('caption', { kind: open ? 'ask' : 'say', text: answer, voice });
    };
    if (made?.lesson.phase !== 'done') return say();
    // After the word that it is done, and not over it.
    const { request } = talk, end = Date.now() + 9000;
    const quiet = () => {
      if (closed || talk.request !== request) return;
      if ((agent.running || talk.voice?.talking?.()) && Date.now() < end) return void setTimeout(quiet, 150).unref?.();
      say();
    };
    setTimeout(quiet, 150).unref?.();
  }
  let telling = null;
  function changed() { telling ||= setTimeout(() => { telling = null; if (!closed) home?.tell?.('video', view()); }, 40); telling.unref?.(); }

  // --- the card beside the work -------------------------------------------------------------------------------------
  let panel = null;
  function card(what) {
    try { show(what); } catch (e) { console.error('Video card:', e.message); } // he has said it as well, so it goes on without
  }
  function show(what) {
    if (!what) return panel?.hide();
    if (!panel) {
      const { WatchPanel } = require('../teach/panel');
      panel = new WatchPanel(ctx, { answer: (a) => reply(a) }, { page: 'video', title: 'Bob needs you for a step', name: 'the step of the video', width: 372, height: 520, keys: true });
    }
    const { step } = what;
    panel.show({ kind: what.kind, words: what.words, still: what.still || '', title: step?.words || '', at: step ? step.at : null, value: step?.value || '', label: step?.label || '' });
  }
  /** What was pressed or written on the card. Only these answers exist. */
  function reply(a) {
    const kinds = { done: 1, skip: 1, stop: 1, fine: 1, again: 1 }, w = made?.lesson.waiting;
    if (!w || !a) return;
    if (kinds[a.kind]) return made.lesson.answer({ kind: a.kind });
    const text = String(a.text || '').replace(/[\r\n|{}]+/g, ' ').trim().slice(0, 120);
    if (a.kind === 'name' && text) made.lesson.answer({ kind: 'name', name: text });
    if (a.kind === 'value') made.lesson.answer({ kind: 'value', value: text || w.step?.value || '' });
  }

  // --- one thing at a time ------------------------------------------------------------------------------------------
  /** Runs something that takes a while and can be stopped. @returns what to say, or true when all is said */
  async function run(fn, text) {
    op?.abort(new Aborted());
    const ctl = (op = new AbortController());
    try {
      const r = await fn(ctl.signal);
      if (op !== ctl) return true;
      if (!r) return r === null ? null : true;
      if (r === true) return true;
      if (r.ask) { talk.told?.(text, r.answer); talk.asked = true; talk.emit('caption', { kind: 'ask', text: r.answer, voice: r.voice || r.answer }); if (!agent.running) talk.setState?.('ready'); return true; }
      return r;
    } catch (e) {
      if (ctl.signal.aborted || e instanceof Aborted) return true;
      if (!e.video) console.error('Video:', e.message);
      return { answer: e.message };
    } finally {
      if (op === ctl) op = null;
      changed();
    }
  }
  /** Reads the tutorial and lays out its steps. */
  async function follow({ link, file }, signal) {
    const { session, lesson } = core();
    if (agent.running || lesson.busy) throw problem('busy', 'I’m still busy. Ask me again when I’m done.');
    if (!settings.key()) throw problem('key', 'To read a tutorial I need your OpenAI key. You can add it in Settings.');
    signal?.addEventListener('abort', () => lesson.phase === 'reading' && lesson.stopped(), { once: true });
    const film = await session.load({ link, signal });
    if (!film.cues.length) return session.offerListening(film, { act: 'follow', file });
    home?.open?.('video');
    if (!agent.running) talk.emit('caption', { kind: 'say', text: 'I’m reading the video.' });
    const r = await lesson.read(session.player, { file });
    wantFile = 0;
    return r;
  }
  /** A yes to listening may have been for a tutorial. */
  async function yes(signal) {
    const { session } = core(), r = await session.yes(signal);
    return r?.then?.act === 'follow' ? follow({ file: r.then.file }, signal) : r;
  }
  async function begin(from, text) {
    const { request } = talk;
    // Before it begins he may have had to ask for a window. Their answer was a sentence of its own, so what comes now belongs to that one.
    const late = () => text && talk.request !== request;
    let r;
    try { r = await core().lesson.start({ from }); } catch (e) {
      if (!late() || !e.message || e instanceof Aborted) throw e;
      r = { answer: e.message };
    }
    if (r?.ask) wantFile = (talk.request || 0) + 1;
    if (r?.answer && late()) { tell(r); return true; }
    return r;
  }

  // --- what people say ----------------------------------------------------------------------------------------------
  const near = (n) => n && (talk.request || 0) - n <= 1;
  /** While a step waits for them, what they say is about that step. */
  talk.use({
    order: 2.6, own: true,
    match(text, { practice } = {}) {
      const w = !practice && made?.lesson.waiting, a = w && text.length < 200 && onWait(text, { kind: w.kind, step: w.step });
      return a ? { care: 'certain', run: () => { if (a.kind === 'stop') { talk.emit('caption', { kind: 'say', text: 'Okay, I’ll stop here.' }); agent.halt(); made.lesson.stopped(); return true; } made.lesson.answer(a); return true; } } : null;
    },
  });
  const skill = {
    order: 7.081,
    match(text, { practice, wasAsked = false, running = false } = {}) {
      if (!text || text.length > TOO_LONG) return null;
      if (/\bthumbnails?\b/i.test(text) && require('../craft/picture/wishes').wants(text)) return null; // a picture for a video is designed, see ./craft.js
      const s = made && !practice ? made.session : null, l = made && !practice ? made.lesson : null;
      if (l && !running) {
        if (l.phase === 'choose' && wasAsked) { const go = l.chapterOf(text); if (go) return { care: 'soon', run: () => run(() => l.read(l.player, go), text) }; }
        if (l.phase === 'list') { const a = onList(text, l.how.steps), found = a && (wasAsked || (a.act !== 'drop' && (a.act !== 'start' || /\b(?:start|begin|steps|carry)\b/i.test(text)))) && listed(a, text); if (found) return found; }
        if (l.phase === 'list' && wantFile && wasAsked && !read(text)) return { care: 'soon', run: () => run(() => useFile(text.replace(/[.?!]+$/, ''), true), text) };
        if (l.stoppedAt && RESUME.test(text) && Date.now() < resumeUntil) return { care: 'soon', run: () => run(() => begin(l.stoppedAt), text) };
        if (l.offerKeep) { const a = onKeep(text); if (a && (wasAsked || near(wantKeep) || (a.act === 'keep' && /\bskill\b|\bkeep\b/i.test(text)))) return { care: 'soon', run: () => run(async () => keep(a), text) }; }
      }
      if (s?.offer && wasAsked) {
        if (YES.test(text)) return { care: 'soon', run: () => run((signal) => { if (s.offer.kind === 'listen') talk.emit('caption', { kind: 'say', text: 'Okay, I’m listening to it. I’ll tell you when I’m through.' }); return yes(signal); }, text) };
        if (NO.test(text)) { return { care: 'soon', run: () => { s.offer = null; changed(); return { answer: 'Okay.' }; } }; }
      }
      const got = read(text, { fresh: !!s?.fresh, alert: !!s?.alert, words: (t) => s?.words(t) || 0 });
      if (!got) return null;
      return { care: got.act === 'follow' ? 'soon' : 'now', run: () => run((signal) => act(got, signal), text) };
    },
  };
  talk.use(skill);

  function act({ act: what, link, ...a }, signal) {
    const { session } = core(), about = { link, signal };
    switch (what) {
      case 'ask': return session.question(a.q, { ...about, sure: a.sure !== false });
      case 'points': return session.main(a.n, about).then((r) => { if (r.list) home?.open?.('video'); return r; });
      case 'more': return session.more(1, signal);
      case 'before': return session.more(-1, signal);
      // Where no video tells me about itself there may still be a button for it, which the hands can press.
      case 'intro': return session.intro(about).catch((e) => { if (e.video === 'novideo') return null; throw e; });
      case 'goto': return session.goto(a.what, { ...about, sure: a.sure !== false });
      case 'time': return session.time(a.at, about);
      case 'alert': return session.tellWhen(a.what, about);
      case 'noalert': session.quiet(); return { answer: 'Okay, I won’t tell you.' };
      case 'follow': return follow({ link, file: a.file }, signal);
      default: home?.open?.('video'); return { answer: 'Here are your videos.' };
    }
  }
  function listed(a, text) {
    const { lesson } = made, name = (ids) => (ids.length === 1 ? `“${lesson.step(ids[0]).words}”` : `${ids.length} steps`);
    const now = (fn) => ({ care: 'soon', run: () => run(async () => fn(), text) });
    switch (a.act) {
      case 'start': return now(() => begin('', text));
      case 'drop': return now(() => { lesson.drop(); return { answer: 'Okay, I’ve put the list away.' }; });
      case 'out': return now(() => { const left = lesson.toggle(a.ids, true); return { answer: `I’ve taken out ${name(a.ids)}. ${left} left.` }; });
      case 'in': return now(() => { lesson.toggle(a.ids, false); return { answer: `${name(a.ids)} ${a.ids.length === 1 ? 'is' : 'are'} back in.` }; });
      case 'value': return now(() => { lesson.value(a.ids[0], a.value); return { answer: `I’ll take ${a.value} for “${lesson.step(a.ids[0]).label}”.` }; });
      case 'file': return now(() => (a.name ? useFile(a.name) : choose()));
      default: return null;
    }
  }
  async function useFile(name, start) {
    const { lesson } = core();
    if (!(await lesson.chooseFile(name))) return { ask: true, answer: `I don’t find “${name}” in your folders. Say another name, or choose the file on the page.` };
    wantFile = 0;
    changed();
    return start ? begin('', name) : { answer: lesson.fileWords() };
  }
  async function choose() {
    const { lesson } = core(), { WORKS } = require('../video/lesson');
    const { canceled, filePaths } = await electron().dialog.showOpenDialog(home.window(), { title: 'Which file should I work on? I take a copy.', properties: ['openFile'] });
    if (canceled || !filePaths[0]) return { answer: 'No file, then.' };
    if (!WORKS.test(filePaths[0])) throw new Error('I don’t work on this kind of file.');
    await lesson.chooseFile(filePaths[0]);
    changed();
    return { answer: lesson.fileWords() };
  }
  function keep({ act: what, name }) {
    const { lesson } = made;
    if (what === 'drop') { lesson.offerKeep = false; changed(); return { answer: 'Okay, I won’t keep it.' }; }
    const s = lesson.keep(name);
    return { answer: `Kept as “${s.name}”. Say that name and I’ll do it again. You find it on the Skills page.` };
  }

  // --- a skill that came from a video --------------------------------------------------------------------------------
  pack.job = (id) => {
    const l = made?.lesson;
    if (l?.follow_ && l.phase === 'running' && (l.skill || '') === id) return l.follow_;
    if (!id) return null;
    // The model does it as a part of something larger, in what is open.
    if (loose?.id === id) return loose.job;
    const s = ctx.parts.skills?.store?.get(id);
    if (!s?.how) return null;
    const { Follow } = require('../video/follow'), { lesson } = core();
    if (lesson.busy || lesson.phase === 'list' && !lesson.skill) return null;
    lesson.repeat(s, {});
    lesson.how.exe ||= agent.front()?.exe || '';
    loose = { id, lesson, job: new Follow({ agent, how: lesson.how, values: lesson.values, tools: lesson.tools() }) };
    lesson.phase = 'running';
    lesson.follow_ = loose.job;
    return loose.job;
  };
  agent.on('finished', () => {
    if (loose) {
      const { id, lesson, job } = loose;
      loose = null;
      try { if (!agent.halted && !job.trouble.length) lesson.update(id, lesson.how, job.values); } catch (e) { console.error('Video:', e.message); }
      lesson.over();
      lesson.set('idle');
    } else if (made?.lesson.phase === 'running') made.lesson.stopped();
    if (made?.lesson.phase === 'stopped') resumeUntil = Date.now() + 20 * 60e3;
  });
  function hook() {
    const it = ctx.parts.skills?.talk;
    if (!it || it.learned) return;
    it.learned = (s, values, lines, text) => {
      const { lesson } = core();
      if (agent.running || lesson.busy) return { answer: 'I’m still busy. Say it again when I’m done.' };
      void run(async () => { await lesson.repeat(s, values); return begin('', text); }, text).then((r) => r && r !== true && tell(r));
      return true;
    };
  }
  setImmediate(hook); // the other parts are there then

  // --- the page -----------------------------------------------------------------------------------------------------
  function view() {
    const learned = (ctx.parts.skills?.store?.items || []).filter((s) => s.how).map((s) => ({ id: s.id, name: s.name, video: s.how.video.title, program: s.how.program, steps: s.lines.length, runs: s.runs, heart: s.how.clean >= 2, last: s.last }));
    return { session: made?.session.view() || null, lesson: made?.lesson.view() || null, learned, busy: !!op, linked: !!ctx.parts.browserlink?.reach && !!ctx.parts.browserlink.supported?.(), jump: settings.get('videoJump') !== false, stills: settings.get('videoStills') !== false };
  }
  const said = (v, most = 300) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
  /** For a button: what he would say comes back and stands on the page; nobody is spoken to. */
  async function quietly(fn) {
    const r = await run(async (signal) => { const x = await fn(signal); return x?.ask ? { ...x, ask: false } : x; }, '');
    if (r === null) return { answer: 'The video doesn’t answer that.', view: view() };
    return { ...(r && r !== true ? { answer: r.answer } : {}), view: view() };
  }
  const link = (v) => { const url = require('../video/phrases').linkIn(said(v, 2000)); if (v && !url) throw new Error('That isn’t a web address I can open.'); return url; };
  home?.page?.('video', {
    list: view,
    ask: ({ q, url } = {}) => { const text = said(q); if (!text) throw new Error('Write a question first.'); return quietly((signal) => core().session.question(text, { link: link(url), signal })); },
    points: ({ url } = {}) => quietly((signal) => core().session.main(5, { link: link(url), signal })),
    open: ({ url } = {}) => quietly(async (signal) => { const f = await core().session.load({ link: link(url), signal }); return f.cues.length ? { answer: '' } : core().session.offerListening(f, null); }),
    more: () => quietly((signal) => core().session.more(1, signal)),
    at: (seconds) => quietly((signal) => { if (!Number.isFinite(seconds)) throw new Error('That isn’t a time.'); return core().session.at(seconds, signal); }),
    listen: () => quietly((signal) => yes(signal)),
    nolisten: () => { if (made) made.session.offer = null; return { view: view() }; },
    noalert: () => { made?.session.quiet(); return { view: view() }; },
    follow: ({ url } = {}) => quietly((signal) => follow({ link: link(url) }, signal)),
    chapter: (n) => quietly(() => { const { lesson } = core(), go = lesson.chapterOf(n === 'all' ? 'all of it' : String(Number(n) + 1)); if (!go) throw new Error('That chapter isn’t there any more.'); return lesson.read(lesson.player, go); }),
    step: ({ id, out } = {}) => { core().lesson.toggle([said(id, 8)], !!out); return { view: view() }; },
    value: ({ id, value } = {}) => { core().lesson.value(said(id, 8), said(value, 120)); return { view: view() }; },
    file: () => quietly(() => choose()),
    nofile: () => { core().lesson.file = null; return { view: view() }; },
    start: () => quietly(async () => { const l = core().lesson, r = await begin(l.stoppedAt); if (r === true) home.window()?.minimize?.(); return r; }),
    answer: (a) => { reply(a); return { view: view() }; },
    keep: (name) => quietly(async () => keep({ act: 'keep', name: said(name, 60) })),
    prefer: ({ jump, stills } = {}) => { talk.emit('prefer', { ...(typeof jump === 'boolean' ? { videoJump: jump } : {}), ...(typeof stills === 'boolean' ? { videoStills: stills } : {}) }); return { view: view() }; },
    drop: () => { op?.abort(new Aborted()); if (agent.running && made?.lesson.phase === 'running') agent.halt(); made?.lesson.drop(); return { view: view() }; },
    stop: () => { op?.abort(new Aborted()); if (agent.running && made?.lesson.phase === 'running') { agent.halt(); made.lesson.stopped(); } return { view: view() }; },
    again: (id) => quietly(async () => { const s = skills().get(said(id, 60)); if (!s?.how) throw new Error('This skill is no longer there.'); if (agent.running) throw new Error('I’m busy. Try again when I’m done.'); await core().lesson.repeat(s, Object.fromEntries(s.params.map((p) => [p.key, p.value]))); return { answer: core().lesson.fileWords() }; }),
  });

  const liking = () => `${settings.get('videoJump')} ${settings.get('videoStills')}`;
  let likes = liking();
  ctx.onSettings?.(() => likes !== (likes = liking()) && changed()); // switched by a word: the page that is open says so as well

  // --- the end of things --------------------------------------------------------------------------------------------
  function stop() { op?.abort(new Aborted()); op = null; made?.session.hearing?.stop?.(); made?.lesson.stopped(); changed(); }
  talk.on('stopped', stop);
  talk.on('account-changed', () => { stop(); made?.lesson.drop(); made?.session.close(); });
  ctx.onQuit?.(() => { closed = true; op?.abort(new Aborted()); panel?.close(); made?.session.close(); made?.lesson.over(); });

  return { ask: (q, o) => act({ act: 'ask', q, ...o }), close: () => { made?.lesson.drop(); made?.session.close(); }, inside: { core, view, run, act, skill, reply, get panel() { return panel; }, front } };
};
