'use strict';
// Photo search: finds the user's own photos by what is on them, when and where they were taken and, if they want that,
// who is on them. The pieces are in ../photos; here they get their page, their voice and their place in Windows.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomUUID } = require('crypto');
const { Photos } = require('../photos/photos');
const { command } = require('../photos/voice');
const { nameOf } = require('../photos/faces');
const { Darkroom } = require('../toolkit/darkroom');
const { throughWindows } = require('../toolkit/wic');
const { protect } = require('../private-view');
const pack = require('../packs/photos');

const ALBUMS = 'Albums from Bob'; // in Pictures. What lies in there are copies, so it is never looked through
const FRESH_MS = 12 * 60e3; // so long "without people" and "open the second one" are about the wall
const START_MS = 45e3; // Bob's own start comes first, and that of Windows
const WALL = 12, MOST_ALBUM = 500;
const num = (n) => Number(n || 0).toLocaleString('en-US'), many = (n, one = 'photo') => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
const cut = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const url = (b) => (b ? `data:image/${b[0] === 0xff ? 'jpeg' : 'webp'};base64,${Buffer.from(b).toString('base64')}` : '');

module.exports = (ctx) => {
  const { app, agent, talk, settings, home, files, shell, makeWindow, send, listen, onSettings, onQuit } = ctx, more = ctx.photos || {};
  const { utilityProcess, powerMonitor, safeStorage, dialog, net } = require('electron');
  const pictures = () => { try { return app.getPath('pictures'); } catch { return path.join(os.homedir(), 'Pictures'); } };
  const usual = () => {
    const cloud = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial].filter(Boolean).map((d) => path.join(d, 'Pictures'));
    return [...new Set([pictures(), path.join(os.homedir(), 'Pictures'), ...cloud])].filter((d) => fs.existsSync(d));
  };
  const on = () => settings.get('photoSearch') === true, faces = () => on() && settings.get('photoFaces') === true;
  const darkroom = more.darkroom || new Darkroom({ makeWindow, send, listen });
  const low = new Set();
  const photos = new Photos({
    dir: path.join(app.getPath('userData'), 'library'), usual, wanted: on, faces, darkroom, through: throughWindows,
    leave: () => [path.join(pictures(), ALBUMS)],
    safe: ctx.rewind?.safe || safeStorage,
    spawn: (name) => utilityProcess.fork(path.join(__dirname, '..', 'photos', `${name}.js`), [], { serviceName: 'Bob’s photo search', stdio: 'ignore', execArgv: ['--disable-warning=ExperimentalWarning'] }),
    fetch: (address, options) => net.fetch(address, options), // Electron's own goes through the proxy of the PC
    // The page that opens pictures is one of Chromium's processes, and gets the lowest priority like the others.
    calm: () => {
      try {
        const pid = darkroom.win?.webContents.getOSProcessId?.();
        if (pid && !low.has(pid)) os.setPriority(pid, os.constants.priority.PRIORITY_LOW), low.add(pid);
      } catch {}
    },
    idle: () => powerMonitor?.getSystemIdleTime?.() || 0,
    plugged: () => !powerMonitor?.isOnBatteryPower?.(),
    may: () => !agent.running,
    ...more,
  });
  const prefer = (patch) => talk.emit('prefer', patch);

  // --- the wall ------------------------------------------------------------------------------------------
  let wall = null, before = [], next = 1, visit = null, picked = 0;
  const fresh = () => !!wall && Date.now() - wall.at < FRESH_MS;
  const tell = (data) => home.tell('photos', data);
  const show = () => (visit ? visit.win.isVisible() || visit.win.show() : home.open('photos'));
  const undoing = () => ctx.parts.undo?.inside;

  /** "from Italy, summer 2019, without people" @param full with what is to be seen */
  function told(q, full = true) {
    const out = [], low1 = (s) => (/^(?:Last|This|Before|Since|After|Yesterday|Today|The) /.test(`${s} `) ? s[0].toLowerCase() + s.slice(1) : s);
    if (q.who.length) out.push(`with ${q.who.map((g) => g.name).join(' and ')}`);
    if (q.where) out.push(`from ${q.where.name}`);
    if (q.when) out.push(/^(?:Last|This|Before|Since|After|Yesterday|Today) ?/.test(q.when.label) ? low1(q.when.label) : `${/^(?:[A-Z][a-z]+ )?\d{4}$/.test(q.when.label) && !/^(?:Spring|Summer|Autumn|Fall|Winter|Christmas|Easter)/.test(q.when.label) ? 'in' : 'from'} ${low1(q.when.label)}`);
    if (q.people === 'none') out.push('without people');
    if (q.people === 'some') out.push('with people');
    for (const n of q.not) out.push(`without ${n}`);
    if (q.but) out.push(`not from ${q.but.where?.name || q.but.when.label}`);
    const how = out.join(', ');
    return full && q.text ? `“${cut(q.text)}”${how ? ` ${how}` : ''}` : how;
  }
  /** What the wall is called on the page. */
  function titleOf(q) {
    const c = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    if (q.like) return 'More like this one';
    if (q.text) return c(cut(q.text, 80));
    if (q.who.length) return q.who.map((g) => g.name).join(' and ');
    if (q.where) return q.where.name;
    if (q.when) return q.when.label;
    if (q.kind === 'screenshot') return 'Screenshots';
    if (q.people) return q.people === 'none' ? 'Without people' : 'With people';
    if (q.not.length) return `Without ${q.not.join(' and ')}`;
    if (q.but) return `Not from ${q.but.where?.name || q.but.when.label}`;
    return q.order === 'old' ? 'Your oldest photos' : q.order === 'new' ? 'Your newest photos' : 'Your best photos';
  }
  /** What narrows it, each with a button that takes it out again. */
  function chips(q) {
    const title = titleOf(q), out = [];
    if (q.like && q.text) out.push(['text', q.text]);
    for (const g of q.who) out.push([`who:${g.id}`, g.name]);
    if (q.where) out.push(['where', q.where.name]);
    if (q.when) out.push(['when', q.when.label]);
    if (q.people) out.push(['people', q.people === 'none' ? 'Without people' : 'With people']);
    q.not.forEach((n, i) => out.push([`not:${i}`, `Without ${n}`]));
    if (q.but) out.push(['but', `Not from ${q.but.where?.name || q.but.when.label}`]);
    if (q.order && !/^Your (?:new|old)est/.test(title)) out.push(['order', q.order === 'new' ? 'Newest first' : 'Oldest first']);
    return out.filter(([, name]) => name !== title).map(([key, name]) => ({ key, name })); // what the title says already need not stand below it
  }
  /** One short sentence, true as it stands. */
  function said(r, q) {
    const { sign, all } = r, how = told(q, false), thing = q.kind === 'screenshot' ? 'screenshot' : 'photo';
    const nums = photos.at.numbers, half = nums?.waiting > 20 && nums.waiting > nums.photos * 0.03 ? ` I’ve been through ${num(nums.ready)} of ${num(nums.photos)} so far.` : '';
    if (sign.gone) return 'That photo is no longer there.';
    if (!r.photos.length) {
      if (sign.time) return `You have no ${thing}s ${told({ ...q, text: '', where: null, people: '', not: [], who: [], but: null }, false)}.${half}`;
      if (sign.place === 'none') return `None of your photos says it was taken in ${q.where.name}.${half}`;
      if (how) return `I found no ${thing}s ${how}.${half}`;
      return nums?.ready ? 'I found nothing that fits.' : `I haven’t been through your photos yet. I do that while you’re away and the PC is plugged in.`;
    }
    if (sign.place === 'none') return `None of your photos says it was taken in ${q.where.name}. These look most like it.${half}`;
    if (sign.time && q.when?.soft) return `Nothing was taken at ${q.when.label}. These look most like it.${half}`;
    if (sign.doubt && q.text) return `Nothing clearly shows “${cut(q.text)}”. These come closest.${half}`;
    if (q.like) return how || q.text ? `These are like it, ${[q.text && `“${cut(q.text)}”`, how].filter(Boolean).join(', ')}.` : 'These are the most like it.';
    if (q.text) return `Here’s what fits ${told(q)} best.${half}`;
    if (q.order) return `Your ${q.order === 'new' ? 'newest' : 'oldest'} ${thing}s${how ? ` ${how}` : ''}.${half}`;
    const folder = sign.place === 'folder' ? ' I went by the names of the folders.' : '';
    return all > r.photos.length ? `${many(all, thing)}${how ? ` ${how}` : ''}, the finest in front.${folder}${half}` : `${many(all, thing)}${how ? ` ${how}` : ''}.${folder}${half}`;
  }

  /** Puts a wall up, by a question that is understood already. */
  async function put(q, { keep = true, open = true, quiet = false } = {}) {
    const mine = ++picked;
    if (open) show();
    if (!quiet) tell({ busy: true });
    let r;
    try {
      r = await photos.search(q, { most: WALL });
    } catch (e) {
      if (mine === picked) tell({ busy: false });
      throw e;
    }
    if (mine !== picked) return null; // something newer has been asked meanwhile
    if (wall && keep && !wall.empty) before = [...before.slice(-19), wall];
    wall = { id: next++, q, at: Date.now(), photos: r.photos, ids: r.ids, all: r.all, sign: r.sign, ms: r.ms, title: titleOf(q), chips: chips(q), line: `${said(r, q)}${q.unread ? ` I don’t know when “${cut(q.unread, 40)}” is, so I left that out.` : ''}`, like: q.like || 0, focus: 0, picked: [], empty: !r.photos.length };
    if (!quiet) tell({ wall: shown() });
    return { answer: wall.line };
  }
  /** Whether a time, a place or a name says which photos these are. Then the wall is only the front of them. */
  const clear = (w) => !w.groups && !w.q.text && !w.q.like && !!(w.q.when || w.q.where || w.q.who.length);
  const shown = () => wall && { id: wall.id, named: wall.q.who.length > 0, title: wall.title, chips: wall.chips, line: wall.line, photos: wall.photos, all: wall.all, takes: clear(wall) ? wall.all : wall.photos.length, more: !wall.groups && wall.all > wall.photos.length + wall.photos.reduce((n, p) => n + p.more, 0) && wall.photos.length < 240, like: wall.like, back: before.length > 0, groups: wall.groups || null, plain: wall.q.order === 'new' && wall.title === 'Your newest photos', room: wall.room || 0, who: wall.q.who.length === 1 && !wall.q.text && !wall.groups ? wall.q.who[0] : null, album: wall.album || null };
  const blank = () => ({ text: '', not: [], people: '', when: null, where: null, who: [], kind: '', order: '' });

  async function find(said, { narrow = false } = {}) {
    if (!photos.has) return void (show(), tell({ status: status() })) || { answer: on() ? 'Photo search still needs its download. It’s on the page.' : `Photo search is off. It needs one download of ${photos.status().size}, and then works on this PC. You can start it on the page.` };
    const { q, nothing, alone } = await photos.understand(said, narrow && wall ? wall.q : null);
    if (nothing && alone?.unread && narrow) return { answer: `I don’t know when “${cut(alone.unread, 40)}” is. Tell me a month or a year.` };
    if (nothing && narrow) return null;
    return put(nothing ? { ...blank(), order: 'new', ...(alone?.unread && { unread: alone.unread }) } : q);
  }
  async function bigger() {
    const w = wall, r = await photos.search(w.q, { most: WALL, from: w.photos.length });
    if (wall !== w) return null;
    if (!r.photos.length) return { answer: 'That’s all of them.' };
    w.photos.push(...r.photos);
    w.ids.push(...r.ids);
    w.at = Date.now();
    tell({ wall: shown(), grown: true });
    return { answer: many(r.photos.length, 'more photo').replace('more photos', 'more') + '.' };
  }
  function back() {
    const was = before.pop();
    if (!was) return { answer: 'There’s nothing before this.' };
    wall = { ...was, at: Date.now() };
    picked++;
    tell({ wall: shown() });
    return { answer: wall.line };
  }
  /** Which photo is meant: the one of that number, the one that is open, or the one in front. */
  function which(n) {
    if (!wall) return null;
    if (n === -1) return wall.photos.at(-1);
    return n ? wall.photos[n - 1] : wall.photos.find((p) => p.id === (wall.focus || (wall.picked?.length === 1 && wall.picked[0]))) || wall.photos[0];
  }
  const like = (p) => put({ ...blank(), like: p.id });

  // --- doubles --------------------------------------------------------------------------------------------
  async function same({ all = false } = {}) {
    show();
    tell({ busy: true });
    const mine = ++picked, from = wall;
    let groups;
    try {
      groups = await photos.alike(all || !from ? null : [...new Set(from.ids)], { stopped: () => mine !== picked });
    } catch (e) {
      tell({ busy: false });
      throw e;
    }
    if (mine !== picked) return null;
    const going = groups.flatMap((g) => g.photos.filter((p) => !g.keep.includes(p.id))), extra = going.length, room = going.reduce((n, p) => n + p.size, 0), unsure = groups.filter((g) => g.unsure).length;
    if (!groups.length) {
      tell({ busy: false });
      return { answer: all || !from ? 'No two of your photos are nearly the same.' : 'None of these are nearly the same.' };
    }
    if (from && !from.empty) before = [...before.slice(-19), from];
    // Two shots of the same people are shown side by side, and nothing is marked to go: he cannot tell whose smile is the better one.
    const theirs = unsure && `${unsure === 1 && groups.length === 1 ? 'These show' : `${unsure === 1 ? 'One group shows' : `${num(unsure)} groups show`}`} people in different shots of one moment, so ${extra ? 'there ' : ''}I’d leave the choice to you.`;
    const line = [extra > 0 && `${many(extra, 'photo').replace(/^1 photo$/, 'One photo')} ${extra === 1 ? 'is' : 'are'} nearly the same as another one. I’d keep the first of each group.`, theirs].filter(Boolean).join(' ');
    const list = groups.flatMap((g) => g.photos);
    wall = { id: next++, q: from?.q || blank(), at: Date.now(), photos: list, ids: list.map((p) => p.id), all: list.length, sign: {}, title: 'Nearly the same', chips: [], line, focus: 0, picked: [], room, groups: groups.map((g) => ({ ids: g.photos.map((p) => p.id), keep: g.keep })) };
    tell({ wall: shown() });
    return { answer: line };
  }
  /** Into the Recycle Bin, only after a yes, and with a way back. @param ids the ones that go  @param asked the page has shown them and got the yes */
  async function bin(ids, asked = false) {
    const list = (await photos.ask('photos', { ids: [...new Set(ids)].slice(0, 1000) })).filter((p) => photos.includes(p.path));
    if (!list.length) return { answer: 'There’s nothing to put away.' };
    // Of each group one stays, whatever has been pressed.
    const going = new Set(list.map((p) => p.id));
    for (const g of wall?.groups || []) if (g.ids.every((id) => going.has(id))) throw new Error('One of each group has to stay. Pick which one to keep.');
    const job = await undoing().diskOf().plan({ act: 'bin', files: list.map((p) => p.path).join(' | ') });
    const room = list.reduce((n, p) => n + p.size, 0);
    const { yes } = asked ? { yes: true } : await agent.askApproval(`Put ${list.length === 1 ? `“${cut(list[0].name, 40)}”` : `${list.length} photos`} in the Recycle Bin? ${list.length === 1 ? 'It takes' : 'They take'} up ${room > 1e6 ? `${num(Math.round(room / 1e6))} MB` : `${Math.max(1, Math.round(room / 1e3))} KB`}, and you can get ${list.length === 1 ? 'it' : 'them'} back from there.`, { about: 'photos' });
    if (!yes) return { answer: 'I left them all where they are.', no: true };
    const book = undoing().beside(`Put ${many(list.length)} in the Recycle Bin`);
    let answer;
    try {
      await book.run(() => job.run());
    } catch (e) {
      answer = `I couldn’t put them in the Recycle Bin: ${e.message}.`;
    }
    // Only what is really gone counts.
    const gone = (await Promise.all(list.map(async (p) => ((await fs.promises.stat(p.path).catch(() => null)) ? 0 : p.id)))).filter(Boolean);
    if (gone.length) {
      await photos.ask('forget', { ids: gone });
      answer = gone.length === list.length ? `${gone.length === 1 ? 'It’s' : `All ${gone.length} are`} in the Recycle Bin.`.replace('All 2 are', 'Both are') : `${gone.length} of ${list.length} are in the Recycle Bin. I couldn’t move the others.`;
    }
    book.over({ said: answer });
    drop(gone);
    return { answer: answer || 'Nothing was moved.' };
  }
  /** Those that are gone leave the walls. */
  function drop(ids) {
    const set = new Set(ids);
    if (!set.size) return;
    for (const w of [wall, ...before].filter(Boolean)) {
      w.all -= w.ids.filter((id) => set.has(id)).length;
      w.photos = w.photos.filter((p) => !set.has(p.id));
      w.ids = w.ids.filter((id) => !set.has(id));
      if (w.groups) w.groups = w.groups.map((g) => ({ ids: g.ids.filter((id) => !set.has(id)), keep: g.keep.filter((id) => !set.has(id)) })).filter((g) => g.ids.length > 1);
      w.empty = !w.photos.length;
    }
    if (wall?.groups && !wall.groups.length) (wall.groups = null), (wall.photos = []), (wall.empty = true), (wall.done = true);
    if (wall?.done) wall.line = 'No two of these are nearly the same any more.';
    if (wall) tell({ wall: shown() });
  }

  // --- albums -----------------------------------------------------------------------------------------------
  const albumName = (s) => nameOf(s).replace(/[<>:"/\\|?*%]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)$/i, '$& photos');
  /** What an album of this wall would be called. */
  function albumFor(w) {
    const q = w.q, c = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    if (q.like || w.groups) return 'New album';
    return albumName([q.text && c(cut(q.text, 30).replace('…', '')), q.who.map((g) => g.name).join(' and '), q.where?.name, q.when?.label].filter(Boolean).join(', ')) || 'New album';
  }
  async function album(name, ids = null) {
    if (!wall && !ids) return { answer: 'Find some photos first, and I’ll make an album of them.' };
    const mine = ids || wall.picked.length ? null : wall, chosen = ids || (!mine ? wall.picked : clear(mine) ? (await photos.search(mine.q, { most: MOST_ALBUM })).ids : mine.photos.map((p) => p.id));
    // Of what looks nearly the same one is enough, but nobody should have to notice that by counting.
    const left = mine && !clear(mine) ? mine.ids.filter((id) => !chosen.includes(id)) : [];
    const list = (await photos.ask('photos', { ids: chosen.slice(0, MOST_ALBUM) })).filter((p) => photos.includes(p.path));
    if (!list.length) return { answer: 'There are no photos to put in it.' };
    const title = albumName(name) || albumFor(wall), dir = path.join(pictures(), ALBUMS, title), was = fs.existsSync(dir), book = undoing().beside(`Make the album “${title}”`);
    let answer = '';
    try {
      const job = await undoing().diskOf().plan({ act: 'copy', files: list.map((p) => p.path).join(' | '), to: dir });
      await book.run(() => job.run());
    } catch (e) {
      answer = `I couldn’t make the album: ${e.message}.`;
    }
    // What is there now, not what was asked for.
    const there = (await fs.promises.readdir(dir).catch(() => [])).length, n = there && !answer ? list.length : 0;
    answer ||= was ? `“${title}” now has ${many(there)}.` : `The album “${title}” is ready, with ${many(there)}. They’re copies, your photos stay where they are.`;
    if (n && left.length) answer += ` I left out ${left.length === 1 ? 'one that is' : `${left.length} that are`} nearly the same. Say “add them too” if you want ${left.length === 1 ? 'it' : 'them'}.`;
    book.over({ said: answer });
    if (n) wall && (wall.album = { name: title, n: there }), wall && (wall.left = left.length ? { name: title, ids: left } : null);
    tell({ wall: shown(), albums: await albums() });
    return { answer, album: n ? title : '' };
  }
  async function albums() {
    const root = path.join(pictures(), ALBUMS), out = [];
    for (const e of await fs.promises.readdir(root, { withFileTypes: true }).catch(() => [])) {
      if (!e.isDirectory()) continue;
      const list = (await fs.promises.readdir(path.join(root, e.name)).catch(() => [])).filter((f) => /\.\w+$/.test(f) && !/^(?:desktop\.ini|thumbs\.db)$/i.test(f));
      if (list.length) out.push({ name: e.name, n: list.length, at: (await fs.promises.stat(path.join(root, e.name)).catch(() => ({ mtimeMs: 0 }))).mtimeMs });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 40);
  }

  // --- voice ---------------------------------------------------------------------------------------------------
  const DO = {
    page: () => (show(), { answer: photos.has ? 'Here are your photos. Tell me what you’re looking for.' : `Here it is. Photo search needs one download of ${photos.status().size} first.` }),
    // Switching it on means a download, so the size is said and the yes given on the page.
    on: () => (show(), photos.has && !on() ? prefer({ photoSearch: true }) : null, { answer: photos.has ? 'Photo search is on.' : `It needs one download of ${photos.status().size}. Press “Download” on the page, and I’ll begin.` }),
    find: (c) => find(c.said),
    narrow: (c) => (c.people !== undefined ? put({ ...wall.q, people: wall.q.people === 'none' ? '' : c.people }) : find(c.said, { narrow: true })),
    more: () => (wall.groups ? { answer: 'Those are all the groups.' } : bigger()),
    back,
    async afresh() {
      (before = []), (wall = null);
      await put({ ...blank(), order: 'new' }, { open: false });
      return { answer: 'What are you looking for?' };
    },
    like: (c) => { const p = which(c.n); return p ? like(p) : { answer: `There are only ${wall.photos.length} on the wall.` }; },
    open: (c) => { const p = which(c.n); if (!p) return { answer: `There are only ${wall.photos.length} on the wall.` }; wall.focus = p.id; show(); tell({ focus: p.id }); return { answer: 'Here it is.' }; },
    folder: async (c) => { const p = which(c.n); if (!p) return { answer: `There are only ${wall.photos.length} on the wall.` }; await reveal(p.id); return { answer: `It’s in the folder “${cut(p.folder, 40)}”.` }; },
    same: (c) => same(c),
    bin: () => bin(doubles()),
    album: async (c) => {
      if (c.find) {
        const got = await find(c.find);
        if (!photos.has || !wall || wall.empty) return got;
        // Everything that fits when a time or a place says which ones; the wall when it is a matter of likeness.
        if (!wall.q.text) {
          const r = await photos.search(wall.q, { most: MOST_ALBUM });
          return album(c.name, r.ids);
        }
      }
      return album(c.name);
    },
    also: () => { const { name, ids } = wall.left; return album(name, ids); },
    taken(c) {
      const p = which(c.n);
      if (!p) return { answer: `There are only ${wall.photos.length} on the wall.` };
      const day = p.sure ? new Date(p.taken).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
      if (c.what === 'where') return { answer: p.place ? `In ${p.place}${day ? `, on ${day}` : ''}.` : `The photo doesn’t say where. It’s in the folder “${cut(p.folder, 40)}”.` };
      return { answer: day ? `On ${day}${p.place ? `, in ${p.place}` : ''}.` : 'The photo doesn’t say when it was taken.' };
    },
    people: () => (show(), tell({ people: true }), { answer: faces() ? 'Here are the people in your photos.' : 'Face groups are off. You can switch them on further down the page.' }),
    go() {
      show();
      const s = photos.status();
      if (!s.has) return { answer: `Photo search needs one download of ${s.size} first. It’s on the page.` };
      if (s.held === 'battery') return { answer: 'Your PC runs on its battery. I’ll go on when it’s plugged in.' };
      photos.hurry(true);
      return { answer: 'I’m going through your photos now. You can watch it on the page.' };
    },
    stop: () => (photos.hurry(false), { answer: 'I’ve stopped. I’ll go on while you’re away.' }),
    async far() {
      if (!photos.has) return { answer: 'Photo search isn’t set up yet, so I haven’t looked at any.' };
      const n = await photos.ask('numbers');
      return { answer: n.waiting ? `I’ve been through ${num(n.ready)} of ${many(n.photos)}.` : n.ready < n.photos ? `I know ${num(n.ready)} of your ${num(n.photos)} photos. The page says what’s with the others.` : n.photos ? `I’ve been through all ${num(n.ready)} of your photos.` : 'I haven’t found any photos yet.' };
    },
    // Off means that nothing made of the photos stays, so the names that they gave are worth a question.
    async off() {
      if (!on()) return { answer: 'Photo search is off.' };
      const { yes } = await agent.askApproval('Switch photo search off? I delete the previews, dates, places and face groups. The photos themselves stay.', { about: 'photos' });
      if (yes) prefer({ photoSearch: false });
      return { answer: yes ? 'Photo search is off.' : 'It stays on.' };
    },
    async offFaces() {
      if (!faces()) return { answer: 'Face groups are off.' };
      const { yes } = await agent.askApproval('Switch face groups off? I delete the groups and the names you gave them. The photos themselves stay.', { about: 'photos' });
      if (yes) prefer({ photoFaces: false });
      return { answer: yes ? 'Face groups are off.' : 'They stay on.' };
    },
    async clear() {
      const { yes } = await agent.askApproval('Delete everything I know about your photos? That’s the previews, dates and places, the face groups with their names, and the download. The photos themselves stay.', { about: 'photos' });
      return { answer: yes ? await off() : 'I kept it.' };
    },
    async clearFaces() {
      const { yes } = await agent.askApproval('Delete all face groups and their names? The photos themselves stay.', { about: 'photos' });
      return { answer: yes ? await noFaces() : 'I kept them.' };
    },
  };
  const doubles = () => (wall?.groups || []).flatMap((g) => g.ids.filter((id) => !g.keep.includes(id)));
  async function off() {
    prefer({ photoSearch: false, photoFaces: false });
    wall = null;
    before = [];
    const ok = await photos.clear();
    tell({ wall: null, status: status() });
    return ok ? 'All of it is deleted. Your photos are untouched.' : 'I couldn’t delete all of it. Please try again on the page.';
  }
  async function noFaces() {
    prefer({ photoFaces: false });
    const ok = await photos.clearFaces();
    if (wall?.q.who.length) (wall = null), (before = []), tell({ wall: null });
    before = before.filter((w) => !w.q.who.length);
    tell({ status: status() });
    return ok ? 'The face groups and names are deleted.' : 'I couldn’t delete the face groups. Please try again on the page.';
  }
  const skill = {
    order: 7.21, // before the pictures from the web (refs) and the files of the PC (files)
    match(text, info = {}) {
      if (info.wasAsked || info.practice) return null;
      const c = command(text, { wall: fresh() && (!!visit || Date.now() - wall.at < 3 * 60e3), seen: !!visit, same: !!wall?.groups, left: !!wall?.left, names: faces() ? photos.names().map((g) => g.name) : [], on: on() });
      if (!c || (!on() && !['on', 'off', 'offFaces', 'page', 'clear', 'clearFaces'].includes(c.act)) || (c.act === 'page' && !on() && !/photo search/i.test(text))) return null;
      photos.warm();
      return { care: 'soon', run: async () => {
        try {
          return await DO[c.act](c);
        } catch (e) {
          return { answer: e.ended ? 'That was interrupted. Please ask me again.' : /[.!?]$/.test(e.message) ? e.message : `That didn’t work: ${e.message}.` };
        }
      } };
    },
  };
  talk.use(skill);
  // Half a sentence is enough to know that it will be about photos: then the network is there when it ends.
  talk.on?.('caption', (c) => on() && !photos.worker.child && c.kind === 'user' && /\b(?:photos?|pictures?)\b/i.test(c.text || '') && photos.warm());
  const service = (pack.photos = { on: () => on() && photos.has, find, line: () => wall?.line || '' });

  // --- when it works -----------------------------------------------------------------------------------------
  const first = setTimeout(() => photos.start(), more.soon ?? START_MS);
  first.unref?.();
  const heed = () => photos.going && photos.held() && photos.halt();
  powerMonitor?.on?.('on-battery', heed);
  agent.on?.('begin', heed);
  const status = () => ({ ...photos.status(), folders: photos.roots().map((r) => ({ ...r, name: path.basename(r.dir) || r.dir, n: photos.at.numbers?.roots?.[r.dir] || 0 })) });
  let telling = null, was = JSON.stringify([on(), faces()]);
  photos.on('status', () => {
    telling ||= setTimeout(() => ((telling = null), tell({ status: status() })), 120);
    telling.unref?.();
  });
  photos.on('gone', drop);
  photos.on('finished', () => tell({ status: status(), fresh: true }));
  onSettings?.(() => {
    const now = JSON.stringify([on(), faces()]);
    if (now === was) return;
    const [had, hadFaces] = JSON.parse(was);
    was = now;
    // Switched off, everything that was made of the photos goes from the disk as well. The download stays for another time.
    if (had && !on()) (wall = null), (before = []), photos.clear({ models: false }), tell({ wall: null });
    else if (hadFaces && !faces()) photos.clearFaces({ models: false });
    tell({ status: status() });
  });
  if (!on() && fs.existsSync(photos.file)) photos.clear({ models: false }).catch(() => {}); // an interrupted switch-off
  onQuit?.(() => {
    clearTimeout(first);
    visit?.release();
    photos.close();
    if (!more.darkroom) darkroom.end();
    if (pack.photos === service) pack.photos = null;
  });

  // --- the page -------------------------------------------------------------------------------------------------
  const one = async (id) => {
    const [p] = await photos.ask('photos', { ids: [Number(id)] });
    if (!p || !photos.includes(p.path)) throw new Error('That photo has moved or is no longer there.');
    return p;
  };
  const reveal = async (id) => shell.showItemInFolder((await one(id)).path);
  const large = async (file, most) => {
    const bytes = /\.(?:hei[cf]|tiff?)$/i.test(file) ? await throughWindows(file) : new Uint8Array(await fs.promises.readFile(file));
    return url((await darkroom.picture({ bytes, to: 'jpg', most, quality: 0.88 })).bytes);
  };
  const covers = new Map(), numbers = (list, most = 300) => (Array.isArray(list) ? list.map(Number).filter(Number.isSafeInteger).slice(0, most) : []);
  const people = () => (faces() ? photos.people.list() : []);
  /** One of his own pages asks for a thing; what is wrong is told in a sentence that can be read. */
  const guarded = (fn) => async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      throw e.ended ? new Error('That was interrupted. Please try again.') : e;
    }
  };
  const api = {
    async view() {
      if (on() && photos.has) {
        photos.warm();
        await photos.ask('numbers').then((n) => (photos.at.numbers = n), () => {});
        // The page never opens on nothing: what was taken last hangs there until they ask for something.
        if (!fresh() && photos.at.numbers?.ready) (before = []), (wall = null), await put({ ...blank(), order: 'new' }, { open: false, quiet: true }).catch(() => {});
      }
      return { status: status(), wall: shown(), albums: await albums(), ideas: on() && photos.has && photos.at.numbers?.ready ? await photos.ask('ideas').catch(() => null) : null, people: people() };
    },
    enter() {
      const win = home.window();
      if (!win || win.isDestroyed?.()) throw new Error('Open this page again.');
      visit?.release();
      const id = randomUUID(), release = protect(win); // Bob's own look at the screen leaves their photos out
      visit = { id, win, release };
      win.once?.('closed', () => visit?.id === id && (release(), (visit = null)));
      return id;
    },
    // Opened again, the new page comes before the old one goes. The old one must not take the cover off the new one.
    leave(id) {
      if (visit?.id !== id) return;
      visit.release();
      visit = null;
    },
    /** The yes to the download, with its size on the button. */
    async download(what) {
      if (what === 'faces') {
        if (!photos.people.able) throw new Error('This PC can’t encrypt the names, so face groups stay off.');
        prefer({ photoFaces: true });
      } else prefer({ photoSearch: true });
      photos.fetchModels(what === 'faces' ? 'faces' : 'photos').then(() => {
        if (what !== 'faces' && photos.has) photos.look({ quick: true }).catch(() => {}); // so that the page can say how many there are
        tell({ status: status() });
      });
    },
    cancel: () => void photos.loading?.abort(),
    async search(text) {
      const words = String(text || '').trim().slice(0, 300);
      if (words) await put((await photos.understand(words)).q, { open: false });
    },
    /** One thing more, or one thing less, about the wall that is there. */
    async narrow(text) {
      if (!wall) return api.search(text);
      const c = command(String(text), { wall: true, seen: true, left: !!wall.left, same: !!wall.groups, names: photos.names().map((g) => g.name) });
      if (c && c.act !== 'narrow' && c.act !== 'find') return (await DO[c.act](c))?.answer;
      if (c?.people !== undefined) return void (await DO.narrow(c));
      const { q, nothing } = await photos.understand(String(c?.said || text).slice(0, 300), wall.q);
      if (nothing) throw new Error('I didn’t understand that. Try “only from Italy” or “without people”.');
      await put(q, { open: false });
    },
    async without(key) {
      if (!wall) return;
      const q = structuredClone(wall.q), [k, n] = String(key).split(':');
      if (k === 'who') q.who = q.who.filter((g) => g.id !== Number(n));
      else if (k === 'not') q.not.splice(Number(n), 1);
      else if (['text', 'people', 'order'].includes(k)) q[k] = '';
      else if (['when', 'where', 'but'].includes(k)) delete q[k], k !== 'but' && (q[k] = null);
      await put(q, { open: false });
    },
    more: async () => void (wall && (await bigger())),
    back: () => void back(),
    afresh: async () => void (await DO.afresh()),
    like: async (id) => void (await like(await one(id))),
    same: async (all) => (await same({ all: all === true }))?.answer,
    person: async (id) => void (await put({ ...blank(), who: photos.names().filter((g) => g.id === Number(id)).concat(photos.names().some((g) => g.id === Number(id)) ? [] : [{ id: Number(id), name: 'This person' }]) }, { open: false })),
    keep({ group, id } = {}) {
      const g = wall?.groups?.[group];
      if (!g || !g.ids.includes(id)) return;
      const has = g.keep.includes(id);
      if (has && g.keep.length === 1) return void tell({ wall: shown() }); // one stays
      g.keep = has ? g.keep.filter((x) => x !== id) : [...g.keep, id];
      wall.at = Date.now();
      tell({ wall: shown() });
    },
    /** Pressed in a dialog that showed which ones go: that was the yes. */
    bin: async (ids) => (await bin(ids ? numbers(ids, 1000) : doubles(), true)).answer,
    pick: (ids) => void (wall && ((wall.picked = numbers(ids, MOST_ALBUM)), (wall.at = Date.now()))),
    pictures: async (ids) => (await photos.ask('pictures', { ids: numbers(ids) })).map(([id, b]) => [id, url(b)]),
    /** The photo itself, as large as the page shows it. */
    large: async ({ id, most = 1600 } = {}) => large((await one(id)).path, Math.min(2560, Math.max(400, Number(most) || 1600))),
    focus: (id) => void (wall && ((wall.focus = Number(id) || 0), (wall.at = Date.now()))),
    open: async (id) => files.open((await one(id)).path),
    reveal,
    albumName: () => (wall ? albumFor(wall) : ''),
    album: async ({ name, ids } = {}) => (await album(String(name || ''), ids?.length ? numbers(ids, MOST_ALBUM) : null)),
    openAlbum: (name) => {
      const dir = path.join(pictures(), ALBUMS, path.basename(String(name)));
      if (!fs.existsSync(dir)) throw new Error('That album is no longer there.');
      return shell.openPath(dir);
    },
    go: (yes) => {
      if (yes && !photos.plugged()) throw new Error('Your PC runs on its battery. Plug it in, and I’ll go on.');
      photos.hurry(yes === true);
    },
    again: () => photos.again(),
    folder: async ({ dir, how } = {}) => {
      if (['on', 'off', 'drop'].includes(how) && photos.roots().some((r) => r.dir === dir)) await photos.folder(dir, how);
    },
    addFolder: async () => {
      const { filePaths } = await dialog.showOpenDialog(home.window(), { title: 'Add a folder with photos', properties: ['openDirectory'] });
      if (filePaths?.[0]) await photos.folder(filePaths[0], 'add'), await photos.look({ quick: true });
    },
    store: () => shell.openExternal('ms-windows-store://pdp/?ProductId=9PMMSR1CGPWG'), // HEIF Image Extensions
    // --- people
    people,
    async cover(id) {
      if (!faces()) return '';
      const c = photos.people.cover(Number(id));
      if (!c) return '';
      const key = `${id}:${c[0]}`;
      if (!covers.has(key)) {
        const p = await one(c[0]), bytes = /\.(?:hei[cf]|tiff?)$/i.test(p.path) ? await throughWindows(p.path) : new Uint8Array(await fs.promises.readFile(p.path));
        covers.set(key, url((await darkroom.piece({ bytes, box: c[1] })).bytes));
      }
      return covers.get(key);
    },
    name: ({ id, name } = {}) => (photos.people.name(Number(id), name), covers.clear(), people()),
    notThem({ photo, id } = {}) {
      photos.people.notThem(Number(photo), Number(id));
      drop([]);
      if (wall) wall.photos = wall.photos.filter((p) => p.id !== Number(photo)), wall.ids = wall.ids.filter((x) => x !== Number(photo)), wall.all--;
      tell({ wall: shown() });
      return people();
    },
    faces: (yes) => void prefer({ photoFaces: yes === true }),
    clearFaces: () => (covers.clear(), noFaces()),
    off: () => (covers.clear(), void prefer({ photoSearch: false })),
    clear: () => (covers.clear(), off()),
  };
  home.page('photos', Object.fromEntries(Object.entries(api).map(([k, fn]) => [k, guarded(fn)])));

  /** For parts/saved.js: what is kept, and a way to delete it. */
  const list = () => (fs.existsSync(photos.file) ? [{ id: 'photos', name: 'what I know about your photos', at: photos.kept.scanned || 0 }] : []).concat(fs.existsSync(photos.people.file) ? [{ id: 'faces', name: 'the face groups', at: 0 }] : []);
  return { photos, skill, list, drop: (id) => (id === 'faces' ? noFaces() : off()), status, wall: () => wall };
};
