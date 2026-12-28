'use strict';
// The open collections as far as the reference board needs them, made up: the answers have the shape that the documentation
// of MediaWiki and of Openverse gives them, but none of them was recorded, and nothing here reaches the network. With them
// the part src/main/parts/refs.js runs as in Bob, with a pretend window that says what the real page says.
const EventEmitter = require('node:events');

// The smallest JPEG that is one, with a number in its comment so that no two are the same.
const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0x00, 0x06]), Buffer.from(String(n).padStart(4, '0').slice(-4)), Buffer.from([0xff, 0xd9])]);
const page = (id, title, o = {}) => {
  const { author = `<a href="//commons.wikimedia.org/wiki/User:Maker${id}">Maker ${id}</a>`, licence = 'CC BY-SA 4.0', about = '', cats = [], w = 3000, h = 2000, mime = 'image/jpeg', index = id, repo = 'shared' } = o, file = title.replace(/ /g, '_');
  return {
    pageid: id, ns: 6, title: `File:${title}`, index, imagerepository: repo,
    imageinfo: [{
      size: 2e6, width: w, height: h, mime, url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${file}`, thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${file}/500px-${file}`, thumbwidth: 500, thumbheight: Math.round((500 * h) / w),
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${file}`, descriptionshorturl: `https://commons.wikimedia.org/w/index.php?curid=${id}`,
      extmetadata: { Artist: { value: author }, LicenseShortName: { value: licence }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, ImageDescription: { value: about }, Categories: { value: cats.join('|') } },
    }],
  };
};
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hit = (n, title, o = {}) => ({
  id: uuid(n), title, foreign_landing_url: `https://www.flickr.com/photos/someone/${n}`, url: `https://live.staticflickr.com/${n}.jpg`, creator: `Flickr ${n}`, creator_url: 'https://www.flickr.com/photos/someone', license: 'by', license_version: '2.0',
  license_url: 'https://creativecommons.org/licenses/by/2.0/', provider: 'flickr', source: 'flickr', category: 'photograph', filesize: null, filetype: 'jpg', tags: [{ name: 'house' }], attribution: '', mature: false, height: 800, width: 1200,
  thumbnail: `https://api.openverse.org/v1/images/${uuid(n)}/thumb/`, detail_url: `https://api.openverse.org/v1/images/${uuid(n)}/`, related_url: `https://api.openverse.org/v1/images/${uuid(n)}/related/`, unstable__sensitivity: [], ...o,
});

const answer = (body, { status = 200, headers = {} } = {}) => ({ ok: status < 400, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body, arrayBuffer: async () => body });
/**
 * @param own { files(search, params): pages of Commons, open(params): hits of Openverse, article, articles files, picture(url): Buffer or null }
 * @returns a fetch, with every address that was asked for in `asked`
 */
function collections(own = {}) {
  const asked = [], heads = [];
  async function fetch(url, options = {}) {
    const u = new URL(url), p = Object.fromEntries(u.searchParams);
    asked.push(url);
    heads.push(options);
    if (own.fault) await own.fault(u);
    if (own.status) return answer({}, own.status);
    if (/commons\.wikimedia\.org$/.test(u.hostname)) return answer({ batchcomplete: true, query: { pages: (own.files || (() => []))(p.gsrsearch, p) } });
    if (/wikipedia\.org$/.test(u.hostname)) {
      if (p.generator === 'images') return answer({ query: { pages: own.articleFiles || [] } });
      return answer(own.article ? { query: { pages: [own.article] } } : { batchcomplete: true });
    }
    if (u.hostname === 'api.openverse.org') {
      if (/\/thumb\/$/.test(u.pathname)) return answer(own.picture ? own.picture(url) : jpeg(parseInt(u.pathname.split('/')[4].slice(-4), 10)));
      return answer({ result_count: 1, page_count: 1, page_size: 20, page: 1, results: (own.open || (() => []))(p, u) });
    }
    if (u.hostname === 'upload.wikimedia.org') {
      const got = own.picture ? own.picture(url) : jpeg(asked.length);
      return got ? answer(got) : answer({}, { status: 404 });
    }
    throw new Error(`nobody is to be asked at ${u.hostname}`);
  }
  return Object.assign(fetch, { asked, heads });
}

