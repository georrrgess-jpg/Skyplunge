'use strict';
// "Make a tutorial of this": the user does something once, and Bob makes a page with pictures or a narrated video of it.
// The pieces are in ../tutorial; the sign on the screen and the watching are those of ../teach.
const fs = require('fs');
const path = require('path');
const { Watch } = require('../input/watch');
const { WatchPanel } = require('../teach/panel');
const { OVER } = require('../teach/talk');
const { Camera } = require('../tutorial/camera');
const { Filmer } = require('../tutorial/filmer');
const { Tutorials } = require('../tutorial/store');
const { Narrator } = require('../tutorial/narrator');
const { Film, planOf, linesOf, fileName } = require('../tutorial/film');
const { stepsOf, titled, sentence, MOST } = require('../tutorial/steps');
const { understand, follow } = require('../tutorial/phrases');
const { polish } = require('../tutorial/polish');
const { page } = require('../tutorial/page');
const { Once } = require('../text/once');

const LONGEST_MS = 20 * 60e3; // they have forgotten about it
const FRESH = 3; // so many sentences later, "take the last step out" still means the tutorial that was just made
const FORGET = /^(?:.{0,20}\b)?(?:cancel|never ?mind|forget (?:it|that|about it)|throw (?:it|that) away|abort)\b/i;
const WORDS = { heading: 'I’m filming the steps', start: 'Do it once, slowly. What you say out loud becomes the narration of that step.' };

/** The sign on the screen says what it is for this time. */
class FilmPanel extends WatchPanel {
  send(channel, data) {
    super.send(channel, channel === 'show' ? { ...data, words: WORDS } : data);
  }
}

