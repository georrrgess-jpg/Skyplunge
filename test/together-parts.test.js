'use strict';
// Which parts a wish has when tools are there, with the real tools' own words, and what is said about things while they are
// made, with all of Bob listening. No program runs here and nobody is asked anything; ./together-90.test.js does the work itself.
const { everyone } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Craft, TOOLS } = require('../src/main/craft');
const { make } = require('../src/main/craft/maker');
const { aware } = require('../src/main/crew/aware');
const { made } = require('../src/main/crew/made');
const critic = require('../src/main/critic');
const planner = require('../src/main/crew/plan');
const { world } = require('./made-world');

const all = (craft) => { for (const k of craft.tools.keys()) craft.there.set(k, true); return craft; };
function real(t) {
  const craft = all(new Craft({ tools: TOOLS })), was = planner.maker;
  planner.maker = { tools: () => craft.here(), wanted: (s) => craft.wanted(s)?.key || '', part: (s) => craft.part(s)?.key || '', name: (k) => craft.tools.get(k)?.name, makes: (k) => craft.tools.get(k)?.makes };
  t.after(() => (planner.maker = was));
  return craft;
}
const short = (m) => m && [m.sure, ...m.parts.map((p) => `${p.kind.replace('craft:', '') || '?'}${p.after.length ? `<${p.after.join()}` : ''}`)].join(' ');

test('each part of a wish goes to the tool that makes it, after what it needs', (t) => {
  real(t);
  const says = {
    'write an essay about foxes, build a low-poly fox in Blender and put a render of it into the essay': 'true think blender pc<1,2',
    'Bob, write me an essay on the causes of World War One while you make a 3D model of a biplane in Blender': 'true think blender',
    'write my history essay and make a trap beat in FL Studio at the same time': 'true think music',
    'make a lo-fi beat and import it into FL Studio': 'true music hands<1',
    'write the essay, make slides from it and a beat for the intro': 'true think slides<1 music',
    'model a phone stand for 3D printing and write a short description of it for Printables': 'true shape think<1',
    'design a logo for my coffee shop, make a poster with the logo on it and a website that uses it': 'true picture picture<1 program<2',
    'write a python script that sorts my photos and make slides that explain how it works': 'true program slides<1',
    'create a low-poly tree, a rock and a campfire in Blender, and a calm song that fits': 'true blender music',
    'write a letter to my landlord and design a flyer for the yard sale': 'true think picture',
    'research the best e-bikes under 2000, make a comparison poster and a presentation about them': 'true think picture<1 slides<1',
    'write a poem and set it to music': 'true think music<1',
    'create a website for my band, a logo and a demo song': 'true program picture music',
    'design a business card and a letterhead for Miller & Sons': 'true picture document',
    'make a thumbnail for my video, and a title and description for it': 'true picture think<1',
    'build a low-poly fox in Blender, make a lo-fi beat and then make a short video with both': 'true blender music film<1,2',
    'make a beat, render a spinning vinyl in Blender, and put them together into a video': 'true music blender film<1,2',
    'make a logo and a jingle, then a short video with them': 'true picture music film<1,2',
    'write an essay about bees, make a poster about bees and a beat, and put everything on a website': 'true think picture music program<1,2,3',
    'write an essay about bees and turn it into slides': 'true think slides<1',
  };
  for (const [wish, parts] of Object.entries(says)) assert.equal(short(made(wish)), parts, wish);
});

test('one thing stays one thing, and what is not plain is asked about instead of guessed', (t) => {
  real(t);
  for (const wish of ['make a logo with a fox and a mountain', 'make a poster with a fox, a tree and a moon on it', 'build a chess set in Blender with a king, a queen and pawns', 'make a jazz song with piano, bass and drums', 'make a beat like Drake and Travis Scott', 'make slides about Blender and FL Studio', 'make a house in blender with a garden, a pool and a garage']) assert.equal(made(wish)?.parts.length, 1, wish);
  for (const wish of ['write a story about a fox and a rabbit', 'find a poster of the Eiffel Tower and buy it', 'compare Blender and Maya and write a summary', 'write an essay about how to make a beat and why music matters', 'open Spotify and play lo-fi beats', 'write an essay and send it to Sam', 'turn down the volume']) assert.equal(made(wish), null, wish);
  // The show notes may be about the recording or about all of it: whoever writes them has both before him, and nobody has to be asked.
  const notes = made('cut my podcast recording, make a cover for it and write the show notes');
  assert.deepEqual([notes.sure, notes.parts.at(-1).after], [true, [1, 2]]);
  // A film needs something to show.
  assert.equal(made('make a beat and then a video with it').sure, false);
  // A printer is no tool of his, and prints nothing before it is there. See ../src/main/crew/on-paper.js.
  assert.deepEqual(made('make a logo and print it').parts.map((p) => [p.kind, p.after]), [['craft:picture', []], ['pc', [1]]]);
});

