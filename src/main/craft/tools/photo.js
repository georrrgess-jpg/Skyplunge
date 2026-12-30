'use strict';
// Photo edits in GIMP, free and without its window: one photo or a whole folder in one start. The steps are written in the
// language of ../picture/ops.js, which Photoshop shares; ../picture/gimp turns them into fixed code. Originals are only read.
const fs = require('fs');
const path = require('path');
const ops = require('../picture/ops');
const files = require('../picture/files');
const gimp = require('../picture/gimp');

const mend = (text) => Object.assign(new Error(text), { mend: true });
const NAMED = /\b(?:in|with|using|use|through|via|by|have|let) (?:the )?(?:program |app )?gimp\b|^(?:(?:please|bob|hey),? )*gimp\s*[,:]/i;
const THING = /\b(?:photos?|pictures?|pics?|images?|snapshots?|portraits?|selfies?|background)\b|\.(?:jpe?g|png|webp|tiff?|bmp|gif|heic|psd|xcf)\b/i;
const EDIT = /\b(?:edit|crop|cut|cutout|resize|scale|shrink|enlarge|straighten|rotate|turn|flip|mirror|brighten|lighten|darken|sharpen|blur|retouch|touch up|clean up|improve|enhance|fix|correct|adjust|better|make|remove|take|add|put|write|convert|export|change|colou?ri[sz]e|desaturate|warm(?:er)?|cool(?:er)?|brighter|darker|contrast|vignette|black[- ]and[- ]white|sepia|batch)\b/i;
const ASKED = /^(?:(?:so|and|ok(?:ay)?|hey|bob),? )*(?:how|what|why|where|which|who|when|is|are|does|did|do you know|should|tell me|explain|show me how|teach|open|start|launch|close|quit|install|download|find)\b/i;
const ON = /\b(?:bright(?:er|en)?|dark(?:er|en)?|light(?:er|en)?|contrast|crop|tight(?:er)?|warm(?:er)?|cool(?:er)?|cold(?:er)?|satura\w+|colou?r(?:s|ful)?|vivid|muted|sharp(?:er|en)?|soft(?:er|en)?|blur(?:ry|red)?|straight(?:er|en)?|rotate|turn|flip|mirror|bigger|smaller|larger|resize|vignette|grain|noise|shadows?|highlights?|text|words|title|caption|font|background|border|frame|black[- ]and[- ]white|sepia|exposure|spot|dust|square|jpe?g|png|webp|pdf|print|less|more|stronger|subtler)\b/i;

// Of the room, the PC or Bob, and not of a picture: “turn the music up”, “turn it off”, “it’s cold in here”.
const ELSE = /\b(?:volume|music|songs?|heating|thermostat|tv|radio|mode|notifications?|wi-?fi|cancell?ing|talking|pdf files?|in here|outside)\b|\b(?:turn|switch|lights?)\b[^.]*\b(?:on|off)$|\b(?:turn|switch) (?:on|off) (?:the|my) (?:\w+ )?(?:lights?|lamps?)$|^(?:(?:please|now|and),? )*(?:turn|switch) (?:left|right|the page)$|\b(?:make|turn) (?:the|my) screen\b/i;

/** The file a step means. When it is not where the model thinks, one of that name in the user's usual folders is taken. */
function located(file) {
  if (fs.existsSync(file)) return file;
  const name = path.basename(file.replace(/\\/g, path.sep)).toLowerCase(), found = new Set();
  let looked = 0;
  const walk = (dir, deep) => {
    let all;
    try { all = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const f of all) {
      if (++looked > 20000 || found.size > 1) return;
      const at = path.join(dir, f.name);
      if (f.isFile() && f.name.toLowerCase() === name) found.add(at);
      else if (deep && f.isDirectory() && !f.name.startsWith('.')) walk(at, deep - 1);
    }
  };
  for (const dir of files.usual()) walk(dir, 2);
  if (found.size > 1) throw mend(`There is more than one “${name}” in their folders; the whole path has to be known. If it isn’t, answer cannot and ask which folder it is in.`);
  if (!found.size) throw mend(`“${file}” isn’t there, and no “${name}” is in their Pictures, Downloads, Desktop or Documents. If the path was a guess, answer cannot and say which file you couldn’t find.`);
  return [...found][0];
}

/** Checks and settles every file and folder that the steps name. */
function settled(steps, known) {
  return steps.map((s) => {
    const key = s.op === 'batch' ? 'folder' : 'file';
    if (!s.args[key]) return s;
    const at = s.op === 'batch' ? s.args.folder : located(s.args.file);
    if (!files.allowed(at, { known })) throw mend(`“${at}” may not be read: only pictures that they named, or that lie in their Pictures, Downloads, Desktop or Documents.`);
    return { ...s, args: { ...s.args, [key]: at } };
  });
}

