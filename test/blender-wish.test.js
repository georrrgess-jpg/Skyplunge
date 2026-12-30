'use strict';
// What people say about 3D: which sentences start work in Blender at once, which go on with the last thing, what it is for, and
// what Bob knows of Blender's own window.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wants, follows, purpose } = require('../src/main/craft/blender/wish');
const { understand } = require('../src/main/holo/phrases');
const { appOf, mentioned, advice, recipes, PROGRAMS, GUIDES } = require('../src/main/guides');
const { parseLine } = require('../src/main/parser');

const YES = [
  // Plain
  'make me a 3D model of a fox', 'model a wooden chair in blender', 'create a low poly island for my game', 'render a coffee mug in 3D',
  'make a 3D animation of a rocket launch', 'turn my logo into 3D', 'make a game asset of a sci-fi crate as fbx', 'open house.blend in blender and fix the normals', 'rig this character in blender', 'a turntable of a sneaker',
  // As people speak
  'um can you make me like a cute 3D fox', 'bob, i need a 3d model of an old lighthouse', 'could you please make a three D model of a teapot', 'Hey Bob, create a 3-D model of a vintage camera, please', 'can you do a 3 d dragon for me',
  'uh so could you maybe design me a low-poly tree', 'make me a, like, low poly forest scene', 'i want a 3D model of a medieval sword', 'We need a 3D character for our game', "I'd like a 3D render of a perfume bottle", 'i want you to make a three-dimensional model of a pirate ship',
  "let's make a 3D castle", 'Would you mind making a 3D model of a bakery?', 'please generate a 3d mesh of a sofa', 'make a 3D fox', 'can you create some low poly rocks', 'create a set of low poly mushrooms',
  // With the name of the program
  'make a donut in blender', 'open blender and make a snowman', 'use Blender to build a small village', 'in blender, model a coffee machine', 'Blender: a cosy cabin in the snow'.replace('Blender: a', 'Blender: make a'), 'create a cosy living room scene in Blender', 'animate a bouncing ball in blender',
  'make a 3D model of the human heart in Blender', 'sculpt a dragon head in blender', 'design a bracket with two holes in blender', 'I need a blender scene of a desert at night', 'build me a spaceship in blender', 'make a product animation of a watch in blender', 'texture my robot in blender', 'animate this character in blender', 'retopologize the dragon in blender',
  'make a bowl of soup in blender with 3D steam', 'recreate the golden gate bridge in blender', 'make a cartoon house in blender and render it in cycles',
  // Files
  'convert chair.obj to fbx', 'fix the normals in house.blend', 'render house.blend in 4k', 'take robot.fbx and animate it', 'open my chair.glb and make the legs longer', 'reduce the polygons of C:\\Models\\statue.stl to 5000', 'import lamp.glb into blender and light it nicely', 'add a chimney to house dot blend', 'make a turntable of car.fbx',
  // For games, printing, films
  'create a game-ready barrel', 'make a low poly car for unity', 'design a stylised 3D character for my Roblox game', 'make a 3D printable dragon', 'design a figurine of a knight for my 3D printer', 'create a small sculpture of an owl I can 3D print', 'make a gear shaped 3D logo for my game', 'model a 3D gear for my steampunk game', 'make a model of a castle for my game', 'create a 3D animation of the solar system', 'make a 3D model of a planet for my game',
  'make a 3D logo that says Nova', 'create 3D text saying hello world in gold', 'turn our logo into a 3D model', 'make my name in 3D', 'create a 3D scene with a campfire and two tents', 'do a 3D render of a modern kitchen', 'make a realistic apple in 3D', 'sculpt a bust of an old man', 'create a voxel style 3D city',
  'make a short 3D animated loop of a jellyfish', 'a 3D animation of a bouncing ball', 'a low poly scene of a farm', 'make a 3D model of a rubber duck as a glb', 'build a 3D model of a castle', 'build a low poly village', 'create a 3D version of my logo', 'design a 3D mascot for my coffee shop', 'make a 3D chess set', 'make a detailed 3d model of a treasure chest with gold coins and send me a render of it'.replace(' and send me a render of it', ''),
  'model a 3D wine glass', 'make a stylized 3D tree and give it orange leaves', 'make two 3D penguins, one with a red scarf', 'create a 3D model of the Eiffel Tower', 'create a 3D book cover scene with an open book',
];
const NO = [
  // Parts to print are for the workshop, see ../src/main/craft/tools/shape.js
  'design a phone stand I can 3D print', 'make a funnel for the 3d printer',
  // To look at, or to be told
  'explain the heart in 3D', 'show me a hologram of the earth', 'show me a 3D model of the heart', 'give me a 3D model of a water molecule', 'let me see a volcano in 3D', 'a 3D model of a castle', 'show me the solar system in 3D', 'build me a 3D castle', 'make a 3D model of the solar system', 'make me a 3D model of a DNA molecule', "I'd love a 3D model of the titanic", 'I want a 3D whale over my desk', 'create a 3D hologram of a turtle for me',
  'make a hologram of a skull', 'give me a 3D explanation of a toaster', 'make a 3D version of that', 'turn that into 3D', 'put it in 3D', 'make it 3D', 'cool, now do a 3D one', 'can I see this as a 3D model', 'explain how a volcano works in 3D',
  // Questions
  'how do I bevel in Blender', 'what does ctrl+r do in Blender', 'what is a 3D printer', 'is blender free', 'can you make 3D models?', 'how do I make a 3D model', 'what is the best way to make a donut in blender', 'can blender make animations', 'do you know how to rig a character in blender', 'why is my render black in blender', 'should I learn blender or maya',
  // The program and its window
  'open blender', 'install blender', 'open blender please', 'close blender', 'download blender', 'update Blender to the newest version', 'switch to blender', 'extrude this', 'press g', 'undo', 'extrude this in blender', 'press g in blender', 'undo that in blender', 'select all in blender', 'delete the cube in blender', 'make the cube bigger in blender', 'make this bigger in Blender', 'add a loop cut in blender', 'make a new collection in blender', 'create a new material in blender', 'open blender and press tab', 'make the text bigger in blender', 'make the roof darker in blender', 'open house.blend', 'open house.blend in blender', 'rename house.blend to home.blend', 'send house.blend to Anna',
  // In the kitchen and elsewhere
  'blend a smoothie recipe', 'put a blender on my shopping list', 'find me a good blender under 50 dollars', 'make a smoothie in the blender', 'make a banana smoothie with my blender', 'make a soup in blender', 'which blender should I buy',
  '3D films near me', 'play the 3D movie', 'buy 3D glasses', 'make a 3D chart in Excel', 'create a 3D pie chart of my expenses', 'open Paint 3D', 'draw a fox in paint 3d', 'open the 3D viewer', 'buy a 3D printer', 'my 3D printer is jammed', 'print a 3D model', 'open my 3D print file',
  'write a model for my essay', 'make a model for my essay', 'show me fashion models', 'compare car models', 'which AI model are you', 'make a business model for my shop', 'create a data model for my app', 'write a character for my story', 'create a character for my story', 'model the growth of my savings',
  // Pictures and papers
  'draw me a fox', 'render this page as PDF', 'draw a fox in 3D', 'make a picture of a 3D fox', 'make a 3D picture of a fox', 'create a low poly wallpaper of mountains', 'make a poster for my 3D printing club', 'write an essay about Blender', 'make a presentation about 3D printing', 'make a list of blender shortcuts', 'create a video about blender', 'make a folder for my 3D models', 'make a 3D button for my website', 'make me a 3D game', 'write a python script for blender', 'make the title 3D', 'create a note about the blender scene', 'make a tutorial on how to model a chair in blender',
  // For other tools
  'open tinkercad', 'make a 3D model of a box in tinkercad', 'design a phone stand in Fusion 360', 'write it in openscad', 'design a bracket I can 3D print', 'make a 3D printable box with a lid and four screw holes', 'create an STL of a 40 mm spacer', 'model a gear for 3D printing', 'make a raspberry pi case to 3D print', 'sculpt my abs',
  // More than one kind of wish, later, or not at all
  'make a 3D fox and write an essay about foxes', 'make a 3D model of a chair and email it to Anna', 'make a 3D logo, a beat and a poster', 'write an essay while you make a 3D fox', 'make a 3D fox tomorrow at 8 am', 'remind me to make a 3D model', 'make a 3D model', 'make me a 3D model please', 'make a game asset', "don't make a 3D model", 'never mind the 3D fox', 'search for 3D models of cars', 'find a free 3D model of a chair', 'download a 3D model of a tree', '',
];

