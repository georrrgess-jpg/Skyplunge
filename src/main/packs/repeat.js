'use strict';
// The same thing many times. The model writes the steps once; the first round
// runs while they are still being written, the others follow on this machine.
// Every round is checked, and the first surprise stops it for the model to see.
const { labelRisk } = require('../risk');
const { pageTitle } = require('../guides');
const { Tally } = require('../long/tally');

const MOST = 100; // rounds in one go
const MOST_LINES = 25;
const LONGEST_MS = 5 * 60e3;
const PARKED_MS = 15 * 60e3;
const SAME = 0.00006; // as in agent.js: less than a ticked checkbox
const REST_MS = 700; // the longest that a round waits for the screen to come to rest
const LATE_MS = 1000; // a program that is busy may take as long to show what a press did
const HANDS_MS = 1500; // reaching for the Stop button is not doing something else
// These end a job or start something else, so they close a repetition whose "end" was forgotten.
const COUNTED = 5; // from so many things on they are kept on a list, see ../long/tally.js
const CLOSES = /^(?:done|ask|ignore|plan|step|resume)\b/i;

// Interrupted, these have not begun yet; anything else may be half done.
const WHOLE = new Set(['click', 'double', 'right', 'middle', 'press', 'move', 'wait', 'expect', 'until']);

// Keys that only move about: they cannot agree to anything, so no harm is done when one of them lands on a question.
const MOVES = /^\s*(?:key(?:\s+(?:(?:ctrl|shift)\+)*(?:(?:arrow)?(?:up|down|left|right)|page(?:up|down)|pg(?:up|dn)|home|end|tab))+|wait\b.*)\s*$/i;
const OTHERWISE = /^\s*else\b/i; // what to do when the line before did not work, see Batch in agent.js
const IN_A_ROW = 3; // so many rounds left out one after the other means that something else is wrong
const NOW_AND_THEN = 4; // such rounds look at the screen only every so often

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clip = (s, n = 40) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

const differs = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 9) n++;
  return n / a.length > SAME;
};

/** The part of a title that names the program or site: "a.docx - Word" is another window of the same kind. */
const kind = (w) => (w ? `${w.exe}|${pageTitle(w.title).split(/\s[-–—|·]\s/).slice(1).at(-1) || ''}` : '');

/** A page's title without its counts, which may still go up after the last key: "Rows 12", "Inbox (4)". */
const page = (w) => w.title.replace(/\d+/g, '#');

class Rounds {
  constructor({ items = null, count, words = null, numbers }) {
    Object.assign(this, { items, count, words, numbers });
    this.lines = [];
    this.at = 1;
    this.line = 0;
    this.did = 0; // lines of the first round that have run
    this.yes = new Set(); // risky steps that the user allowed for every round
    this.left = []; // rounds that were left out, by `skip`
    this.other = new Set(); // rounds in which an `else` took over
    this.skipping = false; // the round that is going is one of those
    this.waits = []; // how long the screen took to come to rest after each round
  }

  progress() {
    return this.words ? `round ${this.at}` : `${this.at} of ${this.count}`;
  }

  /** "round 4 of 20 (b.pdf)" */
  where(n = this.at) {
    return `round ${n} of ${this.words ? `at most ${this.count}` : this.count}${this.items ? ` (${clip(this.items[n - 1][0])})` : ''}`;
  }

  /** Fills in {item}, {1}, {2}, {n} and simple sums such as {n*2+1}. */
  put(line, n = this.at) {
    const parts = this.items?.[n - 1];
    return line.replace(/\{(?:(item)|(\d)|n(?:\*(\d+))?(?:([+-])(\d+))?)\}/g, (all, item, k, times, sign, more) => {
      if (item || k) {
        if (!parts) return all;
        const part = parts[(Number(k) || 1) - 1];
        if (part === undefined) throw new Error(`item ${n} (${clip(parts[0])}) has no part ${k}`);
        return part;
      }
      return String((this.numbers?.[n - 1] ?? n) * Number(times || 1) + (sign ? Number(`${sign}${more}`) : 0));
    });
  }

