'use strict';
// A small web of videos for the tests: pages that are built like those of YouTube and Vimeo, a plain course page and
// one without captions, all with the same clip of 48 seconds that shows a made-up photo editor. The real sites are not
// asked: what is copied is only how their pages are put together.
//   node test/video-world.js clip    makes the clip again, with ffmpeg
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const CLIP = path.join(__dirname, 'fixtures', 'video-demo.webm'), LENGTH = 48;
const CUES = [
  [0.4, 3.2, 'Hi and welcome, in this video I show you how to crop a photo in Pixelroom.'],
  [3.4, 5.8, 'Before we start, thanks to everyone who is watching.'],
  [6, 9, 'Okay, let’s get started with the photo of the harbor.'],
  [9.2, 13, 'Go up to Image and choose Crop to Selection.'],
  [13.2, 17.8, 'This opens the crop window right here in the middle.'],
  [18, 23, 'I set the width to 1200 pixels, that is good for the web.'],
  [23.2, 29.5, 'Then click Apply and the edges of the photo are gone.'],
  [30, 34, 'Next I drag the Warmth slider up to 35, but that is a matter of taste.'],
  [34.2, 38, 'For the sharpness I use a radius of 24.'],
  [38.2, 43, 'At last go to File and then Export As to save a copy.'],
  [43.2, 47.5, 'The settings for the export are in the next video. Bye for now.'],
];
const CHAPTERS = [[0, 'Welcome'], [6, 'Crop the photo'], [30, 'Warmth and sharpness'], [38, 'Save a copy']];

