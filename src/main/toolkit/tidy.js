'use strict';
// "Tidy my Downloads": which folder each file of a messy folder goes into, by its kind or by its month. What he does
// not know, what is only a way to a program, and what is still coming in stays where it is.

const KINDS = [
  ['Pictures', /\.(?:png|jpe?g|jfif|gif|webp|hei[cf]|bmp|tiff?|svg|avif|raw|cr2|nef|dng|psd|ai)$/i],
  ['Documents', /\.(?:pdf|docx?|docm|rtf|odt|txt|md|epub|pages)$/i],
  ['Spreadsheets', /\.(?:xlsx?|xlsm|csv|tsv|ods|numbers)$/i],
  ['Presentations', /\.(?:pptx?|ppsx?|odp|key)$/i],
  ['Videos', /\.(?:mp4|mov|mkv|avi|wmv|m4v|webm|mpe?g)$/i],
  ['Music', /\.(?:mp3|wav|flac|m4a|aac|ogg|wma)$/i],
  ['Zip files', /\.(?:zip|rar|7z|tar|t?gz|iso)$/i],
  ['Installers', /\.(?:exe|msi|msix|appx|msixbundle|appinstaller)$/i],
];
// What people also call these, for "only the photos" and "not the programs".
const CALLED = {
  Pictures: ['photos', 'images', 'pics', 'screenshots'], Documents: ['docs', 'pdfs', 'papers', 'texts'], Spreadsheets: ['excel', 'sheets', 'tables'], Presentations: ['slides', 'powerpoints', 'decks'],
  Videos: ['movies', 'films', 'clips'], Music: ['songs', 'audio', 'mp3s'], 'Zip files': ['zips', 'archives'], Installers: ['programs', 'setups', 'exes'],
};
const COMING = /\.(?:crdownload|part|partial|tmp|download|opdownload)$|^(?:desktop\.ini|thumbs\.db)$|^~\$/i;

const month = (time) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * @param files [{ file, name, time, dir, link }] of one folder
 * @param by 'kind' | 'month' | '' for what fits: a folder with photos alone is of no use sorted by kind
 * @returns { by, groups: [{ name, files }], left: how many stay }
 */
function sort(files, by = '') {
  const mine = files.filter((f) => !f.dir && !f.link && !COMING.test(f.name)), kind = (f) => KINDS.find(([, ext]) => ext.test(f.name))?.[0] || '';
  const how = by || (new Set(mine.map(kind).filter(Boolean)).size === 1 && mine.length > 11 ? 'month' : 'kind'), groups = new Map();
  let left = 0;
  for (const f of mine) {
    const name = how === 'month' ? (kind(f) ? month(f.time) : '') : kind(f);
    if (!name) left++;
    else groups.set(name, [...(groups.get(name) || []), f.file]);
  }
  const order = how === 'month' ? (a, b) => (a.name < b.name ? 1 : -1) : (a, b) => b.files.length - a.files.length;
  return { by: how, left, groups: [...groups].map(([name, list]) => ({ name, files: list })).sort(order) };
}

module.exports = { sort, CALLED };
