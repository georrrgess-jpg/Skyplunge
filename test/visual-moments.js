'use strict';
// The moments in which the sentences of corpus/visual.js are said, with a whole Bob, and what each sentence came to.
// Used by visual-bench.js, which counts, and by visual.test.js.
const { everyone, sleep } = require('./all-parts');
const { PACKS } = require('../src/main/ops');

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>', PNG = 'data:image/png;base64,iVBORw0KGgo=';
const TOLD = ['# Cold air holds heat', 'Air -> Evaporator: heat', 'term evaporator: the coil that takes up heat', 'say Even cold air holds heat.', '# Squeezing makes it hot', 'Evaporator -> Compressor: gas', 'say The compressor squeezes the gas until it is hot.', '# The heat goes into the house', 'Compressor -> House: heat', 'say The hot gas gives its heat to the water of the house.'];
const answered = (asked, answer) => async (b) => {
  b.agent.history.push({ role: 'user', text: asked }, { role: 'bob', text: answer });
  b.talk.lastTalk = Date.now();
};
/** What refs and buildplan of the others will be: only what is asked of them here. */
const stand = (b, name, what) => (b.ctx.parts[name] = { ...b.ctx.parts[name], current: () => ({ what, at: Date.now() }) });
/** Those two show and build; here they only write down what for. */
function helpers(b) {
  const asked = [], { parts } = b.ctx;
  b.talk.skills = b.talk.skills.filter((s) => !['refs', 'buildplan'].includes(s.part)); // their own words are tested where they are made
  parts.refs = { ...parts.refs, current: () => null, close() {}, show: async (what, o) => (asked.push({ who: 'refs', what, ...o }), { answer: `Here are photos of ${what}.` }) };
  parts.buildplan = { ...parts.buildplan, current: () => null, close() {}, start: async (o) => (asked.push({ who: 'buildplan', ...o }), { answer: `Here is the plan for ${o.what}.` }) };
  return asked;
}

const MOMENTS = {
  '': async () => {},
  told: answered('how does a heat pump work', 'A heat pump takes heat out of the air outside, squeezes the gas that carries it until it is hot, and gives that heat to the water of your heating.'),
  tower: answered('when was the Eiffel Tower built', 'The Eiffel Tower was built from 1887 to 1889, for the World’s Fair in Paris.'),
  money: answered('what does saving 200 a month come to in 10 years at 4 percent', 'Saving 200 a month at 4 percent comes to about 29,450 after 10 years. You put in 24,000 of it, and 5,450 is interest.'),
  async board({ agent: { explainer } }) {
    explainer.begin('How a heat pump works');
    TOLD.forEach((l) => explainer.add(l));
    explainer.finish();
  },
  async picture(b) {
    b.studio.keep({ c: { wish: 'a fox in the snow', subject: 'a fox in the snow', title: 'A fox in the snow', size: [1024, 1024], format: 'square', quality: 'low', n: 1 }, image: PNG }, { fresh: true });
  },
  async sketch(b) {
    b.studio.keep({ c: { wish: 'a cat', subject: 'a cat', title: 'A cat', size: [1024, 1024], format: 'square', quality: 'low', n: 1, free: true }, image: PNG }, { fresh: true });
  },
  async diagram(b) {
    b.board.show({ kind: 'diagram', title: 'Coffee order', svg: SVG, source: 'diagram flow Coffee order\n| Order -> Pay\n| Pay -> Brew' });
  },
  holo: async (b) => void (await b.route('Show me a hologram of a rocket', { wait: 40 })),
  refs: async (b) => void stand(b, 'refs', 'craftsman houses'),
  plan: async (b) => void stand(b, 'buildplan', 'a bookshelf'),
};

/** Which of the model's instructions would go along with this wish. */
const packsOf = (text) => PACKS.filter((p) => p.when?.test?.(text)).map((p) => p.name.replace(/\.js$/, ''));

/**
 * @returns { who, all, said, form, subject, packs }: the form it came to, by the part that took it. When the model gets it,
 * the form is '' and `packs` says what it has in hand; 'words' means that he would only have talked.
 */
async function said(t, { text, moment }, { wait = 5, options } = {}) {
  const b = await everyone(t, { bare: true, ...options });
  b.input.idle = 0;
  b.talk.setMaxListeners(0);
  const sent = [], { send } = b.agent, helped = options?.alone ? [] : helpers(b);
  b.agent.send = (wish, ...rest) => (sent.push(wish), send.call(b.agent, wish, ...rest));
  await MOMENTS[moment](b);
  await sleep(2);
  const got = await b.route(text, { wait }), v = b.ctx.parts.visual?.last?.(), brief = sent.length && !b.agent.running ? b.agent.lore.map((f) => f({ texts: [sent.at(-1)], wish: sent.at(-1), fresh: true })).filter(Boolean).join('\n') : '';
  b.talk.stopEverything();
  b.talk.end();
  b.quit();
  return { ...got, sent, helped, brief, ...((got.who === 'visual' || got.all.includes('visual')) && v ? { form: v.form, subject: v.subject } : { form: formOf(got) }), packs: got.who === 'agent' ? packsOf(text) : [] };
}
const FORM = { explain: 'explain', lab: 'explain', lessons: 'explain', holo: 'holo', art: 'picture', board: 'diagram', refs: 'refs', buildplan: 'build', lens: 'marks' };
function formOf(got) {
  const one = [...got.all, got.who].find((x) => FORM[x]);
  return one ? FORM[one] : got.who === 'question' ? 'words' : '';
}

/** Many at once. @returns the answers in the same order */
async function saidAll(t, rows, options) {
  const out = [];
  let i = 0;
  const work = async () => {
    for (let n; (n = i++) < rows.length;) out[n] = await said(t, rows[n], options).catch((e) => ({ who: `broken: ${e.message}`, all: [], form: 'broken', packs: [] }));
  };
  await Promise.all(Array.from({ length: 8 }, work));
  return out;
}

module.exports = { helpers, MOMENTS, TOLD, said, saidAll, packsOf };