  /** A line that arrives while the block is open. @returns the line to run now, or null */
  async hear(line, batch) {
    const text = line.trim();
    if (CLOSES.test(text)) {
      await this.close(batch);
      return line;
    }
    if (/^end\b/i.test(text)) {
      await this.close(batch);
      return null;
    }
    if (/^(?:each|repeat)\b/i.test(text)) {
      batch.block = null;
      batch.halt('One repetition cannot hold another. Close the first with "end".');
      return null;
    }
    if (this.lines.length >= MOST_LINES) {
      batch.halt(`More than ${MOST_LINES} lines in one repetition is too many.`);
      return null;
    }
    this.lines.push(line);
    this.line = this.lines.length - 1;
    try {
      return this.put(line);
    } catch (e) {
      batch.halt(`${e.message}.`);
      return null;
    }
  }

  /** The block is complete and its first round has run. Does the others. */
  async close(batch) {
    batch.block = null;
    if (!this.only && !batch.agent.trail.noReplay) batch.agent.trail.close({ forked: this.lines.some((l) => OTHERWISE.test(l)) });
    if (!this.lines.length) return batch.halt('There was nothing between the first line of the repetition and its end.');
    if (batch.outcome) return;
    if (batch.stopped || batch.signal.aborted) return this.stand(batch, 1, this.did);
    batch.agent.ledger.recipe = this.lines.map((l) => l.trim()).join(' → ');
    this.tallyUp(batch.agent);
    const surprise = await this.check(batch);
    if (surprise) return this.park(batch, 2, { why: surprise });
    await this.go(batch, 2);
  }

  /** @param line where in that round to begin */
  async go(batch, from, line = 0) {
    const { agent, signal } = batch;
    const start = Date.now();
    batch.rounds = this;
    agent.parked = null;
    if (this.heard !== agent.heard) this.withdraw(); // they have said something since
    this.heard = agent.heard;
    try {
      for (this.at = from; this.at <= this.count; this.at++, line = 0) {
        if (!line && (await this.enough(agent, signal))) {
          batch.notes.push(`“${this.words.names[0]}” ${this.words.until ? 'showed' : 'is gone'} after ${this.at - 1} round${this.at === 2 ? '' : 's'}, so that is finished.${this.but()}`);
          return;
        }
        agent.emit('rounds', { at: this.at, of: this.words ? 0 : this.count });
        for (this.line = line; this.line < this.lines.length; this.line++) {
          this.next = this.lines[this.line + 1];
          let text, others;
          try {
            text = this.put(this.lines[this.line]);
            others = this.others(this.line);
          } catch (e) {
            return this.park(batch, this.at, { why: `${e.message}.`, within: true });
          }
          const done = await batch.attempt(text, undefined, others);
          if (batch.outcome) return;
          if (!done || signal.aborted) return this.stand(batch, this.at, this.line + (done ? 1 + others.length : 0));
          this.line += others.length;
          if (this.skipping) break;
        }
        this.tallyUp(agent);
        const surprise = await this.check(batch);
        if (surprise) return this.park(batch, this.at + 1, { why: surprise });
        if (Date.now() - start > LONGEST_MS && this.at < this.count) return this.park(batch, this.at + 1, { why: 'This has been going on for five minutes.' });
      }
      batch.notes.push(this.words ? `All ${this.count} rounds are done, and “${this.words.names[0]}” ${this.words.until ? 'never showed' : 'is still there'}.${this.but()}` : `All ${this.count} rounds are done.${this.but()}`);
    } catch (e) {
      if (!signal.aborted) throw e;
      this.park(batch, this.at);
    } finally {
      batch.rounds = null;
      agent.emit('rounds', null);
    }
  }

  /** This round is over: its thing is ticked off, or left out with the reason. */
  tallyUp(agent) {
    const { tally } = agent.ledger, item = tally && this.items && tally.find(this.items[this.at - 1][0]);
    if (!item) return;
    if (this.skipping) tally.set(item, 'left', this.why || '');
    else tally.set(item, 'done');
    this.why = '';
  }

  tookOther() {
    this.other.add(this.at);
  }

