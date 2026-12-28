'use strict';
// A small picture of one open window, to choose it by: on the pages Translate a window and Play. It is made on this PC from
// the window alone, never from the screen around it, shown only in Bob's own window, and kept nowhere.
const { isProtected } = require('./private-view');
const { NAMES, parts, pageTitle } = require('./spaces/look');

const WIDE = 360, TALL = 240, QUALITY = 74;

/** Some programs draw in a way that Windows hands out as one empty color. Then a sign says more than a black box. */
function blank(bits) {
  let low = 765, high = 0;
  for (let i = 0; i < bits.length; i += 4 * 61) {
    const shade = bits[i] + bits[i + 1] + bits[i + 2];
    if (shade < low) low = shade;
    if (shade > high) high = shade;
  }
  return high - low < 24;
}

/** What people call a program, and not what its file is called: "Word" instead of "WINWORD". */
const programName = (exe) => NAMES[String(exe).toLowerCase()] || String(exe).slice(0, 1).toUpperCase() + String(exe).slice(1);
/** What a window is about, without the program's own name behind it: "Letter.docx". */
function windowName({ title, exe }) {
  const page = pageTitle(title), { first, last } = parts(page), app = programName(exe).toLowerCase();
  return first && last && (last.toLowerCase().includes(app) || app.includes(last.toLowerCase())) ? first : page || programName(exe);
}

/** @returns a picture as a data URL, or '' when there is none to be had */
async function windowPicture({ input, uia, electron }, id) {
  try {
    const area = input.frame(id), nativeImage = (electron?.nativeImage ? electron : require('electron')).nativeImage;
    if (!(area?.w >= 120 && area.h >= 72) || isProtected(id) || !nativeImage) return '';
    const width = Math.max(1, Math.round(Math.min(WIDE, area.w, (TALL * area.w) / area.h)));
    const { w, h, bits } = (await uia.scout.ask({ kind: 'picture', hwnds: [id], area, width, single: true }, 2500)) || {};
    if (!(bits instanceof Uint8Array) || bits.length !== w * h * 4 || blank(bits)) return '';
    const image = nativeImage.createFromBitmap(Buffer.from(bits.buffer, bits.byteOffset, bits.byteLength), { width: w, height: h });
    return image.isEmpty() ? '' : `data:image/jpeg;base64,${image.toJPEG(QUALITY).toString('base64')}`;
  } catch {
    return ''; // it is only there to be recognized by; its name is enough
  }
}

module.exports = { windowPicture, windowName, programName };
