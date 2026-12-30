'use strict';
// Opens a PDF to change it, and writes the copy. With pdf-lib for the parts of the file, and with ./crypt.js for one that has
// a password: that is asked for and never guessed, what its owner has forbidden stays forbidden, and the copy is as locked
// as the original was.
const { unlock, open: decrypt, lock, permits, seal } = require('./crypt');

let lib = null;
function pdfLib() {
  try {
    return (lib ??= require('pdf-lib/dist/pdf-lib.min.js'));
  } catch {
    throw new Error('the part of me that changes PDFs is missing; install me once more');
  }
}
const said = (message, code) => Object.assign(new Error(message), { said: true, ...(code && { code }) });

/** What the owner of a locked file may have forbidden, by the bits of the standard. */
const MAY = { change: 8, pages: 8 | 1024, fill: 8 | 32 | 256, copy: 16 };
const FORBID = { change: 'changes', pages: 'changes to its pages', fill: 'filling it in or writing on it', copy: 'taking its text out' };

const word = (s) => [...s].map((c) => c.charCodeAt(0));
const ENDOBJ = word('endobj');

/** Every object, with those that are packed together still packed when the file is locked. */
async function parse(bytes) {
  const { PDFParser, PDFName, PDFRawStream, PDFObjectStreamParser, PDFXRefStreamParser } = pdfLib(), N = (s) => PDFName.of(s);
  const parser = PDFParser.forBytesWithOptions(bytes, Infinity, false, false), packed = [], at = new Map();
  let count = 0;
  parser.parseIndirectObject = async function () {
    const ref = this.parseIndirectObjectHeader();
    this.skipWhitespaceAndComments();
    const o = this.parseObject();
    this.skipWhitespaceAndComments();
    this.matchKeyword(ENDOBJ);
    count++;
    const type = o instanceof PDFRawStream && o.dict.lookup(N('Type'));
    if (type === N('XRef')) PDFXRefStreamParser.forStream(o).parseIntoContext();
    else {
      if (type === N('ObjStm')) packed.push({ o, ref, count });
      this.context.assign(ref, o);
      at.set(ref.tag, count);
    }
    return ref;
  };
  const context = await parser.parseDocument();
  /** Takes the packed ones out. What came later in the file counts, whichever way it was written. */
  context.unpack = async () => {
    for (const { o, ref, count: n } of packed) {
      const assign = context.assign;
      context.assign = (r, v) => {
        if ((at.get(r.tag) || 0) > n) return;
        at.set(r.tag, n);
        assign.call(context, r, v);
      };
      try {
        await PDFObjectStreamParser.forStream(o, () => false).parseIntoContext();
      } catch {
        context.hurt = true;
      } finally {
        delete context.assign;
      }
      if (context.lookup(ref) === o) context.delete(ref);
    }
  };
  return context;
}

const bytesOf = (s) => Buffer.from(s.asBytes());

/** What the file says about its lock. */
function lockOf(context) {
  const { PDFName, PDFDict, PDFArray, PDFNumber, PDFBool, PDFString, PDFHexString } = pdfLib(), N = (s) => PDFName.of(s);
  const e = context.lookup(context.trailerInfo.Encrypt);
  if (!(e instanceof PDFDict)) return null;
  const num = (k, or = 0) => { const v = e.lookup(N(k)); return v instanceof PDFNumber ? v.asNumber() : or; };
  const str = (k) => { const v = e.lookup(N(k)); return v instanceof PDFString || v instanceof PDFHexString ? bytesOf(v) : Buffer.alloc(0); };
  if (e.lookup(N('Filter')) !== N('Standard')) throw said('is locked with a certificate or by another program, which I can’t open', 'closed');
  const v = num('V'), r = num('R'), ids = context.lookup(context.trailerInfo.ID), id = ids instanceof PDFArray && ids.size() ? ids.lookup(0) : null;
  const method = (k) => {
    if (v < 4) return 'V2';
    const name = e.lookup(N(k)), filters = e.lookup(N('CF')), f = name && filters instanceof PDFDict ? filters.lookup(name) : null;
    return name === N('Identity') || !name ? 'Identity' : f instanceof PDFDict ? f.lookup(N('CFM'))?.decodeText?.() || 'Identity' : 'Identity';
  };
  if (![1, 2, 4, 5].includes(v) || r < 2 || r > 6) throw said('is locked in a way that I don’t know', 'closed');
  const kept = e.lookup(N('EncryptMetadata'));
  return { v, r, length: v === 1 ? 40 : v === 4 ? 128 : num('Length', 40), o: str('O'), u: str('U'), oe: str('OE'), ue: str('UE'), p: num('P'), id: id?.asBytes ? bytesOf(id) : Buffer.alloc(0), metadata: !(kept instanceof PDFBool && !kept.asBoolean()), streams: method('StmF'), strings: method('StrF') };
}

