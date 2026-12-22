'use strict';
// What Bob remembers of how a job was done. The Trail notes the commands that
// worked while a job runs. When it ended well, Routines keeps the short form:
// names, keys and addresses, never positions, and of all the words on the screen
// only those that the user said in the request or that are on buttons everywhere.
// Next time the model gets the route in a line, and what has gone the same way
// twice, and shows by itself whether it worked, runs without the model.
const fs = require('fs');
const path = require('path');
const { clean } = require('./local');
const { pageTitle, appOf } = require('./guides');

const MOST = 40;
const LONGEST = 14; // lines
const OLD_MS = 90 * 24 * 3600e3;
const PROOFS = 2; // the same route has to have worked this often before it runs by itself

const SILENT = new Set(['say', 'note', 'plan', 'step', 'look', 'style', 'clear', 'confirm', 'done', 'ask', 'ignore', 'wait', 'later', 'aside']);
// Commands that mean the same tomorrow, wherever things are on the screen then.
const LASTING = new Set(['open', 'tab', 'focus', 'key', 'press', 'type', 'expect', 'until', 'if', 'unless', 'each', 'repeat', 'end', 'file', 'cell']);
const CHECKS = new Set(['expect', 'until', 'if', 'unless', 'end']);
const CHECK = /^(?:expect|until|if|unless)\b/;
const GOES = /^(?:open|file|focus)\s/; // begins by going somewhere, so it does not matter where one is
const AIMED = new Set(['click', 'double', 'right', 'middle', 'move', 'drag', 'scroll', 'stroke']);

/** What was done in this job, in order. */
class Trail {
  constructor() {
    this.entries = [];
    this.from = this.before = 0;
    this.mixed = false; // the request changed on the way
    this.asked = false; // the user was asked for permission
  }

  add(cmd, raw) {
    if (SILENT.has(cmd.op) || cmd.op === 'end') return; // an "end" that closes nothing says nothing
    const line = raw.trim().slice(0, 4000);
    // A click on something with a name can be found again by that name.
    if (cmd.op === 'click' && cmd.name && !cmd.mods?.length) return void this.entries.push({ op: 'press', line: `press ${cmd.name}`, sure: !cmd.name.includes('|') });
    if (AIMED.has(cmd.op)) return void this.entries.push({ op: cmd.op, line: `${cmd.op} ${cmd.label || ''}`.trim(), sure: false });
    this.entries.push({ op: cmd.op, line, sure: LASTING.has(cmd.op) && !(cmd.then && !LASTING.has(cmd.then.op)) });
  }

  /** A repetition is complete, whether or not its "end" was written. */
  close() {
    this.entries.push({ op: 'end', line: 'end', sure: true });
  }

  /** A new turn begins. */
  turn() {
    this.before = this.from;
    this.from = this.entries.length;
  }

  /** The last turn led nowhere. */
  takeBack() {
    this.entries.splice(this.before, this.from - this.before);
    this.from = this.entries.length;
  }

  get acts() {
    return this.entries.filter((e) => !CHECKS.has(e.op)).length;
  }

  text() {
    return this.entries.map((e) => e.line).join('\n');
  }

  /** For the model: what the job came down to. */
  short(max = 500) {
    const s = this.entries.map((e) => (e.line.length > 70 ? `${e.line.slice(0, 69)}…` : e.line)).join(' → ');
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }
}

