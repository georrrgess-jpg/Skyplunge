'use strict';
// The network that turns a picture and a sentence into directions that can be compared. The weights are those of
// TinyCLIP (see model.js); here they are read from the file as it was published and joined with the plan of the network,
// so that ONNX Runtime can run it. It happens once, after the download, and takes a few seconds.
//
// The file is a zip archive with one entry per block of weights. The names and shapes are known, so nothing in it is
// ever run or interpreted, and one that does not fit is refused.
const { Plan } = require('./onnx');

const SIDE = 224, PATCH = 32, OUT = 512, WORDS = 49408, LONGEST = 77, HEAD = 64;
const MS = { _domain: 'com.microsoft' };
/** How wide each half is, and for every layer how much of it looks around and how much thinks. The authors have cut the layers down one by one. */
const SHAPE = {
  sight: { wide: 545, layers: [[192, 960], [128, 2489], [256, 2204], [576, 2420], [640, 2692], [640, 2838], [768, 2664], [768, 2687], [768, 1951], [768, 1920], [768, 1248], [768, 1280]] },
  text: { wide: 510, layers: [[512, 1401], [384, 929], [256, 898], [192, 942], [256, 809], [256, 807], [384, 761], [192, 667], [192, 654], [320, 641], [320, 500], [512, 1074]] },
};

/** What is in the file, in its order: [name, ...shape] */
function contents({ sight, text } = SHAPE) {
  const block = (at, w, [n, m]) => [
    [`${at}.ln_1.weight`, w], [`${at}.ln_1.bias`, w], [`${at}.attn.in_proj_weight`, 3 * n, w], [`${at}.attn.in_proj_bias`, 3 * n], [`${at}.attn.out_proj.weight`, w, n], [`${at}.attn.out_proj.bias`, w],
    [`${at}.ln_2.weight`, w], [`${at}.ln_2.bias`, w], [`${at}.mlp.c_fc.weight`, m, w], [`${at}.mlp.c_fc.bias`, m], [`${at}.mlp.c_proj.weight`, w, m], [`${at}.mlp.c_proj.bias`, w],
  ];
  const layers = (at, { layers: all, wide }) => all.flatMap((l, i) => block(`${at}.${i}`, wide, l));
  return [
    ['scale'],
    ['sight.class', sight.wide], ['sight.position', (SIDE / PATCH) ** 2 + 1, sight.wide], ['sight.projection', sight.wide, OUT], ['sight.patches', sight.wide, 3, PATCH, PATCH], ['sight.ln_pre.weight', sight.wide], ['sight.ln_pre.bias', sight.wide],
    ...layers('sight', sight), ['sight.ln_post.weight', sight.wide], ['sight.ln_post.bias', sight.wide],
    ['text.position', LONGEST, text.wide], ['text.projection', text.wide, OUT], ...layers('text', text), ['text.words', WORDS, text.wide], ['text.ln_final.weight', text.wide], ['text.ln_final.bias', text.wide],
  ];
}

