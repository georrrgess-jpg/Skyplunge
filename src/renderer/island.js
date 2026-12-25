import { svg } from './icons.js';
import { palette } from './palette.js';
import { clockText, priceText, riskOf, titleOf, endText, splitQuestion, jobsText, wordsOf, lingerFor } from './bar.js';
import { Bob } from './bob.js';
import { Thread } from './thread.js';
import { applyTheme } from './themes.js';
import { callText, snapWidth, barRect, costLine, addSpent, faceLabel, canHear, typedAnswer, suggest, behind, isDrawing } from './bar.js';
import { drawLive } from './live-cards.js';
import { ears, showEars, restLine } from './wake-bar.js';
import { startTips, setTip } from './tooltips.js';
import { VoiceGuard, standsStill } from './voice-guard.js';

const $ = (id) => document.getElementById(id);
const island = $('island'), line = $('line'), caption = $('caption'), text = $('text');
const bob = new Bob($('bob'), { size: 84, body: 0.69, above: 1.22 });
const thread = new Thread($('thread'));

let state = 'off', detail = '', hearing = false, muted = false, typing = false, voice = true, hovering = false;
let transcript = '', approval = null, plan = null, planUntil = 0, jobs = [], jobsUntil = 0, sky = null, fresh = false;
let shown = false, captionTimer; // is there an answer to read?
let mood = 'done', happyUntil = 0, tasks = 0, spentUsd = 0, spent = null;
let fitting = [], recent = [], back = 0, begun = 0; // when the words in the text box were begun
let acts = []; // what can be done with the answer: [{ label, send, data, said }]
let list = [], pick = -1, pages = []; // the lines of the palette, the one that is chosen, and the parts of Bob's window
let call = null; // the open line: { usd, left }
let deaf = ''; // why he hears nothing, if he does not, see main/parts/trouble.js
let wrong = ''; // what kind of trouble there was, see session.js
let since = 0, paid = 0, stepAt = 0, took = []; // when this job began, what the session had cost by then, when this stage began, and how long the others took
let asked = '', task = '', act = ''; // what was asked last, what this job is about, and the last thing he did for it
let ended = null; // the job that has just come to its end: { ms, usd, steps, at }
let reply = null; // the one that is shown: { kind, words, title, over, card, acts }
let past = [], page = -1, held = 0; // the answers of this session, the one of them that is looked at, and until when it is to stay
let asks = 0; // how many things were asked since this job began
let notes = [], noteIds = 0; // news that came while an answer was being read

const REST = {
  off: restLine,
  ready: () => (typing ? (canHear({ voice, muted }) && !deaf && !dozing() ? 'Type or talk' : 'Type to me') : muted ? 'Mic off' : deaf && voice ? deaf : detail && voice ? detail : dozing() ? 'Dozing. Say “Hey Bob”' : voice ? 'I’m listening' : 'Ready when you are'),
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
function measure(words, font) {
  ruler.font = `${font} Onest, "Segoe UI", sans-serif`;
  return Math.ceil(ruler.measureText(words).width);
}

const LENS = 64; // room for Bob at the left end
let least = 0;

/** As wide as its words need, wider with something to read. While he works it only grows, or it would never sit still. */
function width(open, tools) {
  if (state === 'off') return near() ? LENS + measure(REST.off(), '600 15px') + measure($('combo').textContent, '500 12px') + 50 : 76;
  if (approval || typing || sky || fresh || notes.length || (shown && (acts.length || caption.textContent.length > 70))) return 500;
  if (open) return BUSY.has(state) && hovering ? 540 : 476;
  const words = Math.max(measure(line.textContent, '600 15px'), $('over').hidden ? 0 : measure($('over').textContent, '500 12px'));
  const want = Math.max(BUSY.has(state) ? 172 : 0, Math.min(BUSY.has(state) ? 540 : 476, LENS + words + tools + 18));
  least = BUSY.has(state) || transcript ? Math.max(least, want) : 0;
  return Math.max(want, least);
}

const dozing = () => state !== 'off' && ears.state === 'doze'; // awake, but he hears only his name
const near = () => state === 'off' && hovering;

// ----------------------------------------------------------------- words ---
function setLine(words, { quiet = false, live = false } = {}) {
  if (line.textContent === words && line.classList.contains('live') === live) return;
  const wasLive = line.classList.contains('live');
  line.className = 'line' + (quiet ? ' quiet' : '') + (live ? ' live' : '');
  if (live) line.innerHTML = '<bdi></bdi>';
  (live ? line.firstChild : line).textContent = words;
  if (!(live && wasLive)) {
    void line.offsetWidth;
    line.classList.add('swap');
  }
}

let laid = ''; // the plan as it stands in the list
function renderPlan() {
  if (!plan) return;
  const box = $('plan');
  if (laid !== (laid = JSON.stringify(plan.steps)) || box.children.length !== plan.steps.length) {
    box.replaceChildren(...plan.steps.map((s) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { textContent: s }), document.createElement('time'));
      return li;
    }));
  }
  [...box.children].forEach((li, i) => {
    li.className = i + 1 < plan.at ? 'done' : i + 1 === plan.at ? 'now' : '';
    if (i + 1 === plan.at) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
    li.children[1].textContent = i + 1 < plan.at && took[i] ? clockText(took[i]) : '';
  });
}

