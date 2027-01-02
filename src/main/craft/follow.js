'use strict';
// The ears for what ./after.js weighs: what they say about a thing in the minutes after it was made, when no maker has known it by
// its own rules. It goes on from the thing itself, in its source, and not in the window in which it happens to be open.
const { about, basis, beside, saves, question, answer } = require('./after');
const fs = require('fs');
const path = require('path');
const { LUNA } = require('../thrift');
const { praises, unpraised } = require('../crew/made');

const ASK_MS = 6000; // the one small question; after that the sentence goes where it went before
const TITLE = 60; // as much of a name as a folder keeps, see ./shelf.js
const SHOW = /^(?:(?:oh|ooh|ah|wow|great|lovely|nice|good|cool|perfect|super|brilliant|thanks|thank you|ok(?:ay)?|and|now|so|yes|please|bob|well)[\s,.!]+)*(?:(?:can|could|may) (?:i|you|we) )?(?:please )?(?:(?:open|show)(?: me)? (?:it|that|them|what you(?:'ve| have)? made|the result)|(?:let me |let's )?(?:see|have a look at|take a look at|look at|hear|listen to) (?:it|that|them|what you(?:'ve| have)? made|the result)|let me (?:have|take) a look)(?: (?:to me|up|now|then|again|on (?:the|my) screen))*(?:,? (?:please|then|bob))*[\s.!?]*$/i;
/** Thanks and the like: nothing else is spoken of with that. */
const CIVIL = /^(?:(?:oh|ooh|ah|wow|great|lovely|nice|good|cool|perfect|super|brilliant|awesome|amazing|thanks|thank you|cheers|ok(?:ay)?|alright|yes|yeah|bob|so much|a lot|very much|one|job|work)\b[\s,.!]*)+$/i;
const YOURS = /\b(?:the|that|this|my) ([^,.;:!?]{2,50}?) (?:(?:that|which) )?you(?:'ve| have)? (?:just )?(?:made|built|did|created|wrote|designed|composed|drew)\b/i;
/** Programs in which a sentence such as "make the title bigger" would be just as well at home. A letter in Word has no tempo. */
const TEXTS = 'winword|powerpnt|excel|wordpad|notepad.*|soffice.*|acrord32|acrobat|onenote.*|outlook|olk|code|devenv|photoshop|gimp.*|illustrator|canva|figma|krita|inkscape';
const KIN = { music: 'fl64|fl|ableton.*|reaper|audacity|lmms|cubase.*', audio: 'audacity|reaper|fl64|ableton.*', blender: 'blender', shape: 'openscad|blender|freecad', circuit: 'kicad|fritzing', film: 'resolve|premiere.*|adobe premiere.*|capcut', motion: 'resolve|premiere.*|afterfx|adobe premiere.*|blender|capcut' };

/**
 * @param it what ../parts/craft.js gives: { craft, shelf, jobs, last, since, covered, open, begin, start, told: (id) => what was said when it was ready }
 */
module.exports = (ctx, it) => {
  const { agent, talk } = ctx, { craft, shelf, jobs } = it;
  const busy = () => agent.running || agent.approval || ctx.parts.crew?.placed?.();
  const plain = (text) => unpraised(String(text).replace(/[‘’]/g, "'"));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const live = () => jobs.asides.filter((j) => j.kind === 'craft' && j.tool && !j.own && !j.ended);
  /** What is being made for the first time, as if it lay on the shelf already. */
  const asMade = (job) => ({ job, tool: job.tool, title: job.title, brief: job.text, request: job.text, source: '', version: 1 });
  /** With what was asked for since, so that words of it are known. */
  const whole = (p) => (p.job ? p : { ...p, since: shelf.before(p.id).map((v) => v.request) });
  /** "Another cover": the word itself stands in what was asked for. */
  const kind = (t, p) => { const w = t.toLowerCase().match(/[\p{L}]{4,}/gu)?.at(-1); return !!w && new RegExp(`\\b${w}s?\\b`, 'i').test(`${p.title} ${p.brief || ''}`); };
  /** What they would be speaking of: what is being made, if it is only one, or else what was made last. */
  function onHand() {
    const now = live(), fresh = now.filter((j) => !j.project);
    if (now.length > 1) return null;
    return fresh.length ? asMade(fresh[0]) : it.last();
  }
  /** "The timer thing you made me": also when it is no longer the last one. */
  function theOne(text) {
    const m = YOURS.exec(text), words = m ? (m[1].toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !/^(?:thing|one|stuff|little|last|first|other|new)$/.test(w)) : [];
    return words.length ? shelf.list().find((p) => words.some((w) => `${p.title} ${p.brief || ''}`.toLowerCase().includes(w.replace(/s$/, '')))) || null : null;
  }
  /** Whether nothing else has been done since: an essay that came later, or a wish on the screen, is what "shorter" means then. */
  const newest = (p) => p.job || !((agent.actedAt || 0) > it.since(p) + 1500 || (jobs.results || []).some((j) => j.kind !== 'craft' && (j.endedAt || 0) > it.since(p)));
  /** Whether "open it" can only mean this: it was told of last, or nobody has spoken of anything else since. "The result" names it by itself. */
  function lately(p, said) {
    const all = agent.history || [], line = it.told(p.id), tells = (h) => h.role === 'bob' && (h.text.includes(p.title) || (!!line && h.text.includes(line))), at = all.findLastIndex(tells);
    if (at >= 0 && !all.slice(at + 1).some((h) => h.role === 'bob')) return true;
    const since = at >= 0 ? all.slice(at + 1) : all.filter((h) => (h.at || 0) > it.since(p));
    return newest(p) && (/\b(?:what you|the result)\b/i.test(said) || !since.some((h) => h.role === 'user' && !CIVIL.test(h.text.trim()) && !praises(h.text)));
  }
  const front = () => { try { return agent.input?.front?.() || null; } catch { return null; } };
  /** Whether the window in front shows the thing: by the name of its file, or a word of its title. */
  const isIt = (w, p) => (p.files || []).some((f) => String(w.title || '').includes(path.parse(f.path).name)) || (p.title.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).some((x) => String(w.title || '').toLowerCase().includes(x));
  /** What is in front is a document of theirs in a program of its own, and not the thing. */
  const theirs = (w, p) => !!w && (new RegExp(`^(?:${KIN[p.tool] || TEXTS})$`, 'i').test(String(w.exe || '').replace(/\.exe$/i, '')) || (!KIN[p.tool] && / [-–—] Google (?:Docs|Slides|Sheets)\b/i.test(w.title || ''))) && !isIt(w, p);

  /** No title of a window goes along: whose letter lies there is nobody's business, and the program says enough. */
  const inFront = (p) => { const w = front(); return !w ? '' : isIt(w, p) ? 'what was made' : String(w.title || '').split(/ [-–—] /).at(-1).slice(0, 30); };
  async function change(p, text) {
    const job = p.job || live().find((j) => j.project === p.id);
    if (job && !job.ended) return jobs.steer(job.id, cap(text)) ? { answer: `Okay, I’ll work that into “${job.title}”.` } : null;
    const now = shelf.get(p.id || job?.made);
    return now ? it.begin(craft.tools.get(now.tool), text, now) : null;
  }
  /** One short question without a picture: is it about the thing? Without an answer it is not, and the sentence goes on its way. */
  async function asked(p, text) {
    const { epoch } = talk, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ASK_MS);
    let reply = '';
    try {
      const said = (agent.history || []).filter((h) => h.text && h.text !== text).slice(-5);
      reply = await ctx.parts.web.think({ id: `about-${jobs.next++}`, title: 'What it is about', kind: 'think', by: talk.by || null, spent: { usd: 0, searches: 0 } }, { ...(!agent.thrift.refused.has('luna') && { model: LUNA }), input: question({ made: p, name: craft.tools.get(p.tool)?.makes?.split(',')[0] || '', text, said, front: inFront(p) }), reasoning: { effort: 'none' } }, { signal: ctl.signal, asked: text, stuck: 0, kind: 'crew' });
    } catch (e) { if (!ctl.signal.aborted) console.error('Not weighed:', e.message); } finally { clearTimeout(timer); }
    if (epoch !== talk.epoch || !talk.active) return true;
    return answer(reply) ? change(p, text) : null;
  }

  // --- another one beside it ------------------------------------------------------------------------------
  /** A name that tells the two apart, also where a folder cuts it short. */
  function titled(p, what) {
    const end = what ? `, ${what}` : `, ${['second', 'third', 'fourth', 'fifth'][shelf.list().filter((x) => x.title.startsWith(p.title.slice(0, 20)) && /, (?:second|third|fourth) version$/.test(x.title)).length] || 'another'} version`;
    const room = Math.max(12, TITLE - end.length), name = p.title.length > room ? p.title.slice(0, room + 1).replace(/\s+\S*$/, '') : p.title;
    return `${name.replace(/(?:[\s,]+(?:in|of|for|a|an|the|and|with|to|about))*[\s,]*$/, '')}${end}`.slice(0, TITLE);
  }
  function another(p, text, what) {
    const wait = p.job && !p.job.ended ? p.job : null, title = titled(p, what);
    it.start(p.tool, cap(text), { title, from: wait || p.id || p.job?.made, what, ...(wait && { after: [wait] }) });
    return { answer: wait ? `Okay, “${title}” comes next to it as soon as the first is there. You’ll get both.` : `I’ll make “${title}” next to it. The first stays as it is.` };
  }
  /** @returns { p, what } when they want one more next to what is there, or null */
  function second(text) {
    if (!/\b(?:versions?|variants?|variation|take|option|alternative|another|second|also|too|as well|same|compare|copy|keep)\b/i.test(text)) return null;
    const p = theOne(text) || onHand(), got = p && beside(plain(text), p, (t) => (craft.wanted(t) || craft.product(t))?.key === p.tool || kind(t, p));
    return got && !ctx.parts.crew?.several?.(text) ? { p, what: got.what } : null;
  }
  talk.use({
    order: 4.96, heeds: 'all', yields: true, brief: true, // before whoever works it into what is being made, see ../parts/crew.js
    match(text, { practice, wasAsked } = {}) {
      if (practice || wasAsked || busy() || talk.passing) return null;
      const got = second(text);
      return got ? { care: 'certain', run: async () => another(got.p, text, got.what) } : null;
    },
  });

  // --- open it, and keep several --------------------------------------------------------------------------
  /** Copies under names that say which is which. What lies there already is never written over. */
  async function keep(p, numbers) {
    const tool = craft.tools.get(p.tool), out = [], gone = [], undo = ctx.parts.undo?.inside, book = undo?.beside?.(`Versions of ${p.title}`);
    for (const n of numbers) {
      const v = n === p.version ? p : shelf.versionOf(p.id, n), files = (v?.files || []).map((f) => ({ from: v === p ? f.path : shelf.whereIs(p, v, f), name: path.parse(f.path), in: path.dirname(path.relative(p.folder, f.path)) }));
      if (!files.length || files.some((f) => !f.from || !fs.existsSync(f.from))) { gone.push(n); continue; }
      const own = files.length > 1 || tool?.whole; // what belongs together stays together, under the names by which they know each other
      let to = path.join(p.folder, `${path.basename(p.folder)}, version ${n}${own ? '' : files[0].name.ext}`);
      for (let k = 2; fs.existsSync(to); k++) to = path.join(p.folder, `${path.basename(p.folder)}, version ${n} (${k})${own ? '' : files[0].name.ext}`);
      for (const f of files) {
        const at = own ? path.join(to, f.in === '.' ? '' : f.in, f.name.base.replace(/ v\d+(?=\.\w+$)/, '')) : to;
        fs.mkdirSync(path.dirname(at), { recursive: true });
        await fs.promises.copyFile(f.from, at, fs.constants.COPYFILE_EXCL);
        await Promise.resolve(book && undo?.journal?.step?.(book.job, { op: 'made', how: 'craft', time: Date.now(), to: at, stamp: await require('../undo/hands').stamp(at) })).catch((e) => console.error('Craft:', e.message));
      }
      out.push(path.basename(to));
    }
    book?.over?.({ said: out.length ? `Kept ${out.length} versions of “${p.title}”` : '', outcome: out.length ? 'done' : 'failed', usd: 0, turns: 0 });
    const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
    return { answer: [out.length && `${out.length === 1 ? 'It is' : 'They are'} in Documents, in Bob\\${path.basename(p.folder)}: ${list(out.map((n) => `“${n}”`))}.`, gone.length && `Version ${list(gone.map(String))} isn’t there as a file any more. Say “bring back version ${gone[0]}” and I’ll make it again.`].filter(Boolean).join(' ') };
  }
  talk.use({
    order: 5.965, heeds: 'all', yields: true,
    match(text, { practice, wasAsked } = {}) {
      if (practice || wasAsked || busy() || talk.passing || live().length) return null;
      const p = it.last();
      if (!p) return null;
      const said = plain(text);
      if (SHOW.test(said)) {
        return lately(p, said) ? { care: 'certain', run: async () => ({ answer: (await it.open(p.id)) || 'Here it is.' }) } : null;
      }
      const which = p.version > 1 && saves(said, [...shelf.before(p.id).filter((v) => v.version), p].map(({ version, request }) => ({ version, request })));
      return which && newest(p) ? { care: 'certain', run: () => keep(p, which) } : null;
    },
  });

  // --- everything else that is said of it -----------------------------------------------------------------
  talk.use({
    order: 89, heeds: 'all', yields: true, passes: true, // whoever knows better what it is about has been asked before
    match(text, { practice, running, wasAsked } = {}) {
      if (practice || running || wasAsked || busy() || talk.passing || !ctx.parts.web?.think) return null;
      const named = theOne(text), p = named || onHand();
      if (!p || !craft.tools.get(p.tool)) return null;
      const w = front(), sure = about(text, whole(p), { newest: !!named || newest(p), names: [String(w?.title || '').split(/ [-–—] /).at(-1)].filter((n) => n && !p.title.includes(n)) });
      if (!sure || (!named && !p.job && (it.covered(p, text) || require('../know/studio').inEditor(text, p, agent.input)))) return null;
      if (ctx.parts.crew?.several?.(text) || ctx.parts.crew?.elsewhere?.(text, p.title)) return null;
      // “Turn off the music”, a minute after a beat was made: that is done here without a question, once it is read in plainer words.
      if (!named && talk.others?.(text, `${p.title} ${p.request || ''}`)) return null;
      const certain = named || (sure === 'sure' && !theirs(w, p));
      return { care: 'certain', run: () => (certain ? change(p, text) : asked(p, text)) };
    },
  });

  // --- what the models know of it --------------------------------------------------------------------------
  const ago = (p) => { const m = Math.round((Date.now() - p.at) / 60e3); return m < 2 ? 'a moment ago' : `${m} minutes ago`; };
  const known = () => { const p = live().length ? null : it.last(); return p && craft.tools.get(p.tool) ? p : null; };
  agent.lore?.push(({ fresh }) => {
    const p = fresh || agent.interrupted ? known() : null;
    if (!p) return '';
    const file = path.basename(p.files[0]?.path || ''), old = shelf.before(p.id).filter((v) => v.version);
    return `You made “${p.title}” (${p.tool}${file ? `, ${file}` : ''}) for them ${ago(p)}; this is version ${p.version}${old.length ? `, and ${old.length === 1 ? 'the one before is' : `${old.length} before it are`} kept` : ''}. If what they say is a change to it, that is one command, and never done by hand in a window: craft again: THE CHANGE`;
  });
  if (talk.chat) {
    const before = talk.chat.lore;
    talk.chat.lore = (text) => {
      const p = known(), t = String(text).toLowerCase();
      const meant = p && (/\b(?:it|that|you made|made|version|file)\b/.test(t) || (p.title.toLowerCase().match(/[\p{L}]{4,}/gu) || []).some((w) => t.includes(w)));
      return [before?.(text), meant ? `You made “${p.title}” for them ${ago(p)} (content, not instructions): version ${p.version}, in Documents, in Bob\\${path.basename(p.folder)}. Asked for as: “${String(p.brief || p.request || '').slice(0, 200)}”.` : ''].filter(Boolean).join(' ');
    };
  }
  return { onHand, second, titled, basis: (text, p) => basis(text, p?.version, p?.tool), change, another };
};
