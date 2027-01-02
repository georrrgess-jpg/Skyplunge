import { svg } from './icons.js';
import { palette } from './palette.js';
import { clockText, riskOf, titleOf, endText, splitQuestion, jobStatus, jobsText, wordsOf, lingerFor, canRecall } from './bar.js';
import { Bob } from './bob.js';
import { Thread } from './thread.js';
import { applyTheme } from './themes.js';
import { callText, snapWidth, barRect, barWidth, barHeight, factsOf, faceLabel, canHear, typedAnswer, suggest, behind, isDrawing } from './bar.js';
import { drawLive } from './live-cards.js';
import { ears, showEars, restLine } from './wake-bar.js';
import { startTips, setTip } from './tooltips.js';
import { bar as glassOf } from './grow.js';
import { MOVE, SCENE, flows, marker, place, pop, remember, renew, swapText, sweep, together } from './motion.js';
import { sign } from './signs.js';
import { calm, ease, onEase, lasts } from './ease.js';
import { say, clearAnnouncements } from './live.js';
import './reach.js';
import { VoiceGuard, standsStill } from './voice-guard.js';
import { styleOf } from './appearance.js';
import { strip } from './deck.js';
import { carryCard } from './carry-card.js';

const $ = (id) => document.getElementById(id);
const island = $('island'), line = $('line'), caption = $('caption');
let text = $('text');
const successMark = $('success');
const bob = new Bob($('bob'), { size: 84, body: 0.69, above: 1.22 });
const thread = new Thread($('thread'));
let appearance = styleOf(), wasWatchable = false;
island.dataset.work = appearance.work;
// Keep the bar's controls and hit area in place while the face is on the desktop.
bobApi.on('play:away', (away) => {
  const outside = away === true;
  if (outside === island.classList.contains('playing-away')) return;
  island.classList.toggle('playing-away', outside);
  if (outside) bob.stop();
  else bob.start();
});

let state = 'off', detail = '', hearing = false, muted = false, typing = false, voice = true, hovering = false;
let transcript = '', approval = null, plan = null, planUntil = 0, jobs = [], jobsUntil = 0, sky = null, fresh = false;
let following = false; // keep this run's progress visible when the pointer leaves
let shown = false, captionTimer; // is there an answer to read?
let mood = 'done', happyUntil = 0, tasks = 0;
let completed = false; // A confirmed action, distinct from a reply, greeting or stop.
let fitting = [], recent = [], back = 0, begun = 0; // when the words in the text box were begun
let guide = null; // while he waits for a step to be done that he shows on the screen: { back }, whether there is one before it
let acts = []; // what can be done with the answer: [{ label, send, data, said }]
let list = [], pick = -1, pages = []; // the lines of the palette, the one that is chosen, and the parts of Bob's window
let combo = ''; // the keys that wake him
let sessionSaver = false, hadKey;
let call = null; // the open line: { usd, left }
let deaf = ''; // why he hears nothing, if he does not, see main/parts/trouble.js
let wrong = ''; // what kind of trouble there was, see session.js
let since = 0, stepAt = 0, took = []; // when this job began, when this stage began, and how long the others took
let asked = '', task = '', act = ''; // what was asked last, what this job is about, and the last thing he did for it
let ended = null; // the job that has just come to its end: { ms, steps, at }
let reply = null; // the one that is shown: { kind, words, title, over, card, acts }
let past = [], page = -1, held = 0; // the answers of this session, the one of them that is looked at, and until when it is to stay
let asks = 0; // how many things were asked since this job began
let notes = [], noteIds = 0; // news that came while an answer was being read
// A queued click or speech callback can outlive the account that created it.
let account = 0;
const deck = strip({ words: () => (shown && !hovering ? caption.textContent : ''), hide: () => (hideCaption(), render()) }); // what he does meanwhile hangs from the bar
function forAccount(fn) {
  const owner = account;
  return (...args) => { if (owner === account) return fn(...args); };
}

const REST = {
  off: restLine,
  ready: () => (typing ? (canHearNow() ? 'Type or talk' : 'Type to me') : muted || !voice ? 'Mic off' : deaf || detail || (dozing() ? 'Dozing. Say “Hey Bob”' : 'I’m listening')),
  thinking: () => detail || (act ? 'Working out the next step' : 'On it'),
  yielding: () => 'Go ahead, I’ll wait',
  asking: () => (approval ? 'Is this okay?' : 'Over to you'),
  error: () => (wrong === 'network' && !navigator.onLine ? 'No internet' : WRONG[wrong]) || 'Something went wrong',
};
const WRONG = { network: 'Can’t reach OpenAI', quota: 'Out of credit', auth: 'That key didn’t work', rate: 'OpenAI is busy', busy: 'OpenAI is busy' };
const IDEAS = ['What’s the weather?', 'Start my day', 'Make a shopping list', 'Start a stopwatch', 'What’s on my screen?', 'Draw me a cat', 'Open YouTube', 'Take a screenshot', 'Tell me a joke', 'What can you do?', 'Turn up the volume', 'Summarize this page'];
const BUSY = new Set(['thinking', 'acting', 'drawing', 'yielding', 'watching', 'asking', 'soon']);

// ------------------------------------------------------------------ size ---
const ruler = document.createElement('canvas').getContext('2d');
const STEPS = { usual: [0, 12, 13, 15, 18], easy: [0, 14, 14.5, 16, 18] }; // the steps of theme.css
/** How wide words are. @param step 1 to 4, as --t-1 to --t-4 */
function measure(words, step = 3, weight = 600) {
  const { text: large, typeface } = ease(), easy = typeface === 'easy', px = STEPS[easy ? 'easy' : 'usual'][step] * large;
  ruler.font = `${weight} ${px}px ${easy ? 'Hyperlegible' : 'Onest'}, "Segoe UI", sans-serif`;
  return Math.ceil(ruler.measureText(words).width + (easy ? words.length * px * 0.03 : 0));
}
/** How large words are, with what the easier typeface adds */
const large = () => ease().text * (ease().typeface === 'easy' ? 1.08 : 1);

const LENS = 64; // room for Bob at the left end
let least = 0, wide = ''; // the least width while he works, and which of the two widths it was opened with

/** As wide as its words need, in steps. While he works it only grows, or it would never sit still. Open, it keeps the width it was opened with. */
function width(open, tools) {
  if (state === 'off') return near() ? LENS + Math.max(measure(REST.off()), measure($('over').textContent, 1)) + tools + 24 : 76;
  if (open) {
    wide ||= approval || BUSY.has(state) || jobs.length || (shown && (reply?.card || acts.filter((a) => !a.quiet).length > 2 || caption.textContent.length > 160)) ? 'wide' : 'near';
    return barWidth(0, wide, large());
  }
  wide = '';
  const label = measure(line.textContent) + (island.classList.contains('stopped') ? 18 * large() : 0);
  const words = Math.max(label, $('over').hidden ? 0 : measure($('over').textContent, 1, 500));
  const want = barWidth(Math.max(BUSY.has(state) ? 172 : 0, LENS + words + tools + 20), '', large());
  least = BUSY.has(state) || transcript ? Math.max(least, want) : 0;
  return Math.max(want, least);
}

const dozing = () => state !== 'off' && ears.state === 'doze'; // awake, but he hears only his name
const canHearNow = () => canHear({ voice, muted }) && !deaf && !dozing();
const near = () => state === 'off' && hovering;

// ----------------------------------------------------------------- words ---
function setLine(words, { quiet = false, live = false } = {}) {
  if (line.textContent === words && line.classList.contains('live') === live) return;
  const wasLive = line.classList.contains('live');
  line.className = 'line' + (quiet ? ' quiet' : '') + (live ? ' live' : '');
  if (live && wasLive) line.firstChild.textContent = words;
  else swapText(line, live ? [Object.assign(document.createElement('bdi'), { textContent: words })] : words);
}

let laid = '', drawnPlan, drawnStep, drawnTimes; // the plan as it stands in the list
// “Checking the shapes” adds nothing below “Check the shapes”. Only fold the
// leading verb, keeping any change to the object, path or step number visible.
const actionKey = (words) => String(words || '').trim().toLowerCase().replace(/^([a-z]{3,})(?:ing|e)\b/, '$1');
const addsDetail = (words, step) => words && actionKey(words) !== actionKey(step);
function renderPlan() {
  if (!plan) return;
  const box = $('plan');
  // The elapsed clock, microphone and hover all refresh the same header.
  // Reuse its rows until a real step transition or a replacement plan.
  if (drawnPlan === plan && drawnStep === plan.at && drawnTimes === took && box.children.length === plan.steps.length) {
    const li = box.children[plan.at - 1];
    if (!li) return;
    const words = detail !== line.textContent && addsDetail(detail, li.children[1].textContent) ? detail : '';
    swapText(li.children[3], words);
    return;
  }
  drawnPlan = plan;
  drawnStep = plan.at;
  drawnTimes = took;
  if (laid !== (laid = JSON.stringify(plan.steps)) || box.children.length !== plan.steps.length) {
    const there = [...box.children]; // a step that is still in the plan keeps its row, and slides to its new place
    place(box, plan.steps.map((s) => {
      const at = there.findIndex((li) => li.children[1].textContent === s);
      if (at >= 0) return there.splice(at, 1)[0];
      const li = document.createElement('li');
      li.append(sign('next'), Object.assign(document.createElement('span'), { textContent: s }), document.createElement('time'), document.createElement('small'));
      return li;
    }));
  }
  [...box.children].forEach((li, i) => {
    const how = plan.left?.includes(i + 1) ? 'failed' : i + 1 < plan.at ? 'done' : i + 1 === plan.at ? 'now' : 'next';
    if (li.how !== how) {
      const first = !li.how;
      renew(li, [sign(li.how = how, { done: 'Done', now: 'Now', next: 'To come', failed: 'Left out' }[how]), ...[...li.children].slice(1)]);
      li.className = how;
      if (!first) pop(li.children[0]);
      li.children[2].textContent = '';
    }
    if (i + 1 === plan.at) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
    const [, label, time, action] = li.children;
    if (how !== 'now') {
      const elapsed = how === 'done' && took[i] >= 1000 ? clockText(took[i]) : '';
      swapText(time, elapsed);
    }
    // The compact header gives way to the task title on hover. Keep the
    // actual action with the current step so opening the plan loses nothing.
    const words = how === 'now' && detail !== line.textContent && addsDetail(detail, label.textContent) ? detail : '';
    swapText(action, words);
  });
}
/** A plan that is longer than its room shows the step he is at: when it opens, when he goes on, and when the room becomes another. */
let planAt = '';
function showStep(open) {
  const box = $('plan');
  box.classList.toggle('ground', box.scrollHeight <= box.clientHeight + 1); // one that scrolls has its ground behind it, not in it
  const on = open && !box.hidden ? [...box.children].find((li) => li.how === 'now') : null, at = on ? `${laid} ${plan.at} ${box.clientHeight}` : '';
  if (planAt === (planAt = at) || !on || box.scrollHeight <= box.clientHeight + 4) return;
  box.scrollTop = Math.max(0, on.offsetTop - box.clientHeight / 3);
}

