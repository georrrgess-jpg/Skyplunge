'use strict';
// What Bob knows of Photoshop and its neighbours: the right line for what people say, and none for anything else.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { appOf, mentioned, advice, recipes, PROGRAMS } = require('../src/main/guides');
const { known } = require('../src/main/know/said');

const PHOTOSHOP = {
  'remove the background': /^Background away/, 'cut him out': /^Background away/, 'make the background transparent': /^Background away/, 'get rid of the background behind her': /^Background away/, 'can you cut out the hair properly': /^Hair/, 'select her hair': /^Hair/,
  'replace the sky': /^Sky/, 'the sky is boring give me a sunset sky': /^Sky/, 'change the background colour to blue': /^New background/, 'make the background white': /^New background/, 'put a different background behind them': /^New background/, 'select the car': /^Selecting/, 'invert the selection': /^Selecting/,
  'resize it for the web': /^Size/, 'make this 1080 pixels wide': /^Size/, 'make the picture smaller': /^Size/, 'crop it to 4:5': /^Crop/, 'crop this square': /^Crop/, 'straighten the photo': /^Straighten/, 'the horizon is crooked': /^Straighten/, 'fix the perspective of the building': /^Perspective/,
  'make the canvas bigger': /^Canvas/, 'add more space around it': /^Canvas/, 'extend the picture on the left': /^Extend/, 'upscale this photo': /^Enlarge/, 'flip it horizontally': /^Turn or mirror/, 'mirror the photo': /^Turn or mirror/,
  'brighten the photo': /^Light/, 'it is too dark': /^Light/, 'give it more contrast': /^Light/, 'fix the white balance': /^White balance/, 'it looks too yellow': /^White balance/, 'make it black and white': /^Black and white/, 'change the colour of the car to red': /^Another colour/, 'make her dress green': /^Another colour/, 'recolour the shoes': /^Another colour/,
  'whiten the teeth': /^Teeth/, 'remove the pimple on his chin': /^Spots/, 'remove the spot on the wall': /^Spots/, 'remove the person in the back': /^Remove something/, 'take out the power lines': /^Remove something/, 'erase that car': /^Remove something/, 'use generative fill to add a hat': /^Generative Fill/, 'add a dog to the photo': /^Generative Fill/,
  'sharpen it': /^Sharpen/, 'blur the background': /^Blurred background/, 'make the background out of focus': /^Blurred background/, 'blur the number plate': /^Blur a part/, 'add a vignette': /^Vignette/, 'reduce the noise': /^Noise/, 'add some film grain': /^Noise/,
  'start a new document': /^New file/, 'put text on a path': /^Text on a path/, 'write the text around the circle': /^Text on a path/, 'put the text behind the person': /^Text behind/, 'curve the text': /^Curved text/, 'make curved text': /^Curved text/, 'outline the text': /^Outline/, 'add a stroke': /^Outline/, 'add a drop shadow': /^Drop shadow/, 'put a gradient on the title': /^Gradient/,
  'put the photo inside the letters': /^Picture in letters/, 'make a clipping mask': /^Picture in letters/, 'add a layer mask': /^Layer mask/, 'what blend mode makes the white go away': /^Blend modes/, 'turn it into a smart object': /^Smart object/, 'put my design in this mockup': /^Mockup/, 'align these layers': /^Align/, 'centre the logo': /^Align/, 'show the grid': /^Guides/, 'add guides': /^Guides/, 'make an artboard for a story': /^Artboards/,
  'export it as a transparent png': /^Transparent PNG/, 'save it as png': /^Transparent PNG/, 'save it as a small jpg': /^Small JPG/, 'the file is too big for email': /^Small JPG/, 'make a pdf for the print shop': /^PDF for print/, 'add 3 mm bleed': /^PDF for print/, 'convert it to cmyk': /^CMYK/, 'convert to srgb': /^Colour profile/, 'the colours look different online': /^Colour profile/,
  'resize all the photos in this folder': /^Many files/, 'do a batch': /^Many files/, 'record an action': /^Action/, 'make a contact sheet': /^Contact sheet/, 'smooth the skin a little': /^Skin/, 'retouch this portrait': /^Skin/, 'dodge and burn the face': /^Dodge and burn/, 'remove the dust and scratches': /^Dust/, 'restore this old photo': /^Dust/, 'make a double exposure': /^Double exposure/, 'match the colours of the other photo': /^Match colours/, 'harmonize it': /^Match colours/,
  'use liquify on the shirt': /^Liquify/, 'make her slimmer': /^Liquify/, 'make an animated gif': /^GIF/, 'undo the last three steps': /^Back/, 'go back to the original': /^Back/, 'photoshop crashed and i did not save': /^After a crash/, 'recover my unsaved file': /^After a crash/, 'install this font': /^New font/, 'it says missing fonts': /^Missing fonts/,
  'my layers panel is gone': /^Layers panel/, 'where are my layers': /^Layers panel/, 'my tools are gone': /^All back in place/, 'reset the workspace': /^All back in place/, 'change the text to hello': /^Text:/, 'make the title bigger': /^Text:/, 'make the colours more vibrant': /^Stronger colours/, 'make the photo pop': /^Stronger colours/, 'make it sepia': /^Old look/, 'fix the red eyes': /^Red eyes/, 'put me on the beach': /^Into another picture/, 'merge these two photos': /^Into another picture/, 'add a watermark': /^Watermark/, 'remove the watermark': /^Remove something/,
  'draw a red circle': /^Shapes/, 'round the corners': /^Shapes/, 'add a white border': /^Frame/, 'make it look like a painting': /^Painted look/, 'duplicate the layer': /^Layers:/, 'make a new layer': /^Layers:/, 'write happy birthday at the top': /^Text:/, 'i want the background gone': /^Background away/, 'make the image square': /^Crop/, 'merge the layers': /^Merging/, 'it won’t let me paint': /^Nothing works/,
};
const NONE = ['what is this?', 'how are you', 'open the file', 'close it', 'thanks', 'zoom in', 'play some music', 'what time is it', 'write an email to Anna', 'say that again', 'is that good', 'set a timer for ten minutes', 'open chrome', 'read it to me', 'what do you think of it', 'turn the volume down'];
const first = (key, wish, w) => recipes(key, known(wish), 2, w)[0]?.text || '';

