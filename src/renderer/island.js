import { Bob } from './bob.js';
import { applyTheme } from './themes.js';

const $ = (id) => document.getElementById(id);
const island = $('island'), line = $('line'), caption = $('caption');
const bob = new Bob($('bob'), { size: 66 });
const bars = [...$('wave').children];

let state = 'off', detail = '', hearing = false, muted = false, typing = false;
let transcript = '', approval = null, hovering = false, voice = true, happyUntil = 0, captionTimer;
let plan = null, planOpenUntil = 0, mood = 'done', sky = null;
const BAR = 66;

const REST = {
  ready: () => (muted ? 'Mic off' : voice ? 'I’m listening' : 'Ready when you are'),
  thinking: () => detail || 'On it',
  yielding: () => 'Go ahead, I’ll wait',
  asking: () => 'Quick check',
  error: () => 'Something went wrong',
};
const IDEAS = ['What’s the weather?', 'What’s on my screen?', 'Draw me a cat', 'Open YouTube', 'Take a screenshot', 'Tell me a joke', 'What can you do?'];
const BUSY = new Set(['thinking', 'acting', 'yielding', 'watching', 'asking']);

function setLine(text, { quiet = false, live = false } = {}) {
  if (line.textContent === text) return;
  const wasLive = line.classList.contains('live');
  line.className = 'line' + (quiet ? ' quiet' : '') + (live ? ' live' : '');
  // While someone is talking, keep the newest words in view.
  if (live) line.innerHTML = '<bdi></bdi>';
  (live ? line.firstChild : line).textContent = text;
  if (!(live && wasLive)) {
    void line.offsetWidth;
    line.classList.add('swap');
  }
}

function width() {
  if (state === 'off') return 84;
  if (approval || typing || sky || (!caption.hidden && caption.textContent.length > 60)) return 490;
  if (!caption.hidden || BUSY.has(state) || transcript || hovering) return 430;
  return 356;
}

