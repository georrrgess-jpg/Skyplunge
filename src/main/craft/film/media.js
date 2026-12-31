'use strict';
// Which films, recordings, pictures and songs a wish is about: a path or a name that was said, the newest ones, all in a folder,
// or those that are selected or open. What nobody can tell is asked for in words that they can answer.
const fs = require('fs');
const path = require('path');
const { inside, natural } = require('../../undo/pick');

const VIDEO = /\.(?:mp4|mov|m4v|mkv|webm|avi|wmv|mts|m2ts|mpe?g|3gp|flv|mxf|ts)$/i;
const SOUND = /\.(?:wav|mp3|m4a|aac|flac|ogg|opus|wma|aiff?|amr)$/i;
const IMAGE = /\.(?:png|jpe?g|webp|bmp)$/i;
const ALL = new RegExp([VIDEO, SOUND, IMAGE].map((r) => r.source).join('|'), 'i');
const kindOf = (file) => (VIDEO.test(file) ? 'video' : SOUND.test(file) ? 'audio' : IMAGE.test(file) ? 'image' : '');

const ENDS = '(?:mp4|mov|m4v|mkv|webm|avi|wmv|mts|m2ts|mpe?g|3gp|wav|mp3|m4a|aac|flac|ogg|opus|wma|aiff?|png|jpe?g|webp|bmp|cube)';
const PATHS = new RegExp(`(?:[a-z]:[\\\\/]|(?<![\\w.])/|~[\\\\/])[^"“”<>|*?\\n]*?\\.${ENDS}\\b`, 'gi');
const NAMES = new RegExp(`[\\p{L}\\p{N}][\\p{L}\\p{N} _().,'&+-]*?\\.${ENDS}\\b`, 'giu');
const FILM = '(?:videos?|clips?|films?|movies?|footage|recordings?|shots?|vlogs?|screen ?recordings?)', AUDIO = '(?:recordings?|voice (?:memos?|notes?|recordings?|messages?)|audio(?: files?| recordings?)?|sounds?|podcasts?|interviews?|episodes?|songs?|tracks?|mp3s?|wavs?|lectures?)';
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, few: 4 };
const LATEST = new RegExp(`\\b(?:latest|newest|last|most recent)(?: (\\d+|${Object.keys(NUMBER).join('|')}))? (?:(?:phone|gopro|drone|obs|zoom|screen|holiday|vacation|downloaded) )?(${FILM}|${AUDIO}|downloads?|files?|pictures?|photos?)\\b`, 'i');
const FOLDER = new RegExp(`\\b(?:in|from|inside|on)(?: (?:the|my))? (?:folder (?:called |named )?["“]?([\\w -]{2,60}?)["”]?(?=$|[,.!?]| (?:and|into|to|with|for|as)\\b)|["“]?([\\p{L}\\p{N}][\\p{L}\\p{N} _-]{1,60}?)["”]? folder\\b|(desktop|documents|downloads|pictures|videos|music)\\b)`, 'iu');
const THEIRS = new RegExp(`\\b(?:this|these|my|our|the (?:open|selected)) (?:[\\p{L}\\p{N}'-]+ ){0,2}(?:${FILM}|${AUDIO})\\b`, 'iu');
const HERE = /\b(?:in|from) (?:this|the open|the current) folder\b/i;
const no = (message) => Object.assign(new Error(message), { said: true, which: true });

async function list(dir, ext) { return (await inside(dir).catch(() => [])).filter((f) => !f.dir && ext.test(f.name) && !/\.(?:crdownload|part|tmp|partial)$/i.test(f.name)); }
const there = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

/**
 * @param o { request, found: see ../../toolkit/found.js, or null, kind: 'film' | 'audio', most, brought: files that other jobs have made for it }
 * @returns [paths], in the order they were named, or by name when they come from a folder; then what was brought
 */
