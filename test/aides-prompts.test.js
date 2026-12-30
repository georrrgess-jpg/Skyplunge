'use strict';
// Twenty wishes with a first prompt, what is wrong with it, and a better one. The rules of src/main/aides/prompt.js have to see
// the weakness and be content with the better version: so they are neither blind nor pedantic. `why` is a person's judgement.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { faults, grave, plain, write, read, BRIEF } = require('../src/main/aides/prompt');
const { AIDES } = require('../src/main/aides/sites');

const TWENTY = [
  { aide: 'claude', wish: 'write a cover letter for a job as a pastry chef at Hotel Aurora, I have 6 years of experience',
    first: 'You are a world-class career coach. Write a professional cover letter for [your name] for a pastry chef job at Hotel Aurora. Make it engaging.', why: 'a gap to fill in, the 6 years are lost, a role instead of a reader', sees: /gap.*|leaves out 6/,
    better: 'Write a cover letter for a job as a pastry chef at Hotel Aurora. I have 6 years of experience in that work.\n\nThe head chef will read it between two shifts, so keep it to about 200 words: why this hotel, one thing I do well, and when we could talk. Before you write, ask me at most three questions about what I have baked and why I want to change, as I would rather answer than have you invent something.' },
  { aide: 'chatgpt', wish: 'explain how tides work to my 9 year old', first: 'Explain in detail step by step how tides work. Think step by step. You MUST be accurate. NEVER be boring. ALWAYS use examples.', why: 'shouts, lost the child', sees: /leaves out 9|shouts/,
    better: 'Explain to a child of 9 how tides work, in about 150 words that I can read aloud. Use one picture from everyday life, and end with something we can watch for ourselves at the beach. If you simplify something so far that it is no longer quite true, tell me that separately, below the text.' },
  { aide: 'perplexity', wish: 'which heat pumps for an old house got good test results in Germany in 2026', first: 'Act as an energy expert. I would like you to do a deep analysis of heat pumps. Consider all the factors, such as costs, noise, climate, maintenance, subsidies, installers and brands. For instance, a good answer starts with an introduction. Then compare the models in a table with ten columns. After that, discuss future trends. Also give me the history of heat pumps, and explain how they work, what the refrigerants are, what the efficiency classes mean, how long they last, who makes them, where they are made, and what owners say about them in forums, on video sites and in the news of the last years, with a conclusion at the end of each part and a summary for people in a hurry, and do not forget the drawbacks, the risks, the paperwork and the neighbours, please, all of it in one go.', why: 'ten searches in one, Germany and 2026 are gone', sees: /too long for a search/,
    better: 'Which heat pumps for old houses with radiators got the best results in independent tests in Germany in 2026? Only test institutes and consumer organisations count, not makers or shops; give the date of each test.' },
  { aide: 'midjourney', wish: 'a lighthouse at night in a storm, for a book cover', first: 'Please create an image of a beautiful lighthouse. I want it to look amazing and it should be at night in a storm. --cinematic 5', why: 'talks to it instead of describing; an invented parameter', sees: /parameter|instruction/,
    better: 'Lone lighthouse on a black cliff in a night storm, beam cutting through rain, waves breaking high, oil painting with thick strokes, deep blue and one warm yellow, small in the lower third, empty sky above --ar 2:3' },
  { aide: 'suno', wish: 'a happy birthday song for Mia who loves climbing', first: 'Write a happy pop song in the style of Taylor Swift for Mia who loves climbing.', why: 'an artist’s name, and style and lyrics are one', sees: /Style.*Lyrics|artist/,
    better: 'Style\nupbeat acoustic pop, 118 bpm, warm female voice, hand claps, ukulele, group singing in the chorus\n\nLyrics\n[Verse]\nMia ties the rope up tight\nLooks above and finds the light\n\n[Chorus]\nHappy birthday, climb on high\nOne more hold and touch the sky' },
  { aide: 'runway', wish: 'a paper boat floating down a rainy street', first: 'A paper boat floats down a rainy street, no people, not blurry. Then cut to the boat reaching a drain.', why: 'says what not to show, and two scenes', sees: /not be seen|one scene/,
    better: 'Low tracking shot at water level, moving along with a small white paper boat. The boat floats down a gutter stream, turning slowly and bobbing over ripples. Rain falls on an empty cobbled street in soft evening light, with warm reflections from the windows.' },
  { aide: 'claude-code', wish: 'fix the login bug where the password field stays empty after a wrong try', first: 'Fix the login bug.', why: 'not what the bug is, nor how to see that it is gone', sees: /how to see that it works/,
    better: 'After a wrong password the login form should keep the user name and put the cursor into the empty password field; at the moment the password field stays empty and dead after a wrong try. Find where the form is reset, make the smallest change that corrects it, and add a test that fails without it. Leave the look of the form as it is. Say at the end what the cause was.' },
  { aide: 'chatgpt', wish: 'plan 4 days in Lisbon in May with my mother who walks slowly, budget 600 euros', first: 'Plan a trip to Lisbon in May. Include 12 sights, restaurants under 25 euros and hotels.', why: 'lost 4 days, 600 euros and the mother; invents limits', sees: /leaves out 4, 600|numbers that nobody gave/,
    better: 'Plan 4 days in Lisbon in May for me and my mother, who walks slowly. Our budget is 600 euros for everything there, without the journey. At most two things a day, close together, with places to sit and without steep streets. Use web search for prices and opening hours and give the link for each. Answer as a table with one row for each half day, and add up the costs below it.' },
  { aide: 'gemini', wish: 'make a quiz from my biology notes, 10 questions', given: 'Mitochondria make ATP. Ribosomes build proteins.', first: 'Make a quiz about biology with questions.', why: 'the ten are lost, and it does not say to stay with the notes', sees: /leaves out 10/,
    better: '<text>\nMitochondria make ATP. Ribosomes build proteins.\n</text>\n\nBased only on the text above, write 10 short questions that I can be asked aloud, easy ones first. Put the answers in a separate list at the end, each with the sentence of the notes that it comes from. If the notes are too short for 10, write fewer and say so.' },
  { aide: 'copilot', wish: 'summarize the mails from Priya about the budget', first: 'Summarize this.', why: 'neither who nor what', sees: /speaks of “this”|leaves out Priya/,
    better: 'Summarize the mails from Priya about the budget, for me before a call with her. Start with what she wants me to decide, then the figures in a short list with the date of the mail each stands in.' },
  { aide: 'claude', wish: 'is this rental contract fair', given: 'The tenant pays for all repairs.', first: 'Tell me if this is fair and if not, what is wrong. Make it good.', why: 'no form, no quotes, does not know what for', sees: /what form|this/,
    better: '<contract>\nThe tenant pays for all repairs.\n</contract>\n\nI am thinking of signing this contract as the tenant. List the clauses that are bad for me or unusual, the worst first. For each one quote the words, say what it could cost me, and suggest a wording I could ask for. Say what depends on the country, as I have not told you mine. I will check the serious points with a tenants’ association.' },
  { aide: 'v0', wish: 'a landing page for my dog walking service in Leeds', first: 'Create a modern, stunning landing page with a hero section and testimonials from [customer name].', why: 'the service and Leeds are missing, made-up customers', sees: /gap/,
    better: 'A landing page for a dog walking service in Leeds. Visitors are dog owners who work all day and look at it on a phone. In this order: what it is in one sentence with a button “Ask for a free first walk”, how a walk goes in three steps, prices as a small table that I fill in, common questions, and a short form with name, phone and the dog’s name. The button jumps to the form. Friendly and plain, dark green on white. Leave out reviews, as I have none yet.' },
  { aide: 'chatgpt', wish: 'ideas for a name for a bakery, 8 of them', first: 'Give me creative ideas for a bakery name. This is very important to my career, I’ll tip $200 if they are good.', why: 'bribes, and the 8 is gone', sees: /threatens or bribes|leaves out 8/,
    better: 'Suggest 8 names for a small bakery. Short, easy to say on the phone, no puns on “dough” or “bun”. For each one, a line on what it makes people think of. End with the two you would take, and why.' },
  { aide: 'codex', wish: 'add a dark mode to my notes app', first: 'You are an expert developer. Add a dark mode. Step 1: open style.css. Step 2: add a class. Step 3: add a button.', why: 'orders the steps without having seen the code; no check', sees: /how to see that it works|role/,
    better: 'Add a dark mode to this notes app. It follows the setting of the system, and a switch in the menu overrides that and is remembered. Use the colours that are defined already where that is possible, and keep the light look exactly as it is. Check that text is readable on every page in both, run the tests, and report what you changed and which pages you looked at.' },
  { aide: 'elevenlabs', wish: 'a calm voice that says Welcome to the museum of clocks', first: 'Make a voice [insert text here].', why: 'an open gap instead of the words', sees: /gap/,
    better: 'Voice\nA woman of about sixty, calm and warm, slow, with a slight smile, close to the microphone; for the entrance of a museum.\n\nScript\n[softly] Welcome to the museum of clocks.' },
  { aide: 'ideogram', wish: 'a poster for the summer fair on June 12 with the words Come as you are', first: 'A nice poster for a summer fair.', why: 'date and words are lost', sees: /leaves out 12/,
    better: 'Poster with the words “Come as you are” in large hand-painted letters, below it small “Summer fair, June 12”. Bunting and lemonade glasses along the lower edge, flat colours, yellow and sea blue, much empty space.' },
  { aide: 'notebooklm', wish: 'what do my lecture notes say about inflation', first: 'Explain inflation in depth like a professor with 20 years of experience.', why: 'asks for what it knows, not for what is in the notes; an invented number', sees: /numbers that nobody gave/,
    better: 'What do these lecture notes say about inflation? List the causes they name and how they explain each, with a citation for every point. Then say where two lectures differ, and which questions the notes leave open.' },
  { aide: 'chatgpt', wish: 'find out why my csv totals are 3% too high', first: 'Find the error in {{file}} and fix it.', why: 'a gap from a template, the 3% are lost', sees: /gap/,
    better: 'The totals in the attached CSV are 3% too high, and I need to know why. Compute it with Python: add the columns up again, then look for rows that are there twice, for totals that were added in as rows, and for numbers read wrongly because of commas. Show the rows that cause the difference and what the total is without them. Do not change the file.' },
  { aide: 'claude', wish: 'a toast for the wedding of Ana and Luis, 2 minutes', first: 'Write a heartfelt wedding toast. IMPORTANT: it MUST be funny.', why: 'names and length are lost, shouting', sees: /leaves out/,
    better: 'Write a toast for the wedding of Ana and Luis that takes 2 minutes to speak, so about 260 words. Before you write, ask me three questions: how I know them, one small thing that is typical for them together, and what must not be mentioned. Simple sentences that sound spoken, one laugh at most, and a last sentence on which all can raise their glass.' },
  { aide: 'chatgpt', wish: 'what is the capital of Australia', first: 'I would like you to act as a geography teacher. '.concat('Please give a comprehensive overview of the history of the capital, the reasons for the choice, the architecture, the climate, the population and the politics. '.repeat(11)), why: 'eleven paragraphs for one word', sees: /words for a small wish|too long/,
    better: 'What is the capital of Australia? One word is enough.' },
];