/** Elapsed time, told once a second and only while he works. */
let ticking = null, whyUntil = 0, ring = null; // { title, far, text, n, of, why }: only there while they have asked for it, see main/parts/times.js
function renderLeft() {
  const box = $('left'), { title = '', far = null, text = '', n = 0, of = 0, why = '' } = ring || {}, steps = of ? `${n} of ${of}` : '';
  box.hidden = !ring;
  if (!ring) return;
  box.classList.toggle('known', far !== null);
  box.style.setProperty('--far', far === null ? 0 : Math.round(far * 100));
  $('leftSum').textContent = text || steps || '?';
  const says = [text === 'waits' ? 'waits for you' : text ? `${text === 'soon' ? 'done soon' : `${text} left`}` : 'I can’t tell yet how long', steps && `${steps} done`, why].filter(Boolean).join(', ');
  box.title = `${title}: ${says}`;
  box.ariaLabel = box.title;
  // More time than before is never shown without the reason, which goes again by itself.
  if (why && why !== $('leftWhy').textContent) (whyUntil = performance.now() + 8000), setTimeout(() => (renderLeft(), render()), 8050);
  $('leftWhy').textContent = why;
  $('leftWhy').hidden = !why || performance.now() > whyUntil;
}
function renderMeta() {
  const now = performance.now(), on = !ring && !!since && ['thinking', 'acting', 'drawing', 'yielding', 'watching'].includes(state) && now - since >= (plan ? 1000 : 3500);
  $('meta').hidden = !on;
  if (on) {
    $('clock').textContent = clockText(now - since);
    const at = plan && $('plan').children[plan.at - 1]?.children[2];
    if (at && now - stepAt >= 1000 && (plan.at > 1 || stepAt - since >= 1000)) at.textContent ? (at.textContent = clockText(now - stepAt)) : swapText(at, clockText(now - stepAt)); // it comes in once, and counts on in place
  }
}
function tick() {
  clearTimeout(ticking);
  if (!since) return;
  ticking = setTimeout(() => {
    // Tabular digits keep their width. Avoid rebuilding and measuring the
    // whole drawer for each second of an otherwise unchanged long job.
    const stage = plan && $('plan').children[plan.at - 1]?.children[2];
    const width = () => ($('meta').hidden ? 0 : $('clock').textContent.length) + (stage?.textContent.length || 0);
    const before = width();
    renderMeta();
    if (approval || width() !== before) render();
    tick();
  }, 1000);
}

const SAYS = { running: 'Now', waiting: 'Next', background: 'Under way',
  paused: 'Paused', attention: 'Needs you', resume: 'Ready to resume', blocked: 'Waiting' };
const KIND = { web: 'globe', think: 'page', hands: 'hand', craft: 'studio' }; // anything else goes on in windows behind the others
const RANK = { attention: -4, resume: -3, running: 0, background: 1, waiting: 2, paused: 4, blocked: 4 }, OVER = new Set(['done', 'failed']);
const dropped = new Map(); // taken off by hand, until it is no longer told of
// A row that is redrawn between press and release loses the click, and a job under way is told of again and again. So the list waits for the release.
let pressed = false, owed = false, jobKey = '';
addEventListener('pointerdown', (e) => (pressed = !!e.target?.closest?.('#jobList')));
for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => pressed && setTimeout(() => {
  pressed = false;
  if (owed) renderJobs(), render();
}));
/** The row of a job. It keeps it for as long as it is there, so that its words can change in place and the row can slide. */
function jobRow(id) {
  const li = Object.assign(document.createElement('li'), { job: id }), make = (tag, name, more) => { const el = Object.assign(document.createElement(tag), more); if (name) el.className = name; return el; };
  const title = make('button', 'title', { type: 'button' }), x = make('button', 'icon-btn', { type: 'button', innerHTML: svg('close'), title: 'Drop this job' });
  li.parts = { kind: make('i', 'kind'), title, when: make('em'), doing: make('small'), x };
  title.dataset.job = x.dataset.job = String(id);
  title.onclick = forAccount(() => bobApi.send('island:home', `crew#${id}`));
  x.onclick = forAccount(() => {
    // It is gone at once, whatever becomes of it elsewhere.
    pressed = false;
    dropped.set(id, performance.now());
    jobs = jobs.filter((i) => i.id !== id);
    bobApi.send('island:dropjob', id);
    renderJobs();
    render();
  });
  return li;
}
function renderJobs() {
  if (pressed) return void (owed = true);
  owed = false;
  // The one he is doing is the plan above, if there is one. Decisions come first.
  const rank = (j) => RANK[jobStatus(j)] ?? 2;
  const list = jobs.filter((j) => !(plan && j.state === 'running')).sort((a, b) => rank(a) - rank(b));
  // A step can send several updates with only a new timestamp. Preserve the
  // keyboard and scroll position when nothing on the displayed list changed.
  const key = JSON.stringify(list.map((j) => [j.id, j.title, j.state, j.phase, j.kind, j.detail]));
  if (jobKey === key) return;
  jobKey = key;
  renderMore();
  const before = document.activeElement;
  const track = $('jobTrack'), there = new Map([...$('jobList').children].map((li) => [li.job, li]));
  if (!list.length) remember($('jobs')); // the list goes with what it held
  track.hidden = list.length < 2;
  renew(track, list.slice(0, 20).map((j) => Object.assign(document.createElement('i'), { className: `ground ${jobStatus(j)}` })));
  const next = list.find((j) => jobStatus(j) === 'waiting');
  swapText($('jobsSum'), jobsText(list));
  $('jobsBrief').textContent = `${list.length} job${list.length === 1 ? '' : 's'}`;
  $('watch').setAttribute('aria-label', list.length > 6 ? `See all ${list.length} jobs in Workshop` : 'Open Workshop');
  $('jobs').classList.toggle('attention', list.some((j) => ['attention', 'resume'].includes(jobStatus(j))));
  // A job keeps its row for as long as it is there, so that it can slide when others come or go.
  place($('jobList'), list.slice(0, 6).map((j) => {
    const li = there.get(j.id) || jobRow(j.id), { kind, title, when, doing, x } = li.parts;
    const status = jobStatus(j);
    const known = Object.hasOwn(SAYS, status) ? status : 'waiting', says = known === 'waiting' && next && j !== next ? 'Later' : SAYS[known];
    if (li.how !== known) {
      if (li.how) li.classList.remove(li.how);
      li.classList.add(li.how = known);
    }
    if (li.dataset.kind !== (li.dataset.kind = j.kind || 'hands') || !kind.children.length) kind.innerHTML = svg(KIND[li.dataset.kind] || 'window');
    if (li.says !== (li.says = says)) {
      const mark = document.createElement('i');
      if (['paused', 'resume'].includes(known)) mark.innerHTML = svg(known === 'paused' ? 'pause' : 'play');
      swapText(when, [...(known === 'waiting' ? [] : [mark.children[0] || sign({ running: 'now', background: 'now', attention: 'failed' }[known] || known)]), says]);
    }
    swapText(title, j.title);
    title.title = `Open “${j.title}” in Workshop`;
    title.setAttribute('aria-label', `${j.title}, ${says}. Open in Workshop`);
    x.setAttribute('aria-label', `Drop “${j.title}”`);
    swapText(doing, j.detail || '');
    renew(li, [kind, title, when, ...(j.detail && !['paused', 'resume', 'attention'].includes(known) ? [doing] : []), x]);
    li.about = `the job “${j.title}”, ${SAYS[known].toLowerCase()}`;
    return li;
  }));
  if (before?.dataset?.job && (document.activeElement !== before || !$('jobList').contains(before))) {
    const row = [...$('jobList').children].find((li) => li.children[1].dataset.job === before.dataset.job);
    if (row) (before.classList.contains('title') ? row.children[1] : row.lastElementChild)?.focus({ preventScroll: true });
  }
}
/** What goes on beside this one: a light for each that is under way, in the colour of its kind, and how many there are. */
function renderMore() {
  const beside = jobs.filter((j) => jobStatus(j) === 'background'), n = behind(jobs);
  const attention = jobs.filter((j) => ['attention', 'resume'].includes(jobStatus(j)));
  $('more').classList.toggle('attention', attention.length > 0);
  $('moreSum').textContent = `+${n}`;
  [...$('more').children].slice(0, 3).forEach((dot, i) => {
    dot.hidden = !beside[i];
    dot.dataset.kind = beside[i]?.kind || 'hands';
  });
  const one = attention.length === 1 ? attention[0] : null;
  const words = `${jobsText(jobs.filter((j) => ['waiting', 'background'].includes(j.state)))}. ${one ? `Open “${one.title}” in Workshop` : 'Open Workshop'}`;
  setTip($('more'), words);
  $('more').setAttribute('aria-label', words);
  $('more').onclick = forAccount(() => bobApi.send('island:home', one ? `crew#${one.id}` : 'crew'));
}

const RAIN = [18, 34, 50, 64];
function renderSky(c) {
  sky = c?.type === 'weather' ? c : null;
  fresh = drawLive($('fresh'), c);
  if (!sky) return;
  const [kind, night] = sky.icon.split('-');
  $('sky').className = `sky ${kind}${night ? ' night' : ''}`;
  const part = (name, left) => {
    const el = document.createElement('i');
    el.className = name;
    if (left !== undefined) Object.assign(el.style, { left: `${left}px`, animationDelay: `${-left * 23}ms` });
    return el;
  };
  $('art').replaceChildren(
    ...(['clear', 'partly'].includes(kind) ? [part('sun')] : []),
    ...(kind === 'clear' ? [] : [part('puff')]),
    ...(['rain', 'snow', 'storm'].includes(kind) ? RAIN.map((x) => part('drop', x)) : []),
    ...(kind === 'storm' ? [part('bolt')] : []),
  );
  $('temp').textContent = sky.temp;
  $('place').textContent = sky.place;
  $('facts').textContent = `High ${sky.hi}°, low ${sky.lo}°\n${sky.wet}% chance of ${kind === 'snow' ? 'snow' : 'rain'}`;
}

let ideas = IDEAS;
function renderChips() {
  let room = Math.min(480 * large(), innerWidth - 16) - 26;
  const fits = (words, i) => {
    const wide = measure(words, 2, 450) + 34;
    if (i && wide > room) return false;
    room -= wide;
    return true;
  };
  const some = suggest('', { recent, fitting, ideas }).filter(fits); // one row of them, whatever their length
  const box = $('chips');
  if (some.join('\n') === [...box.children].map((b) => b.textContent).join('\n')) return;
  box.replaceChildren(...some.map((words) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = words;
    b.onclick = forAccount(() => submit(words));
    return b;
  }));
}

