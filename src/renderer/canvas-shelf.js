// The shelf: boards of before, to open again or to throw away. Titles come from
// what Bob drew, so they are set as text; the small pictures are drawn as images,
// in which nothing can run.
const make = (tag, set = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), set);
  n.append(...kids);
  return n;
};
const NS = 'http://www.w3.org/2000/svg';
function cross() {
  const svg = document.createElementNS(NS, 'svg'), p = svg.appendChild(document.createElementNS(NS, 'path'));
  svg.setAttribute('viewBox', '0 0 24 24');
  p.setAttribute('d', 'm6 6 12 12M18 6 6 18');
  return svg;
}

/** "Today, 14:05", "Yesterday", "3 March" */
export function when(at, now = Date.now()) {
  const d = new Date(at), days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  if (days < 1) return `Today, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return days === 1 ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'long', ...(days > 300 ? { year: 'numeric' } : {}) });
}

/** @param font the typeface in base64, as a picture cannot use that of the page  @param list [{ id, title, at, svg }]  @param act(name, id) 'open', 'forget' or 'clear' */
export function openShelf(root, { list, font }, act) {
  const face = `<style>@font-face{font-family:Onest;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}</style>`;
  const urls = [];
  const clear = make('button', { type: 'button', textContent: 'Forget all', hidden: !list.length });
  let sure = null;
  clear.addEventListener('click', () => {
    if (sure) return act('clear');
    clear.textContent = 'Forget all of them?';
    sure = setTimeout(() => ((sure = null), (clear.textContent = 'Forget all')), 4000);
  });
  const items = list.map((b) => {
    const img = new Image(), url = URL.createObjectURL(new Blob([b.svg.replaceAll('Nunito', 'Onest').replace(/(<svg\b[^>]*>)/, `$1${face}`)], { type: 'image/svg+xml' }));
    urls.push(url);
    img.src = url;
    img.alt = '';
    img.draggable = false;
    const open = make('button', { type: 'button', className: 'old', title: b.title }, img, make('span', { textContent: b.title }), make('small', { textContent: `${when(b.at)}${b.step ? `. Go on at step ${b.step.i + 1} of ${b.step.n}` : ''}` }));
    const drop = make('button', { type: 'button', className: 'drop', title: 'Forget this one' }, cross());
    drop.setAttribute('aria-label', `Forget ${b.title}`);
    open.addEventListener('click', () => act('open', b.id));
    drop.addEventListener('click', () => act('forget', b.id));
    return make('li', {}, open, drop);
  });
  root.replaceChildren(
    make('header', {}, make('h2', { textContent: 'Your boards' }), clear),
    list.length ? make('ul', {}, ...items) : make('p', { className: 'none', textContent: 'Nothing here yet. What Bob draws for you will be kept here.' }),
    make('p', { textContent: 'The last 40 are kept on this PC and nowhere else.' }),
  );
  root.hidden = false;
  setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 10000);
}