/** How long and how much, told once a second and only while he works. */
let ticking = null;
function renderMeta() {
  const now = performance.now(), on = !!since && ['thinking', 'acting', 'drawing', 'yielding', 'watching'].includes(state) && (now - since > 3500 || !!plan);
  $('meta').hidden = !on;
  if (on) {
    $('clock').textContent = clockText(now - since);
    $('price').textContent = priceText(spentUsd - paid);
    if (plan) $('plan').children[plan.at - 1]?.children[1] && ($('plan').children[plan.at - 1].children[1].textContent = clockText(now - stepAt));
  }
  return on ? 14 + 10 + Math.max(measure($('clock').textContent, '600 12px'), measure($('price').textContent, '500 12px')) + 2 : 0;
}
function tick() {
  clearTimeout(ticking);
  ticking = since ? setTimeout(() => (render(), tick()), 1000) : null;
}

const SAYS = { running: 'Now', waiting: 'Next', background: 'Under way', done: 'Done', failed: 'Didn’t work' };
const RANK = { running: 0, background: 1, waiting: 2, failed: 3, done: 4 };
function renderJobs() {
  // The one he is doing is the plan above, if there is one. What is over stands below what goes on.
  const list = jobs.filter((j) => !(plan && j.state === 'running')).sort((a, b) => (RANK[a.state] ?? 2) - (RANK[b.state] ?? 2));
  const next = list.find((j) => j.state === 'waiting');
  $('jobsSum').textContent = jobsText(list);
  $('jobList').replaceChildren(...list.slice(0, 6).map((j) => {
    const li = document.createElement('li');
    const known = j.state in SAYS ? j.state : 'waiting';
    li.className = known;
    li.dataset.kind = j.kind || 'hands';
    const lamp = Object.assign(document.createElement('i'), { className: 'lamp' });
    const title = Object.assign(document.createElement('b'), { textContent: j.title });
    const doing = Object.assign(document.createElement('small'), { textContent: j.detail || '', className: known === 'failed' ? 'bad' : '' });
    const when = Object.assign(document.createElement('em'), { textContent: known === 'waiting' && next && j !== next ? 'Later' : SAYS[known] });
    title.onclick = () => bobApi.send('island:home', 'crew');
    title.title = 'Watch it';
    li.append(lamp, title, when);
    if (j.detail && known !== 'done') li.append(doing);
    if (known !== 'done' && known !== 'failed') {
      const x = Object.assign(document.createElement('button'), { className: 'icon-btn', innerHTML: svg('close'), title: 'Drop this' });
      x.setAttribute('aria-label', `Drop “${j.title}”`);
      x.onclick = () => bobApi.send('island:dropjob', j.id);
      li.append(x);
    }
    return li;
  }));
}
/** What goes on beside this one: a light for each that is under way, in the colour of its kind, and how many there are. */
function renderMore() {
  const beside = jobs.filter((j) => j.state === 'background'), n = behind(jobs);
  $('moreSum').textContent = `+${n}`;
  [...$('more').children].slice(0, 3).forEach((dot, i) => {
    dot.hidden = !beside[i];
    if (beside[i]) dot.dataset.kind = beside[i].kind || 'hands';
  });
  const words = `${n} more job${n === 1 ? '' : 's'}. Click to watch`;
  setTip($('more'), words);
  $('more').setAttribute('aria-label', words);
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
  let room = 446;
  const fits = (words, i) => {
    const wide = measure(words, '500 13px') + 32;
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
    b.onclick = () => submit(words);
    return b;
  }));
}

