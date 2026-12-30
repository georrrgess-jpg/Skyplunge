'use strict';
// What makers work in: 3D models, drawings for workshops, circuits, boards and printers.
// In Tinkercad all is one drawn picture without names, so what can be typed or brought in as a file comes before any dragging.

const ELECTRIC = 'circuits?|arduino|leds?|breadboards?|resistors?|wires?|wiring|simulat\\w*|sensors?|servo|buzzer|micro:?bit|potentiometer|battery|multimeter';
const TINKER = '\\btinker ?cad\\b';
const inCircuits = new RegExp(`${TINKER}(?=.*\\b(?:${ELECTRIC})\\b)|(?<=\\b(?:${ELECTRIC})\\b.*)${TINKER}`, 'i');
const inSolids = new RegExp(`(?<!\\b(?:${ELECTRIC})\\b.*)${TINKER}(?!.*\\b(?:${ELECTRIC})\\b)`, 'i');

/** What decides whether a print works, the same in every slicer. */
const strength = (where) => `Start from 0.2 mm layers (0.12 fine, 0.28 fast), 15% infill, 3 walls; strong: 5 walls before more infill. ${where}`;
const STRONG = /\blayers?\b|\binfill|\bstrong|\bstrength|\bfine\b|\bquality|\bdetail|\bfast|\bquick|\bwalls?\b|\bsettings?\b|\bvase\b/i;
const HOLD = /\bsupports?\b|\boverhang|\bbrim|\braft|\bwarp|\bstick|\bbed\b|\badhesion|\bcom(?:es?|ing) (?:off|loose)|\bfalls? over/i;
const FIT = /\btoleranc|\bclearance|\bfits?\b|\btight\b|\bloose\b|\bsnug|\btoo (?:small|big)\b/i;
const GAP = 'Parts that go into each other need a gap in the model: 0.2 mm tight, 0.3 to 0.4 sliding, on each side; holes come out about 0.2 mm too small.';
const SEND = /\bsend|\bprint (?:it|this|the)\b|\bstart (?:the )?print|\bprinter\b|\bsd\b|\busb\b|\bg-?code|\bslice|\bhow long|\btime\b/i;
const LAY = /\borient|\brotat|\bturn|\blay\b|\bflat\b|\bface\b|\barrange|\bplates?\b|\bcopies\b|\bcopy\b|\bseveral\b/i;
const OUT = /\bexport|\bstl\b|\bstep\b|\bdxf\b|\bobj\b|\b3mf\b|\bsave as|\bdownload|\b3-?d ?print|\blaser/i;
const DRAW = /\bdrawing|\bblueprint|\bviews?\b|\btitle block|\bpdf\b/i;
const JOIN = /\bassembl|\bmates?\b|\bjoints?\b|\bput .* together|\bhinge/i;
const DRILL = /\bholes?\b|\bscrew|\bbolts?\b|\bthread|\bdrill|\bcountersink|\bcounterbore/i;
const ROUND = /\bfillet|\bchamfer|\bround|\bbevel|\bedges?\b|\bcorners?\b/i;
const HOLLOW = /\bhollow|\bshell\b|\bwall thick|\bbox\b|\bcase\b|\benclosure|\bcontainer/i;
const CHANGE = /\bparamet|\bvariables?\b|\bchange\b|\bmake (?:it|this|the)\b|\bdimension|\bmm\b|\bsize|\blonger|\bwider|\bthicker/i;

