'use strict';
// The small jobs with files that people have all day: "make a folder called bills", "move the PDFs from downloads to
// documents", "find the video I downloaded last week", "sort these by date". Understood here, and done on this PC by
// the same careful hands as everything else with files (../undo/disk.js), so each of them can be taken back.
// Only whole sentences count. Whatever has more to it is for the others.
const { Opened } = require('../opening');
const fs = require('fs');
const path = require('path');
const { KINDS, kindOf } = require('./kinds');
const { meant } = require('./found');
const { size } = require('./toolkit');
const { clues } = require('../library/clues');
const { inside, clean } = require('../undo/pick');
const hands = require('../undo/hands');
const bin = require('../undo/bin');

/** Words that one of these may be in, for whom looking closer would cost time. */
const HINT = /\b(?:videos?|clips?|recordings?|songs?|music|installers?|presentations?|undelete|deleted|binned|usb|memory stick|flash drive|icons?|thumbnails?|details|spaces|underscores?|sort|arrange|order|view|this|that|those|everything)\b/i;
const VIDEO = /\.(?:mp4|mov|mkv|avi|wmv|m4v|webm)$/i, SOUND = /\.(?:mp3|wav|flac|m4a|aac|ogg|wma)$/i, PROGRAM = /\.(?:exe|msi|msix|msixbundle|appx|appinstaller)$/i, WORD = /\.(?:docx?|docm|rtf|odt)$/i, SLIDES = /\.(?:pptx?|ppsx?|odp)$/i;
const MORE = [
  [/^(?:screen ?shots?|screen ?grabs?)$/, { kind: 'picture', ext: KINDS.picture.ext, one: 'screenshot', many: 'screenshots', shot: true }],
  [/^(?:videos?|video files?|movies?|clips?|recordings?)$/, { kind: 'file', ext: VIDEO, one: 'video', many: 'videos' }],
  [/^(?:songs?|music(?: files?)?|audio files?|mp3s?)$/, { kind: 'file', ext: SOUND, one: 'song', many: 'songs' }],
  [/^(?:installers?|set ?up files?|installation files?|exes?|exe files?)$/, { kind: 'file', ext: PROGRAM, one: 'installer', many: 'installers' }],
  [/^word (?:files?|documents?|docs?)$/, { kind: 'office', ext: WORD, one: 'Word document', many: 'Word documents' }],
  [/^(?:power ?points?|power ?point (?:files?|presentations?)|presentations?)$/, { kind: 'office', ext: SLIDES, one: 'presentation', many: 'presentations' }],
  [/^folders?$/, { kind: 'folder', ext: /./, one: 'folder', many: 'folders' }],
];
const THING = '(?:screen ?(?:shot|grab)|video(?: file)?|movie|clip|recording|song|music file|audio file|mp3|installer|set ?up file|installation file|exe(?: file)?|word (?:file|document|doc)|power ?point(?: (?:file|presentation))?|presentation|folder|pdf(?: (?:file|document))?|photo|picture|image|pic|(?:jpe?g|png|webp|heic|gif)(?: file)?|csv(?: file)?|excel(?: (?:file|sheet))?|spread ?sheet|zip(?: file)?|document|doc|file)';
const PLACE = '(?:desktop|documents|downloads?|pictures|photos|music|videos|onedrive|home folder)', FOLDER = `(?:(?:my |the |our )?(?<at>${PLACE})(?: folder)?|(?<here>here|this folder|the current folder)|(?:my |the )?(?<named>[\\w &'-]{2,40}?) folder)`;
const at = (n) => FOLDER.replace(/<(at|here|named)>/g, (_, x) => `<${x}${n}>`);
const re = (s) => new Opened(`^${s}$`, 'i');

/** "excel files" to the kind of file, with the words for one and for many of them. */
function thing(said) {
  const s = said.toLowerCase().replace(/^(?:all|every|each|of|the|my|any|some|those|these|other| )+ /, '').trim(), own = MORE.find(([r]) => r.test(s))?.[1];
  if (own) return { ...own, plural: /s$|music/.test(s) };
  if (/^(?:everything|all|stuff|things)$/.test(s)) return { kind: 'file', ext: /./, one: 'file', many: 'files', plural: true, every: true };
  const k = kindOf(s);
  return k && { ...k, one: /^excel/.test(s) ? 'Excel file' : KINDS[k.kind].one, many: /^excel/.test(s) ? 'Excel files' : KINDS[k.kind].many };
}
/** The folder out of one of those groups: 'downloads', 'here', or a name. */
const spot = (g, n = '') => (g[`here${n}`] ? 'here' : (g[`at${n}`] || g[`named${n}`] || '').toLowerCase().replace(/^download$/, 'downloads').replace(/^photos$/, 'pictures').replace(/^home folder$/, 'home'));