const mark = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(3).padStart(6, '0')}`;
const vtt = (rows) => `WEBVTT\n\n${rows.map(([a, b, s]) => `${mark(a)} --> ${mark(b)}\n${s}\n`).join('\n')}`;
const short = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const css = 'body{font:16px/1.5 system-ui;margin:20px;max-width:900px}video{width:640px;height:360px;background:#000}[hidden]{display:none}';

/** Built like a watch page of YouTube: the transcript only comes into the page once somebody asks for it. */
const youtube = `<!doctype html><title>Crop a photo - YouTube</title><style>${css}ytd-engagement-panel-section-list-renderer,ytd-transcript-segment-renderer,ytd-watch-metadata,ytd-macro-markers-list-item-renderer{display:block}</style>
<div id="movie_player"><video class="html5-main-video" src="/clip.webm" muted preload="auto"></video></div>
<ytd-watch-metadata><div id="title"><h1>Crop a photo in Pixelroom</h1></div><div id="owner"><ytd-channel-name id="channel-name"><a>Harbor Studio</a></ytd-channel-name></div><tp-yt-paper-button id="expand" onclick="more.hidden=false">...more</tp-yt-paper-button>
<div id="description"><span>Learn to crop.</span><div id="more" hidden><ytd-video-description-transcript-section-renderer><button id="show">Show transcript</button></ytd-video-description-transcript-section-renderer></div></div></ytd-watch-metadata>
<div id="marks">${CHAPTERS.map(([at, t]) => `<ytd-macro-markers-list-item-renderer><div id="details"><h4 title="${t}">${t}</h4><div id="time">${short(at)}</div></div></ytd-macro-markers-list-item-renderer>`).join('')}</div>
<ytd-engagement-panel-section-list-renderer target-id="engagement-panel-searchable-transcript" id="panel" hidden><div id="visibility-button"><button aria-label="Close transcript" onclick="panel.hidden=true;shut=true">x</button></div><div id="list"></div></ytd-engagement-panel-section-list-renderer>
<script>show.onclick=()=>{panel.hidden=false;setTimeout(()=>{list.innerHTML=${JSON.stringify(CUES.map(([a, , s]) => `<ytd-transcript-segment-renderer><div class="segment" role="button"><div class="segment-start-offset"><div class="segment-timestamp">${short(a)}</div></div><yt-formatted-string class="segment-text">${s}</yt-formatted-string></div></ytd-transcript-segment-renderer>`).join(''))}},300)}</script>`;
/** Built like Vimeo's: tracks on the video that are switched off, and a chapters track. */
const vimeo = `<!doctype html><title>Crop a photo on Vimeo</title><style>${css}</style><div class="player"><video src="/clip.webm" muted preload="auto"><track kind="subtitles" srclang="de" label="Deutsch" src="/de.vtt"><track kind="captions" srclang="en" label="English" src="/en.vtt"><track kind="chapters" srclang="en" src="/chapters.vtt"></video></div><h1>Crop a photo in Pixelroom</h1><a href="/user1">Harbor Studio</a>`;
const course = `<!doctype html><title>Lesson 3 | Photo course</title><style>${css}</style><main><h1>Lesson 3: Crop a photo</h1><video controls muted src="/clip.webm" preload="auto"></video><p class="description">What is in it:<br>0:00 Welcome<br>0:06 Crop the photo<br>0:30 Warmth and sharpness<br>0:38 Save a copy</p><div class="transcript">${CUES.map(([a, , s]) => `<p data-start="${a}"><span class="time">${short(a)}</span> <span class="text">${s}</span></p>`).join('')}</div></main>`;
const bare = `<!doctype html><title>Without words</title><style>${css}</style><h1>Without words</h1><video muted src="/clip.webm" preload="auto"></video>`;
const loaded = `<!doctype html><title>Lesson 4</title><style>${css}</style><h1>Lesson 4</h1><video muted src="/clip.webm" preload="auto"></video><script>fetch('/api/en.vtt').then((r)=>r.text())</script>`;
/** A film in pieces: its captions come in pieces too, each on its own clock, and the player has loaded only the first of them. */
const pieces = `<!doctype html><title>Lesson 5</title><style>${css}</style><h1>Lesson 5</h1><video muted src="/clip.webm" preload="auto"></video><script>for (const u of ['/hls/film.m3u8', '/hls/words/en.m3u8', '/hls/words/en-0.vtt', '/hls/words/en-1.vtt', '/hls/words/en-2.vtt']) fetch(u).then((r) => r.text())</script>`;
const PIECE = 12;
const boxed = `<!doctype html><title>A blog</title><style>${css}</style><h1>A blog</h1><iframe width="640" height="360" src="http://player.other.test/embed/1"></iframe>`;
const none = `<!doctype html><title>A page</title><h1>A page with nothing to watch</h1>`;

const PAGES = { '/watch': youtube, '/vimeo': vimeo, '/course': course, '/bare': bare, '/loaded': loaded, '/pieces': pieces, '/watch-de': youtube.replace(/<ytd-video-description-transcript-section-renderer>|<\/ytd-video-description-transcript-section-renderer>/g, '').replace('Show transcript', 'Transkript anzeigen'), '/boxed': boxed, '/none': none };
const GERMAN = CUES.map(([a, b]) => [a, b, 'Hallo und willkommen.']);

async function start() {
  const clip = fs.readFileSync(CLIP);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), send = (type, body) => (res.writeHead(200, { 'content-type': type }), res.end(body));
    if (u.pathname === '/clip.webm') {
      const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
      if (!m) { res.writeHead(200, { 'content-type': 'video/webm', 'content-length': clip.length, 'accept-ranges': 'bytes' }); return res.end(clip); }
      const from = Number(m[1]), to = Math.min(clip.length - 1, m[2] ? Number(m[2]) : clip.length - 1);
      res.writeHead(206, { 'content-type': 'video/webm', 'content-range': `bytes ${from}-${to}/${clip.length}`, 'content-length': to - from + 1, 'accept-ranges': 'bytes' });
      return res.end(clip.subarray(from, to + 1));
    }
    if (/\/(?:api\/)?en\.vtt$/.test(u.pathname)) return send('text/vtt', vtt(CUES));
    if (u.pathname === '/hls/film.m3u8') return send('application/vnd.apple.mpegurl', '#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="Deutsch",LANGUAGE="de",URI="words/de.m3u8"\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="English",LANGUAGE="en",URI="words/en.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=1,SUBTITLES="s"\nfilm/1.m3u8\n');
    if (u.pathname === '/hls/words/en.m3u8') return send('application/vnd.apple.mpegurl', `#EXTM3U\n#EXT-X-TARGETDURATION:${PIECE}\n${Array.from({ length: LENGTH / PIECE }, (_, i) => `#EXTINF:${PIECE}.0,\nen-${i}.vtt`).join('\n')}\n#EXT-X-ENDLIST\n`);
    const part = /^\/hls\/words\/en-(\d+)\.vtt$/.exec(u.pathname);
    if (part) { const i = Number(part[1]), mine = CUES.filter(([a, b]) => b > i * PIECE && a < (i + 1) * PIECE); return send('text/vtt', `WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:${900000 + (i ? 1 : 0)},LOCAL:00:00:00.000\n\n${vtt(mine).replace(/^WEBVTT\s*/, '')}`); }
    if (u.pathname === '/de.vtt') return send('text/vtt', vtt(GERMAN));
    if (u.pathname === '/chapters.vtt') return send('text/vtt', vtt(CHAPTERS.map(([a, t], i) => [a, CHAPTERS[i + 1]?.[0] ?? LENGTH, t])));
    if (PAGES[u.pathname]) return send('text/html; charset=utf-8', PAGES[u.pathname]);
    res.writeHead(404); res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { port, origin: `http://127.0.0.1:${port}`, close: () => (server.closeAllConnections?.(), server.close()) };
}

