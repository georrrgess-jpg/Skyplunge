'use strict';
// Rebuild only a checked, ordinary Word package. Never unpack a path from a document
// onto disk, follow a link or ask Office to open the source.
const zlib = require('zlib');
const path = require('path').posix;
const { make } = require('../rules/pages');
const { W, R, TYPES, RELS, HEAD, check, parse, decode, walk, child, val, append, words } = require('./revision-xml');

const MAIN = 'word/document.xml', LINKS = 'word/_rels/document.xml.rels', COMMENTS = 'word/comments.xml';
const MANIFEST = '[Content_Types].xml', MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const LIMIT = 64 << 20, XML_LIMIT = 16 << 20;
const unsafe = 'This document contains unsafe or unsupported Word content.';
const broken = 'A Word reference or relationship is missing or ambiguous.';
const tooBig = 'This document is too large to revise safely.';

// The library's search reader intentionally tolerates partial files. A writer
// needs distinct, matching names, bounded inflation and a valid CRC for every part.
function unpack(bytes) {
  const short = (i) => bytes.readUInt16LE(i), long = (i) => bytes.readUInt32LE(i);
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) && long(end) !== 0x06054b50) end--;
  check(end >= 0 && long(end) === 0x06054b50 && end + 22 + short(end + 20) === bytes.length);
  const count = short(end + 10), start = long(end + 16);
  check(!long(end + 4) && short(end + 8) === count && count <= 4096 && start + long(end + 12) === end);
  const files = Object.create(null), names = new Set(), regions = [];
  let at = start, total = 0;
  for (let i = 0; i < count; i++) {
    check(at + 46 <= end && long(at) === 0x02014b50);
    const flags = short(at + 8), method = short(at + 10), crc = long(at + 16);
    const packed = long(at + 20), size = long(at + 24), len = short(at + 28), local = long(at + 42);
    check(!(flags & ~0x80e) && (method === 0 || method === 8) && !short(at + 34));
    check(local + 30 <= start && long(local) === 0x04034b50 && short(local + 6) === flags && short(local + 8) === method);
    check(len && len <= 1024 && short(local + 26) === len && at + 46 + len <= end);
    const nameBytes = bytes.subarray(at + 46, at + 46 + len), name = decode(nameBytes);
    check(nameBytes.equals(Buffer.from(name)) && nameBytes.equals(bytes.subarray(local + 30, local + 30 + len)));
    check(!names.has(name.toLowerCase()) && !/[\\%:?#\x00-\x1f]/.test(name) &&
      name.replace(/\/$/, '').split('/').every((s) => s && s !== '.' && s !== '..' && !/[. ]$/.test(s)), unsafe);
    names.add(name.toLowerCase());
    const data = local + 30 + len + short(local + 28);
    check(data + packed <= start && (flags & 8 || (long(local + 14) === crc && long(local + 18) === packed && long(local + 22) === size)));
    regions.push([local, data + packed]);
    total += size;
    check(total <= LIMIT && (!/\.(?:xml|rels)$/i.test(name) || size <= XML_LIMIT), tooBig);
    const zipped = bytes.subarray(data, data + packed);
    const raw = method === 0 ? zipped : zlib.inflateRawSync(zipped, { maxOutputLength: Math.max(1, size) });
    check(raw.length === size && zlib.crc32(raw) === crc);
    if (name.endsWith('/')) check(!size);
    else files[name] = raw;
    at += 46 + len + short(at + 30) + short(at + 32);
  }
  check(at === end);
  regions.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < regions.length; i++) check(regions[i][0] >= (i ? regions[i - 1][1] : 0));
  return files;
}

