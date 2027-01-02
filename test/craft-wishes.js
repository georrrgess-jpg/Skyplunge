'use strict';
// One real thing for every tool in src/main/craft/tools: what is said, what a good model answers, and what has to come of it.
// For test/windows-craft.js, which makes them all in the real program.
const fs = require('fs');
const path = require('path');

const at = (...p) => path.join(__dirname, ...p), text = (...p) => fs.readFileSync(at(...p), 'utf8').replace(/\r\n/g, '\n');
const answer = (title, source, options = '') => `title: ${title}\n${options ? `options: ${options}\n` : ''}\`\`\`\n${source.trim()}\n\`\`\``;
/** A job of test/jobs/study: its answers, one after the other. */
const study = (name) => { const [head, ...replies] = text('jobs', 'study', `${name}.txt`).split(/^=====$/m).map((s) => s.trim()); return { say: /^wish: (.*)$/m.exec(head)[1], replies: replies.slice(0, 1) }; };
const design = (name) => { const t = text('picture-designs', name), [, title] = /^title: (.*)$/m.exec(t), options = /^options: (.*)$/m.exec(t)?.[1]; return answer(title, t.replace(/^(?:request|title|options): .*\n/gm, ''), options); };

// The weekday of the next 12 June: of one that is wrong Bob asks which is meant, and this wish is not about that.
const JAZZ = (() => { const now = new Date(), d = new Date(now.getFullYear(), 5, 12, 23); return new Date(d < now ? now.getFullYear() + 1 : now.getFullYear(), 5, 12).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase(); })();

/** A bill that Bob has to reckon himself: 6 x 35 = 210, 19 % of it 39.90, together 249.90. */
const INVOICE = `type: invoice
theme: forest
number: 7
currency: EUR
title: Gardening in May
from: Zoë Müller; [[your address]]
to: Bäckerei & Söhne; Hügelweg 2

== items
| Description | Quantity | Unit price
| Gardening | 6 h | 35
tax: 19% VAT

Thank you, and until the next hedge.`;
/** An opening for a channel: a scene of words, a row of drawings, a figure that counts, an end. */
const INTRO = `size: 16:9
palette: sea
look: shapes
music: warm acoustic, hopeful

== title 1.5s in=rise
kicker: New every Friday
head: Zoë *bäckt*
art: cake

== row 2s cut=circle
head: Fresh
- [sun] Bread
- [heart] Cake

== end 1.5s
head: See you *on Friday*`;

/** Five seconds of something like speech, with a pause and hiss, as a WAV of 16 bits. */
function voice(file) {
  const rate = 44100, n = rate * 7, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0, x = 1; i < n; i++) {
    const t = i / rate, on = t > 0.4 && t < 6.4 && !(t > 2.6 && t < 4.4) ? Math.max(0, Math.sin(2 * Math.PI * 3.1 * t)) : 0;
    x = (x * 16807) % 2147483647;
    b.writeInt16LE(Math.round(32767 * (on * [1, 2, 3, 5, 8, 12].reduce((s, k) => s + Math.sin(2 * Math.PI * 130 * k * t) * 0.05 / k, 0) + (x / 2147483647 - 0.5) * 0.004)), 44 + i * 2);
  }
  fs.writeFileSync(file, b);
}
/** A picture of a sky over sand, written by Bob's own hand. */
function photo(file, encode) {
  const w = 900, h = 600, data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(y < 330 ? [90 + y / 5, 140 + y / 6, 210, 255] : [200 - (y % 7), 180 - (x % 5), 130, 255], (y * w + x) * 4);
  fs.writeFileSync(file, encode({ w, h, data }));
}

/**
 * @param dir a folder of theirs, with the files that are spoken of  @param load(path) a script out of the program that is tried
 * @returns [{ tool, say, replies, needs: a program without which it is said that it is missing, files: what has to be among them,
 *   holds: words that one reads in its PDF and its Word file, plays: its page is a film }]
 */
