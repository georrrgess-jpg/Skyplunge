'use strict';
// A checkpoint taken between issuing a change and learning its result must never
// look like a clean starting point. Keep only the kind and a fingerprint here.
const { createHash } = require('node:crypto');
const { labelRisk } = require('../risk');

const KEEP = 128;
const DOING = {
  mail: 'changing mail', send: 'sending a message', calendar: 'changing the calendar',
  disk: 'changing files', tool: 'using a connected app', button: 'pressing a button',
  key: 'sending keystrokes', other: 'making a change',
};

// A malformed count or missing receipt cannot safely be treated as "nothing
// done yet". Older checkpoints without the optional recovery data still work.
function usable({ version, job } = {}) {
  if (version !== 1 || typeof job?.wish !== 'string' || !job.wish.trim() || !Number.isFinite(job.at) || job.noReplay) return false;
  const list = (a, test) => Array.isArray(a) && a.every(test);
  const strings = (a) => list(a, (s) => typeof s === 'string');
  const { plan, ledger = {}, said = [] } = job;
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger) || !list(said, (s) => typeof s?.text === 'string')) return false;
  if (ledger.turns !== undefined && (!Number.isSafeInteger(ledger.turns) || ledger.turns < 0)) return false;
  if (ledger.recipe !== undefined && typeof ledger.recipe !== 'string') return false;
  if (![job.made, job.deeds, job.facts, ledger.saved, ledger.read, ledger.lines, ledger.searched].every((v) => v === undefined || strings(v))) return false;
  if (plan && (!strings(plan.list) || !strings(plan.before) || !list(plan.proof, strings) || !Number.isInteger(plan.at) || plan.at < 1 || plan.at > plan.list.length)) return false;
  if (plan?.unverified !== undefined && (!Number.isInteger(plan.unverified) || plan.unverified < 1 || plan.unverified > plan.list.length)) return false;
  if (ledger.tally && !list(ledger.tally.items, (i) => Array.isArray(i) && typeof i[0] === 'string' && [0, 1, 2].includes(i[1]) && (!i[3] || strings(i[3])))) return false;
  if (!list(ledger.left || [], (s) => typeof s?.what === 'string') || !list(ledger.effects || [], (e) => typeof e?.kind === 'string')) return false;
  if (ledger.recovery === undefined) return true;
  const { pending, done } = ledger.recovery || {}, key = (k) => typeof k === 'string' && /^[0-9a-f]{24}$/.test(k);
  return list(done, key) && (pending === null || (!!pending && Object.hasOwn(DOING, pending.kind) && key(pending.key)));
}

function effect(cmd, lasting) {
  let kind;
  if (lasting) kind = cmd.op === 'mail' && cmd.act === 'send' ? 'send' : Object.hasOwn(DOING, cmd.op) ? cmd.op : 'other';
  else if (['click', 'double', 'press', 'menu'].includes(cmd.op)) {
    const label = cmd.label || cmd.names?.join(' ') || '';
    if (!cmd.id && label && !labelRisk(label) && !/\b(?:download|submit|confirm|save|export|replace|install|upload)\b/i.test(label)) return;
    kind = 'button';
  } else if ((cmd.op === 'key' && cmd.combos.some((c) => /^(?:(?:ctrl\+)?(?:return|enter)|alt\+s|(?:shift\+)?delete|space)$/.test(c.join('+')))) || (cmd.op === 'type' && cmd.text.includes('\n'))) kind = 'key';
  else return;
  return { kind, key: createHash('sha256').update(JSON.stringify(cmd)).digest('hex').slice(0, 24) };
}

/** A definite miss or a refusal is different from a connection breaking during the change. */
const uncertain = (e) => !e.missing && !e.pushedBack && !e.cancelled && !e.refused && e.message !== 'user' &&
  (e.uncertain || e.name === 'Aborted' || e.name === 'AbortError' || /^(?:network|timeout|aborted|ECONNRESET|ETIMEDOUT|EPIPE)$/i.test(e.code) || e.status >= 500 || /timed? out|connection (?:lost|closed|reset)/i.test(e.message));

class Recovery {
  constructor(kept = {}) {
    this.pending = kept.pending || null;
    this.done = new Set(kept.done || []);
    this.interrupt();
  }

  // During uninterrupted work one line may be deliberate in several rounds.
  // After recovery the same lasting operation must not be issued blindly.
  interrupt() {
    this.avoid = new Set(this.done);
  }

  before(change) {
    if (this.avoid.has(change.key)) throw Object.assign(new Error('That change may already have run before the interruption. Check its result. Do not repeat it or try another way.'), { pushedBack: true });
    this.pending = change;
  }

  after(remember) {
    if (remember && this.pending) {
      this.done.add(this.pending.key);
      if (this.done.size > KEEP) this.done.delete(this.done.values().next().value);
    }
    this.pending = null;
  }

  get description() {
    return DOING[this.pending?.kind] || DOING.other;
  }

  toJSON() {
    return this.pending || this.done.size ? { pending: this.pending, done: [...this.done] } : undefined;
  }
}

module.exports = { Recovery, effect, uncertain, usable };