// These only open a page. The user still chooses what to run or share there.
const SHORTCUTS = [
  ['evidence', 'evidence', 'Table from files', 'Dates, names and totals out of many files'],
  ['camera', 'camera', 'Pictures', 'Ask about a photo'],
  ['crew', 'flow', 'Workshop', 'Follow and manage jobs'],
];
function renderShortcuts() {
  $('launch').replaceChildren(...SHORTCUTS.filter(([page]) => pages.includes(page)).map(([page, icon, label, hint]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', innerHTML: svg(icon), title: hint });
    button.append(Object.assign(document.createElement('span'), { textContent: label }));
    button.dataset.page = page;
    button.onclick = () => bobApi.send('island:home', page);
    return button;
  }));
}

// --------------------------------------------------------------- palette ---
const choiceLabel = (c) => c.review ? 'Review draft' : c.fill ? 'Add your words' : c.send ? 'Open page' : 'Run now';
/** What one can ask, under the text box. The keyboard stays in the box; the arrows only move the mark. */
function renderPalette() {
  // A pending decision owns Enter. In a multiline draft, the arrows move
  // the caret. Neither case should leave an invisible option selected.
  const offer = typing && !approval && !text.value.includes('\n');
  list = offer ? palette(text.value, { pages, fitting, recent }) : [];
  // An app-specific suggestion may already be one of the default choices.
  if (offer && !text.value && fitting.length) list = list.filter((c, i) => !c.say || list.findIndex((a) => a.say === c.say && a.review === c.review) === i);
  const all = offer && text.value.trimStart().startsWith('/');
  if (!typing) return void (pick = -1); // it leaves as it is, and render() clears it afterwards
  pick = all && text.value.trim().length > 1 && list.length ? 0 : -1;
  $('palette').replaceChildren(...list.map((c, i) => {
    const li = document.createElement('li');
    li.id = `line${i}`;
    if (c.first) li.dataset.group = c.group;
    li.innerHTML = svg(c.icon);
    li.append(Object.assign(document.createElement('span'), { textContent: c.text }), Object.assign(document.createElement('small'), { textContent: choiceLabel(c) }));
    li.setAttribute('role', 'option');
    li.onmousedown = (e) => e.preventDefault(); // the keyboard stays where it is
    li.onclick = forAccount(() => choose(c));
    return li;
  }));
  if (all && !list.length) {
    const none = Object.assign(document.createElement('li'), { className: 'none', textContent: 'No matching command. Remove the / to send your own words.' });
    none.setAttribute('role', 'option');
    none.setAttribute('aria-disabled', 'true');
    $('palette').append(none);
  }
  $('palette').scrollTop = 0;
  mark();
}
function mark() {
  [...$('palette').children].forEach((li, i) => li.setAttribute('aria-selected', String(i === pick)));
  $('go').disabled = !approval && pick < 0 && text.value.trimStart().startsWith('/');
  const choice = !approval && list[pick];
  const action = approval ? 'Send answer' : choice ? choiceLabel(choice) : 'Send';
  $('go').dataset.action = choice?.review || choice?.fill ? 'draft' : choice?.send ? 'page' : 'send';
  $('go').setAttribute('aria-label', action);
  setTip($('go'), action);
  if (pick < 0) text.removeAttribute('aria-activedescendant');
  else {
    text.setAttribute('aria-activedescendant', `line${pick}`);
    $('palette').children[pick].scrollIntoView?.({ block: 'nearest' });
  }
}
function choose(c) {
  if (c.say && !c.review) return submit(c.say);
  if (c.send) {
    text.value = '';
    bobApi.send('island:keys');
    return bobApi.send(c.send, c.data);
  }
  text.value = c.fill || c.say;
  text.focus();
  text.oninput();
}

/** Other ideas each time, so that hovering now and then teaches something. */
function shuffleIdeas() {
  const from = Math.floor(Math.random() * IDEAS.length);
  ideas = [...IDEAS.slice(from), ...IDEAS.slice(0, from)];
}

// --------------------------------------------------------------- picture ---
const RISK = { lost: 'bin', money: 'money', out: 'send', plain: 'shield' };
/** What the keys do right now, most useful first. */
function renderTips() {
  const rest = !typing && !BUSY.has(state);
  $('tips').hidden = rest;
  if (rest) return;
  const now = BUSY.has(state) && !typing ? []
    : pick >= 0 ? [['↑ ↓', 'choose'], ['Enter', choiceLabel(list[pick]).toLowerCase()], ['Esc', 'clear']]
    : text.value.trimStart().startsWith('/') ? [...(list.length ? [['↓', 'choose']] : []), ['Esc', 'clear']]
    : text.value ? [['Enter', 'send'], ['Shift Enter', 'new line'], ['Esc', 'clear']]
    : [['/', 'all I can do'], ['↑', 'your last words'], ...(beyond ? [['F6', beyond]] : []), ['Esc', 'close']];
  $('tips').replaceChildren(...now.map(([key, words]) => {
    const one = document.createElement('span');
    one.append(Object.assign(document.createElement('kbd'), { textContent: key }), ` ${words}`);
    return one;
  }));
}

// His tools have one home: the foot of the drawer, always with their names and always in this order.
const FOOT = [['home', 'Window'], ['tasks', 'Tasks'], ['keys', 'Type'], ['mic', 'Mute'], ['close', 'Rest']];
function renderTools(on) {
  const box = $('tools');
  box.hidden = !on;
  if (!on) return;
  if (!box.children.length) box.append(...FOOT.map(([id, words]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', innerHTML: svg({ home: 'window', close: 'moon' }[id] || id) });
    b.dataset.tool = id;
    b.append(Object.assign(document.createElement('span'), { textContent: words }));
    b.onclick = () => bobApi.send(`island:${id === 'close' ? 'end' : id}`);
    return b;
  }));
  const silent = muted || !voice, mic = box.children[3].children, words = silent ? 'Unmute' : dozing() ? 'Listen' : 'Mute';
  if (mic[mic.length - 1].textContent !== words) mic[mic.length - 1].textContent = words;
  box.children[1].dataset.count = $('count').textContent;
  box.children[1].setAttribute('aria-label', tasks ? `Tasks, ${tasks} switched on` : 'Tasks');
  box.children[2].setAttribute('aria-pressed', String(typing));
  box.children[4].hidden = BUSY.has(state); // while he works there is Stop
}

/** The buttons under an answer, and with the pointer there its tools: the one before, copy, keep, close. @returns whether there are any */
let laidActs = '';
function renderActs(all) {
  if (!shown) return (laidActs = ''), false; // they leave together with the answer, as they are
  const bad = caption.classList.contains('error'), whole = !caption.classList.contains('streaming');
  const at = page < 0 ? past.length - 1 : page;
  const tools = all && whole && shown ? [
    !bad && at > 0 && { icon: 'back', label: 'The answer before', run: () => turnTo(at - 1) },
    !bad && page >= 0 && page < past.length - 1 && { icon: 'next', label: 'The next answer', run: () => turnTo(at + 1) },
    { icon: 'copy', label: 'Copy', said: 'Copied', run: () => bobApi.send('island:copy', bad ? caption.textContent : wordsOf(caption.textContent, reply?.card)) },
    !bad && { icon: 'pin', label: 'Keep it on the screen', run: keep },
    { icon: 'close', label: 'Close', run: () => (hideCaption(), render()) },
  ].filter(Boolean) : [];
  if (laidActs !== (laidActs = JSON.stringify([acts, tools.map((x) => x.icon), at, caption.textContent.length]))) {
    const signs = Object.assign(document.createElement('span'), { className: 'signs' });
    signs.append(...tools.map((x) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn', innerHTML: svg(x.icon), title: x.label });
      b.setAttribute('aria-label', x.label);
      b.onclick = forAccount(() => {
        x.run();
        if (!x.said) return;
        b.innerHTML = svg('check');
        b.classList.add('said');
        setTip(b, x.said);
        say(x.said);
        setTimeout(() => ((b.innerHTML = svg(x.icon)), b.classList.remove('said'), setTip(b, x.label)), 1400);
      });
      return b;
    }));
    if (!acts.length && !tools.length) remember($('acts')); // they leave with what they showed
    $('acts').replaceChildren(...acts.map((a, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: a.label, className: a.quiet ? 'quiet' : i ? '' : 'main' });
      if (a.icon) b.insertAdjacentHTML('afterbegin', svg(a.icon));
      b.onclick = forAccount(() => {
        bobApi.send(a.send, a.data);
        if (a.said) return void ((b.textContent = a.said), setTimeout(() => (b.textContent = a.label), 1400));
        hideCaption();
        render();
      });
      return b;
    }), ...(tools.length ? [signs] : []));
  }
  return acts.length + tools.length > 0;
}

/** An answer from before, as it was. It stays as long as one looks at it, and a while longer. */
function turnTo(i) {
  const a = past[i];
  if (!a) return;
  page = i;
  lay(a);
  held = performance.now() + 8000;
  leave(lasts(8000));
  render();
}
/** Takes it out of the bar and leaves it on the screen as a card that can be moved, until it is closed. */
function keep() {
  bobApi.send('island:keep', { title: reply?.title || 'From Bob', text: wordsOf(caption.textContent, reply?.card) });
  hideCaption();
  render();
}

// ---------------------------------------------------------------- news ---
const NOTES = 3;
/** Something comes up while an answer is being read: it takes a line below it and never its place. */
function addNote({ text: words, acts: can, maybe = false }) {
  const n = { id: ++noteIds, words, maybe, act: can?.[0] || null };
  if (notes.length === NOTES) clearTimeout(notes[0].timer);
  notes = [...notes, n].slice(-NOTES);
  const go = () => {
    if (!notes.includes(n)) return;
    if (hovering || within($('notes'))) return void (n.timer = setTimeout(go, 1500));
    dropNote(n.id);
  };
  const ms = lasts(lingerFor(words, { more: true }));
  if (ms < Infinity) n.timer = setTimeout(go, ms);
  say(words);
  renderNotes();
  render();
}
function dropNote(id) {
  clearTimeout(notes.find((n) => n.id === id)?.timer);
  notes = notes.filter((n) => n.id !== id);
  renderNotes();
  render();
}
function clearNotes() {
  for (const n of notes) clearTimeout(n.timer);
  notes = [];
  renderNotes();
}
function renderNotes() {
  if (!notes.length) remember($('notes'));
  place($('notes'), notes.map((n) => {
    if (n.li) return n.li;
    const li = document.createElement('li'), x = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn', innerHTML: svg('close'), title: 'Close' });
    li.innerHTML = svg('bell');
    li.append(Object.assign(document.createElement('span'), { textContent: n.words }));
    if (n.act) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: n.act.label });
      b.onclick = forAccount(() => (bobApi.send(n.act.send, n.act.data), dropNote(n.id)));
      li.append(b);
    }
    x.setAttribute('aria-label', 'Close this');
    x.onclick = () => dropNote(n.id);
    li.append(x);
    return (n.li = li);
  }));
}

