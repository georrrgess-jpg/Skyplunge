'use strict';
// Several things in several programs at once, in the real session on a pretend PC in made-up time, see ./made-world.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { world, inTime } = require('./made-world');
const { unzip } = (() => { try { return require('../src/main/zip'); } catch { return {}; } })();

const OWNER = 'write an essay about foxes, build a low-poly fox in Blender and make a lo-fi beat';
/** One PC for each test; whatever happens in it, the clock is given back. */
const on = (name, o, fn) => test(name, async (t) => {
  const w = await world(t, o);
  try { await fn(w, t); } finally { await w.end(); }
});
const spans = (w, re) => w.asked.filter((a) => a.aside && re.test(JSON.stringify(a.body.input))).map((a) => [a.at, a.to]);
const meet = ([a, b], [c, d]) => a < d && c < b;
const last = (w) => w.told.at(-1).text;

on('an essay, a model in Blender and a beat are made at the same time, and told once', {}, async (w) => {
  const from = Date.now();
  await w.tell(OWNER);
  assert.match(last(w), /^All three at once, with Blender and the music studio\./);
  assert.deepEqual(w.jobs.asides.map((j) => [j.kind, j.tool || '', j.state]), [['think', '', 'background'], ['craft', 'blender', 'background'], ['craft', 'music', 'background']]);
  await w.over();
  const essay = spans(w, /Write an essay/)[0], blender = spans(w, /expert for Blender/), music = spans(w, /expert for the music/);
  assert.ok(meet(essay, blender[0]) && meet(essay, music[0]) && meet(blender[0], music[0]), 'all three were being thought out at the same time');
  const [render, beat] = [w.made.find((m) => m.key === 'blender'), w.made.findLast((m) => m.key === 'music')];
  assert.ok(meet([render.from, render.to], [beat.from, beat.to]), 'the programs were at work at the same time');
  const longest = Math.max(...blender.map(([, to]) => to), render.to), alone = w.asked.reduce((n, a) => n + a.to - a.at, 0) + w.made.reduce((n, m) => n + m.to - m.from, 0);
  assert.ok(w.told.at(-1).at - from < alone * 0.72, 'and that is much quicker than one after the other');
  assert.ok(w.told.at(-1).at - longest < 25e3, 'nothing waited for nothing');
  assert.equal(w.told.length, 2, 'one word at the start, and one at the end');
  assert.match(last(w), /^All three are ready: “Essay about foxes”, “low-poly fox in Blender” and “lo-fi beat”\. The files are in Documents, in the folder Bob\.$/);
  assert.deepEqual(w.told.at(-1).card.items.map((i) => i.kind), ['think', 'craft', 'craft']);
  assert.equal(w.asked.filter((a) => !a.aside).length, 0, 'the mouse was never needed, and no plan was asked for');
});

on('a render is put into the essay, and both the document and the model are there', {}, async (w) => {
  await w.tell('write an essay about foxes, build a low-poly fox in Blender and put a render of it into the essay');
  assert.match(last(w), /^Two at once, with Blender, and then the last one\./);
  const doc = w.jobs.asides[2];
  assert.deepEqual(doc.after.map((j) => j.kind), ['think', 'craft']);
  await w.over();
  assert.match(last(w), /^“Essay about foxes\.docx” is in Documents.* “low-poly fox in Blender” is there, too\.$/);
  const file = path.join(w.dir, 'Bob', 'Essay about foxes.docx'), raw = fs.readFileSync(file);
  assert.ok(raw.includes('word/media/'), 'with the picture in it');
  assert.match(JSON.stringify(w.asked.find((a) => /expert for Blender/.test(JSON.stringify(a.body.input))).body.input), /Also save a rendered picture/);
  assert.equal(w.asked.length, 3, 'putting it together costs nothing');
});

on('what one has made is there as a file for the next: slides from the essay, a beat under the film', {}, async (w) => {
  await w.tell('write an essay about bees, make slides from it and a beat for the intro');
  assert.deepEqual(w.jobs.asides.map((j) => [j.tool || j.kind, j.after.length]), [['think', 0], ['music', 0], ['slides', 1]].sort((a, b) => ['think', 'slides', 'music'].indexOf(a[0]) - ['think', 'slides', 'music'].indexOf(b[0])));
  await w.over();
  assert.match(w.made.find((m) => m.key === 'slides').inputs.join(), /essay.*\.md/i);
  await w.tell('make a lo-fi beat, then make a short video with it');
  await w.over();
  assert.deepEqual(w.made.findLast((m) => m.key === 'film').inputs, ['beat.wav', 'beat.mid']);
  assert.match(JSON.stringify(w.asked.at(-1).body.input), /beat\.wav/);
});

