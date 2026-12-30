'use strict';
// Commands that live in modules of their own. Every file in ./packs adds some:
//
//   module.exports = {
//     order: 50,             // where its lines come in the instructions; keep it fixed, the prompt cache depends on it
//     brief: 'name ARGS   what it does',        // lines for the "# Commands" part of the instructions
//     section: '# Heading\n...',                // optional, a part of its own; keep it very short
//     when: /\bdraw\b/i,                        // optional, only with a section: it goes along once with requests that match, instead of always;
//                                              // 'interrupted': once the user says something in the middle of a job
//     notes: [{ key, apps, asked, text }],    // optional: several sections, each for requests that match or once one of these programs is in front
//     noScreen: /\brename\b/i,                 // optional, with `when`: a request like this begins without a look at the screen
//     // Reading the core again costs 0.05 a step and a note 1.25 once, so what most requests need is cheaper without `when`.
//     ops: {
//       name: {
//         hands: true,       // it uses the mouse or keyboard, so it waits for the user to let go first
//         keys: true,        // ...and types, so an earlier click must have landed
//         quiet: true,       // it changes nothing on the screen, so no new picture is needed for it
//         words: true,       // what it gives is in words, so after it the model goes by those
//         lasting: (cmd) => true, // it did something for good that cannot be seen on the screen, such as sending a
//                            // mail. It is told again when the model has to start on a fresh page, so that it is not done twice
//         parse: (rest) => ({ ...fields }),     // throws when the line makes no sense; `op` is added
//         describe: (cmd) => 'Doing it',        // for the bar; '' to show nothing
//         run: async (agent, cmd, { batch, signal, at, inside }) => {},
//       },
//     },
//   };
//
// When `run` throws, the rest of the reply is off, unless the next line is an `else`. That may only take over
// when nothing has been done yet, which an error says with `missing: true`. With `waited: true` as well, the
// same line is not tried a second time.
//
// Packs must not require ./parser, ./agent or ./prompt at the top, as those load this file.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'packs');
// A section that depends on what is on this PC is a getter: copied with `...` it would stay what it was while Bob started.
const PACKS = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
  .filter((f) => f.endsWith('.js'))
  .map((f) => Object.defineProperties({ name: f, order: 50 }, Object.getOwnPropertyDescriptors(require(path.join(dir, f)))))
  .sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : 1));

// Each name has one meaning, as a second pack with the same one would silently take it away from the first: test/ops.test.js sees to that.
const OPS = new Map(PACKS.flatMap((p) => Object.entries(p.ops || {})));

module.exports = { PACKS, OPS };
