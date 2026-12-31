'use strict';
// What belongs to a beat besides making it (see ../craft/tools/music.js): taking it on into the user's own music program, and
// telling them the tempo, key and chords of a recording, or what is in a MIDI file.
//
//   "put it into FL Studio", "open the beat in Reaper"     “what key is loop.wav in”, “explain song.mid”
const { late } = require('../late');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { voice } = require('../daily/common');
const tool = require('../craft/tools/music');
const { study, fileIn } = late(() => require('../craft/music/study'));
const { readyFiles, checkProject, media, inView } = late(() => require('../craft/music/programs/check'));
const { foldersOf } = late(() => require('../craft/music/programs/flstudio'));
const { plain, wants } = require('../craft/music/wishes');

const INTO = [
  { key: 'fl', name: 'FL Studio', said: /\b(?:fl|f\.l\.|fruity) ?(?:studio|loops)\b/ },
  { key: 'live', name: 'Ableton Live', said: /\bable ?ton\b|\babelton\b/ },
  { key: 'bandlab', name: 'BandLab', said: /\bband ?lab\b/ },
  { key: 'project', ext: '.rpp', name: 'REAPER', said: /\breaper\b/ },
  { key: 'project', ext: '.mmp', name: 'LMMS', said: /\blmms\b/ },
  { key: 'project', ext: '.dawproject', name: 'Studio One', said: /\bstudio one\b|\bfender studio\b/ },
  { key: 'project', ext: '.dawproject', name: 'Bitwig', said: /\bbitwig\b/ },
  { key: 'project', ext: '.dawproject', name: 'Cubase', said: /\bcubase\b/ },
];
const BRING = /^(?:open|put|bring|send|take|import|load|move|drop|get|show|transfer|continue|go on)\b/;
const CLEAN = /^(?:clean up|tidy up|clear out|delete|remove|get rid of|throw away) (?:all |all of )?(?:the |my )?(?:old|older|earlier|previous) (?:versions?|stems|tracks) of\b/;
const THIS = /\b(?:it|this|that|them|the (?:beat|song|track|music|loop|stems|midi|project|melody|notes|piece))\b/;
const ASKS = /^(?:what|which|how|tell me|find(?: out)?|detect|analy[sz]e|explain|read|check|listen to|look at|describe)\b/;
const ABOUT = /\b(?:key|tempo|bpm|chords?|notes|scale|fast|in (?:this|that|the|my)|explain|analy[sz]e|describe|listen|read|look)\b/;
/** What is to be listened to, but nobody says where it is. */
const HEARD = /\b(?:humming|whistling|beat ?boxing|hummed|(?:this|that|the|my) (?:wav|midi|audio|recording|loop|voice memo)(?: file)?)\b/;
const MINE_MS = 7 * 864e5; // a beat of last week is still “the beat”

