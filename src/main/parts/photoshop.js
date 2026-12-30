'use strict';
// Photoshop from the inside; see ../photoshop. The few sentences that can only mean one thing are done here without the model
// while Photoshop is in front: "remove the background", "export this as a PNG", "what layers are there".
const path = require('path');
const { Photoshop } = require('../photoshop');
const { readLine } = require('../craft/picture/ops');
const { list, short } = require('../undo/tell');
const pack = require('../packs/photoshop');

const LEAD = /^(?:(?:please|now|ok(?:ay)?|hey|bob|and|(?:can|could|would) you)[,\s]+)+/i, TAIL = /[,\s]*(?:please|for me|now|in photoshop|thanks?|bob)?[\s.!?]*$/i;
const IT = '(?:(?:this|the|my)(?: (?:whole|entire))? (?:photo|picture|image)|this|it)';
const plain = (text) => {
  let s = String(text).trim().replace(LEAD, ''), was;
  do { was = s; s = s.replace(TAIL, ''); } while (s !== was);
  return s;
};
const WISHES = [
  [new RegExp(`^(?:remove|delete|erase|take (?:away|out|off)|get rid of|cut out) (?:the|this|its) background(?: (?:of|from|in) ${IT})?$`, 'i'), () => ({ line: 'cutout', said: 'The background is gone. It is only masked, so nothing is lost.' })],
  [new RegExp(`^(?:export|save) ${IT} as (?:an? )?(png|jpe?g|webp|tiff?|pdf)(?: file)?$`, 'i'), (m) => ({ line: `export as=${{ jpeg: 'jpg', tiff: 'tif' }[m[1].toLowerCase()] || m[1].toLowerCase()}` })],
  [/^(?:what|which) layers (?:are there|are in (?:this|here|it)|does (?:this|it) have|do i have)$|^(?:list|read(?: me| out)?|tell me) (?:all )?(?:the |my )?layers$|^how many layers (?:are there|does (?:this|it) have|do i have)$/i, () => ({ layers: true })],
  [/^(hide|show) (?:this|the (?:selected|current|active)) layer$|^make (?:this|the (?:selected|current|active)) layer (in)?visible$/i, (m) => { const on = m[1] ? /show/i.test(m[1]) : !m[2]; return { line: `show on=${on ? 'yes' : 'no'}`, said: on ? 'The layer is showing.' : 'The layer is hidden.' }; }],
  [new RegExp(`^(?:make|turn) ${IT} (?:in)?(?:to )?black and white$`, 'i'), () => ({ line: 'mono', said: 'It’s black and white now, on a layer of its own that you can switch off.' })],
  [new RegExp(`^crop ${IT} (?:to|into) (?:(?:a )?(square)|(\\d{1,2})(?: ?(?::|x|by|to) ?)(\\d{1,2}))$`, 'i'), (m) => ({ line: `crop ratio=${m[1] ? '1:1' : `${m[2]}:${m[3]}`}`, said: `It’s cropped to ${m[1] ? 'a square' : `${m[2]}:${m[3]}`}.` })],
  [new RegExp(`^(?:flip|mirror) ${IT}(?: (horizontally|vertically))?$`, 'i'), (m) => ({ line: `flip way=${/vert/i.test(m[1] || '') ? 'vertical' : 'horizontal'}`, said: 'It’s flipped.' })],
];
/** What a sentence plainly asks for, or null. */
function wishOf(text) {
  const s = plain(text);
  for (const [form, make] of WISHES) { const m = form.exec(s); if (m) return make(m); }
  return null;
}

module.exports = (ctx, more = {}) => {
  const { app, agent, talk, input, onQuit } = ctx;
  const shop = (pack.shop = new Photoshop({ input, documents: () => app.getPath('documents'), undo: () => ctx.parts.undo?.inside || null, ...more }));
  agent.on('begin', () => shop.begin());

  async function perform(wish, text) {
    const done = (said) => ({ answer: said, voice: said });
    shop.begin();
    if (wish.layers) {
      const { layers, doc, more: rest } = await shop.state(), names = layers.filter((l) => !l.depth).map((l) => short(l.name, 40));
      return done(`${short(doc.name)} has ${rest ? 'more than ' : ''}${layers.length} layer${layers.length === 1 ? '' : 's'}${layers.length === 1 ? `: ${names[0]}` : `. From the top: ${list(names.slice(0, 8))}${names.length > 8 ? ` and ${names.length - 8} more` : ''}`}.`);
    }
    const step = readLine(wish.line, { by: 'ps' });
    await agent.vet({ cutout: 'Taking the background away', export: 'Exporting the picture', show: 'Changing a layer', crop: 'Cropping the picture' }[step.op] || 'Changing the picture');
    shop.now = { text, said: wish.said || '' };
    const r = await shop.run([step], { agreed: async (q) => (await agent.consent(q)).yes });
    const file = r.files[0];
    return done(file ? `Exported as ${path.win32.basename(file.path)}, in ${path.win32.basename(path.win32.dirname(file.path)) || 'your documents'}.` : wish.said);
  }

  // Just behind the sentences for Office, which has the same way of listening.
  talk.use({
    order: 25.02,
    match(text, { running, wasAsked } = {}) {
      const wish = !running && !wasAsked && shop.front() && wishOf(text);
      if (!wish) return null;
      return { care: 'certain', run: async () => {
        try {
          return await perform(wish, text);
        } catch (e) {
          if (['nothing', 'changed', 'unknown'].includes(e.code)) { const why = e.message.replace(/^step 1 \([^)]*\) did not work: /, ''); return { answer: `${why.charAt(0).toUpperCase()}${why.slice(1)}`.replace(/\.?$/, '.'), voice: 'That didn’t work.' }; }
          if (e.code) return null; // it is still on the screen, so it can be done there
          throw e;
        }
      } };
    },
  });
  onQuit?.(() => shop.helper.end?.());
  return { inside: { shop } };
};
module.exports.wishOf = wishOf;
