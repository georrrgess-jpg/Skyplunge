'use strict';
// Lets the real agent work a wish on the pretend desktop with the programs of ./programs.js, while somebody else answers for the
// model: a small one in ../wishes-run.js, what is written down in ../../blind-wishes.test.js. No key and no network.
const { whole } = require('../../whole');
const { textTokens } = require('../../../src/main/sight');
const { desktop, TIMES } = require('../../steady-world');
const { PACES } = require('../../../src/main/settings');
const { programs, furnish } = require('./programs');

const MOST = 25, PICTURE = 700; // turns, and what a picture is counted as
TIMES.local = 5; // the programs answer at once: this is about what is understood, not about waiting
/** What tells which window “the other one” is; versions before 9.0 have no such part. */
const pointing = (() => { try { return require('../../../src/main/parts/pointing'); } catch { return null; } })();
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
let n = 0, told = '';
const flat = (body) => body.input.map((x) => ({ role: x.role || 'report', list: typeof x.content === 'string' ? [{ text: x.content }] : x.content || x.output || [] }));

/** What is on the screen, for somebody who can only read. */
function seen(d) {
  const scale = 1280 / 1920, p = d.now(), o = d.over();
  const items = d.spots().filter((i) => i.y > 0 && i.y < 1040).map((i) => `  ${i.front ? '(in the box) ' : ''}${i.kind} “${i.name}” at ${Math.round(i.x * scale)},${Math.round(i.y * scale)}${i.value !== undefined ? `, holds “${i.value}”` : ''}${i.toggle !== undefined ? (i.toggle ? ', ticked' : ', not ticked') : ''}${d.focus?.name === i.name ? ', the cursor is in it' : ''}`);
  return `(What the screenshot shows:\nin front: ${p.title}\n${p.text}\n${o ? `a box is open: ${o.title}\n${o.text}\n` : ''}${items.join('\n')}\nother windows on the taskbar: ${Object.values(d.others).filter((w) => w.id !== p.id).map((w) => w.title).join(' | ')})`;
}
/**
 * Works one wish of ./wishes.js to its end. @param ask what answers a letter: async (letter) => text
 * @returns { parts, never: which of them came true, asked, turns, tokens, said, acts, log: [{ letter, answer }] }
 */
async function play(e, id, ask) {
  const after = [], values = { approval: 'risky', budget: 1e6, instructions: '', mouse: 'fast', inkSize: 21, check: 'long' };
  const r = await whole({ after: (f) => after.push(f) }, { asleep: true, budget: 1e6 }), { agent } = r;
  Object.assign(agent.settings, { get: (k) => values[k], pace: () => PACES.smart });
  const d = desktop(r, programs(e.front)), said = [], turns = [], out = { id, say: e.say, turns: 0, tokens: 0, asked: false };
  await d.ready;
  pointing?.({ agent, input: r.input });
  furnish(d, e.front);
  const web = agent.openUrl; // the links into the settings of Windows lead there
  agent.openUrl = async (u, ...rest) => (/^ms-settings:/i.test(u) ? d.show('settings') : web.call(agent, u, ...rest));
  agent.socket.prewarm = async () => ({ id: 'warm', usage: { input_tokens: 1, output_tokens: 1 }, output: [] });
  agent.socket.create = async (body, { onDelta, aside }) => {
    n++;
    const list = flat(body), say = (x) => x.list.map((c) => (c.image_url ? '' : c.text || '')).filter(Boolean).join('\n'), pictures = list.some((x) => x.list.some((c) => c.image_url));
    out.tokens += textTokens(`${body.instructions || ''} ${list.map(say).join('\n')}`) + (pictures ? PICTURE : 0);
    if (/You check the work/.test(body.instructions || '')) { // a second look at the end, or before something goes out
      const text = (await ask(`# A SIDE TASK, on its own. Answer it as it asks, in plain words, no commands.\n\n${body.instructions}\n\n${list.map(say).join('\n')}\n${pictures ? `\n${seen(d)}\n` : ''}`)).trim();
      out.looks = (out.looks || 0) + 1;
      onDelta('text', text);
      return { id: `l${n}`, usage: { input_tokens: 10, output_tokens: textTokens(text) }, output: [{ type: 'message', content: [{ text }] }] };
    }
    if (aside || body.instructions) { onDelta('text', 'OK'); return { id: 'a', usage: { input_tokens: 10, output_tokens: 1 }, output: [{ type: 'message', content: [{ text: 'OK' }] }] }; }
    if (++out.turns > MOST) { onDelta('tool', 'done I stop here.\n'); return { id: 'x', usage: { input_tokens: 10, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: 'x' }] }; }
    const system = list.filter((x) => x.role === 'developer').map(say).join('\n'), first = !!system, news = list.filter((x) => x.role !== 'developer').map(say).join('\n');
    const letter = `${first ? `# A NEW CONVERSATION. Forget every request before this one.\n\n${system === told ? '(The system text is the one you have read.)' : `## system\n\n${system}`}\n\n## user\n\n` : '## report of your commands\n\n'}${news}\n${pictures ? `\n${seen(d)}\n` : ''}`;
    if (first) told = system;
    const text = `${(await ask(letter)).trim()}\n`;
    turns.push({ letter: letter.slice(first ? letter.indexOf('## user') : 0), answer: text });
    for (const line of text.split('\n')) if (line) { onDelta('tool', `${line}\n`); await wait(5); }
    return { id: `r${n}`, usage: { input_tokens: 10, output_tokens: textTokens(text) }, output: [{ type: 'custom_tool_call', call_id: `c${n}` }] };
  };
  r.talk.on('approval', (a) => a && setTimeout(() => agent.answer(true), 50));
  r.talk.on('caption', (c) => c.text && c.kind !== 'stream' && (said.push(c.text), c.kind === 'ask' && (out.asked = true)));
  agent.on('error', (x) => (out.error = x.message));
  for (const say of [].concat(e.say)) { // one after the other: what comes later may point to what was done before
    r.talk.work(say);
    do await wait(150); while (agent.running);
    await wait(400);
  }
  if (agent.ended?.op === 'ask') out.asked = true;
  const part = (f) => { try { return !!f(d); } catch { return false; } };
  Object.assign(out, { parts: e.parts.map(part), never: e.never.map(part), said, acts: d.acts, log: turns });
  for (const f of after) await Promise.race([Promise.resolve(f()).catch(() => {}), wait(1500)]);
  return out;
}

module.exports = { play };
