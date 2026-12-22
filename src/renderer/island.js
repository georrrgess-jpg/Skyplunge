import { Bob } from './bob.js';

const $ = (id) => document.getElementById(id);
const island = $('island'), line = $('line'), caption = $('caption');
const bob = new Bob($('bob'), { size: 50 });
const bars = [...$('wave').children];

let state = 'off', detail = '', hearing = false, muted = false, typing = false;
let transcript = '', approval = null, hovering = false, voice = true, happyUntil = 0, captionTimer;

const REST = {
  ready: () => (muted ? 'Mic off' : voice ? 'I’m listening' : 'Ready when you are'),
  thinking: () => 'On it',
  yielding: () => 'Go ahead, I’ll wait',
  asking: () => 'Quick check',
  error: () => 'Something went wrong',
};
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
  if (state === 'off') return 74;
  if (approval || typing || (!caption.hidden && caption.textContent.length > 60)) return 470;
  if (!caption.hidden || BUSY.has(state) || transcript) return 420;
  return 330;
}

function render() {
  island.dataset.state = state;
  island.classList.toggle('hearing', hearing);
  island.classList.toggle('muted', muted || !voice);
  island.classList.toggle('busy', BUSY.has(state));

  if (transcript && (hearing || state === 'ready')) setLine(transcript, { live: true });
  else if (state === 'acting' || state === 'watching') setLine(detail || 'Working');
  else setLine((REST[state] || REST.ready)(), { quiet: state === 'ready' });

  $('approval').hidden = !approval;
  if (approval) $('question').textContent = approval.question;
  $('composer').hidden = !typing || !!approval;
  $('foot').hidden = !(hovering || typing) || !!approval;

  const open = state !== 'off' && (approval || typing || hovering || !caption.hidden);
  island.style.setProperty('--w', `${width()}px`);
  // Measure at the final width so that text does not rewrap mid-animation.
  $('drawerIn').style.width = `${width()}px`;
  $('drawer').style.height = open ? `${$('drawerIn').offsetHeight}px` : '0px';

  bob.setState(performance.now() < happyUntil && state === 'ready' ? 'done' : hearing ? 'hearing' : state);
  requestAnimationFrame(report);
}

// The window is bigger than the island; tell the main process which part is real.
function report() {
  const r = island.getBoundingClientRect();
  const w = width();
  const h = 58 + ($('drawer').style.height ? parseFloat($('drawer').style.height) : 0);
  bobApi.send('island:rect', { x: (innerWidth - w) / 2, y: Math.max(0, state === 'off' ? r.y : 10), width: w, height: state === 'off' ? r.bottom : h });
}
island.addEventListener('transitionend', report);

function showCaption(kind, text) {
  clearTimeout(captionTimer);
  if (kind === 'clear' || !text) caption.hidden = true;
  else {
    caption.hidden = true;
    void caption.offsetWidth;
    caption.textContent = text;
    caption.classList.toggle('error', kind === 'error');
    caption.hidden = false;
    if (kind === 'done') {
      happyUntil = performance.now() + 1700;
      setTimeout(render, 1750);
    }
    if (kind !== 'ask') {
      const linger = Math.max(3800, Math.min(22000, text.length * 95));
      const hide = () => {
        if (hovering) return void (captionTimer = setTimeout(hide, 1200)); // still reading
        caption.hidden = true;
        render();
      };
      captionTimer = setTimeout(hide, kind === 'error' ? linger + 6000 : linger);
    }
  }
  render();
}

function speak(text) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(navigator.language.slice(0, 2)));
  u.voice = voices.find((v) => /natural|online/i.test(v.name)) || voices[0] || null;
  u.rate = 1.12;
  const talking = (on) => {
    bob.speaking = on;
    bobApi.send('island:speaking', on);
  };
  u.onstart = () => talking(true);
  u.onend = u.onerror = () => talking(false);
  speechSynthesis.speak(u);
}

bobApi.on('state', (s) => {
  state = s.state;
  detail = s.detail;
  if (state === 'off') {
    typing = false;
    transcript = '';
    hearing = false;
    approval = null;
    caption.hidden = true;
    speechSynthesis.cancel();
  } else if (BUSY.has(state) && !hearing) transcript = '';
  render();
});
bobApi.on('hearing', (on) => {
  hearing = on;
  if (on) {
    transcript = '';
    speechSynthesis.cancel();
  }
  render();
});
bobApi.on('transcript', (t) => {
  transcript = t.text;
  render();
});
bobApi.on('caption', (c) => {
  showCaption(c.kind, c.text);
  if (c.speak) speak(c.text);
});
bobApi.on('approval', (a) => {
  approval = a && { ...a, at: performance.now() };
  if (a) caption.hidden = true;
  render();
});
bobApi.on('level', (l) => {
  bob.level = l;
  bars.forEach((b, i) => {
    const wobble = 0.55 + 0.45 * Math.sin(performance.now() / 85 + i * 1.7);
    b.style.transform = `scaleY(${Math.min(1, 0.14 + l * [0.7, 1.1, 1.4, 1.05, 0.75][i] * wobble)})`;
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
  document.documentElement.style.setProperty('--bob', s.accent);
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
