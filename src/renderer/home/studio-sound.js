// The small player of the page "Studio": the whole sound as a drawing, with play, a place to press anywhere in it, and the
// time. The bytes come from the main process and are only decoded here, so that no address of a file is ever needed.

const PLAY = ['M8.5 6l9 6-9 6z'], PAUSE = ['M9 6.5v11', 'M15 6.5v11'];
const BARS = 180;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** How loud each piece of it is, from 0 to 1, the loudest being 1. */
export function shape(buffer, bars = BARS) {
  const parts = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), step = Math.max(1, Math.floor(buffer.length / bars));
  const out = Array.from({ length: Math.min(bars, buffer.length) }, (_, i) => {
    let sum = 0, n = 0;
    for (const data of parts) for (let k = i * step; k < (i + 1) * step && k < data.length; k += Math.max(1, step >> 8)) (sum += data[k] ** 2), n++;
    return Math.sqrt(sum / Math.max(1, n));
  });
  const top = Math.max(...out, 1e-4);
  return out.map((v) => v / top);
}

/** @param bytes () => a promise of the bytes  @returns { el, stop } */
export function player(ui, { title, bytes, wrong }) {
  const { h, icon } = ui;
  const wave = h('canvas', { 'aria-hidden': 'true' }), time = h('span', { class: 'st-time' }, '0:00'), key = h('button', { class: 'st-play', 'aria-label': `Play ${title}` }, icon(...PLAY));
  const slide = h('div', { class: 'st-wave', role: 'slider', tabindex: '0', 'aria-label': 'Place in the sound', 'aria-valuemin': '0', 'aria-valuemax': '0', 'aria-valuenow': '0' }, wave);
  const el = h('div', { class: 'st-player' }, key, slide, time);
  let audio = null, buffer = null, bars = [], node = null, from = 0, at = 0, going = false, over = false, asking = null;

  const now = () => (going ? Math.min(buffer.duration, at + audio.currentTime - from) : at);
  function draw() {
    const w = slide.clientWidth, hh = slide.clientHeight, sharp = devicePixelRatio || 1;
    if (!w || over) return;
    if (wave.width !== Math.round(w * sharp)) (wave.width = Math.round(w * sharp)), (wave.height = Math.round(hh * sharp));
    const g = wave.getContext('2d'), style = getComputedStyle(slide), done = buffer ? now() / buffer.duration : 0, n = Math.min(bars.length || BARS, Math.floor(w / 4));
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, w, hh);
    for (let i = 0; i < n; i++) {
      const loud = bars.length ? bars[Math.floor((i / n) * bars.length)] : 0.06, tall = Math.max(2, loud * (hh - 6));
      g.fillStyle = i / n < done ? style.getPropertyValue('--area') : style.getPropertyValue('--dust');
      g.globalAlpha = i / n < done ? 1 : 0.45;
      g.beginPath();
      g.roundRect((i * w) / n, (hh - tall) / 2, Math.max(1.5, w / n - 1.8), tall, 1);
      g.fill();
    }
    time.textContent = buffer ? `${clock(now())} / ${clock(buffer.duration)}` : '';
    slide.setAttribute('aria-valuenow', String(Math.round(now())));
    if (buffer) slide.setAttribute('aria-valuetext', `${clock(now())} of ${clock(buffer.duration)}`);
  }
  function tick() {
    if (!going || over) return;
    draw();
    requestAnimationFrame(tick);
  }
  function load() {
    return (asking ||= (async () => {
      const data = await bytes();
      if (over) return;
      audio ||= new AudioContext();
      buffer = await audio.decodeAudioData(data instanceof ArrayBuffer ? data.slice(0) : Uint8Array.from(data).buffer);
      bars = shape(buffer);
      slide.setAttribute('aria-valuemax', String(Math.round(buffer.duration)));
      draw();
    })().catch((e) => {
      asking = null;
      el.replaceChildren(ui.note(e?.name === 'EncodingError' ? 'I can’t play this kind of sound here. Open it in your player.' : e.message || 'I couldn’t read the sound.', 'bad'));
      wrong?.(e);
    }));
  }
  function hush() {
    if (!going) return;
    at = now();
    going = false;
    node.onended = null;
    node.stop();
    show();
  }
  const show = () => (key.replaceChildren(icon(...(going ? PAUSE : PLAY))), key.setAttribute('aria-label', `${going ? 'Pause' : 'Play'} ${title}`), draw());
  async function play(where = at) {
    await load();
    if (!buffer || over) return;
    await audio.resume();
    if (going) (node.onended = null), node.stop();
    at = where >= buffer.duration - 0.05 ? 0 : Math.max(0, where);
    node = audio.createBufferSource();
    node.buffer = buffer;
    node.connect(audio.destination);
    node.onended = () => ((going = false), (at = 0), show());
    from = audio.currentTime;
    going = true;
    node.start(0, at);
    show();
    tick();
  }
  const to = (s) => (buffer ? going ? play(s) : ((at = Math.max(0, Math.min(buffer.duration, s))), draw()) : load());
  key.addEventListener('click', () => (going ? hush() : play()));
  slide.addEventListener('pointerdown', async (e) => {
    const r = slide.getBoundingClientRect(), part = (e.clientX - r.left) / r.width;
    await load();
    if (buffer) play(part * buffer.duration);
  });
  slide.addEventListener('keydown', (e) => {
    const s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (e.key === ' ' || e.key === 'Enter') return e.preventDefault(), going ? hush() : play();
    if (!buffer || (s === undefined && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    to(e.key === 'Home' ? 0 : e.key === 'End' ? buffer.duration - 0.1 : now() + s);
  });
  const watch = new ResizeObserver(draw);
  watch.observe(slide);
  load();
  return { el, stop() { hush(); over = true; watch.disconnect(); audio?.close?.().catch(() => {}); } };
}
