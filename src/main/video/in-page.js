'use strict';
// The part that works inside a page with a video: what the page itself offers to whoever watches it. Captions come from
// the tracks of the <video>, from the caption files its own player has loaded, or from the transcript panel that a viewer
// can open. It plays, pauses, goes to a second and draws one still. It never fetches the video, and nothing behind a
// lock: where the browser says that a film is protected, there is no picture of it.
//
// The same text runs in two places: the browser link loads it as video.js (see browser-extension/build.js), and Bob's own
// browser gets it as words. So the function stands on its own and brings its table along.

/* global document, location, performance, HTMLMediaElement */
/**
 * @param req { do: 'state' | 'captions' | 'chapters' | 'seek' | 'play' | 'pause' | 'still' | 'probe' | 'listen' | 'hush',
 *              at: second, play: true to go on from there, skip: rows to leave out, times: [seconds], width: px, rate }
 * @param again (address) => its text. Only Bob's own browser brings one: the extension never asks the net for anything
 * @returns something that can be sent as JSON; { error: a word } when it did not work
 */
function inVideo(req, again = null) {
  // Where things are, for each site and several ways each. When none of them is there, that is said and not guessed at.
  const SITES = [
    { id: 'youtube', name: 'YouTube', host: /(?:^|\.)youtube(?:-nocookie)?\.com$/,
      video: ['#movie_player video.html5-main-video', 'video.html5-main-video', '#player video', 'video'],
      title: ['ytd-watch-metadata h1', '#title h1', 'h1.title', 'h1'], by: ['ytd-channel-name a', '#owner #channel-name a', '[itemprop=author] [itemprop=name]'],
      rows: ['ytd-transcript-segment-renderer', 'transcript-segment-view-model', 'ytd-engagement-panel-section-list-renderer[target-id*=transcript] [role=button][class*=segment]'],
      rowTime: ['.segment-timestamp', '[class*=Timestamp]', '[class*=timestamp]'], rowText: ['.segment-text', '[class*=segment-text]', 'span[role=text]', 'yt-formatted-string'],
      before: ['ytd-watch-metadata #expand', 'tp-yt-paper-button#expand', '#description [aria-label*="more" i]'],
      open: ['ytd-video-description-transcript-section-renderer button', 'button[aria-label*="transcript" i]:not([aria-label*="close" i])'],
      shut: ['ytd-engagement-panel-section-list-renderer[target-id*=transcript] #visibility-button button', 'button[aria-label*="close transcript" i]'],
      chapters: ['ytd-macro-markers-list-item-renderer', 'ytd-horizontal-card-list-renderer [class*=marker]'], chapterTime: ['#time', '[class*=time]'], chapterText: ['#details h4', 'h4', '[title]'],
      about: ['ytd-text-inline-expander', '#description-inline-expander', '#description'], files: /\/api\/timedtext\?/, ad: ['.ad-showing', '.ad-interrupting'], live: ['.ytp-live', '.ytp-live-badge:not([disabled])'] },
    { id: 'vimeo', name: 'Vimeo', host: /(?:^|\.)vimeo(?:pro)?\.com$/,
      video: ['.player video', '[data-player] video', 'video'], title: ['[data-testid*=title] h1', 'h1', '.vp-title h1'], by: ['a[href^="/user"]', '.byline a'],
      rows: ['[data-testid*=transcript] [data-start]', '[class*=transcript i] [role=button]', '[class*=TranscriptCue]', '[class*=transcript i] li'],
      rowTime: ['[data-start]', 'time', '[class*=time i]'], rowText: ['[class*=text i]', 'p', 'span:last-child'],
      before: [], open: ['button[aria-label*="transcript" i]', '[data-transcript-button]'], shut: ['button[aria-label*="close transcript" i]'],
      chapters: ['[class*=chapter i] li', '[data-chapter]'], chapterTime: ['time', '[class*=time i]'], chapterText: ['[class*=title i]', 'span'],
      about: ['[class*=description i]'], files: /\/texttrack\/|\.vtt(?:$|\?)|\/captions\//, ad: [], live: ['.vp-live'] },
    { id: 'course', name: 'this course', host: /^/,
      video: ['.video-js video', '.jwplayer video', '.plyr video', '.vjs-tech', '[class*=player i] video', 'main video', 'article video', 'video'], title: ['main h1', 'article h1', 'h1', '[class*=lesson-title i]'], by: ['[rel=author]', '[class*=instructor i] a'],
      rows: ['[class*=transcript i] [data-start]', '.subtitles-menu [data-start]', '[class*=transcript i] [data-time]', '.rc-Phrase', '[data-purpose*=transcript-cue]', '[class*=transcript i] li', '[class*=transcript i] p'],
      rowTime: ['[data-start]', '[data-time]', 'time', '[class*=time i]'], rowText: ['[class*=text i]', 'span:not([class*=time i])'],
      before: [], open: ['button[aria-controls*="transcript" i]', 'button[class*=transcript i]', '[role=tab][id*=transcript i]', 'summary[class*=transcript i]'], shut: [],
      chapters: ['[class*=chapter i] li', '[data-chapter]', 'ol[class*=marker i] li'], chapterTime: ['time', '[data-start]', '[class*=time i]'], chapterText: ['[class*=title i]', 'a', 'button', 'span:not([class*=time i])'],
      about: ['[class*=description i]'], files: /\.(?:vtt|srt|sbv|ttml|dfxp)(?:$|\?)/i, ad: ['.ima-ad-container:not([style*=none])'], live: [] },
  ];
  const site = SITES.find((s) => s.host.test(location.hostname)), PAGE = 2500, WAIT = 4000;
  // What the button is called, in the languages that films are mostly watched in.
  const TRANSCRIPT = /^(?:(?:(?:show|open|view) )?transcript|transkript(?: anzeigen)?|(?:mostrar )?transcripción|(?:afficher la )?transcription|(?:mostra )?trascrizione|(?:mostrar )?transcrição|transcript(?:ie)? (?:tonen|weergeven)|(?:visa )?transkription|(?:vis )?(?:transskription|transkripsjon|udskrift)|(?:pokaż )?transkrypcj[aęe]|transkripti? göster|(?:показать )?(?:расшифровк[ау](?: видео)?|текст видео)|文字起こし(?:を表示)?|스크립트(?: 표시)?|(?:显示|顯示)?(?:转录稿|轉錄稿|文字转录|文字記錄|内容转文字))$/i;
  const clean = (s) => String(s || '').replace(/[\s\u200b-\u200f\u2028-\u202e\ufeff]+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const first = (list, root = document) => { for (const s of list) { const el = root.querySelector(s); if (el) return el; } return null; };
  const all = (list, root = document) => { for (const s of list) { const found = [...root.querySelectorAll(s)]; if (found.length > 1) return found; } return []; };
  /** "1:02:03", "2:05", "62.5" or "1 minute, 5 seconds", in seconds. */
  const seconds = (s) => {
    s = clean(s);
    const m = /(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,]\d+)?/.exec(s);
    if (m) return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    return /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;
  };
  const room = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, r.width) * Math.max(0, r.height); };
  /** The one that is watched: the largest that can be seen, else the one the site keeps its film in. */
  function find() {
    const seen = [...document.querySelectorAll('video')].filter((v) => room(v) > 160 * 90).sort((a, b) => (b.paused ? 0 : 1) - (a.paused ? 0 : 1) || room(b) - room(a));
    return seen[0] || first(site.video);
  }
  const video = find(), key = location.hostname + location.pathname + (new URLSearchParams(location.search).get('v') || '');
  const kept = (globalThis.__bobVideo = globalThis.__bobVideo?.key === key ? globalThis.__bobVideo : { key, rows: null });
  if (!video) {
    // A player in a box of another site can't be reached from here, and Bob does not reach round that.
    const box = [...document.querySelectorAll('iframe[src]')].filter((f) => room(f) > 200 * 110 && /youtube|vimeo|wistia|player|video|embed|kaltura|panopto|brightcove/i.test(f.src)).sort((a, b) => room(b) - room(a))[0];
    let host = '', src = '';
    try { const u = new URL(box.src); [host, src] = [u.hostname, u.origin + u.pathname]; } catch {}
    return { error: host ? 'boxed' : 'novideo', host, src, site: site.id };
  }
  const locked = () => !!video.mediaKeys;
  const length = () => (Number.isFinite(video.duration) ? video.duration : 0);

  function state() {
    const r = video.getBoundingClientRect(), t = first(site.title);
    const v = new URLSearchParams(location.search).get('v'); // no other part of the address is needed to find it again
    return { key, link: /^https?:$/.test(location.protocol) ? location.origin + location.pathname + (v ? `?v=${encodeURIComponent(v)}` : '') : '', site: site.id, name: site.id === 'course' ? location.hostname.replace(/^www\./, '') : site.name, title: clean(t?.innerText || document.title.replace(/\s[-–|]\s[^-–|]*$/, '')).slice(0, 200), by: clean(first(site.by)?.innerText).slice(0, 80),
      at: video.currentTime, length: length(), paused: video.paused, rate: video.playbackRate, locked: locked(), live: video.duration === Infinity || !!first(site.live), ad: !!first(site.ad),
      ready: video.readyState, wide: video.videoWidth, high: video.videoHeight, rect: { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio } };
  }

  // --- captions -----------------------------------------------------------------------------------------------------
  const lang = (s) => clean(s).toLowerCase().slice(0, 2);
  const like = lang( document.documentElement.lang || navigator.language || 'en');
  const better = (a, b) => (lang(b.language) === like) - (lang(a.language) === like) || (/auto|generated/i.test(a.label) - /auto|generated/i.test(b.label));
  /** The rows of a track. One that is off is asked for its words without showing them, and is put back. */
  async function rowsOf(track, wait = WAIT) {
    const was = track.mode;
    if (was === 'disabled') track.mode = 'hidden';
    for (const end = Date.now() + wait; !track.cues?.length && Date.now() < end; ) await sleep(60);
    const rows = [...(track.cues || [])].map((c) => [c.startTime, c.endTime, c.text || clean(c.getCueAsHTML?.().textContent)]);
    if (was === 'disabled') track.mode = was;
    return rows;
  }
  async function fromTracks() {
    const tracks = [...video.textTracks].filter((t) => ['subtitles', 'captions'].includes(t.kind)).sort(better);
    for (const [i, t] of tracks.slice(0, 3).entries()) {
      const rows = await rowsOf(t, i ? 700 : 2500); // the whole answer has to be there within twelve seconds
      if (rows.length) return { from: 'track', lang: t.language || '', auto: /auto|generated/i.test(t.label), rows };
    }
    return null;
  }
  /** What the page's own player has asked for already, once more from the same address. */
  async function fromFiles() {
    if (!again) return null;
    const names = performance.getEntriesByType('resource').map((e) => e.name), loaded = names.filter((n) => site.files.test(n));
    const cut = await fromPieces([...new Set(names.filter((n) => /\.m3u8(?:$|[?#])/i.test(n)))].slice(-6));
    if (cut) return cut;
    const named = [...video.querySelectorAll('track[src]')].filter((t) => /^(?:sub|cap|$)/.test(t.getAttribute('kind') || '')).map((t) => t.src);
    const alike = (n) => n.split(/[?#]/)[0].replace(/\d+/g, '0');
    for (const url of [...new Set([...loaded.reverse(), ...named])].slice(0, 4)) {
      // One piece of many, and no list of them: what a few minutes say must not pass for the whole film.
      if (!named.includes(url) && !/timedtext/.test(url) && new Set(loaded.filter((n) => alike(n) === alike(url)).map((n) => n.split(/[?#]/)[0])).size > 2) continue;
      const text = await again(url);
      if (text.length > 20 && text.length < 6e6) return { from: 'file', lang: /[?&](?:lang|tlang)=([\w-]+)/.exec(url)?.[1] || '', auto: /[?&]kind=asr/.test(url), text };
    }
    return null;
  }
  /** Films that come in pieces have their captions in pieces too, and the player loads only those it needs just then. Its own list names them all. */
  async function fromPieces(lists) {
    const from = (list, s) => { try { const u = new URL(s, list); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
    const texts = [], field = (line, n) => new RegExp(`[:,]${n}=(?:"([^"]*)"|([^,]*))`).exec(line)?.slice(1).find((x) => x !== undefined) || '';
    for (const url of lists) texts.push({ url, text: await again(url), lang: '' });
    const offered = texts.flatMap(({ url, text }) => text.split(/\r?\n/).filter((l) => /^#EXT-X-MEDIA:/.test(l) && field(l, 'TYPE') === 'SUBTITLES' && field(l, 'URI'))
      .map((l) => ({ url: from(url, field(l, 'URI')), language: field(l, 'LANGUAGE'), label: field(l, 'NAME'), forced: field(l, 'FORCED') === 'YES', usual: field(l, 'DEFAULT') === 'YES' })));
    const best = offered.filter((o) => o.url && !o.forced).sort((a, b) => better(a, b) || b.usual - a.usual)[0];
    if (best) texts.unshift({ url: best.url, text: texts.find((t) => t.url === best.url)?.text || await again(best.url), lang: best.language });
    for (const { url, text, lang: spoken } of texts) {
      const parts = [];
      let at = 0, long = 0;
      for (const l of text.split(/\r?\n/)) {
        if (/^#EXTINF:/.test(l)) long = parseFloat(l.slice(8)) || 0;
        else if (l.trim() && !l.startsWith('#')) { parts.push({ url: from(url, l.trim()), at, long }); at += long; }
      }
      if (!parts.length || parts.length > 3000 || !parts.every((p) => /\.(?:web)?vtt(?:$|[?#])/i.test(p.url))) continue;
      const got = [], end = Date.now() + 15000;
      let next = 0;
      await Promise.all(Array.from({ length: 8 }, async () => { while (next < parts.length && Date.now() < end) { const i = next++; got[i] = await again(parts[i].url); } }));
      if (parts.some((_, i) => !got[i])) continue; // with a hole in it he would say that something was not said
      return { from: 'file', lang: spoken, auto: false, text: parts.map((p, i) => `PART ${p.at} ${p.long}\n${got[i]}\n`).join('\n') };
    }
    return null;
  }
  function panelRows() {
    const out = [];
    for (const row of all(site.rows)) {
      const mark = row.matches('[data-start],[data-time]') ? row : first(site.rowTime, row);
      const at = seconds(mark?.dataset?.start ?? mark?.dataset?.time ?? mark?.innerText ?? mark?.textContent);
      const words = first(site.rowText, row), text = clean((words && words !== mark ? words : row).textContent).replace(/^\s*(?:\d+:)?\d{1,2}:\d{2}\s*/, '');
      if (Number.isFinite(at) && text) out.push([at, null, text]);
    }
    return out;
  }
  async function fromPanel() {
    let rows = panelRows();
    if (rows.length) return { from: 'panel', rows };
    const button = () => first(site.open) || [...document.querySelectorAll('button,[role=button],[role=tab],summary')].find((b) => TRANSCRIPT.test(clean(b.innerText || b.getAttribute('aria-label'))));
    let b = button();
    if (!b) { first(site.before)?.click(); await sleep(250); b = button(); }
    if (!b) return null;
    b.click(); // the same button that a viewer presses to read along
    for (const end = Date.now() + WAIT; !rows.length && Date.now() < end; rows = panelRows()) await sleep(120);
    if (rows.length) { await sleep(200); rows = panelRows(); }
    first(site.shut)?.click();
    return rows.length ? { from: 'panel', rows } : null;
  }
  async function captions() {
    kept.rows ||= await fromTracks() || await fromFiles() || await fromPanel();
    const it = kept.rows;
    if (!it) return { error: 'nocaptions', tracks: video.textTracks.length, panel: !!first(site.open) };
    const skip = req.skip || 0, { rows, text, ...about } = it;
    return rows ? { ...about, total: rows.length, rows: rows.slice(skip, skip + PAGE).map(([a, b, s]) => [Math.round(a * 100) / 100, b === null ? null : Math.round(b * 100) / 100, s.slice(0, 1000)]) } :
      { ...about, total: text.length, text: text.slice(skip, skip + 300000) };
  }

  // --- chapters -----------------------------------------------------------------------------------------------------
  async function chapters() {
    const track = [...video.textTracks].find((t) => t.kind === 'chapters'), from = (name, list) => ({ from: name, list: list.slice(0, 200) });
    if (track) { const rows = await rowsOf(track, 1500); if (rows.length) return from('track', rows.map(([at, , title]) => ({ at, title: clean(title).slice(0, 160) }))); }
    const seen = new Set(), list = [];
    for (const row of all(site.chapters)) {
      const mark = first(site.chapterTime, row) || row, at = seconds(mark.dataset?.start ?? mark.textContent), name = first(site.chapterText, row);
      const title = clean(name?.getAttribute?.('title') || (name && name !== mark ? name : row).textContent).replace(/(?:\d+:)?\d{1,2}:\d{2}/, '').trim();
      if (Number.isFinite(at) && title && !seen.has(at)) { seen.add(at); list.push({ at, title: title.slice(0, 160) }); }
    }
    if (list.length > 1) return from('list', list.sort((a, b) => a.at - b.at));
    // Times that the author has written under it: "0:00 Intro".
    const text = first(site.about)?.innerText || '', told = [];
    for (const line of text.split('\n')) {
      const m = /^\W*((?:\d+:)?\d{1,2}:\d{2})\s*[-–—:|)\]]*\s*(\S.{1,120})$/.exec(line.trim());
      if (m) told.push({ at: seconds(m[1]), title: clean(m[2]) });
    }
    return told.length > 2 && told.every((c, i) => !i || c.at > told[i - 1].at) && (!length() || told.at(-1).at <= length()) ? from('text', told) : from('', []);
  }

  // --- playing ------------------------------------------------------------------------------------------------------
  const played = async () => { try { await Promise.race([video.play(), sleep(2500)]); } catch { return false; } return !video.paused; };
  async function go(at) {
    const to = Math.max(0, length() ? Math.min(at, Math.max(0, length() - 0.2)) : at);
    if (Math.abs(video.currentTime - to) < 0.05 && video.readyState >= 2) return true;
    const there = new Promise((r) => video.addEventListener('seeked', () => r(true), { once: true }));
    video.currentTime = to;
    if (await Promise.race([there, sleep(WAIT).then(() => false)])) return true;
    return Math.abs(video.currentTime - to) < 1;
  }
  async function seek() {
    if (first(site.ad)) return { error: 'ad' };
    if (!Number.isFinite(req.at) || !(await go(req.at))) return { error: 'noseek' };
    const playing = req.play ? await played() : !video.paused;
    return { ok: true, at: video.currentTime, playing, ...(req.play && !playing ? { held: true } : {}) };
  }

  // --- stills -------------------------------------------------------------------------------------------------------
  /** Something with the picture at a second, and then everything as it was. */
  async function during(fn) {
    if (locked()) return { error: 'locked' };
    if (first(site.ad)) return { error: 'ad' };
    const was = { at: video.currentTime, paused: video.paused, sound: video.muted };
    video.muted = true; // nobody needs to hear the jumps
    try {
      if (video.readyState < 2) { await played(); for (const end = Date.now() + WAIT; video.readyState < 2 && Date.now() < end; ) await sleep(60); }
      video.pause();
      if (!video.videoWidth) return { error: 'nopicture' };
      return await fn();
    } finally {
      await go(was.at);
      if (!was.paused) await played();
      video.muted = was.sound;
    }
  }
  function drawn(width) {
    const w = Math.min(width, video.videoWidth), c = document.createElement('canvas');
    Object.assign(c, { width: w, height: Math.round((w * video.videoHeight) / video.videoWidth) });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(video, 0, 0, c.width, c.height);
    return { c, g };
  }
  const painted = () => new Promise((r) => { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => r()); setTimeout(r, 120); });
  async function still() {
    return during(async () => {
      if (Number.isFinite(req.at) && !(await go(req.at))) return { error: 'noseek' };
      await painted();
      const { c } = drawn(Math.max(320, Math.min(1280, req.width || 960)));
      try { return { at: video.currentTime, image: c.toDataURL('image/jpeg', 0.72), wide: c.width, high: c.height }; } catch { return { error: 'tainted' }; }
    });
  }
  /** Small grey pictures of several seconds, to see on the PC where a menu or a box has come up. */
  async function probe() {
    return during(async () => {
      const out = [], end = Date.now() + 9000;
      for (const at of (req.times || []).slice(0, 40)) {
        if (Date.now() > end) break; // the rest is asked for again
        if (!(await go(at))) continue;
        await painted();
        const { g } = drawn(96), { width, height } = g.canvas;
        let data;
        try { ({ data } = g.getImageData(0, 0, width, height)); } catch { return { error: 'tainted' }; }
        let grey = '';
        for (let i = 0; i < data.length; i += 4) grey += String.fromCharCode(65 + Math.round((data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 8));
        out.push({ at, w: width, h: height, grey });
      }
      return { shots: out };
    });
  }

  // --- listening, only in Bob's own browser and only after a yes ----------------------------------------------------
  /** Gives the sound that came since the last time, 24,000 samples a second in 16 bits. The film itself is not kept. */
  async function listen() {
    if (locked()) return { error: 'locked' };
    let ear = globalThis.__bobEar;
    if (!ear) {
      const grab = video.captureStream || video.mozCaptureStream, stream = grab?.call(video);
      if (!stream) return { error: 'nosound' };
      video.playbackRate = Math.max(1, Math.min(2, req.rate || 1));
      if (Number.isFinite(req.at)) await go(req.at);
      if (!(await played())) return { error: 'noplay' };
      for (const end = Date.now() + WAIT; !stream.getAudioTracks().length && Date.now() < end; ) await sleep(60);
      if (!stream.getAudioTracks().length) return { error: 'nosound' };
      const ctx = new AudioContext({ sampleRate: 24000 }), tap = ctx.createScriptProcessor(4096, 1, 1), none = ctx.createGain();
      ear = globalThis.__bobEar = { ctx, tap, pieces: [], from: video.currentTime };
      tap.onaudioprocess = (e) => ear.pieces.push({ at: video.currentTime, pcm: Float32Array.from(e.inputBuffer.getChannelData(0)) });
      none.gain.value = 0;
      ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(tap);
      tap.connect(none).connect(ctx.destination);
      await ctx.resume();
      await sleep(600);
    }
    const got = ear.pieces.splice(0), pcm = new Int16Array(got.reduce((n, p) => n + p.pcm.length, 0));
    let i = 0, loud = 0;
    for (const p of got) for (const s of p.pcm) { pcm[i++] = Math.max(-1, Math.min(1, s)) * 32767; loud = Math.max(loud, Math.abs(s)); }
    let bytes = '';
    const raw = new Uint8Array(pcm.buffer);
    for (let k = 0; k < raw.length; k += 8192) bytes += String.fromCharCode(...raw.subarray(k, k + 8192));
    return { from: got[0]?.at ?? video.currentTime, at: video.currentTime, loud, over: video.ended || (!!length() && video.currentTime >= length() - 0.3), sound: btoa(bytes) };
  }
  function hush() {
    const ear = globalThis.__bobEar;
    ear?.tap.disconnect();
    ear?.ctx.close();
    delete globalThis.__bobEar;
    video.pause();
    return { ok: true };
  }

  const JOBS = { state, captions, chapters, seek, still, probe, listen, hush, play: async () => ({ ok: await played(), at: video.currentTime }), pause: () => (video.pause(), { ok: video.paused, at: video.currentTime }) };
  if (!(video instanceof HTMLMediaElement) || !Object.hasOwn(JOBS, req.do)) return { error: 'unknown' };
  return Promise.resolve().then(JOBS[req.do]).catch((e) => ({ error: 'failed', why: String(e?.message || e).slice(0, 200) }));
}

if (typeof module !== 'undefined') module.exports = { inVideo };
