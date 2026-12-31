'use strict';
// "Make a landing page", "make an invoice", "make a comic": the one table that says which tool a thing belongs to, that the
// model hears of the makers where the table is not sure, and that nothing goes to them which others have always done.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { madeBy } = require('../src/main/craft/parts');
const { TOOLS, Craft } = require('../src/main/craft');
const { textTokens } = require('../src/main/sight');
const pack = require('../src/main/packs/craft');

const START = {
  document: ['write a one page CV for a carpenter', 'make me an invoice for 6 hours of gardening at 35 euros', 'write a two page report about solar panels for the tenants meeting as a PDF', 'make a handout about first aid for burns', 'write a letter to my landlord as a PDF', 'make a newsletter for our allotment club', 'create a brochure for my dog hotel', 'write a proposal for the garden project as a Word document'],
  picture: ['make a wall calendar for 2027 with a picture for each month', 'make a comic about a cat who hates Mondays', 'make a colouring book with ten pages of dinosaurs', 'design a t-shirt for our hiking club', 'make a certificate for best goalkeeper', 'make a board game about recycling I can print', 'make a sticker sheet of mushrooms', 'make a rota for the kitchen team I can print', 'make a menu for our summer party', 'make a calendar for september that i can write in'],
  program: ['make a landing page for my new app', 'build a page where guests can say if they come to my wedding', 'make a dashboard page for my running stats', 'code a pomodoro timer'],
  music: ['write a lullaby', 'make a ringtone out of nothing, something marimba'],
};
// What others have always done, or what is no order to make anything.
const OTHERS = ['make a menu in Word', 'make a menu for my app with three buttons', 'make a roster of the players in Excel', 'make a calendar for September with my meetings', 'what is an invoice', 'open the invoice from March', 'read my report to me', 'summarize this report', 'how do I write a CV', 'send the letter to Tom', 'find my CV', 'print the newsletter', 'write a letter to grandma', 'make a table of the planets', 'make a list of things to pack', 'save this as a PDF', 'remind me to write the report', 'make a note: call the bank about the invoice', 'delete the invoice', 'translate this letter', 'write an essay about Rome', 'proofread my report', 'make a folder called invoices', 'did I pay the invoice', 'make the invoice bigger on the screen', 'draw a mind map about the French Revolution', 'turn on the lights', 'convert report.docx to PDF'];

test('a thing goes to its maker at once, whatever words stand around it', () => {
  const wrong = [], craft = new Craft();
  for (const [key, list] of Object.entries(START)) for (const text of list) { const by = craft.wanted(text)?.key; if (by !== key) wrong.push(`${text} -> ${by || 'nobody'}`); }
  assert.deepEqual(wrong, []);
});

test('no maker takes what is not to be made, or what others do', () => {
  assert.deepEqual(OTHERS.map((t) => [t, madeBy(t, (k) => TOOLS.has(k))]).filter(([, p]) => p?.sure).map(([t, p]) => `${t} -> ${p.key}`), []);
});

test('where the table is not sure, the model hears of the makers, and otherwise it does not pay for them', async (t) => {
  const { parts } = await everyone(t, { real: true });
  const hears = (said) => pack.when.test(said) || !!parts.craft.craft.wanted(said);
  for (const said of ['write my CV', 'write a complaint letter about the broken heating', 'make a report on bike commuting', 'make an infographic about sleep', 'make a pitch deck for a bike repair van', 'draw a floor plan of a two room flat']) assert.ok(hears(said), said);
  for (const said of ['what is the weather', 'open the invoice from March', 'send the letter to Tom', 'turn on the lights', 'read my report to me']) assert.ok(!pack.when.test(said), said);
  assert.ok(textTokens(pack.section) < 420, `${textTokens(pack.section)} tokens`);
});

test('a thing whose maker is not there is said to be so, and is not given to another one', () => {
  for (const [text, key] of [['make an animated explainer video about vaccines', 'motion'], ['make a gif of a bouncing ball', 'motion']]) {
    assert.equal(madeBy(text, () => true)?.key, key);
    const other = madeBy(text, (k) => k !== key);
    assert.ok(!other?.sure, text);
  }
});
