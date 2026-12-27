// Hands 32 ms blocks of 24 kHz mono audio to the page.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(768);
    this.n = 0;
    // Acknowledge after any already posted blocks and before any new ones.
    this.port.onmessage = ({ data }) => {
      this.n = 0;
      this.port.postMessage(data);
    };
  }

  process([input]) {
    const ch = input[0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.block[this.n++] = ch[i];
      if (this.n === 768) {
        this.port.postMessage(this.block, [this.block.buffer]);
        this.block = new Float32Array(768);
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
