'use strict';
// Which sentences Bob may turn into a picture by himself, and which he must
// leave to the model, to the pen on the screen, or to the diagrams.
const test = require('node:test');
const assert = require('node:assert/strict');
const { newPicture, aboutPicture, fromCopied, SURPRISE } = require('../src/main/art/wish');

const PICTURES = [
  'Draw me a cat.', 'draw a cat', 'Bob, draw a cat wearing a hat', 'Hey Bob, can you draw a horse for me please?', 'Could you please draw a dragon breathing fire', 'draw a picture of a dog on the beach',
  'Paint a sunset over the sea', 'paint me a watercolour of a fox in the snow', 'Sketch an old tree', 'sketch a bridge in the fog', 'doodle a happy robot', 'illustrate a bedtime story scene with a bear', 'draw two penguins dancing',
  'Draw a castle on a hill at night', 'draw some flowers in a vase', 'draw the sun', 'draw the Eiffel Tower at sunrise', 'draw the solar system', 'draw mountains', 'paint flowers', 'Draw Santa Claus riding a bicycle', 'draw a cat on my screen',
  'design a poster that says keep calm and carry on', 'create an image of a lighthouse in a storm',
  'Generate a picture of an astronaut riding a horse', 'make a picture of a cosy cabin in winter', 'make me a sticker of an avocado', 'create a colouring page of a unicorn', 'make a coloring page with dinosaurs', 'Make a desktop wallpaper with mountains at dawn',
  'create a birthday card for my mum with tulips', 'I want a painting of a stormy sea', "I'd like a drawing of a sailing boat", 'give me an illustration of a busy market', 'a watercolour painting of a village in spring',
  'make an app icon for a weather app', 'create a seamless pattern with lemons', 'make a comic panel of a superhero cat', 'draw a line dancer in a red dress', 'draw a circle of friends holding hands', 'make a photo of a red bicycle against a blue wall',
  'draw a cat sitting on a windowsill watching the rain with a cup of tea next to it', 'draw a dog, keep it free', 'draw me something nice', 'paint something', 'create a picture of a dragon reading a book for my slides', 'draw a card with a robin on it', 'draw the Golden Gate Bridge', 'please paint a bowl of fruit in the style of Cézanne', 'draw a table with a birthday cake on it',
  'draw a treasure map', 'draw five cats and a dog under a rainbow', 'draw a heart', 'draw a comic about a dog who learns to fly', 'draw an old water mill', 'I want a wallpaper of the ocean', 'draw something on my screen',
  'draw a cat in the corner of the screen', 'draw a fox in the bottom left corner of my screen', 'draw a dog on the right side of the screen', 'draw something spooky', 'draw something funny', 'paint something blue', 'draw me something with cats', 'draw whatever you like',
  // a word that also names a diagram, said of a thing
  'draw a pyramid in the desert', 'draw a funnel cake', 'draw a bear on a motorcycle', 'draw a spider web', 'draw a treasure chest with a chain',
];
// Whoever paints writes no names, dates or numbers: these are set by the design desk, see src/main/craft/wish.js.
const FOR_THE_DESK = [
  'Make a logo for my bakery called Sunny Buns', 'design a logo for a coffee shop', 'Design a poster for our summer fair that says "Summer Fair 2027"', 'I need a logo for a dog walking business', 'create a flyer for a yard sale on Saturday',
  'make an invitation for Milo’s birthday on Saturday at two', 'make a picture that shows where our water goes, shower 46 litres, toilet 34, washing 20', 'create a banner for the sale, 20% off', 'make a card that says "Get well soon, Ida"', 'design a poster for the gig on Friday, doors at eight',
];
const NOT_HERE = [
  // diagrams and charts
  'Draw a flowchart of the login process', 'draw a diagram of the water cycle', 'make a mind map about photosynthesis', 'chart my sales', 'draw a graph of the last five years', 'create a timeline of World War Two', 'draw an org chart', 'make an infographic about bees', 'draw a pie chart', 'draw a sales funnel for our shop', 'draw a funnel', 'draw a pyramid', 'draw a pyramid of needs', 'draw a cycle of the seasons', 'draw a life cycle of a frog', 'draw the water cycle', 'draw a 2x2 matrix', 'draw a swot analysis', 'draw a network', 'draw a neural network', 'draw a kanban board', 'sketch a user flow', 'draw a progress bar', 'draw a food chain', 'draw a house plan', 'draw a seating plan for the wedding', 'draw the phases of the moon', 'draw a cross section of a volcano', 'draw the parts of a flower', 'draw a labelled heart', 'draw a feedback loop', 'draw a supply chain', 'draw a tournament bracket', 'draw a bell curve', 'draw a customer journey', 'draw our sales', 'draw a ranking of the best teams', 'draw a scale from 1 to 10', 'draw a thermometer showing 80 percent', 'sketch a wireframe for my website', 'draw a family tree', 'draw a floor plan', 'draw how a car engine works', 'illustrate how rainbows form', 'draw a Venn diagram of cats and dogs', 'draw the steps to make tea', 'draw a decision tree', 'create a comparison picture of plan A and plan B',
  // marks on the screen
  'circle the button', 'draw an arrow to the search box', 'draw a circle around the total', 'draw a box around that word', 'underline the title', 'draw a red line under the heading', 'draw an arrow', 'draw a circle', 'draw a big red square', 'put a tick next to the first item', 'draw a star next to the title', 'draw a smiley over the photo',
  // needs the conversation or the screen
  'draw what is on the screen', "draw what's on my screen", 'draw what is on my screen', 'draw a picture of what is on the screen', 'draw everything on my screen', 'draw which one is better', 'draw all the icons on my screen', 'draw something like that', 'draw something else', 'draw something square and wobbly', 'draw something that he would like',
  'draw it', 'draw that', 'draw this', 'draw what you see', 'draw him', 'paint me', 'draw me', 'draw a picture of me', 'draw my dog', 'draw my house', 'make a picture of what I just said', 'draw the window', 'draw the same thing', 'draw a picture of us', 'draw another one like that', 'make a poster from this text', 'draw the button',
  // other programs, and plans
  'draw a cat in Paint', 'open Paint and draw a house', 'draw a heart in Word', 'draw a dog in this document', 'make a logo in Photoshop', 'draw a cat and then email it to Anna', 'draw a tree and save it on my desktop', 'make a picture of a cat and put it in my slides', 'write some code that draws a circle',
  // other meanings
  'draw up a contract', 'draw a conclusion', 'draw the curtains', 'draw attention to the deadline', 'draw a winner', 'draw some money', 'paint the town red', 'draw a blank', 'paint the bedroom', 'draw a bath', 'sketch out a plan for the week', 'draw a name from the hat',
  'make a picture folder', 'create an image file', 'make the picture bigger', 'make a photo album', 'take a picture', 'take a photo of the garden', 'find a picture of a cat', 'show me a picture of Paris', 'search for images of dogs', 'open the picture', 'design a database', 'design a website', 'make a table', 'make a document', 'create a new folder', 'make a list', 'create a presentation about cats', 'send the picture to Tom', 'delete the photo',
  'draw a map of Europe', 'draw a moustache on him', 'make a picture of the data', 'a photo of the receipt', 'make an image of a rose bigger', 'draw a cat, no wait, a dog', 'make a portrait of my grandmother', 'draw a self portrait', 'draw a signature', 'draw me a bath', 'Draw a cat. Then draw a dog.', 'make a video of a cat', 'draw a line graph', 'create a pattern in Excel', 'draw a plan of the kitchen',
  // questions, scraps and half sentences
  'how do I draw a cat?', 'can you draw?', 'what should I draw?', 'do you like drawing?', 'who painted the Mona Lisa?', 'draw', 'draw a', 'draw a picture', 'make a logo', 'draw a cat with a', 'make a picture', 'I like that drawing', 'drawing is fun', 'the painting is nice',
];

