'use strict';
// Makes assets/dictionaries/en-words.txt.gz: the 38,000 English words that people use most, most used first, out of
// FrequencyWords by Hermit Dave (content CC BY-SA 4.0). The spell check orders its suggestions by it.
//   node scripts/make-word-list.js [the list, if it is here already]
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { WORDS, hashOf, wordList } = require('../src/main/proof/dictionaries');

(async () => {
  const from = WORDS.en, here = process.argv[2];
  const bytes = here ? fs.readFileSync(here) : Buffer.from(await (await fetch(from.url)).arrayBuffer());
  if (hashOf(bytes) !== from.sha256) throw new Error('That is not the list this was made with.');
  const words = wordList(bytes.toString('utf8')), out = path.join(__dirname, '../assets/dictionaries/en-words.txt.gz');
  fs.writeFileSync(out, zlib.gzipSync(words.join('\n'), { level: 9 }));
  console.log(`${words.length} words, ${fs.statSync(out).size} bytes`);
})();
