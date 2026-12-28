'use strict';
// The dictionaries for the spell check: free ones that LibreOffice and Firefox use too. American and British English
// come with Bob. The others are fetched after a yes, from the public npm registry, and only used if they are byte for
// byte the file that was looked at when this was written.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createHash } = require('node:crypto');

const book = (name, version, sha256, bytes, licence) => ({ url: `https://registry.npmjs.org/dictionary-${name}/-/dictionary-${name}-${version}.tgz`, file: `${name}.tgz`, sha256, bytes, licence });
const list = (lang, sha256, bytes) => ({ url: `https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/${lang}/${lang}_50k.txt`, file: `${lang}-words.txt`, sha256, bytes });
const WORDS = {
  en: list('en', '5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458', 622749),
  de: list('de', 'd9e50546fd7e8b6fe6542a2b33c51d1331092b2a3916ec09f80d97856068705b', 662497),
  fr: list('fr', 'f81f7c570b6433764da99aa30f4dfb08d81c5926301377b709af23a13b1f9596', 653452),
  es: list('es', 'dcff3ad4316192f4dc4ff7d26e637c6ff314ef1ca0f3f720c5649018a71056c0', 658626),
  it: list('it', 'bb96cdcb56d28342c1e909db6b2525448b7767136b7e86a2ccc649a1be66fc19', 653205),
  nl: list('nl', '099bd0c27b514d54284360ad9ce2b4ef7b6903b22e848b67ab10f6aa2adb4baa', 650762),
  pt: list('pt', 'f97704382f97273ff59488b1885e7ac90d20f81fd92e5fbad3e3ce43633f495c', 652361),
  pl: list('pl', '50bf8d30d1ed4f5cedceb3e40e74d793ec6bec0f16d9f3dd0a2c9e313402e10f', 676499),
  sv: list('sv', '566d0614a54f3c243bca4097c9bb824d46275abff31582157e73c166b7089500', 623913),
  da: list('da', '6a83e4deb5e38d873b1ccfb4be4fb25903878c07c8522af708027ac8b540c6b1', 616396),
};
const BOOKS = {
  'en-US': { name: 'English (US)', lang: 'en', here: true, ...book('en', '4.0.0', '160cba5e6c0230d43d70b0c929e498566ff2c3c4bcf840318d98ce28e31ee756', 203064, 'MIT and BSD') },
  'en-GB': { name: 'English (UK)', lang: 'en', here: true, ...book('en-gb', '3.0.0', '67b3ac7f78c31408927b9e4e4f55bbd6a338ae6596a5c09bd937e471694fa218', 203045, 'MIT and BSD') },
  de: { name: 'German', lang: 'de', ...book('de', '3.0.0', '50b5640b33c276a49cc15f426f2d31ee5faf397f4a27e92b1678e77f43f8d14a', 341743, 'GPL-2 or GPL-3') },
  fr: { name: 'French', lang: 'fr', ...book('fr', '3.0.0', 'b20ab69249881bc36b1dcdfbfd2df226660a7cecc95f2cf122714008b491c78e', 342850, 'MPL-2.0') },
  es: { name: 'Spanish', lang: 'es', ...book('es', '4.0.0', 'b46986527b23ff1a578d601db7f1e6dc80cc36b728fdcb6044b5212e12e202d5', 236981, 'GPL-3, LGPL-3 or MPL-1.1') },
  it: { name: 'Italian', lang: 'it', ...book('it', '2.0.0', 'd004e1a9b9f41c262590164ba957bd75d376db8b9457e449b5dae60b4d020387', 374529, 'GPL-3') },
  nl: { name: 'Dutch', lang: 'nl', ...book('nl', '2.0.0', '4e041c4622e51aa4dc1fd3a2cc2816c43808b26edc0c51511d4f716cf022d936', 837651, 'BSD-3 or CC BY 3.0') },
  pt: { name: 'Portuguese', lang: 'pt', ...book('pt', '4.0.0', '644a05af5c6d2c16eea1093c7ac4c14b45637170cf5b3dd1c07ae0f13256b54d', 1386541, 'LGPL-3 or MPL-2.0') },
  pl: { name: 'Polish', lang: 'pl', ...book('pl', '2.0.0', '03a119f53a76960dce47a7b8c801cc33c62aa9de0d9c9137c5fa77cc4f18325d', 1148537, 'GPL-3, LGPL-3, MPL-2.0 or Apache-2.0') },
  sv: { name: 'Swedish', lang: 'sv', ...book('sv', '4.0.0', 'bbecca87cf98c9902d0cd1b0f9b373ac6d1410a78ade851ea453a7b922e7164f', 741419, 'LGPL-3') },
  da: { name: 'Danish', lang: 'da', ...book('da', '6.0.0', '4fc4c6a355a9fdd6297a9366f7c236b5443aba6a3f5a4d4fc4c90ae73c63db24', 878411, 'GPL-2, LGPL-2.1 or MPL-1.1') },
};
const FEW = 38000;

