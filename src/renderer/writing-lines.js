// Draws the lines at the places the main process has asked the program for. Nothing here can be clicked.
const CLOUD = ['grammar', 'missing', 'tone', 'promise'];
window.bobApi.on('signs:lines', (d) => {
  document.body.replaceChildren(...(d?.marks || []).flatMap((m) => m.rects.map(([x, y, w, h]) => {
    const el = document.createElement('i'), gap = m.kind === 'gap';
    el.className = gap ? 'gap' : 'line';
    if (!gap) {
      el.classList.toggle('serious', !!m.serious);
      el.classList.toggle('cloud', CLOUD.includes(m.kind));
      el.classList.toggle('open', !!m.open);
    }
    // A comma or a bracket is too narrow for a line that one should see.
    const wide = gap ? w + 4 : Math.max(w, 8);
    Object.assign(el.style, { left: `${x - (wide - w) / 2}px`, width: `${wide}px`, top: `${gap ? y - 1 : y + h - 2}px`, height: gap ? `${h + 2}px` : '2px' });
    return el;
  })));
});
// Over the button that sends, while something serious is open: this one takes the click, and main/proof/send.js passes it on.
window.bobApi.on('signs:guard', () => {
  document.body.className = 'guard';
  document.body.onclick = () => window.bobApi.send('signs:guardclick');
});
window.bobApi.send('signs:linesready');
