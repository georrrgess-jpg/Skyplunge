// The paper on which somebody draws a signature, with the mouse, a pen or a finger. Only the lines leave it, not a picture.
export function pad(ui, { ask, photo, done }) {
  const { h, button } = ui, canvas = h('canvas', { class: 'pd-canvas', role: 'img', 'aria-label': 'Draw your signature here with the mouse, a pen or a finger' }), hint = h('p', { class: 'pd-hint', 'aria-hidden': 'true' }, 'Sign here');
  const strokes = [], wrong = h('p', { class: 'dk-wrong', role: 'alert' }), keep = button('Keep it', store, 'main'), again = button('Start over', () => { strokes.length = 0; draw(); });
  let shutIt, now = null;
  const pen = () => getComputedStyle(canvas).color;
  function draw() {
    const w = canvas.clientWidth, t = canvas.clientHeight, k = devicePixelRatio, c = canvas.getContext('2d');
    if (canvas.width !== Math.round(w * k)) (canvas.width = Math.round(w * k)), (canvas.height = Math.round(t * k));
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, w, t);
    c.strokeStyle = c.fillStyle = pen();
    c.lineCap = c.lineJoin = 'round';
    for (const s of strokes) {
      if (s.length === 1) { c.beginPath(); c.arc(s[0][0], s[0][1], 2.6, 0, 7); c.fill(); }
      for (let i = 1; i < s.length; i++) { c.lineWidth = 2.4 + 3.4 * (s[i][2] ?? 0.5); c.beginPath(); c.moveTo(s[i - 1][0], s[i - 1][1]); c.lineTo(s[i][0], s[i][1]); c.stroke(); }
    }
    hint.hidden = strokes.length > 0;
    keep.disabled = again.disabled = !strokes.length;
  }
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pointerType === 'mouse' ? 0.5 : e.pressure || 0.5]; };
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); now = e.pointerId; strokes.push([at(e)]); draw(); });
  canvas.addEventListener('pointermove', (e) => { if (now !== e.pointerId) return; strokes.at(-1).push(...(e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]).map(at)); draw(); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => (now = null));
  async function store() {
    try { const s = await ask('keep', { strokes }); shutIt(); done(s); } catch (e) { wrong.textContent = e.message; }
  }
  shutIt = ui.dialog({ title: 'Draw your signature', text: 'It stays encrypted on this PC. I ask before I put it on a document.', wide: true, body: [h('div', { class: 'pd-pad' }, canvas, hint), wrong],
    acts: (close) => ui.acts({ quiet: button('Use a photo', () => { close(); photo(); }, 'quiet'), other: again, main: keep }) });
  requestAnimationFrame(draw);
}
