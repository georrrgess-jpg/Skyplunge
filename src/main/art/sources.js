'use strict';
// Finds the picture that they mean: the one they gave him, the one selected in
// File Explorer, the one open in a viewer, the copied one, a file by its name,
// and only when none of these is there, the one that can be seen on the screen.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { isPrivate } = require('../hearing');

const LARGEST = 60 << 20;
const KEPT_MS = 15 * 60e3; // so long "this" can be the picture that they gave him
const IMAGE = /\.(?:png|jpe?g|jfif|gif|webp|bmp|avif)$/i;
const OTHER = /\.(?:heic|heif|tiff?|raw|cr2|nef|psd|svg)$/i; // pictures that cannot be opened here
const VIEWER = /^(?:microsoft\.photos|photos|photosapp|i_view(?:32|64)|irfanview|xnview|imageglass|nomacs|dllhost|mspaint|honeyview|fsviewer|jpegview|qimgv|eog|gwenview|feh)$/i;
const SECRETS = /1password|keepass|bitwarden|lastpass|dashlane|enpass|nordpass|proton ?pass|roboform|authenticator/i;
const privateWindow = ({ title, exe }) => isPrivate(title) || SECRETS.test(`${exe} ${title}`);
const FOLDERS = { download: 'downloads', photos: 'pictures' };

/** What a file really is goes by its first bytes, not by its name. */
function kindOf(b) {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 0, 2) === 'BM') return 'bmp';
  if (/^ftypavi[fs]$/.test(b.toString('latin1', 4, 12))) return 'avif';
  return null;
}

/** The files that are selected in the File Explorer window in front: their paths. Takes about half a second, on the side. */
function selected(id) {
  if (process.platform !== 'win32' || !/^\d+$/.test(String(id))) return Promise.resolve([]);
  const script = `[Console]::OutputEncoding=[Text.Encoding]::UTF8; (New-Object -ComObject Shell.Application).Windows() | Where-Object { $_.HWND -eq ${id} } | ForEach-Object { try { $_.Document.SelectedItems() | ForEach-Object { $_.Path } } catch {} }`;
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 5000 }, (err, out) => resolve(err ? [] : String(out).split(/\r?\n/).map((l) => l.trim()).filter(Boolean))));
}

