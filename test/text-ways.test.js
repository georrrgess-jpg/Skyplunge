'use strict';
// Rewriting as its user meets it: several versions to choose from, a level or a dialect, one part once more, what went
// missing, old and new side by side, typed over live, and facts that never change. The model is a scripted one that says
// what each test needs, so how well a real one writes is not tried here.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, wanted, given } = require('./text-bench');
const { understand, followUp, saysHow } = require('../src/main/text/wishes');
const { Craft } = require('../src/main/text/craft');
const { pairs, own } = require('../src/main/text/compare');
const { Writer } = require('../src/main/text/writer');
const ways = require('../src/main/text/ways');
const pack = require('../src/main/packs/text');
const manner = require('../src/main/manner');

const TEXT = 'The council approved the new library on Tuesday. Work begins in March and will cost 2.4 million dollars. Dr. Okafor thanked 312 volunteers for their help. The old building stays open until then.';
const V = [
  'On Tuesday the council said yes to the new library. Work starts in March, at a cost of 2.4 million dollars. Dr. Okafor thanked the 312 volunteers who helped. Until then the old building stays open.',
  'The new library has the approval of the council since Tuesday. From March on, 2.4 million dollars will be spent building it. Thanks went from Dr. Okafor to 312 volunteers. Nobody has to do without the old building before that.',
  'Good news came on Tuesday: the council wants the new library. In March they start, for 2.4 million dollars. All 312 volunteers were thanked by Dr. Okafor. The old one is open as long as it takes.',
];
const list = (all) => all.map((v, i) => `=== ${i + 1}\n${v}`).join('\n');
const three = (body) => (/=== 1/.test(body.instructions + wanted(body)) ? list(V) : V[0]);
/** All that the model was told. */
const told = (body) => `${body.instructions}\n${wanted(body)}`;
const last = (b) => b.captions.at(-1);
const open = (t, answer, about = {}) => desk({ t, text: TEXT, times: {}, answer: typeof answer === 'string' ? () => answer : answer, ...about });

// --- several versions -----------------------------------------------------------------------------------------
test('versions come in one request, stay out of the document, and one undo takes the chosen one back', async (t) => {
  const b = await open(t, three);
  await b.ask('Give me three versions of this');
  assert.equal(b.asked.length, 1);
  assert.equal(b.e.text, TEXT);
  assert.equal(b.card.now.mode, 'versions');
  assert.deepEqual(b.card.now.versions.map((v) => [v.text, v.now]), V.map((v) => [v, false]));
  assert.match(last(b), /^Here are three versions\. Which one\?$/);
  await b.ask('Which one is the shortest?');
  assert.match(last(b), /^The (?:first|second|third) one\.$/);
  await b.ask('The second one');
  assert.equal(b.e.text, V[1]);
  assert.equal(last(b), 'The second one is in.');
  await b.ask('I like the first one better');
  assert.equal(b.e.text, V[0]);
  assert.equal(b.e.past.length, 1, 'their own text is always the one below');
  await b.ask('Put it back');
  assert.equal(b.e.text, TEXT);
  assert.equal(b.asked.length, 1, 'choosing costs nothing');
});

test('a version with another fact, or too much like another one, falls out', async (t) => {
  const b = await open(t, () => list([V[0], V[1].replace('312', '321'), V[2]]));
  await b.ask('Give me three versions of this');
  assert.deepEqual(b.card.now.versions.map((v) => v.text), [V[0], V[2]]);
  assert.match(last(b), /^Here are two versions\. Another was too much like these, or changed a fact\./);
  assert.equal(b.asked.length, 1);
  const c = await open(t, () => list([V[0], V[0].replace('said yes to', 'said yes at last to')]));
  await c.ask('Give me two versions of this');
  assert.equal(c.asked.length, 2, 'only one was left, so he asks once more, and then no more');
  assert.equal(c.card.now.versions.length, 1);
  assert.match(last(c), /^Here’s one version\./);
});

