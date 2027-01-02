'use strict';
// One file that is called by its name: “move the trip plan to my documents”, “rename the lease to flat”, “delete the old logo
// on my desktop”, “what’s in my downloads”. The hands are those of ../toolkit/errands.js, with their history and their way
// back; what is new is here, that the file is found by the words of its name. Nothing is touched on a mere guess: every word
// has to stand in the name, of several he asks which, and one that only fits by what is written in it is named in a question.
const fs = require('fs');
const path = require('path');
const { split, stem } = require('../memory/words');
const { inside } = require('../undo/pick');
const { pick, look, title } = require('./find');
const { spokenName, offSaid } = require('./spoken-name');
const { thing: kindOf } = require('../toolkit/errands');
const { runs } = require('../craft/opened'); // these are shown and never started like this

const no = (message) => Object.assign(new Error(message), { said: true });
const LOOK_MS = 1200, PEEK_MS = 60, DEEP = 4, MADE_MS = 10 * 60e3;
const COMING = /\.(?:crdownload|part|tmp|partial|opdownload)$/i;
const FOLDERS = '(?:desktop|documents|downloads?|pictures|photos|music|videos)', OWN = '(?:(?:the|my|our|that|this) )*';
const KINDS = [
  [/ (?:spread ?sheet|excel (?:file|sheet)|excel|workbook)$/i, /\.(?:xlsx?|xlsm|csv|ods)$/i], [/ pdf(?: file)?$/i, /\.pdf$/i],
  [/ (?:word (?:document|file|doc)|document|doc)$/i, /\.(?:docx?|odt|rtf|pdf|txt|md)$/i], [/ (?:presentation|slides|deck|powerpoint)$/i, /\.(?:pptx?|odp)$/i],
  [/ (?:photo|picture|image|pic)$/i, /\.(?:jpe?g|png|gif|webp|bmp|heic|tiff?|svg)$/i], [/ text file$/i, /\.(?:txt|md)$/i], [/ video$/i, /\.(?:mp4|mov|mkv|avi|webm)$/i], [/ file$/i, /./],
];
// These are for others: whatever is pointed at, and what is no file at all.
const NOT_ONE = /^(?:it|this|that|them|these|those|everything|all|both|one|ones|me|us|something|anything|stuff|things?|files?|folders?|documents?|photos?|pictures?|music|here|there)\b|\b(?:and then|door|link|rules?|button|selected|window|tab|app|volume|cursor|mouse|widget|timer|alarm|reminder|task|shopping list|grocery list|to-?do list|playlist|song|event|meeting|appointment|e-?mails?|message|chat|row|column|cell|line|paragraph|sentence|word|slide|page|text|playback|monitor|screen)\b(?! (?:document|file|pdf)\b)/i;

const tidy = (text) => text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um|and|now|then|bob|please|can you|could you|would you|will you|i want you to|go ahead and)[ ,]+)+/i, '').replace(/[ ,]+(?:please|bob|thanks|thank you|for me|now)$/i, '');

/** Where something goes: { known }, { name, sure } a folder by its name, { it } the one just made, { fresh } a new one. */
function folderSaid(said) {
  const s = said.trim().replace(/^["“](.*)["”]$/, '$1');
  let m = /^(?:a |its own )?(?:new )?folder (?:called|named) "?(.{1,60}?)"?$/i.exec(s);
  if (m) return { fresh: m[1], sure: true };
  if (/^(?:it|there|that|that one|(?:the|that|this|my)(?: new)? (?:folder|one)|the one (?:you|i) just made)$/i.test(s)) return { it: true, sure: true };
  m = new RegExp(`^${OWN}(${FOLDERS})(?: folder)?$`, 'i').exec(s);
  if (m) return { known: m[1].toLowerCase().replace(/^download$/, 'downloads').replace(/^photos$/, 'pictures'), sure: true };
  m = new RegExp(`^${OWN}(?:folder (?:called|named) )?(.{2,60}?)( folder)?$`, 'i').exec(s);
  return m && !NOT_ONE.test(m[1]) && !/\b(?:bin|trash|list|clipboard|note|calendar|usb|stick|drive|cloud)\b/i.test(m[1]) ? { name: m[1].toLowerCase(), sure: !!m[2] || /folder (?:called|named)/i.test(s) } : null;
}