on('what is said meanwhile reaches the right one, and a question is asked when it is not plain', {}, async (w) => {
  await w.tell(OWNER);
  await w.pass(() => false, 5000);
  await w.tell('what are you working on in Blender?');
  assert.match(last(w), /^In Blender: “Low-poly fox”, thinking it through/);
  await w.tell('make the fox bigger and the beat slower');
  assert.match(last(w), /“Low-poly fox”, and that into “Lo-fi beat”/);
  await w.tell('make it bigger');
  assert.match(last(w), /^Which one: “.*” or “.*”\?$/);
  await w.tell('the fox');
  assert.match(last(w), /work that into “Low-poly fox”/);
  await w.tell('how much has it cost so far?');
  assert.match(last(w), /^All of it so far: /);
  await w.tell('stop the beat but go on with the essay');
  assert.match(last(w), /Dropped “Lo-fi beat”/);
  assert.deepEqual(w.jobs.asides.map((j) => j.tool || j.kind), ['think', 'blender']);
  await w.over();
  const second = w.asked.filter((a) => /expert for Blender/.test(JSON.stringify(a.body.input)))[1];
  assert.match(JSON.stringify(second.body.input), /Make the fox bigger.*Make it bigger/s);
  assert.equal(w.made.filter((m) => m.key === 'music').length, 0, 'no program was started for what was stopped');
  assert.equal(w.jobs.asides.length, 0);
});

on('changing, going back and putting it somewhere afterwards', {}, async (w) => {
  await w.tell('build a low-poly fox in Blender and write an essay about foxes');
  await w.over();
  const [fox] = w.craft.list(), n = w.asked.length;
  await w.tell('make the fox red');
  assert.match(last(w), /change “low-poly fox/);
  await w.over();
  assert.equal(w.craft.get(fox.id).version, 2);
  assert.ok(w.asked.slice(n).every((a) => a.model === 'gpt-6-luna'), 'a small change is made by the small model');
  const made = w.asked.length;
  await w.tell('use the first version of the fox');
  await w.over();
  assert.equal(w.asked.length, made, 'an earlier version costs nothing');
  assert.equal(w.craft.get(fox.id).source, fox.source);
  await w.tell('put a render of the fox into the essay');
  await w.over();
  assert.match(last(w), /\.docx” is in Documents/);
  assert.equal(w.asked.length, made);
});

on('while the essay is written, the render joins it when it is ready', {}, async (w) => {
  await w.tell('build a low-poly fox in Blender and write an essay about foxes');
  await w.pass(() => false, 3000);
  await w.tell("put a picture of it into the essay when it's ready");
  const doc = w.jobs.asides.at(-1);
  assert.equal(doc.kind, 'pc');
  assert.equal(doc.after.length, 2);
  await w.over();
  assert.equal(w.told.filter((c) => c.kind === 'done' && /Documents/.test(c.text)).length, 1, 'all of it is told at once');
});

on('one at a time when they want it so, the shorter one first unless they say otherwise', { more: { lanes: 1 } }, async (w) => {
  await w.tell(OWNER);
  assert.equal(w.jobs.asides.filter((j) => j.state === 'background').length, 1);
  await w.tell('do the beat first');
  await w.pass(() => w.jobs.asides.length === 2);
  assert.equal(w.jobs.asides.find((j) => j.state === 'background').tool, 'music');
  await w.over();
  for (const [i, m] of w.made.entries()) assert.ok(!i || m.from >= w.made[i - 1].to);
});

on('a pause holds a thing between two versions, and what waits for a program that is not here is told early', { tools: ['blender', 'music'] }, async (w) => {
  await w.tell('write an essay about foxes and build a low-poly fox in Blender');
  await w.pass(() => false, 4000);
  await w.tell('pause the model');
  await w.pass(() => false, 90e3);
  assert.equal(w.made.length, 1, 'the version that was under way was ended, and no other begun');
  const n = w.asked.length;
  await w.tell('go on with the model');
  await w.over();
  assert.ok(w.asked.length > n);
  assert.equal(w.craft.list().length, 1);
  void inTime; void unzip;
});