// --------------------------------------------------------------- palette ---
/** What one can ask, under the text box. The keyboard stays in the box; the arrows only move the mark. */
function renderPalette() {
  list = typing ? palette(text.value, { pages, fitting, recent }) : [];
  const all = text.value.trimStart().startsWith('/');
  pick = all && text.value.trim().length > 1 && list.length ? 0 : -1;
  $('palette').replaceChildren(...list.map((c, i) => {
    const li = document.createElement('li');
    li.id = `line${i}`;
    if (c.first) li.dataset.group = c.group;
    li.innerHTML = svg(c.icon);
    li.append(Object.assign(document.createElement('span'), { textContent: c.text }), Object.assign(document.createElement('small'), { textContent: c.fill ? 'add your words' : c.send ? 'opens a page' : 'starts at once' }));
    li.setAttribute('role', 'option');
    li.onmousedown = (e) => e.preventDefault(); // the keyboard stays where it is
    li.onclick = () => choose(c);
    return li;
  }), ...(all && !list.length ? [Object.assign(document.createElement('li'), { className: 'none', textContent: 'Nothing by that name. Leave out the / and just say it.' })] : []));
  $('palette').scrollTop = 0;
  mark();
}
function mark() {
  [...$('palette').children].forEach((li, i) => li.setAttribute('aria-selected', String(i === pick)));
  if (pick < 0) text.removeAttribute('aria-activedescendant');
  else {
    text.setAttribute('aria-activedescendant', `line${pick}`);
    $('palette').children[pick].scrollIntoView?.({ block: 'nearest' });
  }
}
function choose(c) {
  if (c.say) return submit(c.say);
  if (c.send) {
    text.value = '';
    bobApi.send('island:keys');
    return bobApi.send(c.send, c.data);
  }
  text.value = c.fill;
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
  $('all').hidden = !rest;
  $('tips').hidden = rest;
  if (rest) return;
  const now = BUSY.has(state) && !typing ? [['Esc Esc', 'stop']]
    : approval ? [['Enter', 'answer'], ['← →', 'to the buttons'], ['Esc', 'close']]
    : pick >= 0 ? [['↑ ↓', 'choose'], ['Enter', 'pick'], ['Esc', 'clear']]
    : text.value ? [['Enter', 'send'], ['Shift Enter', 'new line'], ['Esc', 'clear']]
    : [['/', 'all I can do'], ['↑', 'your last words'], ['Esc', 'close']];
  $('tips').replaceChildren(...now.map(([key, words]) => {
    const one = document.createElement('span');
    one.append(Object.assign(document.createElement('kbd'), { textContent: key }), ` ${words}`);
    return one;
  }));
}

/** The buttons under an answer, and with the pointer there its tools: the one before, copy, keep, close. @returns whether there are any */
let laidActs = '';
function renderActs(all) {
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
      b.onclick = () => {
        x.run();
        if (!x.said) return;
        b.innerHTML = svg('check');
        b.classList.add('said');
        setTip(b, x.said);
        $('aloud').textContent = x.said;
        setTimeout(() => ((b.innerHTML = svg(x.icon)), b.classList.remove('said'), setTip(b, x.label)), 1400);
      };
      return b;
    }));
    $('acts').replaceChildren(...acts.map((a, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: a.label, className: i ? '' : 'main' });
      b.onclick = () => {
        bobApi.send(a.send, a.data);
        if (a.said) return void ((b.textContent = a.said), setTimeout(() => (b.textContent = a.label), 1400));
        hideCaption();
        render();
      };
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
  leave(8000);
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
function addNote({ text: words, acts: can }) {
  const n = { id: ++noteIds, words, act: can?.[0] || null };
  notes = [...notes, n].slice(-NOTES);
  const go = () => {
    if (hovering) return void setTimeout(go, 1500);
    dropNote(n.id);
  };
  setTimeout(go, lingerFor(words, { more: true }));
  renderNotes();
  render();
}
function dropNote(id) {
  notes = notes.filter((n) => n.id !== id);
  renderNotes();
  render();
}
function renderNotes() {
  $('notes').replaceChildren(...notes.map((n) => {
    const li = document.createElement('li'), x = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn', innerHTML: svg('close'), title: 'Close' });
    li.innerHTML = svg('bell');
    li.append(Object.assign(document.createElement('span'), { textContent: n.words }));
    if (n.act) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: n.act.label });
      b.onclick = () => (bobApi.send(n.act.send, n.act.data), dropNote(n.id));
      li.append(b);
    }
    x.setAttribute('aria-label', 'Close this');
    x.onclick = () => dropNote(n.id);
    li.append(x);
    return li;
  }));
}

