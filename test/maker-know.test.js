'use strict';
// What Bob is told in the programs of makers: the right program for each window, the line that the request needs, and not more than that.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { advice, appOf, mentioned } = require('../src/main/guides');
const { programs } = require('../src/main/know/maker');
const { tokens } = require('./know-bench');

const chrome = (t) => [`${t} - Google Chrome`, 'chrome'], edge = (t) => [`${t} - Personal - Microsoft\u200b Edge`, 'msedge'];
const solid = chrome('3D design Phone stand - Tinkercad'), circuit = chrome('Circuit design Traffic light - Tinkercad');
// [[title, exe], what is said, the program, what has to be in the advice, what must not be]
const CASES = [
  [solid, 'make a box with a lid, 80 by 50 by 30 millimetres', 'tinkercad', /craft shape: WISH.*key r, click the front left corner/s, /`holes`/],
  [solid, 'import the STL from my downloads', 'tinkercad', /press Import.*25 MB/],
  [solid, 'bring in our logo as an svg', 'tinkercad', /SVG under 4 MB/],
  [solid, 'export this for my 3D printer', 'tinkercad', /press Export.*STL for a printer/],
  [solid, 'cut a hole through the middle', 'tinkercad', /key h, select both with shift, key ctrl\+g/],
  [solid, 'put five of these in a row, ten millimetres apart', 'tinkercad', /ctrl\+d again repeats/],
  [solid, 'centre the cylinder on the box', 'tinkercad', /key l, click the black dots/],
  [solid, 'move it exactly 12 mm to the right', 'tinkercad', /Exact places: key r/],
  [solid, 'round off the edges', 'tinkercad', /Radius and Steps for a Box/],
  [solid, 'write my name on it as raised letters', 'tinkercad', /search Text in the shapes/],
  [edge('3D design Copy of Castle | Tinkercad'), 'my bed is bigger than this workplane', 'tinkercad', /Edit Grid/],
  [chrome('Login - Tinkercad'), 'open my last design', 'tinkercad', /tinkercad\.com\/dashboard/],
  [solid, 'build me a little castle', 'tinkercad', /craft shape: WISH/],
  [circuit, 'make an LED blink on pin 13', 'tinkercircuits', /craft circuit: WISH.*change Blocks to Text/s, /workplane/],
  [circuit, 'connect the red wire to five volts', 'tinkercircuits', /click empty canvas for each bend/],
  [circuit, 'why does the light not work', 'tinkercircuits', /Finding a fault/],
  [circuit, 'show me the parts list', 'tinkercircuits', /component list/],
  [circuit, 'open the serial monitor', 'tinkercircuits', /bottom of the code panel/],
  [['Bracket v3* - Autodesk Fusion', 'fusion360'], 'extrude this by 10 mm', 'fusion', /e extrude/],
  [['Bracket v3 - Autodesk Fusion', 'fusion360'], 'add four holes for M3 screws', 'fusion', /then h: Countersink/],
  [['Bracket v3 - Autodesk Fusion', 'fusion360'], 'save this as an STL', 'fusion', /Save As Mesh/],
  [['Case v1 - Autodesk Fusion', 'fusion360'], 'hollow out the box', 'fusion', /Shell, click the face/],
  [['Hinge v1 - Autodesk Fusion', 'fusion360'], 'assemble the two parts with a hinge', 'fusion', /New Component/],
  [chrome('Gear housing | Part Studio 1'), 'export it as STEP', 'onshape', /right-click the part under Parts/],
  [chrome('Onshape'), 'put a mate between these parts', 'onshape', /Fastened, Revolute, Slider/],
  [['SOLIDWORKS Premium 2025 - [Plate.SLDPRT]', 'sldworks'], 'add a hole for an M6 bolt', 'solidworks', /Hole Wizard/],
  [['SOLIDWORKS Premium 2025 - [Plate.SLDPRT]', 'sldworks'], 'make a drawing with three views', 'solidworks', /Make Drawing from Part/],
  [['SOLIDWORKS - [Plate.SLDPRT]', 'sldworks'], 'round these edges by 2 mm', 'solidworks', /Fillet: 2 mm/],
  [['Unnamed1 - FreeCAD 1.0.2', 'freecad'], 'why is my sketch red', 'freecad', /one constraint too many/],
  [['Unnamed1 - FreeCAD 1.0.2', 'freecad'], 'export this for printing as an stl', 'freecad', /click the Body itself/],
  [['Unnamed1 - FreeCAD 1.0.2', 'freecad'], 'make the box hollow', 'freecad', /Thickness, 2 mm/],
  [['box.scad - OpenSCAD', 'openscad'], 'export the stl', 'openscad', /f7 exports the STL/],
  [['lamp — KiCad 9.0', 'kicad'], 'export the gerber files for JLCPCB', 'kicad', /Generate Drill Files/],
  [['lamp [lamp/] — Schematic Editor', 'eeschema'], 'run the ERC and fix the errors', 'kicad', /PWR_FLAG/],
  [['lamp — PCB Editor', 'pcbnew'], 'add a ground plane', 'kicad', /Draw Filled Zones, net GND/],
  [['lamp — PCB Editor', 'pcbnew'], 'update the board from the schematic', 'kicad', /f8/],
  [['Untitled Sketch.fzz - Fritzing - [Breadboard View]', 'fritzing'], 'export this as a picture', 'fritzing', /as Image/],
  [chrome('sketch.ino - Wokwi ESP32, STM32, Arduino Simulator'), 'add a button on pin 2', 'wokwi', /diagram\.json with `paste`/],
  [['Blink | Arduino IDE 2.3.4', 'arduino ide'], 'upload it', 'arduinoide', /ctrl\+u uploads/],
  [['Blink | Arduino IDE 2.3.4', 'arduino ide'], 'it says access is denied when I upload', 'arduinoide', /close other serial monitors/],
  [['Blink | Arduino IDE 2.3.4', 'arduino ide'], 'avrdude is not in sync, fix it', 'arduinoide', /Old Bootloader/],
  [['Blink | Arduino IDE 2.3.4', 'arduino ide'], 'install the library for the servo', 'arduinoide', /ctrl\+shift\+i/],
  [['Blink | Arduino IDE 2.3.4', 'arduino ide'], 'the serial monitor shows garbage', 'arduinoide', /baud rate/],
  [['cube - UltiMaker Cura', 'ultimaker-cura'], 'add supports', 'cura', /overhangs over 50 degrees/],
  [['cube - UltiMaker Cura', 'ultimaker-cura'], 'make it stronger', 'cura', /5 walls before more infill/],
  [['cube - UltiMaker Cura', 'ultimaker-cura'], 'send it to the printer', 'cura', /confirm, and the bed must be empty/],
  [['cube.stl - PrusaSlicer-2.9.1', 'prusa-slicer'], 'lay it flat on this face', 'prusaslicer', /f, then click the face/],
  [['cube.stl - PrusaSlicer-2.9.1', 'prusa-slicer'], 'the lid does not fit, it is too tight', 'prusaslicer', /0\.2 mm tight/],
  [['Untitled - Bambu Studio', 'bambu-studio'], 'print it on my printer', 'bambu', /which AMS slot|confirm before Send/, /mask/],
  [['Untitled - Bambu Studio', 'bambu-studio'], 'the corners come off the bed', 'bambu', /Outer brim only/],
  [['Untitled - OrcaSlicer', 'orca-slicer'], 'arrange all the parts on the plate', 'bambu', /shift\+a arranges/],
];

