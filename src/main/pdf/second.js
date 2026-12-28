'use strict';
// A second reader: what pdf.js makes of the text on a page. It knows some types that mine doesn't, and the other way round.
const { load } = require('../library/pdf');

/** @returns { items(page) => [{ str, transform, width }], pages, close() } or null when it can't read the file */
async function second(bytes, password = '') {
  let task;
  try {
    const { getDocument, VerbosityLevel } = await load();
    task = getDocument({ data: new Uint8Array(bytes), ...(password && { password }), verbosity: VerbosityLevel.ERRORS, disableFontFace: true, useSystemFonts: false, isOffscreenCanvasSupported: false, isImageDecoderSupported: false, useWasm: false, stopAtErrors: false });
    const doc = await task.promise;
    return {
      pages: doc.numPages,
      async items(n) {
        try {
          const p = await doc.getPage(n), { items } = await p.getTextContent({ includeMarkedContent: false });
          p.cleanup();
          return items.filter((i) => typeof i.str === 'string');
        } catch { return null; }
      },
      close: () => task.destroy(),
    };
  } catch {
    await task?.destroy().catch(() => {});
    return null;
  }
}
module.exports = { second };
