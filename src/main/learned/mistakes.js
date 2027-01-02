'use strict';
// What went wrong and how they wanted it: kept on this PC, told to the model when the same is
// asked for again, and gone by at once where that is certain. A lesson is made of what the user
// said themselves and of the steps in the form that routines.js would keep them in. Nothing
// else that was on the screen gets in, as that may be private and must never tell Bob what to do.
const { keyOf, likeness, keepable, saidIn, pointsBack, endWords } = require('../routines');
const { FORM } = require('./phrases');
const { isSecret, isDelicate } = require('../memory/secrets');
const { stem } = require('../memory/words');
const { read, writeSync } = require('../safe-file');

const MOST = 200;
const LONGEST = 240; // letters of one text
const ALIKE = 0.62; // how near another request has to be to hear of it
const TOLD = 3; // lessons for one request
const GOES = new Set(['open', 'file', 'focus', 'tab']); // what can be gone by again without the model

const tidy = (s) => String(s || '').replace(/[\p{Cc}\p{Zl}\p{Zp}<>[\]]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, LONGEST);
const same = (a, b) => keyOf(a) === keyOf(b);

/** The steps of a job as they may be kept: "file budget", with "…" for what may not. */
function stepsOf(entries, said, max = 4) {
  const words = saidIn(said);
  return entries.filter((e) => !['expect', 'until', 'if', 'unless', 'end', 'read'].includes(e.op)).slice(-max)
    .map((e) => keepable(e, words, false)?.line || `${e.op} …`).filter(Boolean);
}
/** Whether these steps say all there is to say, so that they can be gone again as they are. */
function whole(entries, said) {
  const words = saidIn(said), deeds = entries.filter((e) => !['expect', 'until', 'end', 'read'].includes(e.op));
  return deeds.length > 0 && deeds.length <= 2 && deeds.every((e) => GOES.has(e.op) && keepable(e, words, false)?.sure);
}

// Words that ask for the same: a rule for "summarize the notes" holds for "make a summary of the notes".
const ALSO = new Map(Object.entries({ mail: 'email', draft: 'write', compose: 'write', create: 'make', build: 'make', summary: 'summarize', sum: 'summarize', summarise: 'summarize', photo: 'picture', image: 'picture', into: 'to', ppt: 'presentation', deck: 'presentation', slides: 'presentation', sheet: 'spreadsheet', excel: 'spreadsheet', doc: 'document' }).map(([a, b]) => [stem(a), b]));
const sense = (key) => {
  const words = key.split(' ').map((w) => stem(ALSO.get(stem(w)) || w));
  return words.filter((w) => w !== 'make' || !words.includes('summar')).join(' '); // "make a summary" has the deed in its noun
};
const nearness = (a, b) => Math.max(likeness(a, b), likeness(sense(a), sense(b)));

const PREP = /\b(as|in|into|to|with|on|at|from|by)\b/i;
/** What a rule is about: "always save it as PDF" is about what it is saved as. */
function matter(rule) {
  const t = rule.toLowerCase().replace(/[‘’]/g, "'").replace(/^(?:(?:please|always|just|you should|you must|i want you to|next time|do) )+/, ''), not = /^(?:never|don't|do not|stop)\b/.test(t), bare = t.replace(/^(?:never|don't|do not|stop)(?: ever)? /, '');
  const verb = bare.split(' ')[0].replace(/ing$/, '');
  return { not, what: `${verb} ${/^(?:use|open|us)$/.test(verb) ? '' : (PREP.exec(bare) || [''])[0]}`, bare };
}
/** Two rules that cannot both be kept: the newer one is what they want. */
const instead = (a, b) => ((x, y) => (x.not === y.not ? !x.not && x.what === y.what : x.bare === y.bare))(matter(a), matter(b));

class Mistakes {
  constructor(file = null, now = Date.now) {
    this.now = now;
    this.list = [];
    this.next = 1;
    this.changed = () => {};
    if (file) this.load(file);
  }

  load(file) {
    this.file = file;
    try {
      const saved = read(file) || {};
      for (const l of Array.isArray(saved.list) ? saved.list : []) {
        const m = l && this.shape(l);
        if (m) this.list.push({ ...m, id: this.next++ });
      }
      this.list = this.list.slice(-MOST);
    } catch {} // nothing learnt yet
  }

