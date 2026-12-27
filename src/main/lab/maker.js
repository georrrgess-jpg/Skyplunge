'use strict';
// A picture for a topic that has none of its own yet. The model writes what is in it, what can be moved and how one follows
// from the other; ./check.js makes it sound; the drawing is all done here. It is only asked when somebody wants such a picture,
// so an ordinary explanation costs nothing more because of it.
const { dataIn } = require('../text/once');
const { makeTheme } = require('../drawing/theme');
const { later } = require('../later');
const check = require('./check');
const { topicOf, HUES, SUBJECTS } = check;

// The list of available pictures is only needed for a custom topic.
const brief = later(() => `You build one small living picture that somebody can go into and try out, to understand a topic. It is drawn from what you write, and every number in it is worked out from your formulas, so they must be the true relations, in real units, with textbook values at the start.
Write one JSON object:
{"title":"Bicycle gears","subject":one of ${SUBJECTS.join(', ')},"hue":"gold","idea":"one surprising sentence",
"vars":[3 to 5 handles {"id":"cadence","name":"Pedalling","unit":"turns a minute","min":30,"max":120,"step":1,"start":80,"more":"faster","less":"slower","say":"a short remark"}, a choice has "options":["a","b"] and counts 0, 1; a switch has "on":true],
"time":{"span":10,"unit":"s"} only if something happens over time,
"out":[2 to 6 results {"id":"speed","name":"Speed","unit":"km/h","digits":1,"is":"cadence * front / rear * 2.1 * 60 / 1000"}],
"places":[{"id":"bike","name":"The bicycle","room":"room, sky, ground, water or space","items":[4 to 9 of them]}, then 1 or 2 places that lie inside an item],
"charts":[{"name":"Speed by pedalling","x":"cadence","y":["speed"]}],
"tries":[2 or 3 {"do":"Ride at 30 without pedalling faster than 80.","hint":"...","when":"speed > 30 and cadence <= 80","so":"what one has found out and why"}],
"notice":[{"ask":"a question that makes one look","answer":"..."}],"near":[["a neighbouring topic","how they hang together"]],"simple":"what is left out"}
An item: {"id":"wheel","name":"Rear wheel","pic":"wheel" or "shape":"...","x":70,"y":60,"size":30,"what":"what it is","does":"what it does here","out":"speed","inside":"id of a later place"}. x and y are the middle, in percent of the board from the top left; size, w and h in percent of its height. Leave room between them. Each of x, y, size, w, h, turn (degrees), level (0 to 1), speed (0 to 3), count, glow (0 to 1) may be a number or a formula, and it is what makes the picture alive: let every handle change something one can see.
Shapes: ball, box, bar and liquid (filled up to level), pipe (from here "to" another id, with things running through at speed), arrow (dx, dy in percent), gas (count dots that move at speed), wave (level is its height, count how many), spring.
Colours for shapes: ${[...HUES].join(', ')}.
Formulas know + - * / ^, comparisons, min max abs sqrt exp ln log sin cos tan round if(test, yes, no), pi, t for the time, the handles and the results before them. Sine and cosine take radians.
Pictures: ${[...check.PICS].filter((n) => !/^(?:dab|light|stroke)/.test(n)).join(' ')}.
Write in the language of the topic as it is given, in short plain sentences for a curious beginner. No dashes between clauses.`);

/** @returns a script that ./check.js can use, or null when nothing came of it */
async function write(once, name, { signal } = {}) {
  return once.data(brief(), { topic: String(name).slice(0, 200) }, 'Build the picture for the topic between the marks.', { signal, read: (text) => { const raw = dataIn(text); return topicOf(raw, name) ? raw : null; } });
}

const kept = new Map();
/** A picture out of the stock, for light and dark, to be put on the canvas. @returns { light, dark } as addresses */
function picture(name) {
  if (!kept.has(name)) {
    const { Scene, toSvg } = require('../drawing/scene');
    const { drawPic } = require('../drawing/pics');
    const out = {};
    for (const look of ['light', 'dark']) {
      const scene = new Scene(makeTheme({ dark: look === 'dark' }));
      scene.item('pic', { x: 0, y: 0 }, [drawPic(scene, name, 100, 100, 172, { still: true })]);
      out[look] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg({ w: 200, h: 200, paper: 'none', items: scene.items, fills: scene.fills }))}`;
    }
    kept.set(name, out);
  }
  return kept.get(name);
}
/** The topic of a script, with the pictures that it needs; null when it cannot be used. */
function build(script, name) {
  const topic = topicOf(script, name);
  if (!topic) return null;
  topic.made.pics = {};
  for (const p of topic.made.places) for (const it of p.items) if (it.pic && !topic.made.pics[it.pic]) try { topic.made.pics[it.pic] = picture(it.pic); } catch { it.shape = 'ball'; }
  return topic;
}

const ANSWER = `You stand beside somebody who is trying out a small model in a picture, and answer what they ask about it, in one to three short plain sentences that are read out loud. What the model shows counts; if it leaves something out, say so. Write one JSON object: {"say":"...","part":"id of the part you talk about, or empty","set":{"id of a handle":number} only when they want to see something changed,"show":{"id of a layer":true}}.`;
/** An answer about what they are looking at. @param about words for the model  @returns { say, part, set, show } or null */
async function answer(once, question, about, { signal } = {}) {
  const got = await once.data(ANSWER, { picture: about }, `They ask: ${String(question).slice(0, 400)}`, { signal });
  return got && typeof got.say === 'string' && got.say.trim() ? got : null;
}
module.exports = { write, build, answer, picture, get BRIEF() { return brief(); }, ANSWER };
