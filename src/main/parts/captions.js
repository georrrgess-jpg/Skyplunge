'use strict';
// Captions: what he says, word for word while he says it, and what was heard, in a strip of its own like the live captions of
// Windows. Which, how large, where and how they look stands in the settings; see ../ease.js. What was said in the last hour
// can be read in the same strip. It is kept in memory only, and gone when he is closed.
const HOUR_MS = 3600e3, MOST = 400, BYTES_PER_MS = 48;
const REACH = 72; // from the edge of the screen: above the taskbar, and below his bar at the top

module.exports = (ctx) => {
  const { talk, speaker, settings, screen, eyes, makeWindow, send, listen, FLOATING, onSettings, onQuit, clipboard } = ctx;
  let win = null, ready = false, queue = [], open = false, moved = null, next = 1, tall = 0, place = '';
  const said = []; // { id, who: 'bob' | 'you', text, at }
  const choice = () => settings.get('captions') || 'off';
  const on = () => choice() !== 'off';

  /** Where it stands: in the middle, at the bottom or the top of the screen they work on, as wide as is good to read. */
  function bounds() {
    const { workArea: a } = eyes.current(), size = settings.get('captionSize'), lines = settings.get('captionLines');
    const width = Math.min(a.width - 48, Math.max(520, Math.round(size * 34)));
    const height = Math.min(a.height - 40, open ? Math.max(360, size * 14) : Math.max(tall, Math.round(size * 1.4 * lines + 68)));
    const x = Math.round(a.x + (a.width - width) / 2), y = settings.get('captionPlace') === 'top' ? a.y + REACH : a.y + a.height - height - 28;
    if (!moved) return { x, y, width, height };
    // Where they have dragged it, as far as that is on the screen; it grows upwards when it stands low.
    const up = moved.y + moved.height > a.y + a.height / 2;
    return { width, height, x: Math.max(a.x, Math.min(a.x + a.width - width, moved.x)), y: Math.max(a.y, Math.min(a.y + a.height - height, up ? moved.y + moved.height - height : moved.y)) };
  }
  function make() {
    if (win && !win.isDestroyed()) return;
    ready = false;
    win = makeWindow('captions', { ...FLOATING, movable: true, ...bounds(), title: 'Bob captions' });
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.setContentProtection(!settings.get('seen'));
    win.once?.('closed', () => (win = null));
  }
  const mine = () => (win && !win.isDestroyed() ? win : null);
  function tell(what, data) {
    if (!on()) return;
    make();
    ready ? send(win, `captions:${what}`, data) : queue.push([what, data]);
  }
  listen(mine, 'captions:ready', () => {
    ready = true;
    look();
    queue.splice(0).forEach(([what, data]) => send(win, `captions:${what}`, data));
  });
  listen(mine, 'captions:show', (yes) => {
    if (!mine()) return;
    if (yes === false) return win.hide();
    win.setBounds(bounds());
    win.showInactive();
  });
  listen(mine, 'captions:tall', (h) => { // long words or the list need more room than was reckoned
    if (!(h > 40 && h < 2000) || open) return;
    tall = Math.round(h);
    win.setBounds(bounds());
  });
  listen(mine, 'captions:past', (yes) => {
    open = yes === true;
    if (open) send(win, 'captions:list', past());
    win.setBounds(bounds());
  });
  // F6 leads here too: Tab goes round the buttons, the arrows from sentence to sentence, Alt and the arrows move the strip.
  ctx.reach?.add({
    name: 'the captions', level: 1, win: mine, shown: () => on() && !!mine()?.isVisible?.(),
    move: (x, y) => { const b = win.getBounds(); moved = { ...b, x: b.x + x, y: b.y + y }; win.setBounds(bounds()); },
  });
  listen(mine, 'captions:copy', (id) => {
    const some = Number.isInteger(id) ? past().slice(id, id + 1) : past();
    if (some.length) clipboard?.writeText?.(some.length === 1 ? some[0].text : some.map((s) => `${s.who === 'you' ? 'You' : 'Bob'}: ${s.text}`).join('\n'));
  });
  listen(mine, 'captions:moved', () => (moved = win.getBounds()));
  listen(mine, 'captions:close', () => talk.emit('prefer', { captions: 'off' }));
  const look = () => mine() && send(win, 'captions:look', { accent: settings.view().accent, look: settings.view().look, size: settings.get('captionSize'), wears: settings.get('captionLook'), lines: settings.get('captionLines') });

  const past = () => said.filter((s) => Date.now() - s.at < HOUR_MS);
  function keep(who, text, id = next++) {
    const s = said.find((x) => x.id === id);
    if (s) s.text = text;
    else said.push({ id, who, text, at: Date.now() });
    while (said.length > MOST || (said[0] && Date.now() - said[0].at > HOUR_MS)) said.shift();
    return id;
  }

  // --- what he says ------------------------------------------------------------------
  // `line` is a sentence of his; its sound comes in pieces, each played after the one before it.
  const lines = new Map(); // id of the line -> what is known of it
  const playedBy = () => Math.max(speaker.playedBy || 0, Date.now());
  if (speaker?.play) {
    const { play, saying, say } = speaker;
    speaker.play = function (line, pcm) {
      const l = lines.get(line.id) || { id: `v${line.id}`, at: playedBy(), ms: 0, text: line.text || '' };
      l.ms += pcm.length / BYTES_PER_MS;
      if (line.text) l.text = line.text;
      if (!lines.has(line.id)) lines.set(line.id, l), lines.size > 20 && lines.delete(lines.keys().next().value);
      if (l.text) bob(l);
      return play.call(this, line, pcm);
    };
    // The live conversation: his words come by themselves, beside the sound.
    speaker.saying = function (id, text) {
      const l = lines.get(id) || { id: `v${id}`, at: playedBy(), ms: 0 };
      l.text = String(text);
      lines.set(id, l);
      bob(l);
      return saying.call(this, id, text);
    };
    // With his voice off, or the sound of the PC, what he would have said is there to read all at once.
    speaker.say = function (text, how = {}) {
      if (on() && !how.as && this.mode?.() === 'off' && String(text || '').trim()) whole(String(text));
      return say.call(this, text, how);
    };
    speaker.on('end', (id) => lines.has(id) && bob({ ...lines.get(id), done: true }));
    speaker.on('windows', (text) => bob({ id: `w${next++}`, at: Date.now() + 120, ms: 0, text }));
    speaker.on('silence', () => tell('cut'));
  }
  function bob(l) {
    keep('bob', l.text, l.id);
    tell('line', { id: l.id, who: 'bob', text: l.text, wait: Math.max(0, l.at - Date.now()), late: Math.max(0, Date.now() - l.at), ms: Math.round(l.ms), done: !!l.done, pace: settings.get('voiceSpeed') || 1.1 });
  }
  function whole(text) {
    const id = keep('bob', text);
    tell('line', { id, who: 'bob', text, whole: true });
  }

  // --- what was heard ------------------------------------------------------------------
  let heard = null; // the sentence that is being said just now
  talk.on('hearing', (yes) => yes && (heard = { id: `y${next++}`, text: '' }));
  const yours = (text, done) => {
    if (!heard || !text) return;
    keep('you', text, heard.id);
    if (choice() === 'both') tell('line', { id: heard.id, who: 'you', text, whole: true, done });
  };
  talk.on('transcript', (t) => yours(String(t?.text || '').trim(), false));
  talk.on('asked', (text) => (yours(String(text || '').trim(), true), (heard = null)));

  let was = choice(), stood = settings.get('captionPlace');
  onSettings(() => {
    if (settings.get('captionPlace') !== stood) (moved = null), (stood = settings.get('captionPlace'));
    tall = 0;
    if (!on()) return was !== 'off' && ((was = 'off'), (open = false), mine()?.close());
    if (was === 'off') tell('hello', choice() === 'both' ? 'This is where you read what I say, and what I heard from you.' : 'This is where you read what I say.');
    was = choice();
    mine()?.setContentProtection(!settings.get('seen'));
    look();
    if (ready && mine()?.isVisible?.()) win.setBounds(bounds());
  });
  screen.on?.('display-metrics-changed', () => mine() && ((moved = null), win.setBounds(bounds())));
  onQuit(() => mine()?.close());

  return { past, bounds, toggle: () => talk.emit('prefer', { captions: on() ? 'off' : 'his' }), inside: { said, lines } };
};
