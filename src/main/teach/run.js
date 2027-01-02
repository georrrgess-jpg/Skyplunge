'use strict';
// From "do my weekly invoice for Miller" to the lines to run, and what is
// learned when a step had to be done another way.
const { remembered } = require('../later');
const { keyOf } = require('./store');
const { guarded } = require('./checkpoint');
const { meant } = require('./dates');
const { filledIn, valueOf, escape, flat, opOf, gaps, TYPES, check, MOST } = require('./lines');
const { VERBS } = require('../asked');
const { secondThought, takenBack } = require('../language');

const DO = /^(?:(?:can|could|would) you |please |now |let'?s |go (?:ahead )?and |i (?:want|need) (?:you )?to |time (?:for|to do) )*(?:(?:do|run|start|make|create|prepare|begin|go through|carry out|execute|write|use|show(?: me)?|open|draft|new) )?(?:(?:the|my|our|a|an|another|that|this) )*(?:skill (?:called )?)?/i;
const LINKS = /^(?:for|with|to|from|about|on|in|at|of|by|called|named|titled|saying|and|using|dated|as|is|=|:|,)\b[:,\s]*|^[:,=\s]+/i;
// "... for Miller and then send it to him": more than the skill can do, and no name of a customer.
const MORE = new RegExp(`(?:\\b(?:and|then)|[,;])\\s+(?:(?:and|then|also|after that|please)[, ]+)*(?:${VERBS}|print|do|run|call|show) (?=\\w)|\\b(?:and then|then) (?:${VERBS}|print|do|run|call|show)\\b|,\\s*then\\b`, 'iu');
const straight = remembered((s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').replace(/,? please$/i, ''));
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Cuts "for Miller with amount 200" into the values of the params, or null when some of it is left over. */
function assign(rest, params, about) {
  const values = {};
  let s = rest.trim();
  const isDate = (p, v) => p.kind === 'date' && valueOf(p, v, about) !== null;
  const open = () => params.filter((p) => !(p.key in values));
  if (!s) return values;
  // Those that are named come first: "amount 200", "with the amount 200", "subject: lunch".
  const labels = open().map((p) => ({ p, re: new RegExp(`(?:^|[\\s,]+)(?:(?:and|with|for|the|a|an|as)[\\s,]+)*(?:${p.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?:\\s*[:=]\\s*|\\s+(?:is |of |to be )?)(?=\\S)`, 'i') }));
  const hits = labels.map(({ p, re }) => ({ p, m: re.exec(s) })).filter((h) => h.m).filter((h, _, all) => !all.some((o) => o !== h && o.m.index === h.m.index && o.p.label.length > h.p.label.length)).sort((a, b) => a.m.index - b.m.index); // "file name" is not the "file"
  const link = /^[\s,]+/;
  /** Cuts a date off the end, "200 for last Friday", if there is one to give. @returns what is left */
  const undated = (text) => {
    for (const p of open().filter((x) => x.kind === 'date')) {
      const cuts = [...text.matchAll(/(?:^|[\s,]+)(?=(?:for|on|from|in|dated|as of|the|last|next|this|today|tomorrow|yesterday)\b)/gi)].map((m) => m.index);
      const read = (i) => text.slice(i).replace(link, '').replace(LINKS, '');
      const cut = [0, ...cuts].find((i) => isDate(p, read(i)));
      if (cut === undefined) continue;
      values[p.key] = read(cut);
      return text.slice(0, cut).trim();
    }
    return text;
  };
  /** Shares out what is left among those that have to be told. */
  const share = (text, to) => {
    const parts = to.length > 1 ? splitUp(text, to) : [text];
    if (parts.length === 1 && to.length > 1) to = [alike(text, to), ...to];
    parts.forEach((v, i) => (values[to[i].key] = v.trim()));
  };
  const must = () => (open().filter((p) => p.kind !== 'date' && p.ask));

  hits.forEach(({ p, m }, i) => {
    const v = s.slice(m.index + m[0].length, hits[i + 1]?.m.index ?? s.length).trim().replace(/[,\s]+(?:and)?$/i, '');
    if (p.kind === 'date') return void (isDate(p, v) && (values[p.key] = v));
    if (!v) return;
    values[p.key] = v; // so that it is no longer open
    const rest = undated(v);
    if (i === hits.length - 1) share(rest || v, [p, ...must()]);
    else values[p.key] = rest || v;
  });
  if (hits.length) {
    if (hits.some((h) => !(h.p.key in values))) return null;
    s = s.slice(0, hits[0].m.index).trim();
  }
  if (!s) return values;
  if (!LINKS.test(s)) return null; // "invoice template" is not the skill "invoice"
  s = undated(s.replace(LINKS, ''));
  if (!s) return values;
  // What was chosen from a list is only meant when it is said as it stands there.
  const free = open().filter((p) => p.kind !== 'date' && !p.of), choice = free.find((p) => p.kind === 'choice' && [p.value, ...(p.options || [])].some((o) => same(String(o), s)));
  const to = must().length ? must() : choice ? [choice] : free.some((p) => p.kind !== 'choice') ? free.filter((p) => p.kind !== 'choice') : free;
  if (!to.length) return null;
  share(s, to);
  // "garden.png as Garden web" is no width.
  return params.some((p) => p.kind === 'amount' && values[p.key] !== undefined && (!/\d/.test(values[p.key]) || values[p.key].length > 30)) ? null : values;
}
/** Which of several values a lone one is meant for: "6 boxes of envelopes" is the text that had "20 boxes of paper" in it, "17:30" the time. Else the first. */
function alike(text, to) {
  const form = (s) => s.replace(/\d/g, '0'), words = (s) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 1)), mine = words(text);
  const like = to.map((p) => ({ p, n: !p.value ? 0 : form(p.value) === form(text) && /\d/.test(text) ? 9 : [...words(p.value)].filter((w) => mine.has(w)).length })).sort((a, b) => b.n - a.n);
  return like[0].n > (like[1]?.n || 0) ? like[0].p : to[0];
}
/** "Sam about lunch" is two values, if the words between them say so. Otherwise all of it is the first, and he asks for the others. */
function splitUp(s, to) {
  const sum = (v) => /\d/.test(v) && v.length < 20;
  const parts = s.split(to[1].kind === 'amount' ? /\s*[,;]\s*(?:and )?|\s+(?:with|and|at|over)\s+/i : /\s*[,;]\s*(?:and )?|\s+(?:about|called|titled|saying)\s+/i).filter(Boolean);
  return parts.length === to.length && parts.every((v, i) => to[i].kind !== 'amount' || sum(v)) ? parts : [s];
}

/**
 * Whether a sentence asks for one of the skills. Only its name or one of its wordings, in full, counts.
 * @returns { skill, values } or null
 */
function wanted(text, skills, about = {}) {
  const s = straight(text.replace(/^(?:hey |ok(?:ay)? )?bob\b[,!. ]*/i, ''));
  if (s.length > 400) return null;
  const starts = [...new Set([s, s.replace(DO, '')])];
  // "March" is what a skill asks for that was shown with "February".
  const dated = (v) => meant(v, 'MMMM YYYY', { now: about.now || new Date() });
  let best = null;
  for (const skill of skills) {
    for (const name of [skill.name, ...skill.wordings].map(straight)) {
      for (const [i, start] of starts.entries()) {
        const plain = name.replace(/^(?:(?:the|my|our|a|an) )+/i, '');
        for (const n of new Set([name, plain])) {
          if (!start.toLowerCase().startsWith(n.toLowerCase()) || /^[\p{L}\p{N}]/u.test(start.slice(n.length))) continue;
          // One word alone, such as "invoice", may be anything. With "do my" before it, or something for it, it is the skill.
          if (i === 0 && !/\s/.test(n) && start.length === n.length) continue;
          const rest = start.slice(n.length).trim();
          // "…, email sam@example.com" is no wish to mail somebody where the skill has a value of that name.
          const plainly = skill.params.reduce((t, p) => t.replace(new RegExp(`([,;]|\\b(?:and|with))\\s+(?:the )?${p.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s:=])`, 'gi'), '$1 -'), rest);
          if (MORE.test(plainly) || takenBack(rest) || secondThought(rest)) continue;
          const values = assign(rest, skill.params, about);
          // "For last month", where a day or a name is needed, was not understood. The model may ask.
          if (values && skill.params.some((p) => p.kind !== 'date' && values[p.key] && !(p.value && dated(p.value)) && dated(values[p.key]))) continue;
          if (values && (!best || n.length > best.length)) best = { skill, values, length: n.length };
        }
      }
    }
  }
  return best && { skill: best.skill, values: best.values };
}

/** "Which customer? Last time it was Miller." */
function ask(p) {
  const label = p.label.charAt(0).toLowerCase() + p.label.slice(1);
  const q = /^(?:what|which|who|when|where)\b/i.test(p.label) ? `${p.label}?` : p.kind === 'date' ? `For which date? (${p.label})` : /^to$/i.test(label) ? 'To whom?' : `What should “${p.label}” be?`;
  return `${q}${p.value ? ` Last time it was ${p.value.slice(0, 60).replace(/[.!?]$/, '')}.` : ''}`;
}

/** @returns { values, missing } where `missing` is the first param that only the user can tell */
function ready(skill, given, about = {}) {
  const values = {};
  for (const p of skill.params) {
    const said = given[p.key];
    if (said === undefined && (p.ask || !p.value)) return { missing: p };
    const v = valueOf(p, said, about);
    if (v === null) return { missing: p, wrong: said };
    values[p.key] = v;
  }
  return { values };
}

/** Voice, the page, rehearsal and model calls all check the same filled-in steps. */
function linesOf(skill, values, { from = '' } = {}) {
  // A step from a video says which skill it is of, so that what is known about it is found.
  const lines = filledIn(skill, values, { from: skill.from === 'file' ? 'file' : from, resolved: true }).map((l) => (skill.id && skill.how ? l.replace(/^learned (?=s\d)/, `learned ${skill.id}/`) : l));
  if (guarded(lines)) {
    const eye = lines.findIndex((l) => opOf(l) === 'byeye');
    if (eye >= 0) throw new Error(`Step ${eye + 1} needs a picture. Replace it with a named button or a step you do yourself before using checkpoints.`);
  }
  return lines;
}

/**
 * The way it went after the model had to step in, as lines with the same gaps.
 * @param entries of the trail: { op, line, sure }
 * @returns the lines, or null when they can't be kept
 */
function repaired(skill, values, entries) {
  if (guarded(skill.lines)) return null; // an automatic suggestion must never drop a checkpoint
  const filled = linesOf(skill, values), lines = [];
  const back = (line) => {
    const i = filled.indexOf(line);
    if (i >= 0) return skill.lines[i]; // one of its own
    const op = opOf(line);
    for (const p of skill.params) {
      const v = values[p.key];
      if (!v || v.length < 2 || ['key', 'cell', 'wait'].includes(op)) continue;
      const as = op === 'open' ? encodeURIComponent(v) : TYPES.has(op) ? escape(v) : flat(v);
      if (op === 'open' && !/^open\s+https?:/i.test(line)) continue;
      line = line.replace(new RegExp(`(?<=^|\\\\[nt]|[^\\p{L}\\p{N}{])${as.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}}])`, 'gu'), () => `{${p.key}}`);
    }
    return line;
  };
  for (const e of entries) {
    if (['done', 'ask', 'note', 'plan', 'step', 'say', 'read', 'zoom', 'list', 'skill', 'end'].includes(e.op)) continue;
    let line = back(e.line);
    // It went by where something was on that day. Next time it has to be looked for again.
    if (!e.sure && !skill.lines.includes(line)) {
      const what = flat(e.line.replace(/^\S+\s*/, '')).slice(0, 80);
      if (!what) return null;
      line = `byeye ${{ scroll: 'Scroll to', drag: 'Drag', type: 'Type' }[e.op] || 'Click'} “${what}”`;
    }
    try {
      check(line, { from: skill.from });
    } catch {
      return null;
    }
    if (lines.at(-1) !== line || opOf(line) !== 'byeye') lines.push(line);
  }
  // Each gap must still be there, or it would do the same for everyone from now on.
  if (!lines.length || lines.length > MOST.lines || skill.params.some((p) => !lines.some((l) => gaps(l).includes(p.key)))) return null;
  bothNames(skill.lines, lines);
  return lines.join('\n') === skill.lines.join('\n') ? null : lines;
}
/** A button that is called something else now keeps its old name behind the new one, for a PC on which nothing has changed yet. */
function bothNames(old, now) {
  for (const [i, line] of now.entries()) {
    if (opOf(line) !== 'press' || old.includes(line) || (i && !old.includes(now[i - 1]))) continue;
    const was = old[i ? old.indexOf(now[i - 1]) + 1 : 0];
    if (!was || opOf(was) !== 'press' || now.includes(was)) continue;
    const names = [...new Set([line, was].flatMap((l) => l.slice(6).split('|').map((n) => n.trim())))];
    now[i] = `press ${names.slice(0, 4).join(' | ')}`;
  }
}

/** Whether a talk with the model is about one of the skills: the one whose words are nearly all there. */
function fitting(text, skills) {
  const said = new Set(keyOf(text).split(' '));
  const hits = skills.map((s) => ({ s, n: Math.max(...[s.name, ...s.wordings].map((n) => {
    const words = keyOf(n).split(' ').filter((w) => w.length > 2);
    return words.length ? words.filter((w) => said.has(w)).length / words.length : 0;
  })) })).filter((h) => h.n >= 0.6).sort((a, b) => b.n - a.n);
  return hits[0]?.s || null;
}

module.exports = { wanted, assign, ready, ask, linesOf, repaired, fitting, straight, same };
