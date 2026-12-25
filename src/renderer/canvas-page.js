// Runs a board that was saved as a web page: the same pictures and buttons as on
// Bob's board, but silent, at the pace of someone reading. Loads nothing.
const data = JSON.parse(document.getElementById('data').textContent);
const stage = document.getElementById('stage'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const view = new window.SceneView(), motion = new window.Motion(), values = {};
stage.append(view.svg);
const drawing = window.drawing, lines = (data.source || '').split('\n'), head = lines.shift() || '';
const story = drawing && data.talks ? new drawing.story.Story(head.replace(/^explain\s*/, '')) : null;
if (story) lines.forEach((l) => story.add(l.replace(/^\| ?/, '')));

/** The scene as it is with the handles where they are now. */
function sceneOf(i) {
  if (!drawing || !Object.keys(values).length) return data.pages[i].scene;
  const o = { dark: data.dark, accent: data.accent, values };
  return story ? story.frame(i, o).scene : drawing.index.render(head.replace(/^diagram\s*/, ''), lines.map((l) => l.replace(/^\| ?/, '')), o).scene;
}

let at = 0, playing = !calm.matches, over = false, started = 0, was = 0, timer = null;
const lengthOf = (t) => Math.max(2600, t.length * 58 + 700);
const player = data.talks ? new window.Player({ root: document.getElementById('talk'), act, light: (ids) => view.light(ids, calm.matches), reach: (letter) => view.reach(letter), calm: () => calm.matches }) : null;

function draw(live = false) {
  const scene = sceneOf(at);
  if (/^#[0-9a-f]{6}$/i.test(scene.paper || '')) stage.style.background = scene.paper;
  view.show(scene, { calm: calm.matches, live, cues: playing && !live ? data.pages[at].cues : null });
  if (!live) scene.motion?.length && !calm.matches ? motion.play(view, scene.motion, { loop: !!scene.loop, after: 900 }) : motion.stop();
}
function tell() {
  if (!player) return;
  const p = data.pages[at], ms = lengthOf(p.text);
  player.show({ i: at, n: data.pages.length, titles: data.pages.map((x) => x.title), text: p.text, terms: p.terms, marks: p.marks, ms, at: over ? ms : playing ? Date.now() - started : was, playing, over, live: false });
  clearTimeout(timer);
  if (playing) timer = setTimeout(() => (at + 1 < data.pages.length ? go(at + 1) : ((over = true), (playing = false), tell())), ms - (Date.now() - started) + 320);
}
function go(i) {
  at = Math.max(0, Math.min(data.pages.length - 1, i));
  over = false;
  was = 0;
  started = Date.now();
  draw();
  tell();
}
function act(name, i) {
  if (name === 'pause') (was = Date.now() - started), (playing = false), tell();
  else if (name === 'play') (started = Date.now() - was), (playing = true), tell();
  else if (name === 'again') (playing = true), go(over ? 0 : at);
  else if (name === 'back') go(at - 1);
  else if (name === 'next') go(at + 1);
  else if (name === 'go') go(i);
}

stage.addEventListener('pointerdown', (e) => {
  const id = e.target.closest('[data-knob]')?.dataset.id;
  if (!id || !drawing) return;
  if (playing && data.talks) act('pause');
  stage.setPointerCapture(e.pointerId);
  const move = (m) => {
    const { knob, x, k = 1 } = view.items.get(id).spec, c = view.svg.getScreenCTM(), part = Math.max(0, Math.min(1, ((m.clientX - c.e) / c.a - x) / k / knob.w));
    values[knob.name] = Math.min(knob.max, Number((Math.round((part * (knob.max - knob.min)) / knob.step) * knob.step + knob.min).toFixed(6)));
    draw(true);
  };
  move(e);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('lostpointercapture', () => stage.removeEventListener('pointermove', move), { once: true });
});
addEventListener('keydown', (e) => {
  if (!player || e.target.closest?.('button')) return;
  if (e.key === ' ') e.preventDefault(), player.press();
  if (e.key === 'ArrowRight') act('next');
  if (e.key === 'ArrowLeft') act('back');
});
if (document.fonts) document.fonts.load('600 16px Onest').finally(() => go(0));
else go(0);