module.exports = (ctx) => {
  const { talk, agent } = ctx, documents = () => ctx.app.getPath('documents');
  const last = () => { const p = ctx.parts.craft?.list().find((x) => x.tool === 'music'); return p && Date.now() - p.at < MINE_MS ? p : null; };
  const open = (file) => (ctx.files?.open ? ctx.files.open(file) : ctx.shell.openPath(file));
  /** A name or a path that was said, as a file that is there. */
  tool.own.find = async (name) => {
    if (path.isAbsolute(name)) return fs.existsSync(name) ? name : '';
    const hits = (await ctx.files?.find?.(name, { also: /\.(?:wav|wave|midi?|mp3|m4a|aac|ogg|flac|aiff?|wma|opus)$/i }).catch(() => [])) || [], same = (h) => path.basename(h.file).toLowerCase() === name.toLowerCase();
    const matches = [...new Set(hits.filter(same).map((h) => h.file))];
    if (matches.length > 1) throw new Error('I found more than one “' + name + '”. Say its full path so I use the right one.');
    return matches[0] || '';
  };

  const of = (p, ext) => {
    const files = readyFiles(p, ext);
    if (files.length > 1) throw new Error('There is more than one matching file. Choose a version first.');
    return files[0] || '';
  };
  async function bring(p, to) {
    if (!fs.existsSync(p.folder)) return 'Its folder isn’t where I put it any more.';
    try {
      if (to.key === 'project') {
        const file = of(p, new RegExp('\\' + to.ext + '$', 'i')) || (to.ext === '.dawproject' && await asDaw(p));
        if (!file) return `I couldn’t identify a single project for ${to.name}. Check the files for “${p.title}”.`;
        const issue = await checkProject(p, file);
        if (issue) return issue;
        ctx.parts.craft?.use?.(p.id);
        const front = () => agent.input?.front?.();
        const visible = () => inView(front(), to.name, file);
        if (visible()) return `“${path.basename(file)}” is already in view in ${to.name}.`;
        const problem = await open(file);
        if (problem) return `I couldn’t open “${path.basename(file)}” in ${to.name}. ${problem}`;
        // Shell success only means Windows accepted the request. It may
        // start another editor for a shared format like DAWproject.
        for (let i = 0; i < 6 && agent.input?.front; i++) {
          if (visible()) return `I can see “${path.basename(file)}” in ${to.name}.`;
          await new Promise((resolve) => setTimeout(resolve, 120));
        }
        return `I asked Windows to open “${path.basename(file)}”. I can’t confirm it’s in ${to.name} yet. If it doesn’t appear, use File > Open in ${to.name} and choose ${file}.`;
      }
      if (to.key === 'fl') return await intoFL(p);
      const { parts, midi, mix } = media(p);
      const wavs = to.key === 'bandlab' && parts.some(f => !/\.wav$/i.test(f)) ? await asWav(p, parts.length) : '';
      const stems = wavs || (parts.length && (to.key === 'live' || parts.every(f => /\.wav$/i.test(f))) && path.dirname(parts[0]));
      const audio = mix && (to.key === 'live' || /\.wav$/i.test(mix)) && mix;
      if (!stems && !midi.length && !audio) return `There are no usable tracks here for ${to.name}. Restore this version’s stems or MIDI first.`;
      const folder = stems || p.folder, problem = await open(folder);
      if (problem) return `I couldn’t open the folder for ${to.name}. ${problem}`;
      ctx.parts.craft?.use?.(p.id);
      const start = `Set ${to.name} to ${tempoOf(p)}. `;
      if (!stems) return start + (midi.length ? `Import “${path.basename(midi[0])}” from ${path.dirname(midi[0])} as MIDI and assign instruments. I found no usable separate audio tracks.` : `Drag “${path.basename(audio)}” to an audio track. This is the mix only.`);
      if (to.key === 'live') return start + `Use Arrangement View. In “${path.basename(folder)}”, select the ${parts.length} stems and Ctrl-drag them to bar 1. Check that each has its own lane and the starts line up. If a clip drifts, turn Warp off for that clip.`;
      return start + `Choose Import Audio/MIDI in BandLab Studio and select the WAVs in “${path.basename(folder)}”. Check for ${parts.length} separate tracks at bar 1. I haven’t uploaded anything.`;
    } catch (e) { return `I couldn’t finish the handoff to ${to.name}. ${e.message}`; }
  }
  /** A DAWproject holds all stems once more, so it is made only when one of its programs is asked for. @returns the file, or '' */
  async function asDaw(p) {
    const to = path.join(p.folder, `${path.basename(p.folder)}${p.version > 1 ? ` v${p.version}` : ''}.dawproject`), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-daw-'));
    try {
      if (!fs.existsSync(to)) fs.copyFileSync((await tool.make({ source: p.source, title: p.title, options: { ...p.options, give: 'projects dawproject' }, dir })).files.find((f) => f.path.endsWith('.dawproject')).path, to);
      return to;
    } catch (e) { console.error('DAWproject:', e.message); return ''; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  /** The stems are kept as FLAC, which BandLab doesn't take, so they are played once more into WAV files. @returns their folder, or '' */
  async function asWav(p, count) {
    const into = path.join(p.folder, `Stems for BandLab${p.version > 1 ? ` v${p.version}` : ''}`), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-stems-'));
    try {
      const complete = () => readyFiles({ folder: into, files: fs.readdirSync(into).map(name => ({ path: path.join(into, name) })) }, /\.wav$/i).length === count;
      if (fs.existsSync(into)) return complete() ? into : '';
      const made = await tool.make({ source: p.source, title: p.title, options: { ...p.options, give: 'stems', stems: 'wav' }, dir });
      fs.mkdirSync(into);
      for (const f of made.files) fs.copyFileSync(f.path, path.join(into, path.basename(f.path)));
      return complete() ? into : '';
    } catch (e) { console.error('Stems for BandLab:', e.message); return ''; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  /** “Clean up the old versions of my beat”: nothing of a song goes without this order and a yes. */
  async function cleanUp(p) {
    const { craft } = ctx.parts, { spare, kept } = craft.spare(p.id), of = (list) => `version${list.length > 1 ? `s ${list.slice(0, -1).join(', ')} and` : ''} ${list.at(-1)}`, mb = Math.max(1, Math.round(spare.reduce((a, s) => a + s.size, 0) / 1048576));
    const left = kept.length ? ` I’m leaving ${of(kept)}, as another program may be using ${kept.length > 1 ? 'them' : 'it'}.` : '';
    if (!spare.length) return `There is nothing to clean up in “${p.title}”.${left}`;
    const all = spare.map((s) => s.version), { yes } = await agent.consent(`May I delete the separate tracks, the WAV and the REAPER project of ${of(all)} of “${p.title}”? That frees ${mb} MB. If you dragged them into a music program yourself, they would be missing there.`);
    if (!yes) return 'Then everything stays.';
    const went = craft.sweep(p.id, all);
    return went.length ? `Done. ${of(went).replace(/^v/, 'V')} of “${p.title}” can be made again: say “bring back version ${went.at(-1)}”.${went.length < all.length ? ' Another program is holding the rest.' : ''}${left}` : 'Another program is holding those files, so I left them.';
  }
  const tempoOf = (p) => /[\d.]+/.exec(p.facts?.tempo || '')?.[0] || 'the one on the sheet';

  /** FL reads scripts for its piano roll from one folder in Documents; putting one there is a change to FL, so it is asked first. */
  async function intoFL(p) {
    const script = of(p, /\.pyscript$/i), { data, scripts } = Object.fromEntries(Object.entries(foldersOf(documents())).map(([k, f]) => [k, f.split(/[\\/]/).join(path.sep)]));
    if (!script || !fs.existsSync(data)) {
      const { parts, midi } = media(p);
      if (!midi.length && !parts.length) return 'I found no FL Studio script I can use here and no MIDI or stems to import.';
      const problem = await open(p.folder);
      if (problem) return 'I couldn’t open the folder for FL Studio. ' + problem;
      ctx.parts.craft?.use?.(p.id);
      return ['I couldn’t use the FL Studio script folder.', midi.length && 'Choose File > Import > MIDI file and select “' + path.basename(midi[0]) + '”.',
        parts.length && 'Drag the tracks from “' + path.basename(path.dirname(parts[0])) + '” into the Playlist at bar 1.'].filter(Boolean).join(' ');
    }
    // Never install an edited Python file from a project folder. Recreate
    // Bob's own script from the stored score, then verify the bytes copied.
    const { compile } = require('../craft/music/score');
    const { pyscript } = require('../craft/music/programs/flstudio');
    const bytes = Buffer.from(pyscript(compile(p.source, { title: p.title })));
    if (!fs.readFileSync(script).equals(bytes)) return 'The script has changed since I made it. I left FL Studio alone. You can import the MIDI instead.';
    const target = path.join(scripts, path.basename(script));
    const old = fs.existsSync(target) ? fs.readFileSync(target) : null;
    if (!old?.equals(bytes)) {
      const { yes } = await agent.consent(`May I put the notes of “${p.title}” into FL Studio’s folder for piano roll scripts${old ? ', replacing “' + path.basename(target) + '”' : ''}?`);
      if (!yes) return 'Then I’ll leave FL Studio as it is.';
      fs.mkdirSync(scripts, { recursive: true });
      if (old && (fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(old))) return 'That file changed. I left it alone.';
      fs.writeFileSync(target, bytes, { flag: old ? 'w' : 'wx' });
    }
    if (!fs.readFileSync(target).equals(bytes)) return 'I couldn’t verify the script in FL Studio’s folder.';
    ctx.parts.craft?.use?.(p.id);
    return `The script is ready. The notes still need to be imported. Set FL Studio to ${tempoOf(p)}, select the instrument and open its Piano roll (F7). Choose Script > “${path.basename(script, '.pyscript')}” and pick the part. Check the notes before running it again.`;
  }

  async function tellOf(name) {
    try {
      const file = await tool.own.find(name);
      if (!file) return `I can’t find “${name}”.`;
      const { words, tempo, key, kind } = await study(file), first = kind === 'midi' ? words.split('\n')[0] : tempo || key ? `${path.basename(file)} is ${[tempo && `about ${Math.round(tempo)} beats a minute`, key && `in ${key}`].filter(Boolean).join(' and ')}, as far as I can measure.` : words.split('\n')[0];
      return [first, words].join('\n\n');
    } catch (e) { return e.message; }
  }

  voice(talk, 'producer', {
    order: 7.153, brief: 'take a beat on into a music program, tell the key and tempo of a file',
    match(text, info = {}) {
      if (info.wasAsked || info.practice) return null;
      const s = plain(text), name = fileIn(text);
      if (name && /\.(?:wav|wave|midi?|mp3|m4a|flac|ogg)$/i.test(name) && ASKS.test(s) && ABOUT.test(s) && !/\b(?:make|create|turn|build|produce|beat (?:that|to|for))\b|\bkey (?:points|facts|ideas|words|people|takeaways|messages)\b|\b(?:summar|transcri|translat|say|says|said|spoken|speak)/.test(s)) return { care: 'certain', run: async () => ({ answer: await tellOf(name) }) };
      if (!name && !last() && HEARD.test(s) && wants(text) && (/\b(?:humming|whistling|beat ?boxing|hummed)\b/.test(s) || (ASKS.test(s) && ABOUT.test(s)))) return { care: 'certain', run: async () => ({ answer: 'Which file is it? Say it again with its name, such as “hum.wav”. I can listen to recordings and MIDI files.' }) };
      if (CLEAN.test(s)) {
        const songs = (ctx.parts.craft?.list() || []).filter((x) => x.tool === 'music'), p = songs.find((x) => x.title.length > 3 && s.includes(plain(x.title))) || (/\b(?:beat|song|track|music|stems)\b/.test(s) && songs[0]);
        if (p) return { care: 'certain', run: async () => ({ answer: await cleanUp(p) }) };
      }
      if (!BRING.test(s) || name) return null;
      const targets = INTO.filter((x) => x.said.test(s));
      if (targets.length !== 1) return null;
      const [to] = targets;
      // Explicit titles outrank recency. A similarly named project or
      // track must never silently become the latest song.
      const titles = (ctx.parts.craft?.list() || []).filter((x) => x.tool === 'music' && x.title?.length >= 4 && (' ' + s + ' ').includes(' ' + plain(x.title) + ' '));
      if (titles.length > 1) return { care: 'certain', run: async () => ({ answer: 'Which music project do you mean? Give me one title.' }) };
      const p = titles[0] || (THIS.test(s) && last());
      return p ? { care: 'certain', run: async () => ({ answer: await bring(p, to) }) } : null;
    },
  });
  // Where these are asked without an order (../daily/common.js, direct), it is before the one that would make the beat anew.
  talk.daily = { producer: talk.daily.producer, ...talk.daily };
  return { bring, tellOf, INTO };
};