test(`takes ${PICTURES.length} plain wishes for a picture`, () => {
  for (const s of PICTURES) assert.ok(newPicture(s), s);
  // The number of versions may come first, and then what is wanted.
  for (const [s, wish] of [['show me a few versions of a fox logo', 'make a fox logo in a few versions'], ['give me two options for a poster about a jazz night', 'make a poster about a jazz night in two versions'], ['draw three versions of a paper boat', 'draw a paper boat in three versions']]) assert.equal(newPicture(s)?.wish, wish);
  for (const s of ['show me three versions of a cover letter', 'make two versions of a letter', 'show me the versions of this file', 'show me some designs for a kitchen', 'give me a few versions of a logo']) assert.equal(newPicture(s), null, s);
  assert.ok(newPicture('draw a cat on my screen').screen);
  assert.equal(newPicture('draw a cat on my screen').wish, 'draw a cat');
  const corner = newPicture('draw a cat in the corner of the screen'), left = newPicture('draw a fox in the bottom left corner of my screen');
  assert.deepEqual([corner.wish, corner.screen, corner.place.corner], ['draw a cat', true, true]);
  assert.deepEqual([left.wish, left.place], ['draw a fox', { across: -1, down: 1 }]);
  assert.equal(newPicture('draw a cat on my screen').place, null, 'where it is calm');
  assert.equal(newPicture('draw a cat').hand, true, 'one can watch him draw');
  assert.equal(newPicture('make a sticker of an avocado').hand, false);
});

