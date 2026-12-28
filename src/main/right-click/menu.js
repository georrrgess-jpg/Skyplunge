'use strict';
// What stands under "Ask Bob" in the right-click menu: at most four lines, chosen by the ending of the files and how many
// they are. Nothing is opened or looked at for it, so that the menu comes up as fast as before, on a slow drive too.
// Windows reads this list from the registry (./verbs.js); the menu of Windows 11 gets it compiled in (package/build.js).
const ENDINGS = {
  picture: ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'heic', 'heif', 'bmp', 'tif', 'tiff', 'avif', 'gif'],
  pdf: ['pdf'],
  document: ['doc', 'docx', 'docm', 'rtf', 'odt', 'ppt', 'pptx', 'pps', 'ppsx'],
  text: ['txt', 'md', 'markdown'],
  sheet: ['xlsx', 'xlsm', 'csv', 'tsv'],
  packed: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz'],
};
const OF = new Map(Object.entries(ENDINGS).flatMap(([kind, list]) => list.map((e) => [e, kind])));
const KINDS = [...Object.keys(ENDINGS), 'folder', 'other'];

/** `t` stands in the menu; `many` when it is about several. `one` is for a single file only, `most` how many it can take. */
const DEEDS = {
  name: { t: 'Name it after what’s in it', many: 'Name them after what’s in them', most: 30 },
  sum: { t: 'Sum it up', many: 'Sum them up', most: 10 },
  smaller: { t: 'Make it smaller', many: 'Make them smaller' },
  together: { t: 'Put them together', least: 2 },
  pdf: { t: 'Make a PDF', many: 'Make a PDF of each' },
  sign: { t: 'Sign it', most: 1 },
  tidy: { t: 'Tidy this folder', most: 1 },
  zip: { t: 'Zip it', many: 'Zip them' },
  unzip: { t: 'Unpack it', many: 'Unpack them' },
  else: { t: 'Something else…' },
};
const MOST = 4;
/** What fits a kind, the most useful first, for one and for several. "Something else…" always comes last. */
const FITS = {
  picture: { one: ['smaller', 'name', 'pdf'], many: ['together', 'smaller', 'name'] },
  pdf: { one: ['sum', 'sign', 'smaller', 'name'], many: ['together', 'smaller', 'sum'] },
  document: { one: ['sum', 'pdf', 'name'], many: ['together', 'pdf', 'sum'] },
  text: { one: ['sum', 'name', 'zip'], many: ['sum', 'name', 'zip'] },
  sheet: { one: ['sum', 'pdf', 'name'], many: ['together', 'sum', 'zip'] },
  packed: { one: ['unzip'], many: ['unzip'] },
  folder: { one: ['tidy', 'zip'], many: ['zip'] },
  other: { one: ['zip'], many: ['zip'] },
  mixed: { one: [], many: ['zip'] },
};
// CSV and tables of other programs become no PDF.
const NO_PDF = /^(?:csv|tsv)$/;

const endingOf = (name) => (/\.([^.\\/]{1,10})$/.exec(String(name))?.[1] || '').toLowerCase();
/** @param items [{ name, folder }] or names  @returns the one kind that all are of, or 'mixed' */
function kindOf(items) {
  let kind = '';
  for (const it of items) {
    const k = it.folder ? 'folder' : OF.get(endingOf(it.name ?? it)) || 'other';
    if (kind && k !== kind) return PAPERS.has(kind) && PAPERS.has(k) ? papers(items) : 'mixed';
    kind = k;
  }
  return kind || 'other';
}
/** Pictures and PDFs go together, into one PDF. */
const PAPERS = new Set(['picture', 'pdf']);
const papers = (items) => (items.every((it) => !it.folder && PAPERS.has(OF.get(endingOf(it.name ?? it)))) ? 'pdf' : 'mixed');

/**
 * The lines for these files.
 * @param can { sign } what is there on this PC
 * @returns [{ id, t }], at most four
 */
function entries(items, can = {}) {
  const n = items.length, many = n > 1, kind = kindOf(items);
  if (!n) return [];
  const fits = FITS[kind][many ? 'many' : 'one'].filter((id) => {
    const d = DEEDS[id];
    return (id !== 'sign' || can.sign) && n >= (d.least || 1) && n <= (d.most || Infinity) && !(id === 'pdf' && items.some((it) => NO_PDF.test(endingOf(it.name ?? it))));
  });
  return [...fits.slice(0, MOST - 1), 'else'].map((id) => ({ id, t: (many && DEEDS[id].many) || DEEDS[id].t }));
}

/**
 * The same for the menu that Windows builds from the registry. It shows a line by the kind of file only, and can leave one out
 * where several are selected, but not where one is. So these fit one and several alike.
 * @returns [{ id, t, single }]
 */
function still(kind, can = {}) {
  const list = {
    picture: ['smaller', 'pdf1', 'name'], pdf: can.sign ? ['together', 'smaller', 'sign'] : ['sum', 'smaller', 'together'], document: ['sum', 'pdf', 'name'], text: ['sum', 'name', 'zip'],
    sheet: ['sum', 'together', 'name'], packed: ['unzip'], folder: ['tidy', 'zip'], other: ['zip'],
  }[kind];
  const called = { smaller: 'Make smaller', pdf1: 'Make a PDF', name: 'Name after what’s inside', sum: 'Sum up', together: 'Put several together', pdf: 'Make a PDF', zip: 'Zip', unzip: 'Unpack' };
  return [...list, 'else'].map((id) => ({ id: id === 'pdf1' ? 'onepdf' : id, t: called[id] || DEEDS[id].t, single: DEEDS[id]?.most === 1 }));
}
const KNOWN = new Set([...Object.keys(DEEDS), 'onepdf']);

module.exports = { ENDINGS, KINDS, DEEDS, FITS, MOST, KNOWN, endingOf, kindOf, entries, still };
