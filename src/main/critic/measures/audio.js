'use strict';
// A strict listener for recordings. What can be measured is measured here, from the finished file itself.
const at = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const { asked } = require('./film');

function measure({ made, request = '' }) {
  const m = made.sound, out = [], add = (what, fix, grave = false) => out.push({ what, fix, grave });
  if (!m) return out;
  const { after: a, before: b, plan: p, target } = m, voice = p.kind === 'voice';
  if (typeof target === 'number' && Math.abs(a.lufs - target) > 0.8) add(`The loudness is ${a.lufs} LUFS instead of ${target}`, 'Its peaks are in the way: compress it more firmly, or ask for less', Math.abs(a.lufs - target) > 2);
  if (a.truePeak > Math.max(-0.5, p.out.ceiling + 0.3)) add(`Its true peak is ${a.truePeak} dB, which can crackle once it is an MP3`, 'Set out.ceiling to -1', true);
  if (a.clipped > 5 && a.clipped > b.clipped) add(`It is cut off at the top in ${a.clipped} places`, 'Less gain in the EQ or less compression', true);
  if (voice) {
    const under = p.music.length > 0, clean = !under && p.clean?.noise !== false && p.clean?.noise !== 0; // between the words there is music then, not noise
    if (a.snr < 22 && clean) add(`Between the words it is only ${a.snr} dB quieter than the voice, so the noise is heard`, 'Name a stretch of nothing but noise in clean.from and clean.to, or more noise reduction, at most 18', a.snr < 14);
    if (a.hum && !under && p.clean?.hum !== 0 && p.clean?.hum !== false && a.hum.level > -62) add(`There is still a hum at ${a.hum.hz} Hz`, `Set clean.hum to ${a.hum.hz}`);
    if (typeof p.clean?.noise === 'number' && p.clean.noise > 18) add('So much noise reduction makes a voice sound like under water', 'Take 15 at most');
    if (a.jumps.length && p.voice.level) add(`It still gets suddenly louder or quieter at ${a.jumps.slice(0, 4).map((j) => `${at(j.at)} (${j.by} dB)`).join(', ')}`, 'Compress it more firmly');
    if (a.harsh > -8.5 && p.voice.deess !== false) add('The s-sounds are sharp', 'voice.deess 10, or less gain over 3000 Hz');
    const lost = p.cut.reduce((n, c) => n + c.to - c.from, 0), used = p.use.reduce((n, u) => n + ((u.to ?? b.seconds) - u.from), 0);
    if (!p.pauses && !lost && used >= b.seconds - 1 && a.seconds < b.seconds * 0.9) add('It has become much shorter although nothing was to be cut', 'Look at “use”', true);
    const long = a.pauses.filter(([x, y]) => y - x > 3 && x > p.lead && y < a.seconds - p.tail - 0.1);
    if (p.pauses && long.length) add(`There are still long pauses at ${long.slice(0, 4).map(([x]) => at(x)).join(', ')}`, 'They are not quiet enough to be found: cut them by their times');
  }
  if (/\b(?:acx|audible|audio ?book)\b/i.test(request)) { // its own rules: -23 to -18 dB, peaks under -3, noise under -60
    if (a.lufs < -23 || a.lufs > -18 || a.truePeak > -3) add(`An audiobook has to lie between -23 and -18 dB with peaks under -3; this is ${a.lufs} and ${a.truePeak}`, '"lufs": -20, "ceiling": -3.2', true);
    if (a.noise > -60) add(`The quiet moments are at ${a.noise} dB, and ACX wants them under -60`, 'More noise reduction and a gate of 12, and say it if that is not enough');
  }
  const wish = asked(request);
  if (wish && Math.abs(a.seconds - wish) > Math.max(3, wish * 0.15)) add(`It is ${at(a.seconds)} long, and they asked for ${at(wish)}`, a.seconds > wish ? 'Use fewer or shorter parts' : 'Use more of it', a.seconds > wish * 1.4);
  const edge = a.pauses.find(([x]) => x < 0.05);
  if (edge && edge[1] > 1.5 && !p.lead) add(`It begins with ${edge[1].toFixed(1)} seconds of nothing`, 'Cut that');
  if (a.seconds < 1) add('Hardly anything is left of it', 'Cut less', true);
  return out;
}

const rubric = `You are the engineer who signs it off. Look at the picture and the numbers:
- Is each voice equally loud, in an even line, and clearly above what is between the words?
- Was only cut what had to go, and nothing that somebody says? Do the parts still make sense one after the other, does it begin and end cleanly?
- Is the music under the voice and never against it, and does it end softly?
- Is the loudness right for where it will be played, and is it no more worked on than they asked for?
- Files, chapters and titles: what they asked for, spelled properly.`;

module.exports = { measure, rubric };
