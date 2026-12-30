'use strict';
// Exact solid parts: to print, to cut with a laser, or for Tinkercad. The model writes the shape as a small OpenSCAD source with
// named sizes; everything else is worked out here on the PC, without any program: see ../shape.
const { late } = require('../../late');
const path = require('path');
const { Worker } = require('worker_threads');
const { Reader } = late(() => require('../shape/scad'));

const LONGEST = 90e3;

const brief = `You design parts that are printed, cut or built in Tinkercad. The source is OpenSCAD, worked out by Bob himself, in millimetres. x goes right, y to the back, z up; parts stand on z = 0. The first lines are the sizes with names and a short comment each, then everything is worked out from those names. No include, use, import or surface.

WHAT IS KNOWN
OpenSCAD as usual: solids, polygon, text, linear_extrude, rotate_extrude, hull, offset, for, if, let, modules with children(), functions. Circles are smooth by themselves; set $fn only for corners, as $fn = 6. minkowski only for simple forms, better rbox. Text wants font = "Liberation Sans:style=Bold", better label().
Ready pieces save most of the lines; all centred on x = 0, y = 0 and standing on z = 0 unless said otherwise:
rbox([w, d, h], r = 3, top = 0, bottom = 0, soft = false)  block with round upright edges; top, bottom: slanted edge of that size; soft: all edges round
rrect([w, d], r)  the flat outline of it
shell([w, d, h], r = 3, wall = 2, floor = 2)  open box, size outside
lid([w, d, h], r, wall, h = 2, rim = 4, clear = 0.2, on = true)  lid for such a box of the same size, sitting on it, its plate from the box's height up to h more; turn that part by [180, 0, 0]. Without on it lies at z = 0 with its rim up
tube(h, d, wall), prism(n, d, h), wedge([w, d, h]) (highest at the left), roof([w, d, h]), torus(d, t), dome(d), rib(a, b, t) (triangle in the corner at 0, 0, 0: a along x, b up), cove(r, l) (hollow round for the inner corner at x = 0, l long along y)
label("words", size = 10, h = 1, w = 0)  bold letters, centred, standing on z = 0; w: exactly so wide, the size then follows
To be cut away, in difference(), they reach through by themselves:
hole(d, h)  from z = 0 up to h, really d wide; slot(l, d, h)  long hole, l along x; drop(d, l)  hole along y, centred on z = 0, that prints without support; screw_hole("M3" | mm, h, head = "none" | "flat" | "socket" | "nut")  from z = 0 up to h with the head at the top, h is how thick the material is; honeycomb([w, d, h], cell, bar)
Many: row(n, step), grid(nx, ny, dx, dy), around(n, r), both([1, 0, 0]) (as it is, and mirrored)
There are also gear(), rack(), thread(), screw_cap(), hinge(), snap() and laser_box(), told further down when the wish speaks of them.

PARTS
What is printed as a piece of its own stands in part("name", turn = [x, y, z]) { … }, never one part in another. Place parts as they belong together when in use; turn says how the part is then turned to lie on the printer, Bob sets it down, lays them out and checks that nothing runs into each other. Colour by color("steelblue") only where it helps. One single thing needs no part().

HOW IT IS DONE WELL
- Think first of what it is for and which real things touch it, and use their true sizes: phone with case about 80 x 165 x 13, its lower edge stays free for the plug 13 x 8 and the cable; AA cell 14.5 x 50.5, 18650 18.6 x 65.2, credit card 85.6 x 54, pencil 7.5, hand opening 90 x 30, USB-C plug 12.5 x 7, 25 mm coin 1.9 thick, desk edge 18 to 40. What they leave open you decide, in usual sizes.
- Play: 0.2 a side for a lid that is pushed on, 0.3 to 0.4 for what slides or turns, 0.1 for a press fit; holes for rods 0.3 wider.
- Walls 1.6 to 2.4, floors 1.6 to 3, loaded brackets 4 to 6 with ribs. Letters at least 6 high, 0.6 to 1.2 raised or cut in, with 2 mm of air around them. Capitals are about 1.0 of the size wide, small letters 0.75: label(…, w = …) makes them fit.
- Printed in layers from below: a large flat face lies on the bed; undersides rise at 45 degrees or steeper; a bridge between two walls may be up to 25 long; nothing begins in the air. Round holes in upright walls: up to 8 mm as they are, larger ones as drop(). Turn a part before you accept support.
- Loads must not pull the layers apart: hooks and brackets lie on their side when printed, or are made thick.
- Edges for hands: rbox with r 2 to 6, top = 0.8 or soft = true. An edge on the bed: bottom = 0.6, as round there needs support.
- Joined pieces overlap by 0.01 to 0.5; what is cut away reaches 1 mm further than the edge. Never let pieces only touch in an edge. What stands inside a shell stays clear of its round corners, or is an rbox with r - wall, else it shows outside.
- Several things that stay go into union() { … } as the first in difference(). rotate([90, 0, 0]) lays something that stood up along -y; rotate([0, 90, 0]) along +x.
- The front, the side with the words, the opening or the hook, faces -y: that is what the picture shows first. Centre on x = 0, y = 0 what is symmetric.
- 30 to 80 lines are usual, a small thing takes fewer. Details that make it a product: a recess for the thumb, a chamfer, cable gap, recess for rubber feet (d 10, 1.5 deep), screw holes that take the head.
- Bed: option bed=180x180x180 or printer=NAME when they say which printer they have, else it is 220x220x250.

EXAMPLE
title: Desk cable box
\`\`\`
size = [120, 70, 45];  // outside
wall = 2.4; r = 8;
slot_w = 14;           // for the plugs
lid_h = 2.4; play = 0.2;

part("box") difference() {
  shell(size, r, wall, 2.4);
  for (s = [-1, 1]) translate([s * size[0] / 2, 0, size[2] - 16]) rotate([0, 90, 0])
    translate([0, 0, -10]) hull() for (z = [0, -30]) translate([z, 0, 0]) cylinder(d = slot_w, h = 20);
  grid(2, 2, size[0] - 26, size[1] - 26) hole(4, 2.4);
}
part("lid", turn = [180, 0, 0])
  difference() {
    lid(size, r, wall, lid_h, rim = 5, clear = play, on = true);
    translate([0, 0, size[2] + lid_h - 0.6]) label("CABLES", 11, 1);   // cut into the top
  }
\`\`\`
`;

