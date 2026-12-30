'use strict';
// What Bob knows of Google Slides, PowerPoint and Canva: the line for what was asked, and none for what only sounds like it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { advice, appOf, mentioned, recipes } = require('../src/main/guides');
const { known } = require('../src/main/know/said');
const { programs } = require('../src/main/know/slides');

const of = (key) => programs.find((p) => p.key === key);
const WINDOWS = {
  gslides: { title: 'Bees - Google Slides - Google Chrome', exe: 'chrome' },
  powerpoint: { title: 'Bees.pptx - PowerPoint', exe: 'powerpnt' },
  canva: { title: 'Bee poster - Canva - Google Chrome', exe: 'chrome' },
};

const WISHES = {
  gslides: [
    ['update all the charts from the sheet', /^Linked with Sheets/], ['change the blue colour everywhere to dark green', /^One colour everywhere/], ['use the theme from another presentation', /^Theme of another/],
    ['put our logo on every slide', /^Every slide at once/], ['insert a timeline', /^Diagram/], ['make the slides 4:3', /^Slide size/], ['number the slides', /^Slide numbers/], ['skip this slide', /^Leaving one out/],
    ['import three slides from my old deck', /^Slides from another/], ['move slide 4 before slide 2', /^Moving/], ['delete the empty slide', /^Deleting/], ['add guides 2 cm from the edge', /^Guides/],
    ['space these three boxes evenly', /^Same distances/], ['align these boxes to the left', /^Lining up/], ['make the picture exactly 8 cm wide', /^Exact size/], ['rotate the arrow by 45 degrees', /^Turning/],
    ['bring the logo to the front', /^What covers/], ['crop the photo', /^Cropping/], ['put the photo in a circle', /^Cropping/], ['reset the image', /^Picture as it was/], ['make the picture more transparent', /^Look of a picture/],
    ['replace this picture with another one', /^Other picture/], ['write alt text for the picture', /^Alt text/], ['change the background to white', /^Background/], ['add a video from youtube', /^Video/], ['add music to the first slide', /^Sound/],
    ['insert a table with three columns', /^Table/], ['let the bullets come in one by one', /^Point by point/], ['add a fade transition between the slides', /^Transition/], ['link this word to slide 7', /^Link/],
    ['write speaker notes for this slide', /^Speaker notes/], ['open presenter view', /^Presenter view/], ['turn on captions while I present', /^Captions/], ['let it play by itself in a loop', /^By itself/],
    ['start the presentation', /^Presenting/], ['replace 2025 with 2026 everywhere', /^Replace everywhere/], ['make the text bigger', /^Text size/], ['change the font to Roboto', /^Font/], ['share it with Anna', /^Sharing/],
    ['show me the version history', /^Earlier versions/], ['print handouts with four slides per page', /^Handouts/], ['download it as a pdf', /^Other format/], ['make a presentation about bees', /^A whole deck/], ['pick a nicer theme', /^Look/],
  ],
  powerpoint: [
    ['use morph between these two', /^Morph/], ['add a summary zoom', /^Zoom/], ['replace the fonts in the whole deck', /^Font of the whole/], ['embed the fonts', /^Taking the fonts/], ['use our brand colours', /^Colours of the whole/],
    ['take the colour from the logo', /^Colour from the slide/], ['put the logo on every slide', /^Every slide at once/], ['add slide numbers and a footer', /^Numbers and footer/], ['split the deck into sections', /^Sections/], ['hide this slide', /^Leaving one out/],
    ['make a custom show for the board', /^Some slides only/], ['bring in slides from another presentation', /^Slides from another/], ['open the selection pane', /^Selection pane/], ['distribute the boxes evenly', /^Same distances/],
    ['align these pictures at the top', /^Lining up/], ['make both boxes the same size', /^Exact size/], ['merge the two shapes', /^Merging/], ['group these', /^Grouping/], ['copy the formatting to the other box', /^Same look/],
    ['remove the background of the picture', /^Without background/], ['crop the picture to a circle', /^Cropping/], ['check the accessibility', /^Accessibility/], ['the file is too big, compress it', /^Smaller file/], ['edit the chart data', /^Numbers of a chart/],
    ['paste the table from excel so it stays linked', /^From Excel/], ['record my voice for the presentation', /^Recording/], ['turn this list into smart art', /^Bullets into/], ['add an equation', /^Formula/],
    ['show the points one at a time', /^Point by point/], ['loop the slide show at the stand', /^By itself/], ['turn on subtitles', /^Captions/], ['start in presenter view', /^Presenter view/], ['print handouts', /^Handouts/], ['export it as a video', /^As a video|^Other format/],
    ['save it as a pdf', /^Other format/], ['add a comment for Tom', /^Comment/], ['protect it with a password', /^Protecting/], ['change the layout to two columns', /^Layout/], ['ask designer for ideas', /^Look/],
  ],
  canva: [
    ['remove the background from this photo', /^Background away.*paid/], ['resize this for instagram', /^Other size.*paid/], ['use our brand colours', /^Brand/], ['make a certificate for each name on my list', /^One design for each row/], ['go back to an earlier version', /^Earlier versions/],
    ['download it with a transparent background', /^Without background as a file/], ['download this poster for printing with bleed', /^For printing/], ['download it as powerpoint', /^As PowerPoint/], ['export it as an mp4', /^Moving/], ['download only page 3', /^Some pages/],
    ['download as png', /press Share, press Download/], ['import my powerpoint', /^A file into Canva/], ['turn my doc into a presentation', /^A Canva Doc/], ['upload my own photo', /^Own files/], ['show the margins', /^Guides/],
    ['tidy up these icons', /^Same distances/], ['center the title on the page', /^Lining up/], ['make the box 400 px wide', /^Exact numbers/], ['send the shape to the back', /^What covers/], ['lock the logo', /^Locking/],
    ['put the photo in a circle', /^Frame/], ['make a photo collage', /^Collage/], ['set the photo as background', /^Background/], ['make the picture black and white', /^Look of a picture/], ['change this colour everywhere', /^One colour everywhere/],
    ['give it a different colour palette', /^Whole look/], ['curve the text', /^Effects for text/], ['open grid view', /^Overview/], ['delete the last page', /^Deleting pages/], ['add a new page', /^New page/],
    ['animate the title', /^Animation/], ['make the points appear on click', /^Point by point/], ['start a canva live session', /^Canva Live/], ['present it with presenter view', /^Presenter view/], ['add a bar chart', /^Chart/],
    ['add a qr code', /^QR code/], ['link the button to our website', /^Link/], ['share the design with Tom', /^Sharing/], ['put the design in a folder', /^Folder/], ['make a poster for the school fair', /^Start from a template/],
  ],
};

