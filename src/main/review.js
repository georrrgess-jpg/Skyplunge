'use strict';
// A preview owns the original operations. The renderer can only return their indices, never new instructions.
const { cut, LEANS } = require('./crew/wishes');
const LIMIT = 10;
const HEAD = /^(?:(?:hey )?bob[, ]+)?(?:(?:please|could you|can you|would you) )?(?:show me first|preview (?:the |your )?(?:changes|plan) first|show me (?:the |your )?plan first)(?=$|[\s.,:!?-])[\s.,:!?-]*(?:(?:and |then )?before you )?/i;
const TAIL = /(?:,\s*|\s+)(?:(?:but |and )?please |but |and )?(?:show me first|show me the plan first|preview (?:the )?changes first)[.!?]*$/i;
const MANY = /^(?:(?:please|can you|could you|bob)[, ]+)*(?:rename|send|delete|recycle|close|copy|move|change|edit|resize|download|create|sort|archive|open|convert|upload|remove|save|make|print|forward)\b.{0,60}?\b(\d+|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|a hundred|a dozen)\s+(?:[\w-]+ ){0,2}(?:files|pictures|images|photos|documents|pdfs|emails|messages|tabs|windows|copies|rows|tasks|items|folders|pages|invoices|records|links|sheets|reports|contacts|events|appointments)\b/i;

function request(text, armed = false) {
  const t = text.trim();
  if (HEAD.test(t)) return { text: t.replace(HEAD, '').trim() };
  if (TAIL.test(t) && !/^(?:type|write|say|dictate|paste)\b/i.test(t)) return { text: t.replace(TAIL, '').trim() };
  const n = MANY.exec(t)?.[1];
  if (armed || (n && (!/^\d+$/.test(n) || Number(n) > LIMIT)) || (t.match(/[;\n]/g)?.length >= LIMIT && cut(t).length > LIMIT)) return { text: t };
  return null;
}

/** Don't split quoted text, prose to type, or a dependent step from its object. */
function outline(text, talk) {
  const literal = /["“”‘`]|(?:^|\s)'|\b(?:write|type|dictate|paste|say|take a note|if|unless|until|when|whenever|after|before|without|except|or|instead|not|only|never|don['’]?t)\b/i.test(text);
  const parts = literal ? [] : cut(text);
  let rest = text;
  const rows = [];
  // cut() may rewrite phrases for a conversation. Never use a rewritten phrase as a new command.
  for (const p of parts.length > 1 ? parts : []) {
    if (rows.length) {
      if (p.next || LEANS.test(p.text) || /^(?:press|click|save|submit|send|print|enter|confirm)\b/i.test(p.text)) break;
      rest = rest.replace(/^(?:\s*[,;\n]\s*(?:and\s+)?|\s+and\s+)(?:also\s+)?/i, '');
    }
    if (!rest.startsWith(p.text)) break;
    rows.push(p);
    rest = rest.slice(p.text.length);
  }
  if (rest || !rows.length) rows.splice(0, rows.length, { text });
  return rows.map(({ text }) => {
    const plan = talk.understand(text);
    const detail = plan.complete ? plan.steps.map((s) => s.doing).filter(Boolean).join(' → ') : '';
    return { title: text, detail: detail || 'Check the details as I go. File changes may need a second review.' };
  });
}

/** Only the visible card may complete. Closing Bob's window, stopping or timing out approves nothing. */
class Reviews {
  constructor(home) {
    this.home = home;
    this.queue = [];
    this.held = new Set();
    this.next = 0;
    this.closed = () => this.clear();
  }

  view() {
    return { current: this.queue[0]?.card || null, waiting: Math.max(0, this.queue.length - 1) };
  }

  show() {
    const win = this.home.window?.();
    if (win !== this.window) {
      this.window?.off?.('closed', this.closed);
      this.window = win;
      win?.once?.('closed', this.closed);
    }
    this.home.tell('review', this.view());
  }

  /** @param quiet it is for a job beside the user, who may be typing: the card must not take the keyboard, nor their window away afterwards */
  ask(kind, items, signal, validate = (ids) => ids, { quiet = false } = {}) {
    if (signal?.aborted || !items.length) return Promise.resolve(null);
    return new Promise((resolve) => {
      const entry = { card: { id: ++this.next, kind, items, ...(quiet && { beside: true }) }, validate, quiet };
      const cancel = () => entry.done(null);
      const timer = setTimeout(cancel, 10 * 60e3);
      timer.unref?.();
      entry.release = (answer) => {
        this.held.delete(entry);
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        resolve(answer);
      };
      entry.done = (answer) => {
        const i = this.queue.indexOf(entry);
        if (i < 0) return this.held.has(entry) && entry.release(null);
        this.queue.splice(i, 1);
        // No task may start typing while another checklist still has the keyboard.
        if (answer) {
          entry.answer = answer;
          this.held.add(entry);
        } else entry.release(null);
        if (!this.queue.length && this.held.size) {
          // Only what works in the user's own windows needs Bob's out of the way.
          if (![...this.held].every((e) => e.quiet) || this.brought) this.home.window?.()?.hide?.();
          this.brought = false;
          for (const approved of this.held) approved.release(approved.answer);
        }
        this.show();
      };
      this.queue.push(entry);
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        if (this.queue.length === 1) {
          const win = this.home.window?.();
          if (quiet) this.brought = !win?.isVisible?.(); // it came up only for this
          this.home.open('review', { quiet });
        }
        this.show();
      } catch {
        cancel();
      }
    });
  }

  decide({ id, selected } = {}) {
    const entry = this.queue[0];
    if (!entry || id !== entry.card.id) throw new Error('That preview is no longer active.');
    if (selected === null) return entry.done(null);
    const n = entry.card.items.length;
    if (!Array.isArray(selected) || !selected.length || selected.length > n || !selected.every((i) => Number.isInteger(i) && i >= 0 && i < n)) throw new Error('Choose at least one change.');
    const result = entry.validate([...new Set(selected)].sort((a, b) => a - b));
    entry.done(result);
  }

  clear() {
    for (const entry of this.held) entry.release(null);
    for (const entry of [...this.queue]) entry.done(null);
  }
}

module.exports = { request, outline, Reviews, LIMIT };
