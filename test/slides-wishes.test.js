'use strict';
// Which sentences begin a presentation without a model being asked, which go on with the one that was just made, and which
// are something else. A wrong yes costs the user money and minutes, a wrong no only a question to the model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { wants, follows, details } = require('../src/main/craft/slides/wishes');
const list = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);
const wrong = (all, is) => all.filter((s) => !is(s));

const FOR_IT = list(`
  make me a presentation about volcanoes for school
  I need ten slides on our Q3 numbers
  build a pitch deck for a coffee subscription
  turn these notes into slides
  prepare a PowerPoint for my thesis defence
  create a deck in Google Slides about renewable energy
  uh, can you like make me a presentation on the French Revolution
  pptx on black holes, 6 slides
  Hey Bob, could you please put together a short presentation about our new product?
  make a 10 slide presentation on climate change
  make a ten-slide PowerPoint about the Roman Empire please
  can u make me a powerpoint on photosynthesis
  create a slide deck about remote work
  I'd like a presentation about the history of jazz
  I would like you to create a presentation on bees
  I want you to make slides about the water cycle
  we need a sales deck for the new software
  whip up a quick slideshow about ancient Egypt
  slides about photosynthesis
  10 slides on the French revolution
  presentation on climate change please
  powerpoint about cats 8 slides
  pitch deck for a coffee subscription
  turn this article into a presentation
  make this report into a slide deck
  turn my essay into ten slides
  convert these meeting notes into a presentation
  summarize this paper in five slides
  make slides from this report
  make me a research poster about my study on sleep
  create a scientific poster from this paper
  design a conference poster on coral bleaching
  turn my thesis into a poster
  make a poster about my research for the symposium
  make a volcano presentation
  create an investor deck for my startup
  prepare slides for my talk on black holes
  prepare the slides for my lecture on enzymes
  make a presentation in Canva about healthy eating
  generate a presentation that explains how vaccines work
  make a presentation explaining inflation to teenagers
  write a presentation about the solar system in Spanish
  draft a board deck on hiring plans for next year
  could you do me a presentation on dolphins, about 5 minutes long
  make a presentation about how to find and buy a house
  make a presentation about volcanoes and make it eight slides
  make a presentation on tea with pictures and speaker notes
  create a presentation about Egypt, with a dark theme and a quiz at the end
  Bob make a presentation about the wheel and the printing press
  would you mind making me a presentation about penguins
  I was wondering if you could make a presentation about electric cars
  please make me some slides about teamwork for monday
  make a deck about our quarterly results
  build me a training deck on fire safety
  um so I need a presentation about, like, deforestation
  help me make a presentation about the Cold War
  make a presentation called The Future of Food
  create slides to teach fractions to ten year olds
  let's make a presentation about space travel
  make a presentation for my biology class about cells
  make a power point about sharks
  go ahead and create a powerpoint presentation on cyber security
  make slides based on these numbers
  make a presentation comparing electric and petrol cars
  knock up a few slides on our colour palette
  i need a powerpoint on world war 2 for tomorrow
  design a presentation about colour theory in the style of a magazine
  make a presentation about bees but don't use any photos
  create a 16:9 presentation about Norway
  turn the following into slides: revenue up, costs down, hiring paused
  give me a presentation on supply and demand
  make a slideshow about Rome with pictures
`);
const NOT_FOR_IT = list(`
  how do I make a presentation
  how do I make a presentation about volcanoes
  what makes a good pitch deck
  what is on slide 3
  how many slides are in this presentation
  open my presentation about volcanoes
  open the PowerPoint from yesterday
  find the slides on climate change
  find my presentation about bees
  read me the slides
  show me the presentation on volcanoes
  start the presentation
  present my slides
  add a slide
  add a slide to this presentation
  add a slide about costs
  change the title on slide 3
  make two more slides about costs
  make another slide about costs in this deck
  create three slides on costs in my presentation
  make the slides bigger
  make this presentation shorter
  make my presentation look better
  make my presentation about 5 minutes long
  insert a picture on slide 4
  remind me to make slides
  remind me to make a presentation about bees tomorrow
  write an email about the presentation
  write a speech for my presentation about bees
  write an outline for a presentation on bees
  make a poster for the summer party
  make a poster about recycling
  make me a poster for my band
  make a poster for the study group
  slide the window to the left
  make a slideshow of my photos
  make a slideshow from our holiday pictures
  turn these photos into a slideshow
  present the numbers in a table
  she made a presentation about volcanoes
  I made a presentation about volcanoes yesterday
  my sister needs a presentation about volcanoes
  write an essay and make slides on it
  write an essay about bees and a presentation about it
  make a presentation about bees and an essay about wasps
  make a presentation about bees and email it to my teacher
  make a presentation on bees and then write a letter to the council
  make slides about bees, a quiz and a handout
  make a presentation about bees and play some music
  make a presentation about bees and remind me at five to print it
  don't make a presentation about bees
  do not create slides on this
  make a presentation about bees, no, never mind
  make a document about presentations
  make a video about slides
  create a presentation template folder
  new presentation
  create a new presentation
  make a blank presentation in PowerPoint
  can you make presentations about anything?
  can you make slides?
  build a deck on the back of my house
  build a wooden deck for the pool
  make me a deck of cards
  build a magic deck about goblins
  I need a presentation clicker for work
  I need the presentation on my desktop
  I need the slides that Anna sent
  I have to give a presentation on Monday
  I want to become better at making presentations
  I need to finish my presentation about bees
  save this presentation as a PDF
  convert this presentation to PDF
  convert this pdf to powerpoint
  put the presentation on the second monitor
  presentation about bees was great
  presentation on friday at 3
  slides on the left
  is the presentation about bees ready
  did you make the presentation about bees
  translate the slides into Spanish
  why did you make a presentation about bees
  order water slides for the garden
  every monday make a presentation about the numbers
  practise my presentation with me
  make a chart of these numbers
  set a timer for my presentation about bees
  make a presentation for tomorrow
  delete the presentation about bees
  make a model of a slide for the playground
  go to the next slide
  would you like a presentation about bees
  make the slides about bees shorter
  build a deck on a budget
  find slides about bees
  create a photo slideshow about my trip
`);