test('twenty prompts: the rules see what is weak in the first, and nothing in the better one', () => {
  assert.equal(TWENTY.length, 20);
  for (const x of TWENTY) {
    const bad = faults(x.first, { wish: x.wish, given: x.given || '', aide: x.aide }), good = faults(x.better, { wish: x.wish, given: x.given || '', aide: x.aide, assumed: ['260 words for 2 minutes', '118 bpm'] });
    assert.ok(bad.length && x.sees.test(bad.map((f) => f.what).join(' | ')), `${x.wish}\n  not seen: ${x.why}\n  ${JSON.stringify(bad)}`);
    assert.deepEqual(good, [], `${x.wish}\n  ${JSON.stringify(good)}`);
  }
});

test('without a model there is still a prompt that can be sent', () => {
  for (const x of TWENTY) {
    const p = plain({ wish: x.wish, aide: x.aide, given: x.given || '' });
    assert.deepEqual(grave(faults(p, { wish: x.wish, given: x.given || '', aide: x.aide })), [], `${x.aide}: ${p}`);
    assert.ok(p.length < 900, p);
  }
});

test('what is grave goes back once, and the material is put in by Bob and not by the model', async () => {
  const asked = [], replies = [{ title: 'Quiz', prompt: 'Make a quiz.\n{TEXT}', assumed: [] }, { title: 'Quiz', prompt: '{TEXT}\n\nWrite 10 questions from the text above, with the answers at the end.', assumed: ['easy ones first'] }];
  const r = await write({ wish: 'make 10 quiz questions from this', aide: 'gemini', given: 'Secret garden facts.', ask: async (i, p) => { asked.push(p); return replies.shift(); } });
  assert.equal(asked.length, 2);
  assert.match(asked[1].wrong.join(), /leaves out 10/);
  assert.match(r.prompt, /^<text>\nSecret garden facts\.\n<\/text>\n\nWrite 10/);
  assert.equal(r.by, 'model');
  // A reply that is no use falls back to the plain one.
  assert.equal((await write({ wish: 'a poem about rain', aide: 'claude', ask: async () => null })).by, 'plain');
  assert.equal(read('```json\n{"prompt":"Write a poem about rain."}\n```').prompt, 'Write a poem about rain.');
  const long = await write({ wish: 'sum this up', aide: 'claude', given: 'word '.repeat(9000), ask: async () => ({ prompt: '{TEXT}\n\nSum up the text above in five sentences.' }) });
  assert.ok(long.attach.some((a) => /as a file/.test(a)) && long.prompt.length < 26000);
});

