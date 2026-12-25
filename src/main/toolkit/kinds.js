'use strict';
// The kinds of files that the toolkit works on: how people call them, and which endings they have.
const KINDS = {
  pdf: { said: 'pdfs?(?: (?:files?|documents?))?', ext: /\.pdf$/i, one: 'PDF', many: 'PDFs' },
  picture: { said: '(?:pictures?|photos?|photographs?|images?|pics?|screen ?shots?|scans?|(?:jpe?g|png|webp|heic|heif|bmp|tiff?|avif|svg|gif)s?)(?: (?:files?|pictures?|photos?|images?))?', ext: /\.(?:png|jpe?g|jfif|webp|heic|heif|bmp|tiff?|avif|svg|gif)$/i, one: 'picture', many: 'pictures' },
  csv: { said: '(?:csvs?|tsvs?)(?: (?:files?|sheets?|tables?))?', ext: /\.(?:csv|tsv)$/i, one: 'CSV', many: 'CSVs' },
  sheet: { said: '(?:spread ?sheets?|excels?|xlsx|workbooks?)(?: (?:files?|sheets?|workbooks?))?', ext: /\.(?:xlsx|xlsm|csv|tsv)$/i, one: 'spreadsheet', many: 'spreadsheets' },
  office: { said: '(?:(?:word|power ?point)(?: (?:files?|documents?|docs?|presentations?|slides))|docx|pptx|power ?points?|presentations?|slide ?shows?|slide decks?)', ext: /\.(?:docx?|docm|rtf|odt|pptx?|ppsx?)$/i, one: 'document', many: 'documents' },
  zip: { said: '(?:zips?|zipped|rars?|7z|archives?|compressed)(?: (?:files?|folders?|archives?))?', ext: /\.(?:zip|rar|7z|tar|t?gz)$/i, one: 'zip file', many: 'zip files' },
  file: { said: '(?:files?|documents?|docs?|things?|items?|stuff|ones?)', ext: /./, one: 'file', many: 'files' },
};
/** A picture's ending that was named: "the PNGs". */
const NARROW = { jpg: /\.(?:jpe?g|jfif)$/i, jpeg: /\.(?:jpe?g|jfif)$/i, png: /\.png$/i, webp: /\.webp$/i, heic: /\.hei[cf]$/i, heif: /\.hei[cf]$/i, bmp: /\.bmp$/i, tif: /\.tiff?$/i, tiff: /\.tiff?$/i, avif: /\.avif$/i, svg: /\.svg$/i, gif: /\.gif$/i };
const ALSO = /\.(?:zip|rar|7z|tar|t?gz|bmp|tiff?|avif|svg|jfif|heif|xlsm|markdown)$/i; // what files.js does not look for by itself

const ORDER = ['pdf', 'picture', 'csv', 'sheet', 'office', 'zip', 'file'];
/** "PNG files" to { kind: 'picture', ext, plural } */
function kindOf(said) {
  const s = said.toLowerCase().trim();
  const kind = ORDER.find((k) => new RegExp(`^${KINDS[k].said}$`, 'i').test(s));
  if (!kind) return null;
  const narrow = NARROW[/^(jpe?g|png|webp|hei[cf]|bmp|tiff?|avif|svg|gif)/.exec(s)?.[1]];
  return { kind, ext: narrow || KINDS[kind].ext, plural: /s$|stuff$/.test(s) };
}
const ANY = `(?:${ORDER.map((k) => KINDS[k].said).join('|')})`;
const kindOfFile = (file) => ORDER.find((k) => KINDS[k].ext.test(file));

module.exports = { KINDS, ANY, ALSO, kindOf, kindOfFile };
