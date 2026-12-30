'use strict';
// The straight ways: what came of a stage in files can often be had without any window. Renaming, moving and copying go
// through ../undo/disk.js, which writes over nothing and can be taken back; pictures and PDFs through ../toolkit; rows
// of a sheet through Excel itself; a page of Windows Settings by its address. Only where the result is surely the same.
const path = require('path');
const { opOf, escape } = require('../teach/lines');
const { sizeOf } = require('./picture-size');

const PICTURE = /\.(?:jpe?g|png|webp)$/i, FROM_PICTURE = /\.(?:jpe?g|png|webp|heic|bmp|gif|tiff?)$/i, OFFICE = /\.(?:docx?|xlsx?|pptx?|odt|ods|odp|rtf)$/i;
const SHEETS = /^(?:excel)$/;
// What may be pressed on the way from a picture to its export without changing anything else about it.
const PLAIN = /^(?:file|datei|fichier|archivo|export\w*(?: as| picture| image)?|save(?: as| a copy| copy| picture as| image as)?|speichern(?: unter)?|exportieren(?: als)?|enregistrer(?: sous)?|ok|open|öffnen|next|continue|format|(?:save as |file )?type|width|height|breite|höhe|quality|resize\w*|scale|image size|file name|dateiname|name|print|drucken|create pdf(?:\/xps)?(?: document)?|save as pdf|export as pdf|pdf|image|picture|keep (?:aspect ratio|proportions))\s*(?:…|\.{3})?$/i;
const words = (line) => line.replace(/^(?:press|menu)\s+/i, '').split(/\s*[|>]\s*/);
const bad = (s) => /[|{}\r\n]|=>/.test(s);

/** @param places see places.js  @returns the lines that do the same to files as the effects of a stage, or null */
function disk(effects, places, texts = {}) {
  const out = [];
  for (const e of effects) {
    const from = e.file && places.short(e.file), to = e.to && places.short(e.to);
    if ((e.file && !from) || (e.to && !to) || bad(from || '') || bad(to || '')) return null;
    const dirTo = to?.split('/').slice(0, -1).join('/'), dirFrom = from?.split('/').slice(0, -1).join('/');
    if (e.what === 'folder') out.push(`disk folder ${to}`);
    else if (e.what === 'renamed') {
      const ending = path.posix.extname(from);
      if (path.posix.extname(to).toLowerCase() !== ending.toLowerCase()) return null;
      out.push(`disk rename ${from} => ${path.posix.basename(to)}`); // with its ending, as that is how it was typed
    } else if (['moved', 'copied'].includes(e.what)) {
      if (!dirTo) return null;
      if (dirFrom !== dirTo || e.what === 'moved') out.push(`disk ${e.what === 'moved' ? 'move' : 'copy'} ${from} => ${dirTo}`);
      if (path.posix.basename(from) !== path.posix.basename(to)) {
        if (e.what === 'copied' && dirFrom === dirTo) return null; // a copy beside itself gets a name that nobody can tell before
        out.push(`disk rename ${dirTo}/${path.posix.basename(from)} => ${path.posix.basename(to, path.posix.extname(to))}`);
      }
    } else if (e.packs && places.short(e.packs) && !bad(e.packs)) out.push(`disk zip ${places.short(e.packs)} => ${to}`);
    else if (e.what === 'gone') out.push(`disk bin ${from}`);
    else if (e.what === 'made' && texts[e.to] !== undefined) out.push(`disk text ${to}: ${escape(texts[e.to])}`);
    else return null;
  }
  return out.length ? out : null;
}