test(`leaves ${NOT_HERE.length} others alone`, () => {
  for (const s of NOT_HERE) assert.equal(newPicture(s), null, `${s} -> ${JSON.stringify(newPicture(s))}`);
});

test('what has to carry words or figures is for the design desk, which hears of it, and not for the painter', () => {
  const { Craft } = require('../src/main/craft'), craft = new Craft();
  for (const s of FOR_THE_DESK) {
    assert.equal(newPicture(s), null, s);
    assert.ok(craft.wanted(s)?.key === 'picture' || craft.hinted(s).includes('picture'), s);
  }
  for (const s of ['make a poster of a tiger', 'make a picture of the moon at midnight', 'draw a card with a robin on it', 'make a picture of three dogs']) assert.ok(newPicture(s), s);
});

test('“something” with a word about it is drawn after that word, not at random', () => {
  for (let k = 0; k < 12; k++) {
    assert.match(newPicture('draw something spooky').wish, /haunted|owl in a dark|black cat/);
    assert.match(newPicture('paint something really blue').wish, /blue/);
    assert.match(newPicture('draw something funny in watercolour').wish, /^watercolour of .*(?:moon|elephant|penguin|owls)/i);
  }
  assert.equal(newPicture('draw me something with cats').wish, 'cats');
  assert.ok(SURPRISE.includes(newPicture('draw something nice').wish));
});

