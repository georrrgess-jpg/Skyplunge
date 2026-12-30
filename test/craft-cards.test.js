'use strict';
// Decks for Anki and Quizlet: what is a wish for one, how the source is read, what is in the files, and what is measured.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const tool = require('../src/main/craft/tools/cards');
const { read, html, clozeHtml, plain, blanks } = require('../src/main/craft/cards/deck');
const { write, txt, quizlet, inside, idsOf, KINDS } = require('../src/main/craft/cards/package');
const connect = require('../src/main/craft/cards/connect');
const { measure, asked } = require('../src/main/critic/measures/cards');
const critic = require('../src/main/critic');
const { make } = require('../src/main/craft/maker');
const { Craft } = require('../src/main/craft');
const { Shelf } = require('../src/main/craft/shelf');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-cards-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const JOBS = path.join(__dirname, 'jobs', 'cards'), NOTES = (n) => { try { return fs.readFileSync(path.join(JOBS, `${n}.notes.txt`), 'utf8'); } catch { return ''; } };
const job = (name) => { const raw = fs.readFileSync(path.join(JOBS, `${name}.txt`), 'utf8'); return { wish: /^wish: (.*)/.exec(raw)[1], reply: raw.replace(/^.*\n/, ''), notes: NOTES(name === 'poor' ? 'respiration' : name) }; };
const sourceOf = (name) => /```\n([\s\S]*?)\n```/.exec(job(name).reply)[1];

