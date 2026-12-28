// Camera never has a live view. Only a frozen, re-encoded picture can leave this page, and only from Send.
import { ICONS } from '../icons.js';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const START_TIMEOUT = 9000;
const NO_CAMERA = {
  NotAllowedError: 'Camera access was blocked. Check camera privacy in Windows Settings or import a photo.',
  NotFoundError: 'I couldn’t find a webcam. Plug one in or import a photo.',
  NotReadableError: 'The webcam is busy. Close other camera apps or import a photo.',
  OverconstrainedError: 'That camera is unavailable. Refresh the list, choose another camera or import a photo.',
};

/** A cancelled permission prompt may still resolve. Stop that stream too, without reading a frame. */
export function takeOne(signal, devices = navigator.mediaDevices, Camera = globalThis.ImageCapture, timeout = START_TIMEOUT, { deviceId, ready } = {}) {
  return new Promise((resolve, reject) => {
    let stream, done = false;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    function finish(error, frame) {
      if (done) return frame?.close();
      done = true;
      stop();
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (error) reject(error);
      else resolve(frame);
    }
    const cancel = () => finish(signal.reason);
    const timer = setTimeout(() => finish(new Error('The webcam took too long to start. Try again or import a photo.')), timeout);
    if (signal.aborted) return cancel();
    signal.addEventListener('abort', cancel, { once: true });
    async function grab() {
      if (!devices?.getUserMedia || !Camera) throw new Error('I can’t open a webcam here. Import a photo instead.');
      const video = { width: { ideal: 1920 }, height: { ideal: 1080 } };
      if (deviceId) video.deviceId = { exact: deviceId };
      stream = await devices.getUserMedia({ audio: false, video });
      if (done) return stop();
      const track = stream.getVideoTracks()[0];
      const actual = track.getSettings?.().deviceId;
      if (deviceId && actual && actual !== deviceId) throw new Error(NO_CAMERA.OverconstrainedError);
      // Some systems reveal names only during a permitted capture. Do not
      // wait for enumeration or keep the camera on for it.
      ready?.();
      const frame = await new Camera(track).grabFrame();
      finish(null, frame);
    }
    grab().catch((e) => finish(e));
  });
}

/** Keep rotation, discard metadata and any other frames. The preview and the request use the very same JPEG. */
export function photoOf(frame) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1920 / Math.max(frame.width, frame.height));
  canvas.width = Math.max(1, Math.round(frame.width * scale));
  canvas.height = Math.max(1, Math.round(frame.height * scale));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
  const photo = canvas.toDataURL('image/jpeg', 0.9);
  if (!photo.startsWith('data:image/jpeg;') || photo.length > 6e6) throw new Error('Try a smaller photo.');
  return photo;
}

// Points follow the photo, labels stay legible when the window changes size. Prefer a clear place near each point.
export function layout(points, width, height, sizes) {
  const tips = points.map((p) => ({ x: p.x * width / 1000, y: p.y * height / 1000 }));
  const used = [];
  const fit = (v, max) => Math.max(0, Math.min(v, max));
  for (const [i, { x, y }] of tips.entries()) {
    const { w, h } = sizes[i];
    let best, cost = Infinity;
    for (const gap of [24, 60, 96]) for (const side of [-1, 1]) for (const up of [-1, 1]) {
      const l = fit(x + (side < 0 ? -w - gap : gap), width - w);
      const t = fit(y + (up < 0 ? -h - gap : gap), height - h);
      const dx = l + w / 2 - x, dy = t + h / 2 - y;
      const over = used.filter((b) => l < b.l + b.w + 4 && l + w + 4 > b.l && t < b.t + b.h + 4 && t + h + 4 > b.t);
      const covers = tips.filter((p) => p.x > l - 10 && p.x < l + w + 10 && p.y > t - 10 && p.y < t + h + 10);
      const score = over.length * 20000 + covers.length * 10000 + Math.hypot(dx, dy);
      if (score < cost) best = { x, y, l, t, w, h, dx, dy }, cost = score;
    }
    used.push(best);
  }
  return used;
}