/** Which file: { words, ext, in, folder } or null when the words are no name. */
function fileSaid(said) {
  let s = said.trim().replace(/^["“](.*)["”]$/, '$1'), where = null, ext = null, folder = false;
  if (/^(?:it|that|that (?:file|one|document)|this one)$/i.test(s)) return { it: true };
  if (/^(?:the |my )?(?:last|latest|newest|most recent)(?: (?:thing|file|one))? (?:(?:that )?i (?:just )?downloaded|download(?:ed (?:file|thing))?)$/i.test(s)) return { latest: true };
  const at = new RegExp(`^(.+?)(?: that(?:'s| is))? (?:on|in|from|inside) ${OWN}(${FOLDERS})(?: folder)?$`, 'i').exec(s);
  if (at) [s, where] = [at[1], folderSaid(at[2]).known];
  s = s.replace(/^(?:(?:the|my|our|that|this|a) )+/i, '').replace(/^(?:file|document|folder)(?: that(?:'s| is))? (?:called|named) /i, (all) => ((folder = /^folder/i.test(all)), ''));
  if (NOT_ONE.test(s) || s.length > 80) return null;
  for (const [said2, is] of KINDS) if (said2.test(' ' + s)) { s = (' ' + s).replace(said2, '').trim() || s; ext = is; break; }
  if (/ folder$/i.test(s)) [s, folder] = [s.replace(/ folder$/i, ''), true];
  const words = split(s.replace(/\.(\w{2,4})$/, (all, e) => ((ext = new RegExp(`\\.${e}$`, 'i')), ''))).filter((w) => !/^(?:the|my|of|for|a|an|and|with|from|called)$/i.test(w));
  return words.length && words.length <= 8 && words.some((w) => w.length > 2) ? { words, ext, in: where, folder, said: s } : null;
}

const VERB = '(?:move|put|copy|send|throw|drop|stick|place|transfer|save a copy of)(?: over)?', TO = '(?:to|into|in to|in|onto|on to|on|over to|inside)';
const MOVE = new RegExp(`^(${VERB}) (.+)$`, 'i'), INTO = new RegExp(` ${TO} `, 'gi');
const RENAME = /^(?:rename|re-?title) (.+?) (?:to|as|into) (.+)$|^(?:change|set) the name of (.+?) to (.+)$|^(?:call|name) the (?:file|document) (.+?) (.+)$/i;
const DOUBLE = /^(?:duplicate|make (?:a |another |one )?(?:copy|duplicate) of) (.+)$/i;
const BIN = /^(?:delete|remove|bin|trash|recycle|get rid of|throw (?:away|out)|erase) (.+?)(?: from (?:my |the |this )?(?:pc|computer|laptop))?$/i;
const TOBIN = /^(?:put|move|send|throw) (.+?) (?:in|into|to) (?:the |my )?(?:recycle |recycling )?(?:bin|trash)$/i;
const CONTENT = /^(?:what(?:'s| is| do i have| have i got|'ve i got| files (?:are|do i have))(?: there)?|(?:list|show me|tell me|read me) (?:what(?:'s| is)|(?:all )?(?:the |my )?(?:files|things|stuff|documents)(?: (?:that are|i have))?))(?: saved| lying around)? (?:in|on|inside) (.+)$/i;
const LAST = /^(open|show(?: me)?|pull up|bring up|what(?:'s| is| was)|where(?:'s| is)|find) ((?:the |my )?(?:last|latest|newest|most recent)(?: (?:thing|file|one))? (?:(?:that )?i (?:just )?downloaded|download(?:ed (?:file|thing))?))$/i;

const OPEN = /^(?:open|show me|pull up|bring up|get me) ((?:the|my|our|that) .+)$/i;

/** @returns { do, what, to } or null. Whether there is such a file is only seen when it is looked for. */
function understand(text) {
  const t = tidy(text);
  // In a new name a comma or a question mark is part of what was said.
  if (t.length > 160 || (/[,;?]/.test(t) && !/^(?:rename|re-?title) [^,;?]+ (?:to|as|into) /i.test(t)) || /\b(?:and|then) (?:move|put|copy|delete|rename|open|send|make|tell|close|e-?mail|print)\b/i.test(t)) return null;
  let m = LAST.exec(t);
  if (m) return { do: 'last', open: /^(?:open|show|pull|bring)/i.test(m[1]) };
  if ((m = CONTENT.exec(t))) {
    const to = folderSaid(m[1]);
    return to && to.sure && !to.fresh ? { do: 'content', to } : null;
  }
  const one = (what, more) => { const file = fileSaid(what); return file && { what: file, ...more }; };
  if ((m = TOBIN.exec(t))) return one(m[1], { do: 'bin' });
  if ((m = RENAME.exec(t))) {
    const [what, name] = [m[1] || m[3] || m[5], m[2] || m[4] || m[6]];
    const to = spokenName(name);
    return to.name && one(what, { do: 'rename', name: to.name, off: to.off });
  }
  if ((m = MOVE.exec(t))) {
    // “The letter to the landlord into the flat folder”: the last word for a direction that has a folder after it is the one.
    const how = /copy/i.test(m[1]) ? 'copy' : 'move', ways = [...m[2].matchAll(INTO)].reverse().map((x) => [m[2].slice(0, x.index), folderSaid(m[2].slice(x.index + x[0].length))]).filter(([what, to]) => what && to);
    const [what, to] = ways.find(([, x]) => x.fresh) || ways.find(([, x]) => x.sure) || ways[0] || [];
    return to ? one(what, { do: 'shift', how, to }) : null;
  }
  if ((m = DOUBLE.exec(t))) return one(m[1], { do: 'double' });
  // Where there is more to the name than a name, something in a program is meant: “the row under the total”, “the picture that I pasted”.
  if ((m = BIN.exec(t))) { const file = one(m[1], { do: 'bin' }); return file && !/ (?:in|on|at|under|above|below|that|which|from) /i.test(` ${file.what.said || ''} `) ? file : null; }
  // “Show me the …” asks for all kinds of things: a file only with a short name.
  if ((m = OPEN.exec(t)) && !(/^show/i.test(t) && (/ (?:of|for|in|on|about) /i.test(m[1]) || m[1].split(' ').length > 5))) return one(m[1], { do: 'open' });
  return null;
}

/** Everything in their own folders, a few levels down, for as long as there is time. `cut` on the list: there was more than that. */
async function walk(dirs, { ms = LOOK_MS, until = Date.now() + ms } = {}) {
  const out = [], seen = new Set();
  let level = dirs;
  for (let i = 0; i < DEEP && level.length; i++) {
    const next = [];
    for (const d of level) {
      if (Date.now() > until || out.length > 20000) return Object.assign(out, { cut: true });
      if (seen.has(d)) continue;
      seen.add(d);
      for (const f of await inside(d).catch(() => [])) {
        if (f.link || COMING.test(f.name)) continue;
        out.push(f);
        if (f.dir && !/^(?:node_modules|appdata|venv|\..*)$/i.test(f.name)) next.push(f.file);
      }
    }
    level = next;
  }
  return out;
}

/** The same at once and only two levels deep, to know whether a sentence is about a file at all before anybody else reads it. */
function peek(dirs, ms = PEEK_MS) {
  const until = Date.now() + ms, out = [];
  let level = dirs;
  for (let i = 0; i < 2; i++) {
    const next = [];
    for (const d of level) {
      if (Date.now() > until) return out;
      let all = [];
      try { all = fs.readdirSync(d, { withFileTypes: true }); } catch {}
      for (const f of all) {
        if (f.isSymbolicLink() || COMING.test(f.name) || f.name.startsWith('.')) continue;
        const dir = f.isDirectory();
        out.push({ name: f.name, file: path.join(d, f.name), dir, time: 0 });
        if (dir && next.length < 80) next.push(path.join(d, f.name));
      }
    }
    level = next;
  }
  return out;
}

const parts = (name) => split(name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.\-()]+/g, ' ')).map(stem);
/** Those whose name has every word that was said. One that is called just so comes before one that is called so and more. */
function called(all, what) {
  const fits = (words) => {
    const want = words.map(stem);
    const hits = all.filter((f) => (what.folder ? f.dir : !f.dir) && (!what.ext || f.dir || what.ext.test(f.name))).map((f) => ({ ...f, path: f.file, mtime: f.time, has: parts(f.dir ? f.name : path.parse(f.name).name) }))
      .filter((f) => want.every((w) => f.has.some((x) => x === w || (w.length > 3 && x.startsWith(w)))));
    const just = hits.filter((f) => f.has.length === want.length);
    return just.length ? just : hits;
  };
  const got = fits(what.words), left = what.words.filter((w) => !/^(?:old|new|big|small|latest|last|first)$/i.test(w));
  return got.length || !left.length || left.length === what.words.length ? got : fits(left);
}

/**
 * @param deps { library, source() the document just found or opened, tools() the inside of ../parts/toolkit.js, talk, agent, journal(), open(file), reveal(file) }
 * @returns three skills for session.use(): what “it” is has to be known before the file tools take it for what is selected
 */
function namedSkills({ library, source, tools, journal, talk, open, reveal }) {
  let asked = null; // { wish, options, at } after “which one?”
  const request = () => talk.request || 0;

  async function folder(to, errands) {
    if (to.known) return errands.where.known()[to.known];
    if (to.it || /^new(?: one)?$/.test(to.name || '')) {
      const job = journal()?.jobs?.[0], step = job?.steps?.filter((s) => s.op === 'folder' && !s.failed && !s.undone).at(-1);
      if (step && Date.now() - (step.time || job.at || 0) < MADE_MS && (await fs.promises.stat(step.to).catch(() => null))?.isDirectory()) return step.to;
      return null;
    }
    return errands.found.folderFor(to.name).catch((e) => { if (e.missing) return null; throw e; });
  }
  const as = (errands, more) => Object.assign(Object.create(errands), more);

  /** @returns what to say, or null for the model */
  async function act(text, wish, chosen) {
    const { skill: tool, errands, toolkit } = tools() || {};
    if (!tool || !errands) return null;
    const { where } = errands;
    if (wish.do === 'content') {
      const dir = await folder(wish.to, errands);
      if (!dir) return null;
      const all = (await inside(dir)).filter((f) => !COMING.test(f.name)), files = all.filter((f) => !f.dir).sort((a, b) => b.time - a.time), subs = all.filter((f) => f.dir), many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
      const place = errands.at(dir).replace(/^./, (c) => c.toUpperCase());
      if (!all.length) return tool.told(toolkit.told(`${place} there is nothing.`, undefined, [], [], { show: dir }));
      const some = files.slice(0, 3).map((f) => `“${title(f)}”`), names = some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${some.at(-1)}` : some[0];
      const told = `${place}: ${[files.length && many(files.length, 'file'), subs.length && many(subs.length, 'folder')].filter(Boolean).join(' and ')}.${files.length ? files.length > 3 ? ` The newest are ${names}.` : ` ${names}.` : ` ${subs.slice(0, 3).map((f) => `“${f.name}”`).join(', ')}${subs.length > 3 ? ' and more' : ''}.`}`;
      return tool.told(toolkit.told(told, undefined, [], files.slice(0, 5).map((f) => toolkit.row(f.file, '')), { show: dir }));
    }
    const newest = async () => (await inside(where.known().downloads).catch(() => [])).filter((f) => !f.dir && !COMING.test(f.name)).sort((a, b) => b.time - a.time)[0];
    if (wish.do === 'last') {
      const got = await newest();
      if (!got) return { answer: 'Your Downloads folder has no file in it.' };
      const back = tool.told(await errands.do_newest({ kind: kindOf('files'), in: 'downloads' }));
      if (!wish.open) return back;
      if (runs(got.name)) return await reveal(got.file), { ...back, answer: `The newest is “${got.name}”. It’s a program, so I only show you where it is.`, voice: 'It’s a program, so I only show you where it is.' };
      await open(got.file);
      return { ...back, answer: `Here is “${got.name}”, your newest download.`, voice: 'Here you go.' };
    }

    // --- which file ---------------------------------------------------------------------------
    let file = chosen, guessed = false;
    if (!file && wish.what.it) file = source()?.path;
    if (!file && wish.what.latest) file = (await newest())?.file;
    let dir = null;
    if (wish.do === 'shift' && !wish.to.fresh) {
      dir = await folder(wish.to, errands);
      if (!dir) return null; // no such folder: it may be a list, a program or a page
    }
    if (!file && wish.what.words) {
      const known = where.known(), { home: _, ...own } = known, roots = wish.what.in ? [known[wish.what.in]] : [...new Set([...Object.values(own), ...where.cloud])];
      // Opening is only delayed by a look that finds nothing, so it is a short one.
      const there = await walk(roots, wish.do === 'open' ? { ms: 400 } : {}), all = called(there, wish.what).filter((f) => dir !== f.file), away = all.filter((f) => wish.do !== 'shift' || path.dirname(f.file) !== dir), hits = away.length ? away : all; // what lies there already is not meant
      // “Delete the logo” with a document in front is about what is in it, unless a file is called just that or they say where it lies.
      if (wish.do === 'bin' && !wish.what.in && !wish.what.ext && !wish.what.folder && !/^explorer$/i.test(errands.found.front()?.exe || '') &&
          !hits.some((f) => f.has.filter((w) => !/^\d+$/.test(w)).length <= wish.what.words.length)) return null;
      if (hits.length > 1) {
        const some = hits.sort((a, b) => b.time - a.time).slice(0, 4), alike = new Set(some.map((f) => f.name)).size < some.length || new Set(some.map(title)).size < some.length;
        asked = { wish, options: some, at: request() };
        const say = some.map((f) => `“${alike ? f.name : title(f)}” ${errands.at(path.dirname(f.file))}`);
        return { answer: `${hits.length > 4 ? 'Several' : ['', '', 'Two', 'Three', 'Four'][hits.length]} files fit: ${say.slice(0, -1).join(', ')} and ${say.at(-1)}. Which one?`, voice: `${hits.length > 4 ? 'Several' : ['', '', 'Two', 'Three', 'Four'][hits.length]} files fit. Which one?` };
      }
      file = hits[0]?.file;
      guessed = !!file && !!there.cut && wish.do !== 'open'; // others of that name may lie where there was no time to look
      if (!file && !wish.what.folder && !['bin', 'open'].includes(wish.do) && library) {
        const got = await look({ act: 'open', what: `the ${wish.what.said}` }, (q, o) => library.search(q, o)).catch(() => null);
        if (got?.open && await fs.promises.stat(got.open.path).catch(() => null)) [file, guessed] = [got.open.path, true];
      }
    }
    if (!file) return null; // the model can look at the screen
    const name = path.basename(file), pickOf = async () => ({ files: [file], names: `“${name}”`, folder: path.dirname(file) }), hands = as(errands, { picked: pickOf });
    if (wish.do === 'open') {
      if (runs(name)) await reveal(file);
      else await open(file);
      return { ...tool.told(toolkit.told('.', undefined, [file], [toolkit.row(file, '')])), answer: `Here is “${name}”.`, voice: 'Here you go.' };
    }
    const to = wish.to?.fresh ? { fresh: true, dir: wish.to.fresh } : { to: dir };
    return tool.work(text, { shift: wish.how === 'copy' ? 'Copying it' : 'Moving it', rename: 'Renaming it', double: 'Copying it', bin: 'To the Recycle Bin' }[wish.do], async (job) => {
      // Found by what is written in it and not by its name, or not all could be looked at: they hear which one it is before anything happens to it.
      if (guessed && wish.do !== 'bin' && !(await job.ask(`Do you mean “${name}”, ${errands.at(path.dirname(file))}?`, { always: true }))) return null;
      let got;
      if (wish.do === 'shift') got = await hands.do_shift({ how: wish.how, ...to }, job);
      else if (wish.do === 'double') got = await hands.do_double({}, job);
      else if (wish.do === 'bin') got = await hands.do_bin({}, job);
      else {
        const did = await errands.change(job, { act: 'rename', files: file, to: wish.name });
        if (!did) return null;
        if (!did.length) throw no(`It is called “${name}” already.`);
        got = toolkit.told(`“${name}” is called “${path.basename(did[0].to)}” now.${offSaid(wish.off)}`, `It’s called ${path.parse(did[0].to).name} now.`, [did[0].to], [toolkit.row(did[0].to, '')]);
      }
      return got && tool.told(got);
    });
  }

  /** Whether there is a file of that name: “open the sums thing” is for whoever knows what they call their programs. */
  const there = (what) => {
    const { errands } = tools() || {};
    if (!errands) return false;
    const known = errands.where.known(), { home: _, ...own } = known;
    return called(peek(what.in ? [known[what.in]] : [...new Set([...Object.values(own), ...errands.where.cloud])]), what).length > 0;
  };
  /** “Send the letter to Ana”, “rename the layer to sky”: said in the same form, and about no file or folder of theirs. Nobody has to wait for a search to find that out. */
  const ours = ({ what, to }) => {
    if (to?.name && !/^new(?: one)?$/.test(to.name) && !there({ words: split(to.name), folder: true })) return false;
    return !what?.words || !!to || !!(what.in || what.ext || what.folder) || there(what);
  };
  const does = (text, wish, chosen) => ({ care: wish.do === 'bin' ? 'certain' : 'soon', files: true, run: () => act(text, wish, chosen) });
  const idle = ({ wasAsked, running } = {}) => !wasAsked && !running;
  return [{
    order: 14.005, brief: true,
    /** “It” is the document that he has just found or opened, and not what is selected somewhere. */
    match(text, info = {}) {
      if (!idle(info) || info.practice) return null;
      const doc = source(), wish = doc && request() - doc.at <= 1 && understand(text);
      return wish && wish.what?.it && ours(wish) ? does(text, wish) : null;
    },
  }, {
    order: 61.9, brief: true,
    match(text, info = {}) {
      if (!idle(info)) return null;
      if (asked && request() - asked.at <= 1 && !info.practice) {
        const { wish, options } = asked, t = tidy(text), at = new RegExp(`^(?:the )?(?:one )?(?:that's |that is )?(?:on|in|from) ${OWN}(${FOLDERS})(?: folder)?$`, 'i').exec(t);
        const known = at && tools()?.errands.where.known()[folderSaid(at[1]).known], there = known ? options.filter((o) => path.dirname(o.file) === known) : [];
        const one = there.length === 1 ? there[0] : pick(t, options.map((o) => ({ ...o, path: o.file, mtime: o.time })));
        if (one) return { ...does(text, wish, one.file), run: () => ((asked = null), act(text, wish, one.file)) };
      }
      const wish = understand(text);
      return wish && !wish.what?.it && wish.do !== 'open' && ours(wish) ? does(text, wish) : null;
    },
  }, {
    order: 62.1, brief: true,
    /** “Open the trip plan”, when the search in documents has nothing of it, is not ready yet or is switched off: the name is enough. */
    match(text, info = {}) {
      const wish = idle(info) && understand(text);
      return wish && wish.do === 'open' && !wish.what.it && there(wish.what) ? does(text, wish) : null;
    },
  }];
}

module.exports = { namedSkills, understand, called, walk };