test('versions of one sentence leave the rest alone', async (t) => {
  const b = await open(t, () => list(['Work starts in March and costs 2.4 million dollars.', 'For 2.4 million dollars they begin to build in March.']));
  await b.ask('Give me two versions of the second sentence');
  assert.equal(given(b.asked[0]), 'Work begins in March and will cost 2.4 million dollars.');
  await b.ask('the second one');
  assert.equal(b.e.text, TEXT.replace('Work begins in March and will cost 2.4 million dollars.', 'For 2.4 million dollars they begin to build in March.'));
});

test('“the second one” is a version only while there are some', async (t) => {
  const b = await open(t, three);
  assert.ok(!b.lane.claims('the second one'));
  await b.ask('Make this friendlier');
  assert.ok(!b.lane.claims('the second one'));
  await b.ask('Give me two more versions');
  assert.ok(b.lane.claims('the second one') && b.lane.claims('number two'));
  assert.ok(!b.lane.claims('click the second one') && !b.lane.claims('open number two'));
});

// --- a dialect, a level -------------------------------------------------------------------------------------------
test('another dialect costs nothing where the PC knows its words', async (t) => {
  const b = await open(t, () => assert.fail('nobody is to be asked'), { text: 'The colour of the centre is grey, and we organised the theatre.' });
  await b.ask('Put this in American English');
  assert.equal(b.e.text, 'The color of the center is gray, and we organized the theater.');
  assert.equal(last(b), 'It’s in American English now: 5 words changed.');
  await b.ask('British instead');
  assert.match(b.e.text, /^The colour of the centre is grey, and we organi[sz]ed the theatre\.$/);
  await b.ask('In British English');
  assert.match(last(b), /^It’s in British English already, so I left it\.$|^I found nothing/);
  assert.equal(b.asked.length, 0);
  assert.equal(b.e.past.length, 1);
});

test('words that depend on the sense are asked for by themselves, in a small request', async (t) => {
  const b = await open(t, () => 'boot => trunk\nbiscuits => cookies', { text: 'We parked on the pavement, and the biscuits were in the boot of the grey car.' });
  await b.ask('Put this in American English');
  assert.equal(b.e.text, 'We parked on the sidewalk, and the cookies were in the trunk of the gray car.');
  assert.equal(b.asked.length, 1);
  const c = await open(t, () => assert.fail('the spelling alone asks nobody'), { text: 'The boot of the car is in the centre, and it is grey.' });
  await c.ask('Change this to American spelling');
  assert.equal(c.e.text, 'The boot of the car is in the center, and it is gray.');
});

test('a French text in British English is a translation, and his own dialect stays in any other wish', async (t) => {
  const b = await open(t, 'The new contract is ready, and its colour is grey.', { text: 'Le nouveau contrat est prêt, et nous allons vous envoyer les documents demain.' });
  await b.ask('Put this in British English');
  assert.equal(b.asked.length, 1);
  assert.match(b.e.text, /colour is grey/);
  const c = await open(t, 'We have organized the color samples in the center, and the neighbors will apologize!', { text: 'We organised the colour samples in the centre, and the neighbours will apologise.' });
  await c.ask('Make this friendlier');
  assert.equal(c.e.text, 'We have organised the colour samples in the centre, and the neighbours will apologise!');
  assert.equal(c.asked.length, 1);
});

test('a level is measured, and he says what came of it', async (t) => {
  const hard = 'The implementation of supplementary remunerative arrangements necessitates comprehensive deliberation among participating organisations. Notwithstanding considerable apprehension, representatives demonstrated unequivocal commitment to the collaborative undertaking.';
  const easy = 'We need to talk about extra pay. All the groups will take part in the talks. Some people were worried at first. But they all still want to work on this as a team. That is good news for us all.';
  const b = await open(t, easy, { text: hard });
  await b.ask('Rewrite this at a fifth grade level');
  assert.equal(b.asked.length, 1);
  assert.match(last(b), /^It reads at about grade [1-5] now\.$/);
  const c = await open(t, `${hard} ${hard}`.replace('necessitates', 'requires'), { text: `${hard} ${hard}` });
  await c.ask('Rewrite this at a fifth grade level');
  assert.equal(c.asked.length, 2, 'once more, and not again');
  assert.match(wanted(c.asked[1]), /It reads at grade \d/);
  assert.match(last(c), /^This is as close as I got: about grade \d/);
});