// What only some wishes need, see `doing` in ../../parts/craft.js. Rather one too many than one missing.
const more = [
  { when: /\b(?:gears?|cogs?|cogwheels?|sprockets?|teeth|tooth|toothed|racks?|pinions?|worm|clockwork|clocks?|mechanisms?|mechanical|cranks?|transmission|gearbox|ratio|planetary|pulleys?|turns? (?:the|another|each)|wind[- ]?up|automat\w*|robots?|spinner|fidget|drive\w*)\b/i,
    text: `GEARS
gear(teeth, mod = 2, h = 8, bore = 5, helix = 0, herringbone = false, play = 0.2), rack(teeth, mod, h, back)  gear_distance(teeth1, teeth2, mod) is how far apart two gears stand; turn the second by 180 / teeth when its number of teeth is even.` },
  { when: /\b(?:thread\w*|screws?(?! ?holes?\b)|screw(?:ed|ing)|screw[- ]?(?:on|top|cap|lid)\w*|twist\w*|caps?|jars?|bottles?|canisters?|containers?|tins?|nuts?|bolts?|knobs?|clamps?|vices?|vises?|adjustable|adapt[eo]rs?|hoses?|pipes?|couplings?|couplers?|fittings?|water ?tight|leak\w*|pill|tubes?|taps?|faucets?|m ?\d{1,2})\b/i,
    text: `THREADS
thread(d, pitch, h)  a rod with thread, pitch in mm: 2 to 3 for caps and jars, M8 has 1.25; screw_cap(d, pitch, h, wall = 2.4, top = 2.4)  its cap, screwed on when at the same place, turn that part by [180, 0, 0]. In difference(): thread(d, pitch, h, clear = 0.4)  the thread of a nut or cap, which must begin at the same height as the rod's when closed, or whole pitches away.` },
  { when: /\b(?:hing\w*|fold\w*|flaps?|flip\w*|doors?|gates?|open(?:s|ing|ed)?|clos(?:e|es|ed|ing)|shut\w*|snap\w*|clip\w*|click\w*|clasps?|latch\w*|lock\w*|fasten\w*|tongues?|spring\w*|buckles?|catch|attach\w*|holds? (?:shut|closed|together)|stay(?:s)? (?:shut|closed)|lids?|cases?|enclosures?|housings?|cover\w*|battery|remote|chest|briefcase|joints?|movable|moving|wings?|lunch ?box)\b/i,
    text: `HINGES AND CLIPS
hinge(l, leaf = 25, t = 3, r = 4, knuckles = 5, clear = 0.4)  printed in one go, along x, open and flat; snap(l, w, t, hook)  springy tongue standing up with its hook to +x at the top, its foot at x = -t to 0; snap_hole(l, w, hook)  what it catches in, in difference().` },
  { when: /\b(?:laser\w*|(?<!cookie )cutters?|plywood|ply|acrylic|perspex|plexi\w*|mdf|cardboard|sheets?|wood(?:en)?|dxf|svg|engrav\w*|finger joints?|tabs?|kerf|glowforge|cut (?:out )?(?:of|from)|flat[- ]?pack|cnc|plates?)\b/i,
    text: `FOR A LASER, option laser=yes
laser_box([w, d, h], t = 3, lid = false) { … }  all plates of a box to be cut from sheets, with tabs, each a part(); what stands in { } is cut out of them: windows, handles, letters. Its front plate is at y = -d / 2: translate([0, -d / 2, h / 2]) rotate([90, 0, 0]) translate([0, 0, -t - 1]) label("TEA", h = t + 5, w = 60). With lid = true a lid that lies on it.
Else one flat part for each plate, the thickness of the sheet as height. Tabs of your own are as wide as their slots, since the beam takes 0.1 to 0.2 away. Letters cut right through lose their insides (O, A, B): keep them with bars 1.5 wide: difference() { label(…); cube(…); }.` },
  { when: /\b(?:tinker ?cad|school|class(?:room)?|lessons?|homework|(?:my )?(?:son|daughter|kids?|child(?:ren)?|students?|pupils?)|beginners?|by hand|myself|step by step|rebuild|simple (?:shapes|forms))\b/i,
    text: `FOR TINKERCAD
The fewest plain forms (cube, cylinder, sphere, cone, rbox, roof, label, hole), as Bob also writes down how to place them there as native shapes.` },
  { when: /\b(?:arduino|uno|nano|raspberry|rasp ?pi|pi(?: ?(?:zero|[2-5]))?|esp ?-?(?:32|8266)|boards?|pcb|electronics?|circuit|sensors?|micro ?controller|maker|project box|enclosures?|housings?|single[- ]board|home ?assistant|octo ?print)\b/i,
    text: `BOARDS, measured from their lower left corner
Arduino Uno 68.6 x 53.4, holes 3.2 at (14, 2.5) (15.3, 50.7) (66.1, 7.6) (66.1, 35.5), on its left edge the power socket 9 x 11 at y 7.6 and USB 12 x 11 at y 38, which stands out 6.5. Raspberry Pi 4 85 x 56, holes 2.7 in 58 x 49, 3.5 from the left and lower edge, on its lower edge USB-C at x 11.2, HDMI at 26 and 39.5, sound at 54, on its right edge USB at y 9 and 27, network at 45.8.` },
  // How such things are usually built.
  { when: /\b(?:phone|tablet|ipad|laptop|headphones?|controller|watch|book|card|stands?|docks?)\b/i, text: 'Stand for a phone: a back plate 4 thick leaning 20 degrees back, a foot as deep as 0.6 of its height, a lip 12 high with a gap 16 wide in the middle for the cable.' },
  { when: /\b(?:hooks?|hangers?|brackets?|coats?|towels?|keys?|wall)\b/i, text: 'Hook: an arm that rises 15 degrees or ends in a lip 12 high, a rib below it, screws above and below the arm.' },
  { when: /\b(?:pens?|pencils?|tools?|brush(?:es)?|organi[sz]ers?|holders?|desk tidy|cups?)\b/i, text: 'Pen or tool holder: two or three open shells of about 40 x 40 and 90 high, joined side by side, not a block with bores.' },
  { when: /\b(?:cookies?|biscuits?|dough|fondant|clay) ?(?:cutters?|stamps?)\b/i, text: 'Cookie cutter: open right through, blade 1 thick and 14 high, a rim 4 wide and 3 high to press on.' },
  { when: /\b(?:cases?|enclosures?|housings?|boards?|arduino|raspberry|esp\w*|box for)\b/i, text: 'Case for a board: posts with 2.2 holes for M2.5 screws, openings 1 wider all round than the plugs, slots for air, a lid that holds.' },
  { when: /\b(?:planters?|plants?|pots?|flower ?pots?|vases?|succulents?|herbs?)\b/i, text: 'Planter: walls that lean out 5 degrees, 5 drain holes, feet or a saucer 10 wider.' },
  { when: /\b(?:tags?|key ?(?:chains?|rings?)|labels?|signs?|name ?plates?)\b/i, text: 'Tag: hole 4 to 5, 2.5 from the edge.' },
];