function check(source) {
  const { steps, wrong } = ops.read(source, { by: 'gimp' });
  const bad = [...wrong, ...gimp.unfit(steps)], first = steps[0]?.op;
  if (steps.length && !['open', 'new', 'batch'].includes(first)) bad.push('begin with open, new or batch');
  if (first === 'batch' && steps.some((s) => s.op === 'open' || s.op === 'new')) bad.push('after batch no open or new: every picture of the folder is open already, as the layer “Photo”');
  if (steps.length === 1 && first !== 'new') bad.push('there is no edit in it');
  return bad;
}

module.exports = {
  key: 'photo',
  name: 'GIMP',
  makes: 'edits of photos: crop, light, colour, cutout, text, for one or a whole folder',
  find: {
    exe: ['gimp-3.exe', 'gimp-3.2.exe', 'gimp-3.0.exe', 'gimp-2.10.exe'].map((f) => f.replace('gimp-', 'gimp-console-')),
    places: [
      '%ProgramFiles%\\GIMP 3*\\bin\\gimp-console-3*.exe', '%LocalAppData%\\Programs\\GIMP 3*\\bin\\gimp-console-3*.exe',
      '%ProgramFiles%\\GIMP 2\\bin\\gimp-console-2*.exe', '%LocalAppData%\\Programs\\GIMP 2\\bin\\gimp-console-2*.exe',
      // The one from the Microsoft Store can only be started by the name that it puts into this folder, where it does.
      '%LocalAppData%\\Microsoft\\WindowsApps\\gimp-console*.exe',
    ],
    path: ['gimp-console-3.2', 'gimp-console-3.0', 'gimp-console-3', 'gimp-console'],
    linux: ['/usr/bin/gimp-console-3*', '/usr/bin/gimp-console', '/usr/local/bin/gimp-console'],
  },
  missing: 'GIMP isn’t on this PC. It’s free at gimp.org.',
  asks: 'May I start GIMP out of sight to edit your pictures? Your originals stay as they are.',
  critic: 'photo',

  wants(text) {
    const s = String(text || '').trim();
    return NAMED.test(s) && THING.test(s) && EDIT.test(s) && !ASKED.test(s) && !/\bphotoshop\b|\bphotopea\b/i.test(s);
  },
  follows: (text) => ON.test(text) && !ASKED.test(text) && !ELSE.test(text.trim().replace(/(?:,? please)?[\s.!]*$/i, '')),
  check,

  async make({ source, title, dir, program, run, signal, step, project, request = '', given = '' }) {
    const no = require('../picture/people').refuses(request);
    if (no) throw Object.assign(new Error(no), { cannot: true });
    const known = [request, given, project?.brief, project?.request, project?.source].filter(Boolean).join('\n');
    const steps = settled(ops.read(source, { by: 'gimp' }).steps, known);
    const words = steps.filter((s) => s.op === 'text').map((s) => s.args.text).join('\n');
    step('GIMP is at work');
    const it = await gimp.edit({ steps, title, dir, program, run, signal, step });
    if (!it.files.length) throw mend('It ran, but nothing was exported.');
    const facts = { width: it.width, height: it.height, ...(it.layers > 1 ? { layers: it.layers } : {}), ...(it.done > 1 ? { pictures: it.done } : {}), seconds: it.seconds };
    return { files: it.files, pictures: it.look ? [it.look] : [], facts, notes: it.notes, after: it.after, before: it.before, size: it.size, words };
  },
  open: (made) => made.files[0]?.path,

  brief: `
You edit photos the way a careful retoucher does: a few right steps, in the right order, each small. The source is a list of steps, one per line, name "words" key=value; # begins a remark. GIMP does them without a window. Originals are never written; every export is a new file.

THE ORDER THAT WORKS
1. open the photo. Take out spots with heal, before anything moves them.
2. straighten, then crop. The horizon has to be level; -1 to 3 degrees is common, more is rare.
3. White balance with temperature: warm 5 to 15 takes away the blue of shade, warm -5 to -20 the yellow of lamps; tint -10 to 10. Something that is white or grey in life should look so.
4. Light: exposure stops 0.2 to 0.8 for a photo that is too dark as a whole; levels black 5 to 25 and white 235 to 250 for a flat, hazy one; tones shadows 15 to 40 and highlights -15 to -40 where parts are too dark or too bright.
5. Contrast with curves, a gentle S: points="0,0 64,56 192,202 255,255". Stronger than 64,48 192,210 looks cheap. With curves you need no brightness step.
6. Colour: vibrance 10 to 30 rather than hue saturation, which hits skin and sky alike; saturation over 20 is nearly always too much. A look: curves channel=blue points="0,10 255,245" for warm faded film; mono with red=40 green=40 blue=20 for skies with weight.
7. Local things: select an ellipse or box with a wide feather (5 to 10 percent of the picture), then exposure or levels, then select what=none. vignette 10 to 25 leads the eye without being seen.
8. Words, shadow and shapes.
9. resize, then sharpen last, at the size it goes out: amount 40 to 80, radius 0.6 for the web, 1 to 1.5 for print, threshold 2 to 4. Do not sharpen noise: noise reduce 20 to 40 comes before the light steps. Film grain, if wished: noise amount 5 to 12.
10. export.

Less is more. Look at what this photo needs and leave the other steps out; three to seven steps are usual. Night stays night, fog stays soft, a sunset stays warm. Do not add words, frames, vignettes or a look that nobody asked for. When they ask for one thing ("crop it square"), do that and nothing else.

You see the photo only after the first run, before beside or over after. So begin modestly by what they said, then judge with your eyes: is it still too dark, crooked, blue? Are the clouds white holes, is skin orange, are edges glowing? Then change those lines only.

People: light, colour and dust are fine. Faces, bodies, ages and clothes of real people are never changed; answer cannot if that is what is asked.

FILES
Whole paths in quotes, as they were given: open "C:\\Users\\me\\Pictures\\cat.jpg". If only a name is known, write it in their Pictures folder; it is looked for in their usual folders. For a whole folder the first line is batch "C:\\Users\\me\\Pictures\\Trip", and the lines after it are done to every picture in it; no open then, and export keeps the names. For a folder use steps that suit all: levels auto=yes, mild curves, resize, sharpen. One export at the end, more only if asked: export "Cat at the window" as=jpg quality=90. Take jpg for photos, png for a cutout or sharp graphics, webp for a website, pdf or tif for print. long=2048 is good for mail and web. size= cuts from the middle so that it fills the size; so crop by yourself first if what matters is not in the middle. Never enlarge a photo to look better.

LAYERS
The opened photo is the layer "Photo". Light, colour and filters are for the photo or the layer you picked last, not for all layers as in Photoshop: do them before you add other layers, or merge what=visible first. Effects (shadow, stroke, glow) belong to the layer of the last step or layer=. If there are layers, the .xcf with them is saved by itself.
A selection limits every light, colour and filter step until select what=none.
cutout works on a plain, even background (product on white, a sheet of paper). tolerance 8 to 20; higher only when the background has uneven light, as it then eats pale parts of the thing. On a busy background say cannot, or mask with an ellipse if that is a fair answer.
heal takes away a small spot on something even: x and y are its middle, size is the width, a little larger than the spot.

WORDS IN A PICTURE
size in pixels of the picture as it is then: a title about 7 to 10 percent of its height, small lines not under 2.5 percent. Fonts that are on every Windows: Segoe UI, Segoe UI Semibold, Arial, Georgia, Georgia Bold, Impact, Bahnschrift, Trebuchet MS. On a restless photo words need a calm place, or a soft shadow (size 10 to 20, opacity 50), or gradient as=fill from=#000000 to=#000000 opacity=35 before them. Long words wrap by themselves within width=. margin= keeps them off the edge.

EXAMPLE, a dull and crooked landscape for the web:
open "C:\\Users\\me\\Pictures\\lake.jpg"
straighten angle=-1.8
temperature warm=8
levels black=14 white=243
tones shadows=20 highlights=-25
curves points="0,0 64,57 192,202 255,255"
vibrance vibrance=18
resize long=2048
sharpen amount=55 radius=0.7 threshold=3
export "Lake" as=jpg quality=90

EXAMPLE, a product for a shop:
open "C:\\Users\\me\\Pictures\\mug.jpg"
cutout tolerance=12 feather=1
layer "Back" color=#ffffff
order layer=Back to=bottom
pick "Photo"
levels black=6 white=246
shadow layer=Photo size=40 distance=18 angle=90 opacity=30
export "Mug" as=jpg size=product

ALL STEPS (=! has to be there). Lengths are pixels such as 120 or shares such as 12%; at= is center, top, bottom, left, right, top-left and so on; colours are #rrggbb.
${ops.manual('gimp')}
`,
};