function fromText(bytes) {
  check(bytes.length <= 4 << 20, tooBig);
  const lines = decode(bytes).split(/\r\n?|\n/);
  check(lines.length <= 50000, tooBig);
  const body = lines.map((s) => {
    const level = /^(#{1,9})\s+\S/.exec(s)?.[1].length || (/^(?:chapter|part|book)\s+[\divxlc]+\b/i.test(s) ? 1 : 0);
    const p = level ? `<w:pPr><w:outlineLvl w:val="${level - 1}"/></w:pPr>` : '';
    const runs = s.split('\f').map((part) => words(part)).join('<w:br w:type="page"/>');
    return `<w:p>${p}<w:r>${runs}</w:r></w:p>`;
  }).join('');
  return {
    [MAIN]: Buffer.from(`${HEAD}<w:document xmlns:w="${W}"><w:body>${body}<w:sectPr/></w:body></w:document>`),
    [MANIFEST]: Buffer.from(`${HEAD}<Types xmlns="${TYPES}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${MAIN}" ContentType="${MIME}document.main+xml"/></Types>`),
    '_rels/.rels': Buffer.from(`${HEAD}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="${MAIN}"/></Relationships>`),
  };
}

function relationships(files, name, root) {
  check(root.uri === RELS && root.name === 'Relationships', broken);
  const owner = name === '_rels/.rels' ? '' : name.replace(/(^|\/)_rels\/([^/]+)\.rels$/, '$1$2');
  check(!owner || (owner !== name && Object.hasOwn(files, owner)), broken);
  const links = new Map();
  for (const n of root.children) {
    const { Id: id, Type: type, Target: target, TargetMode: mode = 'Internal' } = n.attrs;
    check(n.uri === RELS && n.name === 'Relationship' && id && type && target && !links.has(id), broken);
    check(!/vba|activeX|oleObject|aFChunk|attachedTemplate|externalLink|package$|digital-signature|\/control$/i.test(type), unsafe);
    if (mode === 'External') {
      // Clickable web citations can stay. Linked media, templates, network shares
      // and arbitrary URI schemes could load content merely by opening the copy.
      check(type === R + '/hyperlink' && /^https?:\/\/[^\\\s]+$/i.test(target) && URL.canParse(target), unsafe);
      links.set(id, { type, target, external: true });
    } else {
      check(mode === 'Internal' && !/[\\%:?#\x00-\x1f]/.test(target) && !target.startsWith('//'), unsafe);
      const part = target.startsWith('/') ? target.slice(1) : path.join(path.dirname(owner), target);
      check(Object.hasOwn(files, part), broken);
      links.set(id, { type, target: part });
    }
  }
  return [owner, links];
}

const field = (s) => check(/^\s*(?:(?:PAGE|NUMPAGES|SECTIONPAGES|SECTION|REF|PAGEREF|NOTEREF|TOC|TOA|TC|XE|INDEX|SEQ|STYLEREF|CITATION|BIBLIOGRAPHY|DATE|TIME|CREATEDATE|SAVEDATE|AUTHOR|TITLE|DOCPROPERTY|FILENAME|FORMTEXT|FORMCHECKBOX|FORMDROPDOWN)\b|=)/i.test(s), unsafe);

function inspect(files) {
  const names = Object.keys(files), trees = new Map(), links = new Map();
  const tree = (name) => {
    if (!trees.has(name)) trees.set(name, parse(decode(files[name])));
    return trees.get(name);
  };
  check(files[MAIN] && files[MANIFEST] && files['_rels/.rels'], broken);
  const manifest = tree(MANIFEST), overrides = new Map(), defaults = new Map();
  check(manifest.name === 'Types' && manifest.uri === TYPES);
  for (const n of manifest.children) {
    const { PartName, Extension, ContentType } = n.attrs, override = n.name === 'Override';
    const key = override ? PartName?.slice(1) : Extension?.toLowerCase(), list = override ? overrides : defaults;
    check(n.uri === TYPES && key && ContentType && !list.has(key) && (override ? PartName.startsWith('/') && files[key] : n.name === 'Default'));
    check(!/macroEnabled|vba|activeX|oleObject|ms-package|digital-signature|html|javascript/i.test(ContentType), unsafe);
    list.set(key, ContentType);
  }
  check(overrides.get(MAIN) === MIME + 'document.main+xml', unsafe);
  for (const name of names) {
    if (name === MANIFEST) continue;
    const ext = name.split('.').at(-1).toLowerCase(), type = overrides.get(name) || defaults.get(ext);
    check(type && !/(?:^|\/)(?:embeddings|activex|_xmlsignatures)\/|vbaProject|\.(?:bin|exe|dll|html?|js|vbs|rtf|mht|docm|dotm)$/i.test(name), unsafe);
    if (ext === 'rels') {
      const [owner, map] = relationships(files, name, tree(name));
      check(!links.has(owner), broken);
      links.set(owner, map);
    } else if (ext !== 'xml') check(/^(?:image\/(?:png|gif|jpeg|bmp|tiff|x-wmf|x-emf)|application\/vnd\.openxmlformats-officedocument\.obfuscatedFont)$/i.test(type), unsafe);
  }
  const office = [...links.get('').values()].filter((l) => l.type === R + '/officeDocument');
  check(office.length === 1 && office[0].target === MAIN, broken);
  const docLinks = links.get(MAIN) || new Map();
  const ids = { footnote: new Set(), endnote: new Set(), comment: new Set(), num: new Set(), abstractNum: new Set() };
  const refs = [], fields = [], anchors = new Set(), bookmarks = new Set();
  let maxId = 0;
  for (const part of ['footnotes', 'endnotes', 'comments', 'styles', 'numbering']) {
    const rel = [...docLinks.values()].filter((l) => l.type === R + '/' + part);
    const name = `word/${part}.xml`;
    if (files[name] || rel.length) {
      check(rel.length === 1 && rel[0].target === name && tree(name).name === 'w:' + part, broken);
      if (part === 'comments') check(overrides.get(name) === MIME + 'comments+xml', broken);
    }
  }
  for (const name of names) {
    if (!/\.xml$/i.test(name) || name === MANIFEST) continue;
    const root = tree(name);
    for (const n of walk(root)) {
      for (const [key, value] of Object.entries(n.attrs)) {
        if (!key.startsWith('r:')) continue;
        const link = links.get(name)?.get(value);
        check(link, broken);
        // Even a relationship labelled as a web hyperlink must not supply
        // external content to an image, object or template.
        if (link.external) check(key === 'r:id' && (n.name === 'w:hyperlink' || n.name === 'a:hlinkClick'), unsafe);
        if (n.name === 'w:hyperlink') check(link.type === R + '/hyperlink', broken);
        if (/^w:(?:footer|header)Reference$/.test(n.name)) check(link.type === R + '/' + n.name.slice(2, -9), broken);
      }
      if (n.uri === 'urn:schemas-microsoft-com:vml') check(!n.attrs.src && !n.attrs.href, unsafe);
      if (n.uri !== W) continue;
      const id = n.attrs['w:id'], tag = n.name.slice(2);
      if (id && /^\d+$/.test(id)) maxId = Math.max(maxId, Number(id));
      check(!/^(?:object|altChunk|control|subDoc|attachedTemplate|writeProtection|contentPart|binData|saveThroughXslt)$/.test(tag), unsafe);
      if (tag === 'bookmarkStart' && n.attrs['w:name']) bookmarks.add(n.attrs['w:name']);
      if (tag === 'hyperlink' && !n.attrs['r:id'] && n.attrs['w:anchor']) anchors.add(n.attrs['w:anchor']);
      if (tag === 'documentProtection') check(/^(?:false|off|0)$/.test(n.attrs['w:enforcement']), 'This Word document is protected.');
      if (tag === 'fldSimple') field(n.attrs['w:instr'] || '');
      if (tag === 'fldChar') {
        const t = n.attrs['w:fldCharType'];
        if (t === 'begin') fields.push('');
        else if (t === 'end') field(fields.pop() || '');
        else check(t === 'separate' && fields.length, unsafe);
      }
      if (tag === 'instrText' || tag === 'delInstrText') {
        check(fields.length, unsafe);
        fields[fields.length - 1] += n.text;
      }
      if (Object.hasOwn(ids, tag)) {
        const key = id ?? n.attrs['w:' + tag + 'Id'];
        const owner = tag === 'num' || tag === 'abstractNum' ? 'numbering' : tag + 's';
        check(name === 'word/' + owner + '.xml' && key !== undefined && /^-?\d+$/.test(key) && !ids[tag].has(key), broken);
        ids[tag].add(key);
      }
      if (/^(?:footnote|endnote|comment)Reference$/.test(tag)) refs.push([tag.slice(0, -9), id]);
      if (tag === 'numPr' && val(n, 'w:numId') && val(n, 'w:numId') !== '0') refs.push(['num', val(n, 'w:numId')]);
      if (tag === 'num') refs.push(['abstractNum', val(n, 'w:abstractNumId')]);
    }
    check(!fields.length, unsafe);
    if (![MAIN, 'word/styles.xml', COMMENTS].includes(name)) trees.delete(name);
  }
  for (const [kind, id] of refs) check(ids[kind].has(id), broken);
  for (const anchor of anchors) check(bookmarks.has(anchor), broken);
  const root = tree(MAIN), body = child(root, 'w:body');
  check(root.name === 'w:document' && root.attrs['xmlns:w'] === W && body && !body.text.trim() && root.children.filter((n) => n.name === 'w:body').length === 1);
  check(!child(body, 'w:sectPr') || child(body, 'w:sectPr') === body.children.at(-1));
  check(maxId < 2100000000);
  return { files, xml: decode(files[MAIN]), body, styles: trees.get('word/styles.xml'), docLinks, maxId, tree };
}

function pack(doc, xml, comments) {
  const files = { ...doc.files, [MAIN]: Buffer.from(xml) };
  if (comments.length) {
    if (files[COMMENTS]) {
      files[COMMENTS] = Buffer.from(append(decode(files[COMMENTS]), doc.tree(COMMENTS), comments.join('')));
    } else {
      let i = 1;
      while (doc.docLinks.has('rId' + i)) i++;
      const rel = `<Relationship Id="rId${i}" Type="${R}/comments" Target="comments.xml"/>`;
      const type = `<Override PartName="/${COMMENTS}" ContentType="${MIME}comments+xml"/>`;
      files[COMMENTS] = Buffer.from(`${HEAD}<w:comments xmlns:w="${W}">${comments.join('')}</w:comments>`);
      files[MANIFEST] = Buffer.from(append(decode(files[MANIFEST]), doc.tree(MANIFEST), type));
      files[LINKS] = Buffer.from(files[LINKS] ? append(decode(files[LINKS]), doc.tree(LINKS), rel)
        : `${HEAD}<Relationships xmlns="${RELS}">${rel}</Relationships>`);
    }
  }
  check(files[MAIN].length <= XML_LIMIT && (files[COMMENTS]?.length || 0) <= XML_LIMIT, tooBig);
  return make(files);
}

module.exports = { LIMIT, MAIN, MANIFEST, LINKS, COMMENTS, fromText, unpack, inspect, pack };
