const line = document.getElementById('line'), text = document.getElementById('words');
let current;
window.bobApi.on('signs:complete', (offer) => {
  current = offer?.id;
  line.hidden = !offer;
  text.textContent = offer?.words || '';
  if (!offer) return;
  text.style.fontSize = offer.font + 'px';
  // Measure before the window is shown so that a stale frame never flashes.
  line.getBoundingClientRect();
  if (current === offer.id) window.bobApi.send('signs:painted', offer.id);
});
window.bobApi.send('signs:prepared');