  /** " Left out: 3 (b.pdf), 7 (c.pdf)." What did not go as in the other rounds, so that nobody says that all went well. */
  but() {
    const named = (rounds) => clip(rounds.map((n) => (this.items ? `${n} (${clip(this.items[n - 1][0], 30)})` : n)).join(', '), 300);
    const other = [...this.other].filter((n) => !this.left.includes(n));
    return `${this.left.length ? ` Left out: ${named(this.left)}.` : ''}${other.length ? ` The \`else\` was needed in: ${named(other)}.` : ''}`;
  }

  /** The `else` lines right after line n, filled in. */
  others(n) {
    const end = this.lines.findIndex((l, i) => i > n && !OTHERWISE.test(l));
    return this.lines.slice(n + 1, end < 0 ? undefined : end).map((l) => this.put(l));
  }

  async enough(agent, signal) {
    return !!this.words && (await agent.awaited(this.words.names, signal, { max: 150 })) === this.words.until;
  }

  /**
   * After each round: the same window has to be in front, and something has to
   * have happened. Rounds with a check of their own are only held to that, and
   * where all of it is moving about, a look every few rounds is enough.
   * @returns what is odd, or ''
   */
  async check({ agent, signal, acts, already = 0 }) {
    const { screen } = agent, skipped = this.skipping;
    this.skipping = false;
    if (skipped && this.at < this.count && this.left.slice(-IN_A_ROW).join() === Array.from({ length: IN_A_ROW }, (_, i) => this.at - IN_A_ROW + 1 + i).join()) return `The last ${IN_A_ROW} rounds were all left out, so something else may be wrong.`;
    const acted = acts.length > (this.acts || 0) || this.lines.some((l) => /^\s*(?:type|cell)\b/i.test(l)); // copying, looking things up and the like never show
    this.acts = acts.length;
    const right = already > (this.already || 0); // nothing had to be done there, so nothing shows
    this.already = already;
    const own = this.lines.some((l) => /^\s*(?:expect|until)\b/i.test(l));
    const moves = this.lines.every((l) => MOVES.test(l)), skip = moves && this.look && this.at % NOW_AND_THEN > 0;
    if (!own && !skip) {
      const t0 = Date.now();
      await agent.settle({ quiet: 50, max: this.patience(), idle: 60 }, signal);
      this.waits.push(Date.now() - t0);
    }
    const front = agent.front();
    if (!this.home) this.home = { id: front?.id, kind: kind(front), title: front?.title };
    else if (front && !this.belongs(front)) return `“${clip(front.title, 60)}” came to the front.`;
    if (own || skip || skipped || right || this.at === this.count) return '';
    const see = async () => (screen.look ? screen.look() : (await screen.grab()).look); // nobody needs the picture itself
    const same = () => !!(look && this.look?.length === look.length && !differs(this.look, look));
    let look = await see(), still = same();
    // What is pressed without the mouse is pressed at once, and the program may show it a moment later. So a doubt gets a second look.
    if (still && acted && (this.moved || this.still)) {
      for (const end = Date.now() + LATE_MS; still && Date.now() < end && !signal.aborted; still = same()) {
        await sleep(60);
        look = await see();
      }
    }
    this.look = look;
    this.still = still ? (this.still || 0) + 1 : 0;
    if (!still) this.moved = this.moved || this.at > 1;
    // Where it did show before, one round without a trace is odd enough.
    return acted && this.still && (this.moved || this.still > 1) ? `The screen did not change in ${moves ? 'the last rounds' : 'that round'}.` : '';
  }

  /** The first two rounds show how long the screen needs. Where it never comes to rest, as next to a film, waiting is no use. */
  patience() {
    const { waits } = this;
    if (waits.length < 2) return REST_MS;
    const longest = Math.max(...waits);
    if (Math.min(...waits.slice(0, 2)) >= REST_MS) return 120;
    return Math.min(REST_MS, Math.max(120, Math.round(longest * 1.5)));
  }

  /** Whether the rounds are at home in this window. */
  belongs(w) {
    return !this.home || w.id === this.home.id || kind(w) === this.home.kind;
  }

  /**
   * Whether everything is just as it was when it was paused: the same page in
   * front, the one it belongs in, and nobody has touched the mouse or keyboard.
   */
  untouched(agent) {
    const { parked, input } = agent, w = agent.front();
    return !!w && !parked.part && w.id === parked.place?.id && page(w) === page(parked.place) && this.belongs(w) && input.userIdleFor() > Date.now() - parked.time - HANDS_MS;
  }

  /** Pauses in the middle of a round, of which so many lines are done. */
  stand(batch, at, did) {
    const { cut, cutAt } = batch;
    if (!cut && !batch.signal.aborted) return this.park(batch, at, { within: true }); // a line did not work, so the round does not count
    // Somebody stopped it. It goes on from that very line, or the round would be done one and a half times.
    const part = !!cutAt && !WHOLE.has(cutAt.op) && !(cutAt.op === 'key' && cutAt.combos.length === 1);
    return did < this.lines.length ? this.park(batch, at, { line: did, part }) : this.park(batch, at + 1);
  }

  /**
   * Stops for now, in a way that can be picked up again without writing it all out.
   * @param within true when a line of round `at` failed, which then has to be done again
   * @param line where in that round it goes on  @param part that line may be half done
   */
  park(batch, at, { why = '', within = false, line = 0, part = false } = {}) {
    const { agent } = batch;
    batch.stopped = true;
    if (why) batch.notes.push(why);
    if (at > this.count || agent.refused) return;
    const front = agent.front();
    const done = at > 1 ? ` Round${at > 2 ? 's 1 to' : ''} ${at - 1} ${at > 2 ? 'are' : 'is'} done.` : '';
    const skip = within && at < this.count ? `, "resume ${at + 1}" leaves it out` : '';
    const next = line || part ? `, before “${clip(this.lines[line].trim())}”${part ? ', which may be half done already' : ''}` : '';
    const state = `The repetition is paused ${within || next ? 'in' : 'before'} ${this.where(at)}${next}.${done}`, how = `"resume" does ${within ? 'that round again and the rest' : 'the rest'}${skip}.`;
    batch.notes.push(`${state} Put right what is in the way, then ${how}`);
    const steps = clip(this.lines.map((l) => l.trim()).join(' → '), 400);
    agent.parked = { rounds: this, at, line, part, time: Date.now(), place: front && { id: front.id, title: front.title }, note: `${state} Each round was: ${steps}. If that is what they mean, first bring up the right window, “${clip(this.home?.title || front?.title || '', 60)}”, then ${how}` };
  }

  // --- approvals: one yes may stand for all rounds, but only when the question said so ---
  /** Whatever was allowed has to be asked again. */
  withdraw() {
    this.yes.clear();
    this.blessed = '';
  }

  /** The question without what differs from round to round, tied to its line. */
  key(question) {
    const parts = this.items?.[this.at - 1] || [];
    const plain = parts.reduce((q, p, i) => (p.length > 1 ? q.split(p).join(`{${i + 1}}`) : q), question);
    return `${this.line}|${plain}`;
  }

  allow(question) {
    this.yes.add(this.key(question));
  }

  allows(question) {
    if (this.yes.has(this.key(question))) return true;
    // "Delete these 20 files?" just before the repetition covers the deleting in it, and nothing else.
    const risky = labelRisk(question);
    if (!this.blessed || !risky || !this.blessed.toLowerCase().includes(risky.toLowerCase().slice(0, 5))) return false;
    this.blessed = '';
    this.allow(question);
    return true;
  }

  /** @returns { text, all } where `all` means that a yes counts for every round that is left */
  ask(question) {
    const left = this.count - this.at + 1;
    if (left < 2) return { text: question };
    const base = question.replace(/\?$/, '');
    const parts = this.items?.[this.at - 1] || [];
    const others = (this.items || []).slice(this.at);
    if (this.key(question) !== `${this.line}|${question}`) {
      // It is about something else each time, so all of it has to be named, or it is asked again.
      const shown = parts.map((p, i) => i).filter((i) => parts[i].length > 1 && question.includes(parts[i]));
      const each = others.map((o) => [...new Set([o[0], ...shown.map((i) => o[i])])].filter(Boolean).join(': '));
      const named = list(each);
      if (each.length > 8 || named.length > 200) return { text: question };
      return { text: `${base}, and the same for ${named}?`, all: true };
    }
    const first = [parts, ...others].map((p) => clip(p[0] || '', 30));
    const names = this.items ? `: ${left > 4 ? `${first.slice(0, 4).join(', ')} and ${left - 4} more` : list(first)}` : '';
    return { text: `${base}, ${this.words ? `up to ${left}` : left} times in all${names}?`, all: true };
  }
}

/** Items split at |, their parts at ; and an old and a new name perhaps at => */
const itemsOf = (s) => s.split('|').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+;\s+|\s*=>\s*/));

function each(rest) {
  const { parseLine } = require('../parser');
  // One command may follow on the same line: "each A | B: press {item}"
  let head = rest, command = null;
  for (const m of rest.matchAll(/:\s+(?=\S)/g)) {
    try {
      parseLine(rest.slice(m.index + m[0].length));
      [head, command] = [rest.slice(0, m.index), rest.slice(m.index + m[0].length)];
      break;
    } catch {}
  }
  let items = itemsOf(head.trim().replace(/:$/, ''));
  // A round for a single thing makes no sense, so three things with commas between them lack their bars. "Paris, France" does not.
  if (items.length === 1 && !/[|;]|=>/.test(head) && /,\s/.test(head)) {
    const apart = itemsOf(head.replace(/:\s*$/, '').replace(/,?\s+and\s+(?=[^,]*$)|,\s+/g, ' | '));
    const files = apart.every((x) => /\.[a-z]\w{1,4}$/i.test(x[0]));
    if (files || (apart.length > 2 && !/,\s+[A-Z]{2}\b/.test(head))) items = apart; // "Boston, MA" is one place
  }
  if (!items.length) throw new Error('each needs items separated by |');
  if (items.length > MOST) throw new Error(`at most ${MOST} items at once; put all of them on a list with \`items\`, then \`each rest\` does the next ${MOST}`);
  return { items, count: items.length, command };
}

