'use strict';
// A 3D thing as Blender measured it (../../craft/blender/bob/measure.py), and what somebody who has judged models for years looks at.
const PRINT = /\b(?:3-?d[- ]?)?print(?:s|ed|ing|able|er)?\b|\bstl\b/i, GAME = /\b(?:game|unity|unreal|godot|roblox)\b/i, DARK = /\b(?:dark|night|dramatic|horror|moody|space|noir|cave|midnight|planets?|galaxy|saturn|asteroid)\b/i;
// Things that are white, grey or black by nature, or were asked for without colour.
const PALE = /\b(?:white|gr[ae]y|black|silver\w*|ivory|clay|plaster|chalk|marble|stone|concrete|cement|granite|rocks?|steel|iron|snow\w*|ice|icy|ghosts?|moons?|asteroids?|skulls?|skeletons?|bones?|t(?:oo|ee)th|sheep|lambs?|polar|swans?|pandas?|zebras?|penguins?|paper|porcelain|clouds?|eggs?|salt|sugar|milk|tofu|statues?|busts?|sculptures?|pianos?|chess|dominoe?s?|dice|un(?:painted|textured|colou?red)|colou?rless|mono\w*|without (?:any )?(?:colou?rs?|materials?|textures?)|no (?:colou?rs?|materials?|textures?)|(?:only|just) the (?:shape|form|mesh)|block-?out|base ?mesh|for sculpting)\b/i;
// A wish for a thing in a place out of doors: "a van on the beach at sunset", and not "a beach ball" or "a street lamp".
const THERE = /\b(?:on|at|by|in|near|along|before|beside|over|above|against|through|across|down|overlooking|in front of)\s+(?:an?\s+|the\s+|some\s+)?(?:[a-z]+\s+){0,2}?(beach|(?<!\bin (?:the |a )?(?:[a-z]+ )?)sea|seaside|shore|coast|meadow|field|mountains?|alps|desert|dunes|street|road|hills?|countryside|savanna)\b(?!\s+(?:balls?|chairs?|towels?|hous\w+|huts?|bikes?|lamps?|lights?|signs?|goats?|bags?|bugg\w+|bar)\b)|\b(?:at|during|in(?:to)? (?:the|a)|before (?:the|a)) (?:[a-z]+\s+)?(sunset|sunrise|dusk|dawn)\b/i;
const LAND = { sea: 'beach', seaside: 'beach', shore: 'beach', coast: 'beach', field: 'meadow', hill: 'meadow', hills: 'meadow', countryside: 'meadow', savanna: 'desert', dunes: 'desert', alps: 'mountains', mountain: 'mountains', road: 'street' };
const some = (list) => `${list.slice(0, 4).map((x) => `“${x}”`).join(', ')}${list.length > 4 ? ` and ${list.length - 4} more` : ''}`;
const TRIANGLES = 1.2e6, GAME_TRIANGLES = 60000;