test('Photoshop: what people say finds the right line first', () => {
  assert.ok(Object.keys(PHOTOSHOP).length >= 40);
  const wrong = Object.entries(PHOTOSHOP).filter(([wish, line]) => !line.test(first('photoshop', wish))).map(([wish, line]) => `${wish}: ${first('photoshop', wish).slice(0, 40) || 'nothing'} (${line})`);
  assert.deepEqual(wrong, []);
});

test('nothing is sent along when nothing of the kind is asked', () => {
  for (const key of ['photoshop', 'gimp', 'photopea', 'illustrator', 'affinity', 'krita', 'inkscape', 'lightroom']) {
    assert.deepEqual(NONE.filter((wish) => first(key, wish)).map((wish) => `${wish}: ${first(key, wish).slice(0, 40)}`), [], key);
  }
});

test('every line of Photoshop is found by something that people say', () => {
  const jobs = PROGRAMS.find((p) => p.key === 'photoshop').jobs;
  const never = jobs.filter(([, line]) => !Object.values(PHOTOSHOP).some((re) => re.test(line))).map(([, line]) => line.slice(0, 30));
  assert.deepEqual(never, []);
  assert.ok(jobs.length >= 40);
});

test('what costs credits, is lost for good or changes a person is said', () => {
  const line = (wish) => first('photoshop', wish);
  for (const wish of ['use generative fill to add a hat', 'extend the picture on the left', 'upscale this photo']) assert.match(line(wish), /credits.*(?:ask|confirm)/i, wish);
  assert.match(line('go back to the original'), /ask first/);
  assert.match(line('convert it to cmyk'), /lost for good/);
  assert.match(line('make her slimmer'), /does not change the body or face/);
});

