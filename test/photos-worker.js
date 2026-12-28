'use strict';
// The process that keeps and searches photos, for tests without the 179 MB: only what turns words into directions is
// drawn by lot, always the same for the same words. Everything else is the real thing.
const net = require('../src/main/photos/net');

const say = async (list) => {
  let luck = [...list.join('|')].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 2147483647, 7);
  const next = () => ((luck = (luck * 16807) % 2147483647) / 2147483647) - 0.5, v = Float32Array.from({ length: 512 }, next), long = Math.hypot(...v);
  return v.map((x) => x / long);
};
net.Speech.open = async () => ({ say, close() {} });
require('../src/main/photos/worker');