test('what plainly asks for a presentation', () => assert.deepEqual(wrong(FOR_IT, wants), []));
test('what is something else', () => assert.deepEqual(wrong(NOT_FOR_IT, (s) => !wants(s)), []));

const MADE = { tool: 'slides', title: 'Volcanoes', request: 'make me a presentation about volcanoes', source: 'title Volcanoes' };
const ON_WITH = list(`
  make slide 3 simpler
  darker theme
  use a darker theme
  add a chart of these numbers: 4, 8, 15
  notes for five minutes of talking
  make it shorter
  make it 8 slides
  swap slides 2 and 5
  add a slide about costs
  translate it into Spanish
  less text
  more pictures
  change the title to Mountains of Fire
  use our blue
  make the font bigger
  remove the last slide
  add my name on the first slide
  can you make slide 3 simpler
  please make the second slide shorter
  add speaker notes
  add a slide about music
  add a slide about window cleaning
  fewer bullet points
  bigger font
  make it more colourful
  make it more colorful and less wordy
  make it widescreen
  make it fit into ten minutes
  cut it down to 6 slides
  move slide 5 to the end
  delete slide 4
  split slide 4 into two
  merge slides 2 and 3
  use a light background
  give it a modern look
  change the background to dark blue
  replace the picture on slide 2
  add an agenda
  add a pie chart to slide 5
  add sources at the end
  remove the animations
  take out the quote
  make the titles bold
  change the colours to green and white
  rewrite the conclusion
  simplify slide 6
  shorten it a bit
  add slide numbers
  make it 4:3
  make it in German
  use bigger text
  put slide 5 first
  make it simpler for children
  use our logo
  make the presentation more formal
  now make it five minutes long
  add a timeline of the eruptions
  put a photo of Etna on slide 2
  add two more slides about safety
  shorter
`);
const NOT_ON = list(`
  make the window bigger
  add milk to my list
  make it louder
  make it warmer in here
  turn it off
  play the next slide show
  make it quieter
  make it brighter
  turn the volume down
  turn it down
  give me the weather
  take a screenshot
  move the window to the left
  add a meeting on friday
  add finish the slides to my to-do list
  add the presentation to my calendar
  put the presentation on my desktop
  put it on the second monitor
  move it to the other screen
  open slide 3
  go to slide 4
  change to the next slide
  send the presentation to Sam
  save the slides as a PDF
  print the slides
  close the presentation
  use dark mode
  make the taskbar darker
  make a poster for the party
  make me a presentation about bees
  make another presentation about wasps
  write an essay about volcanoes
  remind me to change slide 3
  change the wallpaper to a volcano
  change my password
  make the text on my screen bigger
  add a picture to the email
  add a table to my document
  use my headphones
  take notes
  take a note
  make a note about slides
  turn on the light
  turn the light blue
  put on some music
  more
  make it
  make it stop
  faster
  what is on slide 3
  how do I add a slide
  don't change slide 3
  make a folder for the slides
  remove the last song
  replace the word cat with dog in this document
  the presentation went well
  make the mouse pointer bigger
  delete the file
  add an alarm for seven
  translate this email into Spanish
`);