test('the neighbours are recognised, and each knows its own ways', () => {
  for (const [exe, key] of Object.entries({ photoshop: 'photoshop', 'gimp-3.0': 'gimp', 'gimp-3': 'gimp', 'gimp-2.10': 'gimp', illustrator: 'illustrator', affinity: 'affinity', designer: 'affinity', photo: 'affinity', publisher: 'affinity', krita: 'krita', inkscape: 'inkscape', lightroom: 'lightroom', photos: 'photos' })) assert.equal(appOf({ title: 'x', exe }), key, exe);
  for (const [title, key] of Object.entries({ 'Photopea | Online Photo Editor': 'photopea', 'Photopea tutorial for beginners - YouTube': 'youtube', 'How to use GIMP - Google Search': 'web' })) assert.equal(appOf({ title: `${title} - Google Chrome`, exe: 'chrome' }), key, title);
  const said = { 'open gimp': ['gimp'], 'draw it in krita': ['krita'], 'trace this in inkscape': ['inkscape'], 'open affinity photo': ['affinity'], 'export it from lightroom': ['lightroom'], 'open illustrator': ['illustrator'], 'i am an illustrator': [], 'she has an affinity for cats': [], 'open photopea': ['photopea'] };
  for (const [text, keys] of Object.entries(said)) assert.deepEqual(mentioned(text), keys, text);
  const own = {
    gimp: { 'remove the background': /^Background away/, 'save it as a png': /^(?:Export|Background)/, 'crop this': /^Crop/, 'make it brighter': /^Light/, 'remove the spot': /^Mending/ },
    photopea: { 'remove the background': /^Background away/, 'export it as png': /^Export/, 'crop it': /^Crop/ },
    illustrator: { 'trace this logo': /^Picture to vectors/, 'turn the text into outlines': /^Text to shapes/, 'export it as svg': /^Export/, 'make a pdf with bleed': /^PDF/ },
    affinity: { 'export it as a pdf': /^Export/, 'cut out the dog': /^Cutting out/, 'resize it': /^Size/ },
    krita: { 'my pen has no pressure': /^Pen/, 'make the canvas bigger': /^Size/, 'export as png': /^Export/ },
    inkscape: { 'trace this picture': /^Picture to vectors/, 'fit the page to the drawing': /^Page/, 'export as png': /^Export/ },
  };
  for (const [key, list] of Object.entries(own)) for (const [wish, line] of Object.entries(list)) assert.match(first(key, wish), line, `${key}: ${wish}`);
});

test('the two Lightrooms are told apart by their title', () => {
  const classic = { exe: 'lightroom', title: 'Lightroom Catalog-v14 - Adobe Photoshop Lightroom Classic - Develop' }, cloud = { exe: 'lightroom', title: 'Lightroom' };
  assert.match(first('lightroom', 'export these', classic), /ctrl\+shift\+e/);
  assert.match(first('lightroom', 'export these', cloud), /key shift\+e/);
  assert.match(first('lightroom', 'same look for all of these', classic), /ctrl\+shift\+c/);
  const told = advice({ front: cloud, texts: 'brighten this photo' }).map((l) => l.text).join('\n');
  assert.match(told, /Cloud keys/);
  assert.doesNotMatch(told, /Classic keys/);
});

test('each has between 6 and 17 jobs, and costs little', () => {
  for (const key of ['gimp', 'photopea', 'illustrator', 'affinity', 'krita', 'inkscape', 'lightroom']) {
    const { jobs } = PROGRAMS.find((p) => p.key === key);
    assert.ok(jobs.length >= 6 && jobs.length <= 17, `${key} ${jobs.length}`);
  }
  for (const wish of Object.keys(PHOTOSHOP)) assert.ok(advice({ front: { exe: 'photoshop', title: 'a.psd @ 100%' }, texts: wish }).reduce((n, l) => n + l.text.length, 0) < 1500, wish);
});
