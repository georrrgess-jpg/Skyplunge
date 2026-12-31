'use strict';
// What is missing before something can be made, and what the user may answer to that. Only words and files, without Bob:
// the part ../parts/lacking.js asks the question. A tool says what it needs with two things of its own:
//   without: (text) => [{ label, say } or { label, tool, text }]   what he can do while the program is not here
//   needs: async ({ ctx, request, files }) => '' or 'audio' | 'film' | 'photo' | 'notes', or { kind, line: his own question }: a file that he cannot tell
const fs = require('fs');
const path = require('path');

const FILES = {
  audio: { one: 'recording', many: true, ext: ['wav', 'mp3', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'wma', 'aif', 'aiff', 'mp4', 'mov', 'mkv', 'webm'], best: /\.(?:wav|mp3|m4a|aac|flac|ogg|opus|wma|aiff?)$/i, in: ['music', 'downloads', 'desktop', 'documents'], under: ['Sound Recordings', 'Recordings'] },
  film: { one: 'clip', many: true, ext: ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'wmv', 'mts'], in: ['videos', 'downloads', 'desktop'], under: ['Captures', 'Screen Recordings', 'OBS'] },
  photo: { one: 'photo', many: true, ext: ['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'bmp', 'heic'], in: ['pictures', 'downloads', 'desktop'], under: ['Camera Roll', 'Screenshots'] },
  notes: { one: 'file', ext: ['pdf', 'docx', 'pptx', 'txt', 'md'], in: ['documents', 'downloads', 'desktop'], under: [] },
  any: { one: 'file', ext: ['pdf', 'docx', 'pptx', 'txt', 'md', 'jpg', 'jpeg', 'png', 'webp', 'xlsx', 'csv'], in: ['documents', 'downloads', 'desktop', 'pictures'], under: [] },
};
const KIND = { audio: 'audio', film: 'film', photo: 'photo', picture: 'photo', design: 'photo', text: 'notes', slides: 'notes', sheet: 'any' };
const kindFor = (k) => KIND[k] || 'any';
const PART = /\.(?:crdownload|part|tmp|partial)$/i;
const endsAs = (kind) => new RegExp(`\\.(?:${FILES[kind].ext.join('|')})$`, 'i');
const suits = (file, kind) => endsAs(kind).test(file);

/** The newest file that would do, from the folders where such files land. Only names and times are read. @returns a path or '' */
async function newest(kind, known = {}) {
  const f = FILES[kind], ext = f.best || endsAs(kind), dirs = new Set(f.in.map((k) => known[k]).filter(Boolean).flatMap((d) => [d, ...f.under.map((u) => path.join(d, u))]));
  let best = null;
  await Promise.all([...dirs].map(async (dir) => {
    const names = (await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile() && !e.name.startsWith('.') && ext.test(e.name) && !PART.test(e.name)).slice(0, 2000);
    for (const e of names) {
      const file = path.join(dir, e.name), s = await fs.promises.stat(file).catch(() => null);
      if (s?.size && (!best || s.mtimeMs > best.at)) best = { file, at: s.mtimeMs };
    }
  }));
  return best?.file || '';
}

/** The wish with the files in it, so that it can go on, and be tried again, without another question. */
const withFiles = (text, files) => `${String(text).trim().replace(/[.!?:\s]+$/, '')}: ${files.map((f) => `“${f}”`).join(', ')}`;

const HEAD = /^(?:(?:please|now|ok(?:ay)?|and|also|then|hey|bob|(?:can|could|would) you),? )*(?:i (?:want|need|would like|'d like) |(?:3D[- ]?print|make|create|build|design|model|sculpt|render|draw|animate|generate|do|show)(?: me| us)? )?/i;
/** "Make me a 3D model of a fox in Blender" => "a fox" */
function subject(text) {
  const s = String(text).replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/,? (?:in|with|using) blender\b/i, '').replace(/ (?:in 3D|please|for me)$/i, '').replace(HEAD, '').replace(/^(?:an? |the )?(?:simple |small |detailed )?(?:3D )?(?:models?|renders?|renderings?|animations?|scenes?|figures?|sculptures?) of /i, '').replace(/\b(?:3D|blender|low-poly) ?/gi, '').replace(/ (?:model|render|rendering|animation)$/i, '').split(/,| and (?:then )?(?:make|put|add|animate|render|export|save)\b/i)[0].trim();
  return s.length > 1 && s.length < 80 ? (/^(?:an?|the|my|our|some|two|three|\d+) /i.test(s) ? s.replace(/^an? (?=([\p{L}]))/iu, (_a, c) => (/[aeiou]/i.test(c) ? 'an ' : 'a ')) : `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`) : '';
}
// His own workshop makes parts out of plain shapes. What lives, moves or is only to be looked at is not one.
const NO_PART = /\b(?:animat\w*|render\w*|scenes?|rig(?:ged)?|walk\w*|characters?|games?|videos?|turntable|landscapes?|rooms?|interiors?|cit(?:y|ies)|forest|animals?|fox(?:es)?|cats?|dogs?|horses?|birds?|fish|dragons?|dinosaurs?|bears?|rabbits?|lions?|people|persons?|man|woman|faces?|heads?|hands?|flowers?|trees?|plants?|monsters?)\b/i, TO_PRINT = /\b(?:3D[- ]?print\w*|to print|printable|printed|stl|3mf|laser)\b/i;
const asPart = (text) => TO_PRINT.test(text) || !NO_PART.test(text);

const HOW = String.raw`(?:(?:ok(?:ay)?|yes|yeah|yep|sure|please|then|well|bob|no),? )*`;
const say = (s) => String(s).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '');
const NO = /^(?:no|nope|no thanks?(?: you)?|never ?mind|forget it|leave it|neither|none|cancel|not now|skip it)$/i;
const YES = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|go ahead|do (?:it|that)|sounds good|why not|that one|the first(?: one)?|(?:yes|sure|ok(?:ay)?)[, ]+(?:please|do (?:it|that)|go ahead|that one|that's (?:it|the one)))(?: please)?$/i;
const SECOND = /^(?:(?:the )?(?:second|other)(?: one)?|(?:the )?last one)$/i;

/** @param acts [{ label, words: RegExp }]  @returns the number of the answer, 'no', 'here' (it is installed now) or null */
function answered(text, acts, name = '') {
  const s = say(text);
  if (NO.test(s)) return 'no';
  const n = name.replace(/[^\w ]/g, ''), it = `(?:it|that|${n})`;
  if (n && new RegExp(`^${HOW}(?:(?:i(?:'ve| have)?|we(?:'ve| have)?) (?:just |now |already )?(?:installed|got|downloaded and installed|have) ${it}|${it}(?:'s| is| has been)? (?:just |now |already )?(?:installed|there|here|on (?:this|my|the) pc|on here|ready)|(?:look|check|try|search)(?: for ${it})? again|installed|done installing)(?: now| already| by now| again)*(?:,? (?:look|try|check) again)?$`, 'i').test(s)) return 'here';
  const at = acts.findIndex((a) => a.words?.test(s));
  if (at >= 0) return at;
  if (YES.test(s) && acts.length) return 0;
  return SECOND.test(s) && acts.length > 1 ? 1 : null;
}

module.exports = { FILES, kindFor, suits, newest, withFiles, subject, asPart, answered };