/** An export that only gives a file another format or size. @returns the line `make SOURCE => RESULT | W x H`, or null */
async function kit({ lines, source, made, places }) {
  const from = source && places.short(source), to = made && places.short(made);
  if (!from || !to || bad(from) || bad(to)) return null;
  const steps = lines.filter((l) => !['open', 'file', 'focus', 'expect', 'wait', 'until', 'key'].includes(opOf(l)));
  const names = steps.flatMap((l) => (opOf(l) === 'press' ? words(l) : opOf(l) === 'set' ? [/^set\s+(?:"([^"]+)"|([^:]+?))\s*:/i.exec(l)?.slice(1).find(Boolean) || ''] : ['?']));
  const odd = names.filter((n) => !PLAIN.test(n.replace(/&/g, '').replace(/\s*:$/, '').trim()) && !path.basename(source).toLowerCase().startsWith(n.toLowerCase()) && !/^(?:desktop|documents|downloads|pictures)$/i.test(n));
  if (odd.length || lines.some((l) => opOf(l) === 'key' && !/^key (?:ctrl\+(?:s|p|o|e|a|shift\+[se])|ctrl\+shift\+[se]|enter|tab|f12| )+$/i.test(l))) return null;
  if (FROM_PICTURE.test(source) && PICTURE.test(made)) {
    const [a, b] = await Promise.all([sizeOf(source), sizeOf(made)]);
    if (!b) return null;
    // Without the size of the first one, nobody can tell whether the export changed it.
    if (!a) return null;
    return `make ${from} => ${to}${a.w === b.w && a.h === b.h ? '' : ` | ${b.w} x ${b.h}`}`;
  }
  if (OFFICE.test(source) && /\.pdf$/i.test(made)) return `make ${from} => ${to}`;
  return null;
}

/** Cells typed one after the other at the end of a sheet. @returns the lines, with the row in one go, or null */
function row(steps) {
  const cells = steps.filter((s) => ['type', 'cell'].includes(opOf(s.line))), typed = cells.filter((s) => s.cells !== undefined && opOf(s.line) === 'type');
  if (!typed.length || !steps.every((s) => SHEETS.test(s.exe)) || steps.some((s) => !['type', 'cell', 'key', 'expect'].includes(opOf(s.line)))) return null;
  const at = cells.find((s) => opOf(s.line) === 'cell');
  if (typed.length !== 1 || (at && !/^cell A\d+$/i.test(at.line)) || (at && Number(/\d+/.exec(at.line)[0]) < 3)) return null;
  const parts = typed[0].line.slice(5).replace(/(?:\\n|\\t)+$/, '').split('\\t');
  if (parts.length < 2 || parts.some((p) => !p || p.includes('\\n') || bad(p) || /^=/.test(p))) return null;
  return [`excel row ${parts.join(' | ')}`, ...(steps.some((s) => /^key (?:.* )?ctrl\+s\b/.test(s.line)) ? ['excel save'] : [])];
}

/** From page to page in the Settings of Windows: straight to the one that has an address. @returns { lines, n: how many it stands for } or null */
function settings(steps) {
  if (!steps.length || !/^systemsettings$/i.test(steps.find((s) => s.exe)?.exe || '')) return null;
  const { pages } = require('../pc/destinations');
  let best = null;
  const last = steps.findLastIndex((s) => opOf(s.line) === 'press');
  steps.forEach((s, i) => {
    // The last press is what it was all for: "Night light" is a switch as well as a page.
    if (opOf(s.line) !== 'press' || (i === last && best)) return;
    for (const name of words(s.line)) {
      const hit = pages.get(name.toLowerCase().replace(/\s*&\s*/g, ' and ').trim()), to = hit?.cmd?.[1] || '';
      if (i === last && steps.length > 1 && last === steps.findIndex((x) => opOf(x.line) === 'press')) continue;
      if (hit?.kind === 'settings' && /^ms-settings:[a-z-]+$/.test(to)) best = { lines: [`settings ${to.slice(12)}`], n: i + 1 };
    }
  });
  return best;
}

const TEXT = { disk: 'straight on the file, without a window', kit: 'straight from file to file, without a window', office: 'straight into the sheet', settings: 'straight to the page of Windows Settings', shown: 'the way you showed me' };

module.exports = { disk, kit, row, settings, TEXT, PLAIN };
