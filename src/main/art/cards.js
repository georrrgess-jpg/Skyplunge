'use strict';
// Greeting cards: the words large on top, what the day is about below them.
// Everybody asks for one now and then, and it should not take a minute.
const { random } = require('./pic');

const FLAGS = ['#e5605a', '#f0b429', '#4fa38b', '#3f8fd0', '#8f6fd0', '#ec7fa9'];
const bunting = (y) => Array.from({ length: 9 }, (_, i) => { const x = 1 + i * 11, d = (v) => y + 5.2 * (1 - ((v - 50) / 50) ** 2), a = x + 0.8, b = x + 9.4; return `poly ${a} ${d(a).toFixed(1)} ${b} ${d(b).toFixed(1)} ${(a + b) / 2} ${(d((a + b) / 2) + 6).toFixed(1)} ${FLAGS[i % 6]}`; }).concat(`line 0.35 0 ${y} 25 ${y + 3.9} 50 ${y + 5.2} 75 ${y + 3.9} 100 ${y} #8a6f63`);
// [what is said, paper, ink, what is drawn in front, whether there are flags and confetti]
const DAYS = [
  [/\bbirthday|\bb-?day\b/, ['Happy', 'Birthday'], [['#fff4e4', '#ffd7c4', '#c8415a'], ['#e9f5f4', '#bfe0e4', '#2a6f8a'], ['#f4ecfb', '#d9c6f0', '#7a48b0'], ['#fff6d8', '#ffe09a', '#c2562c']], (c) => ['partyballoon 15 78 40 red', 'partyballoon 27 71 33 orange flip', 'partyballoon 85 78 40 #3f8fd0 flip', 'partyballoon 74 71 33 #4fa38b', 'cake 50 91 31', 'gift 21 95 13 #3f8fd0', 'gift 80 95 15 #e5605a'], true],
  [/\b(?:christmas|xmas|holiday)\b/, ['Merry', 'Christmas'], [['#fbf4ea', '#f0ddc8', '#b3303c'], ['#e8f1ea', '#c4dccb', '#2c6a4a']], () => ['christmastree 50 92 50', 'gift 23 95 14 #c9343f', 'gift 77 95 16 #2f8f6a', 'gift 66 97 9 #e8b740', 'snow 60']],
  [/\bvalentine|\blove\b/, ['Be My', 'Valentine'], [['#ffeef0', '#ffc8d2', '#c02c4c']], () => ['heart 50 84 42 #e23b5a', 'heart 17 66 12 #f58aa2', 'heart 84 62 14 #f58aa2', 'heart 80 90 11 #ee6a86', 'heart 21 92 13 #ee6a86']],
  [/\bthank ?-?(?:s|you)\b/, ['Thank', 'You'], [['#f3f7ea', '#d6e6c0', '#3f7a4c'], ['#fff2e8', '#fbd4bd', '#b8543a']], () => ['vase 50 93 50', 'butterfly 20 60 9 orange', 'butterfly 80 54 8 #3f8fd0 flip']],
  [/\bget well\b/, ['Get Well', 'Soon'], [['#eef6fb', '#c8e2f1', '#2f6f9c']], () => ['bear 50 93 43', 'flower 17 95 27 #ec7fa9', 'flower 83 95 24 orange']],
  [/\bcongrat|\bgraduat|\bwell done\b/, ['Congrats!', ''], [['#fff8e2', '#fbdf9a', '#a8641c']], () => ['partyballoon 16 80 38 #8f6fd0', 'partyballoon 84 80 38 #4fa38b flip', 'trophy 50 92 42'], true],
  [/\banniversary\b/, ['Happy', 'Anniversary'], [['#fdf0ee', '#f3cdc6', '#a23a4c']], () => ['rose 32 94 45 red', 'rose 68 94 45 #f08aa8 flip', 'heart 50 74 15 #e23b5a']],
  [/\bwedding\b/, ['Just', 'Married'], [['#fbf6ee', '#ecdcc6', '#8a6a3c']], () => ['rose 22 95 30 #f08aa8', 'rose 78 95 30 #f08aa8 flip', 'princess 61 94 40 white', 'man 39 94 40 #3a3f52 brown hair']],
  [/\beaster\b/, ['Happy', 'Easter'], [['#f2f8e6', '#cfe6b4', '#5a7d2c']], () => ['meadow 86 60', 'rabbit 50 93 32', 'tulip 20 95 27 #e8445a', 'tulip 80 95 25 #f7a928']],
  [/\bnew year/, ['Happy', 'New Year'], [['#fff6dc', '#f3d389', '#8a5a1c']], () => ['star 50 88 38 #f0b429', 'star 17 70 11 #f0b429', 'star 83 66 13 #f0b429', 'star 80 92 9 #f0b429', 'star 20 93 10 #f0b429'], true],
  [/\bmother'?s day|\bmothers day/, ['Happy', "Mother's Day"], [['#fdeff3', '#f5c6d4', '#b03a68']], () => ['vase 50 93 50', 'heart 18 72 12 #ee6a86', 'heart 82 66 14 #ee6a86']],
  [/\bfather'?s day|\bfathers day/, ['Happy', "Father's Day"], [['#ecf3fa', '#c3d8ec', '#2f5a8c']], () => ['trophy 50 92 42', 'star 18 72 12 #f0b429', 'star 82 66 14 #f0b429']],
];
// "For my mum" is written as Mum, "for my friend" as nobody in particular.
const KIN = /^(?:mum|mom|mother|dad|father|grandma|granny|grandpa|grandad|nana|sister|brother|auntie|aunt|uncle)$/i;

/** @returns { script, sure, missed, subject } or null when no card is asked for, or for a day we do not know */
function card(wish, { seed = wish, say = '', ratio = 1.5 } = {}) {
  const t = String(wish);
  if (!/\bcards?\b(?! ?(?:game|deck|table|trick|holder|reader))/i.test(t)) return null;
  const day = DAYS.find(([re]) => re.test(t.toLowerCase()));
  if (!day) return null;
  const who = /\b(?:for|to) (?:my |our )?(?:(?:best |dear |little |big |lovely ) ?)*([\p{L}][\p{L}'’-]*)/u.exec(t.replace(/\bto (?:make|draw|send|give|print)\b.*/i, '')), own = who && (/^\p{Lu}/u.test(who[1]) || KIN.test(who[1])) && !/^(?:Christmas|Easter|Birthday|Valentine)/.test(who[1]) ? who[1][0].toUpperCase() + who[1].slice(1) : '';
  const rnd = random(`${seed}|card`), look = day[2][Math.floor(rnd() * day[2].length)], [one, two] = day[1], tall = ratio < 1;
  // What else they want on it is more than a card made in advance has.
  const missed = (/\bcards?\b(.*)$/i.exec(t)[1].match(/\b(?:with|of|showing|featuring|and) (?:an? |the |some |his |her |my )?([\p{L} ]+)/u)?.[1] || '').split(' ').filter((w) => w && !/^(?:balloons?|cake|confetti|flowers?|hearts?|love|name|colou?rful|nice|please|and|a|an|the|lots|of|on|it|card|tree|snow|candles?|gifts?|presents?|for|my)$/i.test(w) && w !== own);
  const s = [`paper ${look[0]} ${look[1]}`, 'glow 50 40 40 white'], size = (words, most) => Math.min(most, ((tall ? 86 : 52) * ratio) / (words.length * 0.56));
  if (day[4]) s.push('confetti 60', ...bunting(tall ? 1 : 0));
  const items = day[3]();
  // On a wide card the words are above, smaller, and the things nearer together.
  if (say) s.push(...split(say).map((l, i, a) => `text 50 ${(tall ? 24 : 21) + i * (tall ? 9 : 11) - (a.length - 1) * 2} ${size(l, tall ? 9 : 12).toFixed(1)} "${l}" hand ${look[2]} ${look[0]}`));
  else {
    s.push(`text 50 ${tall ? 20 : 21} ${size(one, tall ? 9 : 12).toFixed(1)} "${one}" hand ${look[2]} ${look[0]}`);
    if (two) s.push(`text 50 ${tall ? 30.5 : 34} ${size(two, tall ? 11 : 14).toFixed(1)} "${two}" hand ${look[2]} ${look[0]}`);
    if (own) s.push(`text 50 ${tall ? 38.5 : 43} ${size(own, tall ? 6.4 : 8).toFixed(1)} "${own}" hand ${look[2]} ${look[0]}`);
  }
  s.push(...items.map((x) => (tall || !/^\w+ \d/.test(x) || /^(?:snow|meadow) /.test(x) ? x : x.replace(/^(\w+) (\d+) /, (_, n, v) => `${n} ${Math.round(50 + (v - 50) * 0.94)} `))));
  s.push(`seed ${Math.floor(rnd() * 9000) + 1}`);
  return { script: s.join(' | '), sure: !missed.length, missed, subject: 'card' };
}
/** At most two lines, broken near the middle. */
function split(say) {
  const w = say.replace(/["|\n]/g, '').split(/\s+/);
  if (w.length < 2) return w;
  let at = 1;
  for (let i = 1; i < w.length; i++) if (Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length) < Math.abs(w.slice(0, at).join(' ').length - w.slice(at).join(' ').length)) at = i;
  return [w.slice(0, at).join(' '), w.slice(at).join(' ')];
}

module.exports = { card };
