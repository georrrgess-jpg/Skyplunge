'use strict';
// Versions of a picture: two to four at once, side by side; one of them chosen,
// or two mixed into a new one; any two over each other to compare; and all that
// there have been, in a strip under the picture. Also what the board shows while
// a picture is on its way: his own quick sketch of it. Methods of Studio.
const { Opened } = require('../opening');
const { STYLES } = require('./styles');
const { core } = require('./wish');
const { compose } = require('./drawing');
const { paint } = require('./drawing');
const { untilStopped } = require('./pending');

const THUMB = 132; // pixels across
const WAYS = ['the most natural reading', 'another point of view and arrangement', 'other colours and another mood', 'the boldest and most surprising idea'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** So many next to each other that each is as large as can be. */
const colsFor = (n, [w, h]) => (n < 3 ? n : n === 3 ? (w <= h ? 3 : 2) : w / h < 0.8 ? n : 2);

// ------------------------------------------------------------------ words ---
const NTH = { first: 0, second: 1, third: 2, fourth: 3, '1st': 0, '2nd': 1, '3rd': 2, '4th': 3, one: 0, two: 1, three: 2, four: 3, 1: 0, 2: 1, 3: 2, 4: 3 };
const ONE = '(?:(?:the |that )?(first|second|third|fourth|1st|2nd|3rd|4th)(?: (?:one|picture|version|image|drawing|painting))?|(?:the |picture |version |option |number |no\\.? ?)*(one|two|three|four|[1-4]))';
// What can be taken over from another one, and the words for it.
const TRAIT = [
  ['colours', '(?:colou?rs?|colou?ring|palette|colou?r (?:scheme|palette)|tones?)'], ['light', '(?:light(?:ing)?|shadows?|mood|atmosphere|sunlight|glow)'],
  ['arrangement', '(?:arrangement|composition|layout|framing|angle|point of view|perspective|viewpoint|crop|pose)'], ['style', '(?:style|look|technique|manner|brush ?work|brush ?strokes|texture|feel)'],
];
const ANY_TRAIT = `(?:${TRAIT.map(([, re]) => re).join('|')})`;
const traitOf = (words) => TRAIT.find(([, re]) => new RegExp(`^${re}$`, 'i').test(words))?.[0] || words.toLowerCase();
const THING = `(${ANY_TRAIT}|(?!(?:one|first|second|third|fourth)\\b)[a-z][a-z' -]{2,24}?)`;
const nth = (a, b) => NTH[String(a || b || '').toLowerCase()];
const RE = (s) => new Opened(`^(?:now |and |ok |then |maybe |so )*(?:(?:i (?:want|like|'d like)|give me|show me|make(?: me)?|take|use|try|do|let's (?:try|do|take)|how about|what about|combine|mix|blend|merge|put together) )?${s}(?: please| together)?$`, 'i');
const MIXES = [
  // "The light of the first with the colours of the second": the first of them is the one that stays.
  [RE(`(?:the )?${THING} (?:of|from|in) ${ONE},? (?:with|and|but|plus|but with|together with) (?:the )?${THING} (?:of|from|in) ${ONE}`), (m) => ({ base: nth(m[2], m[3]), from: nth(m[5], m[6]), what: traitOf(m[4]), keep: traitOf(m[1]) })],
  [RE(`${ONE},? (?:but |and |just |only )*(?:with|in|using|having) (?:the )?${THING} (?:of|from|in) ${ONE}`), (m) => ({ base: nth(m[1], m[2]), from: nth(m[4], m[5]), what: traitOf(m[3]) })],
  [RE(`${ONE} (?:and|with|into) ${ONE}`), (m) => ({ base: nth(m[1], m[2]), from: nth(m[3], m[4]), what: '' })],
  [/^(?:mix|combine|blend|merge) (?:them|these|those|the two|both)(?: together| into one)?$/i, () => ({ base: 0, from: 1, what: '' })],
];
const MIXING = /^(?:now |and |ok |then |maybe |so )*(?:combine|mix|blend|merge|put together)\b/i;

/**
 * What is said to versions that hang side by side. @param n how many there are
 * @returns { kind: 'mix', base, from, what, keep } or { kind: 'large', open, mix } or { kind: 'large', all } or { kind: 'versus', a, b } or null
 */
function aboutTakes(text, n) {
  const t = core(text).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 160) return null;
  let m;
  if ((m = new RegExp(`^(?:compare|put|lay) ${ONE} (?:and|with|to|against|over|on top of|next to) ${ONE}(?: (?:next to|over|on top of) each other)?$|^(?:what(?:'s| is) )?the difference between ${ONE} and ${ONE}$`, 'i').exec(t))) {
    const [a, b] = m[1] || m[2] ? [nth(m[1], m[2]), nth(m[3], m[4])] : [nth(m[5], m[6]), nth(m[7], m[8])];
    return a !== b && a < n && b < n ? { kind: 'versus', a, b } : null;
  }
  for (const [re, make] of MIXES) {
    if (!(m = re.exec(t))) continue;
    const a = make(m);
    // "One and two" alone is no wish; mixing is.
    if (!a.what && !MIXING.test(t)) return null;
    return a.base !== a.from && a.base < n && a.from < n ? { kind: 'mix', ...a } : null;
  }
  if ((m = new RegExp(`^(?:(?:show me|open|enlarge|let me see|look at|zoom (?:in )?(?:on|into)|make) )${ONE} (?:bigger|larger|large|big|up close|closer|full ?screen|in detail|on its own)$|^(?:enlarge|zoom (?:in )?(?:on|into)|look at|let me see) ${ONE}$`, 'i').exec(t))) {
    const open = nth(m[1] || m[3], m[2] || m[4]);
    return open < n ? { kind: 'large', open } : null;
  }
  if (/^(?:show me )?(?:all(?: of (?:them|it)| two| three| four| versions| pictures)?|both(?: of them)?|the others)(?: (?:again|side by side|next to each other|together))*$/i.test(t)) return { kind: 'large', all: true };
  if (/^(?:none(?: of (?:them|these|those))?|i don'?t like (?:any|them|any of (?:them|these|those))|(?:neither|not any)(?: of (?:them|these|those))?|(?:some )?other ones|(?:show me |give me |make )?others)$/i.test(t)) return { kind: 'again', n };
  return null;
}
/** "Compare it with the one before": two versions of the same picture over each other. */
function aboutPast(text) {
  const t = core(text).toLowerCase();
  if (/^(?:compare (?:it|this|that|them|both)(?: (?:with|to|and|against) (?:the )?(?:one before|last one|previous(?: one| version)?|version before|old one|how it was(?: before)?))?|(?:show me )?(?:the )?(?:before and after|what(?:'s| has| is) (?:different|changed)|the difference|how it was before next to it)|what (?:did you change|changed|is different now))$/.test(t)) return { kind: 'versus', to: 'back' };
  if (/^compare (?:it|this|that) (?:with|to|and|against) (?:the )?(?:first(?: one| version)?|original|very first one)$/.test(t)) return { kind: 'versus', to: 0 };
  return null;
}

const EFFECTS = { grey: 'Black and white', blur: 'Blurred', vivid: 'More colorful', muted: 'Paler', flop: 'Upside down', mirror: 'Mirrored', left: 'Turned left', right: 'Turned right', pixel: 'In pixels', vignette: 'With a vignette', frame: 'With a frame', contrast: 'More contrast' };
/** What a change is called in the strip of versions: their own words, short. */
function calledBy(a) {
  if (a.kind === 'effect') return EFFECTS[a.effect] || cap(a.effect);
  if (a.kind === 'format') return cap(a.format);
  if (a.kind === 'again') return a.n > 1 ? '' : 'Another one';
  if (a.notext) return 'Without the text';
  const words = String(a.change || a.words || '').replace(/^(?:now|and|also|but|please)\s+/i, '').replace(/[.!?]+$/, '').trim();
  return words ? cap(words).slice(0, 48) : '';
}

/** What the image model reads to make one picture of two of its own. */
function mixPrompt({ what, keep }, c) {
  const HOW = {
    colours: 'its palette: the hues, their balance and how strong they are', light: 'its light: where it comes from, how hard it is, the time of day and the mood', arrangement: 'its arrangement: point of view, framing and where things stand', style: 'its technique: marks, texture, line and way of simplifying',
  };
  const taken = what ? HOW[what] || `only this from it: ${what}` : 'whatever is strongest in it, and let the two become one idea';
  return [
    `Make one picture out of the two given. They are two versions of the same wish: “${c.wish.replace(/[“”"]/g, "'")}”`,
    `Picture 1 stays: its subject, ${what === 'arrangement' ? 'its details, colours and light' : 'its arrangement and every detail'}${keep && keep !== what ? `, and above all ${HOW[keep]?.replace(/^its /, 'its ') || `its ${keep}`}` : ''}.`,
    `From picture 2 take ${taken}. Nothing else of picture 2 may come along.`,
    c.style && what !== 'style' ? `Style: ${STYLES[c.style].how}` : '', c.say ? `Keep the lettering “${c.say}” exactly.` : '',
    'One coherent picture made in one hand: no collage, no split, no frame, no added text, no watermark.',
  ].filter(Boolean).join('\n');
}

const methods = {
  // --------------------------------------------------------------- the wait ---
  /**
   * What the board shows until a picture is there: his own pencil sketch when he knows the subject, else their words on
   * the empty paper. Nothing in it is made up: the seconds are counted, and "of about" is how long the last one took.
   */
  making(c, extra = {}) {
    return { words: String(c.subject || c.title || '').slice(0, 120), since: Date.now(), took: this.lasted?.[c.quality] || 0, ...extra };
  },

  /** Sends his sketch after, as soon as it is traced. The page draws it while OpenAI works. */
  async sketchFor(job, c, m, stop) {
    const idea = compose(c.use === 'card' ? c.wish : c.subject || c.wish, { ratio: c.size[0] / c.size[1], seed: c.wish });
    if (!idea?.sure || c.background === 'transparent' || c.loose) return;
    const [w, h] = c.size.map((v) => Math.round(v / 2)), draw = (medium) => paint(idea.script, { w, h, medium, seed: c.wish }).svg;
    try {
      const wash = this.easel.picture({ src: draw('paint'), width: 480, height: Math.round((480 * h) / w), type: 'image/jpeg' }, stop);
      wash.catch(() => {});
      const lines = await untilStopped(stop, () => this.easel.read({ src: draw('colouring'), most: 760 }, stop));
      const { width, height, strokes } = await untilStopped(stop, () => this.trace(lines, { lines: true, size: 520 }, stop));
      m.sketch = { width, height, strokes: strokes.map(({ d, width: across }) => ({ d, width: across })) };
      m.wash = await untilStopped(stop, () => wash);
      if (this.job === job && !stop.aborted) this.board.extra?.(job.id, { making: m });
    } catch { /* then their words stay on the paper */ }
  },

  // --------------------------------------------------------- several at once ---
  /** Two to four at once, side by side with numbers; each hangs in its place as soon as it is there. */
  async several(c, { stop, job }) {
    const { n } = c, cols = colsFor(n, c.size), rows = Math.ceil(n / cols), agree = this.again(c), list = Array(n).fill(null), m = this.making(c), key = `${m.since}`, title = `Making ${n} versions`;
    const show = () => this.board.show({ ...(job.id ? { id: job.id } : {}), kind: 'picture', title: c.title, waiting: { title, size: [c.size[0] * cols, c.size[1] * rows] }, actions: [], extra: { takes: { n, cols, key, list: [...list] }, making: m } });
    job.id = show();
    void this.sketchFor(job, c, m, stop);
    const got = await Promise.allSettled(list.map((_, i) => this.order(job, { ...c, n: 1, prompt: `${c.prompt}\nThis is version ${i + 1} of ${n}: ${WAYS[i]}.`, glances: 0 }, { signal: stop, agree }).then((r) => {
      list[i] = r.image;
      if (!stop.aborted && this.job === job && list.some((x) => !x)) show();
      return r;
    })));
    const picks = list.filter(Boolean);
    if (stop.aborted || !picks.length) throw got.find((g) => g.reason)?.reason || Object.assign(new Error('stopped'), { code: 'stopped' });
    const how = { ...(this.now?.id === job.id && this.version ? {} : { fresh: true }), id: job.id };
    if (picks.length === 1) this.keep({ c: { ...c, n: 1 }, image: picks[0] }, how);
    else this.keep({ c, image: await untilStopped(stop, () => this.easel.grid({ list: picks, cols: colsFor(picks.length, c.size) }, stop)), picks, key, did: `${picks.length} versions` }, how);
    const short = picks.length < n ? ` ${n - picks.length === 1 ? 'One' : cap(['', 'one', 'two', 'three'][n - picks.length])} did not come.` : '';
    return { ok: true, text: picks.length === 1 ? `Here you go.${short}` : `Here are ${['', '', 'two', 'three', 'four'][picks.length]}. Which one do you like?${short}`, note: `On the board: ${picks.length} versions of ${c.title}, numbered. They can take one, or mix two: "picture change the light of 1 with the colours of 2".` };
  },

  /** What goes with the picture on the board: the versions side by side, and the strip of all there have been. */
  extras() {
    const { now, version: v } = this;
    if (now.loose) return null;
    now.versions.forEach((x, i) => (x.thumb === undefined ? this.thumb(now, x, i) : null));
    return {
      ...(v.picks ? { takes: { n: v.picks.length, cols: colsFor(v.picks.length, v.c.size), key: v.key || 'picks', list: v.picks } } : {}),
      ...(now.versions.length > 1 ? { past: this.past() } : {}),
    };
  },
  past() {
    const { now } = this;
    return { at: now.at, list: now.versions.map((v, i) => ({ thumb: v.thumb || '', label: v.did || (i ? `Version ${i + 1}` : 'The first one') })) };
  },
  thumb(now, v) {
    v.thumb = '';
    const [w, h] = v.c.size || [3, 2];
    Promise.resolve(this.easel.picture({ src: v.picks?.[0] || v.image, width: THUMB, height: Math.round((THUMB * h) / w), type: 'image/jpeg', back: '#ffffff' })).then((small) => {
      v.thumb = small;
      if (this.now === now && !now.loose && now.versions.length > 1 && !this.aside && !this.job && now.versions.every((x) => x.thumb !== '')) this.board.extra?.(now.id, { past: this.past() });
    }, () => {});
  },

  // ----------------------------------------------------------- mix, compare ---
  /** The list the numbers are about: what hangs there, or hung there last. */
  takes() {
    const { now, version } = this;
    return version?.picks ? version : now?.versions?.findLast((v) => v.picks) || null;
  },

  /** One picture out of two of them. Both are his, so nothing of theirs is sent. */
  mix(a, { signal, bill, onBegin = () => {} } = {}) {
    const from = this.takes(), both = from && [from.picks[a.base], from.picks[a.from]];
    if (!both?.every(Boolean)) return Promise.resolve({ ok: false, text: from ? `There are ${from.picks.length} to choose from.` : 'There is only one picture, so there is nothing to mix.' });
    if (!this.reach()) return Promise.resolve(this.beyond());
    const c = { ...from.c, n: 1 }, did = a.what ? `${a.base + 1} with the ${a.what} of ${a.from + 1}` : `${a.base + 1} and ${a.from + 1} together`;
    return (async () => {
      if (!(await this.afford(this.maker.price({ ...c, inputs: 2 }), 'Mixing the two'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      return this.work(async (stop, job) => {
        job.id = this.now.id;
        const title = `Mixing number ${did}`;
        this.board.show({ id: job.id, kind: 'picture', title: c.title, image: both[0], waiting: { title, size: c.size }, actions: [], extra: { making: this.making(c, { change: true }) } });
        onBegin({ ...c, doing: title });
        const images = await Promise.all(both.map((src) => this.easel.picture({ src, width: c.size[0], height: c.size[1], type: 'image/jpeg', back: '#ffffff' })));
        const { image, usd } = await this.order(job, { ...c, prompt: mixPrompt(a, c), images }, { signal: stop, agree: this.again(c, 2) });
        this.keep({ c, image, usd, did });
        return { ok: true, text: 'How’s that?', note: `On the board: number ${did}.` };
      }, { signal, bill, title: c.title });
    })().catch((e) => ({ ok: false, text: e.message, note: `They could not be mixed: ${e.message}` }));
  },

  /** Two over each other with a line between them that can be pulled. */
  versus(a) {
    const { now, version: v } = this, list = a.a === undefined ? null : this.takes();
    let two;
    if (list) two = [[list.picks[a.a], `Number ${a.a + 1}`], [list.picks[a.b], `Number ${a.b + 1}`]];
    else {
      const i = a.to === 0 ? 0 : now.at - 1, before = now.versions[i];
      if (!before || i === now.at) return { ok: false, text: 'There is only this one so far.' };
      two = [[before.picks?.[0] || before.image, i ? 'Before' : 'The first one'], [v.picks?.[0] || v.image, 'Now']];
    }
    if (!two.every(([image]) => image)) return { ok: false, text: 'I don’t have both of them.' };
    now.touched = Date.now();
    this.aside = true;
    this.board.show({ id: now.id, kind: 'picture', title: `${two[0][1]} and ${two[1][1].toLowerCase()}`, image: two[1][0], waiting: null, actions: [{ id: 'backto', label: 'Back to the picture' }], extra: { versus: { left: two[0][0], right: two[1][0], words: [two[0][1], two[1][1]], key: `${Date.now()}` } } });
    return { ok: true, text: '', note: 'Both are on the board, over each other, with a line to pull.' };
  },

  /** One of them large, or all again. That is the page's own doing. */
  large({ open, all }) {
    const from = this.takes();
    this.now.touched = Date.now();
    if (!this.version.picks && from) this.now.at = this.now.versions.indexOf(from), this.show();
    if (!from) return { ok: false, text: 'There is only this one so far.' };
    if (all && !this.aside) this.board.tell?.('canvas:take', { all: true });
    if (this.aside) this.show();
    if (!all) this.board.tell?.('canvas:take', { open });
    return { ok: true, text: '' };
  },

  /** What was pressed on the versions: "take:2", "past:0", "mix:0:1:colours". @returns whether it was one of these */
  pressed(action) {
    const [what, a, b, trait] = String(action).split(':'), i = Number(a), { now } = this;
    if (!['take', 'past', 'mix', 'versus'].includes(what) || !Number.isInteger(i)) return false;
    now.touched = Date.now();
    if (what === 'take') this.turnTo({ pick: i + 1 });
    else if (what === 'past' && now.versions[i]) (now.at = i), this.show();
    else if (what === 'versus') this.versus({ a: i, b: Number(b) });
    else if (what === 'mix') void this.carry(`mix ${i + 1} and ${Number(b) + 1}`, (o) => this.mix({ base: i, from: Number(b), what: String(trait || '') }, o));
    return true;
  },
};

module.exports = { methods, aboutTakes, aboutPast, calledBy, mixPrompt, colsFor };