/** Before it is worked out: can it be read, and does it only use what there is. */
function check(source) {
  const out = [];
  if (source.length > 60000) return ['The source is too long. A shape needs a few hundred lines at most.'];
  let program;
  try { program = new Reader(source).program(); } catch (e) { return [e.message]; }
  const own = new Set([...require('../shape/scad').KNOWN, ...require('../shape/library').NAMES]);
  const names = (list) => { for (const s of list) { if (s.do === 'module' || s.do === 'function') own.add(s.name); if (s.body) names(s.body); if (s.other) names(s.other); } };
  names(program);
  const gone = { import: 'Files cannot be brought in. Build the form from the pieces that are known', surface: 'Files cannot be brought in', projection: 'projection() is not known here. Draw the outline itself', assign: 'Use let() instead of assign()' };
  const walk = (list) => { for (const s of list) { if (s.do === 'call' && !own.has(s.name)) out.push(gone[s.name] ? `line ${s.line}: ${gone[s.name]}.` : `line ${s.line}: there is no module ${s.name}(). Define it, or use what the list has.`); if (s.body) walk(s.body); if (s.other) walk(s.other); } };
  walk(program);
  return [...new Set(out)];
}

function make({ source, title, options, dir, signal, step = () => {} }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('stopped'));
    const worker = new Worker(path.join(__dirname, '..', 'shape', 'work.js'), { workerData: { shape: { source, title, options, dir } }, resourceLimits: { maxOldGenerationSizeMb: 1500, stackSizeMb: 16 } });
    let over = false;
    const end = (e, made) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener('abort', stop); worker.terminate().catch(() => {}); e ? reject(e) : resolve(made); };
    const stop = () => end(new Error('stopped')), mend = (text) => end(Object.assign(new Error(text), { mend: true }));
    const timer = setTimeout(() => mend('This takes too long to work out. Use fewer pieces, larger honeycomb cells, or a smaller $fn.'), LONGEST);
    signal?.addEventListener('abort', stop, { once: true });
    worker.on('message', (m) => { if (m.step) return step(m.step); if (m.made) return end(null, m.made); if (m.mend) return mend(m.error); console.error('Shape:', m.stack); end(Object.assign(new Error(`The solid could not be worked out: ${m.error}. Build it in another way.`), { mend: true })); });
    worker.on('error', (e) => (e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? mend('That is too much detail to work out. Use fewer pieces or a smaller $fn.') : end(e)));
    worker.on('exit', () => end(new Error('It ended before it was ready.')));
  });
}