test('what goes on with the presentation that was just made', () => assert.deepEqual(wrong(ON_WITH, (s) => follows(s, MADE)), []));
test('what has nothing to do with it', () => {
  assert.deepEqual(wrong(NOT_ON, (s) => !follows(s, MADE)), []);
  assert.equal(follows('make slide 3 simpler', null), false);
  assert.equal(follows('make slide 3 simpler', { ...MADE, tool: 'blender' }), false);
});

test('the part lets each of them through to the tool', () => {
  // The first look in parts/craft.js is only a sieve; what it stops never gets to follows().
  const source = fs.readFileSync(path.join(__dirname, '../src/main/parts/craft.js'), 'utf8'), [, body, flags] = /^const ON = \/(.+)\/(\w*);$/m.exec(source), ON = new RegExp(body, flags);
  assert.deepEqual(wrong(ON_WITH, (s) => ON.test(s)), []);
});

test('what a wish says surely', () => {
  const NONE = { slides: 0, minutes: 0, where: '', theme: '', language: '', poster: false, wide: '' };
  for (const [text, more] of [
    ['make me a presentation about volcanoes', {}],
    ['I need ten slides on our Q3 numbers', { slides: 10 }],
    ['pptx on black holes, 6 slides', { slides: 6, where: 'powerpoint' }],
    ['make a 12-slide deck about tea', { slides: 12 }],
    ['make a ten slide PowerPoint about Rome', { slides: 10, where: 'powerpoint' }],
    ['make twenty-five slides on whales', { slides: 25 }],
    ['make a five minute presentation about bees', { minutes: 5 }],
    ['a presentation on bees, about 15 minutes long, with 10 slides', { slides: 10, minutes: 15 }],
    ['make slides for an hour long lecture on enzymes', { minutes: 60 }],
    ['slides for half an hour about rivers', { minutes: 30 }],
    ['create a deck in Google Slides about solar power', { where: 'google' }],
    ['make a presentation in Canva about food', { where: 'canva' }],
    ['prepare a PowerPoint for my thesis defence', { where: 'powerpoint' }],
    ['make a presentation comparing Google Slides and Canva presentations', { where: '' }],
    ['make a presentation about the history of PowerPoint', {}],
    ['make a presentation about bats with a dark theme', { theme: 'dark' }],
    ['make a presentation about dark matter', {}],
    ['make a presentation about the white house', {}],
    ['slides about snow on a light background', { theme: 'light' }],
    ['a minimalist presentation about chairs', { theme: 'minimal' }],
    ['make a presentation on the sea in a blue colour scheme', { theme: 'blue' }],
    ['write a presentation about the solar system in Spanish', { language: 'Spanish' }],
    ['make a presentation about women in French history', {}],
    ['make a presentation about the Spanish language', {}],
    ['make me a research poster about my study on sleep', { poster: true }],
    ['turn my thesis into a poster', { poster: true }],
    ['make a presentation about concert posters', {}],
    ['create a 16:9 presentation about Norway', { wide: '16:9' }],
    ['make a widescreen presentation about Norway in German, 8 slides', { slides: 8, language: 'German', wide: '16:9' }],
    ['make a 4:3 deck about old televisions', { wide: '4:3' }],
    ['make a presentation about the 7 wonders', {}],
  ]) assert.deepEqual(details(text), { ...NONE, ...more }, text);
});

test('what was pasted along is content, and a long text takes no time', () => {
  assert.ok(wants('make slides from these notes:\nwrite an email to Sam and remind me at five\ndon\'t forget the essay'));
  for (const bit of ['a', 'a ', 'make ', 'uh ', 'uh, ', 'make a presentation ', 'slides, ', 'very ', 'and a ', '1 ', 'slide 2 and ', 'about ', '"', ', ']) {
    for (const start of ['', 'make a presentation about ', 'make the ']) {
      const text = (start + bit.repeat(20000)).slice(0, 20000), t0 = performance.now();
      wants(text); follows(text, MADE); details(text);
      assert.ok(performance.now() - t0 < 50, `${start}${bit} took ${Math.round(performance.now() - t0)} ms`);
    }
  }
  for (const odd of [undefined, null, '', '   ', 7]) assert.deepEqual([wants(odd), follows(odd, MADE)], [false, false]);
});
