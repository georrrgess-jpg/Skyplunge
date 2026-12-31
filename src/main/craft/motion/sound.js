'use strict';
// Music under a moving picture, played by Bob's own band (../music): a few words such as "calm piano" and the length are enough.
// It costs nothing, belongs to the user, and is made on this PC.
const path = require('path');

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.ceil(s % 60)).padStart(2, '0')}`;
/** @param said "upbeat pop", "calm piano"  @param seconds how long the film is  @returns the path of a WAV, or '' */
async function music({ said, seconds, title, dir, signal, step }) {
  const { compile } = require('../music/score'), { render } = require('../music/engine');
  const { piece } = compile(JSON.stringify({ genre: said, mood: said, length: clock(Math.max(8, seconds + 1)), seed: title }), { title });
  if (!piece) return '';
  return (await render({ piece, dir: path.join(dir), name: 'music', pack: false, signal, step: () => step('Playing the music') })).mix?.path || '';
}

module.exports = { music };
