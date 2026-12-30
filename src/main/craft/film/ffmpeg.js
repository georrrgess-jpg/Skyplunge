'use strict';
// ffmpeg, where the user has it: many programs bring one along. It is never put into Bob; if there is none, he may fetch it from the
// Windows package source, after a yes. Everything it is told is a list of arguments of ours, never one line for a shell.
const fs = require('fs');
const path = require('path');
const { Finder } = require('../find');

const TOOL = {
  key: 'ffmpeg',
  find: {
    path: ['ffmpeg'], exe: ['ffmpeg.exe'],
    places: ['%LOCALAPPDATA%\\Microsoft\\WinGet\\Links\\ffmpeg.exe', '%LOCALAPPDATA%\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg*\\*\\bin\\ffmpeg.exe', '%LOCALAPPDATA%\\Microsoft\\WinGet\\Packages\\BtbN.FFmpeg*\\*\\bin\\ffmpeg.exe',
      '%ProgramFiles%\\WinGet\\Links\\ffmpeg.exe', '%ProgramData%\\chocolatey\\bin\\ffmpeg.exe', '%USERPROFILE%\\scoop\\shims\\ffmpeg.exe', '%SystemDrive%\\ffmpeg\\bin\\ffmpeg.exe', '%SystemDrive%\\ffmpeg*\\bin\\ffmpeg.exe', '%ProgramFiles%\\ffmpeg*\\bin\\ffmpeg.exe',
      '%ProgramFiles%\\Shotcut\\ffmpeg.exe', '%LOCALAPPDATA%\\Programs\\Shotcut\\ffmpeg.exe', '%ProgramFiles%\\kdenlive\\bin\\ffmpeg.exe', '%ProgramFiles%\\ImageMagick*\\ffmpeg.exe'],
    linux: ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg'],
  },
};
const QUESTION = 'To finish films on this PC I need ffmpeg, a free program without a window, about 100 megabytes. May I get it from Microsoft’s package source?';
const finder = new Finder();
let known = null; // for tests

const find = async () => (known !== null ? known : (await finder.where(TOOL))?.file || '');

/** @param ask (question, { key }) => boolean, a yes is remembered by the caller  @returns the program, or '' when they don't want it or it did not work */
async function get({ ask, run, signal, step = () => {} }) {
  const had = await find();
  if (had || process.platform !== 'win32' || known !== null) return had;
  const winget = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'winget.exe');
  try { fs.lstatSync(winget); } catch { return ''; } // an alias of the Store: it is there although its size is 0
  if (!ask || !(await ask(QUESTION, { key: 'ffmpeg' }))) return '';
  step('Getting ffmpeg');
  await run(winget, ['install', '--id', 'Gyan.FFmpeg.Essentials', '--exact', '--source', 'winget', '--scope', 'user', '--silent', '--disable-interactivity', '--accept-package-agreements', '--accept-source-agreements'], { ms: 10 * 60e3, signal }).catch((e) => { if (signal?.aborted) throw e; });
  finder.seen.clear();
  return find();
}

// What a film, a recording or a picture may be packed in. Left out are lists that point to other files or addresses: ffmpeg goes by
// what is in a file and not by its name, so a “holiday.mp4” could otherwise bring other films of the user along into the finished one.
const KINDS = 'mov,matroska,webm,avi,asf,asf_o,mpeg,mpegts,mpegtsraw,mpegvideo,m4v,h261,h263,h264,hevc,vvc,av1,obu,ivf,flv,live_flv,mxf,gxf,dv,wtv,rm,nut,mjpeg,yuv4mpegpipe,gif,apng,wav,w64,aiff,caf,au,mp3,aac,ac3,eac3,dts,truehd,flac,ogg,amr,amrnb,amrwb,ape,wv,tta,tak,mpc,mpc8,dsf,image2,png_pipe,jpeg_pipe,webp_pipe,bmp_pipe';
const LONGEST = 4 * 3600; // seconds: a small file can hold days of silence, which would fill the disk once unpacked
/** The arguments that open a file which is not ours. A picture called “a%d.png” is itself, and not the first of a row. */
const open = (file) => ['-protocol_whitelist', 'file', '-format_whitelist', KINDS, ...(/%[^\\/]*\.(?:png|jpe?g|webp|bmp)$/i.test(file) ? ['-pattern_type', 'none'] : []), '-i', file];