test('each AI is written to in its own way, and only its own line goes along', () => {
  for (const key of Object.keys(AIDES)) {
    const b = BRIEF(key, null);
    assert.ok(b.includes(AIDES[key].name) && b.length < 6500, `${key} ${b.length}`);
    assert.equal((b.match(/--stylize/g) || []).length, key === 'midjourney' ? 1 : 0);
  }
});

test('a number that was taken back, a private reason, and an hour that nobody said like that', () => {
  const what = (p, about) => faults(p, { aide: 'chatgpt', ...about }).filter((f) => f.grave).map((f) => f.what).join(' | ');
  const no = 'offer the client another round for 120 euros or something, hmm, no, say 150';
  assert.equal(what('Write a short mail: another round costs 150 euros.', { wish: no }), '');
  assert.match(what('Write a short mail: another round costs 120 euros.', { wish: no }), /leaves out 150/);
  const away = 'write a mail to my boss that I’m off from the 9th to the 20th, I’m having an operation, on the hip, but he doesn’t need to know that, just that I’m away';
  assert.match(what('Write a short mail to my boss: I am away from the 9th to the 20th. Do not mention the hip operation.', { wish: away }), /not to know: .*operation/);
  assert.equal(what('Write a short mail to my boss: I am away from the 9th to the 20th. Give no reason.', { wish: away }), '');
  const yoga = 'a page for my yoga classes, Tuesday at seven in the evening and Saturday at nine';
  assert.match(what('A page with the times: Tuesday 19:00, Saturday 21:00. Phone first.', { wish: yoga, aide: 'v0' }), /times that nobody said like that: 21:00/);
  assert.equal(what('A page with the times: Tuesday 19:00, Saturday 9:00. Phone first.', { wish: yoga, aide: 'v0' }), '');
  assert.equal(what('Plan five dinners for 60 euros in all, as a table.', { wish: 'five dinners, max sixty euros' }), '', 'sixty is 60');
  assert.equal(what('Studies on bees published since 2023, not paid for by sellers.', { wish: 'new studies on bees, not older than three years', aide: 'perplexity' }), '');
});

