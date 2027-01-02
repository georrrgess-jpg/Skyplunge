'use strict';
// Whoever wishes for a thing seldom begins with "make a". They say what it is for, or only the thing: each such sentence has
// to reach its maker, by itself where it is plain, and else the model at least has to hear that there is one.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Craft } = require('../src/main/craft');
const { orders, designed } = require('../src/main/craft/wish');
const { newPicture } = require('../src/main/art/wish');

const craft = new Craft();
const begins = (text) => craft.wanted(text)?.key || '', hears = (text) => [...new Set([begins(text), craft.product(text)?.key, ...craft.hinted(text)].filter(Boolean))];

// sentence, maker. A star: it begins by itself. Without one it is enough that the model hears of the maker.
const SAID = `
document  I need a CV for a summer job at a garden centre, and I've never worked anywhere. I'm Jonas, I'm in year eleven, I play handball and I can speak Polish.
document  Can you bring my old CV up to date, it's the 2019 one in Documents.
document* Write me an invoice for the Petrakis family: three guitar lessons at thirty-five each and two sets of strings at twelve fifty.
document  New invoice for Cafe Nordlicht, same as the last ones. Fourteen hours at forty-eight, no wait, sixteen hours, plus material two hundred and thirty.
document  Do me a half-year report out of the table that's open. Two pages tops, my boss reads the first three lines and that's it.
document  Someone slipped by the coffee machine just now and I have to write up an accident report. It was about ten past eleven, floor was wet.
document* Bob, a one-page handout for my scouts, they're ten or eleven, on what to do when somebody burns their hand. To print.
document  Can you make something people can take home from this talk? Not the slides printed small, I hate that. Front and back, one sheet.
document  My neighbour wants to borrow my cargo bike for the whole of August. We get on fine but I'd like something on paper, nothing with lawyer language.
document  I'm lending my brother two thousand four hundred. Write that up so we both sign it, he pays three hundred a month from the first of March.
picture*  Dinosaur invitation for Milo's sixth birthday, Saturday the 21st, two till five, at ours.
picture   We need a nice invitation, for our forty years married. Friday the thirteenth of June, at seven in the evening, restaurant La Quercia.
picture*  I'd like a week planner for the fridge. Mum, Dad, Ida, Theo. Landscape.
picture  Can you do me a flat plan with the bedroom on the left?
slides*   five slides about volcanoes, it's for school, year seven, my turn is on thursday
slides    I have to present this in ten minutes. I mean, I get ten minutes, not in ten minutes from now. Turn it into slides, but really only what matters.
slides*   Make a customer presentation from the Halden offer, eight slides or so.
picture   our cat is gone since last night, I need a poster quick, there's pictures of her, Pepper, in my pictures
picture*  Gig poster, A3, for the print shop. Band's called Kaltwasser Drei. Support is Moth Parade. Twelfth of September, doors eight, the Boiler Room, eight on the door.
picture*  I'm opening a small bakery, sourdough mostly, it's called Krume & Co. Could you come up with a logo? It has to go on paper bags with a stamp as well.
picture*  Logo for my coffee van. You know the green one with the mermaid? Basically that, but she's holding a croissant.
picture*  Make a picture that shows where our water goes at home, for the noticeboard at the library. Shower forty-six litres, toilet thirty-four, washing machine fifteen.
picture   Take the survey from my notes, the one about getting to work, and make an infographic, with a pie.
motion    A one-minute film that explains how compost works. For allotment people, with somebody talking.
motion    We've got this screen in the lobby, upright, and it has no sound. I want something playing on it for visitors, what to do when the alarm goes.
motion    Make a gif out of this, from here till second fifteen.
motion    I want small picture that is moving, for the chat with my colleagues. A cup of coffee, the smoke goes up, and it stands 'Back in 5'.
motion*   I need an intro for my YouTube channel, Pixel and Plank, it's woodworking. Five seconds. Logo's on the desktop.
music     For our podcast, something at the start, you know, a bit of music and then a voice says: Slow Lane, the show for people who take the bus.
program*  Make a simple web page for our street flea market, Lindenhof, first Sunday in June, ten to four, tables are five euros.
program   I sell cakes from home and want a page where people can order. The photos are in the folder Cakes. Three sizes, small twenty-two, medium thirty-four.
program   Bob, we're playing cards, can you make us something to keep score? Elena, Jonte, Priya and Walt. Whoever has the FEWEST points at the end wins.
picture   Chart of my steps this week: Monday 6200, Tuesday 8100, Wednesday 4300, Thursday 9700. I want to see which days I got over eight thousand.
picture   I need a chart of satisfaction for the board, and make it look like it's really shot up.
music*    Can you make a birthday song for my mum, Rosalind, she's sixty on Sunday, she's mad about her allotment and always late for everything. Something jolly.
music     Take my lines from the note Song for Abuela and make a song out of them. Quiet, piano, nothing else, two minutes or so.
blender   In Blender, a little camp at night, tent, fire, a few trees, that blocky low-poly look. I'd like to turn it around myself afterwards.
blender   I'm moving and want to see my room in 3D before I carry anything. It's four metres twenty by three ten, two fifty high.
document  Worksheet please, adding fractions, for ten-year-olds. A dozen sums that get harder, and the answers for me on a separate page.
document* New invoice for the Petrakis family, three guitar lessons at thirty-five
document* A one-page handout for my scouts about burns
picture*  Gig poster for Kaltwasser Drei, A3
picture*  A poster for the school fair please
motion*   A one-minute explainer video about compost
slides*   Slides about volcanoes, five of them
picture*  Certificate for the best swimmer in my class
picture*  A menu for our summer party, please
picture*  Quick flyer for the jumble sale on Saturday
picture   Birthday card for my niece, she's turning seven
document* A packing list to print for the ski trip
document  Loan agreement between me and my sister, eight hundred euros
slides*   A presentation on the water cycle, ten slides
picture*  It's Milo's birthday, can you make an invitation
music*    Make a podcast intro with a voice that says Slow Lane
music*    I need an intro for our podcast, ten seconds
motion*   Make a podcast intro video
picture*  Make a flyer for our cat Pepper with the pictures of Pepper
document* Make an invoice for Cafe Nordlicht, same as Invoice 2026-017.docx, sixteen hours at forty-eight`.trim().split('\n').map((l) => /^(\w+)(\*?)\s+(.*)$/.exec(l).slice(1));

