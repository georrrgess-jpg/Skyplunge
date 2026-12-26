// Clicks always reach the app. The source stays in its own window even when
// peeking at it. Hiding one translated line reveals the actual pixels below.
const api = window.bobApi;
const layer = document.getElementById('lines'), detail = document.getElementById('detail');
const measure = document.createElement('canvas').getContext('2d');
let boxes = [], shown, frame, pointer;
const px = (n) => n + 'px';

function point(at) {
  pointer = at;
  const over = at && boxes.find((b) => at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h);
  if (over === shown) return;
  if (shown) shown.el.style.opacity = '';
  detail.hidden = true;
  shown = over;
  if (!over) return;
  over.el.style.opacity = '0';
  if (!over.small) return;
  // Very long words have to fit a small space. Offer full size as well,
  // clear of the original, without needing a click or a focusable tooltip.
  detail.textContent = over.el.textContent;
  detail.hidden = false;
  const left = Math.min(innerWidth - detail.offsetWidth - 4, Math.max(4, over.x));
  const top = over.y + over.h + 6, above = over.y - detail.offsetHeight - 6;
  detail.style.left = px(left);
  if (top + detail.offsetHeight < innerHeight) detail.style.top = px(top);
  else if (above > 0) detail.style.top = px(above);
  else detail.hidden = true;
}

function draw(next) {
  frame = next;
  boxes = [];
  shown = null;
  detail.hidden = true;
  detail.textContent = '';
  layer.replaceChildren();
  if (!frame) return;
  const sx = innerWidth / frame.w, sy = innerHeight / frame.h;
  const fragment = document.createDocumentFragment();
  for (const row of frame.rows) {
    const el = document.createElement('div'), text = document.createElement('span');
    text.textContent = row.label;
    el.dir = 'auto';
    const x = row.x * sx - 1, y = row.y * sy - 1, w = row.w * sx + 2, h = row.h * sy + 2;
    const size = Math.min(row.size * sy, h * 1.08);
    measure.font = row.weight + ' ' + size + 'px "Segoe UI", sans-serif';
    const width = measure.measureText(row.label).width;
    const fit = Math.min(1, w / Math.max(1, width));
    Object.assign(el.style, {
      left: px(x), top: px(y), width: px(w), height: px(h),
      backgroundColor: row.bg, color: row.fg, fontWeight: String(row.weight), fontSize: px(size),
    });
    if (fit < 1) text.style.transform = 'scaleX(' + fit + ')';
    el.append(text);
    fragment.append(el);
    boxes.push({ x, y, w, h, el, small: fit < 0.74 || size < 11 });
  }
  layer.append(fragment);
  point(pointer);
}
window.addEventListener('mousemove', (event) => point({ x: event.clientX, y: event.clientY }));
document.addEventListener('mouseleave', () => point(null));
window.addEventListener('resize', () => draw(frame));
api.on('translation:frame', draw);
api.send('translation:sheet');
