'use strict';
// Before Bob promises to make something he looks whether he can: is the program here, and does he know which file they mean?
// If not he asks one question, with a button for each way on, and goes on with the same wish after the answer. The tools only
// say what they need, see ../craft/lacks.js. An answer counts by voice, at a button, as a file dropped on the bar, or as a file
// that they select in File Explorer (“this one”). Anything else they say goes its usual way.
const fs = require('fs');
const path = require('path');
const { FILES, kindFor, suits, newest, withFiles, subject, asPart, answered } = require('../craft/lacks');
const { voice } = require('../daily/common');

const FRESH_MS = 10 * 60e3; // installing a program takes a while
const PLAIN_MS = 90e3; // for so long a bare “yes” is for this question
const DROP_MS = 5000; // the picture that was dropped arrives once more, for the drawing
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const literally = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const THIS = /^(?:(?:ok(?:ay)?|yes|so),? )*(?:(?:it's |use |take |i mean )?(?:this|that|these|those|the selected)(?: (?:one|ones|file|files|recording|clip|clips|photo|photos))?(?: here)?|(?:i(?:'ve| have)? )?(?:selected|opened|marked) (?:it|them)|(?:it's|they're) (?:selected|open)(?: now)?)$/i;
const NEWEST = /^(?:(?:yes|the|use|take|my),? )*(?:newest|latest|most recent)(?: \w+)?$/i;
const CHOOSE = /^(?:(?:ok(?:ay)?|yes|no),? )*(?:(?:let me |i(?:'ll| will) )?(?:choose|pick|select|browse)(?: (?:it|one|them|another|a|the|another one|a different one))?(?: (?:file|files|recording|clip|clips|photo|photos))?(?: myself)?|another(?: one)?|a different one|not that one|open the (?:file )?dialog)$/i;
// Nothing says which picture, and nothing of theirs is in front: the hand would only look at an empty desktop.
const VAGUE = [[/^(?:please |bob,? |(?:can|could) you )*(?:edit|fix|retouch|improve|enhance|touch up|work on|brighten|crop|clean up) (?:my|a|one of my) (?:photos?|pictures?|pics?|images?|selfies?)(?: for me)?(?: please)?[.!?]*$/i, 'photo'], [/^(?:please |bob,? |(?:can|could) you )*(?:make|create|cut|edit|put together)(?: me)? (?:an?|my) (?:short |little )?(?:video|film|movie|vlog)(?: for me)?(?: please)?[.!?]*$/i, 'film']];
// "Get the hum out of this recording" with Audacity in front: that one, which is open there. Nobody asks which.
const EDITS = {
  audio: /\b(?:audacity|reaper|audition|ableton|fl studio|cubase|wavelab|ocenaudio|descript)\b/i,
  film: /\b(?:premiere|resolve|capcut|clipchamp|shotcut|kdenlive|after effects|vegas|filmora|openshot|descript)\b/i,
  photo: /\b(?:photoshop|gimp|lightroom|affinity photo|photopea|krita|paint)\b/i,
};

module.exports = (ctx) => {
  const { talk, agent } = ctx, files = () => ctx.parts.toolkit?.inside?.found || null;
  const craft = () => ctx.parts.craft;
  let open = null, count = 0, tookAt = 0;
  const fresh = () => (open && Date.now() - open.at < FRESH_MS ? open : (open = null));

  /** Keeps the question and gives the answer that asks it. */
  function put(question, line, acts, known) {
    open = { id: ++count, at: Date.now(), ...question, acts };
    const { id } = open;
    return { answer: line, known, acts: acts.map((a, i) => ({ label: a.label, send: 'island:lacking', data: { id, n: i }, ...(i && { quiet: true }) })).filter((a) => a.label) }; // one without a label is only for what they say
  }
  const told = (r) => { if (r?.answer) { agent.remember?.('bob', r.known || r.answer); talk.emit('caption', { kind: 'done', text: r.answer, ...(r.acts && { acts: r.acts }) }); } };

  // --- a program ------------------------------------------------------------------------------------------
  /** What can be done for this wish while the program is not here. */
  function instead(tool, text) {
    return (tool.without?.(text, { subject: subject(text), part: asPart(text) }) || []).filter((w) => (w.tool ? craft().craft.tools.has(w.tool) : w.say) && (!w.mine || ctx.parts.toolkit?.inside?.skill?.match?.(w.say, {})));
  }
  /** @param lead what is said before, such as what goes on meanwhile */
  function program(tool, text, lead = '') {
    const ways = instead(tool, text), acts = ways.map((w) => ({ label: w.label, words: w.words, go: () => (w.tool ? craft().begin(craft().craft.tools.get(w.tool), w.text || text) : talk.submit(w.say)) }));
    const offer = ways.length ? ` ${ways.length > 1 ? `Until then, ${ways.map((w) => w.can).join(', or ')}?` : `${ways[0].can.replace(/^./, (c) => c.toUpperCase())}?`}`.replace(' it ', lead && subject(text) ? ` ${subject(text)} ` : ' it ') : '';
    const why = `${(tool.missing || `${tool.name} isn’t on this PC.`).replace(/;.*$/, '').replace(/[.\s]*$/, '')}.`, rest = offer || ' Say “it’s installed” once it is there, and I’ll make it.';
    return put({ kind: 'program', tool, text }, `${why}${lead ? ` ${lead}` : ''}${rest}`, acts, `(${tool.name} is not on this PC. Asked them what to do instead.)`);
  }
  async function again(q) {
    const { craft: c, begin } = craft();
    c.finder.seen?.delete(q.tool.key);
    try { await c.program(q.tool); } catch {
      open = q;
      q.at = Date.now();
      return { answer: `I still can’t find ${q.tool.name}. If it’s somewhere unusual, show me where: in the Studio, under Programs.`, acts: [{ label: 'Open the Studio', send: 'island:home', data: 'studio' }] };
    }
    return begin(q.tool, q.text);
  }

  /** One thing to settle before it is begun. @param acts [{ label, words, go(said) }]; either: a yes does not say which */
  const choice = (line, acts, { either = false } = {}) => put({ kind: 'choice', line, either }, line, acts, `(Asked: ${line})`);

  // --- a file ---------------------------------------------------------------------------------------------
  const lately = async (kind) => newest(kind, { ...(files()?.where?.known?.() || {}) }).catch(() => '');
  /** @param go what goes on with the paths  @param line another question than the usual one */
  async function file(kind, go, line = '', lead = '') {
    const f = FILES[kind], best = await lately(kind), name = best ? path.basename(best) : '', stem = name.replace(/\.[^.]+$/, '');
    const acts = [
      ...(best ? [{ label: cut(name, 30), words: new RegExp(`^(?:(?:yes|the|use|take|it's|my),? )*(?:${literally(name)}|${literally(stem)}|(?:the )?(?:newest|latest|last|most recent)(?: (?:one|${f.one}|file))?)$`, 'i'), go: () => go([best]) }] : []),
      { label: `Choose ${f.many ? `the ${f.one}` : 'the file'}`, words: CHOOSE, go: async () => { const got = await choose(kind); return got ? go(got) : undefined; } },
    ];
    return put({ kind: 'file', wants: kind, go }, `${lead ? `${lead} ` : ''}${line || `Which ${f.one}?`}${best ? ` The newest is “${cut(name, 50)}”.` : ''} You can also drop it on me.`, acts, `(Asked which ${f.one} they mean.)`);
  }
  /** The window of Windows. @returns paths, or null when they closed it */
  async function choose(kind, win = null) {
    const f = FILES[kind], { dialog } = ctx.electron || require('electron');
    const { canceled, filePaths } = await dialog.showOpenDialog(...(win ? [win] : []), { title: `Which ${f.one}?`, buttonLabel: 'Use this', properties: ['openFile', 'dontAddToRecent', ...(f.many ? ['multiSelections'] : [])], filters: [{ name: f.one.replace(/^./, (c) => `${c.toUpperCase()}`) + 's', extensions: f.ext }] });
    return canceled || !filePaths?.length ? null : filePaths;
  }
  const needs = async (tool, text) => { const got = await needed(tool, text); return typeof got === 'string' ? { kind: got, line: '' } : got; };
  const needed = async (tool, text) => (await Promise.resolve(tool.needs?.({ ctx, request: text, files: files() })).catch((e) => (console.error('Lacking:', tool.key, e.message), ''))) || '';

  /** Whether the program that edits such a file is in front, with one open in it. */
  const opened = (kind) => !!EDITS[kind]?.test(agent.front?.()?.title || '');
  /** For the part that makes things. @returns the answer that asks, null when all is there, or `byHand`: it is open in the program in front, and is done there */
  async function before(tool, text, title = '', lead = '') {
    const { craft: c, begin } = craft();
    try { await c.program(tool); } catch (e) {
      if (!e.missing) return { answer: e.message };
      return program(tool, text, lead);
    }
    const { kind, line } = await needs(tool, text);
    if (kind && opened(kind)) return { byHand: true };
    return kind ? file(kind, (paths) => begin(tool, withFiles(text, paths), null, title || short(text)), line, lead) : null;
  }
  const short = (text) => cut(text.trim().replace(/[.!?\s]+$/, ''), 60).replace(/^./, (c) => c.toUpperCase());
  /** For a page: who has just pressed a button there gets the window at once. @returns the wish with its files, or '' */
  async function onPage(tool, text) {
    const { kind } = await needs(tool, text);
    if (!kind) return text;
    const got = await choose(kind, ctx.home?.window?.() || null);
    return got ? withFiles(text, got) : '';
  }

  // --- the answer -----------------------------------------------------------------------------------------
  async function take(q, n, said = '') {
    if (open === q) open = null;
    const r = await q.acts[n].go(said);
    if (r === undefined && q.kind === 'file' && !open) open = q; // the window was closed: the question still stands
    return r;
  }
  const inFront = () => { const w = files()?.front?.(); return !w || /^explorer$/i.test(w.exe || ''); };
  voice(talk, 'lacking', {
    order: 0.55, brief: 'answer a question about a missing program or file',
    match(text, info = {}) {
      if (info.practice || info.running || agent.running || agent.approval) return null;
      const q = fresh(), s = text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '');
      if (q && !info.wasAsked) {
        const which = answered(text, q.acts, q.tool?.name || ''), plain = Date.now() - q.at < PLAIN_MS;
        if (which === 'no' && plain) return { care: 'certain', run: () => { open = null; return { answer: 'Okay.' }; } };
        if (which === 'here') return { care: 'certain', run: () => again(q) };
        // “This one or that one?”, and they say yes: that is no answer yet.
        if (q.either && which === 0 && !q.acts[0].words?.test(s)) return plain ? { care: 'certain', run: () => choice(q.line, q.acts, q) } : null;
        if (typeof which === 'number' && (plain || q.acts[which].words?.test(s))) return { care: 'certain', run: async () => (await take(q, which, text)) ?? true };
        if (q.kind === 'file' && NEWEST.test(s)) return { care: 'certain', run: () => ({ answer: `I find no ${FILES[q.wants].one} where such files usually lie. Choose it, or drop it on me.`, acts: [{ label: 'Choose it', send: 'island:lacking', data: { id: q.id, n: q.acts.length - 1 } }] }) };
        if (q.kind === 'file' && THIS.test(s)) return { care: 'certain', run: async () => {
          const rows = await Promise.resolve(files()?.selected?.()).catch(() => []) || [], some = rows.flatMap((r) => r.files || []).filter((p) => suits(p, q.wants));
          if (!some.length) return { answer: `I see no ${FILES[q.wants].one} selected. Drop it on me, or choose it.`, acts: [{ label: 'Choose it', send: 'island:lacking', data: { id: q.id, n: q.acts.length - 1 } }] };
          open = null;
          return q.go(some);
        } };
      }
      if (info.wasAsked || info.beside?.()) return null;
      const vague = VAGUE.find(([re]) => re.test(text));
      if (!vague || !inFront()) return null;
      return { care: 'certain', run: async () => {
        const rows = await Promise.resolve(files()?.selected?.()).catch(() => []) || [], some = rows.flatMap((r) => r.files || []).filter((p) => suits(p, vague[1]));
        const go = (paths) => { const film = vague[1] === 'film' && craft()?.craft.tools.get('film'); return film ? craft().begin(film, withFiles(text, paths), null, short(text)) : void talk.submit(withFiles(text, paths)); };
        return some.length ? (await go(some)) ?? true : file(vague[1], go);
      } };
    },
  });
  /** A button in the bar. */
  async function press({ id, n } = {}) {
    const q = fresh();
    if (!q || q.id !== id || !q.acts[n]) return talk.emit('caption', { kind: 'done', text: 'That question is over. Just tell me again.' });
    try { told(await take(q, n)); } catch (e) { talk.fail ? talk.fail(e) : console.error('Lacking:', e.message); }
  }
  ctx.listen?.(() => ctx.windows?.().island, 'island:lacking', press);
  /** Files let go over the bar. @returns whether they were the answer to his question */
  function dropped(paths) {
    const q = fresh(), some = q?.kind === 'file' ? (paths || []).filter((p) => typeof p === 'string' && suits(p, q.wants) && fs.existsSync(p)) : [];
    if (!some.length) return false;
    open = null;
    tookAt = Date.now();
    Promise.resolve(q.go(some)).then(told).catch((e) => (talk.fail ? talk.fail(e) : console.error('Lacking:', e.message)));
    return true;
  }
  talk.on?.('stopped', () => (open = null));

  return { before, press, program, file, choice, onPage, dropped, kindFor, took: () => Date.now() - tookAt < DROP_MS, get open() { return fresh(); } };
};
