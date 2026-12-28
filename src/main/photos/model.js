'use strict';
// What photo search has to fetch once, from whom, and how it is checked. Every file stands at an address that does not
// change, and its fingerprint is written down here: one that is not exactly the known file is thrown away.
//
//   TinyCLIP ViT-45M/32 Text-18M   Microsoft, MIT. Compares pictures with sentences
//   the list of pieces of words    OpenAI (CLIP), MIT. Part of the same
//   YuNet                          Shiqi Yu, MIT. Finds faces; only for face groups
//   SFace                          Zhong et al., Apache 2.0. Tells faces apart; only for face groups
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ZOO = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models';
const FILES = {
  sight: { url: 'https://github.com/wkcn/TinyCLIP-model-zoo/releases/download/checkpoints/TinyCLIP-auto-ViT-45M-32-Text-18M-LAIONYFCC400M.pt', size: 177288677, sha: 'da460de77a27162d279f98566df1b4fbd25a38cbd23b69ede15c5db13debb368', for: 'photos' },
  words: { url: 'https://raw.githubusercontent.com/openai/CLIP/d05afc436d78f1c48dc0dbf8e5980a9d471f35f6/clip/bpe_simple_vocab_16e6.txt.gz', size: 1356917, sha: '924691ac288e54409236115652ad4aa250f48203de50a9e4722a6ecd48d6804a', for: 'photos', to: 'words.gz' },
  find: { url: `${ZOO}/face_detection_yunet/face_detection_yunet_2023mar.onnx`, size: 232589, sha: '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4', for: 'faces', to: 'face-find.onnx' },
  tell: { url: `${ZOO}/face_recognition_sface/face_recognition_sface_2021dec.onnx`, size: 38696353, sha: '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79', for: 'faces', to: 'face-tell.onnx' },
};
const HOSTS = /(?:^|\.)(?:github\.com|githubusercontent\.com)$/;
/** What is there once it is ready. The first is made into four, see net.js. */
const READY = { photos: ['sight.onnx', 'text.onnx', 'rows.bin', 'usual.bin', 'words.gz'], faces: ['face-find.onnx', 'face-tell.onnx'] };
const MADE = 1; // counted up when the plan of the network changes: then the download has to be made ready anew
const STILL_MS = 45e3; // without a byte for so long, the line is dead

const bytes = (what) => Object.values(FILES).filter((f) => f.for === what).reduce((n, f) => n + f.size, 0);
/** "179 MB", as Windows would count and say it */
const size = (what) => `${Math.round(bytes(what) / 1e6)} MB`;
const plain = (text, more) => Object.assign(new Error(text), { plain: true, ...more });

class Models {
  /** @param deps { dir, fetch, unpack(from, to) => makes the two networks of the download, in a process of its own } */
  constructor({ dir, fetch, unpack }) {
    Object.assign(this, { dir, fetch, unpack, going: new Map() });
  }

  file(name) {
    return path.join(this.dir, name);
  }

  /** Whether all of it is on this PC and ready. */
  has(what) {
    try {
      const mark = JSON.parse(fs.readFileSync(this.file(`${what}.json`), 'utf8'));
      return mark.made === MADE && READY[what].every((f) => fs.statSync(this.file(f)).size === mark.sizes[f]);
    } catch {
      return false;
    }
  }

  /** @param report ({ part: 0 to 1, step: 'fetch' or 'ready' }) */
  get(what, { report = () => {}, signal } = {}) {
    if (this.has(what)) return Promise.resolve();
    const had = this.going.get(what);
    if (had) return had;
    const mine = this.fetchAll(what, report, signal).finally(() => this.going.delete(what));
    this.going.set(what, mine);
    return mine;
  }

  async fetchAll(what, report, signal) {
    await fs.promises.mkdir(this.dir, { recursive: true });
    const all = Object.values(FILES).filter((f) => f.for === what).reverse(), whole = bytes(what); // the small one first
    let done = 0;
    for (const f of all) {
      await this.one(f, (n) => report({ part: (done + n) / whole, step: 'fetch' }), signal);
      done += f.size;
    }
    signal?.throwIfAborted();
    report({ part: 1, step: 'ready' });
    if (what === 'photos') {
      const from = this.file('photos.part');
      await this.unpack(from, this.dir, signal);
      await fs.promises.rm(from, { force: true });
    }
    const sizes = {};
    for (const f of READY[what]) sizes[f] = (await fs.promises.stat(this.file(f))).size;
    await fs.promises.writeFile(this.file(`${what}.json`), JSON.stringify({ made: MADE, sizes }));
  }

  /** One file. What has come already is not fetched again after a break. */
  async one(f, came, signal) {
    const to = this.file(f.to || 'photos.part'), part = `${to}.new`;
    if (await this.right(to, f)) return came(f.size);
    let have = (await fs.promises.stat(part).catch(() => null))?.size || 0;
    if (have > f.size) (have = 0), await fs.promises.rm(part, { force: true });
    if (have < f.size) {
      const still = new AbortController(), stop = AbortSignal.any([still.signal, ...(signal ? [signal] : [])]);
      let timer;
      const alive = () => (clearTimeout(timer), (timer = setTimeout(() => still.abort(), STILL_MS)));
      alive();
      let out = null;
      try {
        const r = await this.fetch(f.url, { signal: stop, credentials: 'omit', ...(have && { headers: { Range: `bytes=${have}-` } }) });
        if (r.url && !HOSTS.test(new URL(r.url).hostname)) throw plain('The download came from somewhere else than it should, so I left it.');
        if (!r.ok || !r.body) throw plain(`The place where it is kept doesn’t answer (${r.status}). Please try again later.`);
        if (have && r.status !== 206) have = 0; // it begins again from the start
        out = await fs.promises.open(part, have ? 'a' : 'w', 0o600);
        came(have);
        for await (const b of r.body) {
          alive();
          if ((have += b.length) > f.size) throw plain('What came is not the file that I know, so I left it.', { bad: true });
          await out.write(b);
          came(have);
        }
      } catch (e) {
        if (signal?.aborted) throw signal.reason;
        if (e.bad) await out?.close().catch(() => {}), (out = null), await fs.promises.rm(part, { force: true });
        if (e.code === 'ENOSPC') throw plain('There is no room for the download on your disk.');
        throw e.plain ? e : plain('The download stopped halfway. Check your connection and try again; what has come already is kept.');
      } finally {
        clearTimeout(timer);
        await out?.close();
      }
      if (have < f.size) throw plain('The download stopped halfway. Try again; what has come already is kept.');
    }
    if (!(await this.right(part, f))) {
      await fs.promises.rm(part, { force: true });
      throw plain('What came is not the file that I know, so I threw it away. Please try again.');
    }
    await fs.promises.rename(part, to);
  }

  async right(file, f) {
    const s = await fs.promises.stat(file).catch(() => null);
    if (s?.size !== f.size) return false;
    const h = crypto.createHash('sha256');
    for await (const b of fs.createReadStream(file, { highWaterMark: 1 << 20 })) h.update(b);
    return h.digest('hex') === f.sha;
  }

  /** Away with it, also with a download that was not finished. */
  async drop(what) {
    const names = what === 'photos' ? [...READY.photos, 'photos.json', 'photos.part', 'photos.part.new', 'words.gz.new'] : [...READY.faces, 'faces.json', ...READY.faces.map((f) => `${f}.new`)];
    for (const f of names) await fs.promises.rm(this.file(f), { force: true, maxRetries: 5, retryDelay: 150 });
  }
}

module.exports = { Models, FILES, READY, bytes, size };
