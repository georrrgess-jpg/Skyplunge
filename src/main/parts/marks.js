'use strict';
// "Mark the sentences that matter": in the page itself where the browser link may read it, with the reading light over any
// other window, and as real highlights in a copy of a PDF or Word file. The logic is in ../marker; here it gets the voice,
// the page and what is kept.
const path = require('node:path');
const { page, record, ask: askModel, voice } = require('../daily/common');
const { ownerOf } = require('../browser-link/activity');
const { assertLocalPath } = require('../evidence/local');
const { errorText } = require('../browser-link/channel');
const { choose } = require('../marker/engine');
const { KINDS } = require('../marker/choose');
const { keeper } = require('../marker/keep');
const { understand } = require('../marker/voice');
const { screen } = require('../marker/screen');
const { tab } = require('../marker/tab');
const files = require('../marker/files');
const { done, changed, spoken, clip, marks, VIEW, many } = require('../marker/tell');

const FRESH_MS = 4 * 60e3; // so long "less" and "next" without a word about marks are about them
const STEPS = ['less', 'normal', 'more'];
const NONE = 'There are no marks right now. Say “mark the sentences that matter” while you read something.';

module.exports = (ctx) => {
  const { talk, agent, home, settings } = ctx;
  const db = record(ctx, 'marks'), keep = keeper(db, { owner: () => ownerOf(ctx) });
  let now = null, work = null, given = null;
  const changedPage = () => { if (visit.active()) home.tell('marks', { changed: true }); };
  const over = screen(ctx, { told: () => { if (now?.how === 'screen') now.gone = true, changedPage(); } });
  let inTab = null;
  const tabs = () => (ctx.parts.browserlink?.marks ? (inTab ||= tab(ctx, ctx.parts.browserlink.marks)) : null);
  const hidden = () => !!agent.assistPrivate?.();

  /** The question to the model, or null without a key. */
  const model = (cost) => (settings.key?.() ? (instructions, payload, signal, max) => askModel(ctx, instructions, payload, signal, max, (usd) => { cost.usd += usd; }) : null);
  async function decide(it, { purpose, where }, signal) {
    const cost = { usd: 0 };
    const r = await choose({ blocks: it.blocks, lang: it.lang, purpose, title: it.title, where, about: { name: it.title, sort: it.file ? 'file' : it.link ? 'page' : 'window' } },
      { ask: model(cost), keep: { find: (...a) => { try { return keep.find(...a); } catch { return null; } }, add: (...a) => { try { keep.add(...a); } catch (e) { console.error('Marks:', e.message); } } }, signal });
    r.partly ||= !!it.partly;
    return { result: r, cost: cost.usd };
  }
  const first = (r, only) => (only && r.views[only].length ? only : 'normal');
  function started(how, it, { result, cost }, purpose, view) {
    now = { how, title: it.title || 'This text', link: it.link || '', file: it.file || '', at: it.at, doc: it.doc, target: it.target, result, cost, purpose, view, used: Date.now(), request: talk.request || 0 };
    changedPage();
    return now;
  }
  async function drop() {
    const was = now;
    now = null;
    over.close();
    if (was?.how === 'tab' && !was.gone) await tabs()?.steer(was, 'clear').catch(() => {});
    changedPage();
    return was;
  }

  // --- the three ways -----------------------------------------------------------------------------------
  async function inPage(front, { purpose, only }, signal) {
    const t = tabs(), ch = t.open(), stop = () => void ch.close();
    signal.addEventListener('abort', stop, { once: true });
    try {
      const it = await t.text(ch, front);
      if (now) await drop();
      const got = await decide(it, { purpose, where: it.link }, signal), view = first(got.result, only);
      await t.paint(ch, it, got.result, view);
      signal.throwIfAborted();
      started('tab', it, got, purpose, view);
      return tell(got.result, view, only);
    } finally {
      signal.removeEventListener('abort', stop);
      void ch.close();
    }
  }
  async function onScreen({ purpose, only }, signal) {
    if (!ctx.isWin || !ctx.parts.signals) return { answer: 'Marks over a window need Bob for Windows. I can still mark a PDF or Word file: open “Mark what matters” in my window.' };
    const it = await over.text(signal);
    if (now) await drop();
    const got = await decide(it, { purpose, where: it.file || it.link || (it.part ? '' : 'window ' + it.title) }, signal), view = first(got.result, only);
    started('screen', it, got, purpose, view);
    const mine = now, seen = await over.show(it.target, got.result, view).catch((e) => {
      if (now === mine) now.gone = true;
      // What the text recognition says about itself has a code too, and is not about a browser.
      throw e.detail === undefined ? e : Object.assign(e, { short: true });
    });
    const said = tell(got.result, view, only, { over: true, seen });
    if (it.part) said.answer += ' I could only read what is on the screen.';
    return said;
  }
  async function inFile(file, { purpose, only, copy, shown }, signal) {
    const it = await files.read(file, signal);
    if (it.scan) throw Error('That PDF is a scan without text in it. Open it and say “mark the sentences that matter”; then I mark what is on the screen.');
    if (now) await drop();
    const about = { ...it, title: path.basename(file), file }, got = await decide(about, { purpose, where: file }, signal), view = first(got.result, only);
    started('file', about, got, purpose, view);
    const said = tell(got.result, view, only, { hint: false, name: about.title });
    if (copy && got.result.views[view].length) said.answer += ' ' + (await saveCopy(signal)).answer;
    else if (!shown) said.answer += ' Say “save the marks in a copy” for real highlights.';
    return said;
  }
  const tell = (r, view, only, more) => ({ answer: only && view !== only ? `I found no ${VIEW[only]} here. ${done(r, { view, ...more })}` : done(r, { view, ...more }) });

  async function saveCopy(signal) {
    if (!now) return { answer: NONE };
    if (!now.file) return { answer: 'I can only save marks into a copy of a PDF or Word file. “Copy the marks” puts the sentences on the clipboard.' };
    const { result, view, file } = now, list = result.views[view].map((n) => ({ b: result.list[n - 1].b, s: result.list[n - 1].s, e: result.list[n - 1].e, kind: KINDS.indexOf(result.kindOf(n)) }));
    if (!list.length) return { answer: 'There is nothing marked that I could save.' };
    const made = await files.copy(file, list, { signal });
    now.copy = made.file;
    now.used = Date.now();
    changedPage();
    return { answer: `I saved “${path.basename(made.file)}” beside the original, with ${many(made.count, 'highlight')} in it.${made.signed ? ' The signature only counts in the original.' : ''}`, file: made.file };
  }

  /** One thing at a time: a new wish stops the one before it. */
  async function run(fn, outside) {
    work?.abort();
    const mine = work = new AbortController(), stop = () => mine.abort();
    outside?.addEventListener('abort', stop, { once: true });
    changedPage();
    try { return await fn(mine.signal); } catch (e) {
      if (mine.signal.aborted) return { answer: '', stopped: true };
      if (e.code) console.error('Marks:', e.code, e.detail || e.message);
      if (e.detail !== undefined) console.error('Marks:', e.code, e.detail);
      return { answer: e.short ? e.message : errorText(e), failed: true };
    } finally {
      outside?.removeEventListener('abort', stop);
      if (work === mine) work = null;
      changedPage();
    }
  }
  async function named(name) {
    if (path.isAbsolute(name)) return name;
    const hits = ((await ctx.files?.find?.(name).catch(() => [])) || []).filter((h) => files.kindOf(h.file) && path.basename(h.file).toLowerCase() === name.toLowerCase());
    if (hits.length > 1) throw Error(`There are ${hits.length} files called “${name}”. Open the one you mean, then ask me again.`);
    if (!hits.length) throw Error(`I can’t find “${name}”. Open it, or choose it under “Mark what matters” in my window.`);
    return hits[0].file;
  }
  async function mark(wish, signal) {
    if (hidden()) throw Error('In private mode I don’t read pages.');
    if (wish.file) return inFile(await named(wish.file), wish, signal);
    const front = agent.front?.(), t = tabs();
    let old = '';
    if (front && t?.mine(front)) {
      try { return await inPage(front, wish, signal); } catch (e) {
        signal.throwIfAborted();
        if (!e.old) throw e;
        old = e.message; // over the window, as with any other program
      }
    }
    const said = await onScreen(wish, signal);
    if (wish.copy) said.answer += ' ' + (await saveCopy(signal)).answer;
    if (old) said.answer += ' ' + old;
    return said;
  }

  // --- what is said to the marks ------------------------------------------------------------------------
  async function follow(act) {
    if (act === 'clear') {
      const was = await drop();
      return { answer: was ? 'The marks are gone.' : 'There are no marks to take away.' };
    }
    if (!now) return { answer: NONE };
    const { result, how } = now, was = now.view;
    now.used = Date.now();
    now.request = talk.request || 0;
    if (act === 'read') return spoken(result, now.view);
    if (act === 'copy') {
      const { text, html, count } = clip(result, now.view, now);
      if (!count) return { answer: 'There is nothing marked that I could copy.' };
      await ctx.clip.leave(text, html);
      return { answer: `I copied ${many(count, 'sentence')}${now.link ? ' with the link of the page' : ''}.` };
    }
    if (now.gone) return again();
    if (act === 'next' || act === 'back') {
      if (how === 'file') return { answer: `The marks are in my window. Open ${now.title} and say “mark the sentences that matter” to go through them there.` };
      if (how === 'tab') {
        const told = await tabs().steer(now, act);
        if (!told) return again();
        return { answer: `${told.at} of ${told.of}.`, voice: told.now ? `${told.at} of ${told.of}. ${result.list[told.now - 1].text}` : undefined };
      }
      const n = await over.step(act === 'next' ? 1 : -1), list = result.views[now.view];
      return n ? { answer: `${list.indexOf(n) + 1} of ${list.length}.`, voice: `${list.indexOf(n) + 1} of ${list.length}. ${result.list[n - 1].text}` } : { answer: 'I can’t find the next mark on the screen. Scroll a little, and I look again.' };
    }
    const at = STEPS.indexOf(was), to = act === 'less' ? STEPS[at < 0 ? 0 : Math.max(0, at - 1)] : act === 'more' ? STEPS[at < 0 ? 1 : Math.min(2, at + 1)] : act;
    if (!STEPS.includes(to) && !result.views[to].length) return { answer: changed(result, to, was) };
    // "More" that shows nothing new goes straight on to the last step.
    now.view = to;
    if (how === 'tab' && !(await tabs().steer(now, to))) return again();
    if (how === 'screen') over.view(to);
    changedPage();
    return { answer: changed(result, to, was) };
  }
  function again() {
    now = null;
    changedPage();
    return { answer: 'Those marks are gone. Say “mark the sentences that matter”, and they come back free of charge if the text is the same.' };
  }

  const active = () => !!now && Date.now() - now.used < FRESH_MS && (talk.request || 0) - now.request <= 2;
  voice(talk, 'marks', { order: 5.9, brief: 'mark the sentences that matter in what is being read', match(text, info = {}) {
    if (info.practice || info.wasAsked) return null;
    const wish = understand(text, { active: active() });
    if (!wish) return null;
    // "Next" while something else is in front is not about marks.
    if (wish.act !== 'mark' && !wish.sure && now?.how === 'screen' && String(agent.front?.()?.id) !== String(now.target.id)) return null;
    return { care: wish.sure === false ? 'soon' : 'certain', run: async () => {
      if (!['typed', 'spoken'].includes(info.direct) && wish.act === 'mark') return { answer: 'Ask me directly when you want something marked.' };
      const got = await run((signal) => (wish.act === 'mark' ? mark(wish, signal) : wish.act === 'save' ? saveCopy(signal) : follow(wish.act)));
      if (now && !got.failed) now.used = Date.now(), now.request = talk.request || 0;
      return got.stopped ? true : got;
    } };
  } });

  // --- the page -------------------------------------------------------------------------------------------
  const dialog = () => (ctx.electron || require('electron')).dialog;
  const view = () => ({
    busy: !!work, cloud: !!settings.key?.(), screen: !!ctx.isWin,
    now: now && { how: now.how, gone: !!now.gone, title: now.title, link: now.link, file: !!now.file, copy: now.copy ? path.basename(now.copy) : '', purpose: now.purpose, view: now.view, by: now.result.by, why: !!now.result.why, free: now.result.free, partly: now.result.partly,
      cost: now.cost, share: now.result.share(now.view), words: now.result.words, counts: Object.fromEntries(Object.entries(now.result.views).map(([k, v]) => [k, v.length])), marks: marks(now.result, now.view) },
    kept: keep.list(),
  });
  const say = (got) => { if (got.failed) throw Error(got.answer); return { ...view(), said: got.answer || '' }; };
  const visit = page(ctx, 'marks', {
    view,
    stop() { work?.abort(); },
    async file({ purpose = '' }, check) {
      const { canceled, filePaths } = await dialog().showOpenDialog(home.window(), { title: 'Choose a text to mark', properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'PDF and Word', extensions: ['pdf', 'docx'] }] });
      check();
      if (canceled || !filePaths?.[0]) return null;
      return say(await run((signal) => inFile(filePaths[0], { shown: true, purpose: String(purpose).slice(0, 300) }, signal)));
    },
    async given({ purpose = '' }) {
      const file = given;
      given = null;
      return file ? say(await run((signal) => inFile(file, { shown: true, purpose: String(purpose).slice(0, 300) }, signal))) : view();
    },
    async front({ purpose = '' }) {
      const front = agent.front?.();
      if (!front?.id) throw Error('I don’t see a window that you were reading in. Open the text first.');
      await agent.bring(front.id);
      const got = await run((signal) => mark({ purpose: String(purpose).slice(0, 300) }, signal));
      if (got.answer) talk.emit('local-caption', { kind: got.failed ? 'error' : 'say', text: got.answer });
      return view();
    },
    async act({ op }) {
      if (![...STEPS, ...KINDS, 'copy', 'clear', 'read', 'save'].includes(op)) throw Error('I don’t know that step.');
      if (op === 'read') { const { voice: said } = await follow('read'); ctx.speaker?.say?.(said || '', { text: said }); return view(); }
      // From here the view itself is chosen, not one step from it.
      if (STEPS.includes(op) || KINDS.includes(op)) return say(await run(() => set(op)));
      return say(await run((signal) => (op === 'save' ? saveCopy(signal) : follow(op))));
    },
    open() { if (now?.copy) void ctx.shell?.openPath?.(now.copy); },
    forget({ id }) { keep.drop(id); return view(); },
    forgetAll() { keep.drop(); return view(); },
  }, () => { given = null; });
  async function set(to) {
    if (!now) return { answer: NONE, failed: true };
    now.view = to;
    if (!now.gone && now.how === 'tab' && !(await tabs().steer(now, to))) now.gone = true;
    if (!now.gone && now.how === 'screen') over.view(to);
    return { answer: '' };
  }

  // A drop comes from another window. It is looked at here, and the page then asks for it.
  home.page('marksfile', { take({ files: all } = {}) {
    const win = home.window();
    if (!win?.isVisible() || !Array.isArray(all) || all.length !== 1) throw Error('Drop one file at a time.');
    assertLocalPath(all[0]);
    if (!files.kindOf(all[0])) throw Error('I can mark PDF and Word files (.docx).');
    given = all[0];
    win.focus?.();
  } }, { of: 'marks' });

  talk.on('stopped', () => { work?.abort(); });
  talk.on('account-changed', () => { work?.abort(); void drop(); });
  ctx.onQuit?.(() => { work?.abort(); over.close(); });
  agent.marks = { mark: (wish, signal) => run((mine) => mark(wish, mine), signal) }; // for ../packs/reading.js
  return {
    list: () => keep.list(), drop: (id) => keep.drop(id),
    get now() { return now; }, over,
  };
};
