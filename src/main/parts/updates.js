'use strict';
// Quietly finds out whether there is a newer Bob, and on the user's press fetches it, checks it and starts it.
// GitHub is asked at most once a day, for the newest release and nothing else; the question holds nothing about the user.
// What was fetched is started only when its size and its SHA-256 are those that GitHub gives for it. He never makes way for it
// in the middle of work, nor when the installer has not come up.
// Whatever fails by itself fails silently. After a press it is told in a sentence, with the page of the release as the way out.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { writeSync } = require('../safe-file');

const ASK = 'https://api.github.com/repos/georrrgess-jpg/Skyplunge/releases/latest';
const PAGE = 'https://github.com/georrrgess-jpg/Skyplunge/releases';
const FILE = 'Bob-Setup.exe', TEMP = 'bob-update-';
const DAY = 864e5, HOUR = 3600e3, SOON = 90e3, AGAIN = 60e3, UP = 1200;
const MOST = 600 << 20; // no installer of his is ever that large

// What one may ask him about himself. "Check for updates" alone may as well mean Windows, and goes on to the model.
const YOU = '(?:you|yourself|bob)';
const VERSION = new RegExp(`^(?:(?:what|which) version (?:of ${YOU} )?(?:are you|do i have|is this|am i on)(?: of ${YOU})?|what's your version)$`);
const NEWER = new RegExp(`^(?:(?:are|is) ${YOU} up to date|(?:is|are) there (?:an?|any)(?: new(?:er)?)? (?:updates?|versions?) (?:of|for) ${YOU}|(?:check|look)(?: if there(?:'s| is| are))? (?:for )?(?:(?:an?|any) )?(?:new(?:er)? )?(?:updates?|versions?) (?:of|for) ${YOU}|update (?:yourself|bob))$`);
const WHATS_NEW = /^(?:what's|what is|show me what's) new (?:with you|in bob|in (?:this|the new|the latest|your(?: new| latest| last)?) (?:version|update))$/;
const PRIVACY = /^(?:what (?:do you send|are you sending|gets sent|goes) to openai|what (?:do you send|are you sending|gets sent) (?:out|away|(?:out |over |to )the internet)|what stays on (?:this|my) (?:pc|computer)|(?:open|show me) (?:your|the) privacy(?: page)?)$/;

const trouble = (text) => Object.assign(new Error(text), { plain: true });
const numbers = (v) => (/^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(String(v || '').trim()) || []).slice(1).map(Number);
/** Is version a later than b? Anything that is not three numbers is later than nothing. */
function later(a, b) {
  const x = numbers(a), y = numbers(b);
  if (!x.length || !y.length) return false;
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
}
/** Is it a page or a file of his own releases? Read as a browser reads it, so that no “..” leads out of there. */
function ours(url) {
  if (typeof url !== 'string' || url.length > 500) return false;
  try {
    const u = new URL(url), home = new URL(PAGE);
    return u.origin === home.origin && !u.username && !u.password && u.pathname.toLowerCase().startsWith(`${home.pathname.toLowerCase()}/`);
  } catch {
    return false;
  }
}
/** The installer of this very version, and all that is needed to check it, or null. */
function whole(version, { url, size, sha } = {}) {
  if (!(Number.isSafeInteger(size) && size > 0 && size < MOST) || !/^[\da-f]{64}$/.test(sha) || !ours(url)) return null;
  const [tag, name] = new URL(url).pathname.split('/').slice(-2);
  return name === FILE && numbers(tag).join('.') === version ? { url, size, sha } : null;
}
/** What he noted down may have been changed or cut short on the disk, so it is looked at like an answer from outside. */
function noted(latest) {
  if (!latest || typeof latest !== 'object' || !numbers(latest.version).length) return null;
  const version = numbers(latest.version).join('.');
  return { version, page: ours(latest.page) ? latest.page : `${PAGE}/latest`, at: Number(latest.at) || 0, file: whole(version, latest.file || {}) };
}