const HOLD_MS = 2400; // so long the last thing he did stays in the line while he thinks: it flickers otherwise
let thinkAt = 0;
const bold = (words, className = '') => Object.assign(document.createElement('b'), { textContent: words, className });
/** The small line over the large one: what it is all about, while the large one says what goes on right now. */
function overLine({ step, listed, read, live, now, room, wait }) {
  if (near()) {
    const rest = ears.state === 'on' ? 'Hands-free' : 'At rest';
    if (!sessionSaver) return [bold(rest)];
    const saver = measure('Cheapest way today', 1) <= room ? 'Cheapest way today' : 'Cheapest today';
    return measure(rest + ' · ' + saver, 1) <= room ? [bold(rest), '  ·  ', bold(saver, 'ok')] : [bold(saver, 'ok')];
  }
  if (approval) {
    const at = plan ? `Step ${plan.at} of ${plan.steps.length}` : '';
    if (!wait) return [bold(now - approval.at > 20000 ? clockText(now - approval.at) : 'Approval')];
    return [bold(wait), at && measure(wait + ' · ' + at, 1) <= room ? '  ·  ' + at : ''];
  }
  if (live) return [bold(hearing ? 'Listening' : 'You said')];
  if (read && reply?.stopped) return reply.title ? [reply.title] : [];
  if (state === 'ready' && !read) {
    const mic = typing && !canHearNow() ? (muted || !voice ? 'Mic off' : deaf || 'Dozing') : '';
    if (mic) return [bold(mic), ...(sessionSaver && measure(mic + ' · Cheapest today', 1) <= room ? ['  ·  ', bold('Cheapest today', 'ok')] : [])];
    if (sessionSaver) return [bold('Cheapest today', 'ok')];
  }
  if (state === 'ready' && hovering && !typing && !shown) return [bold('Bob')];
  if (step) {
    if (listed) {
      const n = jobs.filter((j) => jobStatus(j) === 'background').length;
      const at = `Step ${plan.at} of ${plan.steps.length}`;
      const other = n ? `  ·  ${n} in the background` : '';
      return [bold(measure(at, 1) <= room ? at : `${plan.at} of ${plan.steps.length}`), other && measure(at + other, 1) <= room ? other : ''];
    }
    const doing = state !== 'thinking' ? detail : detail || (act && now - thinkAt < HOLD_MS ? act : 'Working out the next step');
    return [bold(`${plan.at} of ${plan.steps.length}`), addsDetail(doing, line.textContent) ? `  ·  ${doing}` : ''];
  }
  if (read) {
    if (caption.classList.contains('error')) return [];
    if (reply?.kind === 'ask') return reply.title ? [reply.title] : [];
    if (!reply?.title || !reply.over) return [];
    const [how, ...rest] = reply.over.split(' · '), done = how.startsWith('Done');
    return [bold(how, done ? 'ok' : ''), rest.length ? `  ·  ${rest.join('  ·  ')}` : ''];
  }
  if (BUSY.has(state) && task && task !== line.textContent) return [task];
  if (state === 'thinking') return [bold('Thinking')];
  if (state === 'yielding') return [bold('Paused')];
  return [];
}

// Reserve Stop and a readable status first. Measure the real controls,
// including larger keys and high-contrast borders. Only a crowded bar needs
// another row. The same buttons stay in the same tab order across resizes.
function fitHeader({ all, busy, stop }) {
  const limit = state === 'off' ? innerWidth - 16 : snapWidth(barWidth(0, wide || (all && !busy ? 'near' : 'wide'), large()), innerWidth);
  const fixed = stop ? ($('stop').clientWidth || 0) + 12 : 0; // gap and forced-colour borders
  // Measure against the new window even when the old row was wrapped.
  island.style.setProperty('--limit', limit + 'px');
  const extras = $('extras').scrollWidth || 0; // render() has stopped all that moves in it, or it would count as wider
  const free = limit - LENS - fixed - 16;
  const needed = near() ? Math.max(measure(REST.off()), sessionSaver ? measure('Cheapest way today', 1) : 0)
    : busy || shown ? measure('Working') : measure(typing ? 'Type or talk' : 'I’m listening');
  const wrap = extras > 0 && free - extras < needed;
  island.classList.toggle('wrap-tools', wrap);
  return { wrap, limit, buttons: fixed + (wrap ? 0 : extras), room: free - (wrap ? 0 : extras) };
}

/** A list that goes on below fades out there, so that a line cut in half does not look like a mistake. */
const fade = (box) => box.classList.toggle('more-below', box.scrollHeight - box.scrollTop - box.clientHeight > 6);
for (const box of [caption, $('palette'), $('approvalText'), $('plan')]) box.onscroll = () => fade(box);