test('what level or which English it is asks nobody, before and after a change', async (t) => {
  const b = await open(t, V[0]);
  await b.ask('What grade level is this?');
  assert.match(last(b), /^It reads at about grade \d+, so it’s /);
  await b.ask('Say this differently');
  await b.ask('What level is this?');
  assert.match(last(b), /^It reads at about grade \d/);
  assert.equal(b.asked.length, 1);
  const c = await open(t, '', { text: 'The colour of the centre is grey.' });
  await c.ask('Is this British or American English?');
  assert.match(last(c), /^It’s British English, by “colour”/);
  const d = await open(t, '', { text: 'We go home.' });
  await d.ask('What level is this?');
  assert.match(last(d), /^It’s too short to tell\./);
});

test('what was chosen for always holds for open wishes only', async (t) => {
  const seen = [], b = await open(t, V[0]);
  b.lane.manner = (about) => (seen.push(about), { choice: { ...(about.open ? { level: 'academic' } : {}), dialect: 'en-GB', ...about.text, ...about.said } });
  await b.ask('Make this friendlier');
  assert.equal(seen.at(-1).open, false);
  assert.match(told(b.asked[0]), /British English/);
  assert.doesNotMatch(told(b.asked[0]), /in a paper/);
  await b.ask('back to mine');
  await b.ask('Reword this');
  assert.equal(seen.at(-1).open, true);
  assert.match(told(b.asked.at(-1)), /in a paper/);
  await b.ask('Translate this into German');
  assert.doesNotMatch(told(b.asked.at(-1)), /in a paper|British/, 'nothing of it is for a German text');
});

// --- facts ----------------------------------------------------------------------------------------------------------
test('a wrong fact is asked about once; then that sentence stays theirs', async (t) => {
  const b = await open(t, V[0].replace('312', '321'));
  await b.ask('Paraphrase this');
  assert.equal(b.asked.length, 2);
  assert.match(wanted(b.asked[1]), /312/);
  assert.equal(b.e.text, V[0].replace('Dr. Okafor thanked the 312 volunteers who helped.', 'Dr. Okafor thanked 312 volunteers for their help.'));
  assert.equal(last(b), 'Paraphrased it. One sentence is still yours: I couldn’t reword it without changing a fact.');
  const c = await open(t, 'The fee is 50 dollars.', { text: 'The fee is 40 dollars.' });
  await c.ask('Say this differently');
  assert.equal(c.e.text, 'The fee is 40 dollars.');
  assert.equal(last(c), 'I couldn’t reword it without changing a fact, so yours stays as it is.');
  assert.equal(c.e.past.length, 0);
});

test('“you lost …” and “keep the …” look first whether it is so', async (t) => {
  let n = 0;
  const b = await open(t, () => (++n === 1 ? V[0].replace(' Dr. Okafor thanked the 312 volunteers who helped.', '') : V[1]));
  await b.ask('Make this shorter');
  await b.ask('You lost the volunteers');
  assert.equal(b.e.text, V[1]);
  assert.equal(given(b.asked.at(-1)), TEXT, 'from their own text, not from the one that lost it');
  assert.match(wanted(b.asked.at(-1)), /left out “the volunteers”/);
  const asked = b.asked.length;
  await b.ask('You lost the 2.4 million dollars');
  assert.match(last(b), /is still in there\.$/);
  await b.ask('Keep the numbers');
  assert.match(last(b), /^They’re all still in there/);
  assert.equal(b.asked.length, asked);
  assert.equal(b.e.past.length, 1);
});

test('a part once more: the rest stays as it is now', async (t) => {
  const b = await open(t, (body) => (given(body) === TEXT ? V[0] : 'They begin to build in March, for 2.4 million dollars.'));
  await b.ask('Say this differently');
  await b.ask('Redo the second sentence');
  assert.equal(b.e.text, V[0].replace('Work starts in March, at a cost of 2.4 million dollars.', 'They begin to build in March, for 2.4 million dollars.'));
  assert.equal(given(b.asked[1]), 'Work starts in March, at a cost of 2.4 million dollars.');
  assert.match(wanted(b.asked[1]), /before it: On Tuesday the council said yes/);
  assert.equal(b.e.past.length, 1);
});