/** What GitHub says of a release, as far as it is of use. @returns null for a draft, a trial version or something else altogether */
function reading(r) {
  if (!r || typeof r !== 'object' || r.draft || r.prerelease || !numbers(r.tag_name).length) return null;
  const file = (Array.isArray(r.assets) ? r.assets : []).find((a) => a?.name === FILE);
  const sha = /^sha256:([\da-f]{64})$/i.exec(file?.digest || '')?.[1]?.toLowerCase() || '';
  const version = numbers(r.tag_name).join('.');
  return { version, page: ours(r.html_url) ? r.html_url : `${PAGE}/latest`, at: Date.parse(r.published_at) || 0, file: whole(version, { url: file?.browser_download_url, size: file?.size, sha }) };
}

async function shaOf(file) {
  const sum = crypto.createHash('sha256');
  for await (const bytes of fs.createReadStream(file)) sum.update(bytes);
  return sum.digest('hex');
}

class Updates {
  /**
   * @param o { file: where he notes it, version: his own, known: whether the user has met him before, temp: folder, fetch, start: async (exe), busy: () => is he at work, changed: () => void, stall: ms without a byte }
   */
  constructor(o) {
    Object.assign(this, { now: Date.now, stall: 45e3, changed() {}, busy: () => false }, o);
    Object.assign(this, { doing: '', part: 0, trouble: '' });
    this.saved = { at: 0, heard: 0, latest: null, away: '', was: '' }; // asked at, and answered at: only an answer says that he is the newest
    try {
      const { at, heard, latest, away, was } = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.saved = { at: Number(at) || 0, heard: Number(heard) || 0, latest: noted(latest), away: String(away || ''), was: String(was || '') };
    } catch {}
    /** Since the last time he was started he has become a newer one. */
    this.fresh = this.saved.was ? later(this.version, this.saved.was) : !!this.known; // the ones before 3.9 did not write down which they were
    if (this.saved.was !== this.version) this.keep({ was: this.version });
  }

  keep(more) {
    Object.assign(this.saved, more);
    try {
      writeSync(this.file, JSON.stringify(this.saved));
    } catch (e) {
      console.error('Could not note the update:', e.message);
    }
  }

  get newer() {
    return later(this.saved.latest?.version, this.version) ? this.saved.latest : null;
  }

  /** @returns true when a day has gone by since GitHub was asked. A clock that was set back must not keep him from asking for years. */
  due() {
    const ago = this.now() - this.saved.at;
    return ago >= DAY || ago < -HOUR;
  }

  async look() {
    if (this.asking) return this.asking;
    this.asking = this.ask().finally(() => ((this.asking = null), this.changed()));
    this.changed();
    return this.asking;
  }