test('a plain wish for something in 3D is heard at once', () => {
  assert.ok(YES.length >= 70, `${YES.length}`);
  assert.deepEqual(YES.filter((t) => !wants(t)), []);
});

test('what is meant for the hologram, the open window, the kitchen or another tool is left alone', () => {
  assert.ok(NO.length >= 70, `${NO.length}`);
  assert.deepEqual(NO.filter((t) => wants(t)), []);
});

test('the phrases of the hologram stay with it, unless they ask to make a model', () => {
  for (const t of ['show me a 3D model of a volcano', 'show me a duck in 3D', 'give me a 3D T rex', 'let me see Saturn in three dimensions', 'can I get a 3D model of a car', 'build a volcano in 3D', '3D explanation of a black hole', 'three dimensional view of a cell']) {
    assert.equal(understand(t)?.act, 'show', t);
    assert.ok(!wants(t), t);
  }
  assert.ok(wants('create a 3D model of the solar system for my game'));
});

const FOX = { title: 'Red fox', request: 'make me a 3D model of a fox', brief: 'a cute fox sitting', tool: 'blender' };
const GOES_ON = [
  'make the tail longer', 'give it a red scarf', 'now animate it', 'export it for unity', 'a bit darker', 'make it low poly', 'turn it around', 'from the side', 'add trees', 'can I get an stl', 'show it at sunset', 'less shiny', 'give him a hat', 'bigger ears',
  'make it bigger', 'Can you make the ears a bit bigger please?', 'remove the hat', 'change the colour to blue', 'put a hat on it', 'swap the scarf for a bow tie', 'make it look older', 'make it wave', 'its nose is too big', 'the legs are too thin', 'it looks too dark', 'more realistic', 'rotate it 90 degrees', 'use wood instead', 'add some snow', 'without the background', 'save it as glb', 'what about a green scarf',
  'nice, now add a second fox', 'move the camera closer', 'make the lighting softer', 'I need it as an fbx', 'render it in 4k', 'try it in gold', 'make him smile', 'same but in blue', 'show it from above', 'get rid of the scarf', 'give the fox glasses', 'rig it', 'closer', 'smoother please', 'can we have it in the snow', 'make the eyes glow', 'spin it slowly', 'add a wooden floor',
];
const GOES_NOT = [
  'make it louder', 'make the text bigger', 'add milk to my list', 'add a meeting', 'turn off the light', 'take a screenshot', 'make the window smaller', 'change the volume', 'turn it up', 'put it in my calendar', 'move this window', 'give me the weather',
  'turn it down', 'turn off the lights', 'dim the lights', 'add milk', 'add a reminder for five', 'make a note', 'put it on my shopping list', 'change the wallpaper on my desktop', 'make the font smaller', 'move the mouse', 'take a break', 'give me a minute', 'open the browser', 'what is a fox', 'how old do foxes get', 'write to Anna', 'play some music', 'it is too loud', 'the meeting is too long', 'make the title bold', 'remove the last paragraph', 'use Chrome', 'change my password', 'move the file to downloads', 'turn on bluetooth', 'make it full screen', 'thanks', 'it looks great', 'give the news', 'the weather is nice', 'add Anna to the meeting', 'replace the word fox with dog', 'make me a sandwich', 'stop', 'water', 'make the screen brighter', 'now play it', 'turn the kitchen lamp red', 'take me to the inbox', 'remove the second row', 'give me a break', 'try again tomorrow',
];

