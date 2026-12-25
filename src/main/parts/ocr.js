'use strict';
// Reading what is written in pictures, scans and on the screen, on this PC and without the
// internet: at a word of the user, and for the search in their files while they are away.
const fs = require('fs');
const path = require('path');
const { Recogniser } = require('../ocr/recogniser');
const { wrap, end } = require('../ocr/careful');
const { Background } = require('../ocr/background');
const { OcrSkill } = require('../ocr/skill');

const RECENT_MS = 10 * 60e3; // a screenshot older than this is not "this" one

module.exports = (ctx) => {
  const { app, talk, agent, input, uia, files, clipboard, eyes, screen, onQuit } = ctx, { powerMonitor } = require('electron');
  const reader = ctx.ocr?.reader || new Recogniser();
  const { library } = ctx.parts.library || {};

  const background = library && new Background({
    library, reader, ...ctx.ocr?.background,
    idle: ctx.ocr?.background?.idle || (() => powerMonitor?.getSystemIdleTime?.() || 0),
    may: () => !agent.running && !powerMonitor?.isOnBatteryPower?.(),
  });
  background?.start();
  let was = '';
  library?.on('status', ({ state }) => {
    if (state === 'looking' && was !== state) background.again();
    was = state;
  });

  /** The picture that the user has copied, and nothing else of the clipboard. */
  async function copied() {
    const [item] = await clipboard.read();
    if (!item?.types?.includes('image/png') || (await ctx.clip.isSecret())) return null;
    return Buffer.from(await (await item.getType('image/png')).arrayBuffer());
  }
  async function latest() {
    let best = null;
    for (const dir of [path.join(app.getPath('pictures'), 'Screenshots'), path.join(app.getPath('pictures'), 'Bob'), process.env.OneDrive && path.join(process.env.OneDrive, 'Pictures', 'Screenshots')].filter(Boolean)) {
      for (const name of await fs.promises.readdir(dir).catch(() => [])) {
        if (!/\.(?:png|jpe?g)$/i.test(name)) continue;
        const { mtimeMs = 0 } = await fs.promises.stat(path.join(dir, name)).catch(() => ({}));
        if (mtimeMs > Date.now() - RECENT_MS && mtimeMs > (best?.at || 0)) best = { file: path.join(dir, name), at: mtimeMs };
      }
    }
    return best?.file || null;
  }
  /** The screen that most of a window is on, or the one that Bob looks at. */
  function screenOf(r) {
    const all = eyes.displays?.() || [eyes.current()], now = eyes.current();
    const real = (d) => {
      const b = eyes.physicalBounds ? eyes.physicalBounds(d) : d.bounds;
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const shared = (b) => (r ? Math.max(0, Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x)) * Math.max(0, Math.min(r.y + r.h, b.y + b.h) - Math.max(r.y, b.y)) : 0);
    const best = all.reduce((a, d) => (shared(real(d)) > shared(real(a)) ? d : a), now);
    return { bounds: real(best), shot: async () => {
      if (best.id === now.id) return eyes.full();
      const still = await eyes.still(best), { width, height } = still.getSize();
      return (await wrap(still.toBitmap(), width, height)) || still.toPNG(); // packing a full screen holds up everything else
    } };
  }

  // The windows are known by another part, which may start after this one.
  const look = { windows: () => ctx.parts.spaces?.look.windows() || [], shown: async (w) => ctx.parts.spaces?.look.shown(w) || '' };
  const skill = new OcrSkill({
    reader, files, library, input, uia, look, copied, latest, screenOf, talk,
    cursor: () => {
      const p = screen.getCursorScreenPoint();
      return ctx.isWin ? screen.dipToScreenPoint(p) : p;
    },
    copy: (text, html = '') => {
      ctx.clip.keep(); // what was there before a job is not put back over it
      const { ClipboardItem } = ctx, plain = () => clipboard.writeText(text);
      if (!html || !ClipboardItem) return plain();
      return clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]).catch(plain);
    },
    own: () => !talk.jobs?.starting || talk.jobs.starting.said,
  });
  talk.use(skill);
  onQuit?.(() => {
    background?.stop();
    reader.end?.();
    end();
  });
  return { reader, background, skill };
};