const NAMED = `(?:,? (?:and )?(?:call(?:ed)?|named?|with the name)(?: it)? "?(?<name>[^"]{1,60}?)"?)`;
const NEW = [
  re(`(?:make|create|add|start|new|do|give)(?: me)? (?:a |an |another |one )?(?:new |empty )*folder(?: (?:in|on|inside|to) ${at(1)})?${NAMED}?(?: (?:in|on|inside|to) ${at(2)})?`),
  re(`(?:make|create|add)(?: me)? (?:a |an |another )?(?:new )?"?(?<name>[\\w&'-]{2,30})"? folder(?: (?:in|on|inside) ${at(1)})?`),
  re(`new folder(?: (?:in|on) ${at(1)})?${NAMED}?`),
];
const THESE = "(?:these|those|this|that|them|it|the selected(?: \\w+)?|(?:these|those|this|that|all of these|all of those|all these|both(?: of)?(?: these)?|the selected) (?:\\d+ )?(?:selected )?(?:files?|ones?|documents?|pdfs?|photos?|pictures?|images?|videos?|things|items|folders?|spreadsheets?))";
const INTO = new RegExp(`^(.+?),? (?:and|then|and then) (?:move|put|drop|throw|place|copy) (${THESE}|everything|all of (?:it|these)) (?:in|into|in to|inside|to)(?: (?:it|there|that folder|the folder|that))?$`, 'i');
const MOVE = '(?<how>move|put|send|transfer|throw|drop|shift|stick|copy|back up|duplicate|place)(?: over)?', TO = '(?:to|into|in to|onto|on to|in|on|over to|inside)';
const NEWDIR = `(?:a |one |its own |their own )?(?:new |separate |single |own )?folder(?: ${TO.replace('(?:', '(?:')} ${at(4)})?(?:,? (?:called|named|with the name) "?(?<dir>[^"]{1,60}?)"?)?(?: (?:in|on) ${at(5)})?`;
const STICK = '(?:(?:a|the|my|that|this) )?(?:usb(?: ?(?:stick|drive|key|flash drive))?|flash ?drive|thumb ?drive|memory stick|stick|external (?:drive|disk|hard drive)|sd card)|(?:the |my )?(?:drive (?<letter>[d-z])|(?<letter2>[d-z])(?: drive|:))';
const DEST = `(?:${NEWDIR}|(?<stick>${STICK})|${at(3)})`;
const WHAT = `(?:(?:all(?: of)? |every |any )?(?:the |my |of )*(?<things>${THING}s?|everything|all|stuff|things|music|music files)(?: that(?:'s| is| are))? (?:in|on|from|out of|inside|off) ${at(1)}|(?:all(?: of)? )?(?:the |my )+(?<loose>screen ?shots)|(?<these>${THESE}))`;
const MOVES = re(`${MOVE} ${WHAT} ${TO} ${DEST}`);
const MONTHS = re(`(?:put|sort|move|file|organi[sz]e|group) (?<these>${THESE}|(?:the|my) (?:photos|pictures|files|images)(?: here| in this folder)?) (?:in|into|to|in to) (?:different |separate |sub ?)*folders?(?: (?:by|for each|for every|per))(?: the)? (?<by>month|year|date|day|kind|type)s?(?: (?:they were|it was) taken)?`);
const COPY = [re(`duplicate (?<these>${THESE})`), re(`(?:make|create|do) (?:a |another |one )?(?:copy|duplicate) of (?<these>${THESE})`), re('copy this file here|make a copy of this file here')];
const DELETE = re(`(?:delete|remove|bin|trash|recycle|get rid of|throw (?:away|out)|erase)(?: all)? (?:${WHAT}(?: ${TO} (?:the )?(?:recycle )?(?:bin|trash))?)`);
const TOBIN = re(`(?:put|move|send|throw) ${WHAT} (?:in|into|to) the (?:recycle |recycling )?(?:bin|trash)`);
const WHOLE = /\b(?:files?|ones|documents?|pdfs?|photos?|pictures?|images?|videos?|things|items|folders?|spreadsheets?|screen ?shots?)\b/i; // says itself that it is about files
const RESTORE = [
  re("(?:restore|recover|undelete|bring back|get back|rescue|put back)(?: (?:the|that|my|a|those|these))?(?: last)? (?:files?|photos?|pictures?|documents?|folders?|things?|one|pdfs?)(?: (?:that|which))?(?: (?:i|we))?(?: (?:have|'ve))?(?: (?:just|last|accidentally))* (?:deleted|removed|binned|threw away|trashed|threw out)(?: (?:by accident|accidentally|just now))?"),
  re("(?:oh no |oops |damn )?i(?:'ve| have)?(?: just)?(?: accidentally)? (?:deleted|binned|threw away) (?:the wrong|a|that|the|my) (?:files?|photos?|folders?|documents?)(?: by (?:accident|mistake))?,? (?:get|bring|put) (?:it|them) back"),
  re('undelete(?: (?:it|that|that file|the file))?|(?:get|bring) (?:that|the) (?:deleted )?file back'),
];

const BY = '(?:date|name|size|type|kind|time|age|newest|oldest|biggest|largest|smallest|date modified|modified|alphabetically|alphabetical order)';
const SORT = re(`(?:sort|order|arrange|list)(?: (?:all )?(?:these|those|this|the|my|it|them|everything))?(?: (?:files?|photos?|pictures?|folder|list|documents|items|videos))?(?: here| in here| in this folder)? (?:by|in|from|with the)? ?(?:the |their |file )*(?<by>${BY})(?: (?:order|first|modified|created|to \\w+))*(?:,? ?(?:with the )?(?<first>newest|oldest|latest|biggest|largest|smallest)(?: (?:first|on top|at the top))?)?`);
const VIEW = [
  [re("(?:show|view|make|display|see|give me|turn|change)(?: (?:these|those|the|this|my|them|it|everything|all))*(?: (?:files|photos|pictures|folder|icons|thumbnails|view))?(?: (?:as|in|to|into|with))?(?: (?:an?|the))? ?(?<size>extra large|very big|huge|big|bigger|large|larger|medium|small|smaller|tiny) (?:icons|thumbnails|pictures|previews)"), (m) => m.groups.size],
  [re('(?:make|turn) (?:the |these |those |my )*(?:icons|thumbnails|previews) (?:a (?:bit|little|lot) |much )?(?<size>extra large|huge|big|bigger|large|larger|medium|small|smaller|tiny)'), (m) => m.groups.size],
  [re('(?:show|view|switch|change|put|see)(?: (?:these|those|the|this|my|me|them|it))*(?: (?:files|folder|photos|pictures))? (?:as|in|to|into)(?: (?:an?|the))? (?<view>details?|list|tiles?)(?: view)?|(?:(?:show|use|switch to|change to|go to|give me) )?(?:the |a )?(?<view2>details|list|tiles) view'), (m) => (m.groups.view || m.groups.view2).toLowerCase().replace(/^(detail|tile)$/, '$1s')],
];
const ICONS = { 'extra large': 256, 'very big': 256, huge: 256, big: 96, bigger: 'up', large: 96, larger: 'up', medium: 48, small: 16, smaller: 'down', tiny: 16, list: 'list', details: 'details', tiles: 'tiles' };