test('a change to the last thing is told from everything else', () => {
  assert.ok(GOES_ON.length >= 30 && GOES_NOT.length >= 30);
  assert.deepEqual(GOES_ON.filter((t) => !follows(t, FOX)), []);
  assert.deepEqual(GOES_NOT.filter((t) => follows(t, FOX)), []);
  assert.ok(!follows('make the tail longer', null) && !follows('make the tail longer', { ...FOX, tool: 'music' }));
  // What was spoken of when it was made is known, also when its name means something else on a desktop.
  assert.ok(follows('make the windows bigger', { title: 'Farmhouse', request: 'a 3D house with blue windows', brief: '', tool: 'blender' }));
  assert.ok(follows('make the letters thicker', { title: 'Hello', request: 'make 3D text with golden letters', brief: '', tool: 'blender' }));
});

test('what it is for is read from the wish', () => {
  const none = { for: '', formats: [], faces: 0, size: null, seconds: 0, clear: false, watch: false, file: '', engine: '' };
  const said = [
    ['make me a 3D model of a fox', {}],
    ['a low poly tree for unity under 5000 triangles', { for: 'game', formats: ['fbx'], faces: 5000 }],
    ['a crate for my Unreal game, ten thousand polys', { for: 'game', formats: ['fbx'], faces: 10000 }],
    ['a sword for Godot, max 1.5k tris', { for: 'game', formats: ['glb'], faces: 1500 }],
    ['a hat for Roblox with a poly count below 4,000', { for: 'game', formats: ['fbx'], faces: 4000 }],
    ['a barrel for my game', { for: 'game', formats: ['glb', 'fbx'] }],
    ['a sneaker for my website', { for: 'web', formats: ['glb'] }],
    ['a planet for three.js as gltf', { for: 'web', formats: ['glb'] }],
    ['a figurine I can 3D print', { for: 'print', formats: ['stl', '3mf'] }],
    ['a dragon for 3D printing as obj', { for: 'print', formats: ['obj'] }],
    ['a 10 second animation of a rocket', { for: 'animation', seconds: 10 }],
    ['a five-second turntable of a sneaker in 1080p', { for: 'animation', seconds: 5, size: [1920, 1080] }],
    ['animate a fish for half a minute', { for: 'animation', seconds: 30 }],
    ['a two minute fly-through of a castle', { for: 'animation', seconds: 120 }],
    ['render a coffee mug in 4k', { size: [3840, 2160] }],
    ['render a mug as a square image', { size: [1080, 1080] }],
    ['a square table with four chairs', {}],
    ['a 3D cat for an instagram story', { size: [1080, 1920] }],
    ['a low poly mountain wallpaper', { size: [3840, 2160] }],
    ['a phone wallpaper of a 3D cube', { size: [1080, 1920] }],
    ['render it at 1600 by 900 with cycles', { size: [1600, 900], engine: 'cycles' }],
    ['a red bicycle in eevee', { engine: 'eevee' }],
    ['two bicycles in the rain', {}],
    ['a 3D logo with a transparent background', { clear: true }],
    ['a mug without a background, 2048x2048', { clear: true, size: [2048, 2048] }],
    ['make a donut in blender and let me watch', { watch: true }],
    ['show me in Blender as you go', { watch: true }],
    ['build a robot live in Blender', { watch: true }],
    ['a wrist watch in 3D', {}],
    ['open C:\\Users\\me\\My Models\\house.blend and fix the normals', { file: 'C:\\Users\\me\\My Models\\house.blend' }],
    ['fix the normals in house.blend', { file: 'house.blend' }],
    ['open "my chair.glb" and add arm rests', { file: 'my chair.glb' }],
    ['open my chair.glb and convert it to fbx', { file: 'my chair.glb', formats: ['fbx'] }],
    ['render house dot blend', { file: 'house.blend' }],
    ['as fbx and glb', { formats: ['fbx', 'glb'] }],
    ['a stack of 100 usd in 3D', {}],
    ['a 3D object of twenty five thousand faces', { faces: 25000 }],
    ['a second fox next to the first', {}],
    ['a 1920x1080 render of a kitchen, about 8 seconds', { for: 'animation', size: [1920, 1080], seconds: 8 }],
  ];
  assert.ok(said.length >= 25);
  for (const [text, want] of said) assert.deepEqual(purpose(text), { ...none, ...want }, text);
});