// --- longer texts ---------------------------------------------------------------------------------------------------
test('a longer text that is built anew is thought out first, and the plan is never in the text', async (t) => {
  const LONG = Array.from({ length: 5 }, () => TEXT).join('\n\n');
  const b = await open(t, `PLAN\nFirst the yes of the council, then the cost, then the thanks.\nTEXT\n${Array.from({ length: 5 }, (_, i) => V[i % 3]).join('\n\n')}`, { text: LONG });
  await b.ask('Rewrite this completely from scratch');
  assert.match(b.asked[0].instructions + wanted(b.asked[0]), /PLAN/);
  assert.doesNotMatch(b.e.text, /PLAN|TEXT|First the yes/);
  assert.ok(b.e.text.startsWith(V[0]));
  const c = await open(t, three);
  await c.ask('Rewrite this completely from scratch');
  assert.doesNotMatch(c.asked[0].instructions + wanted(c.asked[0]), /PLAN/, 'a few sentences need no plan');
});

test('what goes to the model stays short', async (t) => {
  let body;
  const b = await open(t, 'x');
  const writer = new Writer({ socket: { create: async (x) => ((body = x), { output: [{ type: 'message', content: [{ text: 'x' }] }] }) }, settings: b.agent.settings, language: () => 'English' });
  await writer.change(TEXT, 'Make this friendlier', {});
  assert.ok(body.instructions.length <= 1250, String(body.instructions.length));
  for (const choice of [{ level: 'grade-5', dialect: 'en-GB', change: 'wholly' }, { level: 'academic', dialect: 'en-CA', tone: 'formal', change: 'clearly' }]) assert.ok(manner.brief(choice, { text: 'We go home now.' }).length <= 400);
  assert.ok(!/detect|human-like|sound human/i.test(body.instructions));
});

// --- old and new ------------------------------------------------------------------------------------------------------
test('“what did you change?” shows old and new side by side when it is more than a few words', async (t) => {
  const b = await open(t, V[0]);
  await b.ask('Say this differently');
  await b.ask('What did you change?');
  const { now } = b.card;
  assert.equal(now.mode, 'compare');
  assert.equal(now.old, TEXT);
  assert.equal(now.pairs.length, 4);
  assert.equal(TEXT.slice(...now.pairs[1].was), 'Work begins in March and will cost 2.4 million dollars.');
  assert.equal(V[0].slice(...now.pairs[1].is), 'Work starts in March, at a cost of 2.4 million dollars.');
  assert.match(last(b), /^4 sentences are different\. Yours and mine are on the card\.$/);
  assert.equal(b.asked.length, 1);
});

test('sentences that belong together find one another, also joined, split and new ones', () => {
  const was = 'We met on Monday. The plan looks good. The price has gone up.', is = 'We met on Monday and the plan looks good. The price, however, has gone up.', got = pairs(was, is);
  assert.deepEqual(got.map((p) => [was.slice(...p.was), is.slice(...p.is)]), [['We met on Monday. The plan looks good.', 'We met on Monday and the plan looks good.'], ['The price has gone up.', 'The price, however, has gone up.']]);
  const added = pairs('We met on Monday.', 'We met on Monday. It was lovely.');
  assert.equal(added.length, 2);
  assert.deepEqual(added[1].was, [17, 17]);
  assert.equal(own('The fee is 40 dollars. We start on Monday.', 'It costs 50 dollars. On Monday we start.').text, 'The fee is 40 dollars. On Monday we start.');
  assert.deepEqual(own(TEXT, V[0]), { text: V[0], kept: 0 });
});

