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
const { STEPS } = require('../craft/music/programs');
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
    return (hits.find(same) || hits.find((h) => path.extname(h.file).toLowerCase() === path.extname(name).toLowerCase()))?.file || '';
  };

  const of = (p, ext, folder = '') => p.files.map((f) => f.path).find((f) => f.toLowerCase().endsWith(ext) && fs.existsSync(f) && (!folder || path.basename(path.dirname(f)) === folder));
  async function bring(p, to) {
    if (!fs.existsSync(p.folder)) return 'Its folder isn’t where I put it any more.';
    ctx.parts.craft?.use?.(p.id); // from now on a program may have its files in a project
    if (to.key === 'project') {
      const file = of(p, to.ext) || (to.ext === '.dawproject' && await asDaw(p));
      if (!file) return `There is no project for ${to.name} beside it. Tell me to make the beat again with projects.`;
      const problem = await open(file);
      return problem ? `I couldn’t open it: ${problem}. The file is ${path.basename(file)}, in Bob\\${path.basename(p.folder)}.` : `I’ve opened “${p.title}” for ${to.name}.${to.ext === '.dawproject' ? ` If another program came up, use Open in ${to.name}.` : ''}`;
    }
    if (to.key === 'fl') return intoFL(p);
    const wavs = to.key === 'bandlab' ? await asWav(p) : '';
    await open(wavs || p.folder);
    if (to.key === 'live') return [`I’ve opened its folder. In Live, set the tempo to ${tempoOf(p)}, press Tab, and drag all the stems in at bar one while you hold Ctrl.`, STEPS.ableton.map((s, i) => `${i + 1}. ${s}`).join('\n')].join('\n\n');
    return [`I’ve opened its folder. In BandLab’s Studio, set the tempo to ${tempoOf(p)}, then drag ${wavs ? 'these stems in, which I’ve written as WAV for it, or the files from its folder MIDI' : 'the MIDI files into it'}.`, 'On the New Track page the button is called **Import Audio/MIDI**. Take the files in the folder MIDI one at a time, so that each gets its own track. BandLab doesn’t take the tempo from them for certain, so set it first.'].join('\n\n');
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
  async function asWav(p) {
    const into = path.join(p.folder, `Stems for BandLab${p.version > 1 ? ` v${p.version}` : ''}`), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-stems-'));
    try {
      if (fs.existsSync(into)) return into;
      const made = await tool.make({ source: p.source, title: p.title, options: { ...p.options, give: 'stems', stems: 'wav' }, dir });
      fs.mkdirSync(into);
      for (const f of made.files) fs.copyFileSync(f.path, path.join(into, path.basename(f.path)));
      return into;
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
    const script = of(p, '.pyscript'), { data, scripts } = Object.fromEntries(Object.entries(foldersOf(documents())).map(([k, f]) => [k, f.split(/[\\/]/).join(path.sep)]));
    if (!script) { await open(p.folder); return 'I’ve opened its folder. In FL Studio, choose File, Import, MIDI file, and drag the stems into the playlist.'; }
    if (!fs.existsSync(data)) { await open(p.folder); return 'I can’t find FL Studio’s own folder in your Documents, so I’ve opened the folder of the beat. In FL Studio, choose File, Import, MIDI file, and drag the stems into the playlist.'; }
    const target = path.join(scripts, path.basename(script));
    if (!fs.existsSync(target) || !fs.readFileSync(target).equals(fs.readFileSync(script))) {
      const { yes } = await agent.consent(`May I put the notes of “${p.title}” into FL Studio’s folder for piano roll scripts${fs.existsSync(target) ? ', in place of the ones that are there' : ''}?`);
      if (!yes) return 'Then I’ll leave FL Studio as it is. The MIDI file and the stems are in the folder of the beat.';
      fs.mkdirSync(scripts, { recursive: true });
      fs.copyFileSync(script, target);
    }
    return [`The notes are in FL Studio now. Set the tempo to ${tempoOf(p)}, open a piano roll, and in its menu choose Script, then “${path.basename(script, '.pyscript')}”. It asks which instrument you want.`, STEPS.flstudio.map((s, i) => `${i + 1}. ${s}`).join('\n')].join('\n\n');
  }

  async function tellOf(name) {
    const file = await tool.own.find(name);
    if (!file) return `I can’t find “${name}”.`;
    try {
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
      if (!BRING.test(s) || !THIS.test(s) || name) return null;
      const to = INTO.find((x) => x.said.test(s)), p = to && last();
      return p ? { care: 'certain', run: async () => ({ answer: await bring(p, to) }) } : null;
    },
  });
  // Where these are asked without an order (../daily/common.js, direct), it is before the one that would make the beat anew.
  talk.daily = { producer: talk.daily.producer, ...talk.daily };
  return { bring, tellOf, INTO };
};
