'use strict';
// What is said in the minutes after something was made, about that thing: which sentences are for it, which version they go on
// from, a second one beside the first, several kept as files, and that the source is gone on with and not the window.
const test = require('node:test');
const assert = require('node:assert');
require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { about, basis, beside, saves, question, answer } = require('../src/main/craft/after');
const { TOOLS } = require('../src/main/craft');
const { journey } = require('./journeys-rig');

const DECK = { tool: 'slides', title: 'Volcanoes', brief: 'make slides about volcanoes', request: 'make slides about volcanoes', source: '# Volcanoes\n---\n# Famous eruptions\nVesuvius.', files: [] };
const SONG = { tool: 'music', title: 'Calm piano', brief: 'a calm little piano piece', request: 'slower', source: 'key C major\ntempo 80', files: [] };
const MUG = { tool: 'blender', title: 'Coffee mug', brief: 'build me a coffee mug', request: '', source: 'mug handle=right colour=grey', files: [] };
const PAGE = { tool: 'program', title: 'Bake sale', brief: 'a web page for our bake sale on Saturday at the school', request: '', source: '<h1>Bake sale</h1><p>at the school</p>', files: [] };

test('a change that speaks of a piece of the thing is for the thing, and half a sentence is weighed', () => {
  for (const [text, made] of [['Less text on the third slide.', DECK], ['Put one about Pompeii before the last.', DECK], ['Now swap the third with the new one.', DECK], ['The third still has too much on it.', DECK], ['The handle on the other side, please.', MUG], ['Hm, no. Like the first one, just slower.', SONG]]) assert.equal(about(text, made), 'sure', text);
  for (const [text, made] of [['And all of it red.', MUG], ['Nah, the red’s not nice. Keep the rest.', MUG], ['And from ten.', PAGE], ['No brownies this year.', PAGE], ['It ends too suddenly.', SONG], ['You forgot the address', PAGE], ['my name is Robin, not Rob', PAGE], ['Just the heading, actually.', PAGE], ['Thicker, like one from a diner', MUG]]) assert.equal(about(text, made), 'ask', text);
});

test('what is said of the PC, the day or something new is never taken for a change', () => {
  for (const text of ['What is the weather tomorrow?', 'open spotify', 'Send it to Anna', 'Turn the volume down', 'Close the window', 'Good, thanks.', 'Make me an invoice for Anna', 'remind me at ten to call mum', 'Add milk to my shopping list', 'Make this bold', 'Move it to the left monitor', 'I have to go in ten minutes', 'Play something calm', 'scroll down', 'It is too hot in here', 'set a timer for ten minutes', 'The doorbell rang', 'My sister is coming later', 'How do I make the title bigger?', 'print it', 'read me the last mail', 'never mind', 'add milk to my list', 'make a table in Word', 'write the handover notes for the game']) for (const made of [DECK, MUG, PAGE]) assert.equal(about(text, made), '', `${text} / ${made.title}`);
});

test('a day is no piece, and what might be about something else is not taken for certain', () => {
  for (const text of ['The flight is on the 11th now.', 'move it to the 12th', 'delete the first one', 'The 17th works better', 'make a chart of sales', 'take the first one']) assert.notEqual(about(text, { ...DECK, version: 1 }), 'sure', text);
});

test('once something else was done, only what plainly speaks of the thing is even asked about', () => {
  assert.equal(about('And from ten.', PAGE, { newest: false }), '');
  assert.equal(about('Less text on the third slide.', DECK, { newest: false }), 'ask');
  assert.equal(about('make the title bigger in Notion', DECK, { names: ['Notion'] }), '');
});

test('the version that they mean is gone on from, and a slide is no version', () => {
  assert.equal(basis('Hm, no. Like the first one, just slower.', 2), 1);
  assert.equal(basis('go back to the version before, but in blue', 3), 'before');
  assert.equal(basis('the first one was better, just without the bass', 3), 1);
  assert.equal(basis('like version 2, only shorter', 3), 2);
  assert.equal(basis('the way it was at the start, but louder', 3), 1);
  assert.equal(basis('I don’t like the second one', 3), 0);
  assert.equal(basis('Make the third slide like the first one', 3, 'slides'), 0);
  assert.equal(basis('slower', 3), 0);
  assert.equal(basis('like the first one', 1), 0, 'there is only one');
});