const CHANGES = {
  'another one': 'again', 'Try again.': 'again', 'make another version': 'again', 'show me three more versions': 'again', 'redraw it': 'again', 'give me a different one': 'again',
  'go back to the first one': 'version', 'I liked the first one better': 'version', 'go back to the previous version': 'version', 'undo that change': 'version', 'the second one': 'version', 'number three': 'version', 'I like the original version more': 'version',
  'use it as my wallpaper': 'wallpaper', 'make it my desktop background': 'wallpaper', 'set that as the background': 'wallpaper', 'Put my old wallpaper back': 'oldwallpaper',
  'without the text': 'change', 'remove the words': 'change', 'make it a square': 'format', 'make it square': 'format', 'in portrait format': 'format', 'make it wider': 'format',
  'now in watercolour': 'style', 'make it a pencil drawing': 'style', 'as an oil painting': 'style', 'turn it into a comic': 'style', 'now in pixel art': 'style', 'do it in the style of a stained glass window': 'style', 'make it look like a photo': 'style', 'how about as a linocut?': 'style',
  'make it darker': 'effect', 'make it a bit brighter': 'effect', 'make it black and white': 'effect', 'make it warmer': 'effect', 'mirror it': 'effect', 'make the picture more colourful': 'effect', 'add a frame': 'effect',
  'make the sky darker': 'change', 'add a hat': 'change', 'more realistic': 'change', 'make it more realistic': 'change', 'give him a red scarf': 'change', 'make the cat black': 'change', 'remove the clouds': 'change', 'add some birds in the background': 'change', 'change the background to a forest': 'change', 'make him smile': 'change', 'make it look happier': 'change', 'less detail': 'change', 'try different colours': 'change', 'make it night': 'change', 'add three stars to the sky': 'change', 'Bob, can you make the boat red please?': 'change', 'put a hat on him': 'change', 'move closer to the subject': undefined,
};
const NOT_ABOUT_IT = ['make the title bold', 'add a table', 'remove the last row', 'add a new slide', 'make it bigger', 'change the font', 'go back', 'undo', 'close it', 'add milk to my shopping list', 'add a comment', 'make the window bigger', 'make it louder', 'turn it off', 'turn it up', 'make the text bigger', 'add a meeting at three', 'what time is it', 'open the first one', 'click the second one', 'delete the first one', 'add a column', 'make it a table', 'put it in my slides', 'copy it', 'save it', 'change the volume', 'make it formal', 'make it shorter', 'what about lunch', 'give it a try', 'add a page break', 'remove the filter', 'next one', 'is it darker outside?', 'play another one of those songs', 'make the chart blue', 'add an arrow to the diagram', 'scroll down', 'change the title to Budget', 'add a person to the meeting', 'turn the brightness down', 'make a table', 'put it back', 'add him to the group', 'open it in Paint'];

test('understands what they want from the picture that is there', () => {
  for (const [s, kind] of Object.entries(CHANGES)) assert.equal(aboutPicture(s)?.kind, kind, `${s} -> ${JSON.stringify(aboutPicture(s))}`);
  assert.deepEqual(aboutPicture('go back to the first one'), { kind: 'version', to: 0 });
  assert.equal(aboutPicture('show me three more versions').n, 3);
  assert.equal(aboutPicture('now in watercolour').style, 'watercolour');
  assert.equal(aboutPicture('make it a bit brighter').amount, 0.55);
  for (const s of NOT_ABOUT_IT) assert.equal(aboutPicture(s), null, `${s} -> ${JSON.stringify(aboutPicture(s))}`);
});

test('a copied picture is only used when they speak of it', () => {
  assert.equal(fromCopied('Turn this photo into a watercolour').style, 'watercolour');
  assert.equal(fromCopied('make the picture I copied look like a painting')?.style ?? null, null);
  assert.ok(fromCopied('turn the picture I copied into an oil painting'));
  for (const s of ['turn this into a table', 'turn this picture into a pdf', 'make this image smaller', 'draw a cat', 'turn this text into a poem']) assert.equal(fromCopied(s), null, s);
});

test('several people in one word are several people, and a child\'s drawing is a way of drawing', () => {
  const { compose } = require('../src/main/art/compose'), { commission } = require('../src/main/art/direct');
  const who = (w) => (compose(w)?.script.match(/(?:^| )(?:man|woman|boy|girl) \d/g) || []).length;
  assert.equal(who('a family at the beach'), 4);
  assert.equal(who('a family'), 4);
  assert.equal(who('a couple in the park'), 2);
  assert.equal(who('people in the park'), 3);
  assert.equal(who('a family of ducks'), 0);
  assert.equal(who('a couple of cats'), 0);
  for (const w of ["draw a sheep as a child's drawing", 'draw a sheep like a kid would']) assert.deepEqual([commission(w).subject, commission(w).style], ['a sheep', 'childlike'], w);
  assert.equal(commission('draw a girl like my kid').style, null);
});

test('a thing keeps its whole name when its first letters are a word for drawing', () => {
  const { commission } = require('../src/main/art/direct');
  for (const [said, thing] of [['doodle a cat', 'a cat'], ['dolphins at sea', 'dolphins at sea'], ['donuts on a plate', 'donuts on a plate'], ['do a painting of a fox', 'a fox']]) assert.equal(commission(said).subject, thing);
  for (const s of ['draw straws for us', 'sketch comedy recommendations']) assert.equal(newPicture(s), null, s);
});
