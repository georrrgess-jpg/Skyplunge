'use strict';
// A video that is only written down: a player for the tests, which says what it is told to say and notes what it was asked.
const { Player } = require('../src/main/video/player');

class Tape extends Player {
  /** @param film { title, length, rows: [[from, to, text]], chapters, kind, locked, live, auto, held, at } */
  constructor(film = {}) {
    super({});
    this.f = { key: 'k1', site: 'youtube', name: 'YouTube', title: 'A film', by: '', at: 0, length: 100, paused: false, locked: false, live: false, link: 'https://example.com/watch?v=1', rows: [], chapters: [], kind: 'link', ...film };
    this.kind = this.f.kind;
    this.did = [];
    this.there = true;
  }

  async ask(r) {
    const { f } = this;
    this.did.push(r);
    switch (r.do) {
      case 'state': return { ...f, rows: undefined };
      case 'captions': return f.rows?.length ? { from: 'track', lang: 'en', auto: !!f.auto, total: f.rows.length, rows: f.rows.slice(r.skip) } : { error: 'nocaptions' };
      case 'chapters': return { list: f.chapters };
      case 'seek': f.at = r.at; return { ok: true, held: !!f.held };
      case 'still': return f.locked ? { error: 'locked' } : { image: 'data:image/jpeg;base64,xx', at: r.at };
      case 'probe': return { shots: [] };
      default: return { ok: true };
    }
  }

  async open() { return this.there; }
}

module.exports = { Tape };
