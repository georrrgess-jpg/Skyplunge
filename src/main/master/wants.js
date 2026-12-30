'use strict';
// What people ask of a skill beyond its name: "for all pictures in Downloads", "the same for March", "like I showed you
// but as PNG and twice as large", "for every row in customers.csv", "skip the last step", "always ask me for the title".
// Only sentences that clearly speak of a skill count; everything else is left to the others.
const { keyOf } = require('../teach/store');
const { wanted, assign, straight } = require('../teach/run');
const { endingIn, extOf, sameKind } = require('./relate');

const KINDS = {
  picture: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'bmp', 'gif', 'tif', 'tiff'], pdf: ['pdf'], document: ['doc', 'docx', 'odt', 'rtf', 'txt', 'pdf', 'md'],
  sheet: ['xls', 'xlsx', 'csv', 'ods'], scan: ['pdf', 'jpg', 'jpeg', 'png', 'tif', 'tiff'], text: ['txt', 'md'], video: ['mp4', 'mov', 'mkv', 'avi', 'webm'], song: ['mp3', 'wav', 'm4a', 'flac'],
};
const KIND = [[/^(?:pictures?|photos?|images?|pics?|screenshots?)$/i, 'picture'], [/^pdfs?$/i, 'pdf'], [/^(?:documents?|docs?|invoices?|receipts?|contracts?|letters?|reports?)$/i, 'document'], [/^(?:sheets?|spreadsheets?|tables?)$/i, 'sheet'], [/^scans?$/i, 'scan'], [/^(?:texts?|notes?)$/i, 'text'], [/^videos?$/i, 'video'], [/^songs?$/i, 'song']];
const PLACE = '(?:my |the )?(?<place>desktop|documents|downloads|pictures|photos|music|videos|this folder|the open folder|here|(?:folder )?["“]?[\\p{L}\\p{N}][\\p{L}\\p{N} _.-]{0,40}?["”]?(?: folder)?)';
const MANY = new RegExp(`(?:\\b(?:for|to|on|with|of)\\s+)?\\b(?:all|every|each)(?: of)?(?: (?:the|my|these|those))?(?: (?<which>[a-z]{2,20}))?(?: (?<noun>files?|ones?))? (?:in|from|on|inside) ${PLACE}$`, 'iu');
const THESE = /\b(?:for|to|on|with|of)\s+(?:all (?:of )?)?(?:these|those|them|the selected|the marked)(?: (?<n>\d+|two|three|four|five|six|seven|eight|nine|ten))?(?: (?<which>[a-z]{2,20}))?$/i;
const THIS = /\b(?:for|to|on|with|of)?\s*\b(?:this|that)(?: (?:one|file|picture|photo|image|document|pdf|scan))$|\b(?:for|to|on|with|of) (?:this|that|it)$/i;
const ROWS = /\b(?:for|with|from)\s+(?:all|every|each)(?: (?:the|of the|single))?\s*(?:rows?|lines?|entr(?:y|ies)|customers?|people|persons?|names?)\s+(?:in|of|from|on)\s+(?:the |my )?(?<list>.+?)$/i;
const RANGE = /\brows? (?<a>\d{1,4})(?:\s*(?:to|-|–|through|until)\s*(?<b>\d{1,4}))?\s+(?:in|of|from)\s+(?:the |my )?(?<list>.+?)$/i;
const SCALE = [
  [/\b(?:twice|double|two times|2x|2 times) (?:as (?:large|big|wide|high)|the size|as many pixels)\b|\b(?:at )?double (?:the )?size\b|\btwice the size\b/i, 2], [/\b(?:three times|triple|3x) (?:as (?:large|big)|the size)\b/i, 3],
  [/\b(?:half (?:as (?:large|big)|the size|size)|at half (?:the )?size)\b/i, 0.5], [/\ba quarter (?:of )?the size\b/i, 0.25],
];
const PERCENT = /\b(?:at|to|with) (\d{1,3}) ?(?:%|percent)(?: (?:of )?(?:the |its )?size)?\b/i, PIXELS = /\b(?:at|to|in|with|as) (\d{2,5}) ?(?:x|by|×) ?(\d{2,5})(?: ?(?:px|pixels))?\b/i;
const AS = /\b(?:as|in|to|into|with)(?: an?| the)?(?: format)?\s+\.?(png|jpe?g|webp|gif|bmp|tiff?|pdf|docx?|xlsx?|csv|txt)(?: (?:file|picture|format)s?)?\b/i;
const SHOWN = /[,\s]*\b(?:(?:just |exactly )?(?:like|as|the way|how) i(?:['’]ve| have)? (?:showed|shown|taught)(?: you)?|(?:the )?same way(?: as (?:before|last time))?|as (?:before|last time|usual))\b[,\s]*/i;
const AGAIN = /^(?:(?:please |now |and |then |ok(?:ay)?[, ]+)*)(?:(?:do|run|make|repeat) )?(?:(?:the|that|it) )?(?:same(?: (?:thing|again|one|job|skill))?|that again|it again|again|once more|another one|one more)(?=\s|$|,)/i;
const THING = /^(?:please |now |and |then |ok(?:ay)?[, ]+)*(?:do|run) (?:the|that|your) (?:thing|job|trick|skill|stuff|routine) (?:with|for|about) (?:the |my )?(?<what>[\p{L}\p{N} -]{2,40}?)(?=\s+(?:for|with|to|on|in|as)\b|$)/iu;
// "The invoice thing"
const THING2 = /^(?:please |now |and |then |ok(?:ay)?[, ]+)*(?:do|run) (?:the|that|my) (?<what>[\p{L}\p{N} -]{2,40}?) (?:thing|job|trick|stuff|routine)(?=\s|$)/iu;
const WIDE = /(?:\b(?:at|with)\s+)?\b(\d{2,5}) ?(?:px |pixels )?(wide|high|tall)\b/i;
// What is left of "do it like I showed you": no word that says which one, so it is the one from a moment ago.
const POINTS = /^(?:(?:please|now|and|can you|could you|do|run|make|just|it|that|this|one)\s*)*(?=$|(?:for|with|to|on) )/i;
const NUMBER = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

const kindOf = (w) => KIND.find(([re]) => re.test(w || ''))?.[1] || '';

/** Takes what a sentence says about how many, how large and as what out of it. @returns { rest, list, scale, size, as } */
function aside(text) {
  let rest = text;
  const out = {}, take = (re) => { const m = re.exec(rest); if (m) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`; return m; };
  for (const [re, n] of SCALE) if (take(re)) { out.scale = n; break; }
  let m;
  if (!out.scale && (m = take(PIXELS))) out.size = [Number(m[1]), Number(m[2])];
  else if (!out.scale && (m = take(PERCENT))) out.scale = Number(m[1]) / 100;
  if (!out.scale && !out.size && (m = take(WIDE))) out.size = /wide/i.test(m[2]) ? [Number(m[1]), 0] : [0, Number(m[1])];
  if ((m = take(AS))) out.as = m[1].toLowerCase();
  if (take(SHOWN)) out.shown = true;
  rest = tidy(rest);
  if ((m = RANGE.exec(rest))) out.list = { rows: name(m.groups.list), from: Number(m.groups.a), to: Number(m.groups.b || m.groups.a) };
  else if ((m = ROWS.exec(rest)) && !/^(?:downloads|desktop|documents|pictures)$/i.test(m.groups.list)) out.list = { rows: name(m.groups.list) };
  else if ((m = MANY.exec(rest))) {
    const w = m.groups.which || '', file = /^files?$/i.test(w) || /^files?$/i.test(m.groups.noun || '');
    if (file || kindOf(w) || /^(?:one|ones)$/i.test(m.groups.noun || '') || !w) out.list = { folder: name(m.groups.place).replace(/^folder | folder$/gi, ''), kind: kindOf(w) };
    else m = null;
  } else if ((m = THESE.exec(rest))) out.list = { selected: true, kind: kindOf(m.groups.which), most: NUMBER[m.groups.n?.toLowerCase()] || Number(m.groups.n) || 0 };
  else if ((m = THIS.exec(rest))) out.list = { selected: true, one: true };
  if (m && out.list) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
  return { ...out, rest: tidy(rest) };
}
const tidy = (s) => s.replace(/\s+/g, ' ').replace(/(?:[\s,]+(?:but|and|only|just|please|also))+[\s,]*$/i, '').replace(/\s+(?:but|and)(?:\s+(?:and|but))+\s+/gi, ' and ').replace(/^[\s,]+|[\s,]+$/g, '').trim();
const name = (s) => s.replace(/^["“]|["”]$/g, '').trim();

const words = (s) => new Set(keyOf(s).split(' ').filter((w) => w.length > 2));
/** The one skill whose name, or what it does, has these words. */
function about(text, skills, { goal = false } = {}) {
  const said = words(text);
  if (!said.size) return null;
  const hits = skills.map((s) => {
    const own = new Set([s.name, ...s.wordings, ...(goal && s.master ? s.master.stages.map((x) => x.name.replace(/\[[^\]]*\]/g, '')) : [])].flatMap((n) => [...words(n)]));
    return { s, n: [...said].filter((w) => own.has(w) || [...own].some((o) => o.length > 3 && w.length > 3 && (o.startsWith(w) || w.startsWith(o)))).length / said.size };
  }).filter((h) => h.n >= 0.5).sort((a, b) => b.n - a.n);
  return hits[0] && hits[0].n > (hits[1]?.n || 0) ? hits[0].s : null;
}

/**
 * Whether a sentence asks for a skill in one of these ways.
 * @param latest the skill that was taught or done last, if that is not long ago  @param was the values it had then
 * @returns { skill, values, list, scale, size, as } or null
 */
function read(text, skills, { now, monthFirst, latest = null, was = {} } = {}) {
  const known = { now, monthFirst }, s = straight(text.replace(/^(?:hey |ok(?:ay)? )?bob\b[,!. ]*/i, ''));
  if (!skills.length || s.length > 300) return null;
  const a = aside(s), extra = a.list || a.scale || a.size || a.as || a.shown;
  const give = (skill, values) => (values && fits(skill, a) ? { skill, values, list: a.list || null, scale: a.scale || 0, size: a.size || null, as: a.as || '' } : null);
  if (extra) {
    const hit = wanted(a.rest, skills, known) || (/\s/.test(a.rest) ? null : wanted(`do my ${a.rest}`, skills, known));
    if (hit) return give(hit.skill, hit.values);
  }
  const thing = THING.exec(a.rest) || THING2.exec(a.rest);
  if (thing) {
    const skill = about(thing.groups.what, skills, { goal: true });
    if (skill) return give(skill, assign(a.rest.slice(thing[0].length).trim(), skill.params, known));
  }
  const again = AGAIN.exec(a.rest);
  if (again && latest) {
    const rest = a.rest.slice(again[0].length).replace(/^[,\s]*(?:but|and|only|just|this time)(?:\s+this time)?\b/i, '').trim(), named = rest && wanted(rest, skills, known);
    if (named) return give(named.skill, named.values);
    // "The same for March": what is not said stays as it was the last time.
    if (rest || extra || /\bsame\b/i.test(again[0])) {
      const values = assign(rest, latest.params.map((p) => ({ ...p, ask: p.ask || p.kind === 'date' })), known);
      if (values && (extra || Object.keys(values).length || !rest)) return give(latest, { ...(a.list ? without(was, latest) : was), ...values });
    }
  }
  if (a.shown || (a.list && (a.as || a.scale || a.size))) {
    const what = a.rest.replace(/^(?:(?:please|now|and|can you|could you|would you|do|run|make|my|the|just) )+/i, ''), skill = about(what, skills, { goal: true });
    if (skill) return give(skill, {});
    const left = a.shown && latest && POINTS.exec(a.rest);
    if (left) return give(latest, assign(a.rest.slice(left[0].length).trim(), latest.params, known));
  }
  return null;
}
const without = (was, skill) => Object.fromEntries(Object.entries(was).filter(([k]) => { const p = skill.params.find((x) => x.key === k); return p && !p.source && !p.of; }));

/** Whether a skill can take what was asked of it: a list needs something that differs, a format one that is chosen. */
function fits(skill, a) {
  if (a.list && !a.list.rows && !skill.params.some((p) => p.source || p.kind === 'file')) return false;
  if (a.list?.rows && !skill.params.length) return false;
  if (a.as && !formatOf(skill)) return false;
  if ((a.scale || a.size) && !sizesOf(skill).length && !makes(skill)) return false;
  return true;
}
const formatOf = (skill) => skill.params.find((p) => p.kind === 'choice' && endingIn(p.value || '')) || skill.params.find((p) => extOf(p.value || '') && !p.source) || null;
const makes = (skill) => !!skill.master?.whole?.lines.some((l) => /^make .+\.(?:png|jpe?g|webp|\{[a-z0-9_]+\})(?: \|.*)?$|^make .+=> [^|]*\}/i.test(l));
const sizesOf = (skill) => skill.params.filter((p) => /\b(?:width|height|size|breite|höhe|scale|largeur|hauteur|wide|high)\b/i.test(p.label) && /^\d+(?:[.,]\d+)?\s*(?:%|px)?$/.test(p.value || ''));

/** Puts "as PNG" and "twice as large" into the values. */
function apply(skill, values, { as, scale, size }) {
  const out = { ...values };
  if (as) {
    const p = formatOf(skill), v = out[p.key] ?? p.value;
    if (p.kind === 'choice') out[p.key] = (p.options || []).find((o) => sameKind(endingIn(o), as)) || (p.value === p.value.toUpperCase() ? as.toUpperCase() : p.value === p.value.toLowerCase() ? as : as.toUpperCase());
    else if (!sameKind(extOf(v), as)) out[p.key] = `${v.slice(0, -extOf(v).length)}${as}`;
  }
  const sizes = sizesOf(skill);
  if (scale) for (const p of sizes) { const v = String(out[p.key] ?? p.value), n = parseFloat(v.replace(',', '.')); out[p.key] = v.replace(/^\d+(?:[.,]\d+)?/, String(Math.round(n * scale))); }
  if (size) for (const p of sizes) { const n = size[/height|höhe|hauteur|high/i.test(p.label) ? 1 : 0]; if (n) out[p.key] = String(n); }
  return out;
}

// --- changed by voice ------------------------------------------------------------------------------------------------
const ORD = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5, seventh: 6, last: -1, final: -1 };
const IN = '(?:\\s+(?:in|of|for|from|with)\\s+(?:the |my )?(?<skill>.+?))?';
const STEP = '(?:the )?(?:(?<ord>first|second|third|fourth|fifth|sixth|seventh|last|final) (?:step|stage|part)|(?:step|stage|part) (?:number )?(?<num>\\d+)|(?:step|stage|part) (?:with|where|called|that) (?<words>.+?))';
const CHANGE = [
  ['skip', new RegExp(`^(?:please |from now on,? |always )*(?:skip|leave out|drop|don['’]?t do|ignore) ${STEP}${IN}(?: from now on| every time| always)?$`, 'iu')],
  ['back', new RegExp(`^(?:please )?(?:do|put back|don['’]?t skip|stop skipping|bring back) ${STEP}(?: again)?${IN}(?: again)?$`, 'iu')],
  ['stop', new RegExp(`^(?:please )?(?:always )?ask (?:me )?(?:first )?before ${STEP}${IN}$`, 'iu')],
  ['ask', /^(?:please )?(?:from now on,? )?(?:always |every time )?ask (?:me )?(?:for|about|what) (?:the )?(?<label>.+?)(?: every time| each time| always| from now on)?(?:\s+(?:in|for|with) (?:the |my )(?<skill>.+?))?$/iu],
  ['quiet', /^(?:please )?(?:don['’]?t|do not|never|stop) ask(?:ing)? (?:me )?(?:for|about) (?:the )?(?<label>.+?)(?: any ?more| again| every time| each time)?(?:\s+(?:in|for|with) (?:the |my )(?<skill>.+?))?$/iu],
  ['use', /^(?:please )?(?:from now on,? |always )+(?:use|take|write|put|make it) (?<value>.+?) (?:for|as|in) (?:the )?(?<label>.+?)(?: from now on)?(?:\s+(?:in|with) (?:the |my )(?<skill>.+?))?$/iu],
];
const SHOW = /^(?:(?:please )?(?:let me|i(?:['’]ll| will| want to| would like to|['’]d like to| can)) )?(?:show|teach) you (?:(?:the |my )?(?<skill>.+?) )?(?:again|once more|a second time|better)$|^(?:please )?watch me (?:do )?(?:(?:the |my )?(?<skill2>.+?) )?(?:again|once more|a second time)$/iu;

/** @returns { what, skill, stage | param, value } or { again: skill }, or null. Only about a skill that is named, or the one that was there a moment ago. */
function change(text, skills, latest) {
  const plain = straight(text), s = (/^(?:please )?(?:use|take|write|put) .*from now on\b/i.test(plain) ? `always ${plain.replace(/\s*\bfrom now on\b/i, '')}` : plain).replace(/[,\s]+(?:from now on|every (?:single )?time|each time)$/i, '');
  const of = (said) => (said ? skills.find((k) => [k.name, ...k.wordings].some((n) => keyOf(n) === keyOf(said))) || about(said, skills) : latest);
  const show = SHOW.exec(s);
  if (show) { const said = show.groups.skill || show.groups.skill2 || ''; const skill = /^(?:it|this|that|how|how it['’]s done)?$/i.test(said) ? latest : of(said); return skill ? { again: true, skill } : null; }
  for (const [what, re] of CHANGE) {
    const m = re.exec(s), g = m?.groups;
    if (!m) continue;
    const skill = of(g.skill) || (what === 'use' && about(g.label, skills));
    if (!skill) continue;
    if (g.label !== undefined) {
      const want = keyOf(g.label), param = skill.params.find((p) => keyOf(p.label) === want) || skill.params.find((p) => keyOf(p.label).split(' ').includes(want) || (want.length > 3 && want.split(' ').includes(keyOf(p.label))));
      if (param) return { what, skill, param, value: g.value };
      // "Always use PNG for the web export"
      const own = what === 'use' && endingIn(g.value || '') && about(g.label, skills), chosen = own && formatOf(own);
      if (chosen?.kind === 'choice') return { what, skill: own, param: chosen, value: apply(own, {}, { as: endingIn(g.value) })[chosen.key] };
      continue;
    }
    const stages = skill.master?.stages;
    if (!stages) continue;
    const i = g.ord ? ORD[g.ord.toLowerCase()] : g.num ? Number(g.num) - 1 : stages.findIndex((x) => x.name.toLowerCase().includes(g.words.toLowerCase().replace(/^(?:the|you|i|he) /, '')));
    const stage = i === -1 && g.ord ? stages.at(-1) : stages[i];
    if (stage) return { what, skill, stage, always: /\b(?:always|from now on|every time)\b/i.test(s) };
  }
  return null;
}

/** "… but skip the last step" and "… without the last step" at the end of a wish. @returns { rest, stage(skill) } */
function once(text) {
  const m = new RegExp(`[,\\s]+(?:but |and )?(?:skip|without|leave out|not) ${STEP}$`, 'iu').exec(text);
  if (!m) return { rest: text, stage: null };
  const g = m.groups;
  return { rest: text.slice(0, m.index).trim(), stage: (skill) => { const st = skill.master?.stages || []; return g.ord ? (ORD[g.ord.toLowerCase()] === -1 ? st.at(-1) : st[ORD[g.ord.toLowerCase()]]) : g.num ? st[Number(g.num) - 1] : st.find((x) => x.name.toLowerCase().includes(g.words.toLowerCase())); } };
}

/** "Do my invoice for Miller and then my report": several, one after the other. @returns the parts, or null */
function several(text, skills, known) {
  const parts = straight(text).split(/\s*(?:,\s*)?\b(?:and then|then|and after that|after that)\b[,\s]*|\s*;\s*/i).filter(Boolean);
  if (parts.length < 2 || parts.length > 6) return null;
  const took = parts.map((p) => read(p, skills, known) || wanted(p, skills, known));
  return took.every(Boolean) ? parts : null;
}

module.exports = { read, aside, apply, change, once, several, about, KINDS, sizesOf, formatOf };
