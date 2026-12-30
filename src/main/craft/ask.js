'use strict';
// How a request to the model is laid out, so that it costs as little as it can. The brief of a tool is long and the same every
// time: it stands first and is marked, so that the next request, and the next job with this tool, reads it from the cache at a
// twentieth of its price. What is asked for in this job comes second and is marked when the talk is likely to go on. The source
// and the newest picture change every time and are never put into the cache, which would cost extra.
const { textTokens } = require('../sight');

const LEAST = 1024; // tokens: shorter beginnings are not kept
const SMALL = 200; // and a mark for less than this saves nothing
const said = (text) => ({ type: 'input_text', text });
const mark = (block) => ({ ...block, prompt_cache_breakpoint: { mode: 'explicit' } });
const sizeOf = (blocks) => blocks.reduce((n, b) => n + textTokens(b.text || ''), 0);

/**
 * @param input what ../craft/maker.js would send: the brief, what is asked for, the newest source, what came of it
 * @param o { more: parts of the brief for wishes like this one, notes: what they said meanwhile, marks: false where OpenAI does not
 *   take them, on: whether more requests of this job are likely, shrink(url) => a smaller one, effort: when this answer needs less
 *   or more thought than the first. Another effort for the whole request would empty the cache, so it is an item of its own }
 */
function laid(input, { more = [], notes = [], marks = true, on = true, shrink = null, effort = '' } = {}) {
  const [head, wish, ...rest] = input, out = rest.map((m) => ({ ...m, content: [...m.content] }));
  const first = { ...head, content: [...head.content] }, second = { ...wish, content: [...more.map(said), ...wish.content] };
  if (shrink) for (const m of out) m.content = m.content.map((b) => (b.type === 'input_image' ? { ...b, image_url: shrink(b.image_url) } : b));
  if (notes.length) {
    const words = said(`The user has said since, and this counts more than what was asked for before:\n${notes.map((n) => `- ${n}`).join('\n')}`), last = out.at(-1);
    last?.role === 'user' ? last.content.push(words) : out.push({ role: 'user', content: [words] });
  }
  if (marks) {
    const brief = sizeOf(first.content);
    if (brief >= LEAST) first.content.push(mark(first.content.pop()));
    // The next job of the same kind, and each change to this thing, needs the same chapters. A mark behind them costs nothing more, as the one behind the wish pays for them anyway.
    if (on && more.length && brief >= LEAST && sizeOf(second.content.slice(0, more.length)) >= SMALL) second.content[more.length - 1] = mark(second.content[more.length - 1]);
    if (on && brief + sizeOf(second.content) >= LEAST && sizeOf(second.content) >= SMALL) second.content.push(mark(second.content.pop()));
  }
  if (effort && out.length) out.splice(out.length - 1, 0, { type: 'configuration_update', reasoning: { effort } });
  return [first, second, ...out];
}

module.exports = { laid };