const HOLD_MS = 2400; // so long the last thing he did stays in the line while he thinks: it flickers otherwise
let thinkAt = 0;
const bold = (words, className = '') => Object.assign(document.createElement('b'), { textContent: words, className });
/** The small line over the large one: what it is all about, while the large one says what goes on right now. */
function overLine({ step, read, live, now }) {
  if (live) return [];
  if (step) {
    const doing = state !== 'thinking' ? detail : detail || (act && now - thinkAt < HOLD_MS ? act : 'Working out the next step');
    return [bold(`${plan.at} of ${plan.steps.length}`), doing ? `  ·  ${doing}` : ''];
  }
  if (approval) {
    const waits = now - approval.at > 20000 ? `Waiting for you, ${clockText(now - approval.at)}` : '';
    const about = plan ? `Step ${plan.at} of ${plan.steps.length}: ${plan.steps[plan.at - 1]}` : task;
    return waits || about ? [waits ? bold(waits) : '', waits && about ? '  ·  ' : '', about] : [];
  }
  if (read) {
    if (caption.classList.contains('error')) return [];
    if (reply?.kind === 'ask') return reply.title ? [reply.title] : [];
    if (!reply?.title || !reply.over) return [];
    const [how, ...rest] = reply.over.split(' · '), done = how.startsWith('Done');
    return [bold(how, done ? 'ok' : ''), rest.length ? `  ·  ${rest.join('  ·  ')}` : ''];
  }
  return BUSY.has(state) && task && task !== line.textContent ? [task] : [];
}
const moreWidth = () => 26 + measure($('moreSum').textContent, '600 12px') + 11 * Math.min(3, jobs.filter((j) => j.state === 'background').length);

/** A list that goes on below fades out there, so that a line cut in half does not look like a mistake. */
const fade = (box) => box.classList.toggle('more-below', box.scrollHeight - box.scrollTop - box.clientHeight > 6);
for (const box of [caption, $('palette'), $('about')]) box.onscroll = () => fade(box);

