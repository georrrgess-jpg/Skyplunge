'use strict';
// Bob pastes through the clipboard, so he borrows it: what the user had copied
// is put back when the job is over.

const KEPT = ['text/plain', 'text/html', 'image/png'];
const LARGEST = 40 << 20;
const HELD = 'I couldn’t copy that. Another program is holding on to the clipboard. Try again in a moment.';
const HOLD_MS = 1000; // at most this long from putting something there to pasting it
// Password managers mark what they copy like this. Bob must not keep it, nor bring it back.
const SECRET = ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore'];

const MARK = ['\u2063', '\u2062'];

class Clip {
  /** @param clipboard Electron's clipboard, ClipboardItem its class */
  constructor({ clipboard, ClipboardItem }) {
    Object.assign(this, { clipboard, ClipboardItem });
    this.saved = null; // what the user had
    this.mine = null; // the text Bob put there
    this.lost = false; // it held something that could not be kept
    this.heldUntil = 0; // what was just put there is about to be pasted, so nothing else may go there
    this.giving = null; // what the user had is on its way back
  }

  async isSecret() {
    for (const f of SECRET) if (await this.clipboard.has?.(`electron application/osclipboard;format="${f}"`).catch(() => false)) return true;
    return false;
  }

  /** What is there. Another program may be holding it for a moment. */
  async reading() {
    for (const wait of [40, 120]) {
      const items = await this.clipboard.read().catch(() => null);
      if (items) return items;
      await new Promise((r) => setTimeout(r, wait));
    }
    return this.clipboard.read();
  }

  async borrow() {
    if (this.saved) return;
    const parts = {};
    this.lost = this.told = false;
    try {
      const [item] = await this.reading();
      if (item?.types.length && (await this.isSecret())) throw new Error('it is marked as private');
      // Read now: once something else is copied, it is gone.
      for (const type of KEPT.filter((t) => item?.types.includes(t))) {
        const blob = await item.getType(type);
        const data = typeof blob === 'string' ? blob : await blob.arrayBuffer();
        // Held by another program, it still tells what is there, and gives nothing for it.
        const size = data.byteLength ?? data.length;
        if (size && size <= LARGEST) parts[type] = new Blob([data], { type });
      }
      // After another program has held it, the list of what is there can be empty while the words are there.
      const words = Object.keys(parts).length ? '' : String((await this.clipboard.readText().catch(() => '')) || '');
      if (words && !item?.types.length && !(await this.isSecret())) parts['text/plain'] = new Blob([words], { type: 'text/plain' });
      this.lost = !!item?.types.length && !Object.keys(parts).length; // files, for instance
    } catch (e) {
      console.error('Could not keep the clipboard:', e.message);
      this.lost = true;
    }
    this.saved = parts;
  }

  /** A slow program may still be fetching what was pasted a moment ago. */
  async settled() {
    const left = (this.pastedAt || 0) + 350 - Date.now();
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    await this.giving; // or that would land on top of what comes now
  }

  /** @param extra how much longer than usual the program may take, as with a picture */
  pasted(extra = 0) {
    this.pastedAt = Date.now() + extra;
    this.heldUntil = 0;
  }

  async put({ text, html }) {
    await this.settled();
    const { saved, mine } = this;
    await this.borrow();
    this.mine = text;
    this.heldUntil = Date.now() + HOLD_MS;
    const write = () => (!html ? this.clipboard.writeText(text) : this.clipboard.write([new this.ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]));
    // Where nothing was put there, what the user had copied is there still, and the next try keeps it anew.
    // Held by another program, the clipboard also looks empty, and writing to it fails without a word.
    await this.sure(text, write).catch((e) => {
      if (!e.wrote || !Object.keys(this.saved || {}).length) Object.assign(this, { saved, mine });
      throw e;
    });
    this.heldUntil = Date.now() + HOLD_MS;
  }

