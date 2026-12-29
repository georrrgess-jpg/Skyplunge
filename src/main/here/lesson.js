'use strict';
// A single, tool-free answer. The model can choose a local subject number,
// never a point or a rectangle. Keep the two asides with their own step.
const { plain, moreOf } = require('../explain/wishes');
const { guidePhrase } = require('../showme/steps');
const { askModel } = require('../video/model');
const { isSecret } = require('../memory/secrets');

const START = /^(?:explain|walk me through|help me understand) (?:(?:this|that|the)(?: (?:excel |selected |current )?(?:chart|graph|formula|code|function|line(?: of code)?|form|settings(?: page)?|picture|image|window|page|screen|diagram|pdf|table))?|what (?:i'm|i am) pointing (?:at|to)|what's under (?:my |the )?(?:pointer|cursor))(?: (?:right here|here|on (?:my |the )?screen|in (?:this window|place|excel|word)|under (?:my |the )?(?:pointer|cursor)|step by step))?$/;
function command(text, active) {
  if (typeof text !== 'string' || text.length > 220) return '';
  const t = plain(text);
  if (START.test(t) && !/^(?:explain|walk me through|help me understand) (?:this|that|the)(?: step by step)?$/.test(t)) return 'start';
  if (!active) return '';
  if (/^(?:clear|erase|hide|dismiss)(?: (?:it|this|that|the (?:marks|explanation|drawings)))?$/.test(t)) return 'clear';
  if (/^save (?:this|it|that|the explanation)(?: as (?:an? )?(?:annotated )?(?:image|picture|png))?$/.test(t)) return 'save';
  const go = guidePhrase(t);
  if (['back', 'next', 'again'].includes(go)) return go;
  const kind = moreOf(t)?.kind;
  return ['why', 'simpler'].includes(kind) ? kind : '';
}

const BRIEF = `Explain the requested subject on this window in 1 to 8 short steps in the user's language.
Prefer the pointed subject when relevant. For a formula use the exact Excel formula and its visible input cells.
For a chart explain the axes and actual comparisons. For code explain the visible logic. For settings and forms explain effects without recommending an irreversible action. Explain only what is supported. Omit anything that has no subject. Never invent text or values hidden by a mask.
Return {"steps":[{"subject":1,"mark":"ring","say":"One short sentence.","why":"One reason.","simpler":"A simpler sentence."}]}.
Use existing integer subject IDs only. Each sentence is under 140 characters. Give a real reason and a plain alternative now.
Mark is ring, arrow, bracket, underline, number, dim or line. Use number for ordered items. For a hypothetical comparison use line only, add "to":secondSubjectId and "label":"without that week" naming what the dashed line adds. Never pass off a hypothetical as measured data. Use a line only between two real matching anchors. Do not give coordinates. If needed include "also":[otherSubjectId] for up to two related items. Return an empty steps array when uncertain.`;

async function explain(ctx, question, choices, image, signal, pointer) {
  const subjects = choices.map(({ name, kind, pointed }, i) => ({ id: i + 1, name, kind, ...(pointed && { pointed }) }));
  return askModel(ctx, { instructions: BRIEF, payload: { question, subjects, pointerInImagePixels: pointer }, images: image ? [{ image }] : [], max: 2400 }, signal);
}

const clean = (s, n = 160) => {
  if (typeof s !== 'string' || s.length > n || isSecret(s) || /[\p{Cf}\p{Cc}]/u.test(s)) return '';
  return s.trim().split(/(?<=[.!?。！？])\s+/u)[0];
};
const marks = new Set(['ring', 'arrow', 'bracket', 'underline', 'line', 'number', 'dim']);
function lesson(reply, choices) {
  if (!Array.isArray(reply?.steps)) return [];
  const get = (id) => Number.isInteger(id) && choices[id - 1]?.key;
  const steps = [];
  for (const part of reply.steps.slice(0, 8)) {
    const key = get(part?.subject), mark = part?.mark, say = clean(part?.say);
    if (!key || !say || !marks.has(mark)) continue;
    const to = mark === 'line' && get(part.to), label = mark === 'line' && clean(part.label, 44);
    if (mark === 'line' && (!to || to === key || !label)) continue;
    const also = Array.isArray(part.also) ? [...new Set(part.also.map(get))].filter((x) => x && x !== key && x !== to).slice(0, 2) : [];
    steps.push({ key, mark, say, why: clean(part.why), simpler: clean(part.simpler), to, label, also });
  }
  return steps;
}

module.exports = { command, explain, lesson };
