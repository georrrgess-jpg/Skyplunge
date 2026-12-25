'use strict';
// "Highlight and ask": puts together what gets the selected text, what writes the new one, the
// reading aloud and the card. The pieces are in ../text.
const { Writer } = require('../text/writer');
const { Selected } = require('../text/selected');
const { Reader } = require('../text/reader');
const { TextCard } = require('../text/card');
const { Lane } = require('../text/lane');
const { toRich } = require('../markup');
const pack = require('../packs/text');

/** "English", by how this PC is set. */
const ownLanguage = () => new Intl.DisplayNames(['en'], { type: 'language' }).of(new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).language) || 'English';

module.exports = (ctx) => {
  const { agent, talk, input, uia, clipboard, ClipboardItem, settings, speaker, onQuit } = ctx;
  const clip = agent.clip || ctx.clip;
  const writer = new Writer({ socket: agent.socket, settings, language: ownLanguage });
  const selected = new Selected({ input, uia, clip, clipboard, agent, own: () => card.over });
  const reader = new Reader({ speaker, talk, agent, settings });
  let lane;
  /** From a button, so what comes of it is said here. */
  const press = (work) => async () => {
    const told = await work().catch((e) => ({ answer: e.message }));
    if (told?.answer) talk.emit('caption', { kind: 'done', text: told.answer, voice: '' });
  };
  const card = new TextCard(ctx, {
    copy: () => lane.copyCard().catch((e) => console.error('Card:', e.message)),
    replace: press(() => lane.replaceCard()),
    read: press(async () => (reader.active ? (reader.stop(), null) : lane.read(card.now.text))),
  });
  // An answer that is kept on the screen, from the bar: a card of its own, in the corner, until it is closed. A few at once.
  const KEPT = 3, kept = [];
  function keep({ title = '', text = '' } = {}) {
    if (!String(text).trim()) return;
    let one = kept.find((c) => !c.shown);
    if (!one && kept.length < KEPT) {
      one = new TextCard(ctx, {
        copy: () => copy(one.now.text).then(() => one.send('copied')).catch((e) => console.error('Card:', e.message)),
        replace() {},
        read: press(async () => (reader.active ? (reader.stop(), null) : lane.read(one.now.text))),
      }, { kept: kept.length });
      kept.push(one);
    }
    if (!one) [...kept].sort((a, b) => a.since - b.since)[0].hide(); // the oldest gives up its place
    one ||= kept.find((c) => !c.shown);
    one.since = Date.now();
    one.show({ title: String(title).slice(0, 200) || 'From Bob', text: String(text).slice(0, 20000) });
  }
  ctx.listen(() => ctx.windows?.().island, 'island:keep', keep);
  // "Keep that on the screen": the bar knows what it has shown last, and sends it back like that button.
  let answered = false;
  talk.on('caption', (c) => c.kind === 'done' && c.text && (answered = !/^(?:score|games)$/.test(c.card?.type))); // a game has a sign of its own for that, which goes on counting
  const KEEP = /^(?:please )?(?:(?:keep|pin|leave) (?:that|this|it|(?:that|the|your)(?: last)? answer)(?: up| open)? (?:on|to) (?:the|my) screen|(?:keep|pin) (?:that|the|your)(?: last)? answer(?: up| open)?)(?: please| for me)?[.!]?$/i;
  talk.use({
    order: 7, // before the setups of windows, which hear "keep this on the screen" too
    match: (text, { wasAsked }) => !wasAsked && answered && KEEP.test(text.trim()) ? { care: 'now', run: async () => (ctx.send(ctx.windows?.().island, 'caption', { kind: 'keep' }), { answer: 'It stays there until you close it.' }) } : null,
  });
  /** On purpose, so it stays on the clipboard. */
  async function copy(text, plain) {
    clip.keep();
    const { html, text: words } = plain ? { text } : toRich(text);
    if (!html || !/<(?:b|i|a|ul|ol|table|h\d)\b/.test(html)) return clipboard.writeText(plain ? text : words);
    await clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([words], { type: 'text/plain' }) })]);
  }
  lane = new Lane({
    talk, agent, selected, writer, reader, card, copy, undo: () => ctx.parts.undo?.inside || null,
    newer: (time) => !!ctx.parts.canvas?.attention?.().fresh && (ctx.parts.canvas.current()?.at || 0) > time,
  });

  talk.use({ order: 8, match: (text, about) => lane.control(text, about) });
  talk.use({ order: 16, match: (text, about) => lane.follow(text, about) });
  talk.use({ order: 26, match: (text, about) => lane.begin(text, about) }); // after the mails: "read it to me" may be about one
  pack.reword = (wish, how) => lane.reword(wish, how);
  onQuit(() => {
    reader.close();
    card.close();
    kept.forEach((c) => c.close());
  });
  return { keep, inside: { lane, card, reader, selected, writer, kept } };
};