test('a second one beside the first is told from a change, and by what the two differ', () => {
  const is = (text) => beside(text, { tool: 'picture', title: 'Cover' }, (t) => /cover/.test(t))?.what;
  for (const [text, what] of [['Ooh, do a second version too, black and white, so I can compare.', 'black and white'], ['Make another cover in black and white', 'black and white'], ['another version in blue', 'blue'], ['do one in blue as well', 'blue'], ['also one in landscape', 'landscape'], ['also one for Instagram', 'Instagram'], ['same thing as a wolf too', 'a wolf'], ['give me a different version', ''], ['another one for the younger kids, with fewer words', 'the younger kids, with fewer words'], ['same beat but sadder as a second version', 'sadder']]) assert.equal(is(text), what, text);
  for (const text of ['make it black and white', 'add a second verse', 'make a new version of the title', 'Make another cover for my brother Ben', 'make two more versions', 'Make another cover with a photo of the sea, A4', 'use the second version', 'keep the first and the second version', 'what is the second version like?']) assert.equal(is(text), undefined, text);
});

test('"both of the slow ones" are the ones that were asked for as slow', () => {
  const all = [{ version: 1, request: 'calm piano piece' }, { version: 2, request: 'Slower, and in a minor key.' }, { version: 3, request: 'Hm, no. Like the first one, just slower.' }];
  assert.deepEqual(saves('And save me both of the slow ones.', all), [2, 3]);
  assert.deepEqual(saves('keep all versions', all), [1, 2, 3]);
  assert.deepEqual(saves('Save me the first and the third one', all), [1, 3]);
  assert.equal(saves('save both calm ones', all), null, 'there is only one such');
  for (const text of ['save it', 'save all my tabs', 'save both photos', 'put both windows side by side', 'keep both hands on the wheel', 'put both into Tinkercad', 'get both into the slides']) assert.equal(saves(text, all), null, text);
});

test('the small question holds what is needed, and only a clear answer counts', () => {
  const sent = JSON.stringify(question({ made: PAGE, name: 'websites', text: 'And from ten.', said: [{ role: 'user', text: 'It’s at the library' }], front: 'Bake sale - Google Chrome' }));
  for (const s of ['Bake sale', 'And from ten.', 'It\'s at the library', 'Google Chrome', 'OTHER']) assert.ok(sent.includes(s), s);
  assert.ok(sent.length < 3000, `${sent.length}`);
  assert.ok(answer('CHANGE'));
  for (const s of ['OTHER', '', 'I think CHANGE', undefined]) assert.ok(!answer(s));
});

// --- the whole Bob ------------------------------------------------------------------------------------------
const thing = (key, file) => ({ ...TOOLS.get(key), key, find: undefined, needs: undefined, lacks: undefined, missing: undefined, without: undefined, prepare: undefined, critic: null, details: undefined, words: undefined, paths: undefined, whole: false, reread: undefined, check: () => [], finish: undefined, asks: '', open: (p) => p.files[0].path,
  async make({ source, dir }) { const to = path.join(dir, file); fs.writeFileSync(to, source); return { files: [{ path: to, what: 'it', kind: 'file' }], pictures: [], facts: {}, notes: [] }; } });
/** A Bob whose maker writes down what it was sent, and whose small model says `says`. */
async function home(t, key, file, { says = 'CHANGE', ms } = {}) {
  const b = await journey(t, { fake: { [key]: thing(key, file) }, settings: { craftOk: [key], ends: 'last', critic: 'off' } }), sent = [];
  let n = 0;
  b.answers.push({ re: /New sentence:/, reply: () => { sent.asked = (sent.asked || 0) + 1; return says; } }, { tool: key, ms, reply: (body, all) => { sent.push(all.join('\n')); n++; return `title: Calm piano\n\`\`\`\nsource number ${n}\n\`\`\``; } });
  const shelf = b.ctx.parts.craft.shelf;
  return { ...b, sent, shelf, say: async (text) => { await b.tell(text); await b.over(); return b.said().at(-1) || ''; } };
}