/** A house, a dozen times: what Commons and Openverse would have for "craftsman house". */
const HOUSES = Array.from({ length: 16 }, (_, i) => page(100 + i, `Craftsman house ${'on in at by of near for with to from up off down over under past'.split(' ')[i]} Oak Street.jpg`, { about: `A craftsman house of 19${10 + i}.`, cats: ['Craftsman architecture in California', ...(i % 3 ? [] : ['Quality images'])], ...(i % 4 === 2 ? { w: 2000, h: 3000 } : {}) }));
const FLICKR = Array.from({ length: 8 }, (_, i) => hit(200 + i, `My craftsman house porch ${'abcdefgh'[i]}`, { tags: [{ name: 'craftsman' }, { name: 'house' }] }));

/** Bob as far as the board needs him. @param o { fetch, once, parts, agent } @returns { api, ctx, win, talk, agent, said(text), page(name), captions, opened } */
function world({ fetch = collections({ files: () => HOUSES, open: () => FLICKR }), once = null, parts = {}, own = {}, linger = 5 } = {}) {
  const skills = [], heard = {}, captions = [], opened = [], sent = [], notes = [], remembered = [], windows = [];
  const talk = Object.assign(new EventEmitter(), { active: true, stopped: new AbortController(), use: (s) => (skills.push(s), skills.sort((a, b) => a.order - b.order)), submit: (x) => sent.push(x) });
  talk.on('caption', (c) => captions.push(c));
  const input = Object.assign(new EventEmitter(), { listWindows: () => [{ id: 5, front: true }] });
  const agent = { studio: null, remember: (who, x) => remembered.push(x), note: (x) => notes.push(x), ...own };
  const screen = { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  const ctx = {
    app: { getPath: (n) => require('node:path').join(world.home || require('node:os').tmpdir(), n) }, screen: { getCursorScreenPoint: () => ({ x: 5, y: 5 }), getDisplayNearestPoint: () => screen, getAllDisplays: () => [screen] }, eyes: { current: () => screen },
    settings: { view: () => ({ accent: '', look: 'dark' }), key: () => 'x', get: () => undefined }, input, agent, talk, shell: { openExternal: async (u) => opened.push(u) }, FLOATING: {},
    windows: () => ({ island: null }), refs: { fetch, linger, late: 300 }, parts: { ...(once ? { learn: { once } } : {}), ...parts },
    listen: (from, channel, fn) => (heard[channel] = fn),
    send(win, channel, data) {
      if (!win || win.gone) return;
      win.told.push([channel, data]);
      win.page?.(channel, data);
    },
    makeWindow() {
      const win = { told: [], shown: false, setAlwaysOnTop() {}, setContentProtection() {}, setIgnoreMouseEvents(v) { win.through = v; }, on() {}, isDestroyed: () => !!win.gone, destroy: () => (win.gone = true), getBounds: () => screen.workArea, setBounds() {}, isVisible: () => win.shown, showInactive: () => (win.shown = true), hide: () => (win.shown = false), webContents: { on() {} } };
      // What the real page says back.
      win.page = (channel, data) => {
        if (['refs:show', 'refs:set'].includes(channel) && data.items.length) setImmediate(() => heard['refs:shown']?.({ board: data.board, n: Math.min(data.items.length, 11) }));
        if (channel === 'refs:shoot') setImmediate(() => heard['refs:made']({ job: data.job, data: new Uint8Array(Buffer.from('PNG')) }));
        if (channel === 'refs:close') setTimeout(() => heard['refs:gone']?.(), 5);
      };
      windows.push(win);
      setImmediate(() => win.ready());
      return win;
    },
  };
  const api = require('../src/main/parts/refs')(ctx);
  ctx.parts.refs = api;
  return {
    api, ctx, talk, agent, captions, opened, sent, notes, remembered, windows, fetch, heard,
    get win() { return windows.at(-1); },
    /** What the page was told last under that name. */
    last: (name) => windows.at(-1)?.told.filter(([c]) => c === `refs:${name}`).at(-1)?.[1],
    press: (how, data) => heard['refs:act']({ do: how, ...data }),
    /** Says it to him. @returns what he answers, or undefined when it is not for the board */
    async said(text, o = {}) {
      for (const s of skills) {
        const found = s.match(text, o);
        if (!found) continue;
        const got = await found.run();
        await new Promise((r) => setTimeout(r, 15));
        return got;
      }
      return undefined;
    },
    end: () => clearInterval(0),
  };
}

module.exports = { world, collections, page, hit, jpeg, HOUSES, FLICKR };
