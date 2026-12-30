'use strict';
// How a request to the model is laid out, so that it costs as little as it can. The brief of a tool is long and the same every
// time: it stands first and is marked, so that the next request, and the next job with this tool, reads it from the cache at a
// twentieth of its price. What is asked for in this job comes second and is marked when the talk is likely to go on. The source
// and the newest picture change every time and are never put into the cache, which would cost extra.
const { createHash } = require('node:crypto');
const { textTokens } = require('../sight');

const LEAST = 1024; // tokens: shorter beginnings are not kept
const SMALL = 200; // and a mark for less than this saves nothing
const said = (text) => ({ type: 'input_text', text });
const mark = (block) => ({ ...block, prompt_cache_breakpoint: { mode: 'explicit' } });
const sizeOf = (blocks) => blocks.reduce((n, b) => n + textTokens(b.text || ''), 0);

const markOf = (block) => createHash('sha1').update(block.image_url).digest('base64');
/** What tells the pictures of a request from others. */
const shownIn = (input) => new Set(input.flatMap((m) => m.content).filter((b) => b.type === 'input_image').map(markOf));

/**
 * @param input what ../craft/maker.js would send: the brief, what is asked for, the newest source, what came of it
 * @param o { more: parts of the brief for wishes like this one, notes: what they said meanwhile, marks: false where OpenAI does not
 *   take them, on: whether more requests of this job are likely, seen: marks of the pictures that went with the request before,
 *   see shownIn, shrink(url) => a smaller one }
 */
function laid(input, { more = [], notes = [], marks = true, on = true, seen = new Set(), shrink = null } = {}) {
  const [head, wish, ...rest] = input, out = rest.map((m) => ({ ...m, content: [...m.content] }));
  const first = { ...head, content: [...head.content] }, second = { ...wish, content: [...more.map(said), ...wish.content] };
  for (const m of out) {
    // The same picture once more tells no more than that nothing has changed.
    m.content = m.content.map((b) => (b.type !== 'input_image' ? b : seen.has(markOf(b)) ? said('A picture is exactly the same as before: what you changed last cannot be seen in it.') : shrink ? { ...b, image_url: shrink(b.image_url) } : b));
  }
  if (notes.length) {
    const words = said(`The user has said since, and this counts more than what was asked for before:\n${notes.map((n) => `- ${n}`).join('\n')}`), last = out.at(-1);
    last?.role === 'user' ? last.content.push(words) : out.push({ role: 'user', content: [words] });
  }
  if (marks) {
    const brief = sizeOf(first.content);
    if (brief >= LEAST) first.content.push(mark(first.content.pop()));
    if (on && brief + sizeOf(second.content) >= LEAST && sizeOf(second.content) >= SMALL) second.content.push(mark(second.content.pop()));
  }
  return [first, second, ...out];
}

module.exports = { laid, shownIn };