function renderPlan() {
  const list = plan?.steps || [];
  $('track').classList.toggle('on', !!plan);
  if ($('track').children.length !== list.length) {
    $('track').replaceChildren(...list.map(() => document.createElement('i')));
    $('plan').replaceChildren(...list.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
  }
  for (const box of [$('track'), $('plan')]) [...box.children].forEach((el, i) => (el.className = i + 1 < plan.at ? 'done' : i + 1 === plan.at ? 'now' : ''));
  $('plan').hidden = !plan || !!approval || !(hovering || performance.now() < planOpenUntil);
}

const RAIN = [18, 34, 50, 64];
function renderSky(c) {
  sky = c?.type === 'weather' ? c : null;
  $('sky').hidden = !sky;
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

/** @param fitting ideas for the program in front, if there are any */
function newIdeas(fitting) {
  const from = Math.floor(Math.random() * IDEAS.length);
  $('chips').replaceChildren(...[0, 1, 2].map((i) => {
    const b = document.createElement('button');
    b.textContent = fitting?.[i] || IDEAS[(from + i) % IDEAS.length];
    b.onclick = () => bobApi.send('island:submit', b.textContent);
    return b;
  }));
}
newIdeas();

function render() {
  island.dataset.state = state;
  island.classList.toggle('hearing', hearing);
  island.classList.toggle('muted', muted || !voice);
  island.classList.toggle('busy', BUSY.has(state));

  if (transcript && (hearing || state === 'ready')) setLine(transcript, { live: true });
  else if (plan && ['acting', 'thinking'].includes(state)) setLine(plan.steps[plan.at - 1]);
  else if (state === 'acting' || state === 'watching') setLine(detail || 'Working');
  else setLine((REST[state] || REST.ready)(), { quiet: state === 'ready' });

  $('over').hidden = !plan || !['acting', 'thinking'].includes(state);
  if (plan) $('over').textContent = `Step ${plan.at} of ${plan.steps.length}${state === 'acting' && detail ? `  ·  ${detail}` : ''}`;
  renderPlan();
  $('sky').hidden = !sky || !!approval;

  $('approval').hidden = !approval;
  if (approval) $('question').textContent = approval.question;
  $('composer').hidden = !typing || !!approval;
  $('foot').hidden = !(hovering || typing) || !!approval;
  $('chips').hidden = !(hovering || typing) || !!approval || state !== 'ready' || !caption.hidden || !!transcript;

  const open = state !== 'off' && (approval || typing || hovering || !caption.hidden || !$('plan').hidden);
  island.style.setProperty('--w', `${width()}px`);
  // Measure at the final width so that text does not rewrap mid-animation.
  $('drawerIn').style.width = `${width()}px`;
  $('drawer').style.height = open ? `${$('drawerIn').offsetHeight}px` : '0px';

  bob.setState(performance.now() < happyUntil && state === 'ready' ? mood : hearing ? 'hearing' : state);
  requestAnimationFrame(report);
}

// The window is bigger than the island; tell the main process which part is real.
function report() {
  const r = island.getBoundingClientRect();
  const w = width();
  const h = BAR + (plan ? 12 : 0) + ($('drawer').style.height ? parseFloat($('drawer').style.height) : 0);
  bobApi.send('island:rect', { x: (innerWidth - w) / 2, y: Math.max(0, state === 'off' ? r.y : 10), width: w, height: state === 'off' ? r.bottom : h });
}
island.addEventListener('transitionend', report);

function showCaption({ kind, text, card, mood: feeling }) {
  clearTimeout(captionTimer);
  const streamed = caption.classList.contains('streaming');
  if (kind !== 'stream') renderSky(card);
  if (kind === 'stream') {
    caption.textContent = text;
    caption.classList.remove('error');
    caption.classList.add('streaming');
    caption.hidden = !text;
    caption.scrollTop = caption.scrollHeight;
  } else if (kind === 'clear' || !text) caption.hidden = true;
  else {
    if (!(streamed && caption.textContent && text.startsWith(caption.textContent.slice(0, 20)))) {
      caption.classList.remove('streaming');
      caption.hidden = true;
      void caption.offsetWidth;
    }
    caption.textContent = text;
    caption.classList.toggle('error', kind === 'error');
    caption.hidden = false;
    if (kind === 'done') {
      mood = feeling === 'wave' ? 'wave' : 'done';
      happyUntil = performance.now() + 1900;
      setTimeout(render, 1950);
    }
    if (kind !== 'ask') {
      const linger = Math.max(card ? 9000 : 3800, Math.min(22000, text.length * 95));
      const hide = () => {
        if (hovering) return void (captionTimer = setTimeout(hide, 1200)); // still reading
        caption.hidden = true;
        caption.classList.remove('streaming');
        renderSky(null);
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
let sound = null, playhead = 0, sources = new Set(), talking = '', loud = null, waitingText = '';

function setTalking(kind) {
  if (talking === kind) return;
  talking = kind;
  bob.speaking = !!kind;
  bobApi.send('island:speaking', kind);
}

function play(pcm) {
  if (!sound) {
    sound = new AudioContext({ sampleRate: 24000, latencyHint: 'interactive' });
    loud = sound.createGain();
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

function speakWindows(text, more = false) {
  if (hearing) return void (waitingText = text); // it would drown out what you are saying
  waitingText = '';
  if (!more) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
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

bobApi.on('state', (s) => {
  state = s.state;
  detail = s.detail;
  if (state === 'off') {
    typing = false;
    transcript = '';
    hearing = false;
    approval = null;
    caption.hidden = true;
    plan = null;
    renderSky(null);
    hush();
  } else if (BUSY.has(state) && !hearing) transcript = '';
  render();
});
bobApi.on('hearing', (on) => {
  hearing = on;
  if (on) transcript = '';
  else if (waitingText) speakWindows(waitingText);
  if (loud) loud.gain.value = on ? 0.55 : 1;
  render();
});
bobApi.on('transcript', (t) => {
  transcript = t.text;
  render();
});
bobApi.on('caption', showCaption);
bobApi.on('ideas', newIdeas);
bobApi.on('plan', (p) => {
  if (p && !plan) {
    // Show the whole list for a moment, then only the strip under the bar.
    planOpenUntil = performance.now() + 3200;
    setTimeout(render, 3250);
  }
  plan = p;
  render();
});
bobApi.on('approval', (a) => {
  approval = a && { ...a, at: performance.now() };
  if (a) {
    caption.hidden = true;
    renderSky(null);
  }
  render();
});
bobApi.on('level', (l) => {
  bob.level = l;
  bars.forEach((b, i) => {
    const wobble = 0.55 + 0.45 * Math.sin(performance.now() / 85 + i * 1.7);
    b.style.transform = `scaleY(${Math.min(1, 0.12 + l * [0.6, 0.9, 1.2, 1.45, 1.15, 0.85, 0.6][i] * wobble)})`;
  });
});
bobApi.on('look', ({ x, y }) => bob.lookAt(x, y));
bobApi.on('cost', (usd) => ($('cost').textContent = usd < 0.01 ? 'Under 1¢ this session' : `$${usd.toFixed(2)} this session`));
bobApi.on('hover', (on) => {
  if (hovering === on) return;
  hovering = on;
  render();
});
bobApi.on('mode', (m) => {
  typing = m.typing;
  voice = m.voice;
  muted = m.muted;
  render();
  if (typing) setTimeout(() => $('text').focus(), 60);
});
bobApi.on('settings', (s) => {
  applyTheme(s.accent);
  bob.accent = s.accent;
});

$('face').onclick = () => bobApi.send('island:face');
$('mic').onclick = () => bobApi.send('island:mic');
$('keys').onclick = () => bobApi.send('island:keys');
$('stop').onclick = () => bobApi.send('island:stop');
$('close').onclick = () => bobApi.send('island:end');
$('settings').onclick = () => bobApi.send('island:settings');
const answer = (yes) => {
  // The second half of a double-click must not answer the next question.
  if (approval && performance.now() - approval.at > 350) bobApi.send('island:answer', { id: approval.id, yes });
};
$('yes').onclick = () => answer(true);
$('no').onclick = () => answer(false);
$('composer').onsubmit = (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  $('text').value = '';
  bobApi.send('island:submit', text);
};
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    bobApi.send('island:keys');
  } else if (e.key === 'Escape' && $('text').value) $('text').value = '';
});

render();
bobApi.send('island:ready');
