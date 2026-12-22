import { Bob } from './bob.js';
import { Thread } from './thread.js';
import { applyTheme } from './themes.js';
import { snapWidth, barRect, costLine, addSpent, faceLabel, canHear, typedAnswer, suggest, behind, isDrawing } from './bar.js';
import { ears, showEars, restLine } from './wake-bar.js';

const $ = (id) => document.getElementById(id);
const island = $('island'), line = $('line'), caption = $('caption'), text = $('text');
const bob = new Bob($('bob'), { size: 84, body: 0.69 });
const thread = new Thread($('thread'));

let state = 'off', detail = '', hearing = false, muted = false, typing = false, voice = true, hovering = false;
let transcript = '', approval = null, plan = null, planUntil = 0, jobs = [], jobsUntil = 0, sky = null;
let shown = false, captionTimer; // is there an answer to read?
let mood = 'done', happyUntil = 0, tasks = 0, spentUsd = 0, spent = null;
let fitting = [], recent = [], back = 0, begun = 0; // when the words in the text box were begun

const REST = {
  off: restLine,
  ready: () => (muted ? 'Mic off' : voice ? 'I’m listening' : 'Ready when you are'),
  thinking: () => detail || 'On it',
  yielding: () => 'Go ahead, I’ll wait',
  asking: () => (approval ? 'Is this okay?' : 'Over to you'),
  error: () => 'Something went wrong',
};
const IDEAS = ['What’s the weather?', 'What’s on my screen?', 'Draw me a cat', 'Open YouTube', 'Take a screenshot', 'Tell me a joke', 'What can you do?', 'Turn up the volume', 'Summarize this page'];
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
  if (approval || typing || sky || (shown && caption.textContent.length > 70)) return 500;
  if (open) return 476;
  const words = Math.max(measure(line.textContent, '600 15px'), $('over').hidden ? 0 : measure($('over').textContent, '500 11.5px'));
  const want = Math.max(BUSY.has(state) ? 172 : 0, Math.min(476, LENS + words + tools + 18));
  least = BUSY.has(state) || transcript ? Math.max(least, want) : 0;
  return Math.max(want, least);
}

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

