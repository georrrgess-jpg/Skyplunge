'use strict';
// What becomes of each part of a wish. Formerly one part that was not understood, or that belonged to the screen, sent the whole
// wish to the one hand at the mouse. Here every part is looked at for itself: what is clear begins at once, what only the hand at
// the screen can do becomes one job for it in their own words, and a question to the model is about nothing but the rest.
//
// A row of steps in one program stays together: "open Chrome, go to Gmail and look for the mail from Sam" is one thing at the
// screen, although "look for" alone would be a search. Nothing is started here; ../parts/crew.js does that.
const { needsWork, pointsBack } = require('./wishes');

const BEHIND = /^(?:web|think|pc|craft:.*)$/;
/** Steps in whatever is open, whoever says them. */
const STEP = /^(?:open|launch|go (?:to|back)|switch to|click|press|type|scroll|select|paste|copy|close|minimi[sz]e|maximi[sz]e|bring up|zoom|log ?in|sign ?in|enter|drag|play|fill|tap|hit)\b/i;
const OPENS = /^(?:open|launch|start|go to|switch to|bring up)(?: up)? (.+)$/i;
const BROWSES = /\b(?:chrome|edge|firefox|browser|brave|opera|vivaldi|new tab|google|youtube|amazon|ebay|gmail|website|\w+\.(?:com|org|net|io|ca|uk|de))\b/i, WRITES = /\b(?:word|notepad|docs?|onenote|outlook|gmail|mail|notion|document|excel|sheets?|power ?point|slides)\b/i;
const LOOKS = /^(?:find|look|search|check|compare|get|show|read|watch|buy|book|order|see)\b/i, WRITTEN = /^(?:write|draft|compose|type|note|add|put|make|create|send|reply|insert)\b/i;
const FILES = /\b(?:my|the) (?:[\w-]+ )?(?:downloads|desktop|documents|pictures|music|videos)\b(?: folder)?|\b(?:in|from) (?:my|the) [\w-]+ folder\b/i;
const low = (s) => s.replace(/^\p{Lu}(?=\p{Ll}|\s)/u, (c) => c.toLowerCase());

/** Whether this goes on in what has just been opened: looking something up in a browser, writing in Word. In another program nobody knows. */
function goesOnIn(opened, p) {
  if (STEP.test(p.text) || ['', 'front', 'hands'].includes(p.kind)) return true;
  return (BROWSES.test(opened) && LOOKS.test(p.text)) || (WRITES.test(opened) && WRITTEN.test(p.text)) || (!BROWSES.test(opened) && !WRITES.test(opened) && LOOKS.test(p.text) && !/\s(?:for|about|in|near|under|on|to)\s/i.test(p.text));
}

/** A reminder and an alarm are told as they stand, whatever "it" was. */
const AS_SAID = /^(?:remind|wake|set|add|note)\b/i;
/**
 * What waits for one that is asked about is asked about as well, and so is "the seller", whom nobody has named, when there is a question anyway.
 * And so is what points back from behind such a part: nobody knows yet whether "it" is what comes of that one, and a step that is
 * done too early is done with the wrong thing.
 */
