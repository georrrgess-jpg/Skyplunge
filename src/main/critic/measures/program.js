'use strict';
// How good a small program is, by what was found when it was opened, pressed, played and tested, see ../../craft/program/page.js.
// Here it is only weighed: what a user would run into is grave, what a careful engineer would still put right is not.
const fs = require('fs');
const path = require('path');
const { split, typeOf, isTest } = require('../../craft/program/files');

const some = (list, most = 4) => `${list.slice(0, most).join('; ')}${list.length > most ? ` and ${list.length - most} more` : ''}`;

/** Functions that nobody calls and classes that nothing has: only where that is certain. */
function dead(source) {
  const { files } = split(source), all = [...files.values()].join('\n'), out = [];
  const once = (name) => (all.match(new RegExp(`(?<![\\w$-])${name.replace(/[$]/g, '\\$&')}(?![\\w$-])`, 'g')) || []).length < 2;
  for (const [name, text] of files) {
    if (/^c?js$/.test(typeOf(name)) && !isTest(name)) for (const m of text.matchAll(/^[ \t]*(?:async )?function\*? ([A-Za-z_$][\w$]*)\s*\(|^const ([A-Za-z_$][\w$]*) = (?:async )?(?:\([^)]*\)|\w+) =>/gm)) if (once(m[1] || m[2])) out.push(`${m[1] || m[2]}() in ${name}`);
    if (typeOf(name) === 'py' && !isTest(name)) for (const m of text.matchAll(/^def ([a-z_]\w*)\(/gm)) if (once(m[1]) && m[1] !== 'main') out.push(`${m[1]}() in ${name}`);
  }
  const css = [...files].filter(([n]) => /^(?:css|html)$/.test(typeOf(n))).map(([n, t]) => (typeOf(n) === 'css' ? t : [...t.matchAll(/<style[^>]*>([^]*?)<\/style>/gi)].map((m) => m[1]).join('\n'))).join('\n').replace(/\/\*[^]*?\*\/|\{[^{}]*\}/g, ' ');
  const rest = [...files].map(([n, t]) => (typeOf(n) === 'css' ? '' : t.replace(/<style[^>]*>[^]*?<\/style>/gi, ''))).join('\n');
  for (const name of new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]))) {
    // A name may be put together, such as `card-${suit}`: then its beginning is there
    const built = name.split('-').slice(0, -1).some((_, i, a) => new RegExp(`${a.slice(0, i + 1).join('-')}-(?:\\$\\{|['"\`])`).test(rest));
    if (!built && !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(rest)) out.push(`the style .${name}`);
  }
  return out;
}