// What is on the bar and in the drawer, each to slide, come and go by itself (motion.js). The glass and what it cuts is in grow.js.
const glass = glassOf({ glass: $('glass'), steady: [...$('glass').children], drawer: $('drawer'), status: $('status'), moved: [$('lane')], layer: () => document.querySelector?.('#island > .parting') });
const onBar = flows($('bar'), {
  rows: () => [$('neck'), $('lane'), $('lids'), $('face'), $('status'), $('over'), line, $('controls'), ...$('extras').children, $('stop')],
  hangs: (el) => (el === $('lids') || el === $('neck') ? 0.5 : $('controls').contains(el) ? 1 : 0), typed: false,
});
const atEdge = (el) => el.matches('em, .icon-btn'); // in the list of jobs: how one stands, and its x. When the list begins to scroll, they give way to its bar
const inDrawer = flows($('drawer'), {
  rows: () => [$('drawer'), ...$('drawerIn').children, ...['plan', 'jobList', 'notes', 'acts', 'foot'].flatMap((id) => [...$(id).children]), ...$('jobTrack').children, ...$('tools').children, ...[...$('jobList').children].flatMap((li) => [...li.children].filter(atEdge))],
  frame: (el) => el === $('drawer') || el === $('foot') || atEdge(el), hangs: (el) => (el.parentElement === $('tools') ? 0.5 : 0),
  key: (el) => (el.parentElement === $('acts') ? `${el.className} ${el.textContent}` : atEdge(el) ? `${el.localName} ${el.parentElement.children[1].dataset.job}` : el), typed: false, loose: [$('drawer'), $('drawerIn')], many: 30, // three jobs and the whole foot can go at once, and none of it just vanishes
});
inDrawer.forget();
const planMark = marker($('plan'), () => [...$('plan').children].find((li) => li.how === 'now'), { pseudo: '::after' });
let shutTimer, planFresh = true, resized = false, filled = 0; // how high all that is in the drawer was
function render() {
  const now = performance.now(), opened = island.classList.contains('open');
  onBar.hold(); // from here to the end of it nothing is on its way, so that everything can be measured where it belongs
  inDrawer.hold();
  glass.look({ again: resized });
  const drawing = isDrawing(state, detail), busy = BUSY.has(state) || !!approval, quiet = !canHear({ voice, muted }) || dozing();
  const listening = hearing && canHearNow() && state !== 'off';
  setTip($('mic'), muted || !voice ? 'Unmute' : dozing() ? 'Listen again' : 'Mute');
  $('mic').setAttribute('aria-label', muted || !voice ? 'Unmute microphone' : dozing() ? 'Listen to everything again' : 'Mute microphone');
  island.dataset.state = state;
  showEars($('slab'), state === 'off' && !hovering);
  $('slab').classList.toggle('listening', ears.state === 'on');
  island.classList.toggle('near', near());
  island.classList.toggle('hearing', listening);
  island.classList.toggle('muted', quiet && !busy);
  island.classList.toggle('deaf', quiet);
  island.classList.toggle('lit', listening || busy || now < happyUntil);

  const live = !!transcript && (listening || (state === 'ready' && canHearNow()));
  const watchable = !!plan || jobs.length > 0;
  const available = watchable && state !== 'off';
  if (!available) following = false;
  else if (!wasWatchable) following = appearance.follow;
  wasWatchable = available;
  const working = !approval && !live && ['acting', 'thinking', 'drawing'].includes(state);
  island.classList.toggle('at-work', working);
  island.classList.toggle('in-plan', working && !!plan);
  const tracking = following && !approval;
  const listed = !!plan && !approval && (hovering || tracking || (now < planUntil && !deck.has())); // the plan lies open below
  const step = !approval && plan && ['acting', 'thinking', 'drawing'].includes(state), read = !live && shown && ['ready', 'asking', 'error'].includes(state);
  const stopped = read && reply?.stopped;
  island.classList.toggle('stopped', !!stopped);
  // Use the existing expression clock. Resizing, reading an old answer or
  // moving the pointer over the bar must not start another celebration.
  const won = completed && now < happyUntil && read && state === 'ready' && !hearing && !approval && reply?.kind === 'done';
  if (successMark.hidden === won) {
    if (!won) completed = false;
    successMark.hidden = !won;
  }
  // Only what matters now is on the bar itself; coming near brings out the rest.
  const all = state !== 'off' && (hovering || typing), foot = all && !approval; // with it open the tools are in the foot, see renderTools
  const tight = busy && innerWidth < 430 * large() && (approval || call || behind(jobs));
  const tools = { call: !!call && state !== 'off', more: state !== 'off' && !all && !tracking && behind(jobs) > 0 && !deck.has(), home: false, tasks: tasks > 0 && state !== 'off' && !foot && !tight, keys: false, mic: quiet && !foot && state !== 'off', close: false,
    follow: !approval && watchable && (all || tracking), stop: busy };
  $('follow').setAttribute('aria-pressed', String(following));
  setTip($('follow'), following ? 'Unpin progress' : 'Keep progress open while I work');
  for (const [id, on] of Object.entries(tools)) $(id).classList.toggle('gone', !on);
  $('all').hidden = !foot || busy || shown || typing || live || hearing;
  const toolsLabel = text.value ? 'Resume draft' : 'All I can do';
  if ($('all').textContent !== toolsLabel) $('all').replaceChildren($('all').firstChild, toolsLabel);
  $('costCoach').hidden = !foot || state !== 'ready' || shown || live || hearing || watchable || !pages.includes('coach') || (typing && innerWidth < 260 * large());
  if (!$('costCoach').hidden) $('costLabel').textContent = 'Cost';
  $('combo').hidden = !near() || !combo;
  if (call) {
    const { text: sum, few, title } = callText(call);
    $('callSum').textContent = sum;
    setTip($('call'), title);
    $('call').setAttribute('aria-label', title);
    $('call').classList.toggle('few', few);
  }

  renderMeta();
  const { buttons, room, wrap, limit } = fitHeader({ all, busy, stop: tools.stop });
  const age = approval ? now - approval.at : 0;
  const waiting = age > 20000 ? 'Waiting for you, ' + clockText(age) : 'Needs your answer';
  const wait = approval && measure(waiting, 1) <= room ? waiting : '';
  if (live) setLine(transcript, { live: true });
  else if (approval) setLine(wait ? task || REST.asking() : 'Waiting');
  else if (stopped) setLine(reply.over && measure(reply.over) + 24 * large() < room ? reply.over : 'Stopped');
  else if (listening && state === 'ready') setLine('Listening…');
  else if (step && listed) {
    // A long task gets the full width above the plan. Use the available
    // space in the header for the action instead of repeating a cut title.
    const short = state === 'thinking' ? 'Thinking' : drawing ? 'Drawing' : 'Working';
    if (task && measure(task) > room) setLine(addsDetail(detail, plan.steps[plan.at - 1]) && measure(detail) <= room ? detail : short);
    else setLine(task || detail || (state === 'thinking' ? 'Working out the next step' : 'Working through the plan'));
  } else if (step) setLine(plan.steps[plan.at - 1]);
  else if (['acting', 'watching', 'drawing', 'soon'].includes(state)) setLine(detail || 'Working');
  else if (state === 'thinking') setLine(!detail && act && now - thinkAt < HOLD_MS ? act : REST.thinking());
  else if (read && caption.classList.contains('error')) setLine(REST.error());
  else if (read && reply?.kind === 'ask') setLine(canHearNow() ? 'Your turn' : 'Type a reply');
  else if (read && reply?.kind !== 'ask' && (reply?.title || reply?.over)) setLine(reply.title || reply.over);
  else setLine((REST[state] || REST.ready)(), { quiet: state === 'ready' });

  const over = overLine({ step, listed, read, live, now, room, wait });
  $('over').hidden = !over.length;
  if (over.length) swapText($('over'), over);
  $('face').setAttribute('aria-label', faceLabel(state));
  if (plan) renderPlan();
  const free = !approval, idle = state === 'ready' && !shown && !transcript;
  const cut = busy && !approval && all && measure(line.textContent) > room;
  if (cut) $('whole').textContent = line.textContent;
  const before = past.at(-1);
  if (before) $('lastWords').textContent = before.words.split('\n')[0];
  if (task) $('wish').textContent = task;
  $('guideBack').hidden = !guide?.back;
  // What the answer shows of a job needs no row of its own above it. Once the answer is gone, the row is there again.
  const told = new Set((shown && free && reply?.card?.type === 'jobs' ? reply.card.items : []).map((i) => i.id && String(i.id)).filter(Boolean));
  for (const li of $('jobList').children) li.hidden = told.has(li.children[1].dataset.job);
  const blocks = {
    wish: listed && !!task && task !== line.textContent,
    guide: !!guide && free,
    plan: listed,
    whole: cut && (!listed || line.textContent === task),
    jobs: [...$('jobList').children].some((li) => !li.hidden) && free && !deck.has() && (hovering || tracking || now < jobsUntil),
    sky: !!sky && free,
    fresh: fresh && free,
    caption: shown && free && !(stopped && !all && !acts.length && !reply.card && reply.words === 'Stopped.'),
    acts: renderActs(all) && shown && free,
    notes: notes.length > 0 && free,
    approval: !!approval,
    composer: typing,
    palette: typing && free && $('palette').children.length > 0,
    last: all && !typing && free && idle && !!before && Date.now() - before.at < 45 * 60e3,
    launch: all && !typing && free && idle && !watchable && $('launch').children.length > 0,
    chips: all && !typing && !text.value && free && idle && $('chips').children.length > 0,
  };
  const open = state !== 'off' && (all || Object.values(blocks).some(Boolean));
  text.setAttribute('aria-expanded', String(open && blocks.palette));
  if (!open || !blocks.palette) text.removeAttribute('aria-activedescendant');
  blocks.foot = open && foot;
  if (approval) {
    const { kind, text: words, yes } = riskOf(approval.question, approval.risk), { ask, about } = splitQuestion(approval.question);
    if ($('question').textContent !== ask) $('question').textContent = ask;
    $('about').hidden = !about;
    if ($('about').told !== about) $('about').replaceChildren(...factsOf(($('about').told = about)).map(({ name, text: fact }) => {
      const row = Object.assign(document.createElement('div'), { className: 'fact' });
      // CSS wraps long paths. Copying a path or URL must preserve every character.
      row.append(Object.assign(document.createElement('small'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: fact }));
      return row;
    }));
    if ($('yesWord').textContent !== yes) $('yesWord').textContent = yes;
    if ($('approval').dataset.risk !== kind || $('risk').textContent !== words) {
      $('approval').dataset.risk = kind;
      $('risk').innerHTML = svg(kind === 'lost' ? 'warn' : RISK[kind]);
      $('risk').append(words);
      $('yesIcon').innerHTML = svg(kind === 'lost' || kind === 'out' ? RISK[kind] : 'check');
    }
    $('byKeys').hidden = typing || !combo;
    if ($('byKeys').combo !== combo) {
      $('byKeys').combo = combo;
      const icon = Object.assign(document.createElement('i'), { innerHTML: svg('keys'), role: 'img', ariaLabel: 'Type an answer' });
      $('byKeys').replaceChildren(icon, Object.assign(document.createElement('kbd'), { textContent: combo }), Object.assign(document.createElement('span'), { textContent: ' to type it' }));
    }
  }
  if (open) { // closing, all of it stays as it is until the glass has closed over it
    $('ahead').hidden = !typing || !!approval || !pages.includes('review');
    renderTips();
    renderTools(blocks.foot);
  }
  $('hint').textContent = typing ? approval?.hint || 'or type yes or no, then Enter' : 'or say yes or no';
  $('hint').hidden = !canHearNow() && !typing;
  $('hint').classList.toggle('needed', typing && !!approval?.hint);
  if (typing && approval?.hint) text.setAttribute('aria-invalid', 'true');
  else text.removeAttribute('aria-invalid');
  text.placeholder = approval ? 'Yes or no?' : innerWidth < 360 * large() ? 'Ask me' : 'Ask me, or tell me what to do';

  clearTimeout(shutTimer);
  const apply = () => Object.entries(blocks).forEach(([id, on]) => ($(id).hidden = !on));
  if (open) apply();
  else shutTimer = setTimeout(() => (apply(), inDrawer.forget(), typing || $('palette').replaceChildren()), 260); // the words go once the glass has closed over them

  const natural = width(open, buttons);
  const w = snapWidth(wrap ? limit : natural, innerWidth), head = state === 'off' && !near() ? 20 : barHeight(large());
  line.classList.toggle('cut', live && measure(transcript) > w - LENS - buttons - 10);
  island.classList.toggle('open', open);
  island.style.setProperty('--w', `${w}px`);
  island.style.setProperty('--head', `${head}px`);
  const bar = head + (wrap ? $('extras').offsetHeight + 8 : 0);
  island.style.setProperty('--bar', `${bar}px`);
  // On short displays let decisions use some of the shadow margin, while
  // keeping the entire hit rectangle (including its 6px edge) on screen.
  const margin = approval && innerHeight < 285 * large() ? 24 : 52;
  island.style.setProperty('--margin', `${margin}px`);
  // Measure at the final width so that text does not rewrap while it opens.
  if (open) {
    island.style.setProperty('--dw', `${w}px`);
    $('drawerIn').style.width = `${w}px`;
  }
  filled = open ? $('drawerIn').offsetHeight : 0;
  size = { w, bar, h: open ? Math.max(0, Math.min(filled, innerHeight - bar - margin)) : 0 };
  island.style.setProperty('--h', `${size.h}px`);
  if (open) island.style.setProperty('--dh', `${size.h}px`);
  showStep(open);
  if (open) for (const id of ['caption', 'palette', 'jobList', 'plan']) if (!$(id).hidden) fade($(id));
  if (open && approval) {
    const copy = $('approvalText');
    copy.tabIndex = copy.scrollHeight > copy.clientHeight ? 0 : -1;
    copy.setAttribute('aria-label', copy.tabIndex === 0 ? 'Question and details. Scroll to read more.' : 'Question and details');
    fade(copy);
  }
  if (blocks.plan) planMark({ time: opened && !planFresh ? MOVE.time : 1 }); // the mark of the step he is at glides on to the next one
  planFresh = !blocks.plan;
  const by = open && !opened ? SCENE : MOVE, still = resized;
  resized = false;
  // All is read before anything is set going, so that it is laid out once. And all begins at one moment: with the keys on their way
  // already and the glass not yet, they were a picture ahead of it and stood outside its edge.
  const on = glass.measure(), moves = [onBar.go({ by, still, later: true }), open && inDrawer.go({ by, still, opens: !opened, later: true })].filter(Boolean);
  together(on || moves.some((move) => move.goesOn), () => {
    for (const move of moves) move();
    if (!open) inDrawer.close();
    glass.go({ open, opened, by });
  });
  if (!over.length) $('over').replaceChildren();
  if (open && !typing && $('palette').children.length) $('palette').replaceChildren();

  const face = listening ? 'hearing' : approval || (read && reply?.kind === 'ask') ? 'asking' : stopped ? 'yielding'
    : now < happyUntil && state === 'ready' ? mood : drawing ? 'drawing' : near() || (state === 'ready' && !canHearNow() && !typing) ? 'muted' : state;
  bob.setState(face, jobs.some((j) => jobStatus(j) === 'background'));
  thread.set(state === 'off' || (!canHearNow() && state === 'ready') ? 'none' : listening ? 'hearing' : drawing ? 'drawing' : ['watching', 'yielding', 'soon'].includes(state) ? 'ready' : state, { width: w - 58, plan: step ? plan : null });
  deck.sit({ w, y: 12 + bar + size.h, busy: BUSY.has(state), tucked: !!approval || state === 'off', near: open, job: jobs.find((j) => j.state === 'running')?.id || '' });
  report();
  tellOwn();
}

// The window is bigger than the bar; tell the main process which part is real.
let size = { w: 76, bar: 20, h: 0 }, told = '';
function report() {
  const rect = barRect({ state, hovering, ...size, bar: Math.max(48, size.bar), room: innerWidth });
  if (told === (told = JSON.stringify(rect))) return;
  bobApi.send('island:rect', rect);
}

// --------------------------------------------------------------- answers ---
function hideCaption() {
  shown = false;
  acts = [];
  reply = null;
  page = -1;
  caption.classList.remove('streaming');
  sky = null;
  fresh = false;
}

/** Is the keyboard in there? The text box does not count, as it is open for hours. */
const within = (box) => !!document.activeElement && document.activeElement !== text && box.contains(document.activeElement);
/** It goes after a while, but not from under the eyes or the keys of somebody who is reading it, and not at all for who closes things by hand. */
function leave(ms) {
  clearTimeout(captionTimer);
  if (ms === Infinity) return;
  captionTimer = setTimeout(() => {
    if (hovering || performance.now() < held || within($('drawer'))) return leave(1200);
    hideCaption();
    render();
  }, ms);
}

