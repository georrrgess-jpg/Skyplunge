'use strict';
// What "this", "that" and "it" are when somebody wants to see it: what he has just told them, what of his is up, the text
// they have selected, or what the pointer is on. The newest of them, except that "no, a drawing" is about what is up.
const { matter } = require('./form');
const { subject } = require('./words');
const { visualWish } = require('./wish');
const { moreOf } = require('../explain/wishes');
const privateView = require('../private-view');

const FRESH_MS = 12 * 60e3; // so long "that" is what he said last
const NOTED = /^\((?!Go on)/; // "(Showed a hologram: Rocket)": what he did, and nothing he told
const REPORT = /^(?:Done|Okay|OK|Opened|Stopped|Sorry|Saved|I (?:couldn|can)['’]t)\b/;
const MADE = new Set(['picture', 'sketch', 'refs', 'holo', 'build']); // "it" after "draw a dog" is the dog, and not the drawing of one
const OF_HIS = /^(?:Show me|Explain|Go deeper on|More about) “?(.+?)”?(?: more simply)?$/; // what his own buttons ask, see parts/visual.js

module.exports = (ctx) => {
  const { agent, talk } = ctx;

  /** The last thing he told them, with the question that began it: "simpler" and "show me" in between are not it. */
  function told() {
    const past = agent.history || [], at = Math.max(talk.lastTalk || 0, agent.repliedAt || 0);
    if (Date.now() - at > FRESH_MS) return null;
    const k = past.findLastIndex((h) => h.role === 'bob' && !NOTED.test(h.text || ''));
    if (k < 1 || REPORT.test(past[k].text)) return null;
    let asked = '';
    for (let i = k - 1; i >= 0 && !asked; i--) {
      const { role, text = '' } = past[i];
      if (role !== 'user') continue;
      const w = !moreOf(text) && visualWish(text, { told: true });
      if (!moreOf(text) && !(w && w.ref)) asked = OF_HIS.exec(text)?.[1] || (w && MADE.has(w.form) && w.subject) || text;
    }
    return asked ? { asked, answer: past[k].text, at, last: k === past.length - 1 } : null;
  }

  /** What of his is on the screen, the one they had to do with last. @returns { kind, what, at, source, scenes } or null */
  function up() {
    const { parts } = ctx, all = [], now = Date.now();
    const add = (kind, what, at, more = {}) => what && all.push({ kind, what: String(what).replace(/^(?:An?|The) (?=[a-z])/, (x) => x.toLowerCase()), at: Number(at) || 1, ...more });
    const e = agent.explainer?.now?.(), on = agent.sketch?.board?.current?.() || parts.canvas?.current?.() || null, v = agent.studio?.version;
    if (e) add('explain', e.title, on?.talks ? on.at : 1, { scenes: e.scenes, i: e.i });
    if (on && !on.talks && on.kind === 'diagram') add('diagram', on.title, on.at, { source: on.source });
    if (on && on.kind === 'picture') add(v?.c?.free ? 'sketch' : 'picture', v && !v.ref ? subject(v.c.subject || v.c.wish || on.title) : on.title, on.at);
    const h = agent.holo?.current?.(), near = h && (agent.holo.attention?.() || {});
    if (h) add('holo', h.title, near.fresh ? now - 1000 : near.near ? now - 60e3 : 2);
    for (const [kind, part] of [['refs', parts.refs], ['build', parts.buildplan]]) {
      const c = part?.current?.() || part?.now?.();
      // A plan stands in the window of the hologram, and is what they mean by it then.
      const name = c && (c.subject || c.what || c.title);
      if (c) add(kind, kind === 'build' && /^[A-Z][a-z]+(?: [a-z]+)*$/.test(name) ? `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name.toLowerCase()}` : name, c.at || (kind === 'build' && all.find((x) => x.kind === 'holo')?.at + 1) || 3);
    }
    return all.sort((a, b) => b.at - a.at)[0] || null;
  }

  /** What visualWish wants to know, for one look at it. */
  const now = () => {
    const t = told(), u = up();
    return { told: !!t, on: u?.kind || '', selected: (ctx.parts.text?.inside?.selected?.pressed || 0) > Date.now() - 60e3 };
  };

  const quietly = async (fn) => {
    try {
      return await fn();
    } catch {
      return null;
    }
  };
  /** A name is something one can look up pictures of. A sentence is not: it has to be explained. */
  const nameIn = (s) => (s.length <= 60 && s.split(/\s+/).length <= 4 && !/[.!?:;\n]/.test(s) ? s : '');
  /** Selected words. Without `keys` only what Windows tells by itself, with it as for "explain this". */
  async function chosen(keys) {
    const s = await quietly(() => ctx.parts.text?.inside?.selected?.take(keys ? {} : { exact: true }));
    const text = s && !s.no ? String(s.text || '').trim() : '';
    return text.length > 1 ? of({ material: text.slice(0, 1600), what: nameIn(text), from: 'selected' }) : null;
  }
  /** What the pointer is on, by its name: a heading, a picture, a link. */
  async function pointed() {
    const { uia, input } = ctx, sel = ctx.parts.text?.inside?.selected, here = sel?.look?.();
    if (!uia?.lookAt || !here || ['window', 'private', 'vault'].includes(here.no) || (here.win && privateView.isProtected(here.win.id))) return null;
    const at = await quietly(() => input.cursor());
    if (!at) return null;
    const hit = await quietly(() => uia.lookAt(at.x, at.y)), name = !hit || hit.password || hit.button ? '' : String(hit.name || '').trim();
    return name.length > 2 && name.length < 400 ? of({ material: name, what: nameIn(name), from: 'pointed' }) : null;
  }

  /** @returns { what, thing, asked, answer, material, from } */
  function of(m) {
    const k = m.asked ? matter(m.asked, m.answer) : m.what ? matter(m.what) : {};
    return { asked: '', answer: '', material: '', ...m, what: k.what || m.what || '', thing: k.thing || (m.what && !k.how ? subject(m.what) : '') };
  }
  const ofUp = (u) => ({ ...of({ what: u.what, from: u.kind, source: u.source, scenes: u.scenes, i: u.i }), thing: u.kind === 'explain' || u.kind === 'diagram' ? matter(u.what).thing || u.what : u.what });

  /**
   * @param wish as visualWish gives it  @returns what it is about, or null when only they can say
   */
  async function resolve(wish, said = '') {
    if (wish.subject) return of({ what: wish.subject, from: 'words' });
    const t = told(), u = up(), here = /\b(?:this|these|here|selected|highlighted)\b/i.test(said), pressed = ctx.parts.text?.inside?.selected?.pressed || 0;
    if (here && pressed > Math.max(t?.at || 0, u?.at || 0)) {
      const s = await chosen(false);
      if (s) return s;
    }
    if (u && (wish.instead || !t || u.at >= t.at)) return ofUp(u);
    if (t) return of({ asked: t.asked, answer: t.answer, from: 'answer' });
    return (await chosen(here)) || (await pointed());
  }
  return { told, up, now, resolve, of };
};