test('each window of a maker gets its own guide, with the line that the request needs', () => {
  assert.ok(CASES.length >= 40);
  let sum = 0, most = 0;
  for (const [[title, exe], text, app, must, not] of CASES) {
    const front = { title, exe }, said = advice({ front, texts: text, wish: text }).map((l) => l.text).join('\n');
    assert.equal(appOf(front), app, title);
    assert.match(said, must, `${title} | ${text}`);
    if (not) assert.doesNotMatch(said, not, `${title} | ${text}`);
    sum += tokens(said);
    most = Math.max(most, tokens(said));
  }
  assert.ok(sum / CASES.length < 200, `${sum / CASES.length} tokens on average`);
  assert.ok(most < 340, `${most} tokens`);
});

test('what is said names the right one, also with something else in front', () => {
  for (const [text, key] of [
    ['open Tinkercad and make a keyring', 'tinkercad'], ['build a circuit with an Arduino in Tinkercad', 'tinkercircuits'], ['make an LED blink in tinker cad', 'tinkercircuits'], ['simulate it in Tinkercad with a servo', 'tinkercircuits'],
    ['draw it in Fusion 360', 'fusion'], ['open KiCad', 'kicad'], ['slice it in Cura', 'cura'], ['open it in Bambu Studio', 'bambu'], ['upload the sketch to my Arduino', 'arduinoide'], ['make it in Wokwi', 'wokwi'], ['open FreeCAD', 'freecad'],
  ]) assert.ok(mentioned(text).includes(key), `${text}: ${mentioned(text)}`);
  assert.ok(!mentioned('build a circuit with an Arduino in Tinkercad').includes('tinkercad'), 'one of the two is enough');
  // Words that belong to others as well.
  const mine = new Set(programs.map((p) => p.key));
  for (const text of ['the fusion of two companies', 'upload this photo to Drive', 'what a nice case', 'print this page', 'make the picture on shape layer red', 'plan a trip to Cairo', 'write a sketch about teachers', 'verify my email']) assert.deepEqual(mentioned(text).filter((k) => mine.has(k)), [], text);
});

test('a page about one of these programs is not that program', () => {
  for (const t of ['tinkercad tutorial - Google Search', 'Tinkercad - Wikipedia', 'KiCad EDA - Schematic Capture & PCB Design Software', 'How to use Tinkercad - YouTube']) assert.ok(!programs.some((p) => p.key === appOf({ title: `${t} - Google Chrome`, exe: 'chrome' })), t);
});

test('three things to ask for, and nothing that starts a printer without a question', () => {
  for (const p of programs) {
    assert.equal(p.ideas.length, 3, p.key);
    assert.ok(p.ideas.every((i) => i.length < 42), p.key);
  }
  for (const key of ['cura', 'prusaslicer', 'bambu']) assert.match(programs.find((p) => p.key === key).more.map((m) => m[1]).join(' '), /confirm/, key);
});