let shutTimer;
function render() {
  const now = performance.now();
  const drawing = isDrawing(state, detail), busy = BUSY.has(state), quiet = !canHear({ voice, muted }) || dozing();
  setTip($('mic'), muted || !voice ? 'Unmute' : dozing() ? 'Listen again' : 'Mute');
  $('mic').setAttribute('aria-label', muted || !voice ? 'Unmute microphone' : dozing() ? 'Listen to everything again' : 'Mute microphone');
  island.dataset.state = state;
  showEars($('slab'), state === 'off' && !hovering);
  island.classList.toggle('near', near());
  island.classList.toggle('hearing', hearing);
  island.classList.toggle('muted', quiet && !busy);
  island.classList.toggle('deaf', quiet);
  island.classList.toggle('lit', hearing || busy || now < happyUntil);

  const live = !!transcript && (hearing || state === 'ready');
  const step = plan && ['acting', 'thinking', 'drawing'].includes(state), read = !live && shown && ['ready', 'asking', 'error'].includes(state);
  if (live) setLine(transcript, { live: true });
  else if (step) setLine(plan.steps[plan.at - 1]);
  else if (['acting', 'watching', 'drawing', 'soon'].includes(state)) setLine(detail || 'Working');
  else if (state === 'thinking') setLine(!detail && act && now - thinkAt < HOLD_MS ? act : REST.thinking());
  else if (read && caption.classList.contains('error')) setLine(REST.error());
  else if (read && reply?.kind !== 'ask' && (reply?.title || reply?.over)) setLine(reply.title || reply.over);
  else setLine((REST[state] || REST.ready)(), { quiet: state === 'ready' });

  const over = overLine({ step, read, live, now });
  $('over').hidden = !over.length;
  $('over').replaceChildren(...over);
  $('combo').hidden = state !== 'off' || !$('combo').textContent;
  $('face').setAttribute('aria-label', faceLabel(state));

  // Only what matters now is on the bar itself; coming near brings out the rest.
  const all = state !== 'off' && (hovering || typing);
  const tools = { call: !!call && state !== 'off', more: !all && behind(jobs) > 0, home: all, tasks: all || tasks > 0, keys: all, mic: all || quiet, close: all && !busy && !(shown && !approval), stop: busy };
  for (const [id, on] of Object.entries(tools)) $(id).classList.toggle('gone', !on);
  renderMore();
  if (call) {
    const { text: sum, few, title } = callText(call);
    $('callSum').textContent = sum;
    setTip($('call'), title);
    $('call').setAttribute('aria-label', title);
    $('call').classList.toggle('few', few);
  }

  if (plan) renderPlan();
  const free = !approval, idle = state === 'ready' && !shown && !transcript;
  const buttons = renderMeta() + Object.entries(tools).reduce((sum, [id, on]) => sum + (on ? { call: 41 + measure($('callSum').textContent, '600 12px'), more: moreWidth(), tasks: tasks ? 37 : 32, stop: state === 'asking' ? 36 : 78 }[id] || 32 : 0), 0);
  const cut = busy && !approval && all && measure(line.textContent, '600 15px') > snapWidth(width(true, buttons), innerWidth) - LENS - buttons - 12;
  if (cut) $('whole').textContent = line.textContent;
  const before = past.at(-1);
  if (before) $('lastWords').textContent = before.words.split('\n')[0];
  const blocks = {
    plan: !!plan && free && (hovering || now < planUntil),
    whole: cut && !(plan && (hovering || now < planUntil)),
    jobs: $('jobList').children.length > 0 && free && (hovering || now < jobsUntil),
    sky: !!sky && free,
    fresh: fresh && free,
    caption: shown && free,
    acts: renderActs(all) && shown && free,
    notes: notes.length > 0 && free,
    approval: !!approval,
    composer: typing,
    palette: typing && free && $('palette').children.length > 0,
    last: all && !typing && free && idle && !!before && Date.now() - before.at < 45 * 60e3,
    chips: all && !typing && free && idle && $('chips').children.length > 0,
  };
  const open = state !== 'off' && (all || Object.values(blocks).some(Boolean));
  blocks.foot = open && all && free && (typing || busy || !shown);
  if (approval) {
    const { kind, text: words, yes } = riskOf(approval.question, approval.risk), { ask, about } = splitQuestion(approval.question);
    if ($('question').textContent !== ask) $('question').textContent = ask;
    $('about').hidden = !about;
    $('about').textContent = about.replace(/[\\/]/g, '$&\u200b'); // a path breaks after a slash, not in the middle of a name
    $('yesWord').textContent = yes;
    $('approval').dataset.risk = kind;
    $('risk').innerHTML = svg(RISK[kind]);
    $('risk').append(words);
    const keys = $('combo').textContent;
    $('byKeys').hidden = typing || !keys;
    $('byKeys').replaceChildren(Object.assign(document.createElement('kbd'), { textContent: keys }), ' to type it');
  }
  renderTips();
  $('hint').textContent = typing ? 'or type yes or no, then Enter' : 'or just say yes or no';
  $('hint').hidden = !canHear({ voice, muted }) && !typing;
  text.placeholder = approval ? 'Yes or no?' : 'Ask me, or tell me what to do';

  clearTimeout(shutTimer);
  const apply = () => Object.entries(blocks).forEach(([id, on]) => ($(id).hidden = !on));
  if (open) apply();
  else shutTimer = setTimeout(apply, 260); // the words go once the glass has closed over them

  const w = snapWidth(width(open, buttons), innerWidth);
  line.classList.toggle('cut', live && measure(transcript, '600 15px') > w - LENS - buttons - 10);
  island.classList.toggle('open', open);
  island.style.setProperty('--w', `${w}px`);
  // Measure at the final width so that text does not rewrap while it opens.
  if (open) $('drawerIn').style.width = `${w}px`;
  size = { w, h: open ? Math.min($('drawerIn').offsetHeight, innerHeight - 100) : 0 };
  island.style.setProperty('--h', `${size.h}px`);
  if (open) for (const id of ['caption', 'palette', 'about', 'jobList']) if (!$(id).hidden) fade($(id));

  bob.setState(now < happyUntil && state === 'ready' ? mood : hearing ? 'hearing' : drawing ? 'drawing' : state === 'ready' && quiet && !typing ? 'muted' : near() ? 'muted' : state === 'soon' ? 'ready' : state);
  thread.set(state === 'off' || (quiet && state === 'ready' && !hearing) ? 'none' : hearing ? 'hearing' : drawing ? 'drawing' : ['watching', 'yielding', 'soon'].includes(state) ? 'ready' : state, { width: w - 58, plan: step ? plan : null });
  report();
}

