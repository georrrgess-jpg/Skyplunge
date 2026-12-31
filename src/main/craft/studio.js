'use strict';
// What the page "Studio" shows and does (src/renderer/home/studio.js): what is being made just now, with each version as it
// comes, what was made, and which programs there are. The work itself is led by ../parts/craft.js and ./maker.js; this only
// looks on, passes on what the user adds meanwhile, and keeps a small picture of every version, so that they can be compared
// later. Those lie beside the shelf in Bob's own folder and go away together with the entry.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { cover } = require('./cover');
const { openMade } = require('./opened');
const { createHash } = require('crypto');
const { read, writeSync } = require('../safe-file');
const { alone } = require('./shelf');

const VERSIONS = 16, PAGES = 12; // kept for one thing
const SIZES = { small: 520, middle: 960, large: 1600 };
const AGAIN_MS = 3000; // the full view may have been opened in the middle of it, so it is told the newest picture now and then
const SOUND = /\.(?:mp3|wav|ogg|flac|m4a)$/i, SOUND_MOST = 60 * 1048576;
const PLAIN = /\.(?:png|jpe?g)$/i;
const TEXT_MOST = 4000;

/** What a tool is asked for, for those that bring no sentences of their own (`says`). By the kind of thing, not by the program. */
const SAYS = [
  [/\b(?:beats?|songs?|music|melod)/i, ['Make a calm lo-fi beat with soft piano', 'Make a two-minute synthwave song that builds up', 'Write a short, happy jingle in G major']],
  [/\b(?:3D models?|scenes?|renders?)\b/i, ['Make a low-poly fox sitting on a tree stump', 'Make a cozy desk lamp and render it at night', 'Make a small island with a lighthouse']],
  [/\b(?:slides?|presentations?|decks?)\b/i, ['Make eight slides on how volcanoes work', 'Make a pitch for a neighborhood bike repair shop', 'Make slides that sum up a book I name']],
  [/\b(?:circuits?|Arduino|wiring)\b/i, ['Make a night light that turns on in the dark', 'Make a traffic light with three LEDs', 'Make a thermometer that beeps when it’s hot']],
  [/\b(?:printed?|printing|STL|parts?|solid)\b/i, ['Make a phone stand with a slot for the cable', 'Make a box, 80 by 50 by 30 mm, with a lid', 'Make a wall hook that holds 3 kg']],
  [/\b(?:videos?|films?|clips?|subtitles?)\b/i, ['Make a one-minute video from my vacation photos', 'Cut the pauses out of a recording', 'Put subtitles on a recording of a talk']],
  [/\b(?:audio|podcasts?|recordings?|sounds?)\b/i, ['Clean up a noisy voice recording', 'Make a podcast intro with music under my voice', 'Make a quiet recording louder and more even']],
  [/\b(?:edits? of (?:your |the user’s )?(?:photos?|pictures?)|(?:photo|picture) edit(?:s|ing)?|cutouts?)\b/i, ['Make a vacation photo warmer and a little brighter', 'Cut the person out of a photo', 'Crop all photos in a folder to a square']],
  [/\b(?:pictures?|posters?|photos?|logos?|images?)\b/i, ['Make a poster for a summer street party', 'Make a simple logo for a bakery called Crumb', 'Make a birthday card with a paper-cut look']],
  [/\b(?:notebooks?|data|charts?|statistics)\b/i, ['Make a notebook that plots a pendulum', 'Make a chart that compares three savings plans', 'Work through a t-test step by step']],
  [/\b(?:papers?|LaTeX|formulas?|reports?)\b/i, ['Make a lab report on free fall', 'Make a formula sheet for calculus', 'Make a two-page paper with a table and references']],
  [/\b(?:flash ?cards?|decks? of cards|Anki)\b/i, ['Make 20 cards on the bones of the hand', 'Make cards for Spanish irregular verbs', 'Make cards from my notes']],
  [/\b(?:programs?|scripts?|code|apps?|games?)\b/i, ['Make a small game where I catch falling stars', 'Make a program that renames photos by date', 'Make a tip calculator with a window']],
];
function sayings(tool) {
  if (Array.isArray(tool.says) && tool.says.length) return tool.says.filter((s) => typeof s === 'string' && s).slice(0, 3);
  // What it makes comes first in its few words, so the earliest match counts.
  const makes = String(tool.makes || ''), hit = SAYS.map(([re, list]) => ({ at: makes.search(re), list })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0];
  return hit ? hit.list : [];
}
// A sentence that speaks of something of theirs cannot start at a click: nobody has said yet which photos or which recording.
const THEIRS = /^(?!Make a program\b).*\b(?:my|recordings?|a photo|photos|vacation photo|a book I name)\b/i;
const startsAtOnce = (text) => !THEIRS.test(text);
/** The kind of a file or a tool, for its sign. */
const KINDS = [[SOUND, 'sound'], [/\.mid$/i, 'sound'], [/\.(?:glb|gltf|blend|stl|3mf|obj|step|scad)$/i, 'model'], [/\.(?:pptx|odp)$/i, 'slides'], [/\.(?:mp4|mov|webm|gif|srt|vtt|edl|fcpxml)$/i, 'film'],
  [/\.(?:png|jpe?g|svg|psd|xcf|webp)$/i, 'picture'], [/\.(?:ino|kicad_\w+|cir)$/i, 'circuit'], [/\.(?:py|ipynb|js|html|r|m|c|cpp|sql|ps1)$/i, 'code'], [/\.(?:apkg|csv|xlsx)$/i, 'cards'], [/\.(?:pdf|docx|tex|md|txt)$/i, 'page']];