const programs = [
  {
    key: 'tinkercad', page: /^3D design\b.*[-–|] Tinkercad$|^(?:(?!Circuit design\b).*[-–|] )?Tinkercad(?:$| [-–|])/i, said: inSolids, ideas: ['Make a box with a lid', 'Cut my name into this', 'Export it for printing'],
    guide: 'Tinkercad 3D. All is one drawn picture: type sizes, never drag them. Click a shape in the list, then the workplane; sizes go into its panel or white boxes, enter. Keys: h hole, s solid, ctrl+g group (cuts the holes), ctrl+shift+g ungroup, l align, d drop to the workplane, ctrl+d duplicate, f fit view. Arrows move by one Snap Grid step, ctrl+up lifts. ctrl+z undoes. It saves by itself.',
    more: [
      [/\bexact|\bmillimet|\bcentimet|\d (?:by|x) \d|\bplace|\bposition|\bmm\b|\bcm\b|\bmove|\bapart|\bdistance|\bruler|\bsize|\bdimension|\bmeasure|\bhigh|\btall|\bwide/i, 'Exact places: key r, click the front left corner of the workplane; then a selected shape shows its distances from there and its height: click a number, type, enter. The round button switches edge and middle.'],
      [/\bopen\b|\bmy (?:last )?(?:designs?|projects?|models?)\b|\brename/i, 'Their designs: open https://www.tinkercad.com/dashboard, click one, press Tinker this. The name at the top left is clicked to change it.'],
      [/\brow\b|\bpattern|\bcopies|\bcopy|\bseveral|\bevery \d|\bgrid of|\bcircle of|\brepeat|\bduplicate|\btimes\b/i, 'Rows: ctrl+d, move or turn the copy without deselecting it, then ctrl+d again repeats the same step.'],
    ],
    jobs: [
      [/\b(?:make|build|create|model|design|new)\b(?! (?:it|this|that|the|them)\b)|\bbox\b|\bstand\b|\bholder/i, 'A new thing: `craft shape: WISH` with all sizes in mm makes it exactly, then Import its STL; or, when they want to change it here, `tinker shape` gives the steps to build it of native shapes.'],
      [/\bimport|\bstl\b|\bsvg|\bobj\b|\bfile\b|\blogo\b|\bupload/i, 'press Import at the top right, choose the file (STL, OBJ under 25 MB, SVG under 4 MB), look at the size in mm in the dialog, press Import. A logo or drawing comes in as SVG.'],
      [/\bexport|\bdownload|\bprint|\bstl\b|\blaser|\bsend\b/i, 'press Export at the top right: STL for a printer, OBJ with colours, SVG for a laser (the cut at the workplane). It takes all, or only what is selected; the file lands in Downloads.'],
      [/\bhole|\bcut|\bhollow|\binside|\bsubtract|\bengrav/i, 'Cut: put the shape through the solid, higher than it is, key h, select both with shift, key ctrl+g. Hide other parts first (ctrl+h, ctrl+shift+h shows all).'],
      [/\balign|\bcent(?:er|re)|\bmiddle|\bline .* up/i, 'Align: select all with shift, key l, click the black dots; the shape clicked once more stays where it is. m mirrors.'],
      [/\bgrid\b|\bworkplane|\bsnap|\bbed\b|\bbigger than|\bunits?\b|\binch/i, 'press Edit Grid at the bottom right for units and size (200 mm, up to 1000); Snap Grid below it, down to 0.1. w lays the workplane onto a face, w and an empty click brings it back.'],
      [/\bround|\bbevel|\bfillet|\bedges?|\bsmooth|\bsides\b/i, 'Round edges are in the panel of the shape: Radius and Steps for a Box, Sides up to 64, Bevel and Segments for a Cylinder. Edges of a finished group need Fusion.'],
      [/\btext\b|\bname\b|\bletters?|\bwrite|\bword/i, 'Letters: search Text in the shapes, type into its Text box, set the height; h makes them a hole for engraving, 1 mm deep.'],
      [/\bcode ?blocks?\b|\bprogram/i, 'Codeblocks: blocks run from top to bottom, press Run; Export gives STL or OBJ, or a shape for Your Creations.'],
    ],
  },
  {
    key: 'tinkercircuits', page: /^Circuit design\b.*[-–|] Tinkercad$/i, said: inCircuits, ideas: ['Make an LED blink', 'What is wrong with my circuit?', 'Start the simulation'],
    guide: 'Tinkercad Circuits. All is one drawn picture without names: get pixels with `holes`, and `craft circuit: WISH` first for a checked plan with hole names and sketch. Parts: list on the right, set it to All, use its search; click a part, click the canvas. r turns 30 degrees. A clicked part shows its name, value and unit in a panel. Zoom in before wiring, look after each wire. ctrl+z undoes, delete removes, f fits all. Press Start Simulation to test, stop it to edit.',
    more: [
      [/\bcode|\bprogram|\bsketch|\bblink|\bblocks?|\btext\b|\bserial|\blibrar|\barduino/i, 'Code: press Code, pick the board, change Blocks to Text (this throws the blocks away, so confirm if they have some), click the text, key ctrl+a, `paste`. Serial Monitor is at the bottom of the code panel.'],
      [/\bschematic|\blist\b|\bparts\b|\bdiagram|\bshopping/i, 'Schematic and component list are buttons at the top right, both can be downloaded.'],
    ],
    jobs: [
      [/\bwir|\bconnect|\bbuild|\bmake\b|\bput\b|\badd\b|\bcircuit|\bled\b|\bbreadboard/i, 'Wire: click the first hole, click empty canvas for each bend, click the last hole; esc drops it. A click on any hole ends it there. Colour: keys 0 to 9 with the wire selected, or its panel. Red for plus, black for minus. An LED needs a resistor.'],
      [/\bwrong|\bnot work|\bn[’']t (?:work|light|turn|run)|\bfix|\berror|\bproblem|\bwhy|\bcheck|\btest/i, 'Finding a fault: start the simulation; a sign on a part tells what is wrong with it when pointed at. Then check that + and - reach the rails, the LED’s way round, ends one hole beside, and the pin numbers in the code.'],
    ],
  },
  {
    key: 'fusion', exe: ['fusion360'], said: /\bfusion(?: ?360)\b|\b(?:autodesk|in|with|using|open) fusion\b/i, ideas: ['Round these edges', 'Export it as STL', 'Make a drawing of this'],
    guide: 'Fusion. Everything grows from a sketch: Create Sketch, pick a plane, draw, dimension until all lines are black, Finish Sketch, then extrude. Keys: s finds any command, l line, r rectangle, c circle, d dimension, e extrude, q press pull, f fillet, h hole, j joint, m move. Numbers go into the box beside the pointer, enter. Change an old step by double-clicking it in the timeline below, never by adding another on top. ctrl+s saves to the cloud.',
    more: [
      [OUT, 'STL or 3MF: right-click the body in the browser on the left, Save As Mesh. STEP: File, Export. DXF: right-click the sketch, Save As DXF. The free licence keeps 10 designs editable at a time.'],
      [DRILL, 'Holes: a sketch with points, dimensioned, then h: Countersink or Counterbore, Tapped, size such as M3 (clearance 3.4 mm). Threads that will be printed: tick Modeled.'],
      [HOLLOW, 'Hollow: Modify, Shell, click the face that is open, 2 mm. Round the outside first.'],
    ],
    jobs: [
      [JOIN, 'Assembly: each part is a component of its own (right-click the top, New Component) before its first sketch; then j, click a snap point on each. Drag to test it.'],
      [DRAW, 'Drawing: File, New Drawing, From Design; place a front view, then projected views, d for dimensions, Output for the PDF.'],
      [CHANGE, 'Sizes that will change: Modify, Change Parameters, name them, and type the names instead of numbers.'],
    ],
  },
  {
    key: 'onshape', page: /\bOnshape$|\| (?:Part Studio|Assembly|Drawing) \d+$/i, said: /\bonshape\b|\b(?:in|open|use) on shape\b/i, ideas: ['Extrude this sketch', 'Export it as STEP', 'Add a fillet'],
    guide: 'Onshape. shift+s sketch on the picked plane or face, l line, g corner rectangle, c circle, d dimension until all is black, enter or the green tick ends it; shift+e extrude, shift+f fillet. alt+c searches all tools. n looks straight at the plane, f fits. Steps are in the list on the left: double-click one to change it. It saves by itself. In a free account every document is public: say so before private work.',
    more: [
      [OUT, 'Export: right-click the part under Parts at the lower left, Export, STL, 3MF or STEP. DXF: right-click a sketch or face, Export as DXF.'],
      [DRILL, 'Holes: a sketch with points, then the Hole tool: standard, size, Clearance or Tapped.'],
      [HOLLOW, 'Hollow: Shell, click the face that is open, 2 mm.'],
      [JOIN, 'Assembly: the tab Assembly 1, Insert the parts, right-click the first one and Fix it, then a mate for each (Fastened, Revolute, Slider): click one point on each part.'],
    ],
    jobs: [
      [DRAW, 'Drawing: right-click the part or its tab, Create Drawing, choose a template with four views, d for dimensions.'],
      [CHANGE, 'Sizes that will change: Variable, then type #name instead of a number.'],
    ],
  },
  {
    key: 'solidworks', exe: ['sldworks'], said: /\bsolid ?works\b/i, ideas: ['Add a hole for an M4 screw', 'Make a drawing of this part', 'Export it as STEP'],
    guide: 'SolidWorks. s opens a small bar at the pointer, with a search in it. New, Part; pick a plane, Sketch, draw, Smart Dimension until all is black (fully defined), exit, then Features, Extruded Boss or Cut. Values go into the PropertyManager on the left, the green tick accepts. ctrl+8 looks straight at the face, f fits, space all views, ctrl+b rebuilds, ctrl+q rebuilds all. Change a step: click it in the tree, Edit Feature or Edit Sketch.',
    more: [
      [OUT, 'Save As, then the type STEP AP214, STL (Options: Fine, millimeters) or DXF from a face or drawing.'],
      [DRILL, 'Hole Wizard: Type tab for kind, standard (ISO), size and depth; then the Positions tab, click points on the face and dimension them.'],
      [ROUND, 'Fillet: 2 mm, click the edges, or a face for all of its edges. Last of all, large ones first.'],
      [HOLLOW, 'Shell: thickness, click the faces to be open.'],
      [CHANGE, 'Tools, Equations: global variables, then "name" in place of a number.'],
    ],
    jobs: [
      [JOIN, 'Assembly: Insert Components, the first one at the origin and fixed; Mate: click two faces (coincident) or two round ones (concentric).'],
      [DRAW, 'Drawing: File, Make Drawing from Part; drag the views from the right, Model Items or Smart Dimension, save as PDF.'],
    ],
  },
  {
    key: 'freecad', exe: ['freecad'], said: /\bfree ?cad\b/i, ideas: ['Make a box with round corners', 'Export it as STL', 'Why is my sketch red?'],
    guide: 'FreeCAD. Choose Part Design in the workbench list. Create Body, Create Sketch, pick a plane, draw, constrain until the sketch turns green, Close; then Pad (adds) or Pocket (cuts), values in the Tasks panel, OK. Only one Body is active (bold): double-click it first. Double-click a step in the tree to change it. v f fits the view, 0 to 6 the standard views. ctrl+s saves.',
    more: [
      [OUT, 'Export: click the Body itself in the tree, key ctrl+e, type STL, 3MF or STEP. Look at the file: its last step must be in it.'],
      [DRILL, 'Hole: a sketch with circles on the face, then Hole: profile, size, clearance or threaded, depth.'],
      [ROUND, 'Fillet and chamfer: click the edges, press the button, radius. Last of all, as later changes may break them.'],
      [HOLLOW, 'Hollow: click the open face, Thickness, 2 mm.'],
      [JOIN, 'Assembly workbench: Create Assembly, Insert Component, ground the first one, then joints between faces.'],
    ],
    jobs: [
      [DRAW, 'Drawing: TechDraw workbench, Insert Default Page, click the Body, Insert View; export as PDF.'],
      [CHANGE, 'A Spreadsheet with an alias for each cell; in a size press the blue f(x) and type Spreadsheet.alias.'],
      [/\bred\b|\bover-?constrain|\bconflict|\bbroken|\berror/i, 'A red sketch has one constraint too many: click the message in the Solver panel, it selects the conflicting ones, delete the newest.'],
    ],
  },
  {
    key: 'openscad', exe: ['openscad'], said: /\bopen ?scad\b/i, ideas: ['Make this wider', 'Export it as STL', 'What is wrong in line 12?'],
    guide: 'OpenSCAD. The model is code, so change the text on the left with `paste`, never the picture. f5 previews, f6 renders, f7 exports the STL (only after f6). Sizes as variables at the top. difference() cuts all others from the first; make a cut 0.1 longer on both sides. $fn = 64 for round things. Errors and their line are in the console below.',
    more: [[/\bcustomi[sz]|\bslider|\bparamet/i, 'Window, Customizer shows the variables at the top as boxes; a comment such as // [10:100] makes a slider.']],
  },
  {
    key: 'kicad', exe: ['kicad', 'eeschema', 'pcbnew'], said: /\bki ?cad\b/i, ideas: ['Run the rules check', 'Lay out the board', 'Export the Gerber files'],
    guide: 'KiCad. Schematic first, then the board. Schematic: a adds a symbol (search), w wire, l label, p power, v value, r turns, m moves, g drags with its wires. Board: x track, v via while routing, f flips to the other side, b fills the zones, u selects the whole track. esc ends a tool. ctrl+s often. Check before you call it done: ERC in the schematic, DRC on the board, both under Inspect.',
    more: [
      [/\bfootprint|\bto (?:the |a )?(?:board|pcb)|\bannotat|\bupdate/i, 'From schematic to board: Tools, Annotate Schematic; Tools, Assign Footprints for each part; then on the board f8, Update PCB from Schematic, and click to put them down.'],
      [/\brout|\btracks?\b|\btraces?\b|\blay ?out|\bzone|\bground plane|\boutline|\bpcb\b|\bwid(?:th|e)/i, 'Board: outline on Edge.Cuts first, connectors at the edge, parts close to what they serve; 0.25 mm signals, 1 mm for 1 A or more; short tracks. Ground: Place, Draw Filled Zones, net GND, around the board, then b.'],
    ],
    jobs: [
      [/\bgerber|\bfab|\border|\bmanufactur|\bjlc|\bpcbway|\bexport|\bdrill/i, 'Gerbers: after a clean DRC, File, Fabrication Outputs, Gerbers: Plot, then Generate Drill Files into the same folder; zip that folder. View it in the Gerber Viewer before ordering.'],
      [/\berc\b|\bdrc\b|\berror|\bcheck|\brules?\b|\bwarning/i, 'ERC: "input power not driven" wants a PWR_FLAG on that net, an open pin on purpose a no-connect (q). DRC: "unconnected items" are tracks still missing.'],
    ],
  },
  {
    key: 'fritzing', exe: ['fritzing'], said: /\bfritzing\b/i, ideas: ['Connect the LED to pin 13', 'Export this picture', 'Which parts do I need?'],
    guide: 'Fritzing. Tabs: Breadboard, Schematic, PCB, Code. Parts are found with the search on the right; drag them on. A wire is dragged from hole to hole, and pulling its middle makes a bend. Connected holes light up when a hole is held down. Values, colour and size are in the Inspector at the lower right. Turn a part with Part, Rotate. Unrouted at the bottom counts what is not connected.',
    more: [[OUT, 'Picture: File, Export, as Image. Parts list: File, Export, List of parts. Board: File, Export, for Production, Extended Gerber.']],
  },
  {
    key: 'wokwi', page: /\bWokwi\b/i, said: /\bwokwi\b/i, ideas: ['Start the simulation', 'Add a button on pin 2', 'Why does it not blink?'],
    guide: 'Wokwi. The circuit is text: put the whole of it into the tab diagram.json with `paste` (key ctrl+a first), the code into sketch.ino; so no wire has to be drawn. `craft circuit: WISH` writes both. Green play button or ctrl+enter starts, the grey one stops. By hand: blue + adds a part, r turns, d duplicates, delete removes, click pin and pin for a wire. f1 lists commands. Libraries go into libraries.txt, one name a line. ctrl+s saves.',
    more: [[/\bshare|\bsave|\blink|\bcopy/i, 'A project of someone else: Save, Save a copy. Saving needs the user’s sign-in; Share gives the link.']],
  },
  {
    key: 'arduinoide', exe: ['arduino ide', 'arduino'], page: /^Arduino (?:Cloud )?(?:Web )?Editor\b|[-–|] Arduino Cloud$/i, said: /\barduino(?: |-)?(?:ide|software|program|app|editor)\b|\b(?:upload|flash|compile|verify)\b.{0,40}\b(?:arduino|esp32|esp8266|nano|uno|sketch)\b/i, ideas: ['Check this code', 'Upload it to my board', 'Why does the upload fail?'],
    guide: 'Arduino IDE. First the board and port, in the box at the top. Code: click it, key ctrl+a, `paste`. ctrl+r verifies, ctrl+u uploads, ctrl+t tidies the code; the result is in the output below: `read` it, the first error counts. "Done uploading" proves it. Uploading replaces what runs on the board, so ask if it is not theirs to test. ctrl+shift+m opens the Serial Monitor.',
    more: [
      [/\bport\b|\bupload|\bflash|\bfail|\bdenied|\bbusy|\bsync|\bconnect|\brecogni[sz]|\bnot found|\berror/i, 'Upload fails. "Access is denied": the port is used elsewhere, close other serial monitors. "not in sync": wrong board or port, wires on pins 0 and 1, or for a Nano Tools, Processor, Old Bootloader. No port: a cable without data wires, or the CH340 driver is missing (from wch-ic.com, confirm).'],
      [/\blibrar|\bno such file|\binstall|\binclude/i, 'Library: ctrl+shift+i, search the name in "NAME.h: No such file", check the author, press Install (Install all, with what it needs).'],
    ],
    jobs: [
      [/\besp32|\besp8266|\bpico\b|\bboards? (?:manager|package)/i, 'Other boards: Boards Manager on the left, search esp32 or pico, Install; then choose the exact board. "Connecting......": hold BOOT until it writes.'],
      [/\bserial|\bmonitor|\bgarbage|\bstrange (?:signs|characters)|\bplot/i, 'Serial Monitor: its baud rate must be the number in Serial.begin; else strange signs. Numbers as a curve: Serial Plotter at the top right.'],
      [/\bcompil|\berror|\bverify|\bdeclared|\bexpected/i, '"was not declared": spelled otherwise or a missing line above; "expected ;": the line before the one it names.'],
    ],
  },
  {
    key: 'cura', exe: ['ultimaker-cura', 'cura', 'ultimaker cura'], said: /\bcura\b/i, ideas: ['Add supports', 'How long will this take?', 'Make it stronger'],
    guide: 'Cura. ctrl+o opens a model. Check printer and material at the top, then the settings at the top right; the search box in Show Custom finds any of them. ctrl+p or the blue Slice button slices; time and grams show there. Preview, then the slider on the right: look at the first layer and at overhangs before saving. Red undersides need support.',
    more: [
      [STRONG, strength('In Show Custom: Quality, Walls, Infill (Gyroid).')],
      [HOLD, 'Support: only for overhangs over 50 degrees; Tree, Touching Buildplate when that is enough. Tall, small or corners that lift: Build Plate Adhesion, Brim, 8 mm.'],
      [SEND, 'After slicing: Save to Disk or Removable Drive (then Eject), or Print over network. Printing starts a hot machine: confirm, and the bed must be empty.'],
    ],
    jobs: [
      [LAY, 'Click the model, then Rotate at the left, Select face to align with the build plate. Largest flat face down. ctrl+r arranges all; right-click, Multiply Selected.'],
      [FIT, `${GAP} In Cura: Hole Horizontal Expansion 0.1.`],
    ],
  },
  {
    key: 'prusaslicer', exe: ['prusa-slicer'], said: /\bprusa ?slicer\b/i, ideas: ['Add a brim', 'Lay it on this side', 'Slice it'],
    guide: 'PrusaSlicer. ctrl+i imports a model. On the right: Print settings, Filament, Printer, and quick boxes for Supports, Infill and Brim; ctrl+f finds any setting. ctrl+r slices, ctrl+g exports the G-code. After slicing the slider on the right shows each layer: look at the first one and at overhangs. Printing time is at the lower right.',
    more: [
      [STRONG, strength('Print Settings: Layers and perimeters, Infill (gyroid). Finer only where it is round: Variable layer height.')],
      [HOLD, 'Supports: On build plate only; Organic in Print Settings, Support material, Style. Paint-on supports for one place only. Lifting corners: Brim, 5 mm.'],
      [SEND, 'Export G-code to the card or stick, then eject it; or Send to printer, if one is set up. Starting a print needs a confirm: the bed must be empty.'],
    ],
    jobs: [
      [LAY, 'f, then click the face that shall lie down: the largest flat one. a arranges, + adds a copy, c cuts it with a plane.'],
      [FIT, `${GAP} Print Settings, Advanced, XY Size Compensation.`],
    ],
  },
  {
    key: 'bambu', exe: ['bambu-studio', 'orca-slicer', 'orcaslicer', 'bambustudio'], said: /\bbambu\b|\borca ?slicer\b/i, ideas: ['Add supports', 'Arrange it all on one plate', 'How long will it take?'],
    guide: 'Bambu Studio. Orca Slicer is much the same. ctrl+i imports. Left side: Printer, plate type, Filament, then the tabs Quality, Strength, Speed, Support, Others; the magnifier finds any setting. ctrl+r slices the plate, then Preview shows time, grams and layers. The plate type must be the one that is on the printer, or the print comes loose.',
    more: [
      [STRONG, strength('Quality: layer height; Strength: walls and infill (Gyroid).')],
      [HOLD, 'Support tab: Enable support, Type tree(auto), threshold 30, On build plate only when enough. Lifting corners: Others, Brim type Outer brim only, 5 mm.'],
      [SEND, 'ctrl+shift+g or Print plate: check printer, plate and which filament goes to which AMS slot, then confirm before Send, as it heats up at once. File only: Export plate sliced file.'],
    ],
    jobs: [
      [LAY, 'Click the model, f, then the face that shall lie down. shift+a arranges the plate, shift+r turns the selected ones by itself. ctrl+k copies.'],
      [FIT, `${GAP} Quality, X-Y hole compensation 0.1.`],
      [/\bcolou?rs?\b|\bpaint|\bams\b|\bmulti/i, 'Colours: add filaments at the left, then Color Painting (n) or right-click a part, Change Filament. Each change of colour costs time and waste: few colours per layer.'],
    ],
  },
];

module.exports = { programs };