// The window is bigger than the bar; tell the main process which part is real.
let size = { w: 76, h: 0 }, told = '';
function report() {
  const rect = barRect({ state, hovering, ...size, room: innerWidth });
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

/** It goes after a while, but not from under the eyes of somebody who is reading it. */
function leave(ms) {
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => {
    if (hovering || performance.now() < held) return leave(1200);
    hideCaption();
    render();
  }, ms);
}

/** Puts an answer that is complete into the bar. */
function lay(a) {
  reply = a;
  acts = a.acts;
  renderSky(a.card);
  caption.textContent = a.words;
  caption.classList.remove('streaming');
  caption.classList.toggle('error', a.kind === 'error');
  caption.scrollTop = 0;
  shown = true;
}

/** Is an answer up that they may still be reading? */
const reading = () => shown && ['done', 'ask'].includes(reply?.kind) && !BUSY.has(state) && (hovering || performance.now() < reply.until);

function showCaption({ kind, text: words, card, mood: feeling, acts: can, code, title = '', by = null }) {
  if (kind === 'acts') {
    // Something to do with the answer that was known only a moment later, such as taking it back
    if (!shown || !can?.length) return;
    acts = [...acts, ...can].slice(0, 4);
    if (reply) reply.acts = acts;
    return render();
  }
  if (kind === 'keep') {
    if (!shown || !past.includes(reply)) turnTo(past.length - 1);
    return void (shown && keep());
  }
  if (words && !card && reading() && (kind === 'say' || (kind === 'done' && (by || title)))) return addNote({ text: words, acts: can });
  clearTimeout(captionTimer);
  held = 0;
  wrong = kind === 'error' ? code : '';
  if (kind === 'error' && words) {
    const head = `${REST.error()}. `; // it stands above already
    words = words.replace(/'/g, '’').startsWith(head) ? words.slice(head.length) : words.replace(/^Something went wrong on my side\. (?=\S)/, '');
  }
  const now = performance.now(), streamed = caption.classList.contains('streaming');
  if (kind === 'stream') {
    caption.textContent = words;
    caption.classList.remove('error');
    caption.classList.add('streaming');
    acts = [];
    page = -1;
    reply = { kind, title: titleOf(asked), over: '', until: 0 };
    shown = !!words;
    caption.scrollTop = caption.scrollHeight;
  } else if (kind === 'clear' || !words) hideCaption();
  else {
    if (!(streamed && caption.textContent && words.startsWith(caption.textContent.slice(0, 20)))) {
      caption.classList.remove('streaming');
      if (caption.textContent !== words) {
        caption.hidden = true; // so that it comes in anew
        void caption.offsetWidth;
      }
    }
    const top = caption.scrollTop, work = since ? { ms: now - since, usd: spentUsd - paid, steps: plan?.steps.length } : ended && now - ended.at < 1500 ? ended : {};
    const own = kind !== 'say' && kind !== 'error';
    page = -1;
    lay({ kind, words, card, acts: Array.isArray(can) ? can.slice(0, 4) : [], title: title || (own && !by && asks < 2 ? titleOf(asked) : ''), over: own && !by && !title ? endText({ ...work, words }) : '', at: Date.now(), until: 0 });
    if (streamed) caption.scrollTop = top;
    if (own && past.at(-1)?.words !== words) past = [...past, reply].slice(-12);
    if (kind === 'done') {
      mood = feeling === 'wave' ? 'wave' : 'done';
      happyUntil = now + 1900;
      setTimeout(render, 1950);
    }
    if (kind !== 'ask') {
      const ms = lingerFor(words, { more: !!card || acts.length > 0, bad: kind === 'error' });
      reply.until = now + ms;
      leave(ms);
    } else reply.until = now + 60000;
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
  loud?.gain.setTargetAtTime(softer ? 0.28 : hearing ? 0.55 : 1, sound.currentTime, softer || hearing ? 0.02 : 0.08);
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
    setTimeout(() => !sources.size && talking === 'soft' && setTalking(''), 160 + 1000 * (sound.outputLatency || 0));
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

let windowsRate = 1; // 1.12 is his usual one
function speakWindows(words, more = false, rate = windowsRate) {
  windowsRate = rate;
  if (hearing) return void (waitingText = words); // it would drown out what you are saying
  waitingText = '';
  if (!more) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(words);
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(navigator.language.slice(0, 2)));
  u.voice = voices.find((v) => /natural|online/i.test(v.name)) || voices[0] || null;
  u.rate = 1.12 * rate;
  u.onstart = () => (setTalking('hard'), guard.begun());
  u.onend = () => !speechSynthesis.pending && setTalking('');
  u.onerror = (e) => (guard.failed(e.error), !speechSynthesis.pending && setTalking(''));
  guard.begins(words, more);
  speechSynthesis.speak(u);
}

bobApi.on('deaf', (why) => ((deaf = why), render()));
bobApi.on('voice', (v) => {
  if (v.op === 'audio') play(v.pcm);
  else if (v.op === 'silence') hush();
  else if (v.op === 'windows') speakWindows(v.text, v.more, v.rate);
});

// ---------------------------------------------------------------- events ---
bobApi.on('state', (s) => {
  const works = BUSY.has(s.state) && s.state !== 'soon';
  if (BUSY.has(s.state) !== BUSY.has(state)) least = 0;
  if (works !== !!since) {
    const now = performance.now();
    if (since) ended = { ms: now - since, usd: spentUsd - paid, steps: plan?.steps.length, at: now };
    since = stepAt = works ? now : 0;
    paid = spentUsd;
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
    approval = plan = spent = null;
    jobs = [];
    notes = [];
    asked = '';
    hideCaption();
    hush();
  } else if (BUSY.has(state) && !hearing) transcript = '';
  render();
});
bobApi.on('asked', (words) => {
  if (reply?.kind === 'ask' && asked) return; // what they say now answers him, and the matter is the same
  asked = String(words || '');
  asks = since ? asks + 1 : 1;
});
bobApi.on('doing', (d) => bob.setDoing(d)); // what he is busy with, for his face; see main/doing.js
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
  transcript = t.text;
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
  plan = p;
  if (jobs.length) renderJobs();
  render();
});
bobApi.on('jobs', ({ items = [] } = {}) => {
  const was = jobs.map((j) => j.id);
  jobs = items;
  if (jobs.length) renderJobs();
  // A job that joins the queue is shown for a moment, so that you know he heard you.
  if (jobs.length > 1 && jobs.some((j) => !was.includes(j.id))) {
    jobsUntil = performance.now() + 2800;
    setTimeout(render, 2850);
  }
  render();
});
bobApi.on('call', (c) => {
  call = c?.on ? c : null;
  render();
});
bobApi.on('pages', (names) => (pages = names || []));
bobApi.on('approval', (a) => {
  approval = a && { ...a, at: performance.now() };
  if (a) hideCaption();
  $('aloud').textContent = a ? `Is this okay? ${a.question}${typing ? ' Type yes or no, then press Enter.' : ''}` : ''; // for a screen reader, as the bar never takes the focus by itself
  render();
  // Who was typing types on, before and after it. The keys never land on an answer by themselves: the next space would press it.
  if (typing && !document.activeElement.offsetParent) text.focus();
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
function renderCost() {
  const { cost, saved } = costLine(spentUsd, spent);
  $('cost').textContent = cost;
  setTip($('cost'), saved ? `To save money: ${saved}` : '');
}
bobApi.on('cost', (usd) => {
  spentUsd = usd;
  renderCost();
});
bobApi.on('spent', (s) => {
  spent = addSpent(spent, s);
  renderCost();
});

// Brushing past the bar on the way to something else should not open it, nor a slip off its edge close it.
let hoverTimer;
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
  ({ typing, voice, muted } = m);
  $('keys').setAttribute('aria-pressed', typing);
  if (opened) {
    back = 0;
    if (listAll) text.value = '/';
    listAll = false;
    grow();
  }
  renderChips();
  renderPalette();
  render();
  if (typing) {
    text.focus();
    setTimeout(() => text.focus(), 60);
  } else document.activeElement.blur(); // or the next key would press the button that was used last
});
bobApi.on('settings', (s) => {
  applyTheme(s.accent, s.look);
  bob.accent = thread.accent = s.accent;
  $('combo').textContent = (s.shortcut || '').replace('Control', 'Ctrl').split('+').join(' ');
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
    if (text.value.trim()) $('hint').textContent = 'First answer yes or no, then send this';
    return;
  }
  if (begun < approval.at) {
    // Begun before the question came up, so it was meant for something else. Typed again, it counts.
    begun = 0;
    text.select();
  } else if (answer(said === 'yes', { keys: true })) {
    text.value = '';
    begun = 0;
  }
}