function measure({ request = '', made, source }) {
  const out = [], add = (grave, what, fix = '') => out.push({ grave, what, fix }), r = made.report || {}, p = r.page;
  if (p) {
    const pages = Object.entries(p.pages), on = (name) => (pages.length > 1 ? ` on ${name}` : '');
    const wrong = p.wrong.filter((w) => !p.again.includes(w)), hosts = r.hosts || [], far = p.asked.filter((u) => !hosts.some((h) => u.includes(`//${h}`)));
    if (wrong.length) add(true, `Errors in the console: ${some(wrong)}`, 'Find the cause of each.');
    if (p.again.length) add(true, `After it was used and opened again: ${some(p.again)}`, 'What it has kept has to be readable for it, and broken data must not stop it.');
    if (p.own.length) add(true, `It fetches its own files (${some(p.own)}), which a browser refuses on a page opened from a folder`, 'Put the data into a .js file.');
    if (far.length) add(true, `It wants things from the internet: ${some(far)}`, 'Everything has to be in its files.');
    if (p.outside?.some((u) => /^file:/i.test(u))) add(true, `Links lead out of its folder: ${some(p.outside.filter((u) => /^file:/i.test(u)))}`);
    for (const [name, { desk, phone }] of pages) {
      if (desk.empty) add(true, `Nothing can be seen${on(name)}`);
      if (phone.overflow.length) add(true, `Wider than a phone${on(name)}: ${some(phone.overflow)}`, 'Let it wrap or shrink: minmax(0, 1fr), flex-wrap, max-width: 100%, or a box of its own that scrolls.');
      else if (desk.overflow.length) add(false, `Wider than the window on a desktop${on(name)}: ${some(desk.overflow)}`);
      const faint = [...new Set([...desk.contrast, ...phone.contrast])], unseen = faint.filter((t) => Number(/ ([\d.]+):1 instead/.exec(t)?.[1]) < 2.5);
      if (faint.length) add(unseen.length > 0, `Hard to read${on(name)}: ${some(unseen.length ? unseen : faint)}`, 'Make the text darker or the ground lighter, or the other way round.');
      if (desk.nameless.length || phone.nameless.length) add(true, `Buttons or links without a name${on(name)}: ${some(desk.nameless.length ? desk.nameless : phone.nameless)}`, 'Give them words or an aria-label.');
      if (desk.unlabelled.length) add(false, `Fields without a label${on(name)}: ${some(desk.unlabelled)}`, 'A placeholder is no label.');
      if (desk.noalt.length) add(false, `Pictures without words for those who can’t see them${on(name)}: ${some(desk.noalt)}`, 'alt="" for mere decoration.');
      if (phone.tiny.length) add(false, `Too small for a finger${on(name)}: ${some(phone.tiny)}`);
      if (phone.small.length || desk.small.length) add(false, `Very small text${on(name)}: ${some([...new Set([...desk.small, ...phone.small])])}`);
      if (phone.cut.length) add(false, `Words are cut off on a phone${on(name)}: ${some(phone.cut)}`);
      const tall = phone.canvases.find((c) => c.h > 800 || c.w > 392);
      if (tall) add(false, `The playing field is ${tall.w}×${tall.h}px on a phone of 390×844${on(name)}`, 'Fit it into both the width and the height.');
    }
    if (p.dark?.contrast.length || p.press.theme?.contrast.length) { const l = [...new Set([...(p.dark?.contrast || []), ...(p.press.theme?.contrast || [])])]; add(l.some((t) => Number(/ ([\d.]+):1 instead/.exec(t)?.[1]) < 2.5), `Hard to read in the dark theme: ${some(l)}`); }
    if (p.press.dead.length) add(true, `Nothing listens to these buttons: ${some(p.press.dead)}`, 'Connect them, or take them out.');
    if (p.press.still.length) add(false, `Pressed twice, and nothing could be seen to happen: ${some(p.press.still)}`, 'If it is right, disable it for as long as it can do nothing.');
    if (p.press.covered.length) add(false, `Can’t be pressed, something lies over it: ${some(p.press.covered)}`);
    if (p.play) {
      if (p.play.deaf) add(true, `It names keys (${p.play.told.join(', ')}), but nothing listens to the keyboard`);
      else if (!p.play.keys.length) add(true, `With the same luck and time, the game went the same with and without its keys (${p.play.silent.join(', ')})`, 'See whether it starts by its button or Enter, and what the key handler compares.');
      if (p.play.wrong) add(true, `While playing: ${p.play.wrong}`);
      if (p.play.each > 12) add(false, `One frame takes ${Math.round(p.play.each)} ms; 16 are all there is`, 'Draw less, or keep what stays the same on a canvas of its own.');
    }
  }
  if (r.tests?.failed) add(true, `${r.tests.failed} of its tests fail: ${some(r.tests.text.split('\n').filter((l) => /^(?:not ok|FAIL|ERROR|\w*Error)/.test(l)), 5)}`, 'Look which is wrong, the program or the test. Never weaken a test only to pass it.');
  else if (r.tests && !r.tests.not && !r.tests.ok) add(true, 'There are test files, but no test ran');
  if (r.deeds?.some((d) => /deletes/.test(d)) && !/\b(?:delet|remov|eras|wip)\w*/i.test(request)) add(true, 'It deletes files for good, which nobody asked for', 'Move them into a folder instead, so that it can be undone.');
  if (r.deeds?.some((d) => /internet/.test(d)) && !r.hosts?.length) add(false, 'It goes to the internet', 'Only if the wish cannot be met without; then say so with the option net=HOST.');
  if (r.trial?.stopped) add(true, `The trial was stopped, as it ${r.trial.stopped.replace(/^the program /, '')}`, 'It may only work in the folder that it is given.');
  else if (r.trial && r.trial.code) add(true, `The trial ended with an error (${r.trial.code})`);
  plain({ request, r, source, add });
  const unused = dead(source || '');
  if (unused.length) add(false, `Not used by anything: ${some(unused, 6)}`, 'Take it out, or use it.');
  return out;
}