const SECRET = /\b(?:pass ?(?:word|code|key|phrase)s?|pin|cvv|cvc|security code|secret|api key|token|ssn|social security|iban|routing number|account number|(?:card|credit|debit) (?:card|number)|log ?in details)\b|\d(?:[ -]?\d){7,}/i;
const TOKEN = /(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{20,}/i;
// What these point at is something else next time.
const CHANGING = /\b(?:latest|newest|last|first|next|previous|recent|unread|new|today|tonight|tomorrow|yesterday|now|current|this|that|these|those|it|them|here|there|same|again|another|random|different|selected|other|rest|all|any|some|every)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
// "Open the budget and print it" says itself what "it" is; "add a row to it" does not.
const OWN_IT = /(?<=\w \w.*(?: and| then|,) .*)\b(?:it|them)\b/gi;
const QUESTION = /\?\s*$|^(?:who|what|when|where|why|how|which|is|are|was|does|do|did|can i|should|has|have|summari[sz]e|read|tell me|check|compare|explain|find out|write|draft|translate)\b/i;
// "Write to Dana that ...": what comes after is the message itself, and that is nobody's business later on.
const MESSAGE = /\s*(?:[:“"]|\b(?:saying|telling (?:him|her|them|\w+)|that (?:i|i'm|i'll|i've|my|we|we're|we'll|our|he|she|they|the|it|it's|there)\b|about (?:my|our|his|her|how)\b)).*$/is;
const withoutMessage = (text) => text.replace(/[‘’]/g, "'").replace(MESSAGE, '');
const FILLER = new Set('a an the my please to in on of for with and then i you me at up is'.split(' '));
const SMALL = new Set('a an the my me our us please just and then'.split(' ')); // make no difference to what is asked
// Words on buttons, menus and titles everywhere. Anything else on a screen may be somebody's name or
// the subject of a mail, and there is no telling, so it is kept only when the user said it himself.
const COMMON = new Set(
  `about accept account accounts actions activity add address advanced agree align alignment all allow animations app apply apps archive arrange attach attachment audio auto autosum average
  back background bar basket bcc blank block bold bookmark bookmarks border borders bottom box browse browser bullets button calculator calendar call camera cancel cart cc cell cells center centre change changes chart charts chat check
  checkout choose clear clipboard close code collapse colour color column columns comment comments compose conditional confirm contacts content continue convert cookies copy corner count create crop custom customize customise cut
  dashboard data date day days decline decrease default delete design desktop details dialog directions disable dismiss display document documents done down download downloads draft drafts draw drive drop duplicate
  edit editing effects email emails enable end enter equation essential event events exit expand explore explorer export extensions favourites favorites feed file files fill filter filters find finish first fit folder folders font footer format formatting
  formula formulas forward freeze from full function functions general go grid gridlines group groups header heading headings help hide highlight history home hyperlink icon icons image images import inbox increase indent info information insert
  italic item items join keep label labels landscape language last later layout layouts left library line lines link links list lists load log login logout macros mail mailings manage map maps margins mark media meeting menu merge message messages
  microphone minimize minimise mode month more move music mute name navigation necessary network new next no none normal not note notes notifications now number numbering numbers off ok okay on one only open options order orders organize organise orientation other outline overview
  page pages panel paper paragraph paste pause photo photos picture pictures pin pivot plain play playlist playlists portrait post posts preferences present presentation preview previous print privacy profile project projects properties protect publish
  quick read recent redo refresh region reject reload remove rename repeat replace reply report reset resize restore resume return review reviews right rotate row rows ruler run save saved schedule screen scroll search section select selected selection send sent
  set settings setup shape shapes share shared sheet sheets shop show shuffle side sidebar sign size skip slide slides slideshow sort sound spacing spelling split standard star starred start stop store styles submit subscriptions subtotal sum support switch symbol system
  tab table tables tabs task tasks template templates text thanks theme themes time title today toggle toolbar tools top total translate trash turn type underline undo unfreeze unhide unmute unread up update upload use version video videos view views visible volume
  watch week welcome width window windows without word wrap year yes your zoom
  amazon chatgpt chrome discord edge excel facebook firefox github gmail google instagram linkedin microsoft netflix notepad notion onedrive onenote outlook paint pinterest powerpoint reddit slack spotify teams telegram tiktok twitch vlc whatsapp wikipedia youtube`.split(/\s+/),
);

const wordsOf = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
/** What makes two requests the same one, however politely they are put. */
const keyOf = (text) => wordsOf(clean(text)).filter((w) => !SMALL.has(w)).join(' ');
const gist = (key) => new Set(key.split(' ').filter((w) => !FILLER.has(w)));

/** How alike two requests are, from 0 to 1. */
function likeness(a, b) {
  const x = gist(a), y = gist(b);
  if (!x.size || !y.size) return 0;
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}

/** Whether words off the screen may be kept: they were in the request, or they are on buttons everywhere. */
function harmless(name, said) {
  const all = wordsOf(name);
  const own = all.filter((w) => !said.has(w));
  return all.length > 0 && name.length <= 80 && !/@/.test(name) && !SECRET.test(name) && own.length <= 5 && own.filter((w) => /\d/.test(w)).length <= 1 && own.every((w) => COMMON.has(w) || /^\d{1,3}$/.test(w));
}

/** The part of a title that proves the way was gone: it was not there at the start, and it may be kept. No counts, no browser name. */
function endWords(title, { from = '', said = new Set() } = {}) {
  return pageTitle(title || '')
    .replace(/^[*●•]\s*/, '')
    .split(/\s*\|\s*|\s*\(\d+\)\s*|\s[-–—·]\s/)
    .map((s) => s.replace(/^\s*[-–—]\s*|\s*[-–—]\s*$/g, '').trim())
    .filter((s) => s.length > 2 && !from.toLowerCase().includes(s.toLowerCase()) && harmless(s, said))
    .reduce((a, b) => (b.length > a.length ? b : a), '');
}

/** Which program this is, for a route that starts right where one is; '' when that cannot be told, as on a page nobody knows. */
const placeOf = (w) => {
  const app = appOf(w);
  return app === 'web' ? '' : app || (w?.exe || '').toLowerCase();
};

/**
 * One line as it may be kept. Whatever was typed or read off the screen may be
 * private, so it goes, unless the request itself said it (see also `harmless`).
 * @returns { line, sure }, with an empty line when nothing of it is worth keeping
 */
function keepable({ op, line, sure }, said, asked) {
  const rest = line.slice(op.length).trim();
  const own = (s) => s.replace(/\\[nt]/g, ' ').replace(/\{[^}]*\}/g, ' '); // {item} stands for something that was looked at already
  const known = (s) => wordsOf(own(s)).every((w) => said.has(w));
  const fine = (s) => !own(s).trim() || harmless(own(s), said);
  const without = { line: `${op} …`, sure: false }, nothing = { line: '', sure: false };
  if (['write', 'paste', 'fill', 'later', 'aside', 'insert'].includes(op)) return without;
  if (op === 'type') return !asked && rest.length <= 80 && known(rest) ? { line, sure } : without;
  if (op === 'each') return known(rest) ? { line, sure } : without;
  if (op === 'cell') return /^\$?[a-z]{1,3}\$?\d*(?::\$?[a-z]{0,3}\$?\d*)?$/i.test(rest) || fine(rest.replace(/!.*/, '')) ? { line, sure: sure && known(rest) } : without;
  if (op === 'key') return /(?:^|\s)\w(?:\s+\w){2,}(?:\s|$)/.test(rest) ? without : { line, sure }; // letters one by one spell something
  if (op === 'expect' || op === 'until') return rest.split('|').every(fine) ? { line, sure } : nothing;
  if (op === 'if' || op === 'unless') {
    const m = /^(.+?):\s+(\w+)(.*)$/s.exec(rest);
    const then = m && keepable({ op: m[2], line: m[2] + m[3], sure }, said, asked);
    return then?.sure && m[1].split('|').every(fine) ? { line, sure } : nothing;
  }
  if (op === 'open') {
    const m = /^(\S+?)([?#]\S*)?((?: (?:in|with|using) .+)?)$/i.exec(rest);
    const plainly = (s) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, ' '));
      } catch {
        return s;
      }
    };
    // Somebody's mail address, or words that were looked for: "maps/search/eye+clinic".
    if (m && (/@/.test(m[1]) || (/\+|%20/.test(m[1]) && !known(plainly(m[1]).split('/').filter((s) => / /.test(s)).join(' '))))) return without;
    if (m?.[2]) {
      const query = plainly(m[2]);
      const values = query.slice(1).split('&').map((p) => p.split('=').slice(1).join('=') || p);
      const plain = values.every((v) => known(v) || harmless(v, said) || /^[\w.-]{1,3}$/.test(v)) && !/@/.test(query) && !SECRET.test(query);
      if (!plain || m[2].length > 160) return { line: `open ${m[1]}${m[3]}`, sure: false };
    }
    return { line, sure: sure && line.length < 260 };
  }
  if (op === 'repeat') return fine(rest.replace(/^\D*\d+(?: times?)?(?: (?:until|while))?/i, '')) ? { line, sure } : without;
  if (op === 'end') return { line, sure };
  // press, tab, focus, file, and what was only aimed at: names that were on the screen
  return rest.split('|').every(fine) && line.length <= 140 ? { line, sure } : without;
}