test('“it” is what was made a moment ago, and an older thing is meant by its name', (t) => {
  real(t);
  const job = (id, tool, title, ago) => ({ id, kind: 'craft', tool, title, text: `make ${title}`, ended: 'done', endedAt: Date.now() - ago * 60e3 });
  const logo = job('a', 'picture', 'Skyline logo', 600), song = job('b', 'music', 'Calm song', 3);
  assert.deepEqual([...made('make a video thumbnail with the logo', { others: [logo, song] }).jobs.values()], [logo]);
  assert.deepEqual([...made('make a poster for it', { others: [logo, song] }).jobs.values()], []); // a poster can be made without the song
  assert.deepEqual([...made('make slides from it', { others: [logo, song] }).jobs.values()], [song]);
  assert.equal(made('make slides from it', { others: [logo] }), null, 'what was over hours ago is not “it”');
});

test('a wish is understood as it is spoken, and nothing of it is lost', (t) => {
  real(t);
  const says = {
    'hey Bob could you um write me an essay about the French revolution and while you are at it build a low-poly guillotine in Blender please': 'true think blender',
    'can you start on my essay about renewable energy and meanwhile make a chill beat in Ableton': 'true think music',
    'write a five paragraph essay on Macbeth, and at the same time I want a 3D model of a crown in Blender': 'true think blender',
    'do my biology lab report while you make a beat on BandLab': 'true think music',
    'make a beat in FL Studio, and while that’s running write my cover letter': 'true music think',
    'can you do both a poster and a flyer for the concert': 'true picture picture',
    'I need a logo, a business card with the logo, and a short intro video with the logo': 'true picture picture<1 film<1',
    'make a 90 bpm beat, a poster for the concert and a short trailer with the beat under it': 'true music picture film<1,2',
    'make me a presentation on black holes with a 3D render of a black hole in it': 'true blender slides<1',
    // More about the thing itself is no second thing.
    'build me a website for my bakery and write the texts for it': 'true program',
    'build a low-poly fox in Blender, colour it orange and write a story about it': 'true blender think', // a story of the fox needs to know what it is, and not the model of it
    'make a beat and name it Sunrise, and a cover for it': 'true music picture',
    'make a poster, put a fox on it, make it blue and write a slogan for it': 'true picture think',
    'make a logo and a jingle and put them on a website': 'true picture music program<1,2',
    'okay so make me a, uh, logo for my band and then while you’re at it also a jingle': 'true picture music',
    'and now write a poem about the sea and hmm a beat that fits': 'true think music',
  };
  for (const [wish, parts] of Object.entries(says)) assert.equal(short(made(wish)), parts, wish);
  assert.deepEqual(made('make a logo and a poster and make them blue').parts.map((p) => p.text), ['Make a logo, and make it blue', 'Make a poster, and make it blue']);
});

test('what is there already goes into something new, or into another thing that is there', (t) => {
  real(t);
  const job = (id, tool, title, ago) => ({ id, kind: 'craft', tool, title, text: `make a ${title}`, made: `made-${id}`, ended: 'done', endedAt: Date.now() - ago * 60e3 });
  const others = [job('l', 'picture', 'logo for Skyline Coffee', 9), job('p', 'picture', 'poster with it', 6), job('j', 'music', 'jingle that fits', 3), { id: 'w', kind: 'pc', title: 'Document with the poster', text: 'Put the poster into a new document', ended: 'done', endedAt: Date.now() - 60e3 }];
  const says = {
    'put the logo on a flyer': 'true picture<job:l',
    'use the logo in a presentation about coffee': 'true slides<job:l',
    'put the jingle under a video of the poster': 'true film<job:p,job:j', // the poster itself, not the document that it went into
    'put the logo into a new Word document': 'true pc<job:l',
    'put the poster into a Word document with a short text about the shop': 'true think pc<1,job:p',
  };
  for (const [wish, parts] of Object.entries(says)) assert.equal(short(made(wish, { others })), parts, wish);
  const [lay] = made('add the logo to the poster', { others }).parts;
  assert.deepEqual([lay.kind, lay.project, lay.after], ['craft:picture', 'made-p', ['job:l']], 'the poster goes on as it is');
  // Said of a thing itself, it changes that thing; put into another one, it does not.
  const list = others.slice(0, 3).map((j) => ({ n: j.id, kind: `craft:${j.tool}`, title: j.title, text: j.text }));
  const meant = (s) => { const a = aware(s, { made: list }); return a && [a.act, ...a.items.map((i) => i.n)].join(' '); };
  assert.deepEqual(['make the poster darker', 'add a moon to the poster', 'make the logo bigger on the poster', 'make a blue version of the logo', 'save the poster as a PDF', 'put the title at the top of the poster'].map(meant), ['change p', 'change p', 'change p', 'change l', 'change p', 'change p']);
  assert.deepEqual(['put the logo on a mug', 'make a letterhead with the logo', 'add the logo to the poster', 'email the poster to Sam', 'put milk on my list'].map(meant), [null, null, null, null, null]);
});

