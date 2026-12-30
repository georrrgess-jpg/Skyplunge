'use strict';
// "Do what this video does", from the first look to the skill that stays: reads the tutorial, lays the steps out for the
// user, makes a copy of their file, does the steps in it with follow.js, and offers to keep what it has learned. The
// stills live in memory and go when it is over; the video itself is saved nowhere.
const fs = require('node:fs');
const path = require('node:path');
const { hintsIn } = require('./hints');
const { pick, probesFor, MOST } = require('./moments');
const { stepsAsk, checkedSteps, partsOf, sentence, PART } = require('./steps');
const { proper, byHeart, skillOf, lineOf, ranOnce } = require('./knowhow');
const { timeOf } = require('./captions');
const { problem } = require('./player');
const { Follow } = require('./follow');
const { key: keyOf } = require('../menus/names');
const { sleep, Aborted } = require('../input');
const { which } = require('../browser-link/intent');

const WIDE = 1280, OPEN_MS = 20e3;
const MOST_COPY = 4 * 1024 ** 3;
/** Files of the programs that tutorials are about. None of them can run code by being opened. */
const WORKS = /\.(?:png|jpe?g|gif|webp|heic|tiff?|bmp|psd|xcf|kra|ora|svg|ai|eps|pdf|docx?|odt|rtf|txt|md|xlsx?|ods|csv|tsv|pptx?|odp|wav|mp3|flac|ogg|m4a|aac|aup3?|mp4|mov|mkv|webm|avi|m4v|mlt|kdenlive|osp|blend|fbx|obj|stl|step|f3d|dwg|dxf|scad|fcstd|skp|indd|idml|sla|afphoto|afdesign|afpub|drawio|vsdx?|one|flp|als|musx?|mscz)$/i;
const KINDS = [
  [/photo|picture|image|drawing|graphic|logo|foto|bild/i, /\.(?:png|jpe?g|gif|webp|heic|tiff?|bmp|psd|xcf|kra|ora|svg|ai)$/i],
  [/sound|audio|music|song|voice|podcast|recording|track/i, /\.(?:wav|mp3|flac|ogg|m4a|aac|aup3?|flp|als)$/i],
  [/table|sheet|data|workbook|calc|excel/i, /\.(?:xlsx?|ods|csv|tsv)$/i],
  [/video|film|clip|movie/i, /\.(?:mp4|mov|mkv|webm|avi|m4v|mlt|kdenlive|osp)$/i],
  [/slide|presentation/i, /\.(?:pptx?|odp)$/i], [/document|text|letter|page/i, /\.(?:docx?|odt|rtf|txt|md|pdf)$/i],
];
const SAVES = /\b(?:save|export|speichern|exportieren)\b/i;
const quoted = (s) => `“${s}”`;
const sentenceOf = (s) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/([^.!?…])$/, '$1.');

