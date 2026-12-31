'use strict';
// Before Bob says "done" to something he has made by hand in Blender: is it more than a bare shape? The program itself shows
// a new shape in grey and calls nothing missing, so only his own steps tell. He is sent back once and not again: whoever really
// wants the bare shape gets it, and an endless loop costs more than a grey apple.
const { active } = require('./know/studio');

const MAKES = /\b(?:make|create|model|build|sculpt|design|add|put)\b(?: me| us)?(?: up)? (?:an?|some|another|two|three|four|five|\d+|the)? ?(.+)/i;
// Work on what is there, tools of the program, and the plain bodies one asks for by name as a beginning.
const PARTS = /^(?:(?:new|simple|small|big|basic|plain|empty|default|second|third|other|uv|ico) )*(?:cubes?|spheres?|planes?|cylinders?|cones?|torus(?:es)?|circles?|grids?|monkeys?|suzanne|mesh(?:es)?|empt(?:y|ies)|cameras?|lights?|lamps? to|suns?|curves?|bezier|text|armatures?|bones?|modifiers?|bevels?|loop ?cuts?|edge ?loops?|vert(?:ex|ices)|vertex groups?|faces?|edges?|collections?|key ?frames?|materials?|textures?|nodes?|shaders?|scenes?|files?|renders?|copy|copies|duplicates?|holes?|seams?|uvs?|booleans?|arrays?|mirrors?|subdivision\w*|constraints?|drivers?|bigger|smaller|it|this|that|them)\b/i;
const PLAIN = /\b(?:without|no) (?:any )?(?:colou?rs?|materials?|textures?)\b|\b(?:only|just) the (?:shape|form|mesh)\b|\bblock-?out\b|\bbase ?mesh\b|\bun(?:textured|coloured|colored|painted)\b|\bgr[ae]y\b|\bprint/i;
const COLOURED = /\bmaterial|\bbase colou?r|\bcolou?r|\bshading\b|\bprincipled|\btexture|\bvertex paint|\bhex\b|#[0-9a-f]{6}\b/i;

/** @param o { wish, entries: his steps as { line }, front: the window } @returns what is missing, or '' */
function unfinished({ wish = '', entries = [], front = null }) {
  const thing = MAKES.exec(wish)?.[1];
  if (!thing || PARTS.test(thing) || PLAIN.test(wish) || active(front) !== 'blender' || !entries.length) return '';
  if (entries.some((e) => COLOURED.test(e.line || ''))) return '';
  return 'what you made still has no colour, so to them it is an unfinished grey shape. Go on without asking: a material with a fitting Base Color on each part (Properties, the ball tab, New), the small parts one knows it by (an apple has a dimple, a stalk and a leaf), Shade Smooth, a light, then key z and Material Preview, so that they see it. If it has all that already, or they wanted only the shape, repeat the done';
}

module.exports = { unfinished };