function renderPlan() {
  if (!plan) return;
  const list = $('plan');
  if (list.children.length !== plan.steps.length || [...list.children].some((li, i) => li.textContent !== plan.steps[i])) {
    list.replaceChildren(...plan.steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
  }
  [...list.children].forEach((li, i) => {
    li.className = i + 1 < plan.at ? 'done' : i + 1 === plan.at ? 'now' : '';
    if (i + 1 === plan.at) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
}

const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
const SAYS = { running: 'Working on it', waiting: 'Up next', background: 'In the background', done: 'Done', failed: 'Didn’t work' };
function renderJobs() {
  const next = jobs.find((j) => j.state === 'waiting');
  $('jobs').replaceChildren(...jobs.slice(0, 6).map((j) => {
    const li = document.createElement('li');
    const known = j.state in SAYS ? j.state : 'waiting';
    li.className = known;
    const lamp = Object.assign(document.createElement('i'), { className: 'lamp' });
    const words = document.createElement('span');
    words.append(Object.assign(document.createElement('b'), { textContent: j.title }));
    if (known !== 'done' || j.detail) words.append(Object.assign(document.createElement('small'), { textContent: j.detail || (known === 'waiting' && next && j !== next ? 'Then' : SAYS[known]) }));
    li.append(lamp, words);
    if (known !== 'done' && known !== 'failed') {
      const x = Object.assign(document.createElement('button'), { className: 'icon-btn', innerHTML: CROSS, title: 'Drop this' });
      x.setAttribute('aria-label', `Drop “${j.title}”`);
      x.onclick = () => bobApi.send('island:dropjob', j.id);
      li.append(x);
    }
    return li;
  }));
}

const RAIN = [18, 34, 50, 64];
function renderSky(c) {
  sky = c?.type === 'weather' ? c : null;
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
  const list = suggest(typing ? text.value : '', { recent, fitting, ideas, max: typing && text.value ? 5 : 4 }).filter(fits); // one row of them, whatever their length
  const box = $('chips');
  if (list.join('\n') === [...box.children].map((b) => b.textContent).join('\n')) return;
  box.replaceChildren(...list.map((words) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = words;
    b.onclick = () => submit(words);
    return b;
  }));
}

/** Other ideas each time, so that hovering now and then teaches something. */
function shuffleIdeas() {
  const from = Math.floor(Math.random() * IDEAS.length);
  ideas = [...IDEAS.slice(from), ...IDEAS.slice(0, from)];
}

// --------------------------------------------------------------- picture ---
let shutTimer;
function render() {
  const now = performance.now();
  const drawing = isDrawing(state, detail), busy = BUSY.has(state), quiet = !canHear({ voice, muted });
  island.dataset.state = state;
  showEars(document.querySelector('.slab'), state === 'off' && !hovering);
  island.classList.toggle('near', near());
  island.classList.toggle('hearing', hearing);
  island.classList.toggle('muted', quiet && !busy);
  island.classList.toggle('deaf', quiet);
  island.classList.toggle('lit', hearing || busy || now < happyUntil);

  const live = !!transcript && (hearing || state === 'ready');
  if (live) setLine(transcript, { live: true });
  else if (plan && ['acting', 'thinking', 'drawing'].includes(state)) setLine(plan.steps[plan.at - 1]);
  else if (['acting', 'watching', 'drawing', 'soon'].includes(state)) setLine(detail || 'Working');
  else setLine((REST[state] || REST.ready)(), { quiet: state === 'ready' });
  line.classList.toggle('dim', shown && state === 'ready' && !live); // the answer is what to read now

  const step = plan && ['acting', 'thinking', 'drawing'].includes(state);
  $('over').hidden = !step;
  if (step) $('over').replaceChildren(Object.assign(document.createElement('b'), { textContent: `Step ${plan.at} of ${plan.steps.length}` }), state !== 'thinking' && detail ? `  ·  ${detail}` : '');
  $('combo').hidden = state !== 'off' || !$('combo').textContent;
  $('face').setAttribute('aria-label', faceLabel(state));

  // Only what matters now is on the bar itself; coming near brings out the rest.
  const all = state !== 'off' && (hovering || typing);
  const tools = { more: !all && behind(jobs) > 0, tasks: all || tasks > 0, keys: all, mic: all || quiet, close: all && !busy, stop: busy };
  for (const [id, on] of Object.entries(tools)) $(id).classList.toggle('gone', !on);
  $('more').textContent = `+${behind(jobs)}`;

  if (plan) renderPlan();
  const free = !approval, idle = state === 'ready' && !shown && !transcript;
  const blocks = {
    plan: !!plan && free && (hovering || now < planUntil),
    jobs: jobs.length > 0 && free && (hovering || now < jobsUntil),
    sky: !!sky && free,
    caption: shown && free,
    approval: !!approval,
    composer: typing,
    chips: all && free && idle && $('chips').children.length > 0,
  };
  const open = state !== 'off' && (all || Object.values(blocks).some(Boolean));
  blocks.foot = open && all && free;
  if (approval) $('question').textContent = approval.question;
  $('hint').textContent = typing ? 'or type yes or no, then Enter' : 'or just say yes or no';
  $('hint').hidden = !canHear({ voice, muted }) && !typing;
  text.placeholder = approval ? 'Yes or no?' : 'Ask me, or tell me what to do';

  clearTimeout(shutTimer);
  const apply = () => Object.entries(blocks).forEach(([id, on]) => ($(id).hidden = !on));
  if (open) apply();
  else shutTimer = setTimeout(apply, 260); // the words go once the glass has closed over them

  const buttons = Object.entries(tools).reduce((sum, [id, on]) => sum + (on ? { more: 40, tasks: tasks ? 37 : 32 }[id] || 32 : 0), 0);
  const w = snapWidth(width(open, buttons), innerWidth);
  line.classList.toggle('cut', live && measure(transcript, '600 15px') > w - LENS - buttons - 10);
  island.classList.toggle('open', open);
  island.style.setProperty('--w', `${w}px`);
  // Measure at the final width so that text does not rewrap while it opens.
  if (open) $('drawerIn').style.width = `${w}px`;
  size = { w, h: open ? Math.min($('drawerIn').offsetHeight, innerHeight - 100) : 0 };
  island.style.setProperty('--h', `${size.h}px`);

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
  caption.classList.remove('streaming');
  sky = null;
}

function showCaption({ kind, text: words, card, mood: feeling }) {
  clearTimeout(captionTimer);
  const streamed = caption.classList.contains('streaming');
  if (kind !== 'stream' && words) renderSky(card);
  if (kind === 'stream') {
    caption.textContent = words;
    caption.classList.remove('error');
    caption.classList.add('streaming');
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
    caption.textContent = words;
    caption.classList.toggle('error', kind === 'error');
    if (!streamed) caption.scrollTop = 0;
    shown = true;
    if (kind === 'done') {
      mood = feeling === 'wave' ? 'wave' : 'done';
      happyUntil = performance.now() + 1900;
      setTimeout(render, 1950);
    }
    if (kind !== 'ask') {
      const linger = Math.max(card ? 9000 : 3800, Math.min(22000, words.length * 95));
      const hide = () => {
        if (hovering) return void (captionTimer = setTimeout(hide, 1200)); // still reading
        hideCaption();
        render();
      };
      captionTimer = setTimeout(hide, kind === 'error' ? linger + 6000 : linger);
    }
  }
  render();
}

// ----------------------------------------------------------------- voice ---
// Bob's natural voice arrives as raw sound in small pieces and starts playing
// with the first one. Chromium cancels it from the microphone, so you can
// talk over him. The Windows voice can't be cancelled, so he stops listening
// for as long as that one speaks.
let sound = null, playhead = 0, sources = new Set(), talking = '', loud = null, waitingText = '', ear = null, wave = null;

function setTalking(kind) {
  if (talking === kind) return;
  talking = kind;
  bob.voice = null;
  bob.speaking = !!kind;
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

function play(pcm) {
  if (!sound) {
    sound = new AudioContext({ sampleRate: 24000, latencyHint: 'interactive' });
    loud = sound.createGain();
    ear = sound.createAnalyser();
    ear.fftSize = 512;
    wave = new Float32Array(ear.fftSize);
    loud.connect(ear);
    loud.connect(sound.destination);
  }
  const bytes = new Uint8Array(pcm);
  const samples = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  if (!samples.length) return;
  const buffer = sound.createBuffer(1, samples.length, 24000);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] / 32768;
  loud.gain.value = hearing ? 0.55 : 1; // softer while you are still talking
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

function speakWindows(words, more = false) {
  if (hearing) return void (waitingText = words); // it would drown out what you are saying
  waitingText = '';
  if (!more) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(words);
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(navigator.language.slice(0, 2)));
  u.voice = voices.find((v) => /natural|online/i.test(v.name)) || voices[0] || null;
  u.rate = 1.12;
  u.onstart = () => setTalking('hard');
  u.onend = u.onerror = () => !speechSynthesis.pending && setTalking('');
  speechSynthesis.speak(u);
}

bobApi.on('voice', (v) => {
  if (v.op === 'audio') play(v.pcm);
  else if (v.op === 'silence') hush();
  else if (v.op === 'windows') speakWindows(v.text, v.more);
});

// ---------------------------------------------------------------- events ---
bobApi.on('state', (s) => {
  if (BUSY.has(s.state) !== BUSY.has(state)) least = 0;
  state = s.state;
  detail = s.detail || '';
  if (state === 'off') {
    typing = hearing = false;
    transcript = '';
    approval = plan = spent = null;
    jobs = [];
    hideCaption();
    hush();
  } else if (BUSY.has(state) && !hearing) transcript = '';
  render();
});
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
  if (loud) loud.gain.value = on ? 0.55 : 1;
  render();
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
  render();
});
bobApi.on('plan', (p) => {
  if (p && !plan) {
    // Show the whole list for a moment, then only the thread under the words.
    planUntil = performance.now() + 3200;
    setTimeout(render, 3250);
  }
  plan = p;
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
  $('cost').replaceChildren(cost, ...(saved ? [Object.assign(document.createElement('em'), { textContent: saved })] : []));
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
  $('mic').title = muted || !voice ? 'Unmute' : 'Mute';
  $('mic').setAttribute('aria-label', muted || !voice ? 'Unmute microphone' : 'Mute microphone');
  $('keys').setAttribute('aria-pressed', typing);
  if (opened) back = 0;
  renderChips();
  render();
  if (typing) {
    text.focus();
    setTimeout(() => text.focus(), 60);
  } else document.activeElement.blur(); // or the next key would press the button that was used last
});
bobApi.on('settings', (s) => {
  applyTheme(s.accent);
  bob.accent = thread.accent = s.accent;
  $('combo').textContent = (s.shortcut || '').replace('Control', 'Ctrl').split('+').join(' ');
  render();
});