  async ask() {
    const r = await this.fetch(ASK, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Bob' }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15e3) });
    this.keep({ at: this.now() }); // it was asked, whatever the answer
    if (!r.ok) throw new Error(`GitHub said ${r.status}`);
    const latest = reading(await r.json());
    if (!latest) throw new Error('GitHub gave no release');
    this.keep({ latest, heard: this.now() });
    return latest;
  }

  /** Into a new folder of its own, so that nothing can lie beside it that Windows would load along with it. @returns the path */
  async get(file) {
    const dir = await fs.promises.mkdtemp(path.join(this.temp, TEMP)), to = path.join(dir, FILE);
    const quit = new AbortController();
    let timer = null, size = 0, out = null;
    const alive = () => (clearTimeout(timer), (timer = setTimeout(() => quit.abort(), this.stall)));
    try {
      alive();
      const r = await this.fetch(file.url, { headers: { 'user-agent': 'Bob' }, credentials: 'omit', signal: quit.signal });
      if (!r.ok || !r.body) throw new Error(`the download said ${r.status}`);
      const sum = crypto.createHash('sha256');
      out = await fs.promises.open(to, 'wx');
      for await (const bytes of r.body) {
        alive();
        size += bytes.length;
        if (size > file.size) break;
        sum.update(bytes);
        await out.write(bytes);
        this.move(size / file.size);
      }
      await out.sync();
      await out.close();
      out = null;
      if (size !== file.size || sum.digest('hex') !== file.sha) throw trouble('What arrived is not what was published, so I did not start it and threw it away.');
      return to;
    } catch (e) {
      await out?.close().catch(() => {});
      await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
      if (e.code === 'ENOSPC') throw trouble('There is no room for the download on your disk.');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** What was fetched before and not started is taken once more, when it is still what it was. */
  async fetched(file) {
    const { ready } = this;
    this.ready = null;
    if (ready?.sha === file.sha && (await shaOf(ready.exe).catch(() => '')) === file.sha) return (this.ready = ready).exe;
    const exe = await this.get(file);
    this.ready = { exe, sha: file.sha };
    return exe;
  }

  move(part) {
    if (part < 1 && part - this.part < 0.01) return;
    this.part = part;
    this.changed();
  }

  /** Fetches the newer one, checks it and starts it. */
  async install() {
    if (this.doing) return;
    Object.assign(this, { doing: 'loading', part: 0, trouble: '' });
    this.changed();
    try {
      if (!this.newer?.file) await this.look(); // what is noted may be of a time when it was not complete
      const { newer } = this;
      if (!newer) return void (this.doing = '');
      if (!newer.file) throw trouble('GitHub does not say what the file should be like, so I can’t check it.');
      const exe = await this.fetched(newer.file);
      // Fetching it takes minutes, and he may have been given something to do meanwhile.
      if (this.busy()) throw trouble('It’s fetched and checked, but I’m on a job now. Press again when I’m done.');
      this.doing = 'starting';
      this.changed();
      await this.start(exe);
    } catch (e) {
      console.error('The update did not work:', e.message);
      Object.assign(this, { doing: '', trouble: `${e.plain ? e.message : 'The download did not come through.'} You can also get it from the release page.` });
    }
    this.changed();
  }

  /** It came to nothing after all, and he is still here. */
  stayed(why) {
    Object.assign(this, { doing: '', trouble: `${why} You can also get it from the release page.` });
    this.changed();
  }

  /** What an earlier update has left in the temp folder. */
  async sweep() {
    for (const name of await fs.promises.readdir(this.temp).catch(() => [])) if (name.startsWith(TEMP)) await fs.promises.rm(path.join(this.temp, name), { recursive: true, force: true }).catch(() => {});
  }

  view() {
    const { newer, saved } = this;
    return { version: this.version, fresh: this.fresh, newer: newer && { version: newer.version, at: newer.at, page: newer.page }, told: !!newer && saved.away === newer.version, looked: saved.heard, looking: !!this.asking, doing: this.doing, part: this.part, trouble: this.trouble };
  }
}

module.exports = (ctx, more = {}) => {
  const { app, settings, home, shell, agent, talk, onQuit, onSettings } = ctx;
  const on = () => settings.get('updates') !== false;
  /** Is he at something that would be lost with him? Jobs in front, beside and in line, answers, pictures, dictation, a film. */
  const working = () => !!(agent?.running || agent?.approval || agent?.studio?.job || talk?.busy > 0 || talk?.answering || talk?.held || talk?.compose?.on || talk?.scribe?.on || talk?.review?.busy?.() ||
    talk?.jobs?.asides?.length || talk?.jobs?.queue?.length || talk?.jobs?.starting || talk?.jobs?.rendering || talk?.jobs?.awaiting || ctx.parts?.tutorials?.filming?.());
  const updates = new Updates({
    file: path.join(app.getPath('userData'), 'updates.json'), temp: app.getPath('temp'), version: app.getVersion(), known: !!settings.get('onboarded'),
    fetch: more.fetch || ((url, options) => require('electron').net.fetch(url, options)), // Electron's own goes through the proxy of the PC
    changed: () => (home.tell('news', view()), home.tell('start', {})),
    busy: working,
    async start(exe) {
      const installer = await (more.launch || launch)(exe);
      // The installer waits for him to be gone, puts the new one in place and starts it. When it is gone first (blocked by
      // Windows or a virus scanner, or closed), he would leave for nothing.
      setTimeout(() => {
        if (installer?.gone?.()) return updates.stayed('The installer closed again before it began, so I stayed.');
        if (working()) return updates.stayed('The installer is waiting, but I’m on a job. Close me when I’m done, and it goes on.');
        app.quit();
      }, UP);
    },
    ...more.updates,
  });
  const view = () => ({ ...updates.view(), on: on() });

  /** By himself: only an installed Bob, only when it is switched on, and never a word when it does not work. */
  async function quietly() {
    if (!on() || !updates.due()) return;
    await updates.look().catch(() => {});
  }
  let timer = null;
  const wait = (ms) => ((timer = setTimeout(() => (quietly(), wait(HOUR)), ms)), timer.unref?.());
  if (app.isPackaged || more.begin) {
    wait(more.begin ?? SOON);
    updates.sweep();
  }
  onQuit?.(() => clearTimeout(timer));
  onSettings?.(() => home.tell('news', view()));

  home.page('news', {
    view,
    async check() {
      if (Math.abs(updates.now() - updates.saved.heard) < AGAIN) return view();
      await updates.look().catch(() => {
        throw new Error('I could not reach GitHub just now. Try again in a while, or open the release page.');
      });
      return view();
    },
    async install() {
      if (working()) throw new Error('I’m still on a job. Let me finish it or stop me, then press again.');
      await updates.install();
      return view();
    },
    page: () => void shell.openExternal(updates.newer?.page || `${PAGE}/latest`),
    away() {
      updates.fresh = false;
      if (updates.newer) updates.keep({ away: updates.newer.version });
      updates.changed(); // the card on the start page and the dot in the list go
    },
  });
  /** For the start page: what there is to tell once, or nothing. */
  const news = () => {
    const v = updates.view();
    return v.newer && !v.told ? { kind: 'newer', version: v.newer.version, doing: v.doing, part: v.part, trouble: v.trouble } : v.fresh ? { kind: 'fresh', version: v.version } : null;
  };

  const tell = (run) => ({ care: 'soon', run });
  const look = (page) => tell(async () => (home.open(page), { answer: page === 'news' ? 'Here is what is new.' : 'Here is what stays on this PC, and what goes out.' }));
  talk?.use?.({
    order: 31,
    match(text, { wasAsked } = {}) {
      if (wasAsked) return null;
      const t = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|and|so|please)[ ,]+)*(?:bob[ ,]+)?(?:(?:can|could) you )?/, '').replace(/(?<! (?:of|for)),? (?:bob|please)$/, '').trim();
      if (WHATS_NEW.test(t)) return look('news');
      if (PRIVACY.test(t)) return look('privacy');
      if (VERSION.test(t)) return tell(async () => ({ answer: `I’m Bob ${updates.version}.${updates.newer ? ` There is a newer one, ${updates.newer.version}. You find it under What’s new.` : ''}` }));
      if (!NEWER.test(t)) return null;
      return tell(async () => {
        const heard = await updates.look().then(() => true, () => false), { newer } = updates;
        if (newer) return home.open('news'), { answer: `Yes, Bob ${newer.version} is there. Press “Update now” when it suits you.` };
        return { answer: heard ? `I’m Bob ${updates.version}, and that is the newest there is.` : `I’m Bob ${updates.version}. I couldn’t reach GitHub just now to see whether there is a newer one.` };
      });
    },
  });
  return { updates, view, news, quietly };
};

/** Starts a program that lives on without him. */
const launch = (exe) => new Promise((done, failed) => {
  const child = require('child_process').spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) });
  child.once('error', () => failed(trouble('Windows did not let me start it.')));
  child.once('spawn', () => (child.unref(), done({ gone: () => child.exitCode !== null || child.signalCode !== null })));
});
Object.assign(module.exports, { Updates, later, reading, ASK, PAGE });