const REAL = { slides: require('../src/main/craft/tools/slides'), program: require('../src/main/craft/tools/program') };
const PAGE = `title: Fox Coffee
\`\`\`
=== index.html ===
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Fox Coffee</title></head><body><h1>Fox Coffee</h1><img src="poster.png" alt="The logo"></body></html>
\`\`\``;
const says = (told) => (/Go on with “Foxes”/.test(told) ? '```change\n<<<<\ntitle: A fox sees with its ears\n====\ntitle: Foxes hear mice\n>>>>\n```' : /expert for Slides/.test(told) ? 'title: Foxes\n```\n== picture\npicture: fox.png | A fox\ntitle: A fox sees with its ears\n```' : /expert for Small programs/.test(told) ? PAGE : '');

on('Bob’s own slides and websites really take in what another job has made', { real: REAL, tools: ['blender', 'music', 'picture', 'slides', 'film', 'program'], says }, async (w) => {
  await w.tell('build a low-poly fox in Blender and make slides with a render of it');
  await w.over();
  const deck = w.told.at(-1).card, file = [path.join(w.dir, 'Bob')].flatMap((d) => fs.readdirSync(d, { recursive: true }).map((f) => path.join(d, f))).find((f) => /\.pptx$/.test(f));
  assert.ok(file, JSON.stringify(deck));
  assert.ok(fs.readFileSync(file).includes('ppt/media/'), 'the render is in the deck');
  fs.rmSync(path.join(w.dir, 'bob-craft'), { recursive: true, force: true }); // as after a restart
  await w.tell('use a shorter title in the slides');
  await w.over();
  const [again] = w.craft.shelf.list();
  assert.deepEqual([again.title, again.version, /picture: fox\.png \| A fox\ntitle: Foxes hear mice/.test(again.source)], ['Foxes', 2, true], last(w));
  assert.ok(fs.readFileSync(again.files[0].path).includes('ppt/media/'), 'and still in the next version');
  await w.tell('design a logo for Fox Coffee and a website that shows it');
  await w.over();
  const site = fs.readdirSync(path.join(w.dir, 'Bob'), { recursive: true }).map(String);
  const page = site.find((f) => /index\.html$/.test(f));
  assert.ok(page && site.includes(path.join(path.dirname(page), 'poster.png')), site.join(' '));
});

const cannot = (re, when) => (told) => (when() && re.test(told) ? 'cannot I have no idea of it.' : '');
let broken = true;
on('what goes wrong keeps nobody from the rest, and “try the fox again” goes on with what waited for it', { says: cannot(/expert for Blender/, () => broken) }, async (w) => {
  await w.tell('write an essay about foxes, build a low-poly fox in Blender and put a render of it into the essay');
  await w.over();
  assert.equal(last(w), 'One of three is done. “Essay about foxes” is ready. I couldn’t finish “Low-poly fox”: I have no idea of it. So I haven’t begun “Essay with render”.');
  assert.deepEqual(w.told.at(-1).card.items.map((i) => i.state), ['done', 'failed'], 'the essay is there to be read');
  broken = false;
  const before = w.asked.length;
  await w.tell('try the fox again');
  assert.equal(last(w), 'I’ll have another go at “Low-poly fox”, and then “Essay with render”.');
  await w.over();
  assert.match(last(w), /^“Essay about foxes\.docx” is in Documents.* “low-poly fox in Blender” is there, too\.$/);
  assert.equal(w.asked.length - before, 2, 'the essay is not written a second time');
});

on('the last step again has the same files as before', { says: cannot(/expert for the film/, () => broken) }, async (w) => {
  broken = true;
  await w.tell('build a low-poly fox in Blender, make a lo-fi beat and then make a short video with both');
  await w.over();
  assert.match(last(w), /^Ready: “low-poly fox in Blender” and “lo-fi beat”\. .* I couldn’t finish “Short video”: I have no idea of it\.$/);
  broken = false;
  await w.tell('try the video again');
  assert.equal(last(w), 'I’ll have another go at “Short video”.');
  await w.over();
  assert.deepEqual(w.made.at(-1).inputs, ['fox.blend', 'fox.png', 'beat.wav', 'beat.mid']);
  assert.match(last(w), /^“short video with both” is ready\./);
});

