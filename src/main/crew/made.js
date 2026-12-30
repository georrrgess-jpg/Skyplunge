'use strict';
// Wishes in which something is made inside a program, taken apart by their words: "write an essay on foxes, build a model of one
// in Blender and put a render of it into the essay" is an essay, a model beside it, and a document that waits for both. Which
// tool a thing is for is known to the tools themselves (`wants`, see ../craft). Everything else is placed as ./wishes.js does it.
//
// What only goes with another thing does not wait for it: a beat for the video can be made while the video is. What is made of
// it, or lies in it, does. Where the words leave a doubt, `sure` is false, and one small question to the model settles it.
const { clauses, unquoted } = require('./clauses');
const planner = require('./plan');
const { begins, JOINT, POLITE, LEAD, COUNTED, place, LEANS, FRONT } = require('./wishes');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[ \t]+/g, ' ').replace(/[.!?\s]+$/, '');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const singular = (w) => w.toLowerCase().replace(/(?:ies)$/, 'y').replace(/(?<=s|x|sh|ch)es$|(?<!s|u|i)s$/, '');
const tool = (p) => { const key = planner.maker?.wanted(p); return key ? `craft:${key}` : ''; };
const isCraft = (kind) => /^craft(?::|$)/.test(kind || '');

const ING = { make: 'mak', build: 'build', create: 'creat', design: 'design', model: 'model', render: 'render', compose: 'compos', produce: 'produc', develop: 'develop', write: 'writ', draw: 'draw', edit: 'edit', cut: 'cutt', record: 'record', draft: 'draft', prepare: 'prepar', code: 'cod', animate: 'animat' };
/** "While you build a model", "while building a model": a thing of its own, and at the same time. */
const WHILE = new RegExp(`,? (?:while|as) (?:you(?:'re| are)? |also |at the same time )*(?:also )?(${Object.entries(ING).flatMap(([v, ing]) => [v, `${ing}ing`]).join('|')})(?= )`, 'gi');
const plainly = (v) => Object.keys(ING).find((k) => k === v.toLowerCase() || `${ING[k]}ing` === v.toLowerCase());
const WISHED = /^(?:(?:i|we)(?:'d| would)?(?: also| really)? (?:need|want|like)|give me|get me|let's have|there should be) (?=(?:an?|some|two|three|\d) )/i;
const A = '(?:an?|another|one|two|three|four|five|some|\\d{1,2}|a (?:few|couple of|set of))';
const THING = new RegExp(`^${A} \\S`, 'i');
const WRITING = new RegExp(`^${A} (?:(?!(?:of|for|about|on|with|in)\\b)[\\w-]+ ){0,4}?(?:essay|article|report|story|short story|poem|letter|e-?mail|summary|review|paragraph|text|speech|blog post|caption|description|script|paper|abstract|introduction)s?\\b`, 'i');
const WRITE = /^(?:write|draft|compose)(?: me| us)? /i;
const HOLDS = /\b(?:with|without|showing|including|includes|featuring|containing|that has|which has|who has|wearing|holding|between|both)\b/i;
const NEW = /^(?:make|create|build|design|model|render|compose|produce|develop|write|draft|draw|animate|generate|prepare|record|code|program|put together|come up with)\b/i;

// What is said in other words: of the things in one row "the render" can be the one that was called a model.
const ROWS = [['model', 'render', 'sculpture', 'scene', 'figure', '3d', 'sculpt'], ['beat', 'song', 'track', 'melody', 'music', 'loop', 'tune', 'soundtrack', 'jingle', 'bassline', 'drum'], ['slide', 'deck', 'presentation', 'powerpoint'],
  ['video', 'film', 'clip', 'movie', 'trailer', 'reel', 'short'], ['picture', 'image', 'photo', 'poster', 'logo', 'flyer', 'banner', 'graphic', 'cover', 'thumbnail', 'illustration', 'collage'], ['essay', 'article', 'text', 'paper', 'story', 'report', 'letter', 'write-up', 'document', 'poem', 'speech', 'script'],
  ['chart', 'plot', 'graph', 'diagram', 'figure'], ['notebook', 'analysis'], ['website', 'site', 'page', 'webpage'], ['app', 'game', 'program', 'tool'], ['flashcard', 'card', 'deck'], ['table', 'list', 'comparison', 'sheet', 'spreadsheet', 'result', 'research', 'finding']];
const PICTURED = /\b(?:render|picture|image|photo|screenshot|snapshot|shot|figure)s?\b/i;
/** Before "about foxes" stands what it is, after it what it is about. */
const headOf = (p) => p.split(/\b(?:about|on|of|for|with|in|from|that|which|to)\b/i)[0];
const words = (s) => (s.toLowerCase().match(/[\p{L}\d][\p{L}\d-]*/gu) || []).map(singular);
const EMPTY = new Set(['make', 'write', 'create', 'build', 'the', 'and', 'for', 'about', 'with', 'from', 'into', 'some', 'that', 'this', 'short', 'long', 'good', 'nice', 'small', 'little', 'new', 'high', 'quality', 'low', 'poly', 'blender', 'word', 'minute', 'second']);
/** By which words a part can be meant: { is: what it is, about: what it is of } */
function namesOf({ text, title = '' }) {
  const all = `${text.split('\n')[0]} ${title}`, head = words(headOf(text)), is = new Set(head.filter((w) => !EMPTY.has(w)));
  for (const row of ROWS) if (row.some((w) => is.has(w))) row.forEach((w) => is.add(w));
  return { is, about: new Set(words(all).filter((w) => w.length > 2 && !EMPTY.has(w))) };
}

/** The part that "the essay", "the fox" or "it" means, the latest first; null for none, false when several would do. */
function meantBy(phrase, parts) {
  const said = words(phrase.replace(/^(?:the|my|our|that|this|its|their|a|an) /i, '')).filter((w) => !EMPTY.has(w));
  if (!parts.length) return null;
  if (/^(?:it|that|this|them|those|these|the (?:thing|result|file|whole thing))$/i.test(phrase.trim())) return parts.at(-1);
  const last = said.at(-1), fit = parts.filter((p) => { const n = namesOf(p); return said.some((w) => n.is.has(w)) && said.every((w) => n.is.has(w) || n.about.has(w)); });
  if (fit.length === 1) return fit[0];
  if (fit.length > 1) return fit.length === new Set(fit.map((p) => p.n)).size && last ? false : fit.at(-1);
  const about = parts.filter((p) => said.length && said.every((w) => namesOf(p).about.has(w)));
  // "The fox" is the model of one, rather than the essay about them.
  const made = about.filter((p) => isCraft(p.kind));
  return about.length === 1 ? about[0] : made.length === 1 ? made[0] : about.length ? false : null;
}

const REF = "(?:it|them|that|this|those|these|(?:the|my|our|that|this|its) [\\w'-]+(?: (?!(?:in|into|to|on|onto|under|for|as|when|once|and|at|of|with)\\b)[\\w'-]+){0,3})";
const WHEN = /,? (?:when|once|as soon as|after) (?:it|that|they|both|this|everything|the [\w-]+)(?:'s| is|'re| are| has| have) (?:all )?(?:ready|done|finished|there|made|written|been written)$/i;
/** "Put a render of it into the essay". */
const JOIN = new RegExp(`^(?:then )?(?:put|insert|include|embed|place|paste|drop|lay|add|use|set|attach|stick|work) (.{2,80}?) (?:in|into|to|onto|on|on top of|under|underneath|beneath|behind|inside|at the (?:end|top|start|beginning) of|as (?:the |a |an )?[\\w -]{3,24}? (?:of|for|in|on)) (${REF})(?: as (?:a |an )?(?:pictures?|figures?|illustrations?|soundtrack|background))?$`, 'i');
const OF = new RegExp(`\\b(?:of|from) (${REF})$`, 'i');
/** What is made of another thing, and not only to go with it. */
const MADE_OF = new RegExp(`\\b(?:from|out of|based on|of|using|with|after|according to|to match|matching|fitting|that (?:fits|matches|goes with)|summari[sz]ing|under|over|behind|to the length of) (${REF})\\b`, 'gi');
const GOES_WITH = new RegExp(`\\b(?:for|about|on|to go with) (${REF})\\b`, 'gi');
/** These are nothing without the thing itself, even when they are only said to be "for" it. */
const NEEDS = /\b(?:subtitles?|captions?|thumbnail|voice-?over|transcript|summary|chart|plot|flash ?cards|quiz|slides|trailer|cover picture)\b/i;
const OPEN = /\b(?:fl studio|ableton|bandlab|tinkercad|canva|photoshop|premiere|davinci|capcut|blender)\b/i;

/** @returns [{ text, next, wished }] in the order they were said */
function pieces(text) {
  const t = straight(text).replace(WHILE, (_, v) => ` and also ${plainly(v)}`).replace(LEAD, '').replace(WISHED, ''), list = clauses(t, JOINT), out = [];
  let doubt = false;
  for (let i = 0; i < list.length; i += 2) {
    const joint = list[i - 1] || '', raw = (list[i] || '').trim();
    let p = raw.replace(POLITE, '').replace(WISHED, '');
    const next = /\bthen\b/i.test(joint) || /^(?:after that|next|then|finally)\b/i.test(p), before = out.at(-1);
    p = p.replace(COUNTED, '').replace(POLITE, '').trim();
    if (!p) continue;
    if (begins(p) || (NEW.test(p) && !!tool(p))) { out.push({ text: p, next }); continue; }
    const named = THING.test(p) && (WRITING.test(p) ? `write ${p}` : tool(`make ${p}`) ? `make ${p}` : '');
    if (named) {
      const mine = tool(named), was = before && tool(before.text), same = mine && mine === was && !words(headOf(p)).some((w) => words(headOf(before.text)).includes(w) && !EMPTY.has(w));
      // "A poster with a fox and a song on it": what stands in a list of what is on it is a part of it.
      if (before && !same && !(HOLDS.test(before.text) && !/\bfor\b/i.test(p))) { out.push({ text: named, next }); continue; }
      if (!before) { out.push({ text: named, next }); continue; }
      if (!same) doubt = true;
    }
    if (!before) return { list: [], doubt: true };
    before.text += joint + raw;
  }
  return { list: out, doubt };
}

/** Every part after those that it waits for, numbered anew. null when they wait for each other. */
function sorted(parts) {
  const out = [], left = [...parts];
  while (left.length) {
    const i = left.findIndex((p) => p.after.every((n) => typeof n !== 'number' || out.some((x) => x.n === n)));
    if (i < 0) return null;
    out.push(...left.splice(i, 1));
  }
  const now = new Map(out.map((p, i) => [p.n, i + 1]));
  return out.map((p, i) => ({ ...p, n: i + 1, after: [...new Set(p.after.map((n) => now.get(n) ?? n))] }));
}

/**
 * @param known as for wishes()  @param others jobs that are under way or just done, for "put it into the essay": [{ id, title, text, kind }]
 * @returns { parts: as wishes() gives, sure, whole: the wish, for those who make a part of it, jobs: Map of 'job:ID' -> job, for `after` },
 *   or null when nothing in it is made by a tool
 */
function made(text, { known = () => false, others = [] } = {}) {
  if (!planner.maker) return null;
  const { list, doubt } = pieces(text), jobs = new Map(), before = others.map((j) => ({ n: `job:${j.id}`, kind: j.kind === 'craft' ? `craft:${j.tool || ''}` : j.kind, text: j.text || j.title, title: j.title, job: j }));
  let sure = !doubt;
  const parts = [], use = (p) => { if (p?.job) jobs.set(p.n, p.job); return p?.n; };
  for (const { text: raw, next } of list) {
    const p = raw.replace(WHEN, ''), plain = unquoted(p), here = () => [...before, ...parts], own = tool(p);
    const join = JOIN.exec(plain);
    if (join && !(own && NEW.test(p))) {
      const [, what, where] = join, into = meantBy(where, parts) ?? meantBy(where, before), rest = here().filter((x) => x !== into), of = OF.exec(what)?.[1] || what, thing = meantBy(of, rest.filter((x) => parts.includes(x))) ?? meantBy(of, rest) ?? (PICTURED.test(what) && !OF.test(what) ? rest.filter((x) => isCraft(x.kind)).at(-1) : null);
      if (into === false || thing === false) return { parts, sure: false, whole: text, jobs };
      if (thing && !thing.job && isCraft(thing.kind) && PICTURED.test(what) && !/PNG/.test(thing.text)) thing.text += '. Also save a rendered picture of it as a PNG';
      if (thing && into && isCraft(into.kind) && !into.job) { // the tool lays it in itself, once it is there
        into.after.push(use(thing));
        into.text += `. ${capital(p)}`;
        continue;
      }
      if (thing) {
        const user = !into && OPEN.test(where);
        parts.push({ n: parts.length + 1, kind: user ? 'hands' : 'pc', title: into ? capital(`${headOf(into.title || into.text).replace(WRITE, '').replace(/^(?:an?|the) /i, '').trim() || 'document'} with ${PICTURED.exec(what)?.[0] || 'picture'}`).slice(0, 60) : '',
          text: into ? `${capital(p)}, and save it as a ${/\bpdf\b/i.test(p) ? 'PDF' : 'Word document'}` : capital(p), after: [...new Set([into && use(into), use(thing)].filter(Boolean))] });
        continue;
      }
      if (!into) { sure = false; }
    }
    if (!own && known(p)) { parts.push({ n: parts.length + 1, kind: 'now', text: capital(p), after: next && parts.length ? [parts.at(-1).n] : [] }); continue; }
    const kind = own || place(unquoted(p)) || (WRITING.test(p.replace(WRITE, '')) || WRITE.test(p) ? 'think' : ''), after = [];
    const refer = (phrase, needed) => {
      const found = meantBy(phrase, parts) ?? meantBy(phrase, before);
      if (found === false) sure = false;
      else if (found && needed && !after.includes(use(found))) after.push(found.n);
      return found !== null;
    };
    let told = false;
    for (const [, ref] of plain.matchAll(MADE_OF)) told = refer(ref, true) || told;
    for (const [, ref] of plain.matchAll(GOES_WITH)) told = refer(ref, NEEDS.test(headOf(p)) || !isCraft(kind)) || told;
    // "Subtitle it", "print it": what is done to a thing goes on from it.
    if (!after.length && !told && LEANS.test(plain.replace(/\bthat (?=\w+s\b|is\b|are\b|can\b)/gi, '')) && !(own && !/\b(?:it|them|these|those)\b/i.test(plain))) {
      const found = here().at(-1);
      if (found && /\b(?:it|them|that|those|these|both)\b/i.test(plain)) after.push(use(found)); else sure = false;
    }
    if (next && parts.length && !after.includes(parts.at(-1).n)) after.push(parts.at(-1).n);
    if (!kind || (kind === 'front' || (!own && FRONT.test(plain) && !after.length))) sure = false;
    parts.push({ n: parts.length + 1, kind: kind === 'front' && after.length ? 'pc' : kind, text: capital(p), after });
  }
  if (!parts.some((p) => isCraft(p.kind)) && ![...jobs.values()].some((j) => j.kind === 'craft')) return null;
  const all = sorted(parts);
  return all ? { parts: all, sure: sure && all.length > 0 && all.length <= planner.MOST && all.every((p) => p.kind), whole: text, jobs } : { parts, sure: false, whole: text, jobs };
}

module.exports = { made, meantBy, namesOf, isCraft, headOf, PICTURED, WHEN };
