'use strict';
// The studio's side of the reference board: "draw it like the second one",
// "paint something like these". Says what is wanted of the pictures that they
// have picked there, and does it: by hand on this computer, or with the image
// model, which asks before a picture leaves it. Methods of Studio.
const { fromReference, mediumOf } = require('./reference');

const FROM = '(?:(?:just |a (?:bit|little|lot) |much |more |very )*like|(?:in|with) the (?:same )?(?:style|look|manner|colou?rs) of|based on|inspired by|after|from|similar to)';
const IT = new RegExp(`^((?:draw|paint|sketch|make|create|design|generate|illustrate|do)(?: me| us)?) (?:it|that|one|mine)(?=,? ${FROM} )`, 'i');
const SOME = new RegExp(`^(?:draw|paint|sketch|make|create|design|generate|illustrate|do|give me|i want)(?: me| us)? (?:something|anything|a (?:new )?(?:one|picture)|another(?: one| picture)?|one) ${FROM} this picture(.*)$`, 'i');
const TURN = /^(?:turn|make|change|transform) this picture (?:into|look like|to) (.+)$/i;
const THEN = /^(.*\bthis picture),? ((?:but|only|and|with|without|at|in|on|as) .+)$/i;
const SAME = /^(?:they|you|we|people|water|news|stairs|scissors|glasses|series|species)$/i;

/** "craftsman house" in a sentence: "a craftsman house". Names, several of a thing and stuff stay as they are. */
function named(subject) {
  const t = String(subject || '').trim(), last = t.split(' ').at(-1);
  if (!t || /^(?:an?|the|some|my|our|two|three|four|five|six|\d+) /i.test(t) || /^[A-Z]/.test(t) || SAME.test(last) || /[^s]s$/.test(last)) return t || 'a picture';
  return `${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}`;
}

/**
 * What a sentence asks of pictures from the board, which stands as "this picture" in it.
 * @param subject what the board is about, in their own words @returns the same as fromReference, with the subject; or null
 */
function fromBoard(said, subject = '') {
  const t = String(said).trim().replace(IT, (_, verb) => `${verb} ${named(subject)}`);
  let m = SOME.exec(t);
  if (m) {
    const more = m[1].replace(/^,? ?(?:but |only )?/, '').trim();
    return { way: 'model', source: {}, wish: `${named(subject)}${more ? `, ${more}` : ''}`, change: '', fresh: !more, subject, clear: true };
  }
  if ((m = TURN.exec(t))) {
    const medium = mediumOf(m[1].toLowerCase());
    return medium ? { way: 'hand', source: {}, medium, subject } : { way: 'model', source: {}, wish: m[1], change: `turn it into ${m[1]}`, subject, clear: true };
  }
  const whole = fromReference(t);
  // "Paint the second one as a winter scene": what becomes a winter scene is what the board is about.
  if (whole) return { ...whole, subject, ...(whole.way === 'model' && /^(?:as|into|in|with|wearing|on|at|riding|holding|playing) /i.test(whole.wish) ? { wish: `${named(subject)} ${whole.wish}` } : {}) };
  // "Draw it like the third, but at night": what comes after belongs to the wish.
  if (!(m = THEN.exec(t))) return null;
  const a = fromReference(m[1]), more = m[2].replace(/^(?:but|only|and) /i, '');
  if (!a || a.way === 'keep') return null;
  if (a.way === 'hand') return { way: 'model', source: a.source, wish: `${named(subject)}, ${more}`, change: '', subject, clear: true };
  return { ...a, wish: `${a.wish}, ${more}`, said: undefined, change: '', subject };
}

/** Whose picture it was, to be said with what was made after it. */
const after = ({ author, licence }) => (author ? `The picture it follows is by ${author.replace(/^Unknown author$/, 'an unknown author')}${licence ? `, ${licence}` : ''}.` : '');

const methods = {
  fromBoard(said, subject) {
    return fromBoard(said, subject);
  },

  /** @param way from fromBoard() @param pictures [{ image, name, author, licence }], the first one first */
  async afterBoard(way, pictures, { signal, bill, onBegin = () => {} } = {}) {
    const [first] = pictures, named_ = pictures.map((p) => ({ image: p.image, name: p.name || 'the picture', from: 'board', author: p.author, licence: p.licence }));
    if (way.way === 'keep') {
      this.sources.keep(named_[0]);
      return { ok: true, text: 'Got it. What shall I draw from it?', note: 'They gave you a picture of their reference board as a pattern. "picture WISH +copied" works from it.' };
    }
    if (way.way === 'hand') {
      const r = await this.byStrokes(named_[0], { medium: way.medium, detail: way.detail || 1, bold: 1, colour: way.colour !== false }, { signal, bill, onBegin });
      return r.ok ? { ...r, text: `Here you go, drawn by hand. ${after(first)}`.trim() } : r;
    }
    // What to draw and how it is to look can both come from one of them; of several, what they share.
    const both = way.fresh || !!way.source;
    const r = await this.fromPictures({ ...way, given: true }, { source: both ? named_[0] : null, style: named_[0], more: named_.slice(1) }, { signal, bill, onBegin });
    return r.ok && this.version?.ref ? { ...r, text: `${r.text || 'Here you go, drawn by hand.'} ${after(first)}`.trim() } : r;
  },
};

module.exports = { methods, fromBoard, named };
