'use strict';
// Writes a neural network as an ONNX file. The weights that Bob downloads come without a plan of the network, and this
// is all that it takes to put the two together on the PC. See clip.js for the plan.

const TYPE = { float: 1, int64: 7, half: 10 };

function varint(n) {
  const out = [];
  let v = BigInt.asUintN(64, BigInt(n));
  do {
    out.push(Number(v & 127n) | (v > 127n ? 128 : 0));
    v >>= 7n;
  } while (v);
  return Buffer.from(out);
}
const size = (parts) => parts.reduce((n, p) => n + p.length, 0);
/** A field that holds bytes, words or another message. Pieces stay in a list, so that large ones are copied only once. */
const field = (no, value) => {
  const parts = Array.isArray(value) ? value.flat(Infinity) : [Buffer.from(value)];
  return [varint((no << 3) | 2), varint(size(parts)), ...parts];
};
const number = (no, n) => [varint(no << 3), varint(n)];
const real = (no, x) => {
  const b = Buffer.alloc(4);
  b.writeFloatLE(x);
  return [varint((no << 3) | 5), b];
};

const attribute = (name, v) => {
  const list = Array.isArray(v), text = typeof v === 'string', whole = !list && !text && Number.isInteger(v);
  return field(5, [
    field(1, name),
    ...(list ? v.map((n) => number(8, n)) : text ? [field(4, v)] : whole ? [number(3, v)] : [real(2, v.float ?? v)]),
    number(20, list ? 7 : text ? 3 : whole ? 2 : 1),
  ]);
};

class Plan {
  constructor(name) {
    this.name = name;
    this.nodes = [];
    this.weights = [];
    this.count = 0;
  }

  /** @returns the name of what comes out. `more` are settings; `_domain` for those that are not in the standard */
  op(kind, inputs, { _domain = '', _to = '', ...more } = {}) {
    const out = _to || `v${++this.count}`;
    this.nodes.push(field(1, [
      ...inputs.map((i) => field(1, i)), field(2, out), field(3, `n${this.nodes.length}`), field(4, kind),
      ...Object.entries(more).map(([k, v]) => attribute(k, v)), ...(_domain ? [field(7, _domain)] : []),
    ]));
    return out;
  }

  /** A fixed value: numbers or bytes with a shape. */
  fixed(data, shape, type = 'float') {
    const name = `w${this.weights.length}`;
    const bytes = data.buffer ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : Buffer.from((type === 'int64' ? BigInt64Array.from(data, BigInt) : type === 'float' ? Float32Array.from(data) : Uint16Array.from(data)).buffer);
    this.weights.push(field(5, [...shape.map((d) => number(1, d)), number(2, TYPE[type]), field(8, name), field(9, [bytes])]));
    return name;
  }

  /** @param inputs, outputs { name: [type, shape] }; a word in a shape stands for any length */
  file(inputs, outputs) {
    const about = (no) => ([name, [type, shape]]) => field(no, [field(1, name), field(2, [field(1, [number(1, TYPE[type]), field(2, shape.map((d) => field(1, [typeof d === 'string' ? field(2, d) : number(1, d)])))])])]);
    const graph = [...this.nodes, field(2, this.name), ...this.weights, ...Object.entries(inputs).map(about(11)), ...Object.entries(outputs).map(about(12))];
    const domain = (name, version) => field(8, [field(1, name), number(2, version)]);
    return Buffer.concat([number(1, 8), field(2, 'Bob'), field(7, graph), domain('', 17), domain('com.microsoft', 1)].flat(Infinity));
  }
}

module.exports = { Plan };