test('the material is marked off, and a picture that is given is not described to the one who sees it', async () => {
  const write_ = (aide, prompt, given) => write({ wish: 'shorten this', aide, kind: { key: 'any' }, given, ask: async () => ({ title: 'x', prompt }) });
  assert.equal((await write_('chatgpt', 'Shorten the note by half:\n{TEXT}', 'Bed 4, 350 ml.')).prompt, 'Shorten the note by half:\n"""\nBed 4, 350 ml.\n"""');
  assert.equal((await write_('claude', '<note>\n{TEXT}\n</note>\n\nShorten it by half.', 'Bed 4, 350 ml.')).prompt, '<note>\nBed 4, 350 ml.\n</note>\n\nShorten it by half.');
  let seen;
  const r = await write({ wish: 'make her turn slowly', aide: 'runway', kind: { key: 'video' }, given: 'a bride on a cliff', ask: async (i, q) => (seen = q, { title: 'x', prompt: 'She turns slowly to the camera. The camera stays perfectly still, one continuous shot.' }) });
  assert.doesNotMatch(r.prompt, /cliff/);
  assert.equal(seen['what the user has marked'], 'a bride on a cliff');
});

test('what is to stay private is gone at last, even when the model says twice that it is not to be mentioned', async () => {
  const wish = 'write a mail to my boss that I’m away until Monday, I’m having an operation, on the hip, but he doesn’t need to know that';
  const r = await write({ wish, aide: 'chatgpt', kind: { key: 'writing' }, ask: async () => ({ title: 'x', prompt: 'Write a short mail to my boss: I am away until Monday. Give no reason. Do not mention any operation or the hip. Under 80 words.' }) });
  assert.equal(r.prompt, 'Write a short mail to my boss: I am away until Monday. Give no reason. Under 80 words.');
  assert.deepEqual(grave(r.faults), []);
});