const WHEN = "(?: (?:from|of|in|on|since) .{3,30}| (?:today|yesterday|last (?:week|month|year|night|summer|winter|spring|autumn|fall)|this (?:week|month|year|morning))| .{3,10} ago)";
const I = "(?: (?:that |which )?(?:i|i've|i have|we)(?: just| last)? (?:downloaded|took|made|saved|got|recorded))";
const FIND = re(`(?:find|show|show me|find me|get|get me|list|look for|where(?:'s| is| are)|bring up|pull up|locate|search for)(?: me)?(?: (?<all>all(?: of)?|every))?(?: (?:the|my|that|those|any|a))*(?: (?<newest>newest|latest|last|most recent))? (?<things>${THING}s?|music)(?<i>${I})?(?: (?:in|on|from) ${at(1)})?(?<when>${WHEN})?(?<i2>${I})?(?<when2>${WHEN})?`);
// "From last year in my documents": the time may stand before the place as well.
const ENDS = new RegExp(`^(.+?) (?:in|on) ${at(1)}$`, 'i');
const NEWEST = [
  re(`(?:which|what)(?: (?<things>${THING}))? (?:is|was) (?:the )?(?<order>newest|latest|most recent|oldest)(?: (?:one|file))? (?:in|on) ${at(1)}`),
  re(`(?:what(?:'s| is| was)|which is|show me|find)(?: the| my)* (?<order>newest|latest|most recent|oldest|last) (?<things>${THING}|thing) (?:in|on|from) ${at(1)}`),
];
const COUNT = re(`(?:how many|count(?: how many)?)(?: (?:the|my))* (?<things>${THING}s?|things|items) (?:are|do i have|have i got|is|there are|i have)?(?: there)? ?(?:in|on|inside) ${at(1)}(?: right now)?`);
const WHERE = [
  [re("(?:where (?:did|do|does) (?:my |the |that |all )*(?:last )?screen ?shots? (?:go|end up|get saved)|where (?:are|is) (?:my |the |all )*screen ?shots?(?: (?:saved|stored|kept|i just took))?|open (?:my |the )?screen ?shots?(?: folder)?)"), 'shots'],
  [re('where (?:did|do|does) (?:my |the |all )*(?:last )?(?:downloads?|downloaded files|files i download|things i download) (?:go|end up|get saved)|where (?:are|is) (?:my |the )?(?:downloads|downloaded files)(?: (?:saved|stored|kept))?'), 'downloads'],
];
const ABOUT = re("(?:open|show(?: me)?|go to|find|where(?:'s| is)|pull up|bring up) (?:the |my |that )?folder (?:with|for|about|called|named|where i (?:keep|have|put)|that has|containing)(?: (?:all|my|the|our))* (?<of>[\\p{L}\\d][\\p{L}\\d '&-]{1,40}?)(?: (?:stuff|things|files|papers|documents|in it))?".replace(/\\p\{L\}/g, 'a-zà-ž'));

const NAMES = '(?:(?:all )?(?:the |these |those |their |of )*(?:file ?names?|names?(?: of (?:these|those|the|all(?: of)? (?:these|those|the))(?: \\w+)?(?: files| photos| pictures)?)?|files|photos|pictures))';
const RENAMES = [
  [re(`(?:replace|change|swap|turn) (?:all )?(?:the )?spaces? (?:with|to|into|for|by) (?<to>underscores?|dashes|hyphens|dots|nothing)(?: in ${NAMES})?`), (m) => `{name/ /${{ u: '_', d: '-', h: '-', n: '' }[/^dots/i.test(m.groups.to) ? '.' : m.groups.to[0].toLowerCase()] ?? '.'}}`],
  [re(`(?:replace|change|swap|turn) (?:all )?(?:the )?underscores? (?:with|to|into|for|by) (?<to>spaces?|dashes|hyphens)(?: in ${NAMES})?`), (m) => `{name/_/${/^s/i.test(m.groups.to) ? ' ' : '-'}}`],
  [re(`(?:add|put) (?:the |a )?(?:date|dates|day)(?: (?:they were|it was) taken)? (?:to|in|into|in front of|before|at the (?:start|beginning|front) of) ${NAMES}`), () => '{date} {name}'],
  [re(`(?:make|turn|change|put) ${NAMES} (?:in |into |to )?(?:all )?lower ?case`), () => '{lower}'],
  [re(`(?:make|turn|change|put) ${NAMES} (?:in |into |to )?(?:all )?(?:upper ?case|capitals|all caps)`), () => '{upper}'],
];
const STALE = re(`(?:(?:find|show(?: me)?|list|look for|are there|do i have|which are)(?: me)? (?:any |all |the |my )*(?:very |really )?(?:old|unused|forgotten|outdated) files|(?:which|what) files (?:do i not|don't i|haven't i|have i not) (?:use|need|open(?:ed)?|used|touched)|files i (?:don't|never|haven't) (?:use|used|open|opened|touch|touched|need))(?: (?:that )?i (?:don't|do not|never|no longer|haven't) (?:use|used|need|open|opened|touch|touched)(?: any ?more| in (?:ages|years|a year|a long time))?| any ?more)?(?: (?:in|on) ${at(1)})?`);
const NOSIZE = re("(?:resize|make smaller|scale(?: down)?) (?:all )?(?:of )?(?:the |these |those |my )*(?:photos?|pictures?|images?)(?: (?:in|on) (?:this folder|here|the folder))?");
const ZIPTO = new RegExp(`^(zip .+?|compress .+? into a zip)(?:,? and (?:then )?(?:put|save|move|place|drop) (?:it|them|that|the zip(?: file)?)(?: (?:in|on|to|into|onto))? | (?:to|onto) )${FOLDER}$`, 'i');

const POINTED = new RegExp(`^${THESE}$`, 'i');
/** What "these" are, for ./found.js. Without the word "files" it takes a window of files in front. */
function these(said, folder) {
  if (!POINTED.test(said) || (!folder && !WHOLE.test(said))) return null;
  const one = /^(?:this|that|it|the selected (?:file|one)|(?:this|that) \w+)$/i.test(said), w = meant(said.replace(/ (?:ones?|things|items|videos?|folders?)$/i, (x) => (/one|video|folder/i.test(x) && one ? ' file' : ' files')));
  return w && { ...w, pointed: true, many: !one, loose: !WHOLE.test(said), any: !w.kind || w.kind === 'file' };
}