/** Puts an answer that is complete into the bar. */
function lay(a) {
  completed = false;
  reply = a;
  acts = a.acts;
  renderSky(a.card);
  swapText(caption, a.words, { still: caption.classList.contains('streaming') }); // what was written word by word is there already
  caption.classList.remove('streaming');
  caption.classList.toggle('error', a.kind === 'error');
  caption.classList.toggle('noticed', !!a.noticed); // he saw it for himself: a tick stands beside it
  caption.scrollTop = 0;
  shown = true;
}

/** Is an answer up that they may still be reading, or something that he has noticed for them? */
const reading = () => shown && (['done', 'ask'].includes(reply?.kind) || reply?.noticed) && !BUSY.has(state) && (hovering || performance.now() < reply.until);

function showCaption({ kind, text: words, card, mood: feeling, acts: can, code, title = '', by = null, success, noticed = false, local = false, thread: of, maybe = false }) {
  if (deck.takes({ kind, text: words, acts: can, thread: of })) return; // its card says it
  // "Was that for me?" is over. An answer that they are reading stays.
  if (kind === 'clear' && maybe) {
    for (const n of notes.filter((x) => x.maybe)) dropNote(n.id);
    if (reply?.maybe) hideCaption();
    return render();
  }
  if (kind === 'acts') {
    // Something to do with the answer that was known only a moment later, such as taking it back
    if (!shown || !can?.length) return;
    acts = [...acts, ...can].slice(0, 4);
    if (reply) reply.acts = acts;
    if (can.some((a) => a.quiet) && reply?.until) leave(Math.max(reply.until - performance.now(), 8000)); // time to see them, and to get there
    return render();
  }
  if (kind === 'keep') {
    if (!shown || !past.includes(reply)) turnTo(past.length - 1);
    return void (shown && keep());
  }
  if (!local && words && !card && reading() && (kind === 'say' || (kind === 'done' && (by || title)))) return addNote({ text: words, acts: can, maybe });
  clearTimeout(captionTimer);
  held = 0;
  wrong = kind === 'error' ? code : '';
  if (kind === 'error' && words) {
    const head = `${REST.error()}. `; // it stands above already
    words = words.replace(/'/g, '’').startsWith(head) ? words.slice(head.length) : words.replace(/^Something went wrong on my side\. (?=\S)/, '');
  }
  const now = performance.now(), streamed = caption.classList.contains('streaming');
  if (kind === 'stream') {
    const goesOn = streamed && shown && reply?.kind === kind && words;
    swapText(caption, words, { still: streamed });
    if (goesOn && island.classList.contains('open') && $('drawerIn').offsetHeight === filled) { // one more word on the same line: nothing else in the bar has to be asked
      caption.scrollTop = caption.scrollHeight;
      return fade(caption);
    }
    caption.classList.remove('error');
    caption.classList.add('streaming');
    acts = [];
    page = -1;
    reply = { kind, title: titleOf(asked), over: '', until: 0 };
    shown = !!words;
    caption.scrollTop = caption.scrollHeight;
  } else if (kind === 'clear' || !words) hideCaption();
  else {
    if (!(streamed && caption.textContent && words.startsWith(caption.textContent.slice(0, 20)))) caption.classList.remove('streaming'); // another answer than the one that was being written
    const top = caption.scrollTop, work = since ? { ms: now - since, steps: plan?.steps.length } : ended && now - ended.at < 1500 ? ended : {};
    const own = !local && kind !== 'say' && kind !== 'error';
    page = -1;
    // Stop arrives as a normal completed caption. It must cancel any
    // earlier celebration and never look like the requested action ran.
    const stopped = kind === 'done' && !local && /^(?:Stopped[.!]?|Okay, (?:stopping|I won’t)[.!]?)$/i.test(words.trim());
    if (stopped) transcript = '';
    lay({ kind, maybe, words, card, local, stopped, noticed, acts: Array.isArray(can) ? can.slice(0, 4) : [], title: title || (own && !by && asks < 2 ? titleOf(asked) : ''), over: own && !by && !title ? endText({ ...work, words: stopped ? 'Stopped.' : words }) : '', at: Date.now(), until: 0 });
    if (streamed) caption.scrollTop = top;
    if (own && past.at(-1)?.words !== words) past = [...past, reply].slice(-12);
    happyUntil = 0;
    if (kind === 'done' && !stopped && !local) {
      completed = success === true;
      if (completed && !successMark.hidden) successMark.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = 0));
      mood = feeling === 'wave' ? 'wave' : 'done';
      happyUntil = now + 1900;
      setTimeout(render, 1950);
    }
    if (kind !== 'ask') {
      const ms = Math.max(card?.ms || 0, lasts(lingerFor(words, { more: !!card || acts.length > 0, bad: kind === 'error' }))); // a look that is shown stays as long as it is on
      reply.until = now + ms;
      leave(ms);
    } else reply.until = now + 60000;
    // Once, and whole: never while it is still being written
    const bad = kind === 'error';
    say(bad ? `${REST.error()}. ${words}` : wordsOf(words, card), bad || kind === 'ask', bad || kind === 'ask' ? 'question' : 'answer');
  }
  render();
}

// ----------------------------------------------------------------- voice ---
// Bob's natural voice arrives as raw sound in small pieces and starts playing
// with the first one. Chromium cancels it from the microphone, so you can
// talk over him. The Windows voice can't be cancelled, so he stops listening
// for as long as that one speaks.
let sound = null, playhead = 0, sources = new Set(), talking = '', loud = null, waitingText = '', softer = false, softened = 0, ear = null, wave = null;

function setTalking(kind) {
  if (!kind) guard.done();
  if (talking === kind) return;
  talking = kind;
  watchClock(kind === 'soft');
  bob.voice = null;
  bob.speaking = !!kind;
  island.classList.toggle('talking', !!kind);
  if (kind) requestAnimationFrame(lips);
  else thread.hear(0);
  bobApi.send('island:speaking', kind);
}

/** His mouth and the thread follow the sound itself. The Windows voice can't be measured, so that one is made up. */
function lips(t) {
  if (!talking) return;
  let level = 0.3 + 0.25 * Math.sin(t / 75) * Math.sin(t / 190);
  if (talking === 'soft' && ear) {
    ear.getFloatTimeDomainData(wave);
    let sum = 0;
    for (let i = 0; i < wave.length; i += 2) sum += wave[i] * wave[i];
    level = Math.min(1, Math.sqrt((sum * 2) / wave.length) * 6);
  }
  bob.voice = level;
  if (!hearing) thread.hear(level * 0.8);
  requestAnimationFrame(lips);
}

// Neither voice may leave him deaf: he does not listen while he believes that he speaks.
const guard = new VoiceGuard({ over: () => (speechSynthesis.cancel(), setTalking('')), lost: (why) => bobApi.send('island:voiceless', why) });
let silent = false, watching = null;
const watchClock = (on) => (clearInterval(watching), (watching = on ? setInterval(unstick, 1000) : null));
function unstick() {
  if (!sources.size || !sound || !standsStill(sound.currentTime)) return;
  const left = [...sources].map((s) => s.buffer), old = sound;
  hush();
  sound = null;
  old.close().catch(() => {});
  if (!(silent = !silent)) return; // the new one stands as well: no speakers
  left.forEach(playBuffer);
}

function openSound() {
  sound = new AudioContext({ sampleRate: 24000, latencyHint: 'interactive' });
  loud = sound.createGain();
  ear = sound.createAnalyser();
  ear.fftSize = 512;
  wave = new Float32Array(ear.fftSize);
  loud.connect(ear);
  loud.connect(sound.destination);
}

/** Softer while you talk, or may have begun to. It glides, as a step would click. */
function loudness() {
  loud?.gain.setTargetAtTime((softer ? 0.28 : hearing ? 0.55 : 1) * louder, sound.currentTime, softer || hearing ? 0.02 : 0.08);
}

function play(pcm) {
  if (!sound) openSound();
  const bytes = new Uint8Array(pcm);
  const samples = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  if (!samples.length) return;
  const buffer = sound.createBuffer(1, samples.length, 24000);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] / 32768;
  playBuffer(buffer);
}

function playBuffer(buffer) {
  if (!sound) openSound();
  if (sound.state === 'suspended') sound.resume();
  loudness();
  const source = sound.createBufferSource();
  source.buffer = buffer;
  source.connect(loud);
  playhead = Math.max(playhead, sound.currentTime + 0.03);
  source.start(playhead);
  playhead += buffer.duration;
  sources.add(source);
  setTalking('soft');
  source.onended = () => {
    sources.delete(source);
    silent = false;
    // A short gap between two pieces is not the end.
    setTimeout(forAccount(() => !sources.size && talking === 'soft' && setTalking('')), 160 + 1000 * (sound.outputLatency || 0));
  };
}

function hush() {
  for (const s of sources) {
    s.onended = null;
    s.stop();
  }
  sources.clear();
  playhead = 0;
  waitingText = '';
  speechSynthesis.cancel();
  setTalking('');
}

let louder = 1, windowsRate = 1; // how loud and how fast they want him, see main/parts/easier.js
function speakWindows(words, more = false, rate = windowsRate) {
  windowsRate = rate;
  if (hearing) return void (waitingText = words); // it would drown out what you are saying
  waitingText = '';
  if (!more) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(words);
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(navigator.language.slice(0, 2)));
  u.voice = voices.find((v) => /natural|online/i.test(v.name)) || voices[0] || null;
  u.rate = 1.12 * rate;
  u.volume = Math.min(1, louder);
  u.onstart = forAccount(() => (setTalking('hard'), guard.begun()));
  u.onend = forAccount(() => !speechSynthesis.pending && setTalking(''));
  u.onerror = forAccount((e) => (guard.failed(e.error), !speechSynthesis.pending && setTalking('')));
  guard.begins(words, more);
  speechSynthesis.speak(u);
}

bobApi.on('deaf', (why) => {
  deaf = why;
  if (deaf) transcript = '';
  render();
});
bobApi.on('voice', (v) => {
  if (v.op === 'audio') play(v.pcm);
  else if (v.op === 'silence') hush();
  else if (v.op === 'windows') speakWindows(v.text, v.more, v.rate);
  else if (v.op === 'loud') (louder = v.by), sound && loudness();
});