function measure({ request = '', made }) {
  const f = made.facts?.all || {}, out = [], no = (what, fix, grave = false) => out.push({ what, fix, grave });
  if (!f.size) return out;
  const print = !!f.print || PRINT.test(request), dark = DARK.test(request), unit = f.unit || 1, metres = f.size.map((x) => x * unit), most = Math.max(...metres);
  if (f.floating?.length) no(`${f.floating.map((x) => `“${x.name}” hangs in the air${x.above > 0 ? `, ${Number(x.above.toPrecision(2))} above the ground` : ''}`).slice(0, 4).join('; ')}`, 'Move them until they touch, with on=, rest or stick, or say air(…) if they should fly', f.floating.some((x) => x.size > Math.max(...f.size) * 0.06));
  if (f.flipped?.length) no(`The faces of ${some(f.flipped)} look inwards`, 'Use mend(…) or turn the order of the points', true);
  if (print) {
    if (f.print?.open) no(`The solid for printing has ${f.print.open} open edges`, 'Build it from closed solids that overlap by a millimetre, and join them with union', true);
    if (f.print && Math.max(...f.print.mm) < 8) no(`It would be only ${Math.max(...f.print.mm)} mm big`, 'Set units(\'mm\') and give real sizes', true);
    if (f.print && Math.max(...f.print.mm) > 320) no(`It would be ${Math.round(Math.max(...f.print.mm))} mm big, more than most printers can do`, 'Make it smaller unless they asked for that size', true);
    if (f.print?.overhang > 0.12) no(`${Math.round(f.print.overhang * 100)} % of the surface hangs over so steeply that it needs support`, 'Lay it differently or slope it by 45 degrees');
  } else if (f.holes) no(`${f.holes} open edges in what should be solid`, 'Give thin sheets a thickness, close what is open');
  if (f.bare?.length) no(`No colour or material on ${some(f.bare)}, so it stands there grey`, 'Give each its mat=, as the real thing has it', !print);
  if (f.empty?.length) no(`${some(f.empty)} came out empty`, 'Check the numbers there, or leave it out', true);
  if (f.twins?.length) no(`Faces in the very same place flicker: ${f.twins.slice(0, 3).map(([a, b]) => `“${a}” and “${b}”`).join('; ')}`, 'Shift one by a hair');
  if (f.stretched?.length) no(`The scale of ${some(f.stretched)} is uneven`, 'Use resize or the real size instead of scale');
  if (!print && most > 0 && (most < 0.004 || most > 20000)) no(`It is ${Number(most.toPrecision(2))} m big`, 'Use real sizes in metres', true);
  if (GAME.test(request) && (f.export_faces || f.faces) > GAME_TRIANGLES) no(`${f.export_faces || f.faces} triangles are a lot for a game`, 'Set the option faces=, or fewer sides and less detail');
  else if (f.faces > TRIANGLES) no(`${f.faces} triangles make it slow`, 'Less detail where nobody sees it');
  if (f.view) {
    if (f.view.cut > 0.03) no(`${Math.round(f.view.cut * 100)} % of it is outside the picture`, 'Leave out focus= and lens=, camera() frames all by itself', f.view.cut > 0.2);
    if (f.view.fill < 0.35) no('It is lost in the picture', 'Raise fill=, or set focus= on what matters', f.view.fill < 0.15);
  }
  const there = !print && !GAME.test(request) && f.outside !== undefined && !/\b(?:isometric|diorama|from above|top view|bird'?s)\b/i.test(request) && THERE.exec(request);
  if (there) {
    const place = there[1] && (LAND[there[1].toLowerCase()] || there[1].toLowerCase()), time = there[2] && (/sunset|dusk/i.test(there[2]) ? 'sunset' : 'morning'), way = `outdoor('${time || (/sunset|dusk/i.test(request) ? 'sunset' : 'noon')}'${place ? `, place='${place}'` : ', place=…'})`;
    if (!f.outside) no(`They asked for “${there[0].trim()}”, and it stands in a studio`, `Use ${way} in place of studio()`, true);
    else if (f.horizon > 0.98 || f.horizon < 0.02) no(`“${there[0].trim()}” is only ${f.horizon > 0.5 ? 'ground' : 'sky'}: the horizon is outside the picture`, `Use ${way} and camera('three quarter') without numbers of your own`, true);
    else if (place && !f.place && f.objects < 8) no(`Nothing but bare ground says “${there[0].trim()}”`, `Use ${way}: it brings the land, the horizon and what stands there`);
  }
  if (f.plain && !f.bare?.length && !print && !PALE.test(request)) no('All of it is grey, black or white', 'Give each part the colour and surface that the real thing has', true);
  const p = f.picture;
  if (p) {
    if (p.spread < 0.012) no('The picture is empty', 'See that something stands before the camera and is lit', true);
    else if (p.mean < (dark ? 0.02 : 0.09) || p.dark > (dark ? 0.93 : 0.6)) no('The picture is too dark', 'Another studio mood or exposure(1)', p.mean < 0.03);
    else if (p.mean > 0.9 || p.burnt > 0.3) no('The picture is burnt out', 'Less light, a floor that is not white, or exposure(-1)');
  }
  if (f.materials === 1 && f.objects > 5 && !print) no('Everything is made of one material', 'Tell the parts apart by colour and surface');
  else if (f.materials === 1 && f.objects === 1 && !print && !GAME.test(request)) no('It is one piece in one material', 'Add what belongs to a real one: the small parts one knows it by, a second tone, signs of use');
  return out;
}

const rubric = `Look at the big picture first, then at the small one with front, right, back and top (or four moments of a film).
1. Is it known at once for what was asked for, without the title? Are all the things in the wish there, in number, colour and place?
2. Proportions: compare with a real one, part by part. Too thick legs, too small a head, a handle no hand fits?
3. Does everything stand, touch and join as it would in the world? Nothing floats, sinks in, cuts through or is missing on the back.
4. Shape: soft edges, clean bends, no dents, spikes or stripes in the light; enough detail where the eye goes, calm elsewhere.
5. Surfaces: each material is believable, with the right size of its pattern, and the colours go together.
6. Picture: the thing fills it well, light shapes it, there is a clear shadow, the background does not compete.
7. For its purpose: printable without support, light enough for a game, a movement with weight and rhythm.
10 is what a studio would put on its front page, 8 what a customer pays for, 6 what a beginner is proud of. Better the one or two things that change the most.`;

module.exports = { measure, rubric };
