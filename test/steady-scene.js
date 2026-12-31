'use strict';
// One scene on the pretend desktop of steady-world.js with a model whose replies are written down: what Bob makes of them, what
// he tells the model, and how long it takes. For tests; the clock is a pretend one, so that waiting takes no time.
const { whole } = require('./whole');
const { clock } = require('./steady-clock');
const { desktop } = require('./steady-world');
const { said, images } = require('./steady-model');
const { PACES } = require('../src/main/settings');

/**
 * @param task { ask, start, screens, … } as for steady-world.js
 * @param replies what the model writes, one after the other: texts, or functions of what it was told and of the desktop
 * @param at what happens at which moment: { ms: (d, talk) => … }
 * @param later so many ms after a question the person answers it
 * @returns { told: what each request said, pictures: of each, d, seconds, captions, agent, asked: questions to the person }
 */
async function scene(task, replies, { settings = {}, at = {}, say = true, later = 500 } = {}) {
  const time = clock();
  try {
    time.clean();
    return await time.run((async () => {
      const after = [], values = { approval: 'risky', budget: 1e6, instructions: '', mouse: 'fast', inkSize: 21, check: 'off', ...settings };
      const r = await whole({ after: (f) => after.push(f) }, { asleep: true, budget: 1e6 }), { agent } = r, begun = Date.now();
      Object.assign(agent.settings, { get: (k) => values[k], pace: () => PACES.smart });
      const d = desktop(r, { name: 'scene', ...task });
      await d.ready;
      r.ctx.parts.notice = require('../src/main/parts/notice')(r.ctx, { make: null });
      const told = [], pictures = [], captions = [], asked = [], when = [], states = [], errors = [];
      agent.socket.prewarm = async () => ({ id: 'warm', usage: {} });
      agent.socket.create = async (body, { onDelta, aside }) => {
        const usage = { input_tokens: 4000, output_tokens: 60, input_tokens_details: { cached_tokens: 3000 } };
        if (aside || body.instructions) return { id: 'aside', usage, output: [{ type: 'message', content: [{ text: 'OK' }] }] };
        const n = told.push(said(body)) - 1, next = replies[n];
        pictures.push(images(body));
        when.push(Date.now() - begun);
        const text = typeof next === 'function' ? next(told[n], d) : next ?? 'done That is all.';
        await new Promise((x) => setTimeout(x, 800));
        for (const line of text.split('\n')) onDelta('tool', `${line}\n`);
        return { id: `r${n}`, usage, output: [{ type: 'custom_tool_call', call_id: `c${n}` }] };
      };
      r.talk.on('approval', (a) => a && (asked.push(a.question), setTimeout(() => agent.answer(say), later)));
      r.talk.on('caption', (c) => c.text && c.kind !== 'stream' && captions.push(c.text));
      agent.on('state', (name, detail) => states.push([name, detail]));
      agent.on('error', (e) => errors.push(e.message));
      for (const [ms, what] of Object.entries(at)) setTimeout(() => what(d, r.talk), +ms);
      r.talk.work(task.ask);
      do await new Promise((x) => setTimeout(x, 100)); while (agent.running && Date.now() - begun < 600e3);
      const seconds = (Date.now() - begun) / 1000;
      r.talk.end();
      await Promise.race([Promise.all(after.map((f) => f())).catch(() => {}), new Promise((x) => setTimeout(x, 60e3))]);
      return { told, pictures, d, seconds, captions, agent, asked, when, states, errors };
    })());
  } finally {
    time.off();
  }
}

const button = (name, does, more = {}) => ['button', name, { ...more, ...(does && { does }) }], field = (name, more = {}) => ['field', name, more];
const box = (title, text, items) => () => ({ box: true, title, text, items });
const close = (d) => d.close();

module.exports = { scene, button, field, box, close };
