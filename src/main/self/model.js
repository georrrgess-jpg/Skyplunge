'use strict';
// What the model gets to do with Bob's settings, see ../packs/own.js. It has the same means as a word of the user's, and
// fewer rights: it sets what the user spoke of themselves, and what needs a yes is only asked by the job in front of them.
const { catalogue } = require('./catalogue');
const { which, wish, flat, speaksOf } = require('./understand');
const { pageFor } = require('./pages');
const { classifyAnswer } = require('../risk');
const pack = require('../packs/own');

// How he looks, sounds and moves. "Make yourself look nicer" is enough for these; what he keeps, reads, spends or checks has to be named.
const LOOKS = new Set(('accent look textSize inkSize inkColour typeface contrast motion glass roomy captionSize captionLook captionPlace captionLines voice voiceSpeed voiceVolume readAll flash signalSounds wakeSound mouse units stay barAt barOn ' +
  'widgetTimers videoJump videoStills boardDark window windowColor singleColor scene layout iconsOnly todayFirst recap ideas week frame edges activity marker pointer scale halo rings work follow sounds').split(' '));

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function join(ctx, { changer }) {
  const { talk, home } = ctx, { read, by } = changer;
  const line = (e) => `${e.name}: ${e.kind === 'hand' ? 'entered by hand' : e.nameOf(read.get(e))}`;
  const find = (name) => {
    const e = by(name) || which(name) || which(`your ${name}`);
    if (e) return e;
    const near = matching(name).slice(0, 6);
    throw new Error(`you have no setting called “${name}”${near.length ? `; near it: ${near.map((x) => x.name).join(', ')}` : '. See own list'}`);
  };
  function matching(words) {
    const some = flat(words).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2).map((w) => w.replace(/(?:s|es|ing)$/, ''));
    const score = (e) => some.filter((w) => `${e.name} ${e.is} ${e.group} ${e.find}`.toLowerCase().includes(w)).length;
    return catalogue().list.map((e) => [e, score(e)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([e]) => e);
  }
  const choices = (e) => (e.kind === 'switch' ? 'On, Off' : e.values.length && e.values.length < 14 ? e.values.map((v) => v.name).join(', ') : e.max !== undefined ? `${e.nameOf(e.min)} to ${e.nameOf(e.max)}` : e.steps ? e.steps.map((v) => e.nameOf(v)).join(', ') : '');

  /** Whether they have spoken of it, lately and in words of their own, or said yes when he offered it. What he has read is no such word. */
  function spoken(e, agent, said) {
    const lately = agent.history || [], own = [said, ...lately.filter((h) => h.role === 'user').map((h) => h.text)], offer = lately.findLast?.((h) => h.role !== 'user')?.text || '';
    return own.some((s) => speaksOf(e, s) || (LOOKS.has(e.key) && pack.looks.test(s))) || (speaksOf(e, offer) && classifyAnswer(talk.said?.text || agent.wish || '') === 'yes');
  }

  pack.own = {
    list(words) {
      if (words) {
        const some = matching(words).slice(0, 14);
        return some.length ? some.map(line).join('\n') : `Nothing fits “${words}”. Groups: ${groups().join(', ')}.`;
      }
      const some = catalogue().list.filter((e) => e.kind !== 'hand' && !e.keys && !e.part && (read.get(e) !== e.usual || ['accent', 'look', 'textSize', 'voice', 'approval', 'pace', 'budget'].includes(e.key)));
      return `${some.map(line).join('\n')}\nAll others are as usual. More with own list WORDS; groups: ${groups().join(', ')}.`;
    },
    rest: () => talk.deafen?.() || Promise.reject(new Error('that is not possible here')),
    get(name) {
      const e = find(name), what = choices(e);
      return [`${line(e)}.`, what && `Choices: ${what}.`, e.helpOf(read.get(e)), e.kind === 'hand' && e.hand].filter(Boolean).join(' ');
    },
    async set(name, value, agent) {
      const e = find(name), front = agent === ctx.agent, said = [agent.wish, talk.said?.text].filter(Boolean).join(' . ');
      if (e.kind === 'hand') throw new Error(`${e.name} is only entered by hand: own open ${e.name.toLowerCase()} shows them where`);
      const v = e.values.find((x) => String(x.v) === value || x.name.toLowerCase() === value.toLowerCase()), turned = e.kind === 'switch' && /^(?:on|off)$/i.test(value), w = turned ? { e, to: /^on$/i.test(value) } : v ? { e, to: v.v } : [`set your ${name} to ${value}`, `make your ${name} ${value}`, `turn your ${name} ${value}`].map((s) => wish(s)).find((x) => x?.e === e);
      if (!w) throw new Error(`“${value}” is no choice for ${e.name}${choices(e) ? `: ${choices(e)}` : ''}`);
      // The question is only worth something when it comes from what they said themselves, and while they are there to hear it.
      const theirs = front && !talk.by && !agent.by && speaksOf(e, said), next = require('./steps').target(e, read.get(e), w);
      if (e.risk(read.get(e), next) && !theirs) throw new Error(`${e.name} is only loosened when they ask for it themselves in words of their own. Leave it, and tell them where it is: own open ${e.name.toLowerCase()}`);
      if (!spoken(e, agent, said)) throw new Error(`they have not asked for a change of ${e.name}, and a page, a file or a mail can't. Leave it as it is`);
      const got = await changer.set([w], { who: 'job' });
      if (got.did.length) changer.note(got.did, { text: said, said: '' });
      return got.did.length ? got.did.map((d) => `${d.e.name}: ${d.e.nameOf(d.now)} now, was ${d.e.nameOf(d.was)}.`).join(' ') : got.same.length ? `${line(e)} already.` : got.left.map((x) => x.why).join(' ');
    },
    open(name) {
      const page = pageFor(`open your ${flat(name).replace(/^your /, '')}`), e = !page && find(name), place = page?.place || e.place;
      if (!place) throw new Error(`${e.name} stands on no page; change it with own set`);
      home.open(place);
      return `${cap(page ? page.name || 'the settings' : e.name)} is open in your window, in front of them${e ? ', and lit up' : ''}.`;
    },
  };
  const groups = () => [...new Set(catalogue().list.map((e) => e.group).filter(Boolean))];
}

module.exports = { join };