// ----------------------------------------------------------------- hands ---
// At rest that is anywhere: above him, at the very edge of the screen, is where a hurried hand ends up.
document.onclick = (e) => {
  if (state === 'off') bobApi.send('island:face');
  else if ($('face').contains(e.target)) bob.poke();
};
for (const [id, channel] of [['mic', 'mic'], ['keys', 'keys'], ['stop', 'stop'], ['close', 'end'], ['tasks', 'tasks'], ['settings', 'settings']]) $(id).onclick = () => bobApi.send(`island:${channel}`);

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

function submit(words) {
  recent = [words, ...recent.filter((r) => r !== words)].slice(0, 20);
  text.value = '';
  begun = 0;
  bobApi.send('island:submit', words);
}
$('composer').onsubmit = (e) => {
  e.preventDefault();
  if (approval) answerTyped();
  else if (text.value.trim()) submit(text.value.trim());
};
text.oninput = () => {
  back = 0;
  if (!begun || text.value.length < 2) begun = text.value ? performance.now() : 0;
  renderChips();
  render();
};
addEventListener('keydown', (e) => {
  // A key that is held down says nothing new. It may have been down since before the question.
  if (e.repeat && (e.key === 'Enter' || (e.key === ' ' && document.activeElement !== text))) return e.preventDefault();
  // Words always go into the box: Enter after a typed yes must not press “Don’t”.
  if (approval && typing && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) text.focus();
  const chips = [...$('chips').children], at = chips.indexOf(document.activeElement);
  if (e.ctrlKey && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    bobApi.send('island:keys');
  } else if (e.key === 'Escape' && typing) {
    // First empty the box, then put it away.
    if (at >= 0) return text.focus();
    if (!text.value) return bobApi.send('island:keys');
    text.value = '';
    text.oninput();
  } else if (at >= 0 && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    const next = at + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
    (chips[next] || text).focus();
  } else if (document.activeElement === text && e.key === 'ArrowDown' && !back && chips.length && !$('chips').hidden) {
    e.preventDefault();
    chips[0].focus();
  } else if (document.activeElement === text && ['ArrowUp', 'ArrowDown'].includes(e.key) && (back || !text.value)) {
    // Up brings back what you wrote before.
    e.preventDefault();
    back = Math.max(0, Math.min(recent.length, back + (e.key === 'ArrowUp' ? 1 : -1)));
    text.value = back ? recent[back - 1] : '';
    begun = 0;
  }
});
// Another screen, or another scale: everything is drawn anew, so that it is sharp there.
addEventListener('resize', () => {
  bob.wake();
  thread.wake();
  render();
});

ears.changed = render;
shuffleIdeas();
renderChips();
render();
document.fonts.ready.then(() => (renderChips(), render())); // the bar is as wide as its words, so it needs the real letters
bobApi.send('island:ready');