test('while things are made, what is said about them gets to them, and the rest goes where it always went', { timeout: 60000 }, async (t) => {
  const b = await everyone(t), { jobs } = b.talk, { craft, shelf } = b.ctx.parts.craft;
  all(craft);
  b.ctx.desk = { on: () => true };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-parts-')), file = path.join(dir, 'logo.png');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, 'x');
  await shelf.put({ tool: 'picture', title: 'Skyline logo', request: 'design a logo for Skyline Coffee', source: 'a', options: {}, files: [{ path: file, what: 'the logo' }] });
  const job = (id, kind, title, text, more) => ({ id, kind, title, text, state: 'background', at: Date.now() - 30e3, spent: { usd: 0.012 }, after: [], steps: [], detail: 'Thinking', ...more });
  const live = [job('j1', 'craft', 'Low-poly fox', 'Build a low-poly fox in Blender', { tool: 'blender' }), job('j2', 'think', 'Essay about foxes', 'Write an essay about foxes'), job('j3', 'craft', 'Calm beat', 'Make a calm beat', { tool: 'music' })];
  const say = async (s) => { jobs.asides.splice(0, 9, ...live.map((j) => ({ ...j }))); return b.route(s); };
  const about = {
    'how are my jobs doing?': /Low-poly fox.*Essay.*Calm beat/, 'how’s it going with the fox?': /^“Low-poly fox”: /, 'what are you working on in Blender?': /^In Blender: “Low-poly fox”/, 'is the beat ready?': /^“Calm beat”: /, 'how long will the model take?': /^“Low-poly fox”: /,
    'make the fox bigger': /into “Low-poly fox”/, 'the beat should be slower': /into “Calm beat”/, 'add a hat to the fox and make the beat slower': /into “Low-poly fox”, and that into “Calm beat”/, 'go back to the first version of the logo': /that one already/,
    'stop the beat but go on with the essay': /^Dropped “Calm beat”\. “Essay about foxes” goes on\.$/, 'stop everything except the essay': /^Dropped “Low-poly fox”\. Dropped “Calm beat”\.$/, 'pause the model': /^Paused “Low-poly fox”/,
    'do the model first': /“Low-poly fox” goes first/, 'do the essay before the beat': /“Essay about foxes” goes first/, 'how much has it cost so far?': /^All of it so far: 4 cents\./, 'what did the fox cost?': /^“Low-poly fox” so far: 1 cent\.$/, 'open the logo': /^Here is “Skyline logo”\.$/, 'show me the fox': /isn’t ready yet/,
  };
  for (const [s, re] of Object.entries(about)) {
    const r = await say(s);
    assert.deepEqual([s, r.who], [s, 'crew']);
    assert.match(r.said, re, s);
  }
  for (const s of ['put the logo into the essay', 'put it into the essay when it’s ready']) assert.ok((await say(s)).all.includes('crew'), s);
  for (const s of ['what time is it', 'turn down the volume', 'stop the music', 'play the next song', 'make this window bigger', 'make the text bigger', 'how much is a flight to Rome', 'what does a Blender course cost?', 'go back to the last page', 'how are you doing?', 'open Blender', 'what is Blender?', 'use the second monitor', 'what’s the difference between a beat and a bar', 'undo that', 'put milk on my list']) assert.notEqual((await say(s)).who, 'crew', s);
  jobs.asides.length = 0;
});

test('several made things are heard before a page that knows only the first of them', { timeout: 60000 }, async (t) => {
  const b = await everyone(t);
  all(b.ctx.parts.craft.craft);
  for (const s of ['make flashcards about the cell cycle, slides about it and a one-page summary', 'research the best e-bikes under 2000, make a comparison poster and a presentation about them']) assert.ok((await b.route(s)).all.includes('crew'), s);
  for (const s of ['make flashcards about the cell cycle', 'make a deck about the French Revolution']) assert.ok(!(await b.route(s)).all.includes('crew'), s);
});

