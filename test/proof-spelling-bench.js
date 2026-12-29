'use strict';
// Stress the local speller on a separate deterministic sample, with exact offsets.
// Pass the path to UD English EWT's en_ewt-ud-train.conllu. No corpus is bundled.
require('./own-home');
const fs = require('node:fs');
const { check } = require('../src/main/proof/check');
const { read, Dictionaries } = require('../src/main/proof/dictionaries');

const speller = read(new Dictionaries().sources(['en-US', 'en-GB']));
const clean = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n\r?\n/)
  .filter((block) => !/CorrectForm=|Typo=Yes/.test(block))
  .map((block) => /^# text = (.+)$/m.exec(block)?.[1])
  .filter((text) => text && text.length >= 35);

// One omission, doubled letter, transposition or doubled pair. Avoid real-word
// substitutions, which might be valid readings and need different evaluation.
let seed = 633;
const rand = (n) => Math.floor(((seed = seed * 16807 % 2147483647) / 2147483647) * n);
const cases = [];
for (const text of clean) {
  const words = [...text.matchAll(/(?<![\w'@/.-])[a-z]{4,}(?![\w'@/-])/g)].filter((m) => speller.knows(m[0]));
  if (!words.length) continue;
  const m = words[rand(words.length)], word = m[0], k = 1 + rand(word.length - 2);
  const a = word.slice(0, k), b = word.slice(k);
  const bad = [a + b.slice(1), a + b[0] + b, a + b[1] + b[0] + b.slice(2), a + b.slice(0, 2) + b][rand(4)];
  if (bad === word || speller.knows(bad)) continue;
  cases.push({ text: text.slice(0, m.index) + bad + text.slice(m.index + word.length), word, from: m.index, to: m.index + bad.length });
}
for (let i = cases.length - 1; i > 0; i--) {
  const j = rand(i + 1);
  [cases[i], cases[j]] = [cases[j], cases[i]];
}
const sample = cases.slice(0, 1000);
if (sample.length !== 1000) throw Error('Expected at least 1,000 eligible sentences from the training corpus.');

// Dates, greetings and punctuation are irrelevant to this check. A sentence
// without a listed mistake may still contain one, hence "extra" rather than "false".
const marks = (text) => check(text, speller).filter((m) => ['spelling', 'pair', 'double'].includes(m.kind));
let found = 0, offered = 0, extra = 0;
for (const { text, word, from, to } of sample) {
  const all = marks(text), hit = all.find((m) => m.from === from && m.to === to);
  if (hit) found++;
  if (hit?.fix.includes(word)) offered++;
  extra += all.length - (hit ? 1 : 0);
}
console.log({ sample: sample.length, found, offered, extra, precision: found / (found + extra), recall: found / sample.length });
console.log({ unaltered: clean.length, marks: clean.reduce((n, text) => n + marks(text).length, 0) });