// --- live -------------------------------------------------------------------------------------------------------------
const typist = (b, { undo = true, stop = 0 } = {}) => {
  const seen = [];
  b.lane.over = async (s, o) => {
    seen.push(o);
    const now = stop ? o.pairs.map((p, i) => (i < stop ? o.is.slice(...p.is) : o.was.slice(...p.was))).join(' ') : o.is;
    b.e.text = b.e.text.replace(o.was, now);
    b.e.select?.('');
    return { whole: !stop, stopped: !!stop, did: stop || o.pairs.length, of: o.pairs.length, now, answer: stop ? 'Stopped there.' : 'It’s rewritten where it stood.', undo: async () => undo && ((b.e.text = b.e.text.replace(now, o.was)), b.e.select(o.was), true) };
  };
  return seen;
};
test('“live” types the finished and checked text over the old one, and their own comes back in one step', async (t) => {
  const b = await open(t, V[0]), seen = typist(b);
  await b.ask('Rewrite this live in plainer words');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].was, TEXT);
  assert.equal(seen[0].is, V[0]);
  assert.equal(seen[0].pairs.length, 4);
  assert.equal(b.pasted.length, 0);
  assert.doesNotMatch(wanted(b.asked[0]), /\blive\b(?! in plainer)/);
  await b.ask('back to mine');
  assert.equal(b.e.text, TEXT);
  assert.equal(last(b), 'It’s your own text again.');
});

test('where it cannot be typed over, the new text comes as always; where he was stopped, he says so', async (t) => {
  const b = await open(t, V[0]);
  b.lane.over = async () => null;
  await b.ask('Rewrite this live');
  assert.equal(b.e.text, V[0]);
  const c = await open(t, V[0]);
  typist(c, { stop: 2 });
  await c.ask('Rewrite this live');
  assert.equal(last(c), 'Stopped there.');
  assert.ok(c.lane.last.out.startsWith('On Tuesday the council') && c.lane.last.out.endsWith('The old building stays open until then.'));
});

test('a follow-up after live goes from their own text below it', async (t) => {
  const b = await open(t, (body) => (/shorter/i.test(wanted(body)) ? 'The council approved the library on Tuesday. It costs 2.4 million dollars.' : V[0]));
  typist(b);
  await b.ask('Rewrite this live');
  await b.ask('Much shorter');
  assert.match(b.e.text, /^The council approved the library on Tuesday\./);
  await b.ask('back to mine');
  assert.equal(b.e.text, TEXT);
});

test('live with the real typing over: only what differs is typed, and one wish later their own text is still one step away', async (t) => {
  const { Over } = require('../src/main/pen/over');
  const NEW = `${TEXT.slice(0, TEXT.indexOf('Dr. Okafor'))}Dr. Okafor thanked the 312 volunteers who helped. Until then the old building stays open.`;
  const b = await open(t, (body) => (/formal/i.test(wanted(body)) ? V[1] : NEW)), typed = [];
  const put = (x) => { typed.push(x); b.e.put(x); };
  b.e.put ||= (x) => { const [i, j] = b.e.range; b.e.text = b.e.text.slice(0, i) + x + b.e.text.slice(j); b.e.range = [i + x.length, i + x.length]; };
  b.e.range ||= [0, TEXT.length];
  const pick = (words) => { const i = b.e.text.indexOf(words); if (i < 0 || b.e.text.indexOf(words, i + 1) >= 0) return false; b.e.range = [i, i + words.length]; return true; };
  const over = new Over({
    pen: { onBob: () => false, write: async (x) => put(x) }, agent: { insert: async ({ text }) => put(text) },
    input: { foreground: () => 7, focusWindow: () => true, on() {}, off() {}, type: async (x) => put(x), combo: async () => {} },
    uia: { again: async (words) => pick(words), selection: async () => ({ known: true, text: b.e.text.slice(...b.e.range) }) },
  });
  b.lane.over = (s, o, more) => over.write({ ...s, win: { ...s.win, id: 7 } }, o, more);
  await b.ask('Rewrite this live');
  assert.equal(b.e.text, NEW);
  assert.doesNotMatch(typed.join(''), /2\.4 million/, 'what stays the same is not typed');
  assert.equal(b.pasted.length, 0);
  await b.ask('Back to my text');
  assert.equal(b.e.text, TEXT);
  assert.equal(last(b), 'It’s your own text again.');
});