test('two sentences about one thing are one wish, and right after an app a timer is still a timer', { timeout: 60000 }, async (t) => {
  const b = await everyone(t), { craft, shelf } = b.ctx.parts.craft;
  all(craft);
  const where = async () => ({ file: '/pretended' }); // whatever is on this computer
  craft.finder.where = where;
  for (const s of ['make a poster and put a fox on it', 'design a logo and make it blue', 'build a castle in Blender and put a dragon on it']) {
    const r = await b.route(s);
    assert.ok(r.all.includes('craft') && /^I’ll make it/.test(r.said), `${s}: ${r.all} ${r.said}`);
  }
  // Without the program it is still one wish, and gets one answer.
  craft.finder.where = async () => null;
  b.talk.jobs.asides.length = 0;
  const none = await b.route('build a castle in Blender and put a dragon on it');
  assert.ok(!none.all.includes('crew') && /^Blender isn’t on this PC\.[^]{0,90}$/.test(none.said), `${none.all} ${none.said}`);
  assert.equal(b.talk.jobs.asides.filter((j) => !j.ended).length, 0, 'and nothing of it goes on');
  craft.finder.where = where;
  all(craft);
  await shelf.put({ tool: 'program', title: 'Bakery app', request: 'an app for a bakery', source: 'a', options: {}, files: [] });
  const says = async (s) => { b.talk.jobs.asides.length = 0; return (await b.route(s)).said || ''; };
  for (const s of ['make a timer for 5 minutes', 'put on some music', 'make a phone call', 'make a folder and put the photos in it']) assert.doesNotMatch(await says(s), /Bakery app/, s);
  assert.equal(await says('add a timer to the app'), 'I’ll change “Bakery app”.');
  b.talk.jobs.asides.length = 0;
});

test('right after a stop he knows what was stopped, and says so without a model', { timeout: 60000 }, async (t) => {
  const b = await everyone(t), { jobs } = b.talk, was = Date.now() - 20e3;
  jobs.gone = [{ at: was, job: { id: 'j1', kind: 'craft', tool: 'picture', title: 'Logo', text: 'make a logo' } }];
  assert.equal((await b.route('how far are you?')).said, 'Nothing is running. “Logo” was stopped a moment ago. Say “go on” and I start again.');
  jobs.gone = [];
});

test('a plan that makes no sense is asked for once, and the wish is done as one thing', { timeout: 60000 }, async (t) => {
  const w = await world(t, { before: true, plan: 'I am not sure what you mean.' });
  try {
    await w.tell('find a good fox photo, build a fox in Blender after it, a poster with both and a song about the fox');
    await w.over();
    assert.equal(w.asked.filter((a) => /helpers|split/i.test(JSON.stringify(a.body.input?.[0] || ''))).length <= 1, true, 'one plan at most');
    assert.ok(w.asked.length < 80);
  } finally { await w.end(); }
});

test('what a tool looks at first is told to the model, its options stay, and what takes long is made once at the end', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-seams-')), sent = [], calls = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = (o, name) => { const f = path.join(o.dir, name); fs.writeFileSync(f, name); return { path: f, what: name }; };
  const tool = {
    key: 'x', name: 'X', brief: 'b', critic: 'none', prepare: async ({ given, ask }) => ({ given: `The table has 12 rows, the clip is 9 s long. ${given}`, options: { clip: 'a.mp4' }, may: await ask('May I?', { key: 'cloud' }) }),
    make: async (o) => (calls.push(['make', o.finishes, o.options.clip, o.ready.may]), { files: [file(o, 'quick.txt')], pictures: [], facts: { size: calls.length }, notes: [] }),
    finish: async (o) => (calls.push(['finish', path.basename(o.dir), o.made.facts.size]), { files: [file(o, 'whole.txt')], notes: undefined }),
  };
  const out = await make({ tool, request: 'cut it', dir, critic, craft: {}, rounds: 0, given: 'From the essay.', ask: async (q, { key }) => key === 'cloud' && q === 'May I?', think: async (input) => { sent.push(JSON.stringify(input)); return 'title: T\noptions: clip=other.mp4\n```\nsource\n```'; } });
  assert.match(sent[0], /12 rows, the clip is 9 s long\. From the essay\./);
  assert.deepEqual(calls, [['make', true, 'a.mp4', true], ['finish', 'whole', 1]]);
  assert.deepEqual([path.basename(out.files[0].path), out.facts.size, out.notes], ['whole.txt', 1, []]);
});
