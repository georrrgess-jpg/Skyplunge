'use strict';
// PDFs with a password. With the right one the file is opened, and the copy that is made of it gets the same password
// again. Without it nothing is read: there is no guessing here. Only the way of the PDF standard with a password is known
// (RC4 and AES); files that are locked with a certificate stay closed.
const crypto = require('crypto');

const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex');
const md5 = (...parts) => crypto.createHash('md5').update(Buffer.concat(parts)).digest();

/** Written out here, as the libraries under Electron have left it behind. */
function rc4(key, data) {
  const s = new Uint8Array(256), out = Buffer.alloc(data.length);
  for (let i = 0; i < 256; i++) s[i] = i;
  for (let i = 0, j = 0; i < 256; i++) (j = (j + s[i] + key[i % key.length]) & 255), ([s[i], s[j]] = [s[j], s[i]]);
  for (let k = 0, i = 0, j = 0; k < data.length; k++) {
    i = (i + 1) & 255;
    const a = s[i];
    j = (j + a) & 255;
    const b = s[j];
    (s[i] = b), (s[j] = a);
    out[k] = data[k] ^ s[(a + b) & 255];
  }
  return out;
}
function aes(way, key, iv, data, pad = false) {
  const c = crypto[way === 'open' ? 'createDecipheriv' : 'createCipheriv'](`aes-${key.length * 8}-${iv ? 'cbc' : 'ecb'}`, key, iv).setAutoPadding(pad);
  return Buffer.concat([c.update(data), c.final()]);
}
/** What follows its own first sixteen bytes. The filling at the end is taken away by hand: many writers get it wrong. */
function unaes(key, data) {
  const whole = data.length - (data.length % 16);
  if (whole < 32) return Buffer.alloc(0);
  const out = aes('open', key, data.subarray(0, 16), data.subarray(16, whole)), n = out.at(-1);
  return n >= 1 && n <= 16 ? out.subarray(0, out.length - n) : out;
}

/** The long hash of the newest kind (revision 6), or the short one before it (5). */
function hash2(password, salt, extra, revision) {
  let k = crypto.createHash('sha256').update(Buffer.concat([password, salt, extra])).digest();
  if (revision < 6) return k;
  for (let i = 0, last = 0; i < 64 || last > i - 32; i++) {
    const one = Buffer.concat([password, k, extra]), e = aes('lock', k.subarray(0, 16), k.subarray(16, 32), Buffer.concat(Array(64).fill(one)));
    let sum = 0;
    for (let j = 0; j < 16; j++) sum += e[j];
    k = crypto.createHash(['sha256', 'sha384', 'sha512'][sum % 3]).update(e).digest();
    last = e.at(-1);
  }
  return k.subarray(0, 32);
}

const legacy = (s) => Buffer.from(String(s), 'latin1');
const modern = (s) => Buffer.from(String(s).normalize('NFKC'), 'utf8').subarray(0, 127);

/**
 * @param d what the file says about its lock: { v, r, length, o, u, oe, ue, p, id, metadata, cfm }
 * @returns { key, as: 'user' | 'owner', user } or null when it is not the password. With the owner's, `user` is the other one where the file tells it
 */
function unlock(d, password = '') {
  if (d.r >= 5) {
    const pw = modern(password), u = d.u.subarray(0, 48), o = d.o.subarray(0, 48);
    if (hash2(pw, o.subarray(32, 40), u, d.r).equals(o.subarray(0, 32))) return { as: 'owner', key: aes('open', hash2(pw, o.subarray(40, 48), u, d.r), Buffer.alloc(16), d.oe.subarray(0, 32)) };
    if (hash2(pw, u.subarray(32, 40), Buffer.alloc(0), d.r).equals(u.subarray(0, 32))) return { as: 'user', key: aes('open', hash2(pw, u.subarray(40, 48), Buffer.alloc(0), d.r), Buffer.alloc(16), d.ue.subarray(0, 32)) };
    return null;
  }
  const n = d.r === 2 ? 5 : d.length / 8, padded = (b) => Buffer.concat([b, PAD]).subarray(0, 32), p = Buffer.alloc(4);
  p.writeInt32LE(d.p | 0);
  const keyOf = (pw) => {
    let k = md5(padded(pw), d.o.subarray(0, 32), p, d.id, ...(d.r >= 4 && !d.metadata ? [Buffer.alloc(4, 255)] : []));
    if (d.r >= 3) for (let i = 0; i < 50; i++) k = md5(k.subarray(0, n));
    return k.subarray(0, n);
  };
  const fits = (key) => {
    if (d.r === 2) return rc4(key, PAD).equals(d.u.subarray(0, 32));
    let x = rc4(key, md5(PAD, d.id));
    for (let i = 1; i <= 19; i++) x = rc4(key.map((b) => b ^ i), x);
    return x.equals(d.u.subarray(0, 16));
  };
  // The owner's password hides the user's one.
  let k = md5(padded(legacy(password)));
  if (d.r >= 3) for (let i = 0; i < 50; i++) k = md5(k);
  k = k.subarray(0, n);
  let theirs = d.o.subarray(0, 32);
  if (d.r === 2) theirs = rc4(k, theirs);
  else for (let i = 19; i >= 0; i--) theirs = rc4(k.map((b) => b ^ i), theirs);
  const owner = keyOf(theirs), user = keyOf(legacy(password));
  if (password && fits(owner)) {
    // The word that everybody else opens it with. It ends where the filling begins.
    let end = 0;
    while (end < 32 && !theirs.subarray(end).equals(PAD.subarray(0, 32 - end))) end++;
    return { as: 'owner', key: owner, user: theirs.toString('latin1', 0, end) };
  }
  return fits(user) ? { as: 'user', key: user } : null;
}

/** The key for one thing in the file. */
function keyFor(key, num, gen, method) {
  if (method === 'AESV3') return key;
  const tail = Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255]);
  return md5(key, tail, ...(method === 'AESV2' ? [Buffer.from('sAlT')] : [])).subarray(0, Math.min(16, key.length + 5));
}
function open(key, num, gen, method, data) {
  if (method === 'Identity') return data;
  const k = keyFor(key, num, gen, method);
  return method === 'V2' ? rc4(k, data) : unaes(k, data);
}

/** What of the lock says what is allowed, so that nobody can change that by hand. */
function permits(key, p) {
  const perms = Buffer.alloc(16);
  perms.writeInt32LE(p | 0);
  perms.fill(255, 4, 8);
  perms.write('Tadb', 8, 'latin1');
  crypto.randomFillSync(perms, 12);
  return aes('lock', key, null, perms);
}
/** A new lock with this password, of the newest kind. @param owner the word that opens all of it: one nobody knows, when they only had the other  @returns { key, o, u, oe, ue, perms } */
function lock(password, p, owner = password) {
  const key = crypto.randomBytes(32), none = Buffer.alloc(0), zero = Buffer.alloc(16);
  const half = (word, extra) => {
    const pw = modern(word);
    const a = crypto.randomBytes(8), b = crypto.randomBytes(8);
    return [Buffer.concat([hash2(pw, a, extra, 6), a, b]), aes('lock', hash2(pw, b, extra, 6), zero, key)];
  };
  const [u, ue] = half(password, none), [o, oe] = half(owner, u);
  return { r: 6, key, o, u, oe, ue, perms: permits(key, p) };
}
function seal(key, data) {
  const iv = crypto.randomBytes(16);
  return Buffer.concat([iv, aes('lock', key, iv, data, true)]);
}

module.exports = { unlock, open, lock, permits, seal, rc4 };
