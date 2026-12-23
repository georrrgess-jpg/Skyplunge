'use strict';
// The real models on recorded voices (test/voices, all of them synthetic): who wakes
// him, who does not, and by what name. The same code as in the hidden page, without
// a microphone. How often he is right in general was measured on hours of speech.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ort = require('onnxruntime-web');

const root = path.join(__dirname, '..'), asset = (name) => fs.readFileSync(path.join(root, 'assets', name));

/** The speech detector as in renderer/capture.js, which needs a page. */
async function detector() {
  const session = await ort.InferenceSession.create(asset('silero_vad.onnx'), { executionProviders: ['wasm'] }), sr = new ort.Tensor('int64', BigInt64Array.of(16000n), []);
  return {
    reset() {
      this.state = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]);
      this.input = new Float32Array(576);
    },
    async score(block) {
      this.input.copyWithin(0, 512);
      for (let i = 0; i < 512; i++) this.input[64 + i] = (block[Math.floor(i * 1.5)] + block[Math.ceil(i * 1.5)]) / 2;
      const out = await session.run({ input: new ort.Tensor('float32', this.input.slice(), [1, 576]), state: this.state, sr });
      this.state = out.stateN;
      return out.output.data[0];
    },
  };
}

/** A second of a quiet room, the clip, and a second more. @param gain how loud  @param hiss how loud the room is */
function* room(clip, { gain = 1, hiss = 0.0005 } = {}) {
  const wav = fs.readFileSync(path.join(__dirname, 'voices', `${clip}.wav`)).subarray(44), said = new Int16Array(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.length));
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * hiss;
  for (let at = -24000; at < said.length + 24000; at += 768) yield Float32Array.from({ length: 768 }, (_, i) => ((said[at + i] || 0) / 32768) * gain + noise());
}

test('recorded voices: “Hey Bob”, “Okay Bob” and “Wake up, Bob” wake him, quiet or strict, and “Hey Bobby” does not', async () => {
  ort.env.wasm.numThreads = 1;
  const { Spotter } = await import('../src/renderer/wake-spotter.js'), { NameListener } = await import('../src/renderer/wake.js'), { CALLS } = await import('../src/renderer/wake-calls.js');
  const spotter = await Spotter.load(ort, async (name) => asset(name)), listener = new NameListener(await detector(), spotter);
  const hears = async (clip, { ease, ...how } = {}) => {
    listener.set({ ease });
    listener.reset();
    for (const block of room(clip, how)) {
      const call = await listener.hear(block);
      if (call) return call;
    }
    return null;
  };
  for (const [clip, call] of [['call', 'hey'], ['okay', 'okay'], ['wakeup', 'wakeup']]) {
    for (const how of [{}, { gain: 0.08, hiss: 0.0003 }, { ease: 'strict' }]) assert.equal((await hears(clip, how))?.call, call, `${clip} ${JSON.stringify(how)}`);
  }
  for (const clip of ['bobby', 'talk']) for (const ease of ['strict', 'balanced']) assert.equal(await hears(clip, { ease }), null, `${clip} ${ease}`);
  const { blocks } = await hears('call');
  assert.ok(blocks.length > 15 && blocks.length < 60, 'the beginning of the call goes along, and not much else');
  await spotter.follow(CALLS);
  assert.equal((await hears('okay')).call, 'okay', 'the others still work with “Bob, …” among them');
});
