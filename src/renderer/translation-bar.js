// Actual spend in the preceding minute. No extrapolation from one frame.
const api = window.bobApi;
const follow = document.getElementById('follow'), stop = document.getElementById('stop');
const info = document.getElementById('info'), statusLine = document.getElementById('status');
let active = false;
const price = (usd) => usd > 0 && usd < 0.0001 ? '<$0.0001' : '$' + usd.toFixed(4);
api.on('translation:status', ({ language, following, status, stage, usd }) => {
  active = following;
  follow.disabled = false;
  follow.textContent = active ? 'Pause' : 'Keep going';
  follow.setAttribute('aria-pressed', String(active));
  follow.title = active ? 'Pause translation' : 'Translate new text as this window changes';
  statusLine.textContent = stage || status || language;
  statusLine.title = statusLine.textContent;
  info.textContent = active ? 'Live · ' + price(usd) + '/min' : stage ? 'Text only · OpenAI' : 'Point for original';
  info.title = active ? 'OpenAI charges for this window over the last minute, in US dollars' : 'Drag here to move the controls';
  document.body.classList.toggle('reading', !!stage);
  document.body.classList.toggle('live', active);
});
follow.addEventListener('click', () => api.send('translation:follow', !active));
stop.addEventListener('click', () => api.send('translation:stop'));
api.send('translation:ready');