/**
 * @param s the sentence without its wrapping, see tidy() in ./wishes.js
 * @param folder whether File Explorer is in front
 * @returns { do: … } or null
 */
function understand(s, { folder = false } = {}) {
  let m;
  if (s.length < 120 && (m = STALE.exec(s))) return { do: 'stale', in: spot(m.groups, 1) }; // the only one with a "don't"
  if (s.length < 4 || s.length > 180 || /[;\n?]|\b(?:not|don't|except|but|unless|if|every (?:day|time|week)|whenever|e-?mail|attach|message)\b/i.test(s)) return null;
  if ((m = INTO.exec(s)) && /folder/i.test(m[1])) {
    const made = folderIn(m[1]), what = /^(?:everything|all)/i.test(m[2]) ? null : these(m[2], folder);
    return made?.name && what && { do: 'shift', how: / copy /i.test(s) ? 'copy' : 'move', what, dir: made.name, base: made.in || (folder ? 'here' : ''), fresh: true };
  }
  if ((m = folderIn(s))) return m.name || folder ? { do: 'folder', ...m, in: m.in || (folder ? 'here' : '') } : null;
  if ((m = MONTHS.exec(s))) {
    const { by } = m.groups, what = these(/^(?:the|my) /i.test(m.groups.these) ? 'these photos' : m.groups.these, folder);
    return folder && what ? { do: 'months', by: by.toLowerCase(), what } : null;
  }
  if ((m = TOBIN.exec(s) || DELETE.exec(s))) {
    const w = whatIn(m.groups, folder);
    // "It" and "that" may be anything that was just spoken of; "this" is what is selected.
    return w && !/^(?:it|that|them)$/i.test(m.groups.these || '') ? { do: 'bin', ...w } : null;
  }
  if ((m = MOVES.exec(s))) {
    const g = m.groups, w = whatIn(g, folder), copy = /^(?:copy|back up|duplicate)$/i.test(g.how);
    if (!w || (/^(?:in|on)$/i.test(s.slice(-1)) && !g.dir)) return null;
    const to = g.stick ? { stick: (g.letter || g.letter2 || '').toUpperCase() || true } : /folder/i.test(s) && !spot(g, 3) ? { dir: g.dir || '', base: spot(g, 5) || spot(g, 4), fresh: true } : { to: spot(g, 3) };
    if (to.fresh && !to.dir && !w.shot) return null; // a folder without a name: which one is for them to say
    if (!to.fresh && !to.stick && !to.to) return null;
    if (/^(?:it|that|this)$/i.test(g.these || '') && !folder) return null;
    return { do: 'shift', how: copy ? 'copy' : 'move', ...w, ...to };
  }
  for (const r of COPY) if ((m = r.exec(s))) {
    const what = these(m.groups?.these || 'this file', folder);
    return what ? { do: 'double', what } : null;
  }
  if (RESTORE.some((r) => r.test(s))) return { do: 'restore' };
  for (const [r, to] of RENAMES) if ((m = r.exec(s))) return folder ? { do: 'rename', to: to(m), what: { ...meant('these files'), pointed: true } } : null;
  if (folder) {
    if ((m = SORT.exec(s))) {
      const by = m.groups.by.toLowerCase(), first = (m.groups.first || (/est$/.test(by) ? by : '')).toLowerCase();
      const key = /name|alpha/.test(by) ? 'name' : /size|big|larg|small/.test(by) ? 'size' : /type|kind/.test(by) ? 'type' : 'date';
      return { do: 'arrange', sort: key, down: first ? /new|lat|big|larg/.test(first) : key === 'date' || key === 'size' };
    }
    for (const [r, get] of VIEW) if ((m = r.exec(s))) return { do: 'arrange', view: ICONS[get(m).toLowerCase()] };
    if (NOSIZE.test(s)) return { do: 'nosize' };
  }
  if ((m = ZIPTO.exec(s))) return { do: 'zipto', zip: m[1], to: spot(m.groups) };
  // --- looking ---
  if (/ (?:and|then) /i.test(s)) return null; // there is more to it than looking
  for (const [r, what] of WHERE) if (r.test(s)) return { do: 'where', what };
  if ((m = COUNT.exec(s))) return { do: 'count', kind: thing(m.groups.things), in: spot(m.groups, 1) };
  for (const r of NEWEST) if ((m = r.exec(s))) return { do: 'newest', old: /old/i.test(m.groups.order), kind: thing(m.groups.things && m.groups.things !== 'thing' ? m.groups.things : 'file'), in: spot(m.groups, 1) };
  if ((m = ABOUT.exec(s)) && !/^(?:my|the|it|this|that|me|you)$/i.test(m.groups.of)) return { do: 'open', about: m.groups.of };
  if ((m = FIND.exec(s))) {
    const g = m.groups, kind = thing(g.things), then = `${g.when || ''} ${g.when2 || ''}`, ends = !spot(g, 1) && ENDS.exec(then.trim()), day = ends ? ends[1] : then;
    const when = clues(day).when || season(day), loaded = /download|got/i.test(`${g.i || ''}${g.i2 || ''}`), place = spot(ends ? ends.groups : g, 1);
    if (!kind || kind.kind === 'folder' || ((g.when || g.when2) && !when)) return null;
    // "Find the file" says nothing; "find my resume" and "the lease" are for those who read the documents.
    const plain = kind.kind === 'file' && kind.one === 'file';
    if (!when && !loaded && !place && !(kind.plural && !plain && (g.all || /screen/i.test(g.things)))) return null;
    if (plain && !loaded && !place) return null;
    return { do: 'find', kind, when, in: place || (loaded ? 'downloads' : ''), one: !kind.plural, newest: !!g.newest };
  }
  return null;
}

/** "Make a new folder on my desktop called bills" to { name, in } */
function folderIn(s) {
  for (const r of NEW) {
    const m = r.exec(s);
    if (!m) continue;
    const g = m.groups, name = clean((g.name || '').replace(/^(?:the|a|an) (?=\S+$)/i, '')).trim();
    if (g.name && (!name || /^(?:it|that|this|new|empty|another|the|my|a|an|different|separate|shared)$/i.test(name) || / (?:and|then) (?:put|move|copy|open|add)\b/i.test(name))) return null;
    return { name: name && name.charAt(0).toUpperCase() + name.slice(1), in: spot(g, 1) || spot(g, 2) };
  }
  return null;
}
/** What is to be moved, copied or thrown away. */
function whatIn(g, folder) {
  if (g.these) {
    const what = these(g.these, folder);
    return what && { what };
  }
  if (g.loose) return { kind: thing('screenshots'), shot: true };
  const kind = g.things && thing(g.things), place = spot(g, 1);
  return kind && place ? { kind, in: place } : null;
}

/** "Last summer": its months, in the north and nearly so in the south, where nobody here is asked where they live. */
function season(text, now = Date.now()) {
  const m = /\b(?:last|this|from the|in the) (summer|winter|spring|autumn|fall)\b/i.exec(text);
  if (!m) return null;
  const from = { spring: 2, summer: 5, autumn: 8, fall: 8, winter: 11 }[m[1].toLowerCase()], d = new Date(now);
  let y = d.getFullYear();
  if (new Date(y, from + 3, 1) > d) y--;
  return { from: +new Date(y, from, 1), to: +new Date(y, from + 3, 1), names: [] };
}

const no = (message) => Object.assign(new Error(message), { said: true });
const pass = () => Object.assign(new Error('not for here'), { said: true, pass: true });
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const SHOT = /screen ?shot|bildschirmfoto|capture d|snip/i;
const COMING = /\.(?:crdownload|part|tmp|partial|opdownload)$/i;

class Errands {
  /** @param deps toolkit, found, where, arrange(change) of ./explorer.js, sticks() the plugged in drives [{ drive, name }], open(folder) */
  constructor(deps) {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(deps));
  }

  can(wish) {
    return typeof this[`do_${wish.do}`] === 'function';
  }
  /** @returns what ./toolkit.js gives too: { said, voice, files, card, show }, or null after a no */
  run(wish, job) {
    return this[`do_${wish.do}`](wish, job);
  }

  /** "in Downloads", "on your desktop" */
  at(dir) {
    const name = this.where.name(dir);
    return /^desktop$/i.test(name) ? 'on your desktop' : `in ${name}`;
  }

  // --- which files -------------------------------------------------------------------------------------------
  /** All of a kind in a folder. */
  async of(kind, dir) {
    const all = (await inside(dir).catch(() => { throw no(`I can’t look into ${this.where.name(dir)}.`); })).filter((f) => !COMING.test(f.name));
    if (kind.kind === 'folder') return all.filter((f) => f.dir);
    return all.filter((f) => (kind.every || !f.dir) && (f.dir || kind.ext.test(f.name)) && (!kind.shot || SHOT.test(f.file)));
  }
  /** Where screenshots end up: the folder of Windows for them, and what lies about on the desktop. */
  async shots() {
    const { pictures, desktop } = this.where.known(), home = path.join(pictures || '', 'Screenshots'), kind = thing('screenshots');
    const all = (await Promise.all([home, path.join(pictures || '', 'Bob'), pictures, desktop].filter(Boolean).map((d) => this.of(kind, d).catch(() => [])))).flat();
    return { all: all.sort((a, b) => b.time - a.time), home };
  }
  async picked(wish) {
    if (wish.shot) return { files: (await this.shots()).all.map((f) => f.file), names: 'your screenshots' };
    if (wish.what) {
      const got = await this.found.find({ ...wish.what, kind: wish.what.kind || 'file', ext: wish.what.any ? /./ : wish.what.ext }), n = got.files.length;
      return { ...got, names: n === 1 ? `“${path.basename(got.files[0])}”` : count(n, 'file') };
    }
    const dir = await this.found.folderFor(wish.in), all = await this.of(wish.kind, dir);
    if (!all.length) throw no(`There ${wish.kind.many === 'files' ? 'is nothing' : `are no ${wish.kind.many}`} ${this.at(dir)}.`);
    return { files: all.map((f) => f.file), names: wish.kind.every ? `everything ${this.at(dir)}` : count(all.length, wish.kind.one, wish.kind.many), dir };
  }

  /** One plan of ../undo/disk.js, with the questions it takes. @returns the steps that were done, or null after a no */
  async change(job, cmd, { ask = '', always = false } = {}) {
    const done = [], disk = this.toolkit.disk({ note: (s) => (done.push(s), job.log.note(s)), mark: job.log.mark });
    const plan = await disk.plan(cmd).catch((e) => { throw no(`${e.message.charAt(0).toUpperCase()}${e.message.slice(1)}.`); });
    if (!plan.count) return Object.assign([], { said: plan.say });
    await this.toolkit.review?.disk?.(plan, job.signal);
    const question = always || ask ? ask || plan.question || plan.short : plan.question || (job.check ? plan.short : '');
    if (question && !(await job.ask(question, { always }))) return null;
    const said = await plan.run(job.signal);
    return Object.assign(done.filter((s) => !s.failed && s.op !== 'folder'), { said, all: plan.count, dirs: done.filter((s) => s.op === 'folder').map((s) => s.to) });
  }

  // --- folders ------------------------------------------------------------------------------------------------
  async do_folder({ name, in: said }, job) {
    const parent = await this.found.folderFor(said || 'desktop'), disk = this.toolkit.disk(job.log), to = name ? path.join(parent, name) : await hands.free(path.join(parent, 'New folder'));
    const plan = await disk.plan({ act: 'folder', to }).catch((e) => { throw no(`${e.message.charAt(0).toUpperCase()}${e.message.slice(1)}.`); });
    const as = path.basename(to), where = this.at(parent);
    if (!plan.count) return this.toolkit.told(`There is a folder called “${as}” ${where} already.`, 'It’s there already.', [], [], { show: to });
    if (job.check && !(await job.ask(plan.short))) return null;
    await plan.run();
    return this.toolkit.told(`The folder “${as}” is ${where}.`, `Done, the folder ${as} is ${where}.`, [], [this.toolkit.row(to, `${where}`, { kind: 'folder' })], { show: to });
  }

  async do_shift(wish, job) {
    const got = await this.picked(wish), copy = wish.how === 'copy';
    let to;
    if (wish.stick) {
      const all = await this.sticks(), one = wish.stick === true ? all : all.filter((s) => s.drive === wish.stick);
      if (!one.length) throw no(wish.stick === true ? 'I see no USB stick. Plug it in and ask me again.' : `I see no drive ${wish.stick}.`);
      if (one.length > 1) throw no(`There are ${one.length}: ${list(one.map((s) => (s.name ? `${s.name} (${s.drive})` : `drive ${s.drive}`)))}. Say “copy these to drive ${one[0].drive}”, for example.`);
      to = `${one[0].drive}:\\`;
    } else if (wish.fresh) {
      if (wish.shot && !wish.dir) {
        const { home } = await this.shots();
        got.files = got.files.filter((f) => path.dirname(f) !== home);
        if (!got.files.length) return this.toolkit.told(`Your screenshots are all in one folder already, ${this.where.short(home)}.`, 'They are in one folder already.', [], [], { show: home });
        to = home;
      } else {
        const base = wish.base ? await this.found.folderFor(wish.base) : got.dir || got.folder || path.dirname(got.files[0]);
        to = path.join(base, clean(wish.dir).replace(/^./, (c) => c.toUpperCase()));
        got.files = got.files.filter((f) => f !== to);
      }
    } else to = await this.found.folderFor(wish.to);
    if (!got.files.length) throw no('There is nothing to move there.');
    const goal = this.at(to), many = wish.kind?.every && got.files.length > 3;
    const did = await this.change(job, { act: wish.how, files: got.files.join(' | '), to }, { ask: many ? `${copy ? 'Copy' : 'Move'} ${count(got.files.length, 'thing')} from ${this.where.name(got.dir)} to “${this.where.name(to)}”?` : '' });
    if (!did) return null;
    if (!did.length) return this.toolkit.told(copy ? `The same ${got.files.length === 1 ? 'file is' : 'files are'} ${goal} already.` : `${got.files.length === 1 ? 'It is' : 'They are'} ${goal} already.`, undefined, [], [], { show: to });
    const n = did.length, one = path.basename(did[0].to), left = did.all - n;
    return this.toolkit.told(`${n === 1 ? `“${one}” is` : `${count(n, 'file')} are`} ${goal} now${copy ? (n === 1 ? ', and the original stays where it was' : ', and the originals stay where they were') : ''}.${left > 0 ? ` ${count(left, 'file')} could not be ${copy ? 'copied' : 'moved'}.` : ''}`, `Done, ${n === 1 ? 'it’s' : 'they’re'} ${goal}.`, did.map((s) => s.to), did.slice(0, 5).map((s) => this.toolkit.row(s.to, '')), { show: to });
  }

  async do_months({ by, what }, job) {
    const got = await this.picked({ what }), base = got.folder || path.dirname(got.files[0]);
    if (/kind|type/.test(by)) throw pass();
    const pattern = { month: '{year}-{month}', year: '{year}' }[by] || '{date}';
    const did = await this.change(job, { act: 'move', files: got.files.join(' | '), to: path.join(base, pattern) }, { ask: got.files.length > 1 ? `Put ${count(got.files.length, 'file')} into folders, one for each ${by === 'date' ? 'day' : by}?` : '' });
    if (!did) return null;
    const dirs = [...new Set(did.map((s) => path.dirname(s.to)))];
    if (!did.length) throw no(did.said || 'nothing was moved');
    return this.toolkit.told(`${count(did.length, 'file')} ${did.length === 1 ? 'is' : 'are'} in ${count(dirs.length, 'folder')} now: ${list(dirs.slice(0, 4).map((d) => path.basename(d)))}${dirs.length > 4 ? ' and more' : ''}.`, `Done, ${count(dirs.length, 'folder')}.`, [], dirs.slice(0, 5).map((d) => this.toolkit.row(d, count(did.filter((s) => path.dirname(s.to) === d).length, 'file'), { kind: 'folder' })), { show: base });
  }

  async do_double({ what }, job) {
    const got = await this.picked({ what });
    if (job.check && !(await job.ask(`Make a copy of ${got.names}?`))) return null;
    const made = [], used = new Set();
    for (const from of got.files) {
      if (job.signal?.aborted) break;
      const { dir, name, ext } = path.parse(from), dirAs = (await fs.promises.stat(from).catch(() => null))?.isDirectory();
      if (dirAs) throw no('I copy files, and that is a folder. Say where to, such as “copy this folder to documents”.');
      await this.where.check(from);
      const to = await hands.free(path.join(dir, `${name} - Copy${ext}`), used), step = job.log.note({ op: 'made', how: 'copy', from, to, time: Date.now() });
      used.add(to.toLowerCase());
      try {
        await hands.copy(from, to);
        job.log.mark(step, { stamp: await hands.stamp(to) });
        made.push(to);
      } catch (e) {
        job.log.mark(step, { failed: true });
        if (!made.length) throw no(`${e.message}.`);
      }
    }
    return this.toolkit.told(made.length === 1 ? `The copy is called “${path.basename(made[0])}”.` : `${count(made.length, 'copy', 'copies')} are next to the originals.`, 'Done.', made, made.slice(0, 5).map((f) => this.toolkit.row(f, '')));
  }

  async do_bin(wish, job) {
    const got = await this.picked(wish), some = got.files.slice(0, 3).map((f) => `“${path.basename(f)}”`), n = got.files.length;
    if (!n) throw no('There is nothing to delete there.');
    // Always asked, whatever else they have allowed: it is their own work.
    const did = await this.change(job, { act: 'bin', files: got.files.join(' | ') }, { always: true, ask: n === 1 ? `Put ${some[0]} in the Recycle Bin?` : `Put ${count(n, 'file')}${got.dir ? ` from ${this.where.name(got.dir)}` : ''} in the Recycle Bin: ${list(some)}${n > 3 ? ' and more' : ''}?` });
    if (!did) return null;
    return this.toolkit.told(did.length === 1 ? `“${path.basename(did[0].from)}” is in the Recycle Bin.` : `${count(did.length, 'file')} are in the Recycle Bin.${did.all > did.length ? ` ${did.all - did.length} could not be moved there.` : ''}`, 'Done.', [], []);
  }

  /** What they deleted themselves last, out of the Recycle Bin, back where it was. */
  async do_restore(_, job) {
    const all = await this.lost();
    if (!all.length) throw no('The Recycle Bin has nothing from the last hour. Say “open the recycle bin” to look through all of it.');
    // What went there with one press of the key comes back together.
    const last = all.filter((x) => all[0].at - x.at < 1500).slice(0, 200), back = [];
    if (last.length > 3 && !(await job.ask(`Bring back ${count(last.length, 'file')}, from “${path.basename(last[0].from)}” on?`))) return null;
    for (const x of last) {
      if (job.signal?.aborted) break;
      await this.where.check(x.from);
      const to = await hands.free(x.from);
      await hands.folder(path.dirname(to));
      await hands.move(x.file, to).then(() => (back.push(to), fs.promises.rm(x.note, { force: true })), () => {});
    }
    if (!back.length) throw no('I could not get it out of the Recycle Bin. Say “open the recycle bin” and choose Restore there.');
    return this.toolkit.told(back.length === 1 ? `“${path.basename(back[0])}” is back ${this.at(path.dirname(back[0]))}.` : `${count(back.length, 'file')} are back where they were.`, 'It’s back.', back, back.slice(0, 5).map((f) => this.toolkit.row(f, '')));
  }
  /** Out of the bins of the drives that the user's own folders are on. */
  async lost(within = 60 * 60e3) {
    const out = [], drives = new Map(Object.values(this.where.known()).map((d) => [path.parse(d).root, d]));
    for (const d of drives.values()) for (const dir of await bin.places(d)) {
      for (const n of (await fs.promises.readdir(dir).catch(() => [])).filter((x) => /^\$I/i.test(x))) {
        const note = await fs.promises.readFile(path.join(dir, n)).then(bin.readNote, () => null);
        if (note?.from && Date.now() - note.at < within && !this.where.against(note.from)) out.push({ from: note.from, at: note.at, file: path.join(dir, n.replace(/^\$I/i, '$R')), note: path.join(dir, n) });
      }
    }
    return out.sort((a, b) => b.at - a.at);
  }

  async do_zipto({ to, wish }, job) {
    const dir = await this.found.folderFor(to), got = await this.toolkit.do(wish, job);
    if (!got?.files?.length) return got;
    const did = await this.change(job, { act: 'move', files: got.files.join(' | '), to: dir });
    if (!did?.length) return got;
    return this.toolkit.told(`“${path.basename(did[0].to)}” is ${this.at(dir)}.`, `Done, it’s ${this.at(dir)}.`, did.map((s) => s.to), did.map((s) => this.toolkit.row(s.to, '')), { show: dir });
  }

  // --- the window of files --------------------------------------------------------------------------------------
  async do_arrange({ sort, down, view }) {
    const got = await this.arrange({ sort, down, view, id: this.found.front()?.id });
    if (!got) throw pass();
    if (sort) return this.toolkit.told({ date: down ? 'Sorted by date, the newest first.' : 'Sorted by date, the oldest first.', size: down ? 'Sorted by size, the biggest first.' : 'Sorted by size, the smallest first.', name: down ? 'Sorted by name, from Z to A.' : 'Sorted by name.', type: 'Sorted by type.' }[sort], undefined, [], []);
    return this.toolkit.told(typeof view === 'string' && !/up|down/.test(view) ? `It’s ${{ list: 'a list', details: 'in details', tiles: 'in tiles' }[view]} now.` : view === 'down' || view < 48 ? 'The icons are smaller now.' : 'The icons are bigger now.', undefined, [], []);
  }
  async do_nosize() {
    return this.toolkit.told('To what size? Say “resize these pictures to half the size”, or “to 1200 pixels wide”.', 'To what size? Half, for example, or 1200 pixels wide.', [], []);
  }

  // --- looking ------------------------------------------------------------------------------------------------
  async do_where({ what }) {
    if (what === 'downloads') {
      const dir = this.where.known().downloads;
      return this.toolkit.told(`What you download goes to ${dir}.`, 'They go to your Downloads folder.', [], [this.toolkit.row(dir, '', { kind: 'folder' })], { show: dir });
    }
    const { all, home } = await this.shots();
    if (!all.length) throw no('I see no screenshots in your pictures or on your desktop.');
    const dir = path.dirname(all[0].file);
    await this.open(dir);
    return this.toolkit.told(`The newest is “${all[0].name}”, in ${dir === home ? 'Pictures, Screenshots' : this.where.name(dir)}. I’ve opened the folder.`, `They’re ${this.at(dir)}. I’ve opened it.`, [all[0].file], [this.toolkit.row(all[0].file, '')], { show: dir });
  }

  async do_count({ kind, in: said }) {
    const dir = await this.found.folderFor(said), all = await inside(dir), files = all.filter((f) => !f.dir && kind.ext.test(f.name) && (!kind.shot || SHOT.test(f.file))), sub = all.filter((f) => f.dir).length;
    if (kind.kind === 'folder') return this.toolkit.told(`${count(sub, 'folder')} ${this.at(dir)}.`, undefined, [], [], { show: dir });
    const plain = kind.many === 'files';
    return this.toolkit.told(`${files.length ? count(files.length, kind.one, kind.many) : `No ${kind.many}`} ${this.at(dir)}${plain && sub ? `, and ${count(sub, 'folder')}` : ''}.`, undefined, [], [], { show: dir });
  }

  async do_newest({ kind, in: said, old }) {
    const dir = await this.found.folderFor(said), all = (await this.of(kind, dir)).filter((f) => !f.dir).sort((a, b) => (old ? a.time - b.time : b.time - a.time));
    if (!all.length) throw no(`There ${kind.many === 'files' ? 'is no file' : `are no ${kind.many}`} ${this.at(dir)}.`);
    return this.toolkit.told(`“${all[0].name}”, from ${since(all[0].time)}. Say “open it” to see it.`, `It’s ${path.parse(all[0].name).name}.`, [all[0].file], [this.toolkit.row(all[0].file, '')]);
  }

  /** What has lain there for a year, the biggest first: Windows does not say reliably when a file was only looked at. */
  async do_stale({ in: said }) {
    const known = this.where.known(), dirs = said ? [await this.found.folderFor(said)] : [known.downloads, known.desktop, known.documents].filter(Boolean), before = Date.now() - 365 * 864e5;
    const all = [], seen = new Set();
    for (const d of dirs) await deep(d, (f) => f.time < before && !seen.has(f.file) && seen.add(f.file) && all.push(f), 3, { until: Date.now() + 1500 });
    const place = said ? this.at(dirs[0]) : 'in Downloads, Documents and on the desktop';
    if (!all.length) return this.toolkit.told(`Everything ${place} has been changed within a year.`, 'There are no old files there.', [], []);
    for (const f of all) f.size ??= (await fs.promises.stat(f.file).catch(() => null))?.size || 0;
    all.sort((a, b) => b.size - a.size);
    return this.toolkit.told(`${count(all.length, 'file has', 'files have')} not been changed for a year ${place}. Here ${all.length > 1 ? 'are the biggest' : 'it is'}.`, `${count(all.length, 'file has', 'files have')} not been changed for a year.`, [], all.slice(0, 6).map((f) => this.toolkit.row(f.file, `${size(f.size)}, ${since(f.time)}`)));
  }

  async do_find({ kind, when, in: said, one, newest }) {
    const dirs = said ? [await this.found.folderFor(said)] : Object.entries(this.where.known()).filter(([k]) => k !== 'home').map(([, d]) => d);
    const { walk } = require('./folders'), all = [], seen = new Set();
    const add = (f) => !seen.has(f.file) && seen.add(f.file) && !COMING.test(f.name) && kind.ext.test(f.name) && (!kind.shot || SHOT.test(f.file)) && (!when || (f.time >= when.from && f.time < when.to)) && all.push(f);
    if (kind.shot && !said) (await this.shots()).all.forEach(add);
    else for (const d of dirs) await deep(d, add, said ? 3 : 4, { until: Date.now() + 1500, walk });
    all.sort((a, b) => b.time - a.time);
    if (!all.length) throw no(`I found no ${kind.one}${when ? ' from then' : ''}${said ? ` ${this.at(dirs[0])}` : ' in your folders'}.`);
    if (one || newest || all.length === 1) return this.toolkit.told(`It’s “${all[0].name}”, ${this.at(path.dirname(all[0].file))}, from ${since(all[0].time)}. Say “open it” to see it.`, `It’s ${path.parse(all[0].name).name}.`, [all[0].file], [this.toolkit.row(all[0].file, '')]);
    const at = new Set(all.map((f) => path.dirname(f.file))), only = at.size === 1 ? [...at][0] : '';
    return this.toolkit.told(`${count(all.length, kind.one, kind.many)}${only ? `, all ${this.at(only)}` : ` in ${count(at.size, 'folder')}`}. The newest ${all.length > 2 ? 'are' : 'is'} ${list(all.slice(0, all.length > 2 ? 3 : 1).map((f) => `“${f.name}”`))}.`, `I found ${count(all.length, kind.one, kind.many)}.`, all.slice(0, 200).map((f) => f.file), all.slice(0, 5).map((f) => this.toolkit.row(f.file, since(f.time))), { show: only || path.dirname(all[0].file) });
  }

  /** "The folder with my tax stuff": one whose name begins with that. */
  async do_open({ about }) {
    const want = about.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(?:the|and|for|all|old|new)$/.test(w)).map((w) => w.replace(/(?:es|s)$/, ''));
    if (!want.length) throw pass();
    const hits = [], until = Date.now() + 1200;
    let level = Object.entries(this.where.known()).filter(([k]) => k !== 'home').map(([, d]) => d);
    for (let i = 0; i < 4 && level.length && !hits.length && Date.now() < until; i++) {
      const next = [];
      for (const d of level.slice(0, 400)) for (const f of await inside(d).catch(() => [])) if (f.dir && !f.link) next.push(f.file);
      hits.push(...next.filter((d) => ((n) => want.every((w) => n.some((x) => x.startsWith(w))))(path.basename(d).toLowerCase().split(/[^\p{L}\p{N}]+/u))));
      level = next;
    }
    if (!hits.length) throw pass(); // it may go by another name, which the model can look for
    if (hits.length > 1) return this.toolkit.told(`${count(hits.length, 'folder')} fit: ${list(hits.slice(0, 4).map((d) => `“${path.basename(d)}” ${this.at(path.dirname(d))}`))}. Which one shall I open?`, `There are ${hits.length}. Which one?`, [], hits.slice(0, 5).map((d) => this.toolkit.row(d, `${this.at(path.dirname(d))}`, { kind: 'folder' })));
    await this.open(hits[0]);
    return this.toolkit.told(`“${path.basename(hits[0])}” is open.`, 'Here you go.', [], [], { show: hits[0] });
  }
}

/** All files under a folder, a few levels down, for as long as there is time. */
async function deep(dir, add, left, { until }) {
  for (const f of await inside(dir).catch(() => [])) {
    if (f.dir) left > 1 && !f.link && Date.now() < until && !/^(?:node_modules|appdata|venv|\..*)$/i.test(f.name) && (await deep(f.file, add, left - 1, { until }));
    else add(f);
  }
}

/** "today", "yesterday", "Friday", "November 3" */
function since(ms, now = Date.now()) {
  const day = (t) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime(), ago = Math.round((day(now) - day(ms)) / 864e5), d = new Date(ms);
  if (ago < 2) return ago < 1 ? 'today' : 'yesterday';
  return d.toLocaleDateString('en-US', ago < 7 ? { weekday: 'long' } : ago < 300 ? { month: 'long', day: 'numeric' } : { month: 'long', year: 'numeric' });
}

module.exports = { HINT, understand, Errands, thing, season };