export async function mount(el, { call, on, ui }) {
  const { h, button, icon, acts, head } = ui;
  const id = await call('here');
  let work, photo = '', sent = '', points = [], away = false;
  const note = h('p', { class: 'note camera-status', role: 'status' });
  let cameras = [], selected = '', listing = 0, checked = false, missing = false;
  const defaultCamera = () => h('option', { value: '' }, 'System default');
  const source = h('select', { class: 'input', id: 'camera-source', 'aria-describedby': 'camera-help' }, defaultCamera());
  const find = button('Find cameras', (e) => e.isTrusted && !work && refresh());
  const help = h('p', { class: 'note', id: 'camera-help', role: 'status' }, 'Choose a webcam or a phone set up as a camera in Windows.');
  const sources = h('div', { class: 'camera-source' }, h('label', { for: 'camera-source' }, 'Camera'), source, find, help);
  const file = h('input', { type: 'file', accept: ACCEPT.join(','), hidden: true, 'aria-label': 'Choose a photo' });
  const take = button('Take photo', (e) => e.isTrusted && prepare(), 'flow');
  const pick = button('Import photo', () => file.click());
  const cancel = button('Cancel', () => reset(), 'quiet');
  const image = h('img', { alt: 'Frozen photo for your question', draggable: 'false' });
  const marks = h('div', { class: 'camera-marks', 'aria-hidden': 'true' });
  const picture = h('div', { class: 'camera-picture' }, image, marks);
  const hint = h('div', { class: 'camera-start' }, icon(...ICONS.camera), h('b', {}, 'Hold it up, then take one photo'),
    h('p', {}, 'The camera switches off as soon as I get the shot. You can also import a photo from your phone or PC.'),
    h('small', {}, 'JPG, PNG, WebP or AVIF · Up to 25 MB'));
  const stage = h('div', { class: 'camera-stage' }, hint, picture);
  const answer = h('div', { class: 'camera-answer', tabindex: '-1' });
  const question = h('textarea', { class: 'input', rows: 2, maxlength: 1200, autocomplete: 'off', spellcheck: 'false', placeholder: 'Where did I go wrong on the second line?', id: 'photo-question' });
  const send = button('Send', (e) => e.isTrusted && submit(), 'main');
  const form = h('div', { class: 'camera-question' },
    h('label', { for: 'photo-question' }, 'What would you like to know?'), question,
    h('p', { class: 'note' }, 'You can also say “Camera question” followed by your question.'),
    h('p', { class: 'note' }, 'Send shares this photo and your question with OpenAI using your key. Check for private details first.'),
    acts({ main: send }));
  const tools = acts({ away: cancel, other: pick, main: take });
  el.append(head('Pictures', 'Ask about homework, a circuit, a receipt or an error. I’ll point out the details on your photo.'),
    h('div', { class: 'card camera-card' }, sources, stage, note, file, tools, answer, form));

  // Device IDs stay in this page's memory. The select holds only positions.
  // Never request a second stream to discover devices or silently fall back
  // to the default if a phone disconnects.
  async function refresh() {
    if (away || document.hidden) return;
    const mine = ++listing;
    let devices;
    try {
      devices = await navigator.mediaDevices?.enumerateDevices?.();
    } catch {}
    if (away || document.hidden || mine !== listing) return;
    const inputs = new Map();
    for (const d of devices || []) {
      if (d.kind !== 'videoinput' || !d.deviceId || inputs.has(d.deviceId)) continue;
      inputs.set(d.deviceId, d.label?.trim() || `Camera ${inputs.size + 1}`);
    }
    if (!inputs.size) {
      help.textContent = cameras.length ? 'The camera list is unavailable. I kept your selection.'
        : 'Windows may show more cameras after the first photo. You can also import a photo.';
      return;
    }
    missing = !!selected && !inputs.has(selected);
    if (missing) inputs.set(selected, 'Selected camera unavailable');
    cameras = [...inputs.keys()];
    const labels = [...inputs.values()];
    source.replaceChildren(defaultCamera(), ...labels.map((label, i) =>
      h('option', { value: String(i), disabled: missing && cameras[i] === selected }, labels.indexOf(label) === i ? label : `${label} (${i + 1})`)));
    source.value = selected ? String(cameras.indexOf(selected)) : '';
    find.textContent = 'Refresh list';
    help.textContent = missing ? 'That camera disconnected. Reconnect it and refresh the list, or choose another camera.'
      : 'Choose a camera for your next photo. Connected phones appear here when Windows lists them as webcams.';
    update();
  }
  source.addEventListener('change', () => {
    selected = source.value === '' ? '' : cameras[Number(source.value)];
    missing = false;
    help.textContent = photo ? 'Press Retake to replace the current photo with one from this camera.' : 'Press Take photo when you’re ready.';
    update();
  });

  function update() {
    take.textContent = photo ? 'Retake' : 'Take photo';
    take.classList.toggle('flow', !photo);
    take.disabled = !!work || missing;
    pick.disabled = question.disabled = source.disabled = find.disabled = !!work;
    cancel.hidden = !work && !photo;
    picture.hidden = form.hidden = !photo;
    hint.hidden = !!photo;
    send.disabled = !!work || !photo || !question.value.trim() || sent === question.value.trim();
    answer.hidden = !answer.childElementCount;
  }

  function draw() {
    const width = image.clientWidth, height = image.clientHeight;
    if (!points.length || !width || !height || marks.hidden) return;
    const labels = [...marks.querySelectorAll('b')];
    const boxes = layout(points, width, height, labels.map((b) => ({ w: b.offsetWidth, h: b.offsetHeight })));
    boxes.forEach(({ x, y, l, t, dx, dy }, i) => {
      const line = marks.children[i];
      Object.assign(line.style, { left: x + 'px', top: y + 'px', width: Math.hypot(dx, dy) + 'px', transform: 'rotate(' + Math.atan2(dy, dx) + 'rad)' });
      Object.assign(labels[i].style, { left: l + 'px', top: t + 'px' });
    });
  }
  const resize = new ResizeObserver(draw);
  resize.observe(image);

  function explain(result) {
    points = result.points;
    const list = h('ol', {});
    marks.hidden = false;
    marks.replaceChildren(...points.map(() => h('i', {})));
    for (const [i, p] of points.entries()) {
      marks.append(h('b', {}, (i + 1) + ' · ' + p.label));
      list.append(h('li', {}, h('b', {}, p.label), p.why && ' ' + p.why));
    }
    const toggle = button('Hide labels', () => {
      marks.hidden = !marks.hidden;
      toggle.textContent = marks.hidden ? 'Show labels' : 'Hide labels';
      draw();
    });
    const read = button('Read aloud', () => call('read', { id, answer: result.answer }).catch((e) => ui.toast(e.message)));
    answer.replaceChildren(h('h2', { class: 'h2' }, 'My answer'), h('p', {}, result.answer), list, acts({ other: points.length ? toggle : null, main: read }));
  }

  function clear() {
    listing++;
    work?.abort();
    work = null;
    photo = sent = '';
    points = [];
    image.removeAttribute('src');
    marks.replaceChildren();
    answer.replaceChildren();
    note.textContent = '';
    file.value = '';
  }
  function reset() {
    clear();
    question.value = '';
    call('cancel', id).catch(() => {});
    update();
    take.focus();
  }

  async function prepare(source) {
    if (work || away || document.hidden) return;
    clear();
    const mine = work = new AbortController();
    update();
    note.textContent = source ? 'Opening the photo on this PC…' : 'Hold still. Taking one photo…';
    let frame;
    try {
      if (source) {
        await call('cancel', id);
        if (work !== mine) return;
        if (!ACCEPT.includes(source.type) || !source.size || source.size > 25e6) throw new Error('Choose a JPG, PNG, WebP or AVIF photo up to 25 MB.');
        frame = await createImageBitmap(source);
      } else {
        await call('arm', id);
        if (work !== mine) return;
        const ready = () => {
          if (checked) return;
          checked = true;
          refresh();
        };
        try { frame = await takeOne(mine.signal, navigator.mediaDevices, globalThis.ImageCapture, START_TIMEOUT, { deviceId: selected, ready }); }
        finally { if (work === mine) call('off', id).catch(() => {}); }
      }
      if (work !== mine) return;
      const jpeg = photoOf(frame);
      image.src = jpeg;
      await image.decode();
      if (work !== mine) return;
      await call('preview', id);
      if (work !== mine) return;
      photo = jpeg;
      note.textContent = 'Only on this PC. Leaving Pictures clears this photo.';
    } catch (e) {
      if (work !== mine) return;
      image.removeAttribute('src');
      note.textContent = NO_CAMERA[e.name] || (e.name === 'Error' ? e.message : source ? 'I couldn’t open that image. Choose a different photo.' : 'I couldn’t take the photo. Try again or import one.');
    } finally {
      frame?.close();
      if (work === mine) {
        work = null;
        update();
        if (photo) question.focus({ preventScroll: true });
      }
    }
  }

  async function submit() {
    if (away || work || send.disabled || !photo || document.hidden) return;
    const mine = work = new AbortController(), words = question.value.trim();
    note.textContent = 'Asking OpenAI about this photo… Cancel clears it here but can’t recall a sent photo.';
    update();
    try {
      const result = await call('send', { id, photo, question: words });
      if (work !== mine || !result) return;
      sent = words;
      explain(result);
      note.textContent = 'Sent to OpenAI. Leaving Pictures clears the photo and answer here.';
    } catch (e) {
      if (work === mine) note.textContent = e.message;
    } finally {
      if (work === mine) {
        work = null;
        update();
        draw();
        if (sent === words) answer.focus({ preventScroll: true }), picture.scrollIntoView({ block: 'start' });
      }
    }
  }

  question.addEventListener('input', update);
  file.addEventListener('change', () => { if (file.files[0]) prepare(file.files[0]); });
  on((event) => {
    if (event.cancel) reset();
    else if (event.question && photo && !work) question.value = event.question, question.focus(), update();
  });
  const hidden = () => { if (document.hidden && work && !photo) reset(); };
  function leave() {
    if (away) return;
    away = true;
    cameras = [];
    selected = '';
    source.replaceChildren(defaultCamera());
    clear();
    question.value = '';
    resize.disconnect();
    document.removeEventListener('visibilitychange', hidden);
    window.removeEventListener('pagehide', leave);
    call('leave', id).catch(() => {});
  }
  document.addEventListener('visibilitychange', hidden);
  window.addEventListener('pagehide', leave);
  update();
  return leave;
}
