'use strict';
// Bob pastes through the clipboard, so he borrows it: what the user had copied
// is put back when the job is over.

const KEPT = ['text/plain', 'text/html', 'image/png'];
const LARGEST = 40 << 20;

class Clip {
  /** @param clipboard Electron's clipboard, ClipboardItem its class */
  constructor({ clipboard, ClipboardItem }) {
    Object.assign(this, { clipboard, ClipboardItem });
    this.saved = null; // what the user had
    this.mine = null; // the text Bob put there
  }

  async borrow() {
    if (this.saved) return;
    const parts = {};
    try {
      const [item] = await this.clipboard.read();
      // Read now: once something else is copied, it is gone.
      for (const type of KEPT.filter((t) => item?.types.includes(t))) {
        const blob = await item.getType(type);
        const data = typeof blob === 'string' ? blob : await blob.arrayBuffer();
        if ((data.byteLength ?? data.length) <= LARGEST) parts[type] = new Blob([data], { type });
      }
    } catch (e) {
      console.error('Could not keep the clipboard:', e.message);
    }
    this.saved = parts;
  }

  async put({ text, html }) {
    await this.borrow();
    this.mine = text;
    if (!html) return this.clipboard.writeText(text);
    await this.clipboard.write([new this.ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
  }

  /** Runs `copy` and returns the text that arrives on the clipboard, or ''. */
  async take(copy, { patience = 900, signal } = {}) {
    await this.borrow();
    const mark = `\u2063bob-${Date.now()}\u2063`;
    await this.clipboard.writeText(mark);
    this.mine = mark;
    await copy();
    for (const end = Date.now() + patience; Date.now() < end && !signal?.aborted; ) {
      await new Promise((r) => setTimeout(r, 25));
      const now = await this.clipboard.readText().catch(() => mark);
      if (now && now !== mark) return (this.mine = now);
    }
    return '';
  }

  /** Something was copied on purpose, so there is nothing to put back any more. */
  keep() {
    this.saved = this.mine = null;
  }

  async giveBack() {
    const { saved, mine } = this;
    this.keep();
    if (!saved) return;
    try {
      const same = (t) => String(t || '').replace(/\r\n?/g, '\n').trimEnd();
      if (same(await this.clipboard.readText()) !== same(mine)) return; // the user has copied something since
      if (this.saved) return; // the next job has already borrowed it
      if (Object.keys(saved).length) await this.clipboard.write([new this.ClipboardItem(saved)]);
      else this.clipboard.clear();
    } catch (e) {
      console.error('Could not put the clipboard back:', e.message);
    }
  }
}

module.exports = { Clip };