async function pick({ brought = [], ...o }) {
  const film = o.kind !== 'audio', mine = brought.filter((f) => (film ? ALL : SOUND).test(f) && there(f)).map((f) => path.resolve(f)), enough = mine.some((f) => !film || VIDEO.test(f) || IMAGE.test(f));
  // With that at hand, what happens to be selected or open is meant only if they say so. A beat alone still needs its clips.
  const found = await named({ ...o, guess: !enough || THEIRS.test(o.request) }).catch((e) => { if (enough) return []; throw e; });
  return [...new Set([...found, ...mine])].slice(0, o.most || 40);
}
async function named({ request, found = null, kind = 'film', most = 40, guess = true }) {
  const text = String(request), out = [], add = (f) => { const p = path.resolve(f); if (!out.includes(p) && there(p)) out.push(p); }, missing = [];
  const main = kind === 'film' ? VIDEO : new RegExp(`${SOUND.source}|${VIDEO.source}`, 'i');
  const home = (p) => (/^~[\\/]/.test(p) ? path.join(require('os').homedir(), p.slice(2)) : p);
  let rest = text;
  for (const m of text.match(PATHS) || []) { there(home(m)) ? add(home(m)) : missing.push(path.basename(m)); rest = rest.replace(m, ' '); }
  const called = async (name) => { const hit = found?.files && (await found.files.find(name, { also: ALL })).filter((h) => ALL.test(h.file)); return hit?.find((h) => main.test(h.file) && h.score >= 2)?.file || hit?.[0]?.file || ''; };
  // “holiday 1.mp4”: the words before a name belong to the sentence, so the longest name that exists counts.
  for (const m of rest.match(NAMES) || []) {
    const words = m.split(/\s+/);
    let file = '';
    for (let i = 0; i < words.length && !file; i++) {
      const name = words.slice(i).join(' ').replace(/^["“(]+/, '');
      file = found?.files ? (await found.files.find(name, { also: ALL })).find((h) => h.score === 3 && path.basename(h.file).toLowerCase() === name.toLowerCase())?.file || '' : '';
    }
    file ? add(file) : missing.push(words.at(-1));
    rest = rest.replace(m, ' ');
  }
  for (const [, m] of rest.matchAll(/["“]([^"”]{2,80})["”]/g)) { const file = await called(m); if (file) add(file); }
  const both = (re) => (kind === 'film' && /song|music|track|mp3/i.test(re) ? SOUND : kind === 'film' && /photo|picture/i.test(re) ? IMAGE : /downloads?|files?/i.test(re) ? new RegExp(`${main.source}|${SOUND.source}`, 'i') : main);
  if (found) {
    const known = found.where?.known?.() || {}, folder = HERE.test(rest) ? 'here' : FOLDER.exec(rest)?.slice(1).find(Boolean) ?.replace(/^.*\b(?:in|from|inside|on|of) (?:(?:the|my|our|this) )?/i, '') || '', last = LATEST.exec(rest);
    const dir = folder ? await Promise.resolve(found.folderFor(folder.toLowerCase())).catch(() => '') : '';
    if (last) {
      const ext = both(last[2]), n = Number(last[1]) || NUMBER[String(last[1]).toLowerCase()] || (/s$/i.test(last[2]) ? 5 : 1), dirs = dir ? [dir] : [...new Set([known.videos, known.downloads, known.desktop, known.music, known.documents, known.pictures, ...['Captures', 'Screen Recordings', 'Sound Recordings', 'OBS'].flatMap((d) => [known.videos, known.music, known.documents].map((k) => k && path.join(k, d)))].filter(Boolean))];
      const all = (await Promise.all(dirs.map((d) => list(d, ext)))).flat();
      all.sort((a, b) => b.time - a.time).slice(0, n).map((f) => f.file).sort(n > 1 ? natural : undefined).forEach(add);
    } else if (dir) {
      const all = (await list(dir, kind === 'film' ? ALL : main)).map((f) => f.file).sort(natural);
      // Pictures of a folder belong to it only if there is nothing to see otherwise, or if they were asked for.
      const seen = kind === 'film' && all.some((f) => VIDEO.test(f)) && !/\b(?:photos?|pictures?|images?)\b/i.test(rest) ? all.filter((f) => !IMAGE.test(f)) : all;
      seen.slice(0, most).forEach(add);
    }
    if (!out.some((f) => main.test(f) || (kind === 'film' && IMAGE.test(f)))) {
      const fits = (f) => (kind === 'film' ? ALL : main).test(f), made = guess && found.last?.();
      const rows = guess ? await Promise.resolve(found.selected()).catch(() => []) : [], w = guess && found.front?.(), mine = rows.filter((r) => r.id === String(w?.id));
      for (const r of [...mine, ...rows.filter((x) => !mine.includes(x))]) { const files = (r.files || []).filter(fits); if (files.length) { files.sort(natural).slice(0, most).forEach(add); break; } }
      if (!out.some((f) => main.test(f) || IMAGE.test(f))) { const open = w && !/^explorer$/i.test(w.exe || '') ? await Promise.resolve(found.shown(w)).catch(() => '') : ''; if (open && fits(open)) add(open); }
      if (!out.some((f) => main.test(f) || IMAGE.test(f)) && /\b(?:it|this|that|these|them)\b/i.test(rest)) made?.files?.filter(fits).forEach(add);
      // “The interview”, “my beach clips”: a name in plain words, only if it is surely one.
      if (!out.some((f) => main.test(f) || IMAGE.test(f))) for (const m of rest.matchAll(new RegExp(`\\b(?:the|my|our|called|named) ((?:[\\p{L}\\p{N}'-]+ ){0,3}?[\\p{L}\\p{N}'-]+)(?= (?:${FILM}|${AUDIO})\\b|$|[,.!?])`, 'giu'))) { const f = await named(m[1]); if (f && main.test(f)) add(f); }
    }
  }
  if (missing.length && !out.some((f) => main.test(f) || IMAGE.test(f))) throw no(`I can’t find “${missing[0]}”.`);
  if (!out.some((f) => main.test(f) || (kind === 'film' && IMAGE.test(f)))) throw no(kind === 'film' ? 'I can’t tell which clips you mean. Select them in File Explorer, or tell me the name of their folder.' : 'I can’t tell which recording you mean. Select it in File Explorer, or tell me its name.');
  return out.slice(0, most);
}

/** Whether he can't tell which one they mean, before anything is promised. */
const lacks = async (kind, { request, files }) => (await pick({ request, found: files, kind }).then(() => '', (e) => { if (e.which) return { kind, line: /^I can’t find/.test(e.message) ? `${e.message} Which file is it?` : '' }; throw e; }));

module.exports = { pick, lacks, kindOf, VIDEO, SOUND, IMAGE, ALL };
