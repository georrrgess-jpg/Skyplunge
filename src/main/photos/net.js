'use strict';
// Runs the networks with ONNX Runtime: a sentence or a picture becomes a direction. Only the processes of the photo
// search load this (finder.js, eyes.js), never the main one.
const fs = require('fs');
const path = require('path');
const clip = require('./clip');
const { Words } = require('./words');

const ORT = path.join(__dirname, '..', '..', '..', 'node_modules', 'onnxruntime-web', 'dist', 'ort.wasm.min.js');
let runtime = null;
function ort() {
  if (runtime) return runtime;
  runtime = require(ORT); // by its place, since the package offers this file only to browsers
  runtime.env.wasm.numThreads = 1; // one core, so that the PC stays quiet and free
  runtime.env.logLevel = 'error';
  return runtime;
}
const load = async (file, effort = 'all') => ort().InferenceSession.create(await fs.promises.readFile(file), { graphOptimizationLevel: effort, logSeverityLevel: 3 });

/** Of length one. */
function unit(v) {
  let sum = 0;
  for (const x of v) sum += x * x;
  const k = 1 / Math.sqrt(sum || 1);
  return Float32Array.from(v, (x) => x * k);
}

/** The colors that the network was taught with, from bytes R, G, B. */
const MEAN = [0.48145466, 0.4578275, 0.40821073], SPREAD = [0.26862954, 0.26130258, 0.27577711];
const TABLE = MEAN.map((m, c) => Float32Array.from({ length: 256 }, (_, i) => (i / 255 - m) / SPREAD[c]));

class Sight {
  static async open(dir) {
    return Object.assign(new Sight(), { net: await load(path.join(dir, 'sight.onnx')) });
  }

  /** @param rgb 224 x 224 x 3 bytes */
  async one(rgb) {
    const n = clip.SIDE ** 2, x = new Float32Array(3 * n);
    for (let c = 0; c < 3; c++) for (let i = 0, k = c, t = TABLE[c]; i < n; i++, k += 3) x[c * n + i] = t[rgb[k]];
    const { vector } = await this.net.run({ dots: new (ort().Tensor)('float32', x, [1, 3, clip.SIDE, clip.SIDE]) });
    return unit(vector.data);
  }

  /** What is on a photo: its middle and all of it, pressed into a square, say more together than each alone. */
  async see(views) {
    const sum = new Float32Array(clip.OUT);
    for (const v of views) (await this.one(v)).forEach((x, i) => (sum[i] += x));
    return unit(sum);
  }
}

class Speech {
  static async open(dir) {
    const s = new Speech(), [net, gz] = await Promise.all([load(path.join(dir, 'text.onnx'), 'disabled'), fs.promises.readFile(path.join(dir, 'words.gz'))]);
    return Object.assign(s, { net, words: new Words(gz), rows: await fs.promises.open(path.join(dir, 'rows.bin'), 'r'), had: new Map() });
  }

  async one(sentence) {
    const had = this.had.get(sentence);
    if (had) return had;
    const { WIDE, HALF } = clip, ids = this.words.ids(sentence), x = new Float32Array(ids.length * WIDE), b = Buffer.alloc(WIDE * 2);
    for (let i = 0; i < ids.length; i++) {
      await this.rows.read(b, 0, b.length, ids[i] * b.length);
      for (let k = 0; k < WIDE; k++) x[i * WIDE + k] = HALF[b.readUInt16LE(k * 2)];
    }
    const { vector } = await this.net.run({ rows: new (ort().Tensor)('float32', x, [1, ids.length, WIDE]) }), v = unit(vector.data);
    if (this.had.size > 200) this.had.delete(this.had.keys().next().value);
    this.had.set(sentence, v);
    return v;
  }

  /** The middle of several ways to say one thing. */
  async say(sentences) {
    const sum = new Float32Array(clip.OUT);
    for (const s of sentences) (await this.one(s)).forEach((x, i) => (sum[i] += x));
    return unit(sum);
  }

  async close() {
    await this.rows.close();
  }
}

/** Joins the download with the plan. @param from the file as it came  @param to the folder */
async function unpack(from, to) {
  const get = clip.weights(await fs.promises.readFile(from));
  for (const [name, make] of [['sight.onnx', clip.sight], ['text.onnx', clip.text], ['rows.bin', clip.table]]) await fs.promises.writeFile(path.join(to, name), make(get));
  await usual(to);
}

/** The directions of the usual things (common.js), worked out once. */
async function usual(dir) {
  const { ways } = require('./find'), s = await Speech.open(dir), all = [];
  for (const c of require('./common')) all.push(await s.say(ways(c)));
  await s.close();
  await fs.promises.writeFile(path.join(dir, 'usual.bin'), Buffer.concat(all.map((v) => Buffer.from(v.buffer))));
}

module.exports = { ort, load, unit, Sight, Speech, unpack };