/** The box is as tall as what is in it, up to five lines. */
function grow() {
  text.style.height = 'auto';
  text.style.height = `${Math.max(48, Math.min(144, text.scrollHeight))}px`;
}

function submit(words) {
  recent = [words, ...recent.filter((r) => r !== words)].slice(0, 20);
  text.value = '';
  begun = 0;
  bobApi.send('island:submit', words);
  grow();
  renderPalette();
  render();
}
$('composer').onsubmit = (e) => {
  e.preventDefault();
  if (approval) answerTyped();
  else if (pick >= 0) choose(list[pick]);
  else if (text.value.trim().startsWith('/')) return; // a name that is not in the list
  else if (text.value.trim()) submit(text.value.trim());
};
text.oninput = () => {
  back = 0;
  if (!begun || text.value.length < 2) begun = text.value ? performance.now() : 0;
  grow();
  renderPalette();
  render();
};
addEventListener('keydown', (e) => {
  // A key that is held down says nothing new. It may have been down since before the question.
  if (e.repeat && (e.key === 'Enter' || (e.key === ' ' && document.activeElement !== text))) return e.preventDefault();
  // Words always go into the box: Enter after a typed yes must not press “Don’t”.
  if (approval && typing && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) text.focus();
  const inBox = document.activeElement === text, down = e.key === 'ArrowDown', many = text.value.includes('\n');
  if (inBox && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault(); // Shift+Enter begins a new line
    $('composer').onsubmit(e);
  } else if (approval && typing && ['ArrowLeft', 'ArrowRight'].includes(e.key) && (!inBox || !text.value)) {
    e.preventDefault(); // to the two answers and back, without a mouse
    $(e.key === 'ArrowLeft' ? 'yes' : 'no').focus();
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
  } else if (inBox && !approval && !back && list.length && (down || (e.key === 'ArrowUp' && pick >= 0))) {
    e.preventDefault();
    pick = down ? Math.min(list.length - 1, pick + 1) : pick - 1;
    mark();
  } else if (inBox && !many && ['ArrowUp', 'ArrowDown'].includes(e.key) && (back || !text.value)) {
    // Up brings back what you wrote before.
    e.preventDefault();
    back = Math.max(0, Math.min(recent.length, back + (e.key === 'ArrowUp' ? 1 : -1)));
    text.value = back ? recent[back - 1] : '';
    begun = 0;
    grow();
    renderPalette();
    render();
  }
});
// Another screen, or another scale: everything is drawn anew, so that it is sharp there.
addEventListener('resize', () => {
  bob.wake();
  thread.wake();
  render();
});

$('more').onclick = $('watch').onclick = () => bobApi.send('island:home', 'crew');
let listAll = false; // the list of all he can do was asked for, and it comes up with the text box
$('all').onclick = () => {
  listAll = true;
  bobApi.send('island:keys');
};
$('last').onclick = () => turnTo(past.length - 1);
startTips();
ears.changed = render;
shuffleIdeas();
renderChips();
render();
document.fonts.ready.then(() => (renderChips(), render())); // the bar is as wide as its words, so it needs the real letters
bobApi.send('island:ready');