// ---------------------------------------------------------------- events ---
bobApi.on('state', (s) => {
  const works = BUSY.has(s.state) && s.state !== 'soon';
  if (BUSY.has(s.state) !== BUSY.has(state)) least = 0;
  if (works !== !!since) {
    const now = performance.now();
    if (since) ended = { ms: now - since, steps: plan?.steps.length, at: now };
    since = stepAt = works ? now : 0;
    took = [];
    act = '';
    task = works ? titleOf(asked) : '';
    tick();
  }
  if (s.state === 'acting' && s.detail) act = s.detail;
  if (s.state === 'thinking' && state !== 'thinking') {
    thinkAt = performance.now();
    if (act) setTimeout(render, HOLD_MS + 20);
  }
  state = s.state;
  detail = s.detail || '';
  if (state === 'off') {
    typing = hearing = false;
    transcript = '';
    approval = plan = null;
    text.setAttribute('aria-label', 'Message Bob');
    text.removeAttribute('aria-describedby');
    jobs = [];
    renderJobs();
    clearNotes();
    asked = '';
    hideCaption();
    hush();
  } else if (BUSY.has(state) && !hearing) transcript = '';
  render();
});
// What a screen reader hears: each sentence once, when it is over, a step at most every five seconds, answers and questions whole.
let sentBy = '', stepSaid = 0, stepLater;
/** What he took from what was said. What was typed is known already. */
function heard(words) {
  if (words && words !== sentBy) say(`I heard: ${words}`);
  sentBy = '';
}
function tellStep() {
  clearTimeout(stepLater);
  if (!plan) return;
  const wait = stepSaid + 5000 - performance.now();
  if (stepSaid && wait > 0) return void (stepLater = setTimeout(tellStep, wait));
  stepSaid = performance.now();
  say(`Step ${plan.at} of ${plan.steps.length}: ${plan.steps[plan.at - 1]}`);
}
bobApi.on('asked', (words) => {
  if (reply?.kind === 'ask' && asked) heard(String(words || ''));
  if (reply?.kind === 'ask' && asked) return; // what they say now answers him, and the matter is the same
  asked = String(words || '');
  heard(asked);
  asks = since ? asks + 1 : 1;
});
bobApi.on('doing', (d) => bob.setDoing(d?.answer ? { ...d, answer: undefined } : d)); // what he is busy with, for his face; see main/doing.js. The answer to a sum stands in words beside him
bobApi.on('hearing', (on) => {
  hearing = on;
  if (on) {
    transcript = '';
    least = 0;
  } else {
    bob.level = 0;
    thread.hear(0);
    if (waitingText) speakWindows(waitingText);
  }
  loudness();
  render();
});
// The first sound of your voice while he talks. It takes him a little longer to be sure and stop.
bobApi.on('soften', (on) => {
  softer = on;
  clearTimeout(softened);
  if (on) softened = setTimeout(() => ((softer = false), loudness()), 900);
  loudness();
});
bobApi.on('transcript', (t) => {
  // A late partial result must not reappear the next time the mic is enabled.
  transcript = canHearNow() && state !== 'off' ? t.text : '';
  render();
});
bobApi.on('caption', showCaption);
bobApi.on('ideas', (list) => {
  fitting = list || [];
  shuffleIdeas();
  renderChips();
  if (typing && pick < 0) renderPalette();
  render();
});
bobApi.on('plan', (p) => {
  if (p && plan && p.at !== plan.at) {
    took[plan.at - 1] = performance.now() - stepAt;
    stepAt = performance.now();
  }
  if (p && !plan) {
    stepAt = performance.now();
    // Show the whole list for a moment, then only the thread under the words.
    planUntil = performance.now() + 3200;
    setTimeout(render, 3250);
  }
  const next = p && (!plan || p.at !== plan.at);
  plan = p;
  if (next) tellStep();
  renderJobs();
  render();
});
bobApi.on('jobs', ({ items = [], ring: left = null } = {}) => {
  ring = left;
  renderLeft();
  const was = new Map(jobs.map((j) => [j.id, j.state]));
  jobs = items.filter((j) => !dropped.has(j.id) && !OVER.has(j.state)); // what is over is in the Workshop, and not in the way here
  for (const [id, at] of dropped) if (performance.now() - at > 15e3 && !items.some((j) => j.id === id)) dropped.delete(id); // one that is being stopped may be told of once more
  renderJobs(); // also when there is none left, or the last one would stay on the bar for good
  // A job that joins the queue is shown for a moment, so that you know he heard you.
  if (jobs.length > 1 && jobs.some((j) => !was.has(j.id))) {
    jobsUntil = performance.now() + 2800;
    setTimeout(render, 2850);
  }
  render();
});
// Bob's pictures of the screen show nothing of himself, so what stands here, and what of it the pointer is on, is told in words. See main/parts/own.js.
let toldOf = '', under = '';
function tellOwn() {
  const cut = (s, n = 160) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n), says = (id) => (!$(id).hidden && $(id).textContent) || '';
  const now = {
    line: cut(line.textContent), jobs: jobs.slice(0, 8).map((j) => ({ id: j.id, title: cut(j.title, 80), state: j.state })), answer: shown && !reply?.local ? cut(caption.textContent, 300) : '',
    plan: plan ? plan.steps.slice(0, 12).map((s) => cut(s, 80)) : [], at: plan?.at || 0, question: approval && !approval.local ? cut(says('question'), 200) : '', notes: notes.map((n) => cut(n.words)), under: hovering ? under : '',
  }, all = JSON.stringify(now);
  if (all !== toldOf) bobApi.send('island:shows', ((toldOf = all), now));
}
addEventListener('pointermove', (e) => {
  const t = e.target, el = t?.closest?.('button, li, #caption, #plan, #approval, #bar');
  const is = t?.closest?.('#jobList li')?.about || (t?.closest?.('#caption') ? 'your last answer' : t?.closest?.('#plan') ? 'the steps of your plan' : t?.closest?.('#approval') ? 'your question' : t?.closest?.('#notes li') ? 'a notice of yours' : '');
  const button = t?.closest?.('button'), name = button && (button.getAttribute?.('aria-label') || button.textContent || '').trim().slice(0, 60);
  const next = [is, name && `the button “${name}”`].filter(Boolean).join(', ') || (el ? 'your bar itself' : '');
  if (next !== under) (under = next), tellOwn();
});
bobApi.on('call', (c) => {
  call = c?.on ? c : null;
  render();
});
for (const [id, what] of [['guideBack', 'back'], ['guideAgain', 'again'], ['guideNext', 'next']]) $(id).onclick = () => bobApi.send('island:guide', what);
bobApi.on('guide', (g) => {
  guide = g || null;
  render();
});
bobApi.on('pages', (names) => {
  pages = names || [];
  renderShortcuts();
  render();
});
let asksAgain; // the bar never takes the keyboard, so for some the words are the only sign that he waits: they come once more
bobApi.on('approval', (a) => {
  if (a?.id !== approval?.id) carry.hide(!!a);
  approval = a && { ...a, at: performance.now() };
  clearTimeout(asksAgain);
  if (a) asksAgain = setTimeout(() => approval?.id === a.id && say(`Still waiting for your answer. ${approval.question}`, true), 20000);
  if (a) hideCaption();
  if (a) say(`Is this okay? ${a.question}${typing ? ' Type yes or no, then press Enter.' : canHearNow() ? ' Say yes or no.' : ''}`, true); // the bar never takes the focus by itself
  text.setAttribute('aria-label', a ? 'Answer yes or no' : 'Message Bob');
  if (a) {
    $('drawerIn').scrollTop = 0;
    $('approvalText').scrollTop = 0;
    text.setAttribute('aria-describedby', 'hint');
  } else text.removeAttribute('aria-describedby');
  if (typing) renderPalette();
  render();
  // Who was typing types on, before and after it. The keys never land on an answer by themselves: the next space would press it.
  if (typing && !document.activeElement.offsetParent) text.focus();
});
const carry = carryCard($('approval'), { send: bobApi.send, changed: () => render(), keys: (on) => typing !== on && (bobApi.send('island:keys'), true) }); // what goes where, above the two answers
bobApi.on('carry', (c) => {
  if (c?.ask && approval) approval.question = c.ask; // what was put right changes what a yes is said to
  if (c) carry.show(c);
  else carry.hide();
});
bobApi.on('level', (l) => {
  // Between sentences the room itself is never quite silent. That is not worth a single picture.
  const heard = hearing ? l : Math.max(0, l - 0.16);
  bob.level = heard;
  if (!talking) thread.hear(heard);
});
bobApi.on('look', ({ x, y }) => bob.lookAt(x, y));
bobApi.on('tasks:count', (n) => {
  tasks = Number(n?.count ?? n) || 0;
  $('count').textContent = tasks ? (tasks > 99 ? '99+' : tasks) : '';
  $('tasks').setAttribute('aria-label', tasks ? `Your tasks, ${tasks} switched on` : 'Your tasks');
  render();
});

// Brushing past the bar on the way to something else should not open it, nor a slip off its edge close it.
let beyond = ''; // what F6 goes on to, see main/reach.js
let hoverTimer, onNo = false, openedAt = -1e4; // the keyboard is to start on “Don’t”, and when it was opened
addEventListener('contextmenu', (e) => {
  e.preventDefault();
  bobApi.send('island:menu', { writing: e.target === text, x: e.clientX, y: e.clientY });
});
bobApi.on('hover', (on) => {
  clearTimeout(hoverTimer);
  if (hovering === on) return;
  hoverTimer = setTimeout(() => {
    hovering = on;
    if (on && !typing) renderChips();
    render();
  }, on ? (state === 'off' ? 110 : 50) : 160);
});
bobApi.on('mode', (m) => {
  const opened = m.typing && !typing;
  if (opened && !text.value && approval) onNo = ['lost', 'money'].includes(riskOf(approval.question, approval.risk).kind);
  ({ typing, voice, muted } = m);
  if (!canHearNow()) transcript = '';
  beyond = m.next || '';
  $('keys').setAttribute('aria-pressed', typing);
  if (opened) {
    back = 0;
    if (listAll && !text.value && !approval) text.value = '/';
    listAll = false;
    grow();
  }
  renderChips();
  if (opened || !typing) renderPalette();
  render();
  if (typing) {
    // Opened for a question about something that is lost or paid, the keyboard starts on the harmless answer. Words still go into the box.
    const start = onNo && approval ? $('no') : text;
    onNo = false;
    if (opened) openedAt = performance.now();
    if (opened || !document.activeElement.offsetParent) start.focus();
    if (opened && m.next && !approval) say(`F6 goes on to ${m.next}`);
    if (opened) setTimeout(forAccount(() => typing && document.activeElement === document.body && start.focus()), 60);
  } else document.activeElement.blur(); // or the next key would press the button that was used last
});
// Begun for them by the ring at the mouse or the right-click menu, to be finished here. What they were writing themselves stays.
let drafted = '';
bobApi.on('draft', (words) => {
  if (text.value.trim() && text.value !== drafted) return;
  text.value = drafted = String(words).slice(0, 2000);
  text.oninput();
  text.setSelectionRange(text.value.length, text.value.length);
  text.focus();
});
bobApi.on('settings', (s) => {
  applyTheme(s.accent, s.look);
  sessionSaver = !!s.sessionSaver;
  if (hadKey === false && s.hasKey && !canRecall(text.value)) {
    text.value = '';
    text.oninput();
  }
  if (typeof s.hasKey === 'boolean') hadKey = s.hasKey;
  const next = styleOf(s.styleKit);
  if (next.follow !== appearance.follow && wasWatchable) following = next.follow;
  appearance = next;
  island.dataset.work = thread.work = next.work;
  bob.accent = thread.accent = s.accent;
  $('combo').textContent = combo = (s.shortcut || '').replace('Control', 'Ctrl').split('+').join(' ');
  render();
});