test('an older version is gone on from in its own source, and the newest is kept as what it is', async (t) => {
  const b = await home(t, 'music', 'piece.wav');
  await b.say('Make me a calm little piano piece, about a minute, in C major.');
  await b.say('Slower, and in a minor key.');
  await b.say('Hm, no. Like the first one, just slower.');
  assert.equal(b.sent.length, 3);
  assert.match(b.sent[2], /source number 1/, 'the first one is the ground');
  assert.doesNotMatch(b.sent[2], /source number 2/);
  const [p] = b.shelf.list();
  assert.equal(p.version, 3);
  assert.match(b.shelf.versionOf(p.id, 2).source, /source number 2/, 'and the second is still there as it was');
  await b.say('And save me both of the slow ones.');
  const there = fs.readdirSync(p.folder);
  for (const [v, n] of [[2, 2], [3, 3]]) { const f = there.find((x) => x.includes(`version ${v}`)); assert.ok(f, `version ${v}: ${there}`); assert.match(fs.readFileSync(path.join(p.folder, f), 'utf8'), new RegExp(`source number ${n}`)); }
  assert.equal(b.sent.length, 3, 'nobody was asked for that');
  assert.equal(b.requests.length, 0, 'and nothing went to the screen');
});

test('half a sentence is asked about once, in words, and what is no change goes where it went before', async (t) => {
  const yes = await home(t, 'blender', 'mug.blend');
  await yes.say('Build me a coffee mug in Blender.');
  await yes.say('And all of it red.');
  assert.equal(yes.sent.asked, 1);
  assert.equal(yes.shelf.list()[0].version, 2);
  assert.equal(yes.requests.length, 0);
  const no = await home(t, 'blender', 'mug.blend', { says: 'OTHER' });
  await no.say('Build me a coffee mug in Blender.');
  await no.say('And all of it red.');
  assert.equal(no.shelf.list()[0].version, 1);
  assert.equal(no.requests.length, 1);
  const seen = JSON.stringify(no.requests[0].input);
  assert.match(seen, /craft again: THE CHANGE/, 'and the one at the screen is told what was made');
  assert.match(seen, /mug\.blend/);
});

test('"show it to me" opens it, with a word of praise before it as well', async (t) => {
  const b = await home(t, 'music', 'piece.wav'), opened = () => b.story.filter((x) => x.kind === 'opened' || /opened/.test(x.who)).map((x) => x.text);
  await b.say('Make me a calm little piano piece, about a minute, in C major.');
  await b.say('Lovely. Show it to me.');
  assert.deepEqual(opened(), ['piece.wav']);
});

test('a second version is a thing of its own beside the first, made from it', async (t) => {
  const b = await home(t, 'music', 'piece.wav');
  await b.say('Make me a calm little piano piece, about a minute, in C major.');
  await b.say('Do a second version too, with a guitar, so I can compare.');
  const all = b.shelf.list();
  assert.equal(all.length, 2);
  assert.ok(all.every((p) => p.version === 1));
  assert.match(all[0].title, /, a guitar$/);
  assert.match(b.sent[1], /source number 1/);
  assert.match(all[0].brief, /calm little piano piece/, 'it knows the wish of the first');
  assert.notEqual(all[0].folder, all[1].folder);
});

test('said while the first is still being made, it waits for it, goes on from it, and both are told of', async (t) => {
  const b = await home(t, 'music', 'piece.wav', { ms: 400 });
  await b.tell('Make me a calm little piano piece, about a minute, in C major.');
  await b.tell('Ooh, do a second version too, in a minor key, so I can compare.');
  await b.over();
  const all = b.shelf.list();
  assert.equal(all.length, 2, 'nothing was worked into the first');
  assert.doesNotMatch(b.sent[0], /second version/);
  assert.match(b.sent[1], /source number 1/);
  const last = `${b.said().slice(-2).join(' ')} ${(b.agent.history || []).map((h) => h.text).join(' ')}`;
  for (const p of all) assert.ok(last.includes(p.title), `${p.title} in: ${last.slice(0, 600)}`);
});

test('the one at the screen can hand a change to what was made on to its maker', async (t) => {
  const b = await home(t, 'blender', 'mug.blend', { says: 'OTHER' });
  await b.say('Build me a coffee mug in Blender.');
  b.script.push({ text: 'craft again: make all of it red\ndone It is being changed.\n' });
  await b.say('And all of it red.');
  await b.over();
  const [p] = b.shelf.list();
  assert.equal(p.version, 2);
  assert.match(b.sent.at(-1), /source number 1/);
});