const num = (s) => { const [a, b = 1] = String(s).split('/').map(Number); return a / b; };
/** What a file is, from what ffmpeg says of it. ffprobe would say it better but is often not there. Its title and remarks are printed too, so only what begins a line counts. */
function understand(said, file) {
  const d = /^\s*Duration: (\d+):(\d+):([\d.]+)/m.exec(said), v = said.split('\n').filter((l) => /^\s*Stream #.*Video:/.test(l) && !/attached pic/.test(l))[0] || '', a = /^\s*Stream #.*Audio: (\w+).*?, (\d+) Hz, ([\w.() ]+)/m.exec(said);
  const size = /, (\d{2,5})x(\d{2,5})/.exec(v), fps = /([\d.]+k?) fps/.exec(v)?.[1] || /([\d.]+k?) tbr/.exec(v)?.[1], turn = Math.abs(Math.round(Number(/^\s*displaymatrix: rotation of (-?[\d.]+) degrees/m.exec(said)?.[1] || /^\s*rotate\s*:\s*(-?\d+)/m.exec(said)?.[1] || 0))) % 180 === 90;
  const sar = /SAR (\d+):(\d+)/.exec(v), tc = /^\s*timecode\s*:\s*(\d+):(\d+):(\d+)([:;])(\d+)/m.exec(said), rate = rateOf(Number(String(fps || 0).replace('k', '000')));
  let width = Number(size?.[1] || 0), height = Number(size?.[2] || 0);
  if (sar && Number(sar[1]) && sar[1] !== sar[2]) width = Math.round((width * sar[1]) / sar[2] / 2) * 2;
  if (turn) [width, height] = [height, width];
  const seconds = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0, ch = a ? (/mono/.test(a[3]) ? 1 : /stereo/.test(a[3]) ? 2 : /5\.1/.test(a[3]) ? 6 : Number(/(\d+) channels/.exec(a[3])?.[1]) || 2) : 0;
  return { path: file, name: path.basename(file), seconds, width, height, rate: v ? rate : null, hdr: /smpte2084|arib-std-b67/.test(v), channels: ch, hz: Number(a?.[2] || 0), codec: /Video: (\w+)/.exec(v)?.[1] || a?.[1] || '', tc: tc ? Number(tc[1]) * 3600 + Number(tc[2]) * 60 + Number(tc[3]) + Number(tc[5]) / Math.round(num(rate.join('/')) || 25) : 0, df: tc?.[4] === ';' };
}
/** 29.97 is really 30000/1001; a phone's 29.88 is meant to be 30. */
function rateOf(fps) {
  const real = [[24000, 1001], [24, 1], [25, 1], [30000, 1001], [30, 1], [50, 1], [60000, 1001], [60, 1], [120000, 1001], [120, 1], [240, 1], [12, 1], [15, 1]], near = real.map((r) => [Math.abs(r[0] / r[1] - fps), r]).sort((a, b) => a[0] - b[0])[0];
  return !fps ? [30, 1] : near[0] < Math.max(0.012, 0) ? near[1] : near[0] < 0.6 ? near[1] : [Math.round(fps * 1000), 1000];
}
async function probe(program, file, run, { signal } = {}) {
  const r = await run(program, ['-hide_banner', ...open(file)], { ms: 60e3, signal });
  return understand(r.err, file);
}

/** Runs it, and says in a few words why it failed. */
async function go(program, args, run, { ms = 60 * 60e3, signal, seconds = 0, step, cwd } = {}) {
  const r = await run(program, ['-hide_banner', '-nostdin', '-y', ...args], { ms, quiet: 180e3, signal, cwd, onLine: seconds && step ? (line) => { const t = /time=(\d+):(\d+):([\d.]+)/.exec(line); if (t) step(Math.min(99, Math.round(((Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3])) / seconds) * 100))); } : undefined });
  if (r.code) {
    const why = r.err.split('\n').filter((l) => /error|invalid|no such|unable|not found|failed|unknown/i.test(l)).slice(-3).join(' ').replace(/\s+/g, ' ').slice(0, 300) || r.err.trim().split('\n').at(-1);
    throw Object.assign(new Error(/no space left/i.test(r.err) ? 'The disk is full, so the film could not be written.' : `ffmpeg could not do it: ${why}`), { err: r.err });
  }
  return r;
}

module.exports = { find, get, probe, understand, rateOf, go, open, LONGEST, QUESTION, TOOL, set known(v) { known = v; } };