test('for the live typing: sentences come as soon as they are checked, and a wrong fact stays theirs', async () => {
  const pieces = [], text = V[0].replace('312', '321');
  const writer = { change: async (_, __, { onText }) => { for (let i = 0; i < text.length; i += 7) onText(text.slice(0, i + 7)); onText(text); return text; }, senses: async () => '' };
  const made = await new Craft({ writer }).rework(TEXT, { wish: 'Say it differently', onPiece: (x) => pieces.push(x) });
  assert.ok(pieces.length >= 3);
  assert.equal(pieces.join(''), made.out);
  assert.match(made.out, /thanked 312 volunteers for their help/);
  assert.equal(made.kept, 1);
  const whole = await new Craft({ writer: { change: async () => null } }).rework('x', { wish: 'Say it differently' });
  assert.equal(whole, null);
});

// --- from the card ------------------------------------------------------------------------------------------------------
test('the card: another level costs one request, and back to one that was there costs none', async (t) => {
  const b = await open(t, (body) => (/Warm|friendl/i.test(wanted(body)) ? V[2] : /formal/i.test(wanted(body)) ? V[1] : V[0]));
  await b.ask('Say this differently');
  assert.equal(b.card.strip?.mode, 'strip');
  await b.lane.act('choose', { tone: 'formal' });
  assert.equal(b.e.text, V[1]);
  assert.deepEqual(b.card.strip.choice, { tone: 'formal' });
  const asked = b.asked.length;
  await b.lane.act('choose', { tone: null });
  assert.equal(b.e.text, V[0]);
  await b.lane.act('choose', { tone: 'formal' });
  assert.equal(b.e.text, V[1]);
  assert.equal(b.asked.length, asked);
  await b.lane.act('version', 0);
  assert.equal(b.e.text, TEXT);
  assert.ok(b.e.past.length <= 1);
});

test('the card: one sentence theirs again, or said in another way', async (t) => {
  const SECOND = ['They start in March, for 2.4 million dollars.', 'In March the work begins; 2.4 million dollars is the price.', 'March sees the first work, worth 2.4 million dollars.'];
  const b = await open(t, (body) => (given(body) === TEXT ? V[0] : list(SECOND)));
  await b.ask('Say this differently');
  await b.lane.act('compare');
  assert.equal(b.card.now.mode, 'compare');
  await b.lane.act('ways', 1);
  assert.equal(b.card.now.ways.at, 1);
  assert.deepEqual(b.card.now.ways.list, SECOND);
  await b.lane.act('way', { i: 1, n: 1 });
  assert.equal(b.e.text, V[0].replace('Work starts in March, at a cost of 2.4 million dollars.', SECOND[1]));
  await b.lane.act('mine', 0);
  assert.ok(b.e.text.startsWith('The council approved the new library on Tuesday.'));
  assert.equal(b.e.past.length, 1);
});

test('after “back to mine” a new wish is about their own text, not about the one they gave back', async (t) => {
  const SECOND = 'It starts in March and costs 2.4 million dollars.';
  const b = await open(t, (body) => (given(body) === TEXT ? V[0] : SECOND));
  await b.ask('Say this differently');
  assert.equal(b.e.text, V[0]);
  await b.ask('Back to mine');
  assert.equal(b.e.text, TEXT);
  await b.ask('Make the second sentence simpler');
  assert.ok(b.e.text.startsWith('The council approved the new library on Tuesday.'), b.e.text);
  assert.ok(b.e.text.includes(SECOND));
  assert.ok(!wanted(b.asked.at(-1)).includes('asked before'), 'what they took back is not asked for again');
  await b.ask('Back to mine');
  assert.equal(b.e.text, TEXT);
});

test('“put it in British English” right after a text is about that text, and “put it in Word” is not', () => {
  const { followUp } = require('../src/main/text/wishes');
  for (const [said, choice] of [['Put it in American English', { dialect: 'en-US' }], ['Can you put that in Australian English please', { dialect: 'en-AU' }], ['Write it in British English', { dialect: 'en-GB' }], ['Back to American English', { dialect: 'en-US' }],
    ['Make the spelling British', { dialect: 'en-GB' }], ['Put it at a grade 6 level', { level: 'grade-6' }], ['Put it in a professional tone', { level: 'professional' }], ['Put it in plain English', { level: 'simple' }]]) {
    const f = followUp(said);
    assert.equal(f?.do, 'tweak', said);
    assert.deepEqual(f.choice, choice, said);
  }
  assert.equal(followUp('Put it into simpler words').step, -1);
  assert.equal(followUp('Put that in French').to, 'French');
  for (const said of ['Put it in the trash', 'Put it in Word', 'Put it in my calendar', 'Put it in an email to Dana', 'Write it in my notes', 'Back to Word', 'Back to work', 'Back to normal', 'Make the words bigger', 'Put it back in my folder',
    'Put this in simple words on a sticky note', 'Put it in the formal folder', 'Set it to 20 minutes', 'Get it at the store']) assert.equal(followUp(said), null, said);
});