/** The name of a picture in the title of a viewer: "beach.jpg - Photos", or "beach - Photos" where Windows hides the ending. */
function titled({ title = '', exe = '' }) {
  const [, name] = /(?:^|[\\/"“\s*])([^\\/"“”*|<>:]{1,120}?\.(?:png|jpe?g|jfif|gif|webp|bmp|avif))(?=$|[\s"”),:|·–—-])/i.exec(title.replace(/[\u200e\u200f]/g, '')) || [];
  if (name) return name.trim().replace(/^(?:photos?|paint|preview) [-–—] /i, '');
  if (!VIEWER.test(exe.replace(/\.exe$/i, ''))) return '';
  const first = title.replace(/[\u200e\u200f]/g, '').split(/\s+[-–—|]\s+/).map((s) => s.trim()).find((s) => s && !/^(?:photos|paint|microsoft photos|untitled|irfanview.*|photo viewer|windows photo viewer)$/i.test(s));
  return first || '';
}

class Sources {
  /**
   * @param deps copied(), files (Files), front() { id, title, exe }, look() { src, bounds, area, pointer } the screen as it is, region(args) cuts a picture out of it,
   *   chosen(id) what is selected in that window of File Explorer, beside(side) the window next to or under Paint in which a picture may be, and brings it into view
   */
  constructor(deps) {
    Object.assign(this, { chosen: selected }, deps);
    this.held = null; // { image, name, at }: given to him, by dropping it or by "use this as a reference"
  }

  keep(picture) {
    this.held = { ...picture, at: Date.now() };
    return this.held;
  }

  get given() {
    return this.held && Date.now() - this.held.at < KEPT_MS ? this.held : null;
  }

  /** @param want from reference.js @returns { image, name, from } or { none: true, text? } */
  async find(want, signal) {
    signal?.throwIfAborted();
    const last = (r) => r || { none: true };
    if (want.kind === 'file' || want.kind === 'latest') return this.named(want);
    if (want.kind === 'mine') return last(await this.mine(want.name));
    if (want.kind === 'copied') return last(await this.clip());
    if (want.kind === 'kept') return last(this.given || (await this.clip()));
    if (want.kind === 'pointed' && this.given) return this.given;
    let window = this.front() || {};
    // With an empty Paint in front, or on one side of the screen: then it is in another window.
    if (want.side || (want.paint && /^mspaint(?:\.exe)?$/i.test(window.exe || ''))) window = (await this.beside?.(want.side || '', signal)) || (want.side ? window : {});
    const given = () => this.given, picked = () => this.picked(window), clip = () => this.clip(), looks = [() => this.shown(window), () => this.seen(window, signal)];
    // What is in a private window stays there. What they have copied out of it themselves is theirs to give.
    if (privateWindow(window)) {
      if (want.kind === 'front') return { none: true, sure: true, text: 'That window is private, so I don’t look into it. Copy the picture and ask me again.' };
      looks.length = 0;
    }
    const [shown, seen] = looks, sure = !want.bare && !want.vague;
    const ways = { selected: [picked, clip], front: [shown, seen], pointed: [given, picked, shown, clip, sure && seen] }[want.kind] || [];
    for (const way of ways) {
      signal?.throwIfAborted();
      const r = way && (await way());
      if (r) return r;
    }
    return { none: true };
  }

  async clip() {
    const image = await this.copied();
    return image ? { image, name: 'the picture you copied', from: 'copied' } : null;
  }

  async picked({ id, exe = '' }) {
    if (!/^explorer(?:\.exe)?$/i.test(exe)) return null;
    const all = await this.chosen(id), file = all.find((f) => IMAGE.test(f)) || all.find((f) => OTHER.test(f));
    return file ? this.open(file, 'selected') : null;
  }

  /** The file that a viewer shows, by the name in its title. */
  async shown(window) {
    const name = titled(window);
    if (!name) return null;
    const hits = (await this.files.find(name)).filter((h) => h.score === 3 && IMAGE.test(h.file));
    // Two of the same name could be either.
    return hits.length === 1 || (hits.length && hits[0].time !== hits[1].time) ? this.open(hits[0].file, 'open') : null;
  }

  async seen(window, signal) {
    signal?.throwIfAborted();
    if (!window.id && this.beside) return null;
    const shot = await this.look(window, signal);
    signal?.throwIfAborted();
    if (shot && window.half) {
      const { area: a } = shot;
      shot.area = { ...a, x: a.x + (window.half === 'right' ? a.w / 2 : 0), w: a.w / 2 };
      shot.pointer = null;
    }
    const image = shot && (await this.region(shot, signal).catch(() => null));
    return image ? { image, name: 'the picture on your screen', from: 'screen' } : null;
  }

  async named({ kind, name, folder }) {
    const where = folder && (FOLDERS[folder.replace(/s$/, '')] || FOLDERS[folder] || folder).toLowerCase(), within = (f) => !where || f.toLowerCase().split(/[\\/]+/).slice(0, -1).some((p) => p === where || p === where.replace(/s$/, ''));
    // Asked for by kind, so that a text called "beach" is not taken for the photo.
    const all = (await this.files.find(/\.\w{3,4}$/.test(name) ? name : `${name} ${/screenshot/.test(name) ? '' : 'picture'}`.trim())).filter((h) => (IMAGE.test(h.file) || OTHER.test(h.file)) && within(h.file));
    if (kind === 'latest') all.sort((a, b) => b.time - a.time);
    if (all.length) return this.open(all[0].file, 'file');
    return { none: true, sure: true, text: kind === 'latest' ? `I can’t find a ${name || 'picture'}${folder ? ` in your ${where}` : ''}.` : `I can’t find a picture called ${name}${folder ? ` in your ${where}` : ''}.` };
  }

  /** "My dog": a picture that has the word in its name, or the one that they have just given him. */
  async mine(name) {
    const word = name.toLowerCase(), hits = (await this.files.find(`${word} photo`)).filter((h) => h.score >= 2 && IMAGE.test(h.file));
    return this.given || (hits.length ? this.open(hits[0].file, 'file') : this.clip());
  }

  async open(file, from) {
    const name = path.basename(file);
    if (!IMAGE.test(file)) return { none: true, sure: true, text: `I can’t open ${path.extname(file).slice(1).toUpperCase()} pictures. Save ${name} as a JPG or PNG and ask me again.` };
    const { size } = await fs.promises.stat(file);
    if (size > LARGEST) return { none: true, sure: true, text: `${name} is too large for me to open.` };
    const bytes = await fs.promises.readFile(file), kind = kindOf(bytes);
    if (!kind) return { none: true, sure: true, text: `I can’t open ${name}. It doesn’t look like a picture inside.` };
    return { image: `data:image/${kind};base64,${bytes.toString('base64')}`, name, from };
  }
}

module.exports = { Sources, titled, kindOf, selected, privateWindow };
