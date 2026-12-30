'use strict';
// With all of Bob there: a wish for a small program gets to the workshop, and what only sounds like one goes where it always went.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

const YES = ['programme a timer', 'make a website for my bakery', 'Bob, make me a website about foxes', 'make a snake game', 'write a python script that renames my photos by date', 'write a script that converts csv to json', 'create a memory card game for kids', 'code a unit converter', 'build a web app where I can track my plants', 'make a quiz game about the planets', 'implement a roman numeral converter in Python with tests', 'design a website for a photographer', 'create an interactive web page that explains fractions', 'write a program that calculates my grades', 'programme a calculator that shows its steps', 'make a script that sorts my downloads by type', 'build a landing page for my dog walking business', 'can you build me a small web app to split bills?'];
const NO = ['set a timer for five minutes', 'open VS Code', 'what does this error mean', 'find a website about foxes', 'make a list of websites about foxes', 'write an essay about web apps', 'make a 3d model of a snake', 'write a script for my YouTube video', 'how do I make a website?', 'make a widget with a timer', 'make the window bigger', 'add milk to my shopping list', 'play a game', 'make a website in Canva'];

test('wishes for a small program and wishes for something else', async (t) => {
  const b = await everyone(t), went = {};
  const { craft } = b.ctx.parts.craft;
  craft.tools = new Map([...craft.tools].filter(([k]) => k === 'program'));
  for (const s of [...YES, ...NO]) { const { all, who } = await b.route(s); went[s] = all.includes('craft') ? 'craft' : who; }
  assert.deepEqual(YES.filter((s) => went[s] !== 'craft').map((s) => [s, went[s]]), []);
  assert.deepEqual(NO.filter((s) => went[s] === 'craft'), []);
});
