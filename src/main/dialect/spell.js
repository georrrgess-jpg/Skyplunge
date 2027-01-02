'use strict';
// Words as they are said in one place and written in another: "doon", "gonnae", "de", "ze", "tmrw". Each becomes the word that
// everybody else has for it, one word at a time and nothing more. Only what is no other English word stands here by itself;
// what could be one ("tree", "ma", "me") counts only beside words that settle it.
const { remembered } = require('../later');

const WORDS = {
  // Scotland and the North of Ireland
  doon: 'down', oot: 'out', aboot: 'about', windae: 'window', windie: 'window', windaes: 'windows', whit: 'what', whits: "what's", "whit's": "what's", whaur: 'where', tae: 'to', dae: 'do', daein: 'doing', "daein'": 'doing', oan: 'on', aff: 'off', pit: 'put',
  cannae: "can't", dinnae: "don't", didnae: "didn't", disnae: "doesn't", willnae: "won't", isnae: "isn't", noo: 'now', hame: 'home', hoose: 'house', wan: 'one', yin: 'one', thon: 'that', yon: 'that', yonder: 'there', ower: 'over', photie: 'photo', gie: 'give', gies: 'give us', "gie's": 'give us', haud: 'hold', tak: 'take', mak: 'make', awa: 'away', lang: 'long', yersel: 'yourself', ye: 'you', yous: 'you', youse: 'you', aye: 'yes', naw: 'no', polis: 'police',
  // the North of England, and further south
  summat: 'something', owt: 'anything', nowt: 'nothing', wot: 'what', wots: "what's", "wot's": "what's", dahn: 'down', abaht: 'about', rahnd: 'round', nuffink: 'nothing', somefink: 'something', winder: 'window', winders: 'windows',
  // written as it is said in a hurry
  gimme: 'give me', lemme: 'let me', wanna: 'want to', whatcha: 'what are you', wassup: "what's up", dunno: "don't know", outta: 'out of', kinda: 'kind of', tmrw: 'tomorrow', tmr: 'tomorrow', tmw: 'tomorrow', '2moro': 'tomorrow', '2morrow': 'tomorrow', tonite: 'tonight', '2nite': 'tonight', mtg: 'meeting', mtgs: 'meetings', appt: 'appointment', appts: 'appointments', vol: 'volume', cal: 'calendar', pls: 'please', plz: 'please', thx: 'thanks', msgs: 'messages', msg: 'message', todos: 'to-do list',
  // what an accent becomes when it is written down
  de: 'the', da: 'the', ze: 'the', zee: 'the', di: 'the', dis: 'this', zis: 'this', zat: 'that', dat: 'that', dese: 'these', zese: 'these', vat: 'what', vot: 'what', vhat: 'what', vindow: 'window', vindows: 'windows', veather: 'weather', wether: 'weather', wedder: 'weather', vill: 'will', vith: 'with', wid: 'with', vere: 'where', ven: 'when', volum: 'volume', wolume: 'volume', wideo: 'video', sree: 'three', fife: 'five', tventy: 'twenty', tirty: 'thirty', tirteen: 'thirteen', sivin: 'seven', siven: 'seven', tink: 'think', ting: 'thing', smol: 'small', leetle: 'little', likkle: 'little', lickle: 'little', dung: 'down', pon: 'on', inna: 'in', wah: 'what', wetin: 'what', deh: 'is', dey: 'is',
  calender: 'calendar', calandar: 'calendar', calculater: 'calculator',
};
// Names begin like this: "de Vries", "da Silva", "Di Caprio".
const PARTICLE = /^(?:de|da|di|dos|dis)$/i;
// At the beginning every word has a capital, so there the next one tells: "Cal Newport's book", "Wan Chai", "Cal is late".
const NAMES = /^(?:cal|wan|lang|ye|yon|tak|mak|ting|ven|winder|dae|dung|fife|noo|di|da|de|dis)$/i, PERSON = /^ \p{Lu}\p{Ll}/u, DOES = /^ (?:is|was|has|had|will|says|said|called|wants|wrote|sent|asked|and)\b/;
const ASKED = /^ (?:is|are|was|were|time|day|do|does|did|can|could|will|would|should|has|have|about|else|happen\w*|kind|sort|the|an?|you|i|he|she|it|we|they|ye)\b/i; // what follows "what"
const key = (w) => w.toLowerCase().replace(/[‘’]/g, "'");