function unsure(parts, ask) {
  if (!ask.size) return ask;
  parts.forEach((p, i) => {
    const text = p.text.replace(/["“][^"”]*["”]/g, ' '), known = parts.slice(0, i).flatMap((x) => telling(x.text)), whom = [...text.matchAll(/\bfor the ([a-z]{4,})$/g)].some(([, w]) => !telling(w).some((x) => known.includes(x)));
    if (p.after.some((n) => ask.has(n)) || (p.kind === 'think' && whom && parts.slice(0, i).some((x) => ask.has(x.n) || x.kind === 'web'))) ask.add(p.n);
    const open = parts.slice(0, i).filter((x) => ask.has(x.n));
    if (open.length && !(p.kind === 'now' && AS_SAID.test(p.text)) && pointsBack(p.text, open.map((x) => x.text))) ask.add(p.n);
  });
  return ask;
}

/**
 * @param found { parts, doubts } as wishes() and made() give them
 * @param front whether a page, a document or a site stands before them that "my letter" may mean  @param able whether there is a hand behind the windows
 * @param spot (text) => whether a step that this PC knows is over at once and leaves the screen as it is, like the volume
 * @param here (text) => whether it belongs into the document that is open
 * @returns { parts, ask: [numbers of those that nobody has understood, and of what waits for them] }, or null when it is all one thing
 */
function deal({ parts: list, doubts = [], jobs = new Map() }, { front = false, able = true, spot = () => true, here = () => false } = {}) {
  if (list.length < 2 || list.some((p) => /\battach/i.test(p.text))) return null;
  const dim = new Set(doubts), mine = list.map((p) => {
    const q = { ...p, after: [...p.after] };
    if (q.theirs) { delete q.theirs; q.kind = front || !able ? 'front' : 'pc'; dim.delete(q.n); }
    if (q.kind === 'pc' && !able) q.kind = 'hands';
    if (q.kind === 'now' && !spot(q.text)) q.kind = 'hands';
    if ((!q.kind && STEP.test(q.text)) || (q.kind === 'pc' && !q.after.length && OPENS.test(q.text))) (q.kind = 'hands'), dim.delete(q.n);
    if (q.kind === 'front' || (BEHIND.test(q.kind) && !q.after.length && here(q.text))) (q.kind = 'hands'), dim.delete(q.n);
    if (!q.kind) dim.add(q.n);
    return q;
  });
  // Steps at the screen that stand next to each other are one job, with what goes on in the program that they open.
  const out = [], into = new Map();
  let opened = '';
  for (const p of mine) {
    const last = out.at(-1), waits = needsWork(p, mine) && p.after.some((n) => BEHIND.test(mine[n - 1]?.kind || '') && !into.has(n));
    const steps = last?.steps && !waits && !p.cond && !last.cond && !last.local && !p.local && (p.kind === 'hands' || (opened && goesOnIn(opened, p)));
    if (steps) {
      last.text += ` and then ${low(p.text)}`;
      into.set(p.n, last.n);
      dim.delete(p.n);
    } else {
      out.push(p.kind === 'hands' ? { ...p, steps: true } : p);
      opened = '';
    }
    if (p.kind === 'hands') opened = OPENS.exec(p.text)?.[1] || opened;
  }
  const moved = (n) => into.get(n) ?? n, all = out.map(({ steps, ...p }) => ({ ...p, after: [...new Set(p.after.map(moved))].filter((n) => n !== p.n) }));
  if (all.length < 2) return null;
  const ask = unsure(all, new Set(all.filter((p) => dim.has(p.n)).map((p) => p.n)));
  const byN = new Map(all.map((p) => [p.n, p])), needs = (p) => p.after.some((n) => (byN.has(n) ? byN.get(n).kind !== 'now' : jobs.has(n)));
  const clear = all.filter((p) => !ask.has(p.n) && BEHIND.test(p.kind)), free = clear.filter((p) => !needs(p));
  // "Find a flight and book it": whoever has found it has it before them.
  // With files in a folder nobody has to look on.
  if (all.length === 2 && needs(all[1]) && !all[1].local && !all[1].put && ['pc', 'hands', ''].includes(all[1].kind) && !(all.every((p) => p.kind === 'pc') && FILES.test(all[0].text) && !front)) return null;
  if (!free.length && !(ask.size > 1 && all.filter((p) => BEHIND.test(p.kind)).length > 1)) return null;
  // One small thing beside a step that nobody knows is not worth a question.
  if (ask.size && all.length === 2 && !clear.length) return null;
  const now = new Map(all.map((p, i) => [p.n, i + 1]));
  return { parts: all.map((p, i) => ({ ...p, n: i + 1, after: p.after.map((n) => now.get(n) ?? n) })), ask: [...ask].map((n) => now.get(n)).sort((a, b) => a - b) };
}

const DULL = new Set(['the', 'and', 'for', 'its', 'one', 'out', 'make', 'write', 'find', 'look', 'then', 'also', 'with', 'from', 'that', 'this', 'them', 'into', 'about', 'some', 'please', 'create', 'draw', 'design', 'show', 'tell', 'give', 'which', 'what', 'have', 'each', 'both', 'best', 'good', 'your', 'their', 'there']);
const telling = (s) => (String(s).toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !DULL.has(w)).map((w) => w.replace(/(?:ies|es|s|ing)$/, ''));
/** The parts of which a plan says nothing at all. The model may well put two into one job, but none may vanish. */
function missing(parts, plan) {
  const said = new Set(plan.flatMap((j) => telling(`${j.title} ${j.text}`))), all = parts.map((p) => telling(p.text.split('\n')[0]));
  return parts.filter((p, i) => {
    const words = all[i], own = words.filter((w) => !all.some((o, k) => k !== i && o.includes(w)));
    // "Make the render my wallpaper" beside "render it from the front": the render is in the plan either way, and only the wallpaper tells that this part is not.
    return words.length > 0 && (words.filter((w) => said.has(w)).length < Math.max(1, words.length / 3) || (own.length > 0 && own.length < words.length && !own.some((w) => said.has(w))));
  });
}

/** The number of what is under way already and that a line of the plan only says once more, under whatever number, or 0. */
function twin(text, leads, open) {
  const words = telling(text), hits = (list) => words.filter((w) => list.some((p) => telling(p.text.split('\n')[0]).includes(w))).length, mine = hits(leads);
  if (!words.length || mine < Math.max(1, words.length * 0.6) || mine <= hits(open)) return 0;
  return leads.map((p) => ({ n: p.n, hits: hits([p]) })).sort((a, b) => b.hits - a.hits)[0].n;
}

const PICTURE = /\b(?:pictures?|images?|render(?:ing)?s?|drawings?|photos?|paintings?|sketch(?:es)?|models?)\b/i, SHOWS = /^craft:(?:blender|picture|photo|art|shape|circuit)$/;
/**
 * What a part needs that the plan has left out, and of whose place it therefore says nothing. "Make the render my wallpaper" needs whoever renders.
 * @param list the jobs before it  @param leans whether it says "it" or "them"  @returns their numbers
 */
function needed(text, list, leans = false) {
  const named = [...String(text).matchAll(/\b(?:the|my|both|that) ((?:[\p{L}-]+ )?[\p{L}-]+)/giu)].flatMap((m) => telling(m[1])), says = (j) => telling(`${j.title || ''} ${String(j.text).split('\n')[0]}`);
  const pictured = [...String(text).matchAll(/\bthe ([\p{L}-]+)/giu)].some((m) => PICTURE.test(m[1]));
  const on = list.filter((j) => says(j).some((w) => named.includes(w)) || (pictured && (SHOWS.test(j.kind || '') || (/^(?:make|draw|paint|sketch|model|render|design)\b/i.test(j.text) && PICTURE.test(j.text)))));
  // "It" is a thing, and no deed on the PC.
  const it = leans && !on.length && (list.findLast((j) => !['pc', 'hands', 'now'].includes(j.kind)) || list.at(-1));
  return [...new Set([...on, ...(it ? [it] : [])].map((j) => j.n))];
}

module.exports = { deal, missing, needed, unsure, twin };