test(`${SAID.length} wishes as people say them reach their maker`, () => {
  const wrong = [];
  for (const [key, star, text] of SAID) {
    if (star ? begins(text) !== key : begins(text) ? begins(text) !== key : !hears(text).includes(key)) wrong.push(`${key}${star}: ${text.slice(0, 90)} -> begins ${begins(text) || 'nothing'}, hears ${hears(text)}`);
  }
  assert.deepEqual(wrong, []);
});

test('what only tells of a thing, asks about it or means one that is there begins nothing', () => {
  for (const s of ['A poster fell off the wall in the hall', 'The invoice from March is wrong', 'I got an invitation for Saturday', 'Presentation on Thursday at ten', 'My logo is on the desktop', 'Is there a flyer for the fair?', 'How do I make a gig poster, A3?',
    'Letter from the landlord, he wants more rent', 'Two invoices came today', 'Open the poster for the school fair', 'Print the worksheet about fractions', 'Send the flyer to Anna', 'We had slides about volcanoes at school yesterday', 'Poster for the fair, where did I save that?',
    'I need the invoice from March', 'Put the logo on this page', 'That poster, can you close it', 'Who made the song for the film?', 'I like the invitation', 'Song for Abuela is a note of mine', 'Our menu looks dull', 'Slides are on the stick', 'I lost a certificate for my swimming', 'Put an invitation in my calendar for Friday at two',
    'Report for work is due on Monday', 'Flyers were everywhere on the street', 'Save the invoice for the Petrakis family as a PDF', 'Remind me about the poster for the fair', 'Make a poster in Canva for the school fair', 'A presentation with a hundred slides is too long']) assert.equal(begins(s), '', s);
});

test('a sentence is taken apart into plain orders, and a name with a dot does not end it', () => {
  assert.deepEqual(orders('Our band plays. Gig poster for Mr. Hansen please').map((o) => o.text), ['Make a Gig poster for Mr. Hansen']);
  assert.ok(orders("we're broke, can you make me an invoice for the Petrakis family").some((o) => o.sure && /^Make an invoice/.test(o.text)));
  assert.deepEqual(orders('what is the weather'), []);
});

test('a name, a date or figures are for the design desk, never for the painter', () => {
  for (const s of ['Make an invitation for Milo’s birthday', 'Design a logo for my bakery called Krume', 'Make a picture that shows where our water goes, shower 46 litres, toilet 34', 'Create a banner for the sale, 20% off']) { assert.ok(designed(s), s); assert.equal(newPicture(s), null, s); }
  for (const s of ['Make a picture of a fox in the snow', 'Make a poster of a tiger', 'Paint a sunset at seven']) { assert.ok(!designed(s), s); assert.ok(newPicture(s), s); }
});

test('what is wished for in passing is at least known to the one who answers', () => {
  const { orders, described } = require('../src/main/craft/wish'), { Craft } = require('../src/main/craft'), craft = new Craft({});
  assert.equal(craft.wanted('I want to have an invitation for my daughter’s sixth birthday, pirates, 14 March at 3.')?.key, 'picture');
  for (const text of ['My dad retires on Friday and I haven’t got a card.', 'something nice with our logo for the shop window, closed over Easter', 'something to stick on the bins so that people sort properly']) assert.ok(craft.hinted(text).includes('picture'), text);
  for (const text of ['I want to have a break.', 'I haven’t got a clue', 'I don’t have a printer']) assert.deepEqual([craft.wanted(text), craft.hinted(text)], [null, []], text);
  assert.equal(orders('My dad retires on Friday and I haven’t got a card.').some((o) => o.sure), false, 'nothing begins by itself');
  assert.deepEqual(described('open the window'), []);
});