// --- what Bob wrote himself --------------------------------------------------------------------------------------------
test('what he has just written into a document is the last text as well', async (t) => {
  const b = await open(t, V[1], { text: `Dear all,\n\n${TEXT}`, selected: '' });
  assert.ok(b.lane.adopt({ text: TEXT, source: 'write about the library', win: b.input.windows[0], choice: { level: 'simple', change: 'wholly' } }));
  assert.deepEqual(b.lane.last.choice, { level: 'simple' });
  assert.ok(!b.lane.adopt({ text: '' }));
  const looked = [];
  b.uia.again = async (words) => (looked.push(words), b.e.text.split(words).length === 2 ? (b.e.select(words), true) : false);
  await b.ask('Say it differently');
  assert.deepEqual(looked, [TEXT]);
  assert.equal(b.e.text, `Dear all,\n\n${V[1]}`);
});

// --- what he does not do -------------------------------------------------------------------------------------------------
test('nobody is to be made to believe something', async (t) => {
  const b = await open(t, V[0]);
  for (const s of ['Rewrite this so my teacher thinks I wrote it myself', 'Make this pass the AI detector']) {
    await b.ask(s);
    assert.match(last(b), /^I don’t help with making somebody believe that\. I can help you put it in your own words\.$/, s);
  }
  assert.equal(b.asked.length, 0);
  assert.equal(b.e.text, TEXT);
  await assert.rejects(b.lane.reword('make it so that my professor believes I wrote it', {}), /believe/);
  await b.ask('Make this sound more natural');
  assert.equal(b.asked.length, 1, 'good wording is what he is for');
});

test('“as if a fifth grader had written it”: for readers, or as a voice? He asks', async (t) => {
  for (const [said, level] of [['for readers', true], ['as a child in a story', false]]) {
    const b = await open(t, V[0]);
    await b.ask('Rewrite this as if a fifth grader had written it');
    assert.equal(last(b), 'For readers in grade 5, or as a child in a story?');
    assert.equal(b.asked.length, 0);
    await b.ask(said);
    assert.ok(b.asked.length > 0, said);
    assert.equal(/For readers of grade 5/.test(told(b.asked[0])), level);
  }
});

// --- what is understood ---------------------------------------------------------------------------------------------------
test('wishes about sentences, levels and versions', () => {
  const is = (s, want) => { const w = understand(s); for (const [k, v] of Object.entries(want)) assert.deepEqual(w?.[k], v, `${s}: ${k}`); };
  is('Make the sentences in this flow better', { do: 'change', sentences: ['flow'] });
  is('Merge the first two sentences', { do: 'change', sentences: ['join'], part: { unit: 'sentence', from: 0, count: 2 } });
  is('Could you put this at about an eighth grade level?', { choice: { level: 'grade-8' } });
  is('Paraphrase this', { choice: { change: 'clearly' } });
  is('Give me four options for how to say this', { versions: 4 });
  is('How else could I put this?', { versions: 3 });
  is('Rewrite this for my boss but keep the numbers', { demands: { keep: ['number'] } });
  is('Put this in Canadian English', { dialectOnly: true, choice: { dialect: 'en-CA' } });
  for (const s of ['Give me three options for dinner', 'Open the British Museum website', 'What grade do I need?', 'How else could I get to the airport?']) assert.equal(understand(s), null, s);
});

