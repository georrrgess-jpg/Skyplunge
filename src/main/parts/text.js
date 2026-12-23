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
  });
  return { inside: { lane, card, reader, selected, writer } };
};