const MINE = 'emails?|e-mails?|mail|mails|inbox|diary|calendar|downloads?|documents?|files?|folders?|pictures|photos|list|tasks|to-do list|shopping list|computer|pc|laptop|screen|volume|sound|music|tabs?|windows?|reminders?|timers?|alarms?|desktop|clipboard|notes?|settings|mouse|keyboard|homework|schedule|day';
const UNIT = 'seconds?|secs?|minutes?|mins?|hours?|days?|weeks?|months?|percent|times|tabs?|windows?';
const BESIDE = [
  [new RegExp(`\\b(?:me|mi|ma|mah|mine) (?!the |this |that |a |an |my |some )(?=(?:\\w+ )?(?:${MINE})\\b)`, 'gi'), 'my '],
  [new RegExp(`\\byer (?=(?:\\w+ )?(?:${MINE})\\b)`, 'gi'), 'the '],
  [/\bt['’](?=[a-z]{3,})/gi, 'the '], // "t'browser"
  [new RegExp(`\\btree (?=(?:${UNIT})\\b)`, 'gi'), 'three '], [/\b(at|to|from|till|until|past) tree\b/gi, '$1 three'], [/\b(for|in) free (?=(?:seconds|secs|minutes|mins)\b)/gi, '$1 three '], [/\b(\w+ty) tree\b/gi, '$1 three'],
  [/\bplay sam (?=(?:music|songs?|tunes?|jazz|pop|rock|reggae|metal|blues|classical|country|relaxing|quiet|good|nice)\b)/gi, 'play some '], [/\bthe morn['’]?s? (?:morning|morn)\b/gi, 'tomorrow morning'], [/\bthe (?:morn|morra|morrow)\b/gi, 'tomorrow'], [/(?<=\b(?:on|weather|doing|outside|out|rain|raining|snow|lash|down|bucket|pour|list|have|like|do) )the day$/gi, 'today'], [/\bthe day (?=(?:at|please|then|and)\b)/gi, 'today '], [/(?<=\b(?:on|weather|doing|outside|out|rain|raining|snow|lash|down|bucket|pour|list|have|like|do) )the night$/gi, 'tonight'],
  [/\b(?:un|them|dem) (?=(?:windows|tabs|files|pictures|photos|emails|programs|apps|screenshots|reminders)\b)/gi, 'the '],
  [/\b(turn|open|shut|crank|fire|bring|start|close) ['’]?(?:er|her)\b/gi, '$1 it'],
];
// "A wee bit" stays a bit, "the wee calculator" is the calculator.
const SMALL = [[/\b(?:a )?(?:wee|weeny|teeny|tiny) (?:bit|bitty|touch|tad)\b/gi, 'a bit'], [/\b(?:wee|cheeky|blinking|blooming|flipping|flippin'?|bloody|bleeding|bleedin'?|ruddy|feckin'?|damn|darn|dang|goddamn|stupid|flaming|poxy|manky|ol['’]?|auld) (?=\w)/gi, '']];

/** @returns the sentence in everybody's words, or the same when there is nothing to change */
const spell = remembered((text) => {
  const shouted = !/\p{Ll}/u.test(text); // then capitals say nothing
  let t = text.replace(/(?<![\p{L}\p{N}'’.@/-])[\p{L}\d]+(?:['’][\p{L}]*)?(?![\p{L}\p{N}@-]|\.\p{L})/giu, (w, at) => {
    const to = Object.hasOwn(WORDS, key(w)) ? WORDS[key(w)] : '';
    if (!to || (!shouted && /^\p{Lu}{2,}$/u.test(w)) || (at === 0 && !shouted && /^\p{Lu}/u.test(w) && ((NAMES.test(w) && PERSON.test(text.slice(w.length))) || (/^cal$/i.test(w) && DOES.test(text.slice(3))))) || (at > 0 && /^\p{Lu}\p{Ll}/u.test(w)) || (PARTICLE.test(w) && /^ \p{Lu}/u.test(text.slice(at + w.length)))) return w; // a name, or letters that stand for something: VAT, MSG, WAN
    if (/^vat$/i.test(w) && !ASKED.test(text.slice(at + 3))) return w; // the tax
    if (/^wan$/i.test(w) && /\b(?:i|you|we|they|u|ye) $/i.test(text.slice(0, at))) return 'want'; // "I wan some music", and "close dat wan" is "that one"
    return at === 0 && /^\p{Lu}/u.test(w) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
  });
  for (const [re, to] of [...BESIDE, ...SMALL]) t = t.replace(re, to);
  return t.replace(/ {2,}/g, ' ').trim();
});

module.exports = { spell, WORDS };