test('what Bob knows of Blender’s window comes with it, short, and only where it is needed', () => {
  const blender = PROGRAMS.find((p) => p.key === 'blender'), front = { title: 'house.blend - Blender 5.0', exe: 'blender' };
  assert.equal(appOf(front), 'blender');
  for (const t of ['open blender', 'extrude this in Blender', 'why is the blender window black']) assert.deepEqual(mentioned(t), ['blender'], t);
  for (const t of ['put a blender on my shopping list', 'my blender is broken', 'mix it in the blender', 'a hand blender for soup']) assert.deepEqual(mentioned(t), [], t);
  assert.ok(blender.guide.length <= 470 && GUIDES.blender.length < 900);
  const first = (wish) => recipes('blender', wish)[0]?.text || '';
  for (const [wish, start] of [['extrude this by 2', /^Extrude/], ['add a loop cut in the middle', /^Loop cut/], ['round these edges', /^Bevel/], ['merge the doubles', /^Merge/], ['fill this hole', /^Holes/], ['why is this face black', /^Dark/], ['apply the scale', /^Apply/], ['mirror this half', /^Mirror/], ['add a solidify modifier', /^Modifier/],
    ['unwrap this', /^UVs/], ['make it look like glass', /^Material/], ['scatter some rocks', /^Geometry nodes/], ['rig this character', /^Rig/], ['paint the weights of the arm', /^Weights/], ['animate the door opening', /^Animation/], ['make the animation loop', /^Timing/], ['render the animation as a video', /^Video/], ['render this', /^Render:/],
    ['the picture is noisy', /^Render tab/], ['put the camera here', /^Camera/], ['light this scene', /^Light/], ['make it 5 cm wide', /^Size/], ['export it for unity', /^Export/], ['is it ready for 3D printing', /^For a printer/], ['run a python script', /^No code/]]) assert.match(first(wish), start, wish);
  assert.equal(first('what is this?'), '');
  assert.ok(advice({ front, texts: 'extrude this', wish: 'extrude this' }).length <= 3);
});

test('each key that the guide names is one that he can press', () => {
  const { guide, more, jobs } = PROGRAMS.find((p) => p.key === 'blender');
  const names = /^(?:[a-z0-9]|enter|tab|esc|home|delete|backspace|space|left|right|numadd|pagedown|f(?:[1-9]|1[0-2]))$/;
  let seen = 0;
  for (const line of [guide, ...more.map((m) => m[1]), ...jobs.map((j) => j[1])]) {
    for (const [, combo] of line.matchAll(/(?<![\w+])((?:(?:ctrl|alt|shift)\+)+[a-z0-9]+)\b/g)) {
      const [keys] = parseLine(`key ${combo}`).combos;
      assert.ok(names.test(keys.at(-1)), combo);
      seen++;
    }
    for (const [, one] of line.matchAll(/\bkey ([a-z0-9]|tab|f\d+)\b/g)) assert.equal(parseLine(`key ${one}`).op, 'key'), seen++;
  }
  assert.ok(seen > 60, `${seen}`);
  assert.deepEqual(parseLine('key g z 2 enter').combos, [['g'], ['z'], ['2'], ['enter']]);
});
