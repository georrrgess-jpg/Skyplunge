'use strict';
// A day with Bob for the tests of what makes him helpful: all his parts, and a model whose answers are written beforehand.
require('./by-day');
const { everyone, sleep } = require('./all-parts');
const { DEFAULTS } = require('../src/main/settings');

const texts = (body) => (body.input || []).map((m) => (Array.isArray(m.content) ? m.content : Array.isArray(m.output) ? m.output : []).map((c) => c.text || '').join('\n') || (typeof m.output === 'string' ? m.output : ''));

/** @param options.answers [{ re, aside, reply, pieces }], the first that fits what was asked; `pieces` come one after the other */
async function day(t, options = {}) {
  const b = await everyone(t, { real: true, pages: new Map(), ...options });
  const { ctx, talk, agent } = b, vals = { ...DEFAULTS, approval: 'risky', critic: 'off', ...options.values }, { settings } = ctx, { get } = settings;
  Object.assign(settings, { get: (k) => (k in vals ? vals[k] : get.call(settings, k)), set: (p) => (Object.assign(vals, p), b.settled.forEach((f) => f(p))) });
  const said = [], asked = [], spoken = [], streamed = [], answers = options.answers || [];
  talk.on('caption', (c) => c.text && (c.kind === 'stream' ? streamed.push(c.text) : said.push({ kind: c.maybe ? 'maybe' : c.kind, text: c.text })));
  talk.on('speak', (s) => spoken.push(s.text));
  talk.on('approval', (a) => a && said.push({ kind: 'question', text: a.question || a.text }));
  b.input.userIdleFor = () => 5000;
  agent.socket.create = async (body, how) => {
    how.beforeSend?.();
    const all = texts(body), last = all.at(-1) || '', aside = !!how.aside;
    const rule = answers.find((a) => (a.aside === undefined || a.aside === aside) && (!a.re || a.re.test(all.join('\n'))));
    const text = rule?.pieces?.join('') ?? rule?.reply ?? (aside ? 'A short answer.' : 'done Done.\n');
    asked.push({ aside, all: all.join('\n'), last, told: body.instructions || all[0], prev: body.previous_response_id || '', picture: JSON.stringify(body.input).includes('input_image') });
    for (const piece of rule?.pieces || [text]) {
      await sleep(3);
      if (how.signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      how.onDelta(aside ? 'text' : 'tool', piece);
    }
    return { id: `r${asked.length}`, usage: { input_tokens: 10, output_tokens: 1 }, output: aside ? [{ type: 'message', content: [{ text }] }] : [{ type: 'custom_tool_call', call_id: `c${asked.length}` }] };
  };
  const { jobs } = talk, idle = () => !agent.running && !(talk.busy > 0) && !jobs.asides.length && !jobs.queue.length && !jobs.held.length && !jobs.saying && !jobs.planning?.size;
  /** Says it and waits until nothing goes on any more. */
  async function tell(text, { max = 4000, how = {} } = {}) {
    const s = said.length, a = asked.length, p = spoken.length;
    let over = false, still = 0;
    talk.submit(text, { spoken: true, direct: 'spoken', during: agent.approval, ...how }).finally(() => (over = true));
    for (const end = Date.now() + max; Date.now() < end && still < 12; ) {
      await sleep(10);
      still = agent.approval || (over && idle()) ? still + 1 : 0;
    }
    return { said: said.slice(s).map((x) => x.text), asked: asked.slice(a), spoken: spoken.slice(p), offered: agent.offered };
  }
  return { ...b, vals, said, asked, spoken, streamed, answers, tell, idle };
}

module.exports = { day, sleep };