const FOR = `make anki cards about the french revolution
Make me an Anki deck on organic chemistry
create 30 Anki flashcards from my lecture 3 notes
make flashcards for Anki about photosynthesis
make flashcards about photosynthesis for Anki
turn my lecture notes into Anki cards
turn this pdf into an anki deck
convert chapter two into Anki cards
can you make me a Quizlet set about the American Civil War
Can you please create a quizlet set for my Spanish vocabulary
I need an Anki deck for my anatomy exam
I want anki cards on the Krebs cycle
I'd like a Quizlet set with 20 German verbs
give me 25 Anki cards about Newton's laws
generate Anki cloze cards from lecture5.pdf
make cloze deletions for Anki from my biology notes
write an apkg file with cards about world capitals
make an .apkg with 40 cards about pharmacology
export my biology flashcards as an apkg
create a deck I can import into Anki about linear algebra
make a study set for Quizlet on macroeconomics
prepare an Anki deck covering chapters 1 to 3 of my textbook notes
hey bob make some anki cards out of this
please make Anki cards from the slides I just downloaded
could you generate a set of flashcards for Quizlet about cell biology
build me an Anki deck of the 50 most common French words
make Anki flashcards for my history test
turn "lecture 4.pptx" into anki flashcards
turn chapter 5 into Anki
Bob, make me Anki cards about the bones of the hand please
make a small Anki deck about Python list methods
make a Japanese vocabulary deck for Anki
create Anki-ready flashcards on contract law
make anki cards with cloze deletions about the heart
summarize my notes into Anki cards
do anki cards for the periodic table
some anki cards about mitosis please
an Anki deck about Roman emperors
20 anki cards about the solar system
draft Anki cards from my notes on thermodynamics
help me make an anki deck for the bar exam
let's make Anki cards about music theory
we need a Quizlet set for the vocabulary of unit 4
turn my highlights into Anki flashcards
put together a Quizlet set on the Cold War
make Anki cards that explain recursion
make reversed anki cards for these Italian words
extract the definitions from my notes into Anki cards
get me an Anki deck on statistics formulas
make anki cards from "Lecture 3.pdf"
create anki decks for each chapter of my notes
make an Anki deck called Pharmacology about antibiotics
ok now make Anki cards about enzymes
I would like you to make Anki cards from my psychology notes
make Quizlet flashcards for chapter 7
generate flashcards in Anki format about glaciers
write me 15 Anki cards on supply and demand
transform my vocabulary list into an Anki deck
make an advanced Anki deck about eigenvalues
create flash cards for anki about the Weimar Republic
i would like to have anki cards about Kant
make Anki cards from my notes but only the definitions
I need you to make anki cards for tomorrow's exam
can you do me an Anki deck of the capitals of Europe
Bob make me Quizlet cards from chapter 2 of bio.pdf
please turn everything in week 3 notes into anki cards
would you create Anki flash cards for the US presidents
create an Anki deck with subdecks for my chemistry course
make me flash cards that I can import into Quizlet on verbs
give me an anki deck about bones
make a deck for Anki out of my lecture
anki cards on the cranial nerves please
convert my study notes to Anki
Make a couple of Anki cards on inertia
produce a .apkg from my notes
I want to learn the periodic table, make me Anki cards for it
make German Anki cards for me about verbs
make me a set of anki cards on finance
make a really good Anki deck about the immune system
from my lecture 2 notes, make Anki cards
read chapter 3 of bio.pdf and make Anki cards
make 15 basic and 10 cloze Anki cards on glycolysis
turn these notes into flashcards for Anki
make a vocab list for Quizlet about food
build a big Anki deck out of my slides
make cards for Anki about Rome
could you please make a few Anki cards on Ohm's law
get me some Quizlet cards about fish`.split('\n');
const AGAINST = `make flashcards about photosynthesis
quiz me
quiz me on my biology notes
make me some cards from my notes
open Anki
start Anki please
what is Anki
what is an Anki deck
how do I sync Anki
how do I make Anki cards
how can I make good Anki cards from a PDF
study my Anki cards now
fill in the flashcards on Quizlet
is Anki better than Quizlet
which is better for vocabulary, Anki or Quizlet cards
show me my Anki decks
close Anki
install Anki
download an Anki deck for medical school
find a Quizlet set about the Civil War
search Quizlet for French flashcards
make an account on Quizlet
create a Quizlet account
make the Anki window bigger
make Anki bigger
make Anki full screen
remind me to make Anki cards tonight
remind me to do my Anki cards
delete my Anki deck about chemistry
rename my Anki deck
don't make Anki cards
stop making Anki cards
tell me about Anki cards
explain how Anki decks work
I made Anki cards yesterday
I love Anki cards
review my Anki cards with me
go through my Anki deck
write an essay about Anki and spaced repetition
make a video about Anki cards
make a poster about Quizlet
write a program that makes Anki decks
make a presentation about Anki decks for my class
make a shortcut for Anki
create a folder for my Anki decks
do I have Anki cards about biology
are my Anki decks synced
has my Anki deck been saved
put them into Anki
put these into Anki
turn them into Anki cards
turn my Anki deck into a PDF
convert my Anki cards to a summary
make a website like Quizlet
play the Quizlet match game
import the deck into Anki
add a card to my open Anki deck
log in to Quizlet
make a template for Anki cards
make cards for my business
make sure Anki is closed
make Anki the default app for apkg files
write down that I need to do my Anki cards
make a list of the best Anki decks
I need Anki
I need to do my Anki cards
I want to study my Anki deck
get me Anki
give me the link to Quizlet
I need help with my Anki deck
make a copy of my Anki deck
do my Anki cards
do the Anki cards
make time for Anki cards every day
make Anki start with Windows
let's do my Quizlet set
make my Anki cards look nicer
make a budget for Anki decks
save my Anki deck
generate a report on my Anki cards
make a summary of the Anki manual
I want to learn how Anki decks work
make notes about how Anki works
change the Anki deck options
change my Anki settings
make room for Anki on my screen
make a list of my Quizlet sets
get my Anki decks from the backup
turn off Anki
put Anki on the left
do you know Anki decks
make a song about Anki cards
create a calendar entry for Anki reviews
I need the Anki cards from yesterday
save this page to Anki
export my Anki deck
export my Anki deck as text
make coffee and then Anki
give me an update on Anki
I want an Anki sticker
write a review of Quizlet
make a comparison of Anki and Quizlet cards
I need to pay for Quizlet
give me the Quizlet password`.split('\n');

