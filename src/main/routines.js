'use strict';
// What Bob remembers of how a job was done. The Trail notes the commands that
// worked while a job runs. When it ended well, Routines keeps the short form:
// names, keys and addresses, never positions, and no text beyond what the user
// said in the request itself. Next time the model gets the route in a line, and
// what has gone the same way twice runs without the model.
const fs = require('fs');
const path = require('path');
const { clean } = require('./local');
const { pageTitle } = require('./guides');

const MOST = 40;
const LONGEST = 14; // lines
const OLD_MS = 90 * 24 * 3600e3;
const PROOFS = 2; // the same route has to have worked this often before it runs by itself

const SILENT = new Set(['say', 'note', 'plan', 'step', 'look', 'style', 'clear', 'confirm', 'done', 'ask', 'ignore', 'wait', 'later', 'aside']);
// Commands that mean the same tomorrow, wherever things are on the screen then.
const LASTING = new Set(['open', 'tab', 'focus', 'key', 'press', 'type', 'expect', 'until', 'if', 'unless', 'each', 'repeat', 'end', 'file', 'cell']);
const CHECKS = new Set(['expect', 'until', 'if', 'unless', 'end']);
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
    if (SILENT.has(cmd.op)) return;
    const line = raw.trim().slice(0, 4000);
    // A click on something with a name can be found again by that name.
    if (cmd.op === 'click' && cmd.name && !cmd.mods?.length) return void this.entries.push({ op: 'press', line: `press ${cmd.name}`, sure: !cmd.name.includes('|') });
    if (AIMED.has(cmd.op)) return void this.entries.push({ op: cmd.op, line: `${cmd.op} ${cmd.label || ''}`.trim(), sure: false });
    this.entries.push({ op: cmd.op, line, sure: LASTING.has(cmd.op) && !(cmd.then && !LASTING.has(cmd.then.op)) });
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

const wordsOf = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
/** What makes two requests the same one. */
const keyOf = (text) => wordsOf(clean(text)).join(' ');
const gist = (key) => new Set(key.split(' ').filter((w) => !FILLER.has(w)));

/** How alike two requests are, from 0 to 1. */
function likeness(a, b) {
  const x = gist(a), y = gist(b);
  if (!x.size || !y.size) return 0;
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}

/** The part of the title that will be there again: no counts, no browser name, no divider that means something to `expect`. */
function endWords(title) {
  const page = pageTitle(title || '').replace(/^[*●•]\s*/, '');
  const best = page.split(page.length > 60 ? /\s*\|\s*|\s*\(\d+\)\s*|\s[-–—]\s/ : /\s*\|\s*|\s*\(\d+\)\s*/).reduce((a, b) => (b.length > a.length ? b : a), '').replace(/^\s*[-–—]\s*|\s*[-–—]\s*$/g, '').trim();
  return best.length > 2 && best.length <= 80 ? best : '';
}

/**
 * One line as it may be kept. Text counts as needed only when the request itself
 * said it; anything else may be private, so it goes.
 * @returns { line, sure }
 */
function keepable({ op, line, sure }, said, asked) {
  const rest = line.slice(op.length).trim();
  const known = (s) => wordsOf(s.replace(/\\[nt]/g, ' ')).every((w) => said.has(w));
  const without = { line: `${op} …`, sure: false };
  if (['write', 'paste', 'fill'].includes(op)) return without;
  if (op === 'type') return !asked && rest.length <= 80 && known(rest) ? { line, sure } : without;
  if (op === 'each') return known(rest) ? { line, sure } : without;
  if (op === 'cell') return { line, sure: sure && known(rest) };
  if (op === 'key') return /(?:^|\s)\w(?:\s+\w){2,}(?:\s|$)/.test(rest) ? without : { line, sure }; // letters one by one spell something
  if (op === 'open') {
    const m = /^(\S+?)([?#]\S*)?((?: (?:in|with|using) .+)?)$/i.exec(rest);
    if (m?.[2]) {
      let query = m[2];
      try {
        query = decodeURIComponent(query.replace(/\+/g, ' '));
      } catch {}
      const values = query.slice(1).split('&').map((p) => p.split('=').slice(1).join('=') || p);
      const plain = values.every((v) => known(v) || /^[\w.-]{1,12}$/.test(v)) && !/@/.test(query) && !SECRET.test(query);
      if (!plain || m[2].length > 160) return { line: `open ${m[1]}${m[3]}`, sure: false };
    }
    return { line, sure: sure && line.length < 260 };
  }
  if (line.length > 140 || /@/.test(line) || SECRET.test(line) || TOKEN.test(rest)) return without;
  return { line, sure };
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
   * @param job { text: the request, trail, title: of the window in front at the end, app: the program in front at the start }
   */
  learn({ text: whole, trail, title = '', app = '' }) {
    const text = withoutMessage(whole);
    const key = keyOf(text);
    const said = new Set(wordsOf(text));
    if (trail.mixed || trail.acts < 2 || trail.entries.length > LONGEST || text.length > 240) return null;
    if (gist(key).size < 2 || SECRET.test(whole) || TOKEN.test(whole)) return null;
    const kept = trail.entries.map((e) => keepable(e, said, trail.asked));
    if (kept.filter((k) => !/…$/.test(k.line)).length < 2) return null; // nothing left that would help
    const lines = kept.map((k) => k.line);
    const end = endWords(title);
    const sure = text.length === whole.length && kept.every((k) => k.sure) && !trail.asked && !!end && !CHANGING.test(clean(text).replace(OWN_IT, '')) && !QUESTION.test(clean(text));
    const old = this.list.find((r) => r.key === key);
    const same = old && old.sure && sure && old.end === end && old.app === app && old.lines.join('\n') === lines.join('\n');
    const routine = { key, ask: text.trim().slice(0, 160), lines, end: sure ? end : '', app, sure, wins: same ? old.wins + 1 : 1, at: Date.now() };
    this.list = [...this.list.filter((r) => r !== old), routine].slice(-MOST);
    this.save();
    return routine;
  }

  /**
   * A route that can be gone without the model: the very same request, proven, with nothing risky in it.
   * @param app the program in front now
   */
  ready(text, app = '') {
    const r = this.list.find((x) => x.key === keyOf(text));
    if (!r?.sure || r.wins < PROOFS) return null;
    if (r.app !== app && !/^(?:open|file|focus)\s/.test(r.lines[0])) return null; // it began somewhere else
    r.at = Date.now(); // used, so it stays among those kept
    return { text, lines: [...r.lines, `expect ${r.end}`], done: 'All done, same as last time.', how: 'the way that worked before', failed: () => this.doubt(r.key), worked: () => this.save() };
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

module.exports = { Trail, Routines, keyOf, likeness, endWords, CHECKS };