// ---- which wishes are for it ----
// Things that are nearly always wanted as a part to print, and those that need a further word to be sure.
const HELD = '(?:phone|tablet|i ?pad|i ?phone|laptop|headphones?|headset|controller|kindle|glasses|watch|raspberry pi|arduino|esp32|pi|pico|tooth ?brush(?:es)?|pens?|pencils?|batteries|cables?|chargers?|keys|cards?|coins?|spools?|screws|tools?|bits?|router|remote|razor|sponge|soap|umbrella|bike|camera|microphone|mic)';
const PART = `(?:brackets?|(?:phone|tablet|i ?pad|i ?phone|laptop|headphones?|headset|controller|switch|kindle|book|watch|plant|cake|monitor) (?:stand|holder|dock|riser|mount)s?|(?:cable|cord|bag) (?:clip|holder|organi[sz]er|tie|comb|box)s?|(?:spur |helical |herringbone |involute )?gears?|gear ?(?:pair|set|train|wheels?|box)|hinges?|enclosures?|spacers?|washers?|bushings?|knobs?|(?:wall|picture|drill|door) (?:mounts?|stops?|stoppers?)|(?:battery|pen|pencil|tooth ?brush|tool|bit|sd ?card|card|coin|key|spool|filament|screwdriver|toilet roll|tooth ?paste|sponge|soap|cup|bottle|umbrella) (?:holder|organi[sz]er|rack|dispenser|dish|tray|case|box)s?|name ?plates?|key ?(?:chains?|rings?|fobs?)|cookie ?cutters?|project box(?:es)?|(?:arduino|raspberry pi|esp32|pi|pico) (?:case|box|enclosure|mount)s?|nuts? and bolts?|threaded (?:rod|cap|jar|insert)s?|snap ?fits?|stencils?|desk organi[sz]ers?|drawer (?:dividers?|organi[sz]ers?|handles?|knobs?)|pegboard hooks?|coat hooks?|wall hooks?|adapters? (?:ring|plate)s?|fidget (?:toy|spinner)s?|dice towers?|box(?:es)? with (?:a |an )?(?:\\w+ )?lids?|(?:box|case|stand|holder|mount|hook|clip|dock|tray|rack|cradle|sleeve)s? for (?:my |the |a |an |our |some |two |three |four )?(?:\\w+ )?${HELD})`;
const THING = '(?:box(?:es)?|stands?|holders?|hooks?|rings?|tags?|signs?|cups?|mugs?|trays?|cases?|clips?|mounts?|plates?|handles?|caps?|lids?|tubes?|pipes?|cylinders?|cubes?|spheres?|cones?|wedges?|parts?|pieces?|models?|planters?|(?:plant |flower )?pots?|vases?|coasters?|dic?e|tokens?|badges?|medals?|wheels?|pulleys?|levers?|frames?|racks?|shelves|shelf|dividers?|bowls?|tiles?|blocks?|bricks?|funnels?|whistles?|stamps?|magnets?|adapters?|jigs?|templates?|toys?|puzzles?|organi[sz]ers?|covers?|bumpers?|feet|legs?|rockets?|castles?|houses?|cars?|boats?|robots?|bridges?|nuts?|bolts?|screws?|threads?|something|one|it|design|object|thing|print)';
const DO = '(?:make|write|design|create|model|build|draw|generate|print|cut|laser[- ]?cut|3-?d[- ]?print|construct|engineer|cad|give me|do|i need|i want|i[’\']?d like|need|want|get me)';
const CUE = /\b3-?d[- ]?print(?:ed|able|er|ing|s)?\b|\bprintable\b|\b(?:stl|3mf|open ?scad|scad)\b|\btinker ?cad\b|\blaser[- ]?(?:cut(?:ter|ting)?|engraver)\b|\b(?:for|on|with) (?:my|the|our) (?:3-?d )?printer\b|\b(?:bambu|ender ?\d|prusa|creality)\b|\bprint(?:ed)? in (?:pla|petg|abs|tpu)\b|\bcad (?:model|part|file)\b|\b(?:solid|parametric) (?:part|model)\b/i;
const SIZE = /\b\d+(?:[.,]\d+)?\s*(?:mm|millimet\w+|cm|centimet\w+)\b|\b\d+\s*(?:x|×|by)\s*\d+\s*(?:x|×|by)\s*\d+\b/i;
// Questions, other programs, other kinds of making.
const NOT = /^(?:(?:hey |ok(?:ay)? )?bob,? )?(?:what|why|who|when|where|which|how(?! about)|is|are|was|were|does|do (?:you|i|we|they)|did|should|explain|tell me|show me (?:how|a 3-?d|the|what)|read|find|search|google|look (?:up|for)|open|close|buy|order|play|watch|remind|summari[sz]e|translate|delete|move|email|send|write (?!an? (?:open ?)?scad)|start|stop|pause|print (?:this|that|my|these|the (?:page|document|pdf|letter|file|form|email|tickets?|labels?)|it\b|out\b|\d+ cop))\b|\b(?:in|with|using|for) (?:blender|fusion(?: 360)?|onshape|solid ?works|free ?cad|sketch ?up|word|excel|powerpoint|canva|photoshop|google (?:docs|slides|sheets)|illustrator|figma|gimp|minecraft|roblox|unity|unreal|css|html|python)\b|\b(?:circuit|breadboard|schematic|sketch for (?:my )?arduino|wire up|blink)\b|\bcode ?blocks\b|\btext ?box|\bcheck ?box|\bsearch box|\binbox|\bdrop ?box|\bx ?box|\bpicture of|\bphoto of|\bdrawing of|\bimage of|\bposter|\blogo\b|\bslides?\b|\bspread ?sheet|\btable of|\b(?:folder|playlist|web ?site|web ?page|app)\b|\bpresentation|\bessay|\bvideo|\bsong|\bbeat\b|\banimat|\brender(?:ed|ing)?\b|\brealistic|\bsculpt|\blow[- ]?poly|\bgame[- ]ready|\b(?:out of|from|in) (?:wood|timber|plywood boards?)\b|\bwooden\b|\bhologram|\binteractive|\btournament|\bin brackets\b|\bfor (?:my |the |a |our )?(?:\w+ )?game\b(?! night)|^(?:3-?d )?(?:laser )?print (?:it|this|that)\b|\bexplain|\bhow (?:an? |the )?\w+(?: \w+)? works?\b|\b(?:in|on) (?:my |the |this )?(?:open |current )?(?:tinker ?cad )?window\b|\bmy open tinker ?cad|\balready open|\bemail|\bmessage|\breservation|\bappointment|\brecipe|\bdinner|\blist of/i;
const MAKES = new RegExp(`\\b${DO}\\b[^.?!]{0,60}\\b${PART}\\b`, 'i'), CUED = new RegExp(`\\b(?:${DO}|turn|convert)\\b[^.?!]{0,80}\\b${THING}\\b|\\b${THING}\\b[^.?!]{0,60}\\b(?:to|for|i can|that i can|ready to) (?:3-?d )?(?:print|laser)|\\b${PART}\\b`, 'i');
const ASKS = /^(?:(?:hey |ok(?:ay)? )?bob,? )?(?:(?:could|can|would|will) you (?:please |maybe |quickly )?|please |i(?:[’']d| would) like you to |let[’']?s |help me )/i;

function wants(text) {
  const t = String(text).replace(/\s+/g, ' ').trim(), plain = t.replace(ASKS, '');
  if (/^(?:make|change|turn|move|give|scale|put) (?:the|its?|this|that|them|those|these)\b/i.test(plain)) return false; // that is about something which is there already
  if (/\bfor (?:my|our|the|an?) (?!(?:board|card|party|tabletop|dice)\b)(?:[\w-]+ ){0,2}?(?:game|animation|film|movie|render)\b|\bchess (?:pieces?|sets?|figures?)\b/i.test(t)) return false; // to be looked at, so for Blender
  if (t.length > 900 || NOT.test(plain) || /\?$/.test(t) && !ASKS.test(t)) return false;
  if (CUE.test(t)) return CUED.test(t);
  if (MAKES.test(t)) return !/\b(?:shifts?|up a gear|in gear|gears? up|gear (?:list|guide|review)|washing|key ?chain access|name ?tag in|buy|order)\b/i.test(t);
  return SIZE.test(t) && new RegExp(`\\b${DO}\\b[^.?!]{0,40}\\b(?:box|stand|holder|hook|ring|tag|tray|case|clip|mount|plate|handle|cap|lid|tube|cylinder|cube|sphere|cone|wedge|planter|pot|coaster|frame|rack|divider|funnel|bowl|block|adapter|jig|cover|wheel|pulley|bolt|nut)s?\\b`, 'i').test(t) && !/\b(?:text|margin|font|page|column|row|image|photo|picture|wood|slide|cell)s?\b/i.test(t);
}

/** “Make it 10 mm wider”: more of the shape that was made last. */
const ABOUT = /\b(?:mm|cm|millimet\w+|centimet\w+|bigger|larger|smaller|wider|narrower|taller|higher|lower|shorter|longer|thicker|thinner|deeper|stronger|sturdier|lighter|stiffer|round(?:er|ed)?|chamfer\w*|fillet\w*|corners?|edges?|holes?|slots?|screws?|walls?|floor|bottom|base|lid|cap|rim|lip|teeth|tooth|gears?|hinges?|clips?|ribs?|feet|handles?|cable|gap|play|fit|tight\w*|loose\w*|angle|steeper|flatter|logo|name|text|letters|engrav\w+|emboss\w*|words?|honeycomb|vents?|drain\w*|magnets?|colou?rs?|parts?|pieces?|support|bed|printer|stl|laser|scale|percent|half|twice|double|version|its? says?)\b|\b(?:m[2-8])\b/i;
const ELSE = /\b(?:document|slides?|page|paragraph|e-?mail|spreadsheet|window|tab|volume|brightness|music|song|video|browser|font|essay|timer|alarm|screen|website|widget|circuit|beat|message|calendar|meeting)\b/i;
const follows = (text) => ABOUT.test(text) && !ELSE.test(text) && !wants(text);

module.exports = {
  key: 'shape', name: 'Bob’s own workshop', makes: 'exact parts to 3D-print, laser-cut or build in Tinkercad: STL, 3MF', asks: '',
  critic: 'shape', brief, more, check, make, wants, follows,
  open: (made) => (made.files.find((f) => / drawing(?: v\d+)?\.png$/i.test(f.path)) || made.files[0])?.path,
};
