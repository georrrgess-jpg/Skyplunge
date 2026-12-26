'use strict';
// Has the film made in a page of its own that nobody sees (renderer/tutorial-film.js) and puts what comes back into a file.
const fs = require('fs');
const path = require('path');
const { publish, discard } = require('../save-once');
const { BYTES_A_SECOND } = require('./narrator');

const START_S = 0.35, REST_S = 0.7, LEAST_S = 3.2, READ_LETTERS = 17; // letters a second, for whoever reads along
const QUIET_MS = 45e3; // without a sign of life from the page
const fileName = (title) => title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 90) || 'Tutorial';

/** What is to be seen and heard, and when. @param sounds that of the title, then that of each step */
function planOf(t, sounds) {
  const steps = [];
  const secs = (pcm) => (pcm ? pcm.length / BYTES_A_SECOND : 0);
  let at = 0;
  const add = (what, pcm, least, text) => {
    const long = Math.max(least, secs(pcm) + START_S + REST_S, pcm ? 0 : text.length / READ_LETTERS + 1.4);
    steps.push({ ...what, from: at, long, sound: pcm, soundAt: at + START_S });
    at += long;
  };
  add({ kind: 'title', title: t.title, intro: t.intro || '', count: t.steps.filter((s) => !s.end).length }, sounds[0], 3.4, `${t.title} ${t.intro || ''}`);
  let n = 0;
  t.steps.forEach((s, i) => add({ kind: 'step', n: s.end ? 0 : ++n, title: s.title, say: s.say, typed: s.typed || '', keys: s.keys || null, place: s.place || '', spot: s.spot, box: s.box, picture: i }, sounds[i + 1], s.typed ? LEAST_S + 1 : LEAST_S, s.say || s.title));
  add({ kind: 'end', title: t.title }, null, 2.6, '');
  return { steps, long: at };
}

/** The lines that are read. */
const linesOf = (t) => [t.intro ? `${t.title}. ${t.intro}` : `${t.title}.`, ...t.steps.map((s) => s.say || s.title)];

class Film {
  /** @param deps { makeWindow, send, listen, accent() } */
  constructor(deps) {
    Object.assign(this, deps);
    const win = () => this.win;
    this.listen(win, 'teach:ready', () => this.job && this.send(this.win, 'teach:film', this.job.brief));
    this.listen(win, 'teach:progress', (p) => this.job?.alive(Number(p) || 0));
    this.listen(win, 'teach:part', (bytes) => this.job?.part(bytes));
    this.listen(win, 'teach:filmed', (r) => this.job?.done(r || {}));
  }

  /** @param pictures the jpegs of the steps, or null  @returns the file */
  async make({ plan, pictures, folder, name, signal, onProgress = () => {} }) {
    if (this.making) throw new Error('One video is being made already.');
    this.making = true; // reserve the renderer before yielding to another request
    let quiet, broken = null, tmp, out;
    try {
      await fs.promises.mkdir(folder, { recursive: true });
      tmp = path.join(await fs.promises.mkdtemp(path.join(folder, '.bob-')), 'film.part');
      out = fs.createWriteStream(tmp, { flags: 'wx' });
      out.on('error', (e) => (broken = e));
      const { ext, error } = await new Promise((resolve, reject) => {
        const stop = () => reject(Object.assign(new Error('Stopped.'), { name: 'Aborted' }));
        const alive = (p) => {
          clearTimeout(quiet);
          quiet = setTimeout(() => reject(new Error('The video got stuck. Please try again.')), QUIET_MS);
          if (p) onProgress(p);
        };
        if (signal.aborted) return stop();
        signal.addEventListener('abort', stop, { once: true });
        this.job = { brief: { plan, pictures, accent: this.accent() }, alive, part: (b) => out.write(Buffer.from(b)), done: resolve };
        alive(0);
        this.win = this.makeWindow('tutorial-film', { width: 480, height: 270, skipTaskbar: true, title: 'Bob is making a video' });
        this.win.webContents?.on?.('render-process-gone', () => reject(new Error('The video could not be finished on this PC. Save it as a page instead.')));
      });
      if (error) throw new Error(error);
      if (!out.closed) await new Promise((r) => out.once('close', r).end());
      if (broken) throw new Error(broken.code === 'ENOSPC' ? 'Your disk is full, so the video could not be saved.' : 'The video could not be saved.');
      const file = path.join(folder, `${fileName(name)}.${ext === 'webm' ? 'webm' : 'mp4'}`);
      return (await publish(file, tmp)).file;
    } catch (e) {
      if (out && !out.closed) await new Promise((resolve) => out.once('close', resolve).destroy());
      if (tmp) await discard(tmp);
      throw e;
    } finally {
      clearTimeout(quiet);
      this.making = false;
      this.job = null;
      if (this.win && !this.win.isDestroyed()) this.win.destroy();
      this.win = null;
    }
  }
}

module.exports = { Film, planOf, linesOf, fileName };