/** "harbor (copy).png", then "harbor (copy 2).png": beside the first, never over anything. */
async function copyOf(file) {
  const st = await fs.promises.lstat(file).catch(() => null);
  if (!st?.isFile()) throw new Error(`I can’t find ${path.basename(file)} any more.`);
  if (st.size > MOST_COPY) throw new Error(`${path.basename(file)} is too large to copy.`);
  const { dir, name, ext } = path.parse(file), base = name.replace(/ \(copy(?: \d+)?\)$/i, '');
  for (let i = 1; i < 100; i++) {
    const to = path.join(dir, `${base} (copy${i > 1 ? ` ${i}` : ''})${ext}`);
    try { await fs.promises.copyFile(file, to, fs.constants.COPYFILE_EXCL); return to; } catch (e) {
      if (e.code === 'EEXIST') continue;
      throw new Error(['ENOSPC'].includes(e.code) ? 'There isn’t enough room for a copy of your file.' : ['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? `I’m not allowed to write in the folder of ${path.basename(file)}.` : `I couldn’t copy ${path.basename(file)}.`);
    }
  }
  throw new Error(`There are too many copies of ${path.basename(file)} already.`);
}

const MAKER = /^(?:microsoft|adobe|libreoffice|openoffice|apache|google|autodesk|corel|affinity|davinci|the|ms|studio|editor)$/, EDITION = /^(?:v?\d[\d.]*|v|cs\d|cc|ce|pro|x64|x86|bit|beta|preview|portable|classic|free|trial|desktop|app|version|edition|community)$/;
const tokensOf = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[^\p{L}\p{N}+]+/u).filter(Boolean);
/** The words that make the name, without the maker, the version and the edition. "Paint 3D" keeps its 3D. */
const coreOf = (words) => { const own = words.filter((w) => !MAKER.test(w)), name = own.filter((w, i) => !i || !EDITION.test(w)); return name.length ? name : words; };
/**
 * Whether a window belongs to a program, by whole words: "Word" is neither WordPad nor 1Password, and Photoshop is not Photos.
 * A page has its name somewhere in the title of the browser. A program has it at the end, or at the beginning with its version.
 */
function runs(w, program, web = false) {
  const want = coreOf(tokensOf(program)), name = want.join(' '), plain = want.join('');
  if (!want.length) return true;
  const title = tokensOf(w.title);
  if (web) return ` ${title.join(' ')} `.includes(` ${name} `) || (plain.length > 5 && title.join('').includes(plain));
  const own = coreOf(tokensOf(String(w.exe || '').replace(/\.exe$/i, '').replace(/(?:[-_ ]?(?:x?64|32|\d[\d.]*|portable))+$/i, '')));
  if (own.length && (own.join('') === plain || (want.length > 1 && want.at(-1).length > 3 && own.join(' ') === want.at(-1)))) return true;
  const segments = String(w.title || '').split(/\s[-–—|]\s/), named = (s) => coreOf(tokensOf(s)).join(' ') === name;
  return named(segments.at(-1)) || (segments.length > 1 && tokensOf(segments[0]).length > want.length && named(segments[0]));
}

class Lesson {
  /**
   * @param deps { agent, ask(request, signal, paid) or null without a key, visit(url, signal), find(name) => [{ file }], way(exe, name),
   *   program(name) => { name } or null, launch(program file, document), open(file), where(hwnd) => the file of a program,
   *   follow({ lines, failed, worked }), keep(raw) => skill, update(id, change), tell({ answer, voice }), changed(), card(what or null), stills(),
   *   alone(text, title) gives a job to his own browser }
   */
  constructor(deps) {
    Object.assign(this, { patience: OPEN_MS }, deps); // `allow` whether stills may be taken, `keyed` whether there is a key
    this.clear();
  }

  clear() {
    this.ctl?.abort(new Aborted());
    this.ctl = null;
    this.waiting?.end({ kind: 'stop' });
    this.shutVideo();
    this.phase = 'idle'; // reading | choose | list | opening | running | done | stopped
    this.how = null;
    this.out = new Set();
    this.values = {};
    this.stills = new Map();
    this.file = null; // { file, copy }
    this.skill = null; // the id of the one that is being done, or that it was kept as
    this.left = 0;
    this.usd = 0;
    this.note = '';
    this.part = null;
    this.at = null; // the step in hand: { step, does }
    this.did = new Set();
    this.follow_ = null;
    this.waiting = null;
    this.looked = 0; // pictures that were fetched again
  }

  /** Puts it all away. The stills go with it. */
  drop() { this.clear(); this.card?.(null); this.changed?.(); }
  get busy() { return ['reading', 'opening', 'running'].includes(this.phase); }
  set(phase, note = '') { this.phase = phase; this.note = note; this.changed?.(); }
  async model(request, signal) { return this.ask(request, signal, (usd) => (this.usd += usd)); }

  // --- reading ------------------------------------------------------------------------------------------------------
  /**
   * From the film to the list of steps.
   * @param player with its film loaded  @param file words for the user's file  @param span [from, to] of a chapter
   * @returns { answer, voice }
   */
  async read(player, { file = '', span = null } = {}) {
    const { film } = player;
    this.clear();
    const ctl = (this.ctl = new AbortController()), { signal } = ctl;
    this.film = { title: film.title, site: film.name, url: film.link || player.url || '', length: film.length, locked: film.locked };
    this.wanted = file;
    if (!span && film.length > PART) {
      const heads = film.chapters.filter((c, i, all) => (all[i + 1]?.at ?? film.length) - c.at > 20);
      if (heads.length > 2) {
        this.chapters = heads.map((c) => ({ ...c, to: film.chapters.find((x) => x.at > c.at)?.at ?? film.length }));
        this.player = player;
        this.set('choose');
        return { ask: true, answer: `This video is ${timeOf(film.length)} long. Which chapter shall I do? Say its name, or “all of it”.` };
      }
    }
    try {
      this.part = 0;
      this.set('reading', 'Reading the captions');
      const [from, to] = span || [0, film.length], hints = hintsIn(film.cues).filter((h) => h.at >= from && h.at < to);
      if (!hints.length) throw problem('nosteps', 'Nobody in this video names anything to press. It doesn’t seem to be a tutorial that I can follow.');
      const shots = film.locked || this.allow?.() === false ? [] : await this.pictures(player, hints, from, to, signal);
      const parts = partsOf(film, from, to), all = { steps: [], left: 0 };
      for (const [i, [a, b]] of parts.entries()) {
        this.part = 0.6 + (0.4 * i) / parts.length;
        this.set('reading', 'Making the list of steps');
        const own = shots.filter((s) => s.at >= a - 2 && s.at < b + 2);
        const got = checkedSteps(await this.model(stepsAsk({ film, hints, stills: own, from: a, to: b, front: null }), signal), { film, stills: own, from: a, to: b });
        signal.throwIfAborted();
        for (const k of ['title', 'program', 'version', 'file']) all[k] ||= got[k];
        all.web ||= got.web;
        all.left += got.left;
        all.steps.push(...got.steps);
      }
      const how = proper({ ...all, steps: all.steps.slice(0, 80).map((s, i) => ({ ...s, id: `s${i + 1}` })), video: this.film });
      if (!how) throw problem('nosteps', 'I couldn’t make out any steps in this video that I can do.');
      // Only the picture that a step goes by stays, and only until this is over.
      all.steps.slice(0, 80).forEach((s, i) => { const shot = shots.find((x) => x.n === s.still); if (shot) this.stills.set(`s${i + 1}`, shot.image); });
      Object.assign(this, { how, left: all.left, part: null, player: null });
      await this.chooseFile(file).catch(() => {});
      this.set('list');
      const n = how.steps.length, taste = how.steps.filter((s) => s.taste).length, hand = how.steps.filter((s) => s.does === 'hand').length;
      const parts2 = [taste && `${taste === 1 ? 'one is' : `${taste} are`} a matter of taste, there I stop for you`, hand && `${hand === 1 ? 'one is' : `${hand} are`} for your hand`].filter(Boolean);
      return { ask: true, answer: `${quoted(how.title)}: ${n} step${n === 1 ? '' : 's'}${how.program ? ` in ${how.program}` : ''}${parts2.length ? `; ${parts2.join(', and ')}` : ''}. ${this.fileWords()} Take out what you don’t want, then say “start”.` };
    } catch (e) {
      if (this.ctl === ctl) { this.clear(); this.set(signal.aborted ? 'idle' : 'stopped', signal.aborted ? '' : e.message); }
      throw e;
    }
  }

  /** Stills where something is named, or where a menu or a box comes up. @returns [{ n, at, image }] */
  async pictures(player, hints, from, to, signal) {
    let boxes = [];
    this.set('reading', 'Looking where a menu or a box comes up');
    try { ({ boxes } = await player.changes(probesFor(to, hints, from), signal)); } catch (e) { if (signal.aborted) throw e; } // the words are enough then
    const out = [], moments = pick({ hints, boxes, length: to, from, to }, MOST);
    for (const [i, m] of moments.entries()) {
      this.part = 0.2 + (0.4 * i) / moments.length;
      if (i % 5 === 0) this.set('reading', `Looking at ${moments.length} moments in the video`);
      try { const s = await player.still(m.at, WIDE, signal); if (s.image) out.push({ n: i + 1, at: s.at ?? m.at, image: s.image }); } catch (e) { if (signal.aborted) throw e; if (e.video === 'locked' || e.video === 'tainted') break; }
    }
    return out;
  }

  /** Which part they mean, by its name or its number. @returns what read() takes, or null */
  chapterOf(text) {
    if (this.phase !== 'choose') return null;
    const { player, wanted: file, chapters } = this, s = text.toLowerCase().replace(/^(?:the |do |take |chapter |number )+/, '').replace(/[.!?]+$/, '').trim();
    if (/^(?:all(?: of (?:it|them))?|everything|whole(?: (?:thing|video))?|yes)$/.test(s)) return { file, span: [0, player.film.length] };
    const named = s.length > 2 ? chapters.filter((c) => c.title.toLowerCase().includes(s)) : [];
    const hit = (/^\d{1,2}$/.test(s) && chapters[Number(s) - 1]) || chapters.find((c) => c.title.toLowerCase() === s) || (named.length === 1 && named[0]);
    return hit ? { file, span: [hit.at, hit.to] } : null;
  }

  // --- the list -----------------------------------------------------------------------------------------------------
  step(id) { return this.how?.steps.find((s) => s.id === id); }
  toggle(ids, off) { if (this.phase === 'list') { for (const id of ids) if (this.step(id)) this.out[off ? 'add' : 'delete'](id); this.changed?.(); } return this.kept.length; }
  get kept() { return this.how ? this.how.steps.filter((s) => !this.out.has(s.id)) : []; }
  value(id, v) {
    const s = this.step(id), text = String(v ?? '').replace(/[\r\n|{}]+/g, ' ').trim().slice(0, 120);
    if (!s || !['set', 'type'].includes(s.does)) throw new Error('This step has no value to set.');
    if (text) this.values[id] = text; else delete this.values[id];
    this.changed?.();
  }

  get kind() { return this.how && KINDS.find(([k]) => k.test(this.how.file))?.[1]; }
  /** Which file of the user it will work on: the one they named, or the one that is open in the program. A copy of it, always. */
  async chooseFile(words) {
    const { how, kind } = this, right = (f) => WORKS.test(f) && !/^~\$/.test(path.basename(f));
    this.file = null;
    this.several = null;
    if (words) {
      if (path.isAbsolute(words)) { if (!right(words)) throw new Error('I don’t work on this kind of file.'); this.file = { file: words }; return true; }
      const hits = (await this.find(words.replace(/^(?:my|the) /i, ''), WORKS)).filter((h) => right(h.file)), best = hits.filter((h) => h.score === hits[0].score && (!kind || kind.test(h.file)));
      const one = best[0] || hits[0];
      if (!one) return false;
      this.file = { file: one.file };
      return true;
    }
    if (how.web) return false;
    // The name of a file in the title of the window that belongs to the program
    const w = this.windowOf(), name = w && w.title.split(/\s[-–—|]\s/).map((s) => s.replace(/^[*•●]\s*|\s*[*•●]$|\s*\((?:modified|imported|overwritten)\)|-\d+\.\d+$|^\[|\]$/g, '').trim()).map((s) => /[^\\/:*?"<>|]+\.\w{2,7}/.exec(s)?.[0]).find((s) => s && WORKS.test(s));
    if (!name) return false;
    const hit = (await this.find(name, WORKS)).find((h) => path.basename(h.file).toLowerCase() === name.toLowerCase());
    if (hit) this.file = { file: hit.file };
    return !!hit;
  }
  fileWords() {
    if (this.file) return `I’ll work on a copy of ${path.basename(this.file.file)}.`;
    if (this.how.web) return 'It happens on a web page, so I can’t make a copy for you.';
    return this.how.file ? `Tell me which ${/^[aeiou]/i.test(this.how.file) ? this.how.file : this.how.file} to work on, and I’ll take a copy of it.` : 'I’ll work in what is open.';
  }

  /** Whether a window belongs to the program of the video. */
  is(w, loose = false) {
    const { how } = this;
    if (!w) return false;
    if (how.web && !which(w.exe)) return false;
    if (how.exe && !how.web) return w.exe === how.exe;
    if (!loose) return runs(w, how.program, how.web);
    // The user says that this is it: then it need only look like it.
    const want = keyOf(how.program).replace(/[^\p{L}\p{N}]+/gu, ''), at = (how.web ? w.title : `${w.exe} ${w.title.split(/\s[-–—|]\s/).at(-1)}`).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const word = keyOf(how.program).split(/\s+/).filter((x) => x.length > 3 && !/^(?:microsoft|adobe|libreoffice|studio|editor)$/.test(x)).at(-1);
    return !want || at.includes(want) || (!!word && at.includes(word));
  }
  windowOf() { const { agent } = this, front = agent.front(); return this.is(front) ? front : agent.input.listWindows?.().find((w) => this.is(w)) || null; }

  // --- doing it -----------------------------------------------------------------------------------------------------
  /** @param from start with this step, after it stopped there */
  async start({ from = '' } = {}) {
    const { how, agent } = this;
    if (!how || !['list', 'stopped', 'done'].includes(this.phase)) throw new Error('There is no list of steps just now.');
    if (agent.running) throw new Error('I’m busy with something else. Say “start” when I’m done.');
    const steps = this.kept, begin = from ? Math.max(0, steps.findIndex((s) => s.id === from)) : 0;
    if (!steps.length) throw new Error('You have taken out all of the steps.');
    if (!from) {
      this.did.clear();
      if (!this.file && how.file && !how.web && !this.windowOf()) return { ask: true, answer: `Which ${how.file} shall I do it with? Say the name of the file, or open it in ${how.program || 'its program'} and say “start”.` };
    }
    const ctl = (this.ctl = new AbortController());
    this.set('opening', 'Getting ready');
    try {
      if (!from) await this.bring(ctl.signal);
      else if (!this.is(agent.front())) await this.back(ctl.signal);
    } catch (e) {
      if (this.ctl === ctl) this.set('list', ctl.signal.aborted ? '' : e.message);
      if (ctl.signal.aborted) return null;
      throw e;
    }
    if (this.mine) return this.handOver(steps.slice(begin));
    if (!how.web) how.exe ||= agent.front()?.exe || '';
    const work = (this.follow_ = new Follow({ agent, how, values: { ...this.values }, tools: this.tools() }));
    const lines = steps.slice(begin).map((s) => lineOf({ ...s, value: this.values[s.id] ?? s.value }));
    this.set('running');
    this.follow({ lines: this.skill ? lines.map((l) => l.replace(/^learned /, `learned ${this.skill}/`)) : lines, failed: (batch) => this.failed(work, batch), worked: () => this.worked(work, !from), done: this.doneWords(steps) });
    return true;
  }

  /** The copy, opened in the program that the video uses. */
  async bring(signal) {
    const { how, file, agent } = this;
    if (file) {
      file.copy = await copyOf(file.file);
      signal.throwIfAborted();
      const w = this.windowOf(), app = w && this.where?.(w.id), stem = path.parse(file.copy).name.toLowerCase();
      if (app) await this.launch(app, file.copy); else await this.open(file.copy);
      const there = () => { const f = agent.front(); return f && this.is(f) && (f.title.toLowerCase().includes(stem) || (!!w && f.title !== w.title)); };
      for (const end = Date.now() + this.patience; Date.now() < end && !there(); ) { await sleep(150); signal.throwIfAborted(); }
      if (!there()) await this.theirs(`Please open ${path.basename(file.copy)} in ${how.program || 'the program'}, then say “next”.`, signal);
    } else if (!this.is(agent.front())) await this.back(signal);
    signal.throwIfAborted();
  }

  /** To the agent in Bob's own browser, which works out a page by itself. There he can't hold each step against the video, and he says so. */
  handOver(steps) {
    this.mine = false;
    const { how } = this, list = steps.map((s, i) => `${i + 1}. ${sentence({ ...s, value: this.values[s.id] ?? s.value })}${s.meaning ? ` (${s.meaning})` : ''}`);
    this.alone(`Do this on the website of ${how.program || 'the program'}. Things may have other names there. Stop before anything that needs a sign-in, a payment or sending:\n${list.join('\n')}`, how.title);
    this.set('list', 'Handed to my own browser');
    return { answer: 'Okay, I’ll do it in my own browser and tell you how it went. There I can’t compare each step with the video.' };
  }

  async back(signal) {
    const { how, agent } = this, w = this.windowOf();
    if (w) { agent.input.focusWindow?.(w.id); await sleep(200); }
    if (this.is(agent.front())) return;
    if (how.web) return this.theirs(`Please open ${how.program || 'the page'} in your browser, then say “next”.${this.alone ? ' Or say “use your own browser”, and I’ll do it in mine.' : ''}`, signal);
    const app = how.program && this.program?.(how.program);
    if (app) {
      await this.launch(null, null, app);
      for (const end = Date.now() + this.patience; Date.now() < end && !this.is(agent.front()); ) { await sleep(150); signal.throwIfAborted(); }
    }
    if (!this.is(agent.front())) await this.theirs(app ? `Please bring ${how.program} to the front, then say “next”.` : `I don’t find ${how.program || 'that program'} on this PC. If you have it, open it and say “next”.`, signal);
  }

  async theirs(text, signal) {
    const a = await this.wait({ kind: 'open', text, step: null, still: '' }, signal);
    if (a?.kind === 'own' && this.how.web && this.alone) { this.mine = true; return; }
    if (a?.kind !== 'done' && a?.kind !== 'fine') throw new Error('Then I’ll leave it at that. Nothing has been changed.');
    const w = this.agent.front();
    if (!this.is(w, true)) throw new Error(`${this.how.program || 'The program'} isn’t in front, so I haven’t begun.`);
    if (!this.how.web) this.how.exe ||= w.exe || '';
  }

  tools() {
    return {
      guide: (name) => { const g = this.way?.(this.how.exe, name); return g || []; },
      // Between two steps they may have gone to another window. Nothing is pressed there.
      home: async () => {
        const mine = (w) => !!w && (this.how.web ? !!which(w.exe) : w.exe === this.how.exe), front = this.agent.front();
        if (!this.how.exe && !this.how.web || mine(front)) return true;
        const w = this.windowOf();
        if (w) { this.agent.input.focusWindow?.(w.id); await sleep(200); }
        return mine(this.agent.front());
      },
      still: (step) => this.picture(step),
      ask: this.keyed?.() === false ? null : ((r) => this.model(r, this.agent.ctl?.signal)),
      wait: (what, signal) => this.wait(what, signal),
      tell: (s) => { this.at = s; if (s.does === 'done') this.did.add(s.step); this.changed?.(); },
      shot: async () => (await this.agent.screen.grab())?.dataUrl || null,
    };
  }

  /** The still of a step. In a later run it is looked up in the video again, and only when something has gone wrong. */
  async picture(step) {
    const had = this.stills.get(step.id);
    if (had !== undefined) return had ? { image: had } : null;
    if (!this.how.video.url || this.film?.locked || this.allow?.() === false || (step.taste && byHeart(this.how))) return null;
    this.looked++;
    const { visits } = this;
    try {
      const player = this.again || await this.visit(this.how.video.url, this.agent.ctl?.signal);
      // Put away while the page was on its way: nobody would close it any more.
      if (visits !== this.visits) { player.close?.(); return null; }
      this.again = player;
      const s = await player.still(step.at + 1.1, WIDE, this.agent.ctl?.signal);
      this.stills.set(step.id, s.image || '');
    } catch { this.stills.set(step.id, ''); }
    return this.stills.get(step.id) ? { image: this.stills.get(step.id) } : null;
  }

  // --- the user's turn ----------------------------------------------------------------------------------------------
  /** Asks, and afterwards the program is in front again: they may have been in his card. */
  async wait(what, signal) {
    const w = this.agent.front?.(), a = await this.asked(what, signal), now = this.agent.front?.();
    if (w && what.kind !== 'open' && !signal?.aborted && now?.exe !== w.exe) { this.agent.input.focusWindow?.(w.id); await sleep(150); }
    return a;
  }
  asked(what, signal) {
    const words = this.question(what);
    return new Promise((resolve) => {
      const end = (a) => {
        if (this.waiting?.end !== end) return;
        signal?.removeEventListener('abort', gone);
        this.waiting = null;
        this.card?.(null);
        this.changed?.();
        resolve(a);
      };
      const gone = () => end({ kind: 'stop' });
      this.waiting?.end({ kind: 'stop' });
      this.waiting = { ...what, words, end };
      signal?.addEventListener('abort', gone, { once: true });
      if (signal?.aborted) return gone();
      this.card?.(this.waiting);
      this.changed?.();
      this.tell?.({ ask: true, answer: words.join(' '), voice: words[0] });
    });
  }

  /** @returns [what is the matter, what can be done] */
  question({ kind, step, why = '', text = '', tried = [] }) {
    const s = step || {}, name = quoted(s.label || s.words || '');
    switch (kind) {
      case 'open': return [text];
      case 'taste': return [`${name}: ${s.value ? `the video takes ${s.value}` : 'that’s up to you'}.${s.why ? ` ${sentenceOf(s.why)}` : ''}`, `Set it the way you like, then say “next”${s.value ? ', or say “take the video’s value”' : ''}.`];
      case 'hand': return [`Your turn: ${sentenceOf(s.words)}`, 'Say “next” when it’s done, or “skip it”.'];
      case 'check': return [`${why || 'I can’t see that it worked.'} The picture shows it in the video.`, 'Say “it’s fine”, “try again” or “stop”.'];
      case 'declined': return ['You said no to this step.', 'Say “skip it” to go on without it, or “stop”.'];
      default: return [`${why || `I don’t find ${name} here${tried.length ? '' : ''}.`}${why ? '' : ' It may have another name in your version.'}`, 'Tell me its name, press it yourself and say “next”, or say “skip it”.'];
    }
  }
  answer(a) { const w = this.waiting; if (!w) return false; w.end(a); return true; }

  // --- afterwards ---------------------------------------------------------------------------------------------------
  over() {
    this.stills.clear(); // the pictures of the video go as soon as it is over
    this.shutVideo();
    this.card?.(null);
  }
  /** Closes the page that was opened to look at the video once more. */
  shutVideo() {
    this.again?.close?.();
    this.again = null;
    this.visits = (this.visits || 0) + 1;
  }

  doneWords(steps) {
    const { file } = this, n = steps.length, saves = steps.some((s) => SAVES.test([s.label, ...(s.path || [])].join(' ')) || /(?:^|\+)s$/.test(s.keys || ''));
    return `Done, ${n === 1 ? 'that one step' : `all ${n} steps`}.${file?.copy ? ` It’s in ${path.basename(file.copy)}${saves ? '' : ', which isn’t saved yet'}. Your own file is as it was.` : ''}`;
  }

  worked(work, whole) {
    const { how } = this, { skipped, fixed, asked } = work.count, before = byHeart(how);
    if (skipped) how.steps = how.steps.filter((s) => !work.skipped.has(s.id));
    // A run counts as clean when nothing had to be put right. One that was taken up in the middle does not count at all.
    if (whole) ranOnce(how, fixed + skipped > 0);
    Object.assign(this.values, work.values);
    this.summary = { ...work.count, looked: this.looked };
    this.over();
    if (this.skill) {
      try { this.update(this.skill, how, this.values); } catch (e) { console.error('The steps could not be kept:', e.message); }
      this.set('done', byHeart(how) && !before ? 'Now I know this by heart.' : '');
      if (byHeart(how) && !before) this.tell?.({ answer: 'Now I know this by heart. Next time I need neither the video nor any help.' });
      return;
    }
    this.set('done');
    this.offerKeep = true;
    this.tell?.({ ask: true, answer: 'Shall I keep this as a skill? Then I can do it again whenever you ask.' });
  }

  failed(work, batch) {
    const { how } = this, last = work.trouble.at(-1), at = work.now, n = this.kept.findIndex((s) => s.id === at?.id) + 1;
    Object.assign(this.values, work.values);
    this.summary = { ...work.count, looked: this.looked };
    this.over();
    if (!last) console.error('Video:', batch?.notes?.filter(Boolean).at(-1));
    const why = sentenceOf(last?.why || 'Something went wrong there.');
    how.clean = 0;
    if (this.skill) { try { this.update(this.skill, how, this.values); } catch {} }
    this.set('stopped', at ? `I stopped at step ${n}, ${quoted(at.words)}. ${why}` : why);
    this.tell?.({ answer: `${this.note}${this.file?.copy ? ` What is done so far is in ${path.basename(this.file.copy)}.` : ''} Say “go on” to try it again from there.` });
    this.agent.halt();
  }

  /** Stopped by the user in the middle of it. */
  stopped() {
    if (this.phase === 'reading') { this.clear(); return this.changed?.(); }
    if (!['running', 'opening'].includes(this.phase)) return;
    this.waiting?.end({ kind: 'stop' });
    this.ctl?.abort(new Aborted());
    const at = this.follow_?.now, n = this.kept.findIndex((s) => s.id === at?.id) + 1;
    this.over();
    this.set('stopped', at ? `You stopped me at step ${n}, ${quoted(at.words)}.` : '');
  }
  get stoppedAt() { return this.phase === 'stopped' && this.follow_?.now?.id || ''; }

  keep(name = '') {
    if (!this.how || this.phase !== 'done' || this.skill) throw new Error('There is nothing to keep just now.');
    const how = { ...this.how, steps: this.kept };
    if (name) how.title = name.slice(0, 60);
    const skill = this.save(skillOf(how, this.values));
    this.skill = skill.id;
    this.offerKeep = false;
    this.changed?.();
    return skill;
  }

  /** A skill that came from a video, done again. */
  repeat(skill, values, file = '') {
    this.clear();
    this.how = structuredClone(skill.how);
    this.skill = skill.id;
    this.film = { title: this.how.video.title, site: this.how.video.site, url: this.how.video.url, length: 0, locked: false };
    this.out = new Set(this.how.steps.filter((s) => !skill.lines.some((l) => new RegExp(`^learned ${s.id}\\b`).test(l))).map((s) => s.id));
    for (const [k, v] of Object.entries(values || {})) { const m = /^v_(s\d+)$/.exec(k); if (m && v) this.values[m[1]] = String(v); }
    this.set('list');
    return this.chooseFile(file).catch(() => false);
  }

  /** For the page and the panel. No pictures: those only come with the step that waits. */
  view() {
    const { how, film, waiting: w } = this, at = this.at?.step;
    if (this.phase === 'idle') return null;
    return {
      phase: this.phase, note: this.note, part: this.part, left: this.left, usd: this.usd, chapters: this.phase === 'choose' ? this.chapters.map((c) => ({ at: c.at, title: c.title, length: c.to - c.at })) : null,
      video: film && { title: film.title, site: film.site, url: film.url, length: film.length },
      ...(how ? { title: how.title, program: how.program, version: how.version, web: how.web, kind: how.file, skill: this.skill, heart: byHeart(how), resume: this.stoppedAt,
        file: this.file ? { name: path.basename(this.file.file), folder: path.basename(path.dirname(this.file.file)), copy: this.file.copy ? path.basename(this.file.copy) : '' } : null,
        steps: how.steps.map((s) => ({ id: s.id, at: s.at, does: s.does, title: s.words || sentence(s), press: s.does === 'hand' ? '' : sentence({ ...s, value: this.values[s.id] ?? s.value }), meaning: s.meaning, changes: s.changes, taste: s.taste, why: s.why, value: ['set', 'type'].includes(s.does) ? this.values[s.id] ?? s.value : null, author: s.value || '', unsure: !!s.unsure, out: this.out.has(s.id), state: this.did.has(s.id) ? 'done' : this.phase === 'running' && at === s.id ? this.at.does : '' })) } : {}),
      waiting: w && { kind: w.kind, words: w.words, step: w.step?.id || '', value: w.step?.value || '' }, keep: !!this.offerKeep,
    };
  }
}

module.exports = { runs, Lesson, copyOf, WORKS };