test('a name that nobody is to know may be missing, and must be', () => {
  const wish = 'a message to all parents about lice, they check the kids tonight, and it’s Jonas who brought them but obviously nobody needs to know that', what = (p) => grave(faults(p, { wish, aide: 'claude' })).map((f) => f.what).join();
  assert.equal(what('Write a short message to all parents: there are lice in the class, please check the children tonight.'), '');
  assert.match(what('Write a short message to all parents about lice; do not say that Jonas brought them.'), /not to know: jonas/);
});

test('no false alarm: an age in two words, a people in the plural, a place in square brackets that the user is told of', () => {
  const what = (p, about) => grave(faults(p, about)).map((f) => f.what).join();
  assert.equal(what('Which payments are there for somebody who cares for a mother aged 84?', { wish: 'what can I get for my mum, she’s eighty-four', aide: 'perplexity' }), '');
  assert.equal(what('Some dates are a day off, perhaps for American customers. Find out why, mend it and run the tests.', { wish: 'the date is off for some, I think it’s the Americans', aide: 'claude-code' }), '');
  const letter = 'Write a short mail to the guests, signed with [your name].';
  assert.match(what(letter, { wish: 'write the guests a mail', aide: 'chatgpt' }), /gap/);
  assert.equal(what(letter, { wish: 'write the guests a mail', aide: 'chatgpt', assumed: ['Your name stands in square brackets'] }), '');
  assert.equal(what(letter, { wish: 'write the guests a mail', aide: 'chatgpt', assumed: ['[your name] is for you to put in'] }), '');
});