/** Changes every string and stream in place. @param fn(kind, bytes, num, gen) => bytes */
function through(context, fn, { skip = () => false } = {}) {
  const { PDFDict, PDFArray, PDFStream, PDFRawStream, PDFString, PDFHexString } = pdfLib();
  const hex = (b) => PDFHexString.of(Buffer.from(b).toString('hex'));
  for (const [ref, o] of context.enumerateIndirectObjects()) {
    if (skip(ref, o)) continue;
    const { objectNumber: n, generationNumber: g } = ref, isText = (v) => v instanceof PDFString || v instanceof PDFHexString;
    const walk = (v) => {
      if (v instanceof PDFStream) walk(v.dict);
      else if (v instanceof PDFDict) for (const [k, x] of v.entries()) isText(x) ? v.set(k, hex(fn('text', bytesOf(x), n, g))) : walk(x);
      else if (v instanceof PDFArray) for (let i = 0; i < v.size(); i++) { const x = v.get(i); isText(x) ? v.set(i, hex(fn('text', bytesOf(x), n, g))) : walk(x); }
    };
    if (isText(o)) context.assign(ref, hex(fn('text', bytesOf(o), n, g)));
    else {
      walk(o);
      if (o instanceof PDFStream) context.assign(ref, PDFRawStream.of(o.dict, new Uint8Array(fn('stream', Buffer.from(o.getContents()), n, g, o))));
    }
  }
}

/**
 * @param name how to call it when something is wrong  @param need what will be done with it: a key of MAY, or 'own' to look once more at what I have just written
 * @returns a document of pdf-lib. `doc.lock` is there when it has a password: { password, as: 'user' | 'owner', user, p }, the one that was typed and, with the owner's, the other one
 */
async function open(bytes, name = 'that PDF', { password = '', need = 'change' } = {}) {
  const { PDFDocument, PDFName, PDFDict } = pdfLib(), N = (s) => PDFName.of(s);
  bytes = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(1024, bytes.byteLength)).includes('%PDF-')) throw said(`“${name}” is not a real PDF inside`, 'unreal');
  let doc, lockd = null;
  try {
    const context = await parse(bytes), d = context.trailerInfo.Encrypt ? lockOf(context) : null;
    if (d) {
      const got = unlock(d, password);
      if (!got) throw said(password ? `that is not the password of “${name}”` : `“${name}” is protected with a password, so I need that first`, 'locked');
      if (got.as === 'user' && need !== 'own' && !(d.p & MAY[need])) throw said(`the owner of “${name}” has locked it against ${FORBID[need]}. It needs the owner’s password`, 'owner');
      const own = context.trailerInfo.Encrypt, meta = N('Metadata'), crypt = N('Crypt');
      through(context, (kind, data, n, g, o) => {
        if (kind === 'stream' && ((!d.metadata && o.dict.lookup(N('Type')) === meta) || JSON.stringify(String(o.dict.lookup(N('Filter')) || '')).includes(String(crypt)))) return data;
        return decrypt(got.key, n, g, kind === 'stream' ? d.streams : d.strings, data);
      }, { skip: (ref) => ref === own });
      if (own?.tag) context.delete(own);
      context.trailerInfo.Encrypt = undefined;
      lockd = { password, as: got.as, p: d.p };
      // The newest kind keeps both passwords beside the key and not in it: the same lock can go on the copy, also where only
      // one of the two is known. The older kind tells its owner the other one.
      if (d.r >= 5) lockd.keep = { r: d.r, key: got.key, o: d.o.subarray(0, 48), u: d.u.subarray(0, 48), oe: d.oe.subarray(0, 32), ue: d.ue.subarray(0, 32), perms: permits(got.key, d.p) };
      else if (got.as === 'owner') lockd.user = got.user;
    }
    await context.unpack();
    if (!(context.lookup(context.trailerInfo.Root) instanceof PDFDict)) {
      const root = context.enumerateIndirectObjects().findLast(([, o]) => o instanceof PDFDict && o.lookup(N('Type')) === N('Catalog'));
      if (root) context.trailerInfo.Root = root[0];
    }
    doc = new PDFDocument(context, false, false);
    doc.getPageCount();
    doc.getPages();
  } catch (e) {
    if (e.said) throw /^(?:is|has) /.test(e.message) ? said(`“${name}” ${e.message}`, e.code) : e;
    throw said(`“${name}” is damaged, so I can’t read it`, 'damaged');
  }
  if (!doc.getPageCount()) throw said(`“${name}” has no pages`, 'empty');
  if (lockd) doc.lock = lockd;
  return doc;
}

