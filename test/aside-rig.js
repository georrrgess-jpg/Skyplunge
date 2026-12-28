'use strict';
// A person who goes on talking while Bob works, and a model that takes its time over each answer. The job is a real one
// with many steps, so that it can be seen whether a question costs it a step, a picture, or a moment. Who asks for what
// and when, and what each answer cost, is written down. It goes by what can be seen from outside, so that it also runs
// on an older Bob.
const { whole, sleep } = require('./whole');
const { textTokens } = require('../src/main/sight');

const PICTURE = 2448; // tokens of a screen of 1920 by 1080, see cost-bench.js
const RATES = { 'gpt-6.1-terra': [1, 5], 'gpt-6-luna': [0.1, 0.5] }; // USD per million tokens in and out, written out again so that a slip in openai.js shows

/** What was said of a request to the model, without the brief. */
const saidIn = (body) => body.input.filter((i) => i.role !== 'developer').flatMap((i) => i.content || []).map((c) => c.text || '').join('\n');
/** The question that it is about: the last thing that they said. */
const asksIn = (body) => /They say now: “([^”]*)”/.exec(saidIn(body))?.[1] || saidIn(body).trim().split('\n').at(-1);

/**
 * @param replies [[pattern of the question, what the model says, after how many ms, pages it names: { title, url }]]; the first that fits
 * @param steps of the job  @param turn ms that the model takes for each of them  @param pace ms between two pieces of an answer
 */
async function busy(t, { replies = [], steps = 40, turn = 30, pace = 1, job = 'fill in the forty boxes of this form', make = whole, options, plan = 'Your name | Your address | Your work | The rest' } = {}) {
  const b = await make(t, options);
  const { agent, talk } = b, { socket } = agent, begun = Date.now(), now = () => Date.now() - begun;
  if (!talk.active) await talk.start();
  b.input.windows = [{ id: 2, title: 'Form - Word', exe: 'winword', front: true }];
  const small = [], big = []; // requests: beside the job, and of the job
  const price = (body, out, picture) => {
    const [i, o] = RATES[body.model] || RATES['gpt-6.1-terra'];
    const into = textTokens(`${body.instructions || ''}${saidIn(body)}`) + 8 + (picture ? PICTURE : 0) + textTokens(JSON.stringify(body.tools || []));
    return ((into * i + (textTokens(out) + 4) * o) / 1e6) * (body.service_tier === 'fast' ? 2 : 1);
  };
  const { create } = socket;
  let at = 0;
  const clicks = () => b.log.filter((l) => l.startsWith('click ')).length;
  socket.create = async (body, how) => {
    if (!how.aside) {
      const did = clicks(), n = did + 1, over = did >= steps;
      const part = Math.floor(did / (steps / 4)) + 1, moved = part > 1 && !(did % (steps / 4)) && !over;
      const text = over ? 'done All of it is filled in.\n' : `${big.length ? '' : `plan ${plan}\n`}${moved ? `step ${part}\n` : ''}click ${n} ${n} box ${n}\n`;
      big.push({ at: now(), said: saidIn(body), tokens: textTokens(saidIn(body)) });
      b.script.unshift({ text, ms: turn });
      return create.call(socket, body, how);
    }
    const q = asksIn(body), picture = body.input.some((i) => (i.content || []).some((c) => c.type === 'input_image')), hit = replies.find(([re]) => re.test(q));
    const [, says = 'Yes.', ms = 40, pages = []] = hit || [], plain = says.replace(/^ANSWER /, ''), text = /\bANSWER\b/.test(body.instructions) && !/^[A-Z]{3,}\b/.test(plain) ? `ANSWER ${plain}` : plain, one = { id: ++at, q, picture, search: !!body.tools, at: now(), over: 0, said: saidIn(body), tokens: textTokens(`${body.instructions || ''}${saidIn(body)}`), usd: price(body, text, picture), body };
    small.push(one);
    for (const end = Date.now() + ms; Date.now() < end; await sleep(Math.min(5, Math.max(1, end - Date.now())))) if (how.signal?.aborted) break;
    if (how.signal?.aborted) {
      one.stopped = true;
      throw Object.assign(new Error('aborted'), { code: 'aborted' });
    }
    const parts = text.match(/[^]{1,24}/g) || [];
    for (const p of parts) how.onDelta?.('text', p), await sleep(pace);
    one.over = now();
    return { usage: { input_tokens: one.tokens + (picture ? PICTURE : 0), output_tokens: textTokens(text) }, output: [{ type: 'message', content: [{ text, annotations: pages.map((p) => ({ type: 'url_citation', ...p })) }] }] };
  };
  const told = []; // what he showed, and when
  talk.on('caption', (c) => c.text && c.kind !== 'stream' && told.push({ at: now(), text: c.text, kind: c.kind, aside: !!c.aside, voice: c.voice, more: !!c.more }));
  const until = async (is, ms = 6000) => {
    for (const end = Date.now() + ms; Date.now() < end && !is(); ) await sleep(4);
    return is();
  };
  return {
    ...b, small, big, told, now, clicks, until,
    begin: async (wait = 3) => (talk.submit(job), await until(() => clicks() >= wait)),
    /** When it was answered, in ms after it was asked. */
    async wait(re, ms = 6000) {
      const from = now(), was = told.length;
      await until(() => told.slice(was).some((c) => re.test(c.text)), ms);
      return (told.slice(was).find((c) => re.test(c.text))?.at ?? NaN) - from;
    },
    async over(ms = 20000) {
      await until(() => !agent.running, ms);
      return clicks();
    },
  };
}

module.exports = { busy, saidIn, asksIn, sleep };