  /** Another program may be holding the clipboard just now. Pasted all the same, what the user had copied would end up in the document. */
  async sure(text, write) {
    const same = (t) => String(t ?? '').replace(/\s+/g, '') === text.replace(/\s+/g, '');
    let ever = false;
    for (const wait of [30, 80, 160, 0]) {
      const wrote = await Promise.resolve(write()).then(() => true, () => false);
      ever = ever || wrote;
      if (wrote && same(await this.clipboard.readText().catch(() => ''))) return;
      if (wait) await new Promise((r) => setTimeout(r, wait));
    }
    this.heldUntil = 0;
    throw Object.assign(new Error('another program is holding the clipboard, so nothing was pasted; try once more or use type'), { missing: true, wrote: ever });
  }

  /** Puts a picture there for a moment; giveBack() brings back what was there. */
  async lend(picture) {
    await this.settled();
    await this.borrow();
    this.heldUntil = Date.now() + HOLD_MS;
    this.mine = ''; // the words on the clipboard while a picture is there
    await this.clipboard.write([picture]);
  }

  /** Runs `copy` and returns the text that arrives on the clipboard, or ''. */
  async take(copy, { patience = 900, signal } = {}) {
    await this.settled();
    await this.borrow();
    // Letters that nobody sees, as a page that hears a paste only now would put them into the document. Never the same ones twice in a row.
    const mark = MARK[0] + [...Date.now().toString(2).slice(-16)].map((b) => MARK[Number(b)]).join('') + MARK[0];
    await this.clipboard.writeText(mark);
    this.mine = mark;
    this.heldUntil = Date.now() + patience + 500;
    try {
      return await this.fetched(copy, mark, { patience, signal });
    } finally {
      this.heldUntil = 0;
    }
  }

  async fetched(copy, mark, { patience, signal }) {
    await copy();
    const from = Date.now();
    // Interrupted, it still waits a moment: a copy that lands later would pass for the user's own.
    for (let end = Date.now() + patience, cut = false; Date.now() < end; ) {
      if (signal?.aborted && !cut) [end, cut] = [Math.min(end, Date.now() + 400), true];
      await new Promise((r) => setTimeout(r, 25));
      const now = await this.clipboard.readText().catch(() => mark);
      if (now && now !== mark) return (this.took = Date.now() - from), (this.mine = now);
    }
    return '';
  }

  /** What the user has asked to have on the clipboard: it stays there, and this only comes back when it does. Its error can be said to them, and has `held`. @param html the same for programs that take more than letters */
  async leave(text, html = '') {
    return this.stays(text, html).catch((e) => {
      console.error('Copying:', e.message);
      throw Object.assign(new Error(HELD), { held: true });
    });
  }
  async stays(text, html) {
    this.keep();
    const plain = () => this.clipboard.writeText(text);
    if (!html || !this.ClipboardItem) return this.sure(text, plain);
    return this.sure(text, () => this.clipboard.write([new this.ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])).catch(() => this.sure(text, plain));
  }

  /** Something was copied on purpose, so there is nothing to put back any more. */
  keep() {
    this.saved = this.mine = null;
  }

  async giveBack() {
    // Another paste may have begun while this one waited its turn.
    for (let left; (left = Math.max(this.heldUntil, (this.pastedAt || 0) + 350) - Date.now()) > 0; ) await new Promise((r) => setTimeout(r, left));
    if (!this.giving) this.giving = this.bringBack().finally(() => (this.giving = null));
    return this.giving;
  }

  async bringBack() {
    const { saved, mine, lost } = this;
    this.keep();
    if (!saved || lost) return;
    try {
      const same = (t) => String(t || '').replace(/\r\n?/g, '\n').trimEnd();
      if (same(await this.clipboard.readText()) !== same(mine)) return; // the user has copied something since
      if (Object.keys(saved).length) await this.clipboard.write([new this.ClipboardItem(saved)]);
      else await this.clipboard.clear();
    } catch (e) {
      console.error('Could not put the clipboard back:', e.message);
    }
  }
}

module.exports = { MARKS: /[\u2062\u2063]{10,}/, Clip };