/** Written anew from the first byte to the last, so that nothing of what was there before hangs on behind. */
/** Some programs count how often a number was used anew. Not every reader finds such an object again once it is packed. */
function afresh(context) {
  const { PDFRef, PDFDict, PDFArray, PDFStream } = pdfLib(), old = context.enumerateIndirectObjects().filter(([ref]) => ref.generationNumber > 0);
  if (!old.length) return;
  const to = new Map();
  for (const [ref, it] of old) {
    to.set(ref.tag, context.register(it));
    context.delete(ref);
  }
  const now = (v) => (v instanceof PDFRef ? to.get(v.tag) : walk(v));
  const walk = (it) => {
    if (it instanceof PDFStream) it = it.dict;
    if (it instanceof PDFDict) { for (const [k, v] of it.entries()) { const n = now(v); if (n) it.set(k, n); } } else if (it instanceof PDFArray) for (let i = 0; i < it.size(); i++) { const n = now(it.get(i)); if (n) it.set(i, n); }
  };
  for (const [, it] of context.enumerateIndirectObjects()) walk(it);
  for (const [k, v] of Object.entries(context.trailerInfo)) { const n = v && now(v); if (n) context.trailerInfo[k] = n; }
}

async function save(doc) {
  afresh(doc.context);
  // What the owner has forbidden is forbidden in the copy too, also when nobody needs a password to read it.
  const locked = doc.lock && (doc.lock.password || doc.lock.as === 'user');
  if (!locked) return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: Infinity });
  const { PDFWriter, PDFName, PDFNumber, PDFHexString, PDFBool } = pdfLib(), { context } = doc, { password: known = '', user = known, as, p, keep } = doc.lock, l = keep || lock(user, p, as === 'user' ? require('crypto').randomBytes(24).toString('hex') : known);
  await doc.flush();
  through(context, (kind, data) => seal(l.key, data));
  const hex = (b) => PDFHexString.of(b.toString('hex'));
  const filter = context.obj({ CFM: 'AESV3', AuthEvent: 'DocOpen', Length: 32 });
  const dict = context.obj({ Filter: 'Standard', V: 5, R: l.r, Length: 256, CF: { StdCF: filter }, StmF: 'StdCF', StrF: 'StdCF' });
  for (const [k, v] of Object.entries({ O: hex(l.o), U: hex(l.u), OE: hex(l.oe), UE: hex(l.ue), Perms: hex(l.perms), P: PDFNumber.of(doc.lock.p | 0), EncryptMetadata: PDFBool.True })) dict.set(PDFName.of(k), v);
  context.trailerInfo.Encrypt = context.register(dict);
  if (!context.trailerInfo.ID) {
    const id = hex(require('crypto').randomBytes(16));
    context.trailerInfo.ID = context.obj([id, id]);
  }
  return PDFWriter.forContext(context, Infinity).serializeToBuffer();
}

module.exports = { open, save, pdfLib, said };