function repeat(rest) {
  const m = /^(?:up to |at most )?(\d+)(?:\s+times?)?(?:\s+(until|while)\s+(.+?))?\s*:?\s*$/i.exec(rest.trim());
  if (!m) throw new Error('repeat needs a number, such as "repeat 12" or "repeat 30 until No results"');
  const count = Number(m[1]);
  if (count < 1 || count > MOST) throw new Error(`repeat takes 1 to ${MOST} rounds`);
  const names = m[3]?.split('|').map((w) => w.trim()).filter(Boolean);
  return { count, words: names?.length ? { until: /until/i.test(m[2]), names } : null };
}

/** Whether a question named this many: "Delete these 20 files?", "Delete both?" */
const WORDS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const counts = (question, n) => new RegExp(`\\b(?:${n}${WORDS[n] ? `|${WORDS[n]}` : ''}${n === 2 ? '|both' : ''})\\b`, 'i').test(question || '');

/** Why a line did not work, for people: '"press Export" failed: there is no Export here.' to 'there is no Export here' */
const whyNot = (note = '') => (/ failed: (.{4,90}?)[.;:]?(?:\s|$)*$/s.exec(note.split('\n')[0]) || [])[1] || '';

/** `each rest` is what is still open on the list. And of a list that was begun before, what is done is not done again. */
function itemsLeft(agent, cmd, batch) {
  const { ledger } = agent, { tally } = ledger, open = tally?.open || [];
  if (/^(?:the )?(?:rest|others)$/i.test(cmd.items[0][0]) && cmd.items.length === 1 && !tally?.find(cmd.items[0][0])) {
    if (!open.length) throw new Error(tally ? 'nothing on the list is open any more' : 'there is no list; name the things: each A | B | C');
    return open.slice(0, MOST).map((i) => i.parts || [i.name]);
  }
  const over = open.length && (!tally.own || tally.carried) ? cmd.items.filter(([name]) => tally.find(name)?.state === 'done') : [];
  if (over.length && over.length < cmd.items.length) {
    batch.notes.push(`Not done again: ${clip(over.map(([n]) => n).join(', '), 160)}.`);
    return cmd.items.filter((i) => !over.includes(i));
  }
  // Another pass over the same things is a list of its own.
  if (cmd.items.length >= COUNTED && (!tally || !open.length || (tally.own && !cmd.items.some(([n]) => tally.find(n))))) ledger.tally = new Tally(cmd.items.map(([n]) => n), { own: true });
  for (const parts of cmd.items) if (parts.length > 1) Object.assign(ledger.tally?.find(parts[0]) || {}, { parts });
  return cmd.items;
}