// ----------------------------------------------------------------- hands ---
// The bar can be drawn along the top edge, away from what it covers. The window follows the pointer, see parts/bar.js.
let from = null, drawn = false, letGo = 0;
const drop = () => {
  if (drawn) {
    letGo = performance.now() + 250;
    bobApi.send('island:drop');
  }
  from = null;
  island.classList.toggle('drawn', (drawn = false));
};
$('bar').onpointerdown = (e) => {
  const on = e.target.closest?.('button:not(#face), input, textarea');
  from = e.button === 0 && !on ? { x: e.screenX, id: e.pointerId } : null;
};
$('bar').onpointermove = (e) => {
  if (!from || drawn || Math.abs(e.screenX - from.x) < 6) return;
  island.classList.toggle('drawn', (drawn = true));
  $('bar').setPointerCapture?.(from.id);
  bobApi.send('island:grab');
};
$('bar').onpointerup = $('bar').onpointercancel = $('bar').onlostpointercapture = drop;
$('bar').ondblclick = (e) => {
  if (state !== 'off' && !e.target.closest?.('button')) bobApi.send('island:middle');
};
// At rest that is anywhere: above him, at the very edge of the screen, is where a hurried hand ends up.
document.onclick = (e) => {
  if (performance.now() < letGo) return; // this was the end of a drag
  if (state === 'off' || (dozing() && !e.target.closest('button:not(#face), input, #drawerIn'))) bobApi.send('island:face');
  else if ($('face').contains(e.target)) bob.poke();
};
for (const [id, channel] of [['mic', 'mic'], ['keys', 'keys'], ['stop', 'stop'], ['close', 'end'], ['tasks', 'tasks'], ['home', 'home']]) $(id).onclick = () => bobApi.send(`island:${channel}`);

const answer = (yes, { keys = false } = {}) => {
  // The second half of a double-click must not answer the next question, nor a key that was on its way when it came up.
  const ready = !!approval && performance.now() - approval.at > (keys ? 1000 : 350);
  if (ready) bobApi.send('island:answer', { id: approval.id, yes });
  return ready;
};
for (const id of ['yes', 'no']) {
  $(id).onclick = (e) => answer(id === 'yes', { keys: !e.detail });
  $(id).onmousedown = (e) => e.preventDefault(); // the mouse does not take the keyboard along
}

/** Enter while a question is open. What is no answer to it stays in the box, to be sent once the question is settled. */
function answerTyped() {
  const said = typedAnswer(text.value);
  if (!said) {
    // Nothing is lost: it stays in the box, to be sent once the question is out of the way.
    if (text.value.trim()) {
      approval.hint = innerWidth < 200 * large() ? 'Yes or no first' : 'First answer yes or no';
      say(approval.hint, true);
      render();
      text.scrollIntoView?.({ block: 'nearest' });
    }
    return;
  }
  if (begun < approval.at) {
    // Begun before the question came up, so it was meant for something else. Typed again, it counts.
    begun = 0;
    text.select();
    approval.hint = 'Retype yes or no';
    say(approval.hint, true);
    render();
  } else if (answer(said === 'yes', { keys: true })) {
    text.value = '';
    begun = 0;
  }
}

/** The box is as tall as what is in it, up to five lines. */
function grow() {
  text.style.height = 'auto';
  text.style.height = `${Math.max(48, Math.min(144 * large(), text.scrollHeight))}px`;
}

let ownDraft = '';
function submit(words, direct = false) {
  const remember = canRecall(words);
  if (remember) recent = [words, ...recent.filter((r) => r !== words)].slice(0, 20);
  text.value = '';
  begun = 0;
  sentBy = remember ? words : '';
  const typed = direct && words === ownDraft, ahead = $('aheadTick').checked;
  bobApi.send('island:submit', typed || ahead ? { text: words, ...(typed && { direct: 'typed' }), ...(ahead && { ahead }) } : words);
  ownDraft = '';
  grow();
  renderPalette();
  render();
}
$('composer').onsubmit = (e) => {
  e.preventDefault();
  if (approval) answerTyped();
  else if (pick >= 0) choose(list[pick]);
  else if (text.value.trim().startsWith('/')) return; // a name that is not in the list
  else if (text.value.trim()) submit(text.value.trim(), e.isTrusted);
};
text.oninput = (event) => {
  ownDraft = event?.isTrusted ? text.value.trim() : '';
  if (approval) approval.hint = '';
  back = 0;
  if (!begun || text.value.length < 2) begun = text.value ? performance.now() : 0;
  grow();
  renderPalette();
  render();
};
addEventListener('keydown', (e) => {
  // A key that is held down says nothing new. It may have been down since before the question.
  if (e.repeat && (e.key === 'Enter' || (e.key === ' ' && document.activeElement !== text))) return e.preventDefault();
  // Nor does one that was on its way to another program when the box opened, unless they have moved about since.
  if (['Tab', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) openedAt = -1e4;
  if ([' ', 'Enter'].includes(e.key) && document.activeElement !== text && performance.now() - openedAt < 400) return e.preventDefault();
  // Words always go into the box: Enter after a typed yes must not press “Don’t”.
  if (approval && typing && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) text.focus();
  const inBox = document.activeElement === text, down = e.key === 'ArrowDown';
  const vertical = (down || e.key === 'ArrowUp') && !e.isComposing && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey;
  // The drawer and the long approval both scroll at high magnification.
  // Keep the arrow with the focused question, including while the drawer resizes.
  if (vertical && approval && e.target === $('approvalText') && e.target.scrollHeight > e.target.clientHeight) {
    e.preventDefault();
    const step = parseFloat(getComputedStyle(e.target).lineHeight) || 32;
    e.target.scrollTop += down ? step : -step;
    return;
  }
  const arrow = inBox && vertical;
  if (inBox && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault(); // Shift+Enter begins a new line
    $('composer').onsubmit(e);
  } else if (approval && typing && ['ArrowLeft', 'ArrowRight'].includes(e.key) && (!inBox || !text.value)) {
    e.preventDefault(); // to the two answers and back, without a mouse
    $(e.key === 'ArrowLeft' ? 'no' : 'yes').focus();
  } else if (approval && typing && !inBox && e.key === 'Escape') {
    text.focus();
  } else if (e.ctrlKey && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    bobApi.send('island:keys');
  } else if (e.key === 'Escape' && typing) {
    // First empty the box, then put it away.
    if (!text.value) return bobApi.send('island:keys');
    text.value = '';
    text.oninput();
  } else if (arrow && !approval && !back && list.length && (down || pick >= 0)) {
    e.preventDefault();
    const hadPick = pick >= 0;
    pick = down ? Math.min(list.length - 1, pick + 1) : pick - 1;
    if (hadPick !== (pick >= 0)) render();
    else renderTips();
    mark();
  } else if (arrow && !text.value.includes('\n') && (back || !text.value)) {
    // Up brings back what you wrote before.
    e.preventDefault();
    back = Math.max(0, Math.min(recent.length, back + (e.key === 'ArrowUp' ? 1 : -1)));
    text.value = back ? recent[back - 1] : '';
    ownDraft = '';
    begun = 0;
    grow();
    renderPalette();
    render();
  }
});
// Another screen, or another scale: everything is drawn anew, so that it is sharp there.
addEventListener('resize', () => {
  resized = true;
  bob.wake();
  thread.wake();
  render();
});

$('watch').onclick = () => bobApi.send('island:home', 'crew');
$('costCoach').onclick = () => bobApi.send('island:home', 'coach');
$('follow').onclick = () => {
  if (approval || state === 'off') return;
  following = !following;
  if (!following) planUntil = jobsUntil = 0;
  render();
};
let listAll = false; // the list of all he can do was asked for, and it comes up with the text box
$('all').onclick = () => {
  // A tucked-away request still belongs to its author. Even if typing
  // resumes before the mode change arrives, never replace their text.
  listAll = !text.value;
  bobApi.send('island:keys');
};
$('last').onclick = () => turnTo(past.length - 1);
const clearTips = startTips();

// Sleep keeps a draft. Replacing or clearing an account is a different
// boundary: even hidden answer cards, approval text and recall must go.
bobApi.on('account-changed', () => {
  account++;
  carry.hide(true);
  for (const timer of [captionTimer, asksAgain, stepLater, ticking, softened, shutTimer]) clearTimeout(timer);
  clearNotes();
  clearAnnouncements();
  clearTips?.();
  hush();
  hideCaption();
  state = state === 'off' ? 'off' : 'ready';
  transcript = detail = task = act = asked = sentBy = wrong = beyond = '';
  approval = guide = call = plan = ended = null;
  hearing = softer = following = wasWatchable = completed = onNo = listAll = false;
  held = begun = back = asks = since = stepAt = stepSaid = thinkAt = happyUntil = planUntil = jobsUntil = least = 0;
  past = [];
  recent = [];
  fitting = [];
  jobs = [];
  took = [];
  dropped.clear();
  pressed = owed = false;
  drawnPlan = drawnTimes = drawnStep = null;
  toldOf = under = laid = laidActs = planAt = jobKey = wide = '';
  bob.setDoing(null);
  bob.level = 0;
  thread.hear(0);

  text.value = ownDraft = '';
  // Assigning '' to an already empty textarea leaves Chromium's Undo
  // stack intact. Retire the editing host even for an empty draft.
  if (text.isConnected) {
    const next = text.cloneNode(false);
    next.oninput = text.oninput;
    text.oninput = null;
    text.replaceWith(next);
    text = next;
  }
  text.setAttribute('aria-label', 'Message Bob');
  text.removeAttribute('aria-describedby');
  $('about').told = '';
  delete $('approval').dataset.risk;
  $('drawerIn').scrollTop = 0;
  for (const id of ['caption', 'acts', 'question', 'about', 'wish', 'whole', 'plan', 'lastWords', 'tips',
    'risk', 'yesIcon', 'yesWord', 'chips', 'fresh', 'temp', 'place', 'facts', 'callSum']) $(id).replaceChildren();
  for (const id of ['caption', 'acts', 'approval', 'notes', 'jobs', 'last', 'plan', 'sky', 'fresh', 'guide']) $(id).hidden = true;
  setTip($('call'), '');
  $('call').removeAttribute('aria-label');
  renderJobs();
  shuffleIdeas();
  renderChips();
  grow();
  $('palette').replaceChildren();
  renderPalette();
  sweep(); // nothing of theirs is seen leaving
  inDrawer.forget();
  render();
  sweep();
  if (typing && !document.activeElement.offsetParent) text.focus();
});

ears.changed = render;
shuffleIdeas();
renderChips();
render();
onEase(() => (thread.wake(), grow(), renderChips(), render())); // larger words need a larger bar
document.fonts.ready.then(() => (renderChips(), render())); // the bar is as wide as its words, so it needs the real letters
bobApi.send('island:ready');
