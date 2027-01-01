'use strict';
// For the scripts that play the large model with a list of answers. Before it, Bob may ask the small one whether a sentence
// is one of the things he can do at once, see ../src/main/talk/plainly.js. That question must not take an answer out of the
// list: it was meant for the large one, which then had nothing left to say but that it is done.
const { BRIEF } = require('../src/main/talk/plainly');

/** @param create what answers for the large model  @param asked called with each question to the small one */
const aside = (create, asked = () => {}) => async (body, options) => {
  if (body?.instructions !== BRIEF) return create(body, options);
  asked(body);
  options?.onDelta?.('text', 'NO');
  return { id: `small${Math.random()}`, usage: { input_tokens: 900, output_tokens: 2 }, output: [{ type: 'message', content: [{ type: 'output_text', text: 'NO' }] }] };
};

module.exports = { aside };