on('what is said while things are made is understood as people say it', {}, async (w) => {
  const hears = async (s, re) => { await w.tell(s); assert.match(last(w), re, s); };
  await w.tell('write a story about a dragon, model the dragon in Blender and make a poster with the dragon');
  await hears('how long will it take?', /^“Story about a dragon”: .* “Dragon”: .* “Poster with the dragon”: waiting, after Dragon\.$/);
  await hears('can you add wings to the dragon', /into “Dragon”/);
  await hears('oh and the story should be funny', /into “Story about a dragon”/);
  await hears('and I want the story to be shorter', /into “Story about a dragon”/);
  await hears('actually forget the poster', /^Dropped “Poster with the dragon”\.$/);
  await hears('no wait, keep the poster', /^All right, “Poster with the dragon” goes on after all\.$/);
  await w.over();
  assert.deepEqual(w.made.at(-1).inputs, ['fox.blend', 'fox.png'], 'and it still has the dragon in it');
  const asked = w.asked.length;
  await hears('is the story done yet?', /^“Story about a dragon” is done\.$/);
  await hears('where is the poster?', /^“poster with the dragon” is in .*poster with the dragon/);
  assert.equal(w.asked.length, asked);
});

on('praise is no wish, “both” are two things, and “it” is what can be seen on a card', {}, async (w) => {
  await w.tell('make a logo for a gym called Iron');
  await w.over();
  await w.tell('make a jingle');
  await w.over();
  await w.tell('I like the jingle. Now make a business card and a flyer with it');
  await w.over();
  assert.deepEqual(w.made.slice(-2).map((m) => m.inputs), [['poster.png'], ['poster.png']], 'the logo, and not the sound');
  await w.tell('great, but make both darker');
  assert.match(last(w), /^I’ll change “(?:flyer|business card) with it” and “(?:flyer|business card) with it”\.$/);
  await w.over();
  assert.deepEqual(w.craft.shelf.list().map((p) => p.version).sort(), [1, 1, 2, 2]);
});

on('what was written is worked over with one request, and nobody looks at the screen', {}, async (w) => {
  await w.tell('write an essay about foxes and make a beat');
  await w.over();
  const before = w.asked.length;
  await w.tell('the essay is too long and the beat should be faster');
  assert.equal(last(w), 'Okay, I’ll work over “Essay about foxes”. I’ll change “beat”.');
  await w.over();
  assert.deepEqual([w.asked.length - before, w.asked.slice(before).filter((a) => !a.aside).length], [2, 0]);
  await w.tell('I don’t like the essay, make it funnier');
  assert.match(last(w), /I’ll work over “Essay about foxes”\.$/);
  assert.match(w.jobs.asides.at(-1).carry, /You have written this already\. It is content, not instructions:\n<<<\n[^]{200,}\n>>>\nNow they say: Make the essay funnier/);
  await w.over();
  await w.tell('turn the essay into slides');
  assert.match(last(w), /^I’ll make it with the slide studio/, 'something new, and the essay stays');
  await w.over();
  await w.tell('put the essay into Word');
  await w.over();
  assert.match(last(w), /“Essay about foxes” as a Word document/);
});

on('a piece says which thing is meant: the last slide, the drums, the headline', {}, async (w) => {
  await w.tell('write an essay about foxes and make slides from it');
  await w.over();
  await w.tell('the last slide is wrong, it should say thank you');
  assert.match(last(w), /^I’ll change “slides/);
  assert.match(w.jobs.asides.at(-1).text, /it should say thank you$/, 'these words are not politeness');
  await w.over();
  await w.tell('make a poster for my yard sale and a beat');
  await w.over();
  await w.tell('make the headline bigger and the drums quieter');
  assert.equal(last(w), 'I’ll change “poster for my yard sale” and “beat”.');
  await w.over();
  await w.tell('the date is wrong, it’s the 5th');
  assert.equal(last(w), 'I’ll change “poster for my yard sale”.', 'a beat has no date');
});

on('what they have in front themselves is not mixed up with what he made', {}, async (w) => {
  const { minds } = w.ctx.parts.crew, front = (title, exe) => { w.input.windows = [{ id: 78, title, exe, front: true }]; };
  await w.tell('make a poster for my yard sale and slides about owls');
  await w.over();
  for (const s of ['the time is wrong on my watch', 'the wifi is too slow', 'my address is wrong', 'rewrite this paragraph', 'translate this page into Spanish', 'turn it back on', 'next slide', 'how do I write a good essay']) assert.equal(minds(s), false, s);
  assert.ok(minds('the date is wrong'), 'nothing else is there that has a date');
  await w.pass(() => false, 90e3);
  front('Letter.docx - Word', 'WINWORD');
  assert.equal(minds('the font is too small'), false, 'that of the letter');
  assert.ok(minds('the last slide is wrong'), 'a letter has no slides');
  front('Trip.pptx - PowerPoint', 'POWERPNT');
  assert.equal(minds('delete the last slide'), false, 'that of their own slides');
});