// Said near a deck or about something else altogether: no line about slides may come of it.
const NOT = [
  'my son fell off the slide at the playground', 'the playground has two slides and a swing', 'the shares slid by two percent today', 'what is the capital of Peru', 'tell me a joke', 'how was your day',
  'what time is it', 'she is a great presenter on the radio', 'the kids slide down the hill in winter', 'he let the matter slide', 'how old is the queen of Denmark', 'the background of this story is sad',
  'who won the match last night', 'is it going to rain', 'I am in the middle of the lake', 'the group is meeting at five', 'our group won the game', 'the band is in transit', 'what a lovely picture', 'this is a nice colour',
  'the photo on my phone is from Rome', 'he is a cartoon character', 'my back hurts', 'I need a break', 'what does the word morphology mean', 'how do you say thank you in French', 'the table in the kitchen is broken',
  'a chart topper from the eighties', 'the video was funny', 'the music is too loud', 'call the dentist', 'I was present at the meeting', 'thanks, that was a present for my wife', 'the train goes at nine', 'the notes of the piano are off',
  'how many calories are in a banana', 'the frame of my bike is bent', 'I locked myself out of the house', 'the crops failed this year', 'the page boy brought the rings', 'why is the sky blue', 'my trash was not picked up',
];

test('each wish finds the line it needs, among at most three', () => {
  for (const [key, list] of Object.entries(WISHES)) {
    assert.ok(list.length >= of(key).jobs.length * 0.3, key);
    for (const [wish, way] of list) {
      const asked = known(wish), told = recipes(key, asked).map((r) => r.text);
      assert.ok(told.some((t) => way.test(t)), `${key} | ${wish} got ${JSON.stringify(told)}`);
      const all = recipes(key, asked, 99);
      assert.ok(all.length <= 3, `${key} | ${wish} brings ${all.length}: ${all.map((r) => r.text.slice(0, 20))}`);
      assert.match(advice({ front: WINDOWS[key], texts: wish, wish }).map((l) => l.text.replace(/^\[How to\. /, '')).join('\n'), new RegExp(way.source, 'm'), wish);
    }
  }
});

test('what only sounds like it brings no line', () => {
  assert.ok(NOT.length >= 40);
  for (const said of NOT) {
    assert.deepEqual(mentioned(said), [], said);
    for (const p of programs) assert.deepEqual(recipes(p.key, known(said), 99).map((r) => r.text.slice(0, 40)), [], `${p.key} | ${said}`);
  }
});

test('there is enough of it, and each line is short', () => {
  for (const [key, least] of [['gslides', 40], ['canva', 40], ['powerpoint', 35]]) {
    const p = of(key);
    assert.ok(p.jobs.length >= least, key);
    assert.ok(p.guide.length <= 470, `${key} ${p.guide.length}`);
    for (const [re, text] of [...p.jobs, ...p.more]) {
      assert.ok(re === null || (re instanceof RegExp && !re.global), text);
      assert.ok(text.length < 330, `${key} ${text.length}: ${text}`);
    }
    assert.equal(new Set(p.jobs.map((j) => j[1])).size, p.jobs.length);
  }
});

test('no line is hidden for good behind the ones before it', () => {
  // Each line has a wish of its own above, or here, that brings it among the first two.
  for (const [key, wish, way] of [
    ['gslides', 'group these shapes together', /^Grouping/], ['gslides', 'give this box a shadow', /^Effects/], ['gslides', 'draw an arrow', /^Shape/], ['gslides', 'let the title fly in', /^Animation/], ['gslides', 'convert the pptx to google slides', /^A PowerPoint file/],
    ['gslides', 'make it available offline', /^Without internet/], ['gslides', 'copy the formatting', /^Same look/], ['gslides', 'use a template', /^Ready-made/], ['gslides', 'record the presentation', /^Recording/], ['gslides', 'change the layout', /^Layout/],
    ['gslides', 'turn this into a video', /^As a video/], ['gslides', 'make the title red', /^Colour of one/], ['gslides', 'put a black border around the picture', /^Border/],
    ['powerpoint', 'make the title red', /^Colour of one/], ['powerpoint', 'put a black border around the picture', /^Border|^Picture/], ['powerpoint', 'flip the picture', /^Turning/], ['powerpoint', 'make a slide out of my word outline', /^From an outline/], ['powerpoint', 'insert icons', /^Icons/], ['powerpoint', 'draw a circle', /^Shape/], ['powerpoint', 'proofread the slides', /^Proofread/],
    ['canva', 'add page numbers', /^Page numbers/], ['canva', 'make the title red', /^Colour of one/], ['canva', 'add a picture of a bee', /^Finding things/], ['canva', 'rename the design', /^Name/], ['canva', 'I deleted my design', /^Deleted designs/], ['canva', 'write alt text', /^Alt text/], ['canva', 'translate it into French', /^Translate/], ['canva', 'order 50 cards', /^Ordering/], ['canva', 'start with a custom size', /^Own size/],
    ['canva', 'find a sticker of a bee', /^Finding things/], ['canva', 'add music', /^Sound/], ['canva', 'record the presentation', /^Recording/], ['canva', 'schedule this on instagram', /^Out into/],
  ]) assert.ok(recipes(key, known(wish)).some((r) => way.test(r.text)), `${key} | ${wish} got ${JSON.stringify(recipes(key, known(wish)).map((r) => r.text))}`);
});

test('he makes sure of the slide and the box before he types', () => {
  for (const [key, window] of Object.entries(WINDOWS)) {
    assert.equal(appOf(window), key);
    assert.match(of(key).guide, /(?=.*esc\b)(?=.*handles)(?=.*number|.*marked)/s);
    assert.match(advice({ front: window, texts: 'change the title of slide 4 to Honey' }).map((l) => l.text).join('\n'), /number.*`read` afterwards and compare/s);
  }
});

test('what is paid for is said to be so before it is used', () => {
  for (const [wish, way] of WISHES.canva.filter(([w]) => /remove the background|resize|earlier version|transparent background/.test(w))) assert.match(recipes('canva', known(wish)).find((r) => way.test(r.text)).text, /paid plans/, wish);
  assert.match(of('canva').guide, /cost money: say so before/);
});

test('a file that one program made is still in the window it is shown in', () => {
  for (const [title, key] of [['Talk.pptx - Google Slides', 'gslides'], ['Talk.pptx - Canva', 'canva'], ['Talk.pptx - PowerPoint', 'powerpoint'], ['Talk.pptx - Google Drive', 'gdrive'], ['canva templates - Google Search', 'web']]) assert.equal(appOf({ title: `${title} - Google Chrome`, exe: 'chrome' }), key, title);
});
