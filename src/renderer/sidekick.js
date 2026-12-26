// The separate window displays only the chosen level, never the rest of the answer.
const at = (id) => document.getElementById(id);
window.sidekick.receive(({ game, level, text }) => {
  at('game').textContent = game;
  at('level').textContent = level;
  at('words').textContent = text;
  const next = { nudge: 'Say “hint” for a little more', hint: 'Say “answer” for the solution' }[level];
  at('next').textContent = next ? next + ' · No new picture' : '';
  at('next').hidden = !next;
  at('clue').hidden = false;
});