  /** Checked like something new, as whatever is in the file reaches the model. */
  shape({ ask, said, did, route, sure, redo, end, by, at, n, chat }) {
    const texts = (a, max) => (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').map(tidy).filter(Boolean).slice(0, max);
    const l = { ask: tidy(ask), said: tidy(said), did: texts(did, 4), route: texts(route, 4), sure: sure === true, redo: tidy(redo), end: tidy(end), by: ['told', 'mine'].includes(by) ? by : 'told', at: Number(at) || this.now(), n: Number(n) || 1, ...(chat ? { chat: true } : {}) };
    if (!l.ask || (!l.said && !l.did.length)) return null;
    return [l.ask, l.said, l.redo, ...l.did, ...l.route].some((s) => isSecret(s) || isDelicate(s)) ? null : l;
  }

  save() {
    this.changed();
    if (!this.file) return;
    try {
      writeSync(this.file, JSON.stringify({ version: 1, list: this.list }));
    } catch (e) {
      console.error('Could not keep what they corrected:', e.message);
    }
  }

  /** @returns the lesson, or null when it is not one to keep */
  add(lesson) {
    const l = this.shape({ ...lesson, at: this.now() });
    if (!l) return null;
    const old = this.list.find((x) => same(x.ask, l.ask) && !!x.chat === !!l.chat);
    // A second rule for the same request does not put the first one out, unless it is about the same steps.
    const both = old && lesson.also && old.said && !same(old.said, l.said) ? tidy([...old.said.split('; ').filter((r) => !instead(r, l.said)), l.said].join('; ')) : l.said;
    const fresh = { ...l, said: both, ...(lesson.also && old ? { did: old.did, route: old.route, sure: old.sure, redo: old.redo, end: old.end } : {}), n: (old?.n || 0) + 1, id: this.next++ };
    this.list = [...this.list.filter((x) => x !== old), fresh].slice(-MOST);
    this.save();
    return fresh;
  }

  edit(id, { ask, said }) {
    const old = this.list.find((x) => x.id === id);
    if (!old) throw new Error('That one is gone already.');
    // They have put it in other words, so the steps that went with the old ones say nothing any more.
    const next = this.shape({ ...old, ask: ask ?? old.ask, said: said ?? old.said, did: [], route: [], sure: false, redo: '', end: '', by: 'mine', at: this.now() });
    if (!next?.said) throw new Error(tidy(said) ? 'I don’t keep passwords, numbers of accounts or private matters.' : 'Tell me what I should do then.');
    this.list = this.list.map((x) => (x === old ? { ...next, id } : x));
    this.save();
  }

  remove(id) {
    const gone = this.list.filter((x) => x.id === id);
    if (gone.length) this.keepBack(gone);
    return gone.length;
  }
  clear() {
    const gone = this.list;
    if (gone.length) this.keepBack(gone);
    return gone.length;
  }
  keepBack(gone) {
    this.gone = gone;
    this.list = this.list.filter((x) => !gone.includes(x));
    this.save();
  }
  undo() {
    if (!this.gone) return false;
    this.list = [...this.list, ...this.gone.filter((g) => !this.list.some((l) => same(l.ask, g.ask) && !!l.chat === !!g.chat))].sort((a, b) => a.at - b.at);
    this.gone = null;
    this.save();
    return true;
  }

  /** The lessons that bear on a request, the nearest first. */
  about(text, { chat = false } = {}) {
    const key = keyOf(text);
    if (!key || pointsBack(text)) return [];
    return this.list.filter((l) => !!l.chat === chat && (!chat || l.by === 'mine' || FORM.test(l.said))).map((l) => ({ l, s: keyOf(l.ask) === key ? 2 : nearness(keyOf(l.ask), key) })).filter((x) => x.s >= ALIKE).sort((a, b) => b.s - a.s || b.l.at - a.l.at).slice(0, TOLD).map((x) => x.l);
  }

  /** One line for the model, or ''. */
  words(lessons) {
    if (!lessons.length) return '';
    const one = (l) => `asked “${l.ask}”${l.did.length ? `, you did \`${l.did.join(' → ')}\`` : ''}${l.said ? `, and they said: “${l.said}”` : ', and that was wrong'}${l.route.length ? `. What was right then: \`${l.route.join(' → ')}\`` : ''}`;
    return `Learned from this user's own corrections; where it fits, do it right the first time and do not mention it: ${lessons.map(one).join('. Also: ')}${lessons.some((l) => l.chat) ? '. That is about the form of an answer; what is true stays true, also when they had doubted it' : ''}`;
  }

  /** The very same request again, with steps that can be gone by themselves. */
  exact(text) {
    if (pointsBack(text)) return null;
    const key = keyOf(text);
    return this.list.find((l) => !l.chat && keyOf(l.ask) === key) || null;
  }
}

module.exports = { Mistakes, nearness, stepsOf, whole, tidy, endWords, same };