const kindOf = (files) => { for (const f of files || []) for (const [re, kind] of KINDS) if (re.test(f.path)) return kind; return 'thing'; };
const TOOL_KINDS = [[/\b(?:beats?|songs?|music|audio|podcasts?|sounds?)\b/i, 'sound'], [/\b(?:circuits?|Arduino)\b/i, 'circuit'], [/\b(?:slides?|presentations?)\b/i, 'slides'], [/\b(?:3D|solid|print(?:ed|ing)?|STL)\b/i, 'model'], [/\b(?:videos?|films?|clips?)\b/i, 'film'],
  [/\b(?:pictures?|posters?|photos?|logos?|images?)\b/i, 'picture'], [/\b(?:flash ?)?cards?\b/i, 'cards'], [/\b(?:notebooks?|programs?|scripts?|code|apps?)\b/i, 'code'], [/\b(?:papers?|reports?|documents?|LaTeX|formulas?)\b/i, 'page']];
const kindOfTool = (tool) => TOOL_KINDS.map(([re, kind]) => ({ at: String(tool?.makes || '').search(re), kind })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.kind || 'thing';

const cut = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const words = (list) => (Array.isArray(list) ? list : []).map((f) => (typeof f === 'string' ? f : f?.text || f?.what)).filter(Boolean).map((f) => cut(f, 300));
const number = (n) => (n === null || n === undefined || n === '' || !Number.isFinite(Number(n)) ? null : Math.max(0, Math.min(10, Number(n))));
const pointsOf = (list) => (Array.isArray(list) ? list : []).filter((x) => x?.name || x?.key).map((x) => ({ name: cut(x.name || x.key, 80), score: number(x.score), why: cut(x.why, 400) })).slice(0, 12);
/** The words of a tool were written for the model. On a page Bob speaks for himself, and to the user. */
const plainly = (text) => String(text || '').replace(/\bBob’s (?:own )?/g, (m, at) => (at ? 'my ' : 'My ')).replace(/\bthe user’s\b/g, 'your').replace(/\bcolour/g, 'color').replace(/\bflashcard/g, 'flash card');
/** Where Bob works without a program, what he makes there says more than how he calls the place. */
const OWN = { sound: 'Beats and songs', picture: 'Posters and pictures', circuit: 'Circuits', model: 'Parts to print' };
const nameOf = (tool) => (/^Bob’s\b/.test(tool?.name || '') && OWN[kindOfTool(tool)]) || plainly(tool?.name).replace(/^\p{Ll}/u, (c) => c.toUpperCase());
const TITLE = /^[ \t]*title:\s*(.+)$/mi, SCORE = /^[ \t]*score:\s*([\d.]+)/mi, WRONG = /^[ \t]*wrong:\s*(.+)$/mi;
const markOf = (source) => (source ? createHash('sha256').update(String(source)).digest('hex').slice(0, 16) : ''); // tells one version from another
const stampOf = (file) => { try { const s = fs.statSync(file); return `${s.size}:${Math.round(s.mtimeMs)}`; } catch { return ''; } };

module.exports = (ctx, { craft, shelf, start, open }) => {
  const { talk, settings } = ctx, { jobs } = talk, home = () => ctx.home, electron = () => ctx.electron || (process.versions.electron ? require('electron') : null);
  const room = path.join(shelf.dir, 'looks'), file = path.join(shelf.dir, 'looks.json');
  let looks = null;
  const kept = () => (looks ||= read(file) || {});
  const save = () => { fs.mkdirSync(shelf.dir, { recursive: true }); writeSync(file, JSON.stringify(Object.fromEntries(Object.entries(kept()).map(([id, k]) => [id, shelf.get(id)?.passing
    ? { ...k, rounds: k.rounds.map((r) => ({ ...r, asked: '', findings: [] })) } : k])))); }; // off the record nothing of what was said, see ../off-record.js
  /** They keep no history from now on. */
  const withdraw = () => { shelf.withdraw(); if (Object.keys(kept()).length) alone(file), save(); };
  talk.on('prefer', (patch) => patch?.keepUndo === 0 && withdraw());

  /** What a version looks like. Of a sound the tools draw a sheet for the critic; its face is its own wave, see ./cover.js. */
  const WAV = /\.wav$/i;
  const faceOf = (made, to) => {
    if (kindOf(made.files) !== 'sound') return made.pictures?.[0] || '';
    const wav = made.files.find((f) => WAV.test(f.path))?.path;
    return wav ? cover(wav, to || path.join(path.dirname(wav), '.cover.png')) : '';
  };
  /** The same for something on the shelf that was made before anybody looked on. */
  function shelved(p) {
    if (kindOf(p.files) !== 'sound') return p.picture || '';
    const to = path.join(room, path.basename(p.id), `cover-${p.version || 1}.png`);
    if (fs.existsSync(to)) return to;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    return faceOf(p, to);
  }

  // --- while something is made -------------------------------------------------------------------
  const under = new Map(); // job id -> what is known of it: { tool, title, versions: [{ n, picture, score, findings }] }
  const became = new Map(); // job id -> the id on the shelf
  /**
   * Looks on while a job makes something: each version as it comes, and what the critic says of it.
   * @param given { critic, think } of the job  @returns the same two, to be handed to the maker in their place
   */
  function during(job, tool, { critic, think }) {
    // One job can go to the maker more than once: a small change that did not do, or what was said at the very end.
    const run = under.get(job.id) || { tool: tool.key, versions: [], making: false }, before = run.versions.length;
    under.set(job.id, run);
    changed();
    dress();
    watching ||= setInterval(() => under.forEach((x, id) => look({ id }, x, true)), AGAIN_MS);
    watching.unref?.();
    const eye = {
      ...critic,
      measure(given) {
        const local = critic.measure(given), v = { n: run.versions.length + 1, picture: faceOf(given.made), sheet: given.made.pictures?.[0] || '', score: null, findings: [] };
        run.versions.push(v);
        run.making = false;
        look(job, run);
        // Some things take a while to be measured, a whole song for example.
        const told = (l) => { v.findings = words(l?.findings); changed(); return l; };
        return typeof local?.then === 'function' ? local.then(told) : told(local);
      },
    };
    // Where the critic leads the rounds himself, his verdict is taken from him; elsewhere it stands in the reply, see below.
    if (critic.Course) eye.Course = class extends critic.Course {
      judged(v, verdict, ...more) {
        const out = super.judged(v, verdict, ...more), mine = run.versions[before + v.n - 1];
        if (verdict && mine) Object.assign(mine, { score: number(v.score), points: pointsOf(v.points), findings: words(v.findings) }), changed();
        return out;
      }
    };
    return {
      critic: eye,
      async think(input, how) {
        const reply = String(await think(input, how) ?? ''), last = run.versions.at(-1), score = SCORE.exec(reply)?.[1], wrong = WRONG.exec(reply)?.[1];
        run.title ||= cut(TITLE.exec(reply)?.[1] || '', 200);
        if (last && !critic.Course && score !== undefined) Object.assign(last, { score: number(score), findings: wrong && !/^nothing\b/i.test(wrong) ? words(wrong.split('|').map((s) => s.trim())) : [] });
        run.making = true;
        changed();
        return reply;
      },
    };
  }
  let watching = null;
  /** The Workshop and the full view show the newest version where other jobs show their window. */
  function look(job, run, again = false) {
    const last = run.versions.findLast((v) => v.picture), deck = ctx.parts.deck;
    if (!last || (again && !deck?.window?.())) return;
    const shot = { id: job.id, src: dataOf(last.picture, 'middle') };
    if (!shot.src) return;
    if (!again && home()?.window?.()) home().tell('crew', { shot });
    deck?.shot?.(shot);
  }
  /** On the bar, what came of it is a picture, and two things to do: to open it, and to say what should be different. */
  function dress() {
    const { cardOf } = jobs;
    if (!cardOf || cardOf.dressed) return;
    jobs.cardOf = (list) => {
      const card = cardOf(list);
      if (card?.type === 'critic') return card; // his own shows the first version beside the last, with what can be done about it
      const things = list.map((j) => ({ j, p: j.ended === 'done' || j.state === 'done' ? shelf.get(j.made || became.get(j.id)) : null }));
      if (!things.some((x) => x.p)) return card;
      const face = ({ j, p }) => ({ title: p.title, kind: 'craft', state: 'done', lines: [], picture: pictureOf({ id: p.id }), about: [nameOf(craft.tools.get(p.tool)), p.version > 1 && `version ${p.version}`].filter(Boolean).join(' · '), score: number(p.score), job: j.id });
      if (list.length > 1) return card && { ...card, items: card.items.map((item) => { const x = things.find((y) => y.p && (y.j.title === item.title || y.p.title === item.title)); return x ? { ...item, ...face(x) } : item; }) };
      const [{ p }] = things, file = p.files.find((f) => fs.existsSync(f.path))?.path;
      return { type: 'jobs', items: [face(things[0])], acts: [...(file ? [{ label: 'Open', send: 'island:open', data: file }] : []), { label: 'Change something', send: 'island:home', data: `studio#${p.id}` }, ...(card?.acts || []).filter((a) => a.label === 'Undo')] };
    };
    jobs.cardOf.dressed = true;
  }
  /** A picture that is small enough to keep a dozen of, and to send to a page. */
  function shrink(from, width) {
    const { nativeImage } = electron() || {};
    if (!nativeImage) return null;
    try {
      let image = nativeImage.createFromPath(from);
      if (image.isEmpty()) return null;
      if (image.getSize().width > width) image = image.resize({ width, quality: 'good' });
      // One that can be seen through stays as it is; all others are a tenth of the size as a photo.
      const head = Buffer.alloc(26), fd = fs.openSync(from, 'r');
      try { fs.readSync(fd, head, 0, 26, 0); } finally { fs.closeSync(fd); }
      const clear = head.toString('latin1', 1, 4) === 'PNG' && [3, 4, 6].includes(head[25]);
      return clear ? { bytes: image.toPNG(), ext: '.png' } : { bytes: image.toJPEG(84), ext: '.jpg' };
    } catch (e) { return console.error('Studio:', e.message), null; } // then it goes as it is
  }
  async function putPicture(from, to) {
    if (!from || !PLAIN.test(from) || !fs.existsSync(from)) return '';
    const small = shrink(from, SIZES.large), name = `${to}${small?.ext || path.extname(from).toLowerCase()}`;
    await fsp.mkdir(path.dirname(name), { recursive: true });
    await (small ? fsp.writeFile(name, small.bytes) : fsp.copyFile(from, name));
    return path.basename(name);
  }
  /** It is on the shelf: its versions are kept beside it, what was said too late for this round begins the next, and it is opened if they like that. */
  async function finished(job, entry, made) {
    const run = under.get(job.id), dir = path.join(room, entry.id), had = kept()[entry.id] || { rounds: [] };
    became.set(job.id, entry.id);
    try {
      const all = made.versions?.length ? made.versions : [made], rounds = [];
      for (const [i, v] of all.entries()) {
        const seen = run?.versions.find((x) => x.sheet && x.sheet === v.pictures?.[0]) || (run?.versions.length === all.length ? run.versions[i] : null);
        rounds.push({ mark: markOf(v.source), v: entry.version, n: had.rounds.length + i + 1, score: number(v.score ?? seen?.score), findings: words(v.findings?.length ? v.findings : seen?.findings), points: pointsOf(v.points || seen?.points), best: v.n === made.n || all.length === 1, at: Date.now(),
          asked: i ? '' : cut(job.text.split('\n')[0], 400), file: await putPicture(v.files ? faceOf(v) : seen?.picture || v.pictures?.[0], path.join(dir, `v${entry.version}-${i + 1}`)) });
      }
      const heard = kindOf(made.files) === 'sound', pages = [], sheet = heard ? await putPicture(made.pictures?.[0], path.join(dir, `s${entry.version}`)) : '';
      for (const [i, p] of (heard ? [faceOf(made)] : made.pictures || []).slice(0, PAGES).entries()) pages.push(await putPicture(p, path.join(dir, `p${entry.version}-${i + 1}`)));
      for (const f of [...(had.pages || []), had.sheet]) if (f) fsp.rm(path.join(dir, f), { force: true }).catch(() => {});
      const every = [...had.rounds, ...rounds], over = every.slice(0, Math.max(0, every.length - VERSIONS));
      for (const r of over) if (r.file) fsp.rm(path.join(dir, r.file), { force: true }).catch(() => {});
      kept()[entry.id] = { rounds: every.slice(-VERSIONS), pages: pages.filter(Boolean), sheet, usd: (had.usd || 0) + (job.spent?.usd || 0) };
      for (const id of Object.keys(kept())) if (!shelf.get(id)) forgetLooks(id);
      save();
    } catch (e) {
      console.error('Studio:', e.message); // the thing itself is safe in their documents
    }
    const late = jobs.heard(job);
    if (late.length) Promise.resolve(job.over).then(() => start(entry.tool, late.join('\n'), { project: entry.id })).catch((e) => console.error('Studio:', e.message));
    else if (settings.get('craftOpen')) Promise.resolve(job.over).then(() => open(entry.id)).catch(() => {});
    changed(true);
  }
  const over = (job) => {
    under.delete(job.id);
    if (!under.size) clearInterval(watching), (watching = null);
    changed(true);
  };
  function forgetLooks(id) {
    delete kept()[id];
    fs.rm(path.join(room, path.basename(id)), { recursive: true, force: true }, () => {});
  }

  // --- telling the page --------------------------------------------------------------------------
  let due = null, whole = false;
  function changed(all = false) {
    whole ||= all;
    if (due) return;
    due = setTimeout(async () => {
      const everything = whole;
      due = null;
      whole = false;
      if (!home()?.window?.()) return;
      home().tell('studio', everything ? await view() : { making: await making(), going: jobs.asides.length });
    }, 160);
    due.unref?.();
  }
  ctx.agent.on?.('jobs', () => (under.size || jobs.asides.some((j) => j.kind === 'craft')) && changed());
  ctx.onSettings?.((patch) => ['craftOk', 'craftPlaces', 'craftOpen', 'critic'].some((k) => k in (patch || {})) && changed(true));
  ctx.onQuit?.(() => (clearTimeout(due), clearInterval(watching)));

  /** How far it is: thinking, the first version, making it better, putting it away. */
  const stageOf = (job, run) => (/^Putting it into/.test(job.detail || '') ? 3 : run?.versions.length ? 2 : run?.making ? 1 : 0);
  async function making() {
    const state = await home()?.ask?.('crew', 'state').catch?.(() => null), cards = new Map((state?.jobs || []).map((c) => [c.id, c]));
    return jobs.asides.filter((j) => j.kind === 'craft' && !j.ended).map((j) => {
      // The usual place for a question is his bar, and one of a helper is told in between: each is answered where it was asked.
      const run = under.get(j.id), card = cards.get(j.id) || {}, up = state?.ask?.job === j.id ? state.ask : null, tool = craft.tools.get(run?.tool || j.tool);
      const versions = (run?.versions || []).map(({ n, score, findings, picture }) => ({ n, score, findings, pictured: !!picture }));
      return {
        id: j.id, title: (!j.project && run?.title) || cut(j.title, 200), ask: cut(j.text, 600), tool: tool?.key || '', toolName: nameOf(tool), kind: kindOfTool(tool), state: card.state || (j.paused ? 'paused' : j.state === 'background' ? 'working' : 'waiting'),
        step: cut(j.detail || card.step, 200), stage: stageOf(j, run), versions, usd: j.spent?.usd || 0, at: j.at || j.since || 0, question: up ? { id: up.id, to: 'answer', text: cut(up.question, 400) } : card.question ? { id: card.question, to: 'reply', text: cut(card.step, 400) } : null, project: j.project || '',
      };
    });
  }
  const line = (p) => ({ id: p.id, title: cut(p.title, 400), tool: p.tool, toolName: nameOf(craft.tools.get(p.tool)), kind: kindOf(p.files), brief: cut(p.brief || p.request, 200), score: number(broughtBack(p)?.score ?? ctx.parts.critic?.of?.(p.id)?.score ?? p.score), at: p.at, version: p.version || 1, files: p.files?.length || 0, pictured: !!kept()[p.id]?.pages?.length || (kindOf(p.files) === 'sound' ? p.files.some((f) => WAV.test(f.path)) : !!p.picture) });
  async function programs() {
    const ok = settings.get('craftOk') || [], places = settings.get('craftPlaces') || {};
    return Promise.all([...craft.tools.values()].map(async (t) => {
      const found = t.find ? await craft.finder.where(t).catch(() => null) : null;
      craft.there.set(t.key, !t.find || !!found);
      return { key: t.key, name: nameOf(t), makes: cut(plainly(t.makes), 200), kind: kindOfTool(t), needs: !!t.find, here: !t.find || !!found, file: found?.file || '', named: !!places[t.key], asks: !!t.asks, allowed: !t.asks || ok.includes(t.key), missing: found || !t.find ? '' : cut(t.missing || `${t.name} isn’t on this PC.`, 300), says: sayings(t), starts: sayings(t).filter(startsAtOnce) };
    }));
  }
  const view = async () => ({ failed, making: await making(), made: shelf.list().map(line), tools: await programs(), critic: settings.get('critic') || 'auto', opens: !!settings.get('craftOpen'), hasKey: !!settings.key?.(), going: jobs.asides.length });

  // --- what the page asks for --------------------------------------------------------------------
  const known = (id) => { const p = shelf.get(String(id)); if (!p) throw new Error('I don’t have that any more.'); return p; };
  const fileOf = (p, name) => { const f = p.files.find((x) => path.basename(x.path) === String(name)); if (!f) throw new Error('That file doesn’t belong to it.'); return f.path; };
  const here = (where) => { if (!fs.existsSync(where)) throw new Error('That file isn’t where I put it any more.'); return where; };
  const small = new Map(); // file and size -> data URL, as the same cards are drawn again and again
  function dataOf(where, size) {
    if (!where || !PLAIN.test(where) || !fs.existsSync(where)) return '';
    const key = `${where}|${size}|${stampOf(where)}`, had = small.get(key);
    if (had) return small.delete(key), small.set(key, had), had;
    const tiny = shrink(where, SIZES[size] || SIZES.small), bytes = tiny?.bytes || fs.readFileSync(where), src = `data:image/${/\.jpe?g$/i.test(tiny?.ext || where) ? 'jpeg' : 'png'};base64,${bytes.toString('base64')}`;
    if (size !== 'large') { small.set(key, src); if (small.size > 90) small.delete(small.keys().next().value); }
    return src;
  }
  /** The versions of a thing with their scores. What Critic mode keeps itself comes first, see ../parts/critic.js. */
  function rounds(p) {
    const judged = ctx.parts.critic?.of?.(p.id), own = kept()[p.id]?.rounds || [], dir = path.join(room, p.id);
    const mine = own.map((r) => ({ ...r, picture: r.file ? path.join(dir, r.file) : '' }));
    if (!judged?.rounds?.length || judged.rounds.length < mine.length) return mine;
    return judged.rounds.map((r, i) => ({ v: 1, best: false, asked: '', findings: [], ...mine[i], ...r, n: r.n ?? i + 1, score: number(r.score), picture: r.picture || mine[i]?.picture || '' }));
  }
  /** Which of the versions they have now: the best of the newest ones, or an earlier one that was brought back. */
  const current = (p, list = kept()[p.id]?.rounds || []) => list.findLast((r) => r.best && r.v === p.version) || list.findLast((r) => r.mark && r.mark === markOf(p.source)) || null;
  const broughtBack = (p) => { const r = current(p); return r && r.v !== p.version ? r : null; };
  function pictureOf({ id, job, n, page, sheet, size = 'small' }) {
    if (job) {
      const run = under.get(String(job)), v = run?.versions.filter((x) => x.picture && fs.existsSync(x.picture));
      return dataOf((n ? v?.find((x) => x.n === Number(n)) : v?.at(-1))?.picture, size);
    }
    const p = known(id), k = kept()[p.id];
    if (n) {
      const src = rounds(p).find((r) => r.n === Number(n))?.picture || '';
      return /^data:image\/(?:png|jpeg);base64,/.test(src) ? src : dataOf(src, size);
    }
    if (sheet) return k?.sheet ? dataOf(path.join(room, p.id, k.sheet), 'large') : '';
    const was = broughtBack(p);
    if (was?.file) return dataOf(path.join(room, p.id, was.file), size);
    return dataOf(k?.pages?.length ? path.join(room, p.id, k.pages[Number(page) || 0] || '') : shelved(p), size) || (page ? '' : dataOf(shelved(p), size));
  }
  /** What is said to ../parts/craft.js to have an earlier version once more: its number, or that of a draft of the first one. */
  function whichOf(p, r) {
    if (typeof ctx.parts.craft?.bring !== 'function' || r.n === current(p, rounds(p))?.n) return 0;
    const old = shelf.before?.(p.id) || [];
    if (r.v < p.version) return r.best && old.some((o) => o.version === r.v) ? r.v : 0;
    return p.version === 1 && old.some((o) => o.draft === r.n) ? r.n : 0;
  }
  function one(id) {
    const p = known(id), judged = ctx.parts.critic?.of?.(p.id), k = kept()[p.id], list = rounds(p), now = current(p, list), was = broughtBack(p), tool = craft.tools.get(p.tool);
    const files = p.files.map((f) => { const now = stampOf(f.path); return { name: path.basename(f.path), what: cut(f.what, 200), size: now ? Number(now.split(':')[0]) : 0, there: !!now, changed: !!now && now !== f.stamp }; });
    const sound = p.files.find((f) => SOUND.test(f.path) && fs.existsSync(f.path));
    let older = [];
    try { older = fs.readdirSync(path.join(p.folder, 'Earlier versions')).slice(0, 60); } catch {}
    return {
      ...line(p), brief: cut(p.brief || p.request, TEXT_MOST), request: cut(p.request, TEXT_MOST), folder: path.basename(p.folder), pages: was ? 0 : k?.pages?.length || 0, files, older, sound: sound ? path.basename(sound.path) : '', sheet: !was && !!k?.sheet,
      facts: Object.entries(p.facts || {}).map(([name, value]) => [cut(name, 60), cut(value, 200)]).slice(0, 24), findings: words(was?.findings || judged?.findings || p.findings),
      points: pointsOf(!was && judged?.points?.length ? judged.points : now?.points),
      rounds: list.map(({ picture, file: _, points: __, mark: ___, ...r }) => ({ ...r, now: r.n === now?.n, asked: cut(r.asked, 400), pictured: !!picture, back: whichOf(p, r) })), usd: k?.usd || 0, canChange: !!tool, slides: [...craft.tools.values()].some((t) => t.key !== p.tool && kindOfTool(t) === 'slides' && craft.there.get(t.key)),
    };
  }

  async function ready() {
    if (!settings.key?.()) throw new Error('Add your OpenAI key in Settings first.');
    if (!talk.active && ctx.wake) await ctx.wake({ quiet: true });
    talk.by = null;
  }
  const sentence = (text, most = 2000) => { const t = String(text ?? '').trim().slice(0, most); if (t.length < 3) throw new Error('Say what I should make.'); return t.charAt(0).toUpperCase() + t.slice(1); };
  /** Two jobs must not change the same thing at the same time: what is asked for meanwhile goes to the one that is at it. */
  const changing = (id) => jobs.asides.find((j) => j.kind === 'craft' && j.project === id && !j.ended);
  const aside = path.join(shelf.dir, 'gone');
  let gone = null;
  const away = () => { gone = null; try { fs.rmSync(aside, { recursive: true, force: true }); } catch {} };
  away(); // from the last time he was running

  // A wish from the page that came to nothing says so there, too: who looks at the page may not hear him, and the wish would just be gone.
  let failed = null;
  function follow(job, text, tool) {
    failed = null;
    Promise.resolve(job?.over).then(() => {
      if (job?.ended !== 'failed') return;
      failed = { id: job.id, text: cut(text, TEXT_MOST), tool, why: cut(job.problem || job.line || 'That came to nothing.', 400) };
      changed(true);
    }).catch(() => {});
  }

  const handlers = {
    view, one, making,
    picture: (what) => pictureOf(what || {}),
    /** What has come of a job, for the pages that show jobs. */
    job(id) {
      const run = under.get(String(id)), job = jobs.find(String(id)), made = became.get(String(id)) || job?.made, p = made && shelf.get(made);
      if (p) return { made: line(p) };
      return run && job ? { stage: stageOf(job, run), version: run.versions.length, score: run.versions.findLast((v) => v.score !== null)?.score ?? null, toolName: nameOf(craft.tools.get(run.tool)), src: pictureOf({ job: id, size: 'middle' }) } : null;
    },
    /** @param tool the key of one, or '' for whoever fits best  @param project what is changed  @param like what is taken as the model for something new */
    async begin({ text, tool = '', project = '', like = '' } = {}) {
      const from = project || like ? known(project || like) : null, at = project && changing(from.id);
      if (at && jobs.steer(at.id, sentence(text))) return view();
      const said = like && !String(text || '').trim() ? 'Another one like it, but clearly its own' : sentence(text), chosen = from ? craft.tools.get(from.tool) : craft.tools.get(tool) || craft.wanted(said);
      if (from && !chosen) throw new Error('The tool that made this isn’t here any more.');
      await ready();
      if (!chosen) return await home().ask('crew', 'start', { text: said }), { elsewhere: !jobs.asides.some((j) => j.kind === 'craft'), ...(await view()) };
      await craft.program(chosen);
      const whole = from ? said : await (ctx.parts.lacking?.onPage(chosen, said) ?? said);
      if (!whole) return view(); // they closed the window for the file
      if (like) start(chosen.key, `${sentence(from.brief || from.request)}\n${said}`, { carry: `[It should be in the manner of “${from.title}”, which was made before, but a new thing of its own. The source of that one:\n${String(from.source || '').slice(0, 24000)}\n]` });
      else follow(start(chosen.key, whole, { project: project ? from.id : '', ...(whole !== said && { title: cut(said, 60) }) }), said, tool);
      return view();
    },
    /** Another round for something that is not perfect yet, with what was found wrong and as strict as it goes. */
    async improve(id) {
      const p = known(id), { findings } = one(p.id);
      if (!craft.tools.has(p.tool)) throw new Error('The tool that made this isn’t here any more.');
      if (changing(p.id)) throw new Error('I’m changing it right now. See first what comes of that.');
      await ready();
      await craft.program(craft.tools.get(p.tool));
      start(p.tool, `Improve it once more${findings.length ? `\nWhat a strict expert still found wrong, the worst first:\n- ${findings.slice(0, 4).join('\n- ')}` : ', where a strict expert would'}`, { project: p.id }).once = true;
      return view();
    },
    /** An earlier version once more, as a job of its own. It costs nothing: its files or its source are still there. */
    async bring({ id, which } = {}) {
      const p = known(id), to = Number(which);
      if (!to || typeof ctx.parts.craft?.bring !== 'function') throw new Error('I don’t have that version any more.');
      await ctx.parts.craft.bring(p.id, to);
      return view();
    },
    /** Goes on with it somewhere else. */
    async use({ id, as } = {}) {
      const p = known(id), picture = [...p.files.map((f) => f.path).filter((f) => PLAIN.test(f)), p.picture].find((f) => f && fs.existsSync(f)) || '';
      if (as === 'copy') {
        const { nativeImage, clipboard } = electron() || {}, image = picture && nativeImage?.createFromPath(picture);
        if (!image || image.isEmpty()) throw new Error('There is no picture of it to copy.');
        return clipboard.writeImage(image), true;
      }
      await ready();
      const known_ = `[“${p.title}” was made before: ${cut(p.brief || p.request, 600)}. Its files:\n${p.files.map((f) => `- ${f.path}${f.what ? ` (${f.what})` : ''}`).join('\n')}${picture ? `\nA picture of it: ${picture}` : ''}]`;
      const deck = as === 'slides' && [...craft.tools.values()].find((t) => t.key !== p.tool && kindOfTool(t) === 'slides' && craft.there.get(t.key));
      if (deck) start(deck.key, `Slides that present “${p.title}”`, { carry: known_ });
      else await home().ask('crew', 'start', { kind: 'auto', text: `Make ${as === 'slides' ? 'a short presentation' : 'a one-page Word document'} about “${p.title}”${picture ? `, with this picture in it: ${picture}` : ''}. It is about this: ${cut(p.brief || p.request, 400)}` });
      return true;
    },
    async open({ id, name, older } = {}) {
      const p = known(id), where = older ? here(path.join(p.folder, 'Earlier versions', path.basename(String(older)))) : name ? here(fileOf(p, name)) : '';
      shelf.use(p.id);
      const said = where ? await openMade(ctx, where) : await open(p.id);
      if (typeof said === 'string' && said) throw new Error(said);
      return true;
    },
    show({ id, name } = {}) {
      const p = known(id), where = name ? fileOf(p, name) : p.files.map((f) => f.path).find((f) => fs.existsSync(f));
      shelf.use(p.id);
      ctx.shell.showItemInFolder(here(where || p.folder));
      return true;
    },
    /** The bytes of a sound, which the page draws and plays by itself. */
    async sound({ id } = {}) {
      const p = known(id), where = here(p.files.find((f) => SOUND.test(f.path))?.path || p.folder);
      if ((await fsp.stat(where)).size > SOUND_MOST) throw new Error('This one is too long to play here. Open it in your player.');
      return new Uint8Array(await fsp.readFile(where));
    },
    forget(id) {
      const p = known(id), look = kept()[p.id];
      away();
      // What lies beside it is moved aside and not deleted, so that a slip can be taken back until the next one or the end.
      const moved = [path.join(room, p.id), shelf.own?.(p.id), p.picture].filter((f) => f && fs.existsSync(f)).map((from, i) => {
        const to = path.join(aside, String(i), path.basename(from));
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(from, to);
        return { from, to };
      });
      gone = { p, look, moved };
      drop(p.id);
      return shelf.list().map(line);
    },
    back() {
      if (!gone || shelf.get(gone.p.id)) return false;
      const { p, look, moved } = gone;
      gone = null;
      for (const { from, to } of moved) if (fs.existsSync(to)) fs.mkdirSync(path.dirname(from), { recursive: true }), fs.renameSync(to, from);
      if (look) (kept()[p.id] = look), save();
      shelf.all = [...shelf.list(), p].sort((a, b) => b.at - a.at);
      shelf.save();
      return shelf.list().map(line);
    },
    // --- programs
    async allow({ key, on } = {}) {
      if (!craft.tools.has(key)) throw new Error('I don’t have that tool.');
      settings.set({ craftOk: [...(settings.get('craftOk') || []).filter((k) => k !== key && !k.startsWith(`${key} `)), ...(on ? [key] : [])] }); // with a tool goes what else was said yes to for it: “latex packages”
      return view();
    },
    /** The user names the place of a program that was not found. Nothing is started to try it. */
    async place({ key, usual = false } = {}) {
      const tool = craft.tools.get(key), places = { ...settings.get('craftPlaces') };
      if (!tool?.find) throw new Error('That one needs no program.');
      if (usual) delete places[key];
      else {
        const win = process.platform === 'win32', { canceled, filePaths } = await electron().dialog.showOpenDialog(home().window(), { title: `Where is ${nameOf(tool)}?`, buttonLabel: 'Use this one', properties: ['openFile'], ...(win && { filters: [{ name: 'Programs', extensions: ['exe'] }] }) });
        if (canceled || !filePaths?.[0]) return null;
        if (win && !/\.exe$/i.test(filePaths[0])) throw new Error('That isn’t a program. Choose the file that ends in .exe.');
        places[key] = filePaths[0];
      }
      settings.set({ craftPlaces: places });
      craft.finder.known = places;
      craft.finder.seen?.delete(key);
      return view();
    },
    look: async () => (craft.finder.seen?.clear(), view()),
    set(patch = {}) {
      const to = {};
      if (['auto', 'strict', 'off'].includes(patch.critic)) to.critic = patch.critic;
      if (typeof patch.opens === 'boolean') to.craftOpen = patch.opens;
      if (Object.keys(to).length) settings.set(to);
      return view();
    },
  };
  /** Takes it off the shelf together with its small pictures. The files stay with the user. */
  function drop(id) {
    const was = shelf.drop(id);
    if (was && kept()[id]) forgetLooks(id), save();
    if (was) changed(true);
    return was;
  }
  ctx.home?.page?.('studio', handlers);
  return { during, finished, over, drop, handlers };
};
Object.assign(module.exports, { sayings, kindOf, kindOfTool, plainly });