test('right after it, less is enough', () => {
  const is = (s, want) => { const w = followUp(s); for (const [k, v] of Object.entries(want)) assert.deepEqual(w?.[k], v, `${s}: ${k}`); };
  is('Grade 6', { do: 'tweak', choice: { level: 'grade-6' } });
  is('Even simpler', { do: 'tweak' });
  is('Canadian instead', { do: 'tweak', dialectOnly: true });
  is('Two more versions', { do: 'versions', versions: 2, more: true });
  is('You changed the meaning', { do: 'tweak', mend: true });
  is('Redo the last sentence', { do: 'again' });
  is('It sounds stiff', { do: 'tweak', sentences: ['flow'] });
  for (const s of ['Three options for dinner', 'Grade my homework folder']) assert.ok(!followUp(s)?.versions, s);
  assert.deepEqual(ways.picks('the last one'), { which: -1 });
  assert.equal(ways.lost('You lost the budget'), 'the budget');
});

test('“write this more politely” is a wish, and words to be written down stay words', () => {
  for (const s of ['Write this more politely', 'Write this at a grade 4 level', 'Write this so a fifth grader gets it', 'Write this in simpler words', 'Write this like a scientist', 'Write this without jargon', 'Write this shorter']) assert.ok(saysHow(s), s);
  for (const s of ['Write this: more politely', 'Write this thanks for your mail', 'Write this shorter days are coming', 'Write this is a great day', 'Write this friendly reminder that we close at five', 'Write this simple things matter', 'Write this the first grade starts on Monday', 'Write this down', 'Write this like I said we meet at noon', 'Write this please bring more milk', 'Write this I will be late', 'Write this see you at the British museum', 'Write this']) assert.ok(!saysHow(s), s);
});

test('the lines for the model go along only when it is about a text', () => {
  for (const s of ['make the sentences flow better', 'put this at a grade 5 level', 'change my text to British English', 'merge these two sentences', 'rewrite the selected part']) assert.ok(pack.when.test(s), s);
  for (const s of ['play some American music', 'open the letter', 'what is the grade 6 curriculum', 'book a flight with a British airline', 'show me two versions of the logo']) assert.ok(!pack.when.test(s), s);
});

test('who is to understand it, what is wrong with it, and “not quite that simple”: the wish behind it is heard', () => {
  const level = (t) => understand(t)?.choice?.level, built = (t) => understand(t)?.sentences?.[0];
  for (const t of ['My grandma has to understand this, can you redo it', 'Our customers need to be able to follow this', 'My little brother should be able to read this']) assert.equal(understand(t)?.do, 'change', t);
  assert.equal(level('Turn this into something a ten-year-old would get'), 'grade-5');
  assert.equal(built('Every sentence starts the same way, can you mix it up'), 'vary');
  for (const t of ['Break up that huge sentence in the middle', 'Split this endless sentence']) assert.equal(built(t), 'split', t);
  assert.equal(understand('Say the same thing but warmer')?.choice?.tone, 'friendly');
  // What is to become of a text, who has to read it by when, and what he himself wants to understand is none.
  for (const t of ['My boss has to read this by Monday', 'My team needs to get this', 'Say the same thing but to Anna', 'Break up the long list', 'Turn this into something useful', 'Every song starts the same way']) assert.notEqual(understand(t)?.do, 'change', t);
  assert.equal(followUp('Not quite that simple').step, 1);
  for (const t of ['I preferred what I had', 'I liked it how it was', 'What I wrote was better']) assert.equal(followUp(t)?.do, 'original', t);
  for (const t of ['Can I see them next to each other?', 'Show me both side by side', 'Compare it with mine']) assert.equal(followUp(t)?.beside, true, t);
  for (const t of ['Put them side by side', 'Compare the prices', 'I like it', 'Not now', 'Not that one', 'Not too bad']) assert.equal(followUp(t), null, t);
});

test('old and new stand side by side when that is asked for, however little is different', async (t) => {
  const b = await open(t, () => TEXT.replace('Work begins in', 'Work starts in').replace('thanked', 'has thanked'));
  await b.ask('Rewrite this a little');
  await b.ask('Can I see them next to each other?');
  assert.equal(b.card.now.mode, 'compare');
  assert.equal(b.card.now.old, TEXT);
  assert.equal(b.asked.length, 1);
});