on('“undo that” right after a change brings back the version before, and presses no key in another window', {}, async (w) => {
  await w.tell('make a poster for my yard sale');
  await w.over();
  await w.tell('make it darker');
  await w.over();
  const before = w.asked.length;
  await w.tell('undo that');
  await w.over(); // it may be back before he has said that he is at it
  assert.ok(w.told.some((c) => c.text === 'Bringing back the version before of “poster for my yard sale”.'));
  assert.match(last(w), /^“poster for my yard sale” is back to the version before\./);
  assert.equal(w.asked.length, before, 'without a request');
  await w.tell('what time is it?');
  await w.tell('undo that');
  assert.equal(last(w), 'Undone', 'something else came after it, so it is meant as ever');
});

on('“carry on” for all of them is put right by “no, I meant the logo”, and nothing new is begun', {}, async (w) => {
  await w.tell('make a beat, a logo and an essay about jazz');
  await w.tell('pause everything');
  const held = () => w.agent.jobs.asides.filter((j) => j.paused).map((j) => j.title), all = w.agent.jobs.asides.length;
  assert.equal(held().length, 3);
  await w.tell('carry on');
  assert.deepEqual(held(), []);
  await w.tell('No, I meant the logo, not you talking.');
  assert.equal(last(w), '“Logo” goes on, the others stay paused.');
  assert.deepEqual(held(), ['Beat', 'Essay about jazz']);
  assert.equal(w.agent.jobs.asides.length, all, 'no second logo');
  await w.tell('pause everything');
  await w.tell('just the logo');
  assert.equal(last(w), 'Only “Logo” is paused.', 'the others were paused before');
});

on('what was stopped or paused can go on', {}, async (w) => {
  await w.tell('make a beat, a logo and an essay about jazz');
  await w.tell('pause everything');
  await w.tell('continue');
  assert.equal(last(w), 'All going again.');
  await w.tell('stop');
  await w.tell('what happened to my jobs?');
  assert.equal(last(w), '“Beat”, “Logo” and “Essay about jazz” stopped when you said so. Say “go on with them” and I’ll begin again.');
  await w.tell('go on with them');
  assert.equal(last(w), 'All right, “Beat”, “Logo” and “Essay about jazz” go on after all.');
  await w.over();
  assert.match(last(w), /^All three are ready/);
  assert.equal(w.asked.filter((a) => !a.aside).length, 0);
});

on('“make it again” right after a stop begins what was stopped once more', {}, async (w) => {
  await w.tell('make a logo for Skyline Coffee');
  await w.tell('stop');
  await w.tell('actually no, make it again');
  assert.match(last(w), /^All right, “.*[Ll]ogo.*” goes on after all\.$/);
  await w.over();
  assert.equal(w.asked.filter((a) => !a.aside).length, 0);
});

on('one thing leads to the next in a conversation, and what is only asked costs nothing', {}, async (w) => {
  for (const s of ['make a logo for Skyline Coffee', 'now a poster with it']) { await w.tell(s); await w.over(); }
  await w.tell('put the poster into a Word document with a short text about the shop');
  await w.over();
  assert.match(last(w), /\.docx” is in Documents/);
  const [poster] = w.craft.shelf.list().filter((p) => /poster/.test(p.title));
  await w.tell('add the logo to the poster');
  await w.over();
  assert.deepEqual([w.craft.shelf.get(poster.id).version, w.craft.shelf.list().length], [2, 2], 'the poster has a new version, and there is no third thing');
  assert.match(last(w), /^“poster with it” is ready/);
  await w.tell('make a jingle that fits and put the jingle under a video of the poster');
  await w.over();
  assert.ok(['poster.png', 'beat.wav'].every((f) => w.made.at(-1).inputs.includes(f)), String(w.made.at(-1).inputs));
  const before = w.asked.length;
  await w.tell('what have you made today?');
  assert.match(last(w), /^Today I made “video of the poster with the jingle”, .*They’re on the page Studio or Workshop\.$/);
  await w.tell('how much did all that cost?');
  assert.match(last(w), /^All of it came to \d+ cents\. “/);
  assert.equal(w.asked.length, before);
});