const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** "the 22761659" on every line, most used first. */
const wordList = (text) => text.split('\n').slice(0, FEW).map((l) => l.split(' ')[0].trim()).filter((w) => /^[\p{L}\p{M}][\p{L}\p{M}'’-]*$/u.test(w));

/** The two files of a dictionary out of its .tgz. Nothing is written to a folder, so no name in it can lead anywhere. */
function unpack(tgz) {
  const tar = zlib.gunzipSync(tgz, { maxOutputLength: 64e6 }), found = {};
  for (let at = 0; at + 512 <= tar.length;) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, ''), size = parseInt(tar.toString('latin1', at + 124, at + 136).replace(/\0.*$/s, '').trim() || '0', 8);
    if (!name) break;
    if (/^package\/index\.(aff|dic)$/.test(name)) found[name.slice(-3)] = tar.toString('utf8', at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  if (!found.aff || !found.dic) throw new Error('That dictionary is not complete.');
  return found;
}

class Dictionaries {
  constructor({ dir, assets = path.join(__dirname, '../../../assets/dictionaries'), fetch } = {}) {
    Object.assign(this, { dir, assets, fetch });
    this.busy = new Map();
  }

  pathOf(id) { const b = BOOKS[id]; return b && path.join(b.here ? this.assets : this.dir, b.file); }
  has(id) { return !!BOOKS[id] && (BOOKS[id].here || fs.existsSync(this.pathOf(id))); }

  /** @returns [{ id, name, here: ready to use, own: came with Bob, bytes: what fetching it takes }] */
  list() {
    return Object.entries(BOOKS).map(([id, b]) => ({ id, name: b.name, here: this.has(id), own: !!b.here, bytes: b.bytes + (b.here ? 0 : WORDS[b.lang].bytes), licence: b.licence, busy: this.busy.has(id) }));
  }

  get(id, { signal, progress } = {}) {
    if (!BOOKS[id]) return Promise.reject(new Error('I don’t have a dictionary for that language.'));
    if (this.has(id)) return Promise.resolve();
    if (!this.busy.has(id)) this.busy.set(id, this.#get(BOOKS[id], signal, progress).finally(() => this.busy.delete(id)));
    return this.busy.get(id);
  }

  async #get(b, signal, progress) {
    const all = [b, WORDS[b.lang]], whole = all.reduce((n, f) => n + f.bytes, 0), got = [];
    let done = 0;
    for (const f of all) {
      const quit = AbortSignal.any([AbortSignal.timeout(120e3), ...(signal ? [signal] : [])]);
      let r;
      try { r = await this.fetch(f.url, { signal: quit, credentials: 'omit' }); } catch (e) { if (signal?.aborted) throw e; throw new Error('I couldn’t reach the place where the dictionary is. Check the internet connection and try again.'); }
      if (!r.ok) throw new Error(`The dictionary isn’t there right now (${r.status}). Try again later.`);
      const parts = [];
      let size = 0;
      for await (const p of r.body) {
        size += p.length;
        if (size > f.bytes) break;
        parts.push(Buffer.from(p));
        progress?.((done + size) / whole);
      }
      const bytes = Buffer.concat(parts);
      if (size !== f.bytes || hashOf(bytes) !== f.sha256) throw new Error('What came isn’t the dictionary I know, so I didn’t keep it.');
      done += size;
      got.push([f, bytes]);
    }
    fs.mkdirSync(this.dir, { recursive: true });
    // The word list first: a dictionary that is there counts as complete.
    for (const [f, bytes] of got.reverse()) {
      const to = path.join(this.dir, f.file);
      fs.writeFileSync(`${to}.part`, bytes);
      fs.renameSync(`${to}.part`, to);
    }
  }

  drop(id) {
    const b = BOOKS[id];
    if (!b || b.here) return false;
    for (const f of [b.file, WORDS[b.lang].file]) fs.rmSync(path.join(this.dir, f), { force: true });
    return true;
  }

  /** Where the worker finds them. */
  sources(ids) {
    return ids.filter((id) => this.has(id)).map((id) => ({ id, lang: BOOKS[id].lang, book: this.pathOf(id), words: BOOKS[id].here ? path.join(this.assets, 'en-words.txt.gz') : path.join(this.dir, WORDS[BOOKS[id].lang].file) }));
  }
}

/** Reads them, in the worker: about a tenth of a second for each. */
function read(sources) {
  const { Hunspell } = require('./hunspell'), { Speller } = require('./words');
  const books = [], words = {};
  for (const s of sources) {
    const { aff, dic } = unpack(fs.readFileSync(s.book));
    books.push({ id: s.id, dict: new Hunspell(aff, dic) });
    if (words[s.lang]) continue;
    try { const raw = fs.readFileSync(s.words); words[s.lang] = s.words.endsWith('.gz') ? zlib.gunzipSync(raw).toString('utf8').split('\n') : wordList(raw.toString('utf8')); } catch { /* the dictionary works without it, only its suggestions are in a poorer order */ }
  }
  return new Speller(books, words);
}

module.exports = { Dictionaries, BOOKS, WORDS, hashOf, wordList, unpack, read };