const begin = async (agent, cmd, { batch }) => {
  if (cmd.items) cmd.items = itemsLeft(agent, cmd, batch), (cmd.count = cmd.items.length);
  if (agent.reviewRounds && (await agent.reviewRounds(cmd, batch)) === false) return batch.deny('the repeated steps');
  const rounds = Object.assign(new Rounds(cmd), { heard: agent.heard });
  // What stands in quotation marks is a name, and "Sendai" agrees to nothing. For a single one that he does by himself, see
  // parts/many.js, the question covers no more than it said either.
  const followed = cmd.count === 1 && batch.known;
  if (agent.granted && (followed || counts(agent.grantedFor, cmd.count))) rounds.blessed = String(agent.grantedFor).replace(/“[^”]*”/g, '');
  if (cmd.count > 1 || followed) agent.granted = false; // from here on it is the repetition that knows what was allowed
  batch.block = rounds;
  agent.batch = batch;
  if (!cmd.command) return;
  // Its one line is there already.
  rounds.only = true;
  if (await batch.attempt((await rounds.hear(cmd.command, batch)) ?? '')) rounds.did = 1;
  await rounds.close(batch);
};

module.exports = {
  order: 20,
  brief: `each A | B | C         does the lines after it, up to "end", for every {item}. For the same thing many times, instead of going turn by turn
repeat N               the lines up to "end", N times`,
  when: /\b(?:all|each|every|both|several|multiple|many|rest|remaining|one by one|times|twice|repeat\w*|until|lists?)\b|\b(?:\d{1,3}|three|four|five|six|seven|eight|nine|ten|dozen|twenty|fifty|hundred) (?:[a-z]+ ){0,2}[a-z]+s\b/i,
  section: `The same thing many times: write the steps once with \`each\` or \`repeat\`, by name and keyboard; every round is checked. {n} is the number of the item. Items with parts: each old.txt ; new.txt | a.txt ; b.txt gives {1} and {2}. Also: repeat 30 until WORDS. It pauses at the first surprise, and \`resume\` goes on; \`else skip\` after a line leaves out an item where that line does not work, and names it at the end. For something risky, put one \`confirm\` first that names the number: "confirm Delete these 12 files?"`,
  ops: {
    each: { parse: each, describe: () => '', run: begin },
    repeat: { parse: repeat, describe: () => '', run: begin },
    // For `else skip`: one that cannot be done does not hold up the others.
    skip: {
      quiet: true,
      parse: () => ({}),
      describe: () => '',
      run: async (agent, cmd, { batch }) => {
        const rounds = batch.going;
        if (!rounds) throw new Error('skip is for the lines between each and end');
        rounds.skipping = true;
        rounds.why = whyNot(agent.ledger.missing);
        rounds.left.push(rounds.at);
      },
    },
    end: { quiet: true, parse: () => ({}), describe: () => '', run: async () => {} }, // one too many does no harm
    resume: {
      parse: (rest) => ({ from: Number(/\d+/.exec(rest)?.[0]) || 0 }),
      describe: () => 'Carrying on',
      run: async (agent, { from }, { batch }) => {
        const { parked } = agent, front = agent.front();
        if (!parked || Date.now() - parked.time > PARKED_MS) throw new Error('nothing is paused');
        const { rounds } = parked;
        // Its keys would land in whatever is in front, unless each round goes to its window first.
        if (front && !rounds.belongs(front) && !/^\s*(?:open|file|focus|tab)\s/i.test(rounds.lines[0])) throw new Error(`“${clip(front.title, 60)}” is in front, but the rounds belong in “${clip(rounds.home.title, 60)}”; bring that up first, then resume`);
        Object.assign(rounds, { look: null, still: 0, acts: batch.acts.length }); // the screen may look different now
        await (from ? rounds.go(batch, Math.min(rounds.count, from)) : rounds.go(batch, parked.at, parked.line));
      },
    },
  },
  Rounds,
};