/** Draws the made-up editor: the menu from second 10, the crop window from 13, the slider from 30, a radius that is not what is said from 34. */
function make() {
  const { execFileSync } = require('node:child_process');
  const font = 'fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  const text = (s, x, y, a, b, size = 16, color = 'black') => `drawtext=${font}:text='${s}':x=${x}:y=${y}:fontsize=${size}:fontcolor=${color}:enable='between(t,${a},${b})'`;
  const box = (x, y, w, h, color, a, b) => `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${color}:t=fill:enable='between(t,${a},${b})'`;
  const draw = [
    text('Crop a photo in Pixelroom', 130, 160, 0, 5.9, 28, 'white'),
    box(0, 0, 640, 28, '0xe8ebf0', 6, 48), box(40, 50, 420, 280, '0x5b8fb0', 6, 23.9), box(80, 80, 340, 220, '0x5b8fb0', 24, 48), box(500, 50, 130, 280, '0xd5dae2', 6, 48),
    text('File   Edit   Image   View', 12, 6, 6, 48), box(110, 28, 190, 120, 'white', 10, 12.9),
    ...['Canvas Size', 'Crop to Selection', 'Rotate', 'Flip'].map((s, i) => text(s, 122, 38 + i * 26, 10, 12.9)),
    box(170, 100, 300, 150, 'white', 13, 23.9), text('Crop', 186, 110, 13, 23.9, 18), text('Width', 190, 150, 13, 23.9), text('1200', 290, 150, 18, 23.9), text('Apply', 390, 215, 13, 23.9),
    text('Warmth', 510, 70, 30, 48), text('35', 590, 70, 32, 48), text('Radius', 510, 110, 34, 48), text('42', 590, 110, 34, 48),
    box(8, 28, 170, 90, 'white', 40, 43), text('Save', 20, 38, 40, 43), text('Export As', 20, 64, 40, 43),
  ].join(',');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=0x2a2f3a:s=640x360:r=10:d=${LENGTH}`, '-f', 'lavfi', '-i', `sine=frequency=300:duration=${LENGTH}`, '-filter_complex', `[0:v]${draw}[v];[1:a]volume='if(lt(mod(t,8),6),0.5,0)':eval=frame[a]`, '-map', '[v]', '-map', '[a]', '-c:v', 'libvpx', '-b:v', '60k', '-crf', '30', '-g', '20', '-c:a', 'libopus', '-b:a', '12k', CLIP]);
  console.log(`${fs.statSync(CLIP).size} bytes`);
}
if (require.main === module && process.argv[2] === 'clip') make();

module.exports = { start, CUES, CHAPTERS, LENGTH, CLIP, vtt };
