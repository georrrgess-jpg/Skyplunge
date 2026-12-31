'use strict';
// A strict editor. He measures what every viewer would stumble over, from the finished film itself and from the cut that it was made of.
const at = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const some = (a, f) => `${a.slice(0, 4).map(f).join(', ')}${a.length > 4 ? ` and ${a.length - 4} more` : ''}`;
const letters = (s) => s.replace(/\s+/g, ' ').trim().length;

function measure({ made, request = '' }) {
  const { cut, film: m } = made, out = [], add = (what, fix, grave = false) => out.push({ what, fix, grave });
  if (!cut) return out;
  const { fps } = cut, total = cut.frames / fps, upright = cut.height > cut.width, sec = (f) => f / fps;
  // --- the cut
  const flash = cut.video.filter((v) => v.frames < fps * 0.3);
  if (flash.length) add(`Shots under a third of a second at ${some(flash, (v) => at(sec(v.at)))}`, 'Make them longer or take them out', flash.length > 2);
  const talk = cut.captions.length || made.wanted?.for?.length;
  const long = cut.video.filter((v) => v.gain === null && sec(v.frames) > 9 && cut.media[v.media].kind === 'video' && !cut.over.some((o) => o.at < v.at + v.frames && o.at + o.frames > v.at));
  if (long.length && cut.video.length > 2 && !talk) add(`Nothing changes for more than nine seconds from ${some(long, (v) => at(sec(v.at)))}`, 'Shorten them or put another picture over them');
  const twice = cut.video.filter((v, i) => cut.video.some((w, k) => k < i && w.media === v.media && cut.media[v.media].kind === 'video' && Math.min(v.from + sec(v.frames) * v.speed, w.from + sec(w.frames) * w.speed) - Math.max(v.from, w.from) > 0.6));
  if (twice.length) add(`The same moment is shown twice, again at ${some(twice, (v) => at(sec(v.at)))}`, 'Take another part of the clip', twice.length > 1);
  const jump = cut.video.filter((v, i) => { const w = cut.video[i - 1]; return w && !v.cross && w.media === v.media && v.clip !== w.clip && cut.media[v.media].kind === 'video' && Math.abs(v.zoom[0] - w.zoom[1]) < 0.08 && v.from - (w.from + sec(w.frames) * w.speed) < 20 && v.from >= w.from && !cut.over.some((o) => o.at < v.at && o.at + o.frames > v.at); });
  if (jump.length) add(`The picture jumps at ${some(jump, (v) => at(sec(v.at)))}: two pieces of the same shot follow each other`, 'Put another picture over it, or zoom [1.15, 1.15] on the second one');
  // One shot from beginning to end, where they wanted something made of it.
  const same = cut.video.length === 1 && !cut.over.length && cut.media[cut.video[0].media].kind === 'video' && total > 10, more = /\b(?:film|movie|cinema\w*|shorts?|reel|tik ?tok|trailer|teaser|promo|vlog|montage|highlights?|edit)\b/i.test(request) && !/\b(?:trim|cut (?:off|out|the)|remove|silences?|convert|compress|crop|rotate|stabili[sz]e|louder|subtitles?|captions?)\b/i.test(request);
  if (same && more) add(`It is one single shot of ${total.toFixed(0)} seconds, in which the picture never changes`, '"angles": {"every": 5} for somebody who speaks, or its best moments as clips of their own, every second one nearer');
  const slow = cut.video.filter((v) => v.speed < 0.75 && cut.media[v.media].kind === 'video' && (cut.media[v.media].rate[0] / cut.media[v.media].rate[1]) * v.speed < Math.min(fps, 24) * 0.8);
  if (slow.length) add(`The slow motion at ${some(slow, (v) => at(sec(v.at)))} stutters, as the clip has too few pictures a second`, 'Less slow, or as it is');
  const wish = asked(request);
  if (wish && Math.abs(total - wish) > Math.max(1.5, wish * 0.15)) add(`It is ${total.toFixed(0)} seconds long, and they asked for ${wish}`, total > wish ? 'Fewer or shorter clips' : 'More of the clips, as long as there is something to see', Math.abs(total - wish) > wish * 0.4);
  // --- letters
  for (const t of cut.titles) {
    const words = `${t.text} ${t.sub}`.trim().split(/\s+/).length, need = Math.max(1.2, 0.5 + words * 0.3);
    if (sec(t.frames) < need) add(`The title “${t.text}” is there for ${sec(t.frames).toFixed(1)} seconds, too short to read`, `At least ${need.toFixed(1)}`, sec(t.frames) < need * 0.6);
    if (upright && t.place === 'lower') add(`The title “${t.text}” stands where the buttons of the app are close`, 'Use top or centre');
  }
  const fast = cut.captions.filter((c) => letters(c.text) / Math.max(0.1, c.to - c.from) > 21 && letters(c.text) > 12), wide = cut.captions.filter((c) => c.text.split('\n').length > 2 || c.text.split('\n').some((l) => l.length > (upright ? 28 : 44)));
  if (fast.length > cut.captions.length * 0.08) add(`Captions too fast to read (over 21 letters a second) at ${some(fast, (c) => at(c.from))}`, 'Fewer words, or longer', fast.length > cut.captions.length * 0.3);
  if (wide.length) add(`Captions too wide at ${some(wide, (c) => at(c.from))}`, 'Two short lines at most');
  const clash = cut.captions.filter((c, i) => cut.captions[i + 1] && c.to > cut.captions[i + 1].from + 0.02);
  if (clash.length) add(`Captions lie over each other at ${some(clash, (c) => at(c.from))}`, 'One must end before the next begins', true);
  if (/\b(?:subtitles?|captions?)\b/i.test(request) && !cut.captions.length) add('There are no captions, and they asked for them', 'captions from speech, if what is said is known', true);
  if (!m) return out;
  // --- the finished film
  if (Math.abs(m.seconds - total) > 2.5 / fps + 0.03) add(`The film is ${m.seconds.toFixed(2)} seconds long instead of ${total.toFixed(2)}`, 'Something of it could not be read: use another part of that clip', Math.abs(m.seconds - total) > 0.5);
  const inFade = (t) => t < sec(cut.fadeIn) + 0.3 || t > total - sec(cut.fadeOut) - 0.3 || cut.video.some((v) => v.cross?.kind === 'dip' && Math.abs(sec(v.at) + sec(v.cross.frames) / 2 - t) < 0.6);
  const black = runs(m.frames, (f) => f.light < 2.5 && !inFade(f.at), m.frames[1]?.at || 0.25);
  if (black.length) add(`Black pictures at ${some(black, ([a]) => at(a))}`, 'Take another part of that clip', black.some(([a, b]) => b - a > 0.7));
  const dark = runs(m.frames, (f) => f.light >= 2.5 && f.light < 9 && !inFade(f.at), 0.25).filter(([a, b]) => b - a >= 1);
  if (dark.length) add(`Very dark at ${some(dark, ([a]) => at(a))}`, 'brightness 0.1 in the look of that clip, or another one');
  const moving = (t) => { const v = cut.video.find((x) => sec(x.at) <= t && sec(x.at + x.frames) > t), o = cut.over.find((x) => sec(x.at) <= t && sec(x.at + x.frames) > t); return cut.media[(o || v)?.media]?.kind === 'video'; };
  const still = m.still.filter(([a, b]) => b - a > 2 && moving((a + b) / 2));
  if (still.length) add(`The picture stands still at ${some(still, ([a, b]) => `${at(a)} for ${(b - a).toFixed(1)} s`)}`, 'If the clip is like that, take another part');
  if (m.heard) {
    if (Math.abs(m.heard.lufs - cut.loudness) > (cut.video.some((v) => v.gain !== null) ? 1 : 3)) add(`The loudness is ${m.heard.lufs} LUFS instead of ${cut.loudness}`, 'Raise the quiet clips');
    if (m.sound && m.sound.truePeak > -0.3) add(`The true peak is ${m.sound.truePeak} dB`, 'lufs one lower', true);
    if (m.sound && Math.abs(m.sound.seconds - total) > 0.15) add('The sound is not as long as the picture', 'Say it again; the sound could not be mixed whole', true);
    const holes = m.heard.pauses.filter(([a, b]) => b - a > 2.5 && a > 0.2 && b < total - 0.3 && m.heard.voice > -40);
    if (holes.length && !cut.music.length) add(`Silence at ${some(holes, ([a, b]) => `${at(a)} for ${(b - a).toFixed(1)} s`)}`, 'Cut it with tighten, or let the sound of another clip go on');
  } else if (/\b(?:music|song|sound|voice|audio)\b/i.test(request)) add('The film has no sound', 'Add the music, or a gain for the clips', true);
  return out;
}
/** The length that a wish names for the whole film: "a 20 second trailer", "one minute long". Not "the first 20 seconds" or "after 5 seconds". */
function asked(text) {
  const m = /\b(\d{1,4}(?:\.\d)?|one|two|three|five|ten|half a)[ -]?(seconds?|secs?|s|minutes?|mins?)[ -](?:long\b|(?:\w+ ){0,2}(?:film|video|trailer|teaser|short|reel|clip|cut|montage|edit|version|tiktok|highlights?|recap|ad|story)\b)/i.exec(text) || /\b(?:make|keep|cut|trim|shorten)\b[^.]{0,60}?\b(?:down )?to (?:about |around )?(\d{1,4}|one|two|three|five|ten|half a)[ -]?(seconds?|secs?|s|minutes?|mins?)\b/i.exec(text);
  if (!m) return 0;
  const n = { one: 1, two: 2, three: 3, five: 5, ten: 10, 'half a': 0.5 }[m[1].toLowerCase()] ?? Number(m[1]);
  return n * (/^m/i.test(m[2]) ? 60 : 1);
}
/** Stretches of neighbouring frames for which something is true. */
function runs(frames, test, step) { const out = []; for (const f of frames) if (test(f)) { if (out.length && f.at - out.at(-1)[1] <= step * 1.5) out.at(-1)[1] = f.at + step; else out.push([f.at, f.at + step]); } return out; }

const rubric = `You are the editor who signs off this film; the sheet shows it in order, each picture with its time. Look for:
- Does the first picture catch the eye, does each shot add something, and is there a real end?
- Is anybody's head cut off, is the important thing in the frame, are two neighbours too much alike?
- Are the titles spelled right, easy to read on what is behind them, and not over a face? Are captions clear of titles and of the buttons of the app?
- Do the clips fit together in light and colour? Is skin still skin?
- Is it as long and in the shape they asked for, with the music, the clips and the words they named?`;

module.exports = { measure, rubric, asked };