module.exports = (ctx) => {
  const { app, input, uia, eyes, talk, agent, settings, home, clip, clipboard, shell } = ctx, { nativeImage, dialog } = ctx.electron || require('electron');
  const store = new Tutorials(path.join(app.getPath('userData'), 'tutorials'));
  const spend = (usd, kind = 'think') => talk.addCost(usd, true, null, kind);
  const once = new Once({ socket: ctx.socket, settings, spend });
  const camera = new Camera({ eyes, input, uia, nativeImage });
  const watch = new Watch();
  const filmer = new Filmer({ watch, uia, input, camera, paused: () => agent.running, readClip: async () => ((await clip.isSecret()) ? null : clipboard.readText()) });
  const narrator = new Narrator({ getKey: () => settings.key(), dir: path.join(app.getPath('userData'), 'voice'), spend: (usd) => spend(usd, 'speak') });
  const film = new Film({ ...ctx, accent: () => settings.get('accent') });
  const panel = new FilmPanel(ctx, { stop: () => finish(), cancel: () => cancel() });

  let on = null, busy = '', gone = null, making = null, heard = '', fresh = '', timer = null, talked = null; // on: { name } while he watches
  const teacher = () => ctx.parts?.skills?.teacher;

  // --- watching -------------------------------------------------------------------------------------
  function seen() {
    return stepsOf(filmer.acts).map((s) => ({ kind: /^(?:Type|Paste)/.test(s.title) ? 'type' : 'press', text: s.title }));
  }
  filmer.on('acts', () => {
    if (!on) return;
    const steps = seen();
    panel.seen(steps);
    if (steps.length >= MOST) finish(); // more than anybody follows
  });
  watch.on('problem', (e) => {
    console.error('Bob cannot film:', e.message);
    cancel();
    say('I can’t watch on this PC just now. Close and open me once, then try again.', '');
  });
  const say = (text, voice = text) => talk.emit('caption', { kind: 'done', text, voice, by: talk.by || null });
  // Our own errors are sentences for the ear. What the system throws is not read out.
  const gentle = (e) => (e?.constructor === Error && !e.code && /^[A-Z].*[.!?]$/.test(e.message) ? e.message : 'The video didn’t work out this time. Please try again.');

  function begin(name = '') {
    if (agent.running) throw new Error('I’m still busy. Say it again when I’m done.');
    if (on || busy) throw new Error('I’m at a tutorial already. Say “that’s it” when it’s over.');
    if (teacher()?.watching) throw new Error('You’re teaching me something just now. Finish that first.');
    if (process.platform !== 'win32' && !watch.pretend) throw new Error('I can only watch on Windows.');
    on = { name };
    heard = '';
    filmer.start();
    panel.show([]);
    timer = setTimeout(() => finish(), LONGEST_MS);
    timer.unref?.();
    if (talk.active) talk.setState('watching', 'Filming the steps');
    changed();
  }
  // Only one of the two watches at a time.
  teacher()?.on('watching', (now) => now && on && finish());

  function over() {
    clearTimeout(timer);
    on = null;
    panel.hide();
    if (talk.active && !agent.running) talk.setState('ready');
  }

  async function cancel() {
    if (!on) return;
    over();
    await filmer.stop();
    filmer.reset();
    changed();
  }

  /** From what was seen to a tutorial in the list. @returns it, or null when there was nothing in it */
  async function finish() {
    if (!on) return null;
    const { name } = on;
    over();
    busy = 'Putting the steps together';
    changed();
    const stopped = filmer.stop();
    stopped.catch(() => {});
    await Promise.race([filmer.last?.png, new Promise((r) => setTimeout(r, 700))]); // his window opens only once the last picture is taken
    home.open('tutorials');
    try {
      const { acts, last } = await stopped, steps = stepsOf(acts), { left } = filmer;
      if (!steps.length) return say(left ? 'That was all in private windows, where I don’t look.' : 'I didn’t see any steps there.'), null;
      if (last) steps.push({ title: 'That’s it', say: 'And this is how it looks at the end.', end: true, pic: last, spot: null, box: null, typed: '', place: '' });
      const pictures = [];
      for (const s of steps) pictures.push(s.pic && (await filmer.secretsIn(s.pic).then((covers) => camera.develop(s.pic, covers)).catch((e) => void console.error('Picture:', e.message))) || null);
      const made = store.add({ title: titled(name, steps), intro: '', voice: null, left, steps: steps.map(({ pic, ...s }) => s) }, pictures);
      const n = steps.filter((s) => !s.end).length;
      fresh = made.id;
      recall(made.id);
      home.tell('tutorials', { ...view(), show: made.id });
      say(`I have ${n === 1 ? 'one step' : `${n} steps`}. Look them over, then save them as a page or a video.${left ? ' I left out what was in private windows.' : ''}`, 'Here it is. Look it over, then make a page or a video of it.');
      return made;
    } finally {
      busy = '';
      filmer.reset(); // the pictures as they were are gone with it
      changed();
    }
  }

  // --- what they say -------------------------------------------------------------------------------------
  const answer = (fn) => async () => {
    try {
      return (await fn()) || true;
    } catch (e) {
      return { answer: e.message };
    }
  };
  talk.on('transcript', ({ text, final }) => final && (heard = text));
  talk.on('stopped', () => {
    if (!on) return;
    const off = FORGET.test(heard);
    heard = '';
    setImmediate(() => (off ? cancel().then(() => say('Okay, I’ve thrown it away.')) : finish())); // the session is still putting everything away
  });
  /** "Take the last step out", "call it …", "make a video of it": about the one that was just made. */
  async function after(t, { act, step, text }) {
    const pages = handlers, real = t ? t.steps.filter((s) => !s.end) : [];
    const at = step < 0 ? real.length - 1 : step - 1, s = real[at], id = t?.id;
    if (t) recall(id);
    if (step && !s) return { answer: `It has ${real.length === 1 ? 'only one step' : `${real.length} steps`}.` };
    const name = s && `step ${at + 1}, “${s.title}”`;
    switch (act) {
      case 'drop':
        if (real.length === 1) return { answer: 'That is the only step. Say “delete the tutorial” if you don’t want it.' };
        pages.drop({ id, step: s.id });
        return { answer: `I took out ${name}. Say “undo that” to have it back.`, voice: 'It’s out.' };
      case 'up': case 'down': {
        if (act === 'up' ? at === 0 : at === real.length - 1) return { answer: act === 'up' ? 'It is the first one already.' : 'It is the last one already.' };
        pages.move({ id, step: s.id, by: act === 'up' ? -1 : 1 });
        return { answer: `It is step ${at + (act === 'up' ? 0 : 2)} now.` };
      }
      case 'word': pages.edit({ id, step: s.id, title: text.charAt(0).toUpperCase() + text.slice(1) }); return { answer: `Step ${at + 1} says “${s.title}” now.`, voice: 'Changed.' };
      case 'call': pages.edit({ id, title: text.charAt(0).toUpperCase() + text.slice(1) }); return { answer: `It’s called “${t.title}” now.`, voice: 'Okay.' };
      case 'film': makeFilm(t).catch((e) => say(gentle(e))); return { answer: 'I’m making the video. I’ll tell you when it’s ready.' };
      case 'page': return (await pages.page({ id })) ? { answer: `Saved as ${path.basename(t.page)}.`, voice: 'Saved.' } : { answer: 'Okay, not now.' };
      case 'mute': case 'voice': pages.voice({ id, on: act === 'voice' }); return { answer: act === 'voice' ? 'The video will have my voice.' : 'The video will have captions only.' };
      case 'polish': await pages.polish({ id }); return { answer: 'I wrote the words anew. Say “undo that” to have yours back.', voice: 'Done. Have a look.' };
      case 'read': return { answer: `${real.length === 1 ? 'One step' : `${real.length} steps`}:\n${real.slice(0, 12).map((x, i) => `${i + 1}. ${x.title}`).join('\n')}`, voice: `${real.length === 1 ? 'One step' : `${real.length} steps`}. ${real.slice(0, 5).map((x) => sentence(x.title)).join(' ')}` };
      case 'delete': pages.remove({ id }); return { answer: 'It’s deleted. Say “undo that” to have it back.', voice: 'Deleted.' };
      default: pages.undo(); return { answer: 'It’s back as it was.', voice: 'It’s back.' };
    }
  }

  const skill = {
    order: 4, // while he films, all that is said belongs to it
    match(text) {
      if (on) {
        const t = text.replace(/[’‘]/g, "'").trim();
        if (FORGET.test(t)) return { care: 'certain', run: answer(async () => (await cancel(), { answer: 'Okay, I’ve thrown it away.' })) };
        if (OVER.test(t)) return { care: 'certain', run: answer(async () => void (await finish())) };
        return { care: 'certain', run: answer(() => void filmer.hint(text.trim())) };
      }
      const ago = talked ? (talk.request || 0) - talked.at : Infinity, t = ago <= FRESH && store.items.get(talked.id), next = ago <= FRESH && (t || gone?.kind === 'tutorial') && !agent.running && follow(text);
      // "Undo that" is about whatever came last, so only when that was a tutorial.
      if (next && (next.act === 'undo' ? gone && ago <= 1 : t)) return { care: 'soon', run: answer(() => after(t, next)) };
      const found = understand(text);
      if (!found) return null;
      if (found.show) return { care: 'soon', run: () => (home.open('tutorials'), { answer: 'Here they are.' }) };
      return { care: 'certain', run: answer(() => (begin(found.name), say('I’m filming. Do it once, slowly, and say “that’s it” at the end.', 'I’m filming. Say “that’s it” when you’re done.'), talk.setState('watching', 'Filming the steps'), null)) };
    },
  };
  talk.use(skill);

  // --- the page ----------------------------------------------------------------------------------------------
  const able = () => settings.get('voice') !== 'off' && !!settings.key();
  const wantsVoice = (t) => able() && (t.voice ?? true);
  const there = (file) => !!file && fs.existsSync(file);
  const shown = (t) => ({
    id: t.id, title: t.title, intro: t.intro, made: t.made, left: t.left || 0, voice: wantsVoice(t), page: there(t.page), film: there(t.film), pageOld: (t.changed || 0) > (t.pageAt || 0), filmOld: (t.changed || 0) > (t.filmAt || 0),
    steps: t.steps.map(({ id, title, say: s, end, pic, w, h, spot, box, seen }) => ({ id, title, say: s, end: !!end, pic, w, h, spot, box, seen: seen || 0 })),
  });
  const view = () => ({
    list: store.list().map(shown), filming: !!on, busy, able: able(), canWatch: process.platform === 'win32' || !!watch.pretend, making: making && { id: making.id, stage: making.stage, part: making.part },
    gone: gone?.kind || '',
  });
  let telling = null;
  const changed = () => (telling ||= setTimeout(() => ((telling = null), home.tell('tutorials', view())), 40));

  const words = (v, most) => (typeof v === 'string' ? v.replace(/[\x00-\x09\x0b-\x1f]/g, ' ').trim().slice(0, most) : '');
  const one = (d) => store.get(words(typeof d === 'string' ? d : d?.id, 60));
  const free = (t) => {
    if (making?.id === t.id) throw new Error('Its video is being made. Wait for that, or stop it.');
    return t;
  };
  const stepIn = (t, id) => {
    const at = t.steps.findIndex((s) => s.id === id);
    if (at < 0) throw new Error('This step is no longer there.');
    return at;
  };
  const keep = (t) => ((t.changed = Date.now()), store.save(t), changed());
  const pictureOf = async (t, s) => (s.pic ? fs.promises.readFile(store.picture(t.id, s.pic)).catch(() => null) : null);
  const address = (jpeg) => (jpeg ? `data:image/jpeg;base64,${jpeg.toString('base64')}` : '');
  const within = (n) => Number.isFinite(n) && n >= 0 && n <= 1;

  const handlers = {
    /** What was just filmed is shown first, also when the page only opens by it. */
    view() {
      const show = fresh;
      fresh = '';
      return { ...view(), show };
    },
    start(name) {
      begin(words(name, 120));
      home.window()?.minimize?.(); // out of the way of what is to be shown
    },
    stop: async () => void (await finish()),
    cancel,
    async picture(d) {
      const t = one(d);
      return address(await pictureOf(t, t.steps[stepIn(t, d.step)]));
    },
    edit(d) {
      const t = free(one(d));
      if (d.step === undefined) {
        if (d.title !== undefined) t.title = words(d.title, 90) || t.title;
        if (d.intro !== undefined) t.intro = words(d.intro, 300);
      } else {
        const s = t.steps[stepIn(t, d.step)];
        // Words that only repeat the heading go along with it.
        if (d.title !== undefined && words(d.title, 200)) (s.say = s.say === sentence(s.title) ? sentence(words(d.title, 200)) : s.say), (s.title = words(d.title, 200));
        if (d.say !== undefined) s.say = words(d.say, 600) || sentence(s.title);
      }
      keep(t);
    },
    move(d) {
      const t = free(one(d)), at = stepIn(t, d.step), to = at + (d.by < 0 ? -1 : 1);
      if (to < 0 || to >= t.steps.length) return;
      [t.steps[at], t.steps[to]] = [t.steps[to], t.steps[at]];
      keep(t);
    },
    drop(d) {
      const t = free(one(d)), at = stepIn(t, d.step);
      if (t.steps.length === 1) throw new Error('That is the only step. Delete the whole tutorial instead.');
      gone = { kind: 'step', id: t.id, at, step: t.steps.splice(at, 1)[0] };
      keep(t);
    },
    /** Paints over a part of a picture, for good. @param d.everywhere also in the others of the same size */
    async cover(d) {
      const t = free(one(d)), at = stepIn(t, d.step), { x, y, w, h } = d.rect || {};
      if (![x, y, w, h].every(within) || w * h < 1e-5) throw new Error('Draw a box over what is to be covered.');
      const own = t.steps[at], all = d.everywhere ? t.steps.filter((s) => s.pic && s.w === own.w && s.h === own.h) : [own];
      for (const s of all) {
        const jpeg = await pictureOf(t, s), done = jpeg && camera.painted(nativeImage.createFromBuffer(jpeg), [{ x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) }]);
        if (!done) throw new Error('That picture is no longer there.');
        store.paint(t.id, s.pic, done.jpeg);
        s.seen = (s.seen || 0) + 1;
      }
      keep(t);
      return all.map((s) => s.id);
    },
    voice(d) {
      const t = one(d);
      t.voice = !!d.on;
      keep(t);
    },
    /** What the narration costs, about, in dollars. */
    price: (d) => (settings.key() ? narrator.price(linesOf(one(d))) : 0),
    async polish(d) {
      const t = free(one(d));
      if (!settings.key()) throw new Error('For that I need your OpenAI key, in Settings.');
      const better = await polish(once, t).catch((e) => {
        throw new Error(e.code === 'network' ? 'I can’t reach OpenAI just now.' : e.message);
      });
      if (!better) throw new Error('That didn’t work out this time. Your words are as they were.');
      if (store.items.get(t.id) !== t) return;
      gone = { kind: 'words', id: t.id, title: t.title, intro: t.intro, steps: t.steps };
      Object.assign(t, better);
      keep(t);
    },
    async page(d) {
      const t = one(d);
      const { canceled, filePath } = await dialog.showSaveDialog(home.window(), { title: 'Save as a page', defaultPath: path.join(app.getPath('documents'), `${fileName(t.title)}.html`), filters: [{ name: 'Web page', extensions: ['html'] }] });
      if (canceled || !filePath) return false;
      await savePage(t, filePath);
      return true;
    },
    film: (d) => void makeFilm(one(d)).catch(() => {}),
    stopFilm: () => making?.stop.abort(),
    async open(d) {
      const t = one(d), file = d.what === 'film' ? t.film : t.page;
      if (!there(file)) throw new Error('It was moved or deleted. Make it once more.');
      if (d.folder) return void shell.showItemInFolder(file);
      const problem = await shell.openPath(file);
      if (problem) throw new Error(problem);
    },
    remove(d) {
      const t = free(one(d));
      store.remove(t.id);
      gone = { kind: 'tutorial' };
      changed();
    },
    undo() {
      const g = gone;
      gone = null;
      if (g?.kind === 'tutorial') store.putBack();
      else if (g) {
        const t = free(store.get(g.id));
        if (g.kind === 'step') t.steps.splice(g.at, 0, g.step);
        else Object.assign(t, { title: g.title, intro: g.intro, steps: g.steps });
        t.changed = Date.now();
        store.save(t);
      }
      changed();
    },
  };
  home.page('tutorials', handlers);

  async function savePage(t, file) {
    const pictures = [];
    for (const s of t.steps) pictures.push(address(await pictureOf(t, s)));
    // Written beside it first, so that an old page is not lost when the disk is full.
    const half = `${file}.part`;
    try {
      await fs.promises.writeFile(half, page(t, pictures));
      await fs.promises.rename(half, file);
    } catch (e) {
      await fs.promises.rm(half, { force: true }).catch(() => {});
      throw e.code === 'ENOSPC' ? new Error('Your disk is full, so the page could not be saved.') : ['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? new Error('I can’t write there. If the page is open somewhere, close it, or choose another folder.') : e;
    }
    Object.assign(t, { page: file, pageAt: Date.now() });
    store.save(t);
    changed();
    return file;
  }

  /** @returns the file, or null when it was stopped */
  async function makeFilm(t, folder = path.join(app.getPath('videos'), 'Bob')) {
    if (making) throw new Error('One video is being made already.');
    const stop = new AbortController(), mine = (making = { id: t.id, stage: wantsVoice(t) ? 'voice' : 'film', part: 0, stop });
    const step = (stage, part) => {
      Object.assign(mine, { stage, part });
      changed();
    };
    const at = Date.now();
    changed();
    try {
      const lines = linesOf(t);
      const { sounds, failed } = wantsVoice(t) ? await narrator.lines(lines, { signal: stop.signal, onLine: (n) => step('voice', n / lines.length) }) : { sounds: lines.map(() => null), failed: false };
      if (failed) say('My voice doesn’t work just now, so the video has captions only.', '');
      const pictures = [];
      for (const s of t.steps) pictures.push(await pictureOf(t, s));
      const file = await film.make({ plan: planOf(t, sounds), pictures, folder, name: t.title, signal: stop.signal, onProgress: (p) => step('film', p) });
      Object.assign(t, { film: file, filmAt: at });
      store.save(t);
      say('Your video is ready.');
      home.tell('tutorials', { filmed: t.id });
      return file;
    } catch (e) {
      if (e.name === 'Aborted' || stop.signal.aborted) return null;
      console.error('Film:', e.message);
      home.tell('tutorials', { trouble: e.message });
      throw e;
    } finally {
      making = null;
      narrator.close();
      changed();
    }
  }

  ctx.onQuit?.(() => {
    watch.stop();
    panel.close();
    clearTimeout(timer);
    clearTimeout(telling);
    making?.stop.abort();
    narrator.close();
  });

  const recall = (id) => (talked = { id, at: talk.request || 0 });
  return { recall, store, watch, filmer, camera, narrator, film, panel, skill, begin, finish, cancel, savePage, makeFilm, view, filming: () => !!on };
};