/** All that the kit has a style or a behaviour for, as one text. */
let kitText = '';
const ofKit = () => (kitText ||= ['kit.css', 'behave.js', 'index.js'].map((f) => fs.readFileSync(path.join(__dirname, '../../craft/program/kit', f), 'utf8')).join('\n'));

/** What works and still looks as if nobody had cared: what the browser gives by itself, and a window that stays empty. */
function plain({ request, r, source, add }) {
  const { files } = split(source || ''), all = [...files.values()].join('\n'), kit = /href\s*=\s*["'][^"']*kit\.css/i.test(all), p = r.page, main = p?.pages[r.main]?.desk || Object.values(p?.pages || {})[0]?.desk;
  if (!main || /\b(?:plain|bare|unstyled|raw|only|just) (?:html|page|text)\b|\b(?:without|no) (?:css|styles?|styling|design)\b/i.test(request)) return;
  const game = main.canvases.some((c) => c.w > 200), site = (main.words > 60 || Object.keys(p.pages).length > 1) && !game;
  if (main.blue?.length) add(false, `Links in the blue of the browser: ${some(main.blue)}`, 'var(--accent-ink), as the kit has it.');
  if (site && !kit && !/@font-face/.test(all)) add(false, 'Only the typefaces of the system, as on a form of an office', 'The kit (kit.css) with a data-theme that suits the subject.');
  if (!kit && !/:hover/.test(all) && /<(?:button|a)\b/i.test(all)) add(false, 'Nothing answers when the mouse is over it', ':hover for what can be pressed, or the kit.');
  if (!game && !main.empty && main.used < 34) add(false, `Only ${main.used} percent of a desktop window are used, the rest is empty`, 'Let it fill the window: what they look at large, numbers and history beside it (main.app), or larger type.');
  // A class that they thought the kit had: nothing happens, and the largest number on the page looks like all other words.
  const names = kit ? [...new Set([...files].filter(([n]) => typeOf(n) === 'html').flatMap(([, t]) => [...t.replace(/<script[^]*?<\/script>/gi, '').matchAll(/\sclass\s*=\s*"([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/))))].filter((c) => /^[a-z][\w-]*$/i.test(c)) : [];
  const known = names.length && `${ofKit()}\n${[...files].map(([n, t]) => (typeOf(n) === 'html' ? [...t.matchAll(/<(?:style|script)[^>]*>([^]*?)<\/(?:style|script)>/gi)].map((m) => m[1]).join('\n') : t)).join('\n')}`, lost = names.filter((c) => !new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(known));
  if (lost.length) add(false, `Neither the kit nor you have a style for ${some(lost.map((c) => `.${c}`))}`, 'Take a class of the kit (.num for a large number), write the style, or take it out.');
  if (p.hollow?.length) add(false, `Still empty after everything was pressed: ${some(p.hollow)}`, 'See whether it works; and begin with an example, or say in its place what will stand there.');
  if (site && !/<(?:img|svg|canvas|video|picture)\b/i.test(all.replace(/<link\b[^>]*>/gi, ''))) add(false, 'A website without a single picture', 'A .svg file with one line that Bob paints, large in the first screen.');
}

const rubric = `You are a senior engineer who also knows design, and this goes to a customer today. Look at both pictures (desktop; then phone and in use) and at your own source:
1. Does it do all of the wish, also the parts that nobody says aloud (pause, reset, empty state, win and lose, saving)?
2. Would it break: wrong input, a double click, a reload in the middle, a hidden tab, a tiny or huge window, the next midnight?
3. Does it look made for this subject by someone with taste: hierarchy, alignment, even spacing, calm colours, no empty holes, no crowding, nothing cut off or overlapping, the phone as good as the desktop?
4. Are the words right: specific, no filler, no invented facts, right spelling and numbers?
5. Would you like to maintain it: names, one place for state and constants, no copied blocks, tests that test something?
6 means it works; 8 a careful professional; 9 to 10 only when you would change nothing.`;

module.exports = { measure, rubric, dead };