function wishes({ dir, load }) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['sleep.csv', 'plants.csv']) fs.copyFileSync(at('fixtures', 'study', f), path.join(dir, f));
  const clip = path.join(dir, 'Clip für Zoë.webm'), sound = path.join(dir, 'Mémo vocal 1.wav'), beach = path.join(dir, 'Strand & Meer.png');
  fs.copyFileSync(at('fixtures', 'video-demo.webm'), clip);
  voice(sound);
  photo(beach, load('src/main/craft/picture/png.js').encode);
  return [
    { tool: 'picture', say: `make a poster for our jazz night, ${JAZZ} 12 june at 8 pm in the Old Boiler House, tickets are 15 dollars, A3`, replies: [design('01-jazz-poster.txt')], files: ['.png', '.pdf'] },
    { tool: 'slides', say: 'make a slide deck about our robotics club', replies: [answer('Robotics club: Año 1', text('decks', 'club.deck'))], files: ['.pptx'] },
    { tool: 'document', say: 'make an invoice for 6 hours of gardening at 35 euros plus 19% VAT for Bäckerei & Söhne', replies: [answer('Rechnung Nº 7', INVOICE)], files: ['.pdf', '.docx'], holds: ['Bäckerei & Söhne', 'Gardening', '210.00', '39.90', '249.90'] },
    { tool: 'motion', say: 'make a short animated intro for my channel Zoë bäckt, as a video and as a gif', replies: [answer('Zoë bäckt', INTRO)], files: ['.gif', /\.(?:mp4|html)$/], lacks: ['.mp4', 'ffmpeg'], plays: true },
    { tool: 'music', say: 'make a lo-fi beat', replies: [answer('Café at night', text('music-scores', 'lofi.json'))], files: ['.wav', '.mid'] },
    { tool: 'audio', say: `clean up the recording "${sound}"`, replies: [answer('Mémo', JSON.stringify({ kind: 'voice', pauses: { longer: 1, keep: 0.5 }, out: { formats: ['wav'] } }))], files: ['.wav'] },
    { tool: 'film', say: `make a short film from "${clip}" with a title`, replies: [answer('Zoë’s film', JSON.stringify({ height: 720, clips: [{ file: 'c1', from: 0, to: 3 }], titles: [{ text: 'Grüße!', at: 0.2, for: 2 }] }))], files: [/\.(?:mp4|webm|fcpxml)$/], lacks: ['.mp4', 'ffmpeg'] },
    { tool: 'circuit', say: 'build a traffic light with an arduino', replies: [answer('Traffic light', require('./circuit-examples').GOOD['Traffic light'])], files: ['.ino'] },
    { tool: 'shape', say: 'design a phone stand to 3D-print', replies: [answer('Phone stand', 'w = 80;\npart("stand") difference() { union() { rbox([w, 70, 6], 4); translate([0, 20, 0]) rotate([15, 0, 0]) rbox([w, 6, 80], 2); } translate([0, 25, -1]) cylinder(d = 12, h = 30); }')], files: ['.stl', '.3mf'] },
    { tool: 'program', say: 'make a pomodoro timer as a web app', replies: [text('programs-written', '01-pomodoro.good.txt').replace(/^request: .*\n/, '')], files: ['.html'] },
    { tool: 'notebook', ...study('note-sleep'), files: ['.ipynb'] },
    { tool: 'latex', ...study('tex-lab'), files: ['.zip'], better: '.pdf' },
    { tool: 'cards', ...study('cards-spanish'), files: ['.apkg'] },
    { tool: 'photo', say: `edit "${beach}" with GIMP: warmer and with a vignette`, replies: [answer('Strand & Meer', `open "${beach}"\nlevels black=20 white=235 gamma=1\nvignette amount=60 size=40\nexport "warm" as=png`)], needs: 'GIMP', files: ['.png'] },
    { tool: 'blender', say: 'make a low-poly fox in Blender', replies: [answer('Füchschen', text('programs', 'blender', 'fox.py'))], needs: 'Blender', files: ['.blend'] },
  ];
}
module.exports = { wishes };