test('wishes that are for this tool, and others that are not', () => {
  assert.ok(FOR.length >= 60 && AGAINST.length >= 90);
  assert.deepEqual(FOR.filter((t) => !tool.wants(t)), []);
  assert.deepEqual(AGAINST.filter((t) => tool.wants(t)), []);
});

test('what is said next is about the deck, or it is not', () => {
  for (const t of ['add five more on enzymes', 'make them shorter', 'turn it into cloze', 'add the cards about chapter 2', 'add ten more', 'make it harder', 'remove the card about cyanide', 'give me more on the Krebs cycle', 'translate them into German', 'change the tags to exam2', 'make the answers shorter', 'add examples to the cards', 'simplify them', 'split it into subdecks', 'take out the duplicates', 'make them both ways', 'make the questions harder']) assert.ok(tool.follows(t), t);
  for (const t of ['make it louder', 'make the window bigger', 'make it bigger', 'add milk to my shopping list', 'turn it up', 'turn it off', 'add a task to call Anna', 'make a beat', 'take a screenshot', 'remove the picture', 'make it darker', 'try again', 'put it on the left', 'add more bass', 'what is an enzyme', 'open it', 'make another essay about cards']) assert.ok(!tool.follows(t), t);
});

test('the source is read strictly, and an error says how to mend it', () => {
  const r = read('deck: Bio::Cells\ntags: bio, cell\n\nQ: What is ATP?\nA: A molecule\nthat carries energy\nE: x\nS: page 2\nboth: yes\n\nC: The {{c1::nucleus::part}} holds DNA.\n# remark\n\ndeck: Bio::Other\nQ: One?\nA: Yes\nQ: Two?\nA: No');
  assert.deepEqual([r.errors, r.decks, r.cards.length], [[], ['Bio::Cells', 'Bio::Other'], 4]);
  assert.deepEqual({ ...r.cards[0], line: 0 }, { kind: 'both', deck: 'Bio::Cells', tags: ['bio', 'cell'], q: 'What is ATP?', a: 'A molecule\nthat carries energy', e: 'x', s: 'page 2', line: 0 });
  assert.deepEqual(read('deck: A\nQ: Formula?\nA: \\[ x\n\n= 1 \\]\n\nQ: b\nA: c').cards.map((c) => c.a), ['\\[ x\n= 1 \\]', 'c']);
  for (const [src, re] of [
    ['', /no cards/], ['Q: a\nA: b', /no deck/], ['deck: A\nQ: a', /no answer/], ['deck: A\nC: nothing here', /needs a gap/], ['deck: A\nC: a {{c2::b}}', /numbered from c1/], ['deck: A\nC: a {{c1::b}', /not closed/],
    ['deck: A\nC: a {{c1:b}} {{c1::x}}', /\{\{c1::word/], ['deck: A\nhello\nQ: a\nA: b', /Line 2.*belongs to no card/], ['deck: A\nA: b', /stands below a question/], ['deck: A\nQ: $x^2$\nA: b', /not between \$/], ['deck: A\nQ: \\(x\nA: b', /not closed/],
    ['deck: A\nQ: <img src=x onerror=alert(1)>\nA: b', /no pictures/], ['deck: A\nQ: [sound:a.mp3]\nA: b', /sounds/], ['deck: A\nQ: a {{c1::b}}\nA: c', /belong into a C/], [`deck: A\nQ: a\nA: ${'b '.repeat(2000)}`, /one fact/],
  ]) assert.match(tool.check(src, {}).join('\n'), re, src.slice(0, 40));
  assert.deepEqual(tool.check('deck: A\nQ: It costs $5 or $10?\nA: b', {}), []);
  assert.match(tool.check('deck: A\nQ: a\nA: b\nS: page 3', { ready: { from: 'general' } }).join(), /no notes/);
});

test('nothing but a few tags gets into a card, and formulas stay whole', () => {
  assert.equal(html('**x** & <i>y</i> <script>alert(1)</script> `a<b>`'), '<b>x</b> &amp; <i>y</i> &lt;script&gt;alert(1)&lt;/script&gt; <code>a&lt;b&gt;</code>');
  assert.equal(html('<b>open \\(a<b\\)'), '<b>open \\(a&lt;b\\)</b>');
  assert.equal(html('</b>x</i>'), 'x');
  assert.equal(clozeHtml('so {{c1::\\(x^{2^{3}}\\)}} is'), 'so {{c1::\\(x^{2^{3} }\\)}} is');
  assert.equal(clozeHtml('\\(E = {{c1::mc^{2}}}\\)'), '\\(E = {{c1::mc^{2} }}\\)');
  assert.equal(plain('\\(\\ce{2H2 + O2 -> 2H2O}\\) and \\(\\frac{a+b}{2} \\leq x^2\\)'), '2H₂ + O₂ → 2H₂O and (a+b)/2 ≤ x²');
  assert.deepEqual(blanks({ q: 'A {{c1::stack}} is {{c2::LIFO::short}}.' }), [['A _____ is LIFO.', 'stack'], ['A stack is _____ (short).', 'LIFO']]);
});

test('a package is a real one, and the texts hold every card', (t) => {
  const { cards } = read(sourceOf('respiration')), got = write(cards), file = path.join(folder(t), 'a.apkg');
  fs.writeFileSync(file, got.apkg);
  const is = inside(file);
  assert.deepEqual([is.notes, is.cards, is.decks.length], [17, 20, 4]);
  assert.equal(got.apkg.readUInt32LE(0), 0x04034b50);
  const rows = txt(cards).trim().split('\n');
  assert.deepEqual(rows.slice(0, 5), ['#separator:Tab', '#html:true', '#notetype column:1', '#deck column:2', '#tags column:5']);
  assert.ok(rows.length === 22 && rows.slice(5).every((r) => r.split('\t').length === 5));
  const q = quizlet(cards).trim().split('\n');
  assert.ok(q.length === 20 && q.every((r) => r.split('\t').length === 2 && !/<|\{\{|\\/.test(r)));
  assert.ok(Object.values(KINDS).every((k) => k.fields.length > 2));
  const none = write(cards, { DB: null });
  assert.deepEqual([none.apkg, none.notes, none.cards], [null, 17, 20]);
});

test('a card keeps its id when its answer or a word of its question changes', () => {
  const of = (s) => read(`deck: Bio::A\n\n${s}`).cards, one = idsOf(of('Q: Where does glycolysis take place?\nA: In the cytosol\n\nQ: What splits water?\nA: Photosystem II'));
  const two = idsOf(of('Q: Where in the cell does glycolysis take place?\nA: cytosol\n\nQ: What splits water?\nA: PS II, by light\n\nQ: What is ATP?\nA: Energy'), one.kept);
  assert.deepEqual(two.guids.slice(0, 2), one.guids);
  assert.ok(!one.guids.includes(two.guids[2]));
  const three = idsOf(of('Q: Where in the cell does glycolysis take place?\nA: cytosol'), two.kept);
  assert.equal(three.guids[0], one.guids[0]);
  assert.notDeepEqual(idsOf(read('deck: Other\n\nQ: What splits water?\nA: x').cards).guids[0], one.guids[1]);
});

test('good decks pass, and in a poor one everything is found', async (t) => {
  for (const name of ['respiration', 'calculus', 'spanish', 'weimar', 'structures']) {
    const { wish, reply, notes } = job(name), craft = new Craft({ tools: new Map([['cards', tool]]) });
    assert.ok(tool.wants(wish), wish);
    const made = await make({ tool, craft, critic, request: wish, ready: { notes, from: notes ? 'notes' : 'general' }, dir: folder(t), rounds: 0, think: async () => reply });
    assert.deepEqual(made.local.findings, [], name);
    assert.equal(made.files.length, 3);
    assert.match(tool.open({ files: made.files, request: wish }), name === 'spanish' ? /Quizlet\.txt$/ : /\.apkg$/);
  }
  const { wish, notes } = job('poor'), found = measure({ request: wish, source: sourceOf('poor'), ready: { notes } }).map((f) => f.what).join('\n');
  for (const re of [/yes-or-no/, /several facts/, /without the notes/, /far too long/, /gives the answer away/, /without meaning/, /whole sentence/, /asks already/, /not in the notes: “Who discovered/, /20 cards were asked for/]) assert.match(found, re);
  // The model gets it back, and what it betters counts.
  const replies = [job('poor').reply, job('respiration').reply, 'score: 9\nwrong: nothing\ndone Your deck is ready.'], news = [];
  const made = await make({ tool, craft: new Craft(), critic, request: 'make anki cards from my notes', ready: { notes, from: 'notes' }, dir: folder(t), rounds: 2, think: async (input) => { news.push(JSON.stringify(input)); return replies.shift(); } });
  assert.equal(made.facts.notes, 17);
  assert.match(news[1], /strict teacher/);
});

test('notes without pages: made-up places, a wrong small number and the same question in other words are found', () => {
  const notes = '[Transport]\nThe sodium-potassium pump moves 3 Na+ out of the cell and 2 K+ in for each ATP. In the nucleolus, ribosomal RNA is made.\n\n[Glycolysis]\nGlycolysis invests 2 ATP. It makes four ATP, so that the net gain is 2 ATP for each glucose. A cube of 1 µm has a ratio of 6, a cube of 3 µm only 2.';
  const of = (s, files) => measure({ request: 'anki cards from my notes', source: `deck: A\n\n${s}`, ready: { notes, files } }).map((f) => f.what).join('\n');
  const pump = (n) => `Q: How many Na+ does the sodium-potassium pump move out?\nA: ${n} Na+\nS: Transport`;
  assert.match(of(pump(5)), /not in the notes/);
  assert.equal(of(pump(3)), '');
  assert.equal(of('C: Glycolysis invests {{c1::2 ATP}} and makes {{c2::4 ATP}}.\nS: Glycolysis'), '');
  assert.equal(of('Q: Which ratio of surface to volume has a cube of 2 µm?\nA: 3 for each µm\nS: Glycolysis'), ''); // a sum has a result of its own
  assert.match(of('Q: What does glycolysis invest?\nA: 2 ATP\nS: page 4'), /names a place/);
  assert.match(of('Q: What does glycolysis invest?\nA: 2 ATP\nS: Fermentation'), /names a place/);
  assert.equal(of('Q: What does glycolysis invest?\nA: 2 ATP\nS: week 4.md', ['/home/x/week 4.md']), '');
  assert.match(of('Q: What is made in the nucleolus?\nA: Ribosomal RNA\nS: Transport\n\nQ: Which RNA does the nucleolus make?\nA: Ribosomal RNA\nS: Transport'), /asks already/);
});

test('words in both directions go both ways, and no example gives the answer away', () => {
  const s = (both) => `deck: Spanish\n\nQ: el vuelo\nA: the flight\nE: Mi vuelo sale a las ocho.\n${both}\nQ: la maleta\nA: the suitcase\n${both}`, wish = 'anki deck of Spanish airport words in both directions';
  assert.match(measure({ request: wish, source: s('') }).map((f) => f.what).join(), /go one way/);
  assert.deepEqual(measure({ request: wish, source: s('both: yes\n') }), []);
  const rows = txt(read(s('both: yes\n')).cards).trim().split('\n').slice(5).map((r) => r.split('\t').slice(0, 4));
  assert.deepEqual(rows.slice(0, 2), [['Basic', 'Spanish', 'el vuelo', 'the flight<br><br>Mi vuelo sale a las ocho.'], ['Basic', 'Spanish', 'the flight', 'el vuelo<br><br>Mi vuelo sale a las ocho.']]);
  assert.equal(rows.length, 4);
});

test('how many they asked for', () => {
  for (const [t, n] of [['make 30 Anki cards about x', 30], ['twenty anki flashcards from chapter 3', 20], ['anki cards from page 3 to 20', null], ['add five more on enzymes', 5], ['anki cards for chapter 7', null], ['about 25 good questions for anki', 25]]) assert.equal(asked(t)?.n ?? null, n, t);
  assert.ok(asked('add five more on enzymes').add);
  const cards = (n) => `deck: A\n\n${Array.from({ length: n }, (_, i) => `Q: What is the capital of land${i}?\nA: town${i}`).join('\n\n')}`;
  assert.match(JSON.stringify(measure({ request: 'add five more', source: cards(12), ready: { count: 10 } })), /2 more than before/);
  assert.deepEqual(measure({ request: 'add five more', source: cards(15), ready: { count: 10 } }), []);
});

test('the notes they name go along with their pages, and what is missing is said', async (t) => {
  const d = folder(t), ctx = { app: { getPath: () => d }, parts: {} }, put = (n, s) => fs.writeFileSync(path.join(d, n), s);
  put('Lecture 3 respiration.txt', NOTES('respiration'));
  put('big.md', `${Array.from({ length: 40 }, (_, i) => `# Chapter ${i + 1}\n\n${`Fact ${i + 1} is about topic ${i + 1}. `.repeat(100)}`).join('\n\n')}`);
  const r = await tool.prepare({ ctx, request: 'make anki cards from my lecture 3 notes' });
  assert.ok(r.from === 'notes' && /Phosphofructokinase/.test(r.given) && r.files.length === 1 && !r.tells.length);
  const long = await tool.prepare({ ctx, request: 'make anki cards from big.md' });
  assert.ok(long.notes.length <= 60000 && /big\.md is long/.test(long.tells[0]));
  const seven = await tool.prepare({ ctx, request: 'make anki cards from chapter 7 of big.md' });
  assert.ok(/Fact 7 /.test(seven.notes) && !/Fact [68] /.test(seven.notes), seven.notes.slice(0, 200));
  assert.match(seven.tells[0], /chapter 7/);
  for (const what of ['the biology exam', 'my test on Friday', 'Anki', 'tomorrow']) assert.equal((await tool.prepare({ ctx, request: `make flashcards from my lecture 3 notes for ${what}` })).files?.length, 1, what);
  assert.equal((await tool.prepare({ ctx, request: 'make anki cards about volcanoes' })).from, 'general');
  await assert.rejects(tool.prepare({ ctx, request: 'make me some Anki cards' }), /What should the cards be about/);
  await assert.rejects(tool.prepare({ ctx, request: 'make anki cards from my astronomy notes' }), /which notes/);
  await assert.rejects(tool.prepare({ ctx, request: 'make anki cards from this' }), /which notes/);
  await assert.rejects(tool.prepare({ ctx, request: 'make anki cards from gone.pdf' }), /couldn’t find/);
  // Going on with a deck finds the notes again, and does not take its own files for notes.
  const file = path.join(d, 'Lecture 3 respiration.txt'), project = { options: { notes: file, from: 'notes' }, files: [{ path: path.join(d, 'x for Quizlet.txt') }], source: sourceOf('respiration') };
  put('x for Quizlet.txt', 'a\tb');
  const on = await tool.prepare({ ctx, request: 'add five more on fermentation', project });
  assert.deepEqual([on.files, /lactate/.test(on.given), on.count], [[file], true, 17]);
  assert.equal((await tool.prepare({ ctx, request: 'make them shorter', project })).given, '');
  // Bob's own study cards can go to Anki.
  const deck = { id: '1', name: 'Volcanoes', cards: [{ q: 'What is magma called above ground?', a: 'Lava' }] };
  const own = await tool.prepare({ ctx: { ...ctx, parts: { study: { decks: { decks: [deck], named: (n) => (/volcan/i.test(n) ? deck : null) } } } }, request: 'export my volcanoes flashcards as an apkg' });
  assert.ok(own.from === 'own' && /Lava/.test(own.given));
});

test('a deck that is gone on with keeps its ids over versions', async (t) => {
  const d = folder(t), shelf = new Shelf({ dir: path.join(d, 'own'), home: () => path.join(d, 'Bob') }), go = async (reply, project, n) => { const dir = path.join(d, `w${n}`); fs.mkdirSync(dir); return shelf.put({ ...(await make({ tool, craft: new Craft(), critic, request: 'anki deck', ready: { from: 'general' }, project, dir, rounds: 0, think: async () => reply })), tool: 'cards', request: 'anki deck' }, { project }); };
  const one = await go('title: X\n```\ndeck: X\n\nQ: What melts at 0 °C?\nA: Ice, which is frozen water\n```', null, 1);
  const two = await go('```change\n<<<<\nA: Ice, which is frozen water\n====\nA: Ice\n\nQ: What boils at 100 °C?\nA: Water\n>>>>\n```', one, 2);
  assert.equal(Object.values(two.options.kept.ids).length, 2);
  assert.equal(Object.values(two.options.kept.ids)[0][0], Object.values(one.options.kept.ids)[0][0]);
  assert.equal(two.files.length, 3);
});

/** AnkiConnect as its documentation describes it: { action, version, params } in, { result, error } out. */
async function pretend(t, { version = 6, key = '', takes = true } = {}) {
  let notes = [];
  const asked = [], server = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const { action, params, version: v, key: k } = JSON.parse(body), say = (result, error = null) => res.end(JSON.stringify({ result, error }));
    asked.push(action);
    if (key && k !== key) return say(null, 'valid api key must be provided');
    assert.equal(v, 6);
    if (action === 'version') return say(version);
    if (action === 'findNotes') return say(notes.filter((n) => params.query.includes(`"${n.deck}"`)).map((n) => n.id));
    if (action === 'importPackage') {
      if (!takes) return say(null, 'collection is not available');
      const is = inside(params.path);
      if (!notes.length) notes = Array.from({ length: is.notes }, (_, i) => ({ id: i + 1, deck: is.decks[i % is.decks.length] }));
      return say(true);
    }
    return say(null, 'unsupported action');
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  t.after(() => server.close());
  return { place: `http://127.0.0.1:${server.address().port}`, asked };
}

test('a deck goes straight into an open Anki, and is looked for afterwards', async (t) => {
  const file = path.join(folder(t), 'a.apkg');
  fs.writeFileSync(file, write(read(sourceOf('respiration')).cards).apkg);
  const p = await pretend(t);
  assert.deepEqual(await connect.there(p), { ok: true, why: '' });
  const first = await connect.importInto(file, p);
  assert.deepEqual([first.ok, first.sure, first.fresh, first.said], [true, true, 17, '17 new notes are in Anki.']);
  assert.match((await connect.importInto(file, p)).said, /No new notes are in Anki, and 17 were there already/);
  assert.deepEqual(p.asked.slice(-4), ['version', 'findNotes', 'importPackage', 'findNotes']);
  const shut = await pretend(t, { takes: false }), no = await connect.importInto(file, shut);
  assert.ok(!no.ok && /collection is not available/.test(no.said));
  assert.match((await connect.there(await pretend(t, { key: 'x' }))).why, /key of its own/);
  assert.ok((await connect.there({ ...(await pretend(t, { key: 'x' })), key: 'x' })).ok);
  assert.match((await connect.there({ place: 'http://127.0.0.1:9' })).why, /can’t reach Anki/);
});

test('“make Anki cards about …” is a job beside the others, and the deck is in Documents', async (t) => {
  const { bob, until } = require('./crew-rig'), b = await bob(t), { settings } = b.ctx, more = {}, { get } = settings;
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.craft = new Craft({ tools: new Map([['cards', tool]]) });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  t.after(() => (require('../src/main/crew/plan').maker = null));
  b.answers.push({ re: /expert for Study decks/, replies: [job('calculus').reply, 'score: 9\nwrong: nothing\ndone Your deck on derivatives is ready.'] });
  await b.talk.submit('make me 12 Anki cards about derivatives');
  await until(() => b.ctx.parts.craft.list().length);
  const [p] = b.ctx.parts.craft.list();
  assert.deepEqual([p.title, p.files.length, inside(p.files[0].path).notes], ['Derivatives', 3, 12]);
  assert.ok(Object.keys(p.options.kept.ids).length === 12 && p.options.from === 'general');
});