const other = () => new Error('the file for photo search is not the one I know');
/** The entries of a zip that was stored as it is: number → [where it lies, how long it is] */
function entries(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw other();
  const out = new Map();
  for (let at = buf.readUInt32LE(end + 16), n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50) throw other();
    const no = /\/data\/(\d+)$/.exec(buf.toString('utf8', at + 46, at + 46 + buf.readUInt16LE(at + 28))), from = buf.readUInt32LE(at + 42);
    if (no) {
      if (buf.readUInt16LE(at + 10) !== 0 || from + 30 > buf.length) throw other();
      out.set(Number(no[1]), [from + 30 + buf.readUInt16LE(from + 26) + buf.readUInt16LE(from + 28), buf.readUInt32LE(at + 24)]);
    }
    at += 46 + buf.readUInt16LE(at + 28) + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

/** @returns (name) => { data: the numbers in 16 bits each, shape } */
function weights(buf, list = contents()) {
  const at = entries(buf), where = new Map();
  if (at.size !== list.length) throw other();
  list.forEach(([name, ...shape], i) => {
    const [from, bytes] = at.get(i) || [];
    if (bytes !== 2 * shape.reduce((a, b) => a * b, 1) || from + bytes > buf.length) throw other();
    where.set(name, { from, bytes, shape });
  });
  return (name) => {
    const { from, bytes, shape } = where.get(name), data = new Uint16Array(bytes / 2);
    Buffer.from(data.buffer).set(buf.subarray(from, from + bytes)); // where it lies in the file need not be an even place
    return { data, shape };
  };
}

/** Rows and columns change places, which is how the network wants its tables. */
function turned({ data, shape: [r, c] }) {
  const out = new Uint16Array(data.length);
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[j * r + i] = data[i * c + j];
  return { data: out, shape: [c, r] };
}

/** What both halves are made of. The numbers stay as small as they came and are only made larger in memory. */
function pieces(plan, get, wide) {
  const fix = ({ data, shape }) => plan.op('Cast', [plan.fixed(data, shape, 'half')], { to: 1 });
  const table = (x, w, bias) => plan.op('Add', [plan.op('MatMul', [x, fix(w)]), fix(bias)]);
  const norm = (x, at) => plan.op('LayerNormalization', [x, fix(get(`${at}.weight`)), fix(get(`${at}.bias`))], { axis: -1, epsilon: { float: 1e-5 } });
  /** One of the three questions that a layer asks about each piece. */
  const third = (at, i, n) => {
    const all = get(`${at}.attn.in_proj_weight`).data, bias = get(`${at}.attn.in_proj_bias`).data;
    return [turned({ data: all.subarray(i * n * wide, (i + 1) * n * wide), shape: [n, wide] }), { data: bias.slice(i * n, (i + 1) * n), shape: [n] }];
  };
  const block = (x, at, [n], mask) => {
    const shape = plan.fixed([1, -1, n / HEAD, HEAD], [4], 'int64'), y = norm(x, `${at}.ln_1`);
    const [q, k, v] = [[0, 2, 1, 3], [0, 2, 3, 1], [0, 2, 1, 3]].map((perm, i) => plan.op('Transpose', [plan.op('Reshape', [table(y, ...third(at, i, n)), shape])], { perm }));
    let who = plan.op('Mul', [plan.op('MatMul', [q, k]), plan.fixed([1 / Math.sqrt(HEAD)], [])]);
    if (mask) who = plan.op('Add', [who, mask]);
    const seen = plan.op('Transpose', [plan.op('MatMul', [plan.op('Softmax', [who], { axis: -1 }), v])], { perm: [0, 2, 1, 3] });
    x = plan.op('Add', [x, table(plan.op('Reshape', [seen, plan.fixed([1, -1, n], [3], 'int64')]), turned(get(`${at}.attn.out_proj.weight`)), get(`${at}.attn.out_proj.bias`))]);
    const up = table(norm(x, `${at}.ln_2`), turned(get(`${at}.mlp.c_fc.weight`)), get(`${at}.mlp.c_fc.bias`));
    return plan.op('Add', [x, table(plan.op('Gelu', [up], MS), turned(get(`${at}.mlp.c_proj.weight`)), get(`${at}.mlp.c_proj.bias`))]);
  };
  return { fix, norm, block };
}

/** Pictures: `dots` [1, 3, 224, 224] → `vector` [1, 512] */
function sight(get, { wide, layers } = SHAPE.sight) {
  const plan = new Plan('sight'), { fix, norm, block } = pieces(plan, get, wide);
  const tiles = plan.op('Conv', ['dots', fix(get('sight.patches'))], { kernel_shape: [PATCH, PATCH], strides: [PATCH, PATCH] });
  const row = plan.op('Transpose', [plan.op('Reshape', [tiles, plan.fixed([1, wide, -1], [3], 'int64')])], { perm: [0, 2, 1] });
  const all = plan.op('Concat', [fix({ data: get('sight.class').data, shape: [1, 1, wide] }), row], { axis: 1 });
  let x = norm(plan.op('Add', [all, fix(get('sight.position'))]), 'sight.ln_pre');
  layers.forEach((l, i) => (x = block(x, `sight.${i}`, l)));
  const first = plan.op('Gather', [x, plan.fixed([0], [], 'int64')], { axis: 1 });
  plan.op('MatMul', [norm(first, 'sight.ln_post'), fix(get('sight.projection'))], { _to: 'vector' });
  return plan.file({ dots: ['float', [1, 3, SIDE, SIDE]] }, { vector: ['float', [1, OUT]] });
}

/** Sentences: `rows` [1, any number up to 77, 510], a row of the table of words for each piece and the end at the end → `vector` [1, 512]. Short ones take only as long as they are. */
function text(get, { wide, layers } = SHAPE.text) {
  const plan = new Plan('text'), { fix, norm, block } = pieces(plan, get, wide), ints = (...n) => plan.fixed(n, [n.length], 'int64');
  const long = plan.op('Slice', [plan.op('Shape', ['rows']), ints(1), ints(2)]);
  let x = plan.op('Add', ['rows', plan.op('Slice', [fix(get('text.position')), ints(0), long, ints(0)])]);
  // A word knows only those before it.
  const hidden = new Float32Array(LONGEST * LONGEST);
  for (let i = 0; i < LONGEST; i++) for (let j = i + 1; j < LONGEST; j++) hidden[i * LONGEST + j] = -1e9;
  const mask = plan.op('Slice', [plan.fixed(hidden, [LONGEST, LONGEST]), ints(0, 0), plan.op('Concat', [long, long], { axis: 0 }), ints(0, 1)]);
  layers.forEach((l, i) => (x = block(x, `text.${i}`, l, mask)));
  const last = plan.op('Gather', [norm(x, 'text.ln_final'), plan.fixed([-1], [], 'int64')], { axis: 1 });
  plan.op('MatMul', [last, fix(get('text.projection'))], { _to: 'vector' });
  return plan.file({ rows: ['float', [1, 'n', wide]] }, { vector: ['float', [1, OUT]] });
}

/** The table of words, more than half of the text part, stays on the disk: a sentence needs a handful of its 49,408 rows. */
const table = (get) => Buffer.from(get('text.words').data.buffer);

/** A number of 16 bits as it is written in the files. */
const HALF = (() => {
  const all = new Float32Array(65536);
  for (let h = 0; h < 65536; h++) {
    const e = (h >> 10) & 31, m = h & 1023, v = e ? (e === 31 ? NaN : 2 ** (e - 15) * (1 + m / 1024)) : 2 ** -14 * (m / 1024);
    all[h] = h & 32768 ? -v : v;
  }
  return all;
})();

module.exports = { table, HALF, WIDE: SHAPE.text.wide, SHAPE, contents, weights, sight, text, SIDE, OUT, LONGEST };