class Routines {
  constructor(file = null) {
    this.list = [];
    if (file) this.load(file);
  }

  load(file) {
    this.file = file;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.list = (saved.version === 1 && Array.isArray(saved.list) ? saved.list : []).filter((r) => r && typeof r.key === 'string' && Array.isArray(r.lines) && r.lines.every((l) => typeof l === 'string') && Date.now() - r.at < OLD_MS).slice(-MOST);
    } catch {}
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      fs.promises
        .mkdir(path.dirname(this.file), { recursive: true })
        .then(() => fs.promises.writeFile(this.file, JSON.stringify({ version: 1, list: this.list }), { mode: 0o600 }))
        .catch((e) => console.error('Could not save what was learned:', e.message));
    }, 300);
    this.timer.unref?.();
  }

  /**
   * Keeps the route of a job that ended well.
   * @param job { text: the request, trail, title: of the window in front at the end, from: the title at the start, place: see placeOf }
   */
  learn({ text: whole, trail, title = '', from = '', place = '' }) {
    const text = withoutMessage(whole);
    const key = keyOf(text);
    const said = new Set(wordsOf(text));
    if (trail.mixed || trail.acts < 2 || trail.entries.length > LONGEST || text.length > 240) return null;
    if (gist(key).size < 2 || SECRET.test(whole) || TOKEN.test(whole)) return null;
    const kept = trail.entries.map((e) => keepable(e, said, trail.asked));
    const lines = kept.map((k) => k.line).filter(Boolean);
    if (lines.filter((l) => !/…$/.test(l)).length < 2) return null; // nothing left that would help
    // It has to show whether it worked: by a title that comes up, or by ending on a button that had to be there.
    const end = endWords(title, { from, said });
    const shows = !!end || trail.entries.filter((e) => !CHECKS.has(e.op)).at(-1).op === 'press';
    const sure = text.length === whole.length && kept.every((k) => k.sure) && !trail.asked && shows && !CHANGING.test(clean(text).replace(OWN_IT, '')) && !QUESTION.test(clean(text));
    const old = this.list.find((r) => r.key === key);
    // One more look on the way does not make it another route, and is worth keeping.
    const deeds = (a) => a.filter((l) => !CHECK.test(l)).join('\n');
    const same = old && old.sure && sure && old.end === end && old.place === place && deeds(old.lines) === deeds(lines);
    const routine = { key, ask: text.trim().slice(0, 160), lines: same && old.lines.length > lines.length ? old.lines : lines, end: sure ? end : '', place, sure, wins: same ? old.wins + 1 : 1, at: Date.now() };
    this.list = [...this.list.filter((r) => r !== old), routine].slice(-MOST);
    this.save();
    return routine;
  }

  /**
   * A route that can be gone without the model: the same request, proven, with nothing risky in it.
   * @param place where one is now, see placeOf  @param title of the window in front
   */
  ready(text, { place = '', title = '' } = {}) {
    const r = this.list.find((x) => x.key === keyOf(text));
    if (!r?.sure || r.wins < PROOFS) return null;
    if (!GOES.test(r.lines[0]) && (!r.place || r.place !== place)) return null; // it began somewhere else, or nobody knows where
    if (r.end && title.toLowerCase().includes(r.end.toLowerCase())) return null; // it looks done already, so its end would prove nothing
    r.at = Date.now(); // used, so it stays among those kept
    return { text, lines: [...r.lines, ...(r.end ? [`expect ${r.end}`] : [])], done: 'All done, same as last time.', how: 'the way that worked before', failed: () => this.doubt(r.key), worked: () => this.save() };
  }

  /** It did not work this time, so it has to prove itself again. */
  doubt(key) {
    const r = this.list.find((x) => x.key === key);
    if (!r) return;
    r.wins = 0;
    this.save();
  }

  /** The nearest known route, as a line for the model, or ''. */
  hint(text) {
    const key = keyOf(withoutMessage(text));
    let best = null, score = 0.6;
    for (const r of this.list) {
      const s = r.key === key ? 2 : likeness(r.key, key);
      if (s >= score) [best, score] = [r, s];
    }
    if (!best) return '';
    return `This route worked before for “${best.ask}”: ${best.lines.join(' → ')}. If it fits, write it in one call, adapted, with expect where the screen changes`;
  }

  forget() {
    const n = this.list.length;
    this.list = [];
    clearTimeout(this.timer);
    if (this.file) fs.rmSync(this.file, { force: true });
    return n;
  }
}

module.exports = { Trail, Routines, keyOf, likeness, endWords, placeOf, CHECKS };
