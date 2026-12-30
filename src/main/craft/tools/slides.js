'use strict';
// Presentations: the model writes one short text, and Bob makes a real PowerPoint file of it that can be changed by hand, a PDF,
// and pictures to look at. It needs no program. The parts are in ../slides: source, themes, layouts, the file, the pages.
const { late } = require('../../late');
const fs = require('fs');
const path = require('path');
const { build, check } = late(() => require('../slides/deck'));
const { pptx } = late(() => require('../slides/pptx'));
const { deckPage, sheetPage } = late(() => require('../slides/page'));
const { print } = late(() => require('../slides/print'));
const { wants, follows, details } = require('../slides/wishes');
const { brief, more } = require('../slides/brief');
const { plain } = late(() => require('../slides/source'));

const ONE = 12; // slides on one picture; more could not be read
const WORDS = 130; // spoken in a minute

module.exports = {
  key: 'slides', name: 'Slides',
  makes: 'presentations and research posters for PowerPoint, Google Slides and Canva',
  asks: '', brief, more, wants, follows, critic: 'slides', words: false, paths: true,
  check: (source) => check(source),

  async make({ source, title, options = {}, dir, signal, step = () => {}, request = '', given = '', project = null }) {
    const deck = build(source, { title, allowed: [request, given, project?.brief, project?.request, project?.source].filter(Boolean).join('\n') }), { slides } = deck, name = path.join(dir, 'deck');
    const files = [], pictures = [], notes = [], base = String(title || deck.title);
    fs.writeFileSync(`${name}.pptx`, pptx(deck));
    files.push({ path: `${name}.pptx`, name: `${base}.pptx`, what: `${slides.length === 1 ? 'the poster' : `${slides.length} slides`}, every text and chart can be changed` });
    step('Looking at the slides');
    const size = { w: Math.ceil(slides[0].W * 4 / 3), h: Math.ceil(slides[0].H * 4 / 3) }, tried = async (kind, html, to, how) => {
      if (signal?.aborted) throw new Error('stopped');
      try { return await print(kind, html, to, how); } catch (e) { console.error('Slides:', kind, e.message); return ''; } // the deck itself is there, and counts
    };
    if (await tried('pdf', deckPage(deck), `${name}.pdf`, size)) files.push({ path: `${name}.pdf`, name: `${base}.pdf`, what: 'to send or to print' });
    else notes.push('There is no PDF this time.');
    for (let from = 0; from < slides.length; from += ONE) {
      const part = slides.slice(from, from + ONE), { html, w, h } = sheetPage({ ...deck, slides: part }, { from, across: Math.min(3, part.length), wide: part.length === 1 ? 1600 : 640 });
      const got = await tried('png', html, path.join(dir, `sheet${from / ONE + 1}.png`), { w, h });
      if (got) pictures.push(got);
    }
    if (/^(?:yes|png|all)$/i.test(options.pictures || '')) for (const [i, s] of slides.entries()) {
      const { html, w, h } = sheetPage({ ...deck, slides: [s] }, { from: i, across: 1, wide: 1920 }), to = await tried('png', html.replace(/<b style[^>]*>\d+<\/b>/, '').replace(/left:20px;top:20px/, 'left:0;top:0'), path.join(dir, `slide ${String(i + 1).padStart(2, '0')}.png`), { w: w - 40, h: h - 54 });
      if (to) files.push({ path: to, name: `Slide ${String(i + 1).padStart(2, '0')}.png`, what: '' });
    }
    const spoken = slides.reduce((n, s) => n + (s.notes ? s.notes.split(/\s+/).length : 0), 0), places = slides.reduce((n, s) => n + s.all.filter((e) => e.t === 'place').length, 0);
    if (places) notes.push(`${places} ${places === 1 ? 'place waits' : 'places wait'} for a photograph: press it in PowerPoint and choose one.`);
    return { files, pictures, notes, facts: { slides: slides.length, theme: deck.theme.key, ...(spoken ? { 'minutes of talking in the notes': Math.max(1, Math.round(spoken / WORDS)) } : {}) } };
  },

  open: (made) => made.files.find((f) => /\.pptx$/i.test(f.path))?.path,
  details, plain,
};
