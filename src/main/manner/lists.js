'use strict';
// The levels, dialects and tones a text can be written in. These are the only lists of them: the voice, the card,
// the page, the live typing and the model all take theirs from here. A dialect here is how text is written; how
// people speak to Bob is ../dialect, which is another thing.

/** `most`: words in a sentence at most; `low`, `high`: the grade that was measured, in English. */
const SCALE = [
  { key: 'plain', name: 'Very simple', line: 'Short words, one thing at a time', most: 12, low: -5, high: 4 },
  { key: 'simple', name: 'Simple', line: 'Anybody follows at the first reading', most: 16, low: -5, high: 6.5 },
  { key: 'everyday', name: 'Everyday', line: 'A good newspaper, a friendly mail', most: 24, low: 6, high: 9.5 },
  { key: 'professional', name: 'Professional', line: 'At work: exact and brief', most: 28, low: 8, high: 13 },
  { key: 'academic', name: 'Academic', line: 'A paper: careful, with its terms, no contractions', most: 38, low: 11, high: 40 },
  { key: 'expert', name: 'Expert', line: 'For people of the field; terms are not explained', most: 42, low: 12, high: 40 },
];
/** A school grade is for the readers. `grade` is only there with these twelve. */
const GRADES = Array.from({ length: 12 }, (_, i) => ({ key: `grade-${i + 1}`, name: `Grade ${i + 1}`, line: `For readers of school grade ${i + 1}`, grade: i + 1, most: i + 9, low: -5, high: i + 2 }));
const LEVELS = [...SCALE, ...GRADES];

const DIALECTS = [
  ['en-US', 'American English', 'color, center, organize, apartment'],
  ['en-GB', 'British English', 'colour, centre, organise, flat'],
  ['en-CA', 'Canadian English', 'colour, centre, organize, apartment'],
  ['en-AU', 'Australian English', 'colour, centre, organise, mobile phone'],
  ['en-NZ', 'New Zealand English', 'colour, centre, organise, mobile phone'],
  ['en-IE', 'Irish English', 'colour, centre, organise, flat'],
  ['en-IN', 'Indian English', 'colour, centre, organise, flat'],
  ['pt-BR', 'Brazilian Portuguese', 'você, ônibus, celular, fato'],
  ['pt-PT', 'European Portuguese', 'autocarro, telemóvel, facto'],
  ['es-419', 'Latin American Spanish', 'ustedes, computadora, celular'],
  ['es-MX', 'Mexican Spanish', 'ustedes, computadora, celular'],
  ['es-AR', 'Argentinian Spanish', 'vos, computadora, celular'],
  ['es-ES', 'European Spanish', 'vosotros, ordenador, móvil'],
  ['de-DE', 'Standard German', 'Straße, Januar, Fahrrad'],
  ['de-AT', 'Austrian German', 'Straße, Jänner, heuer'],
  ['de-CH', 'Swiss German spelling', 'Strasse, Velo, parkieren'],
  ['fr-FR', 'French of France', 'e-mail, week-end, portable'],
  ['fr-CA', 'Canadian French', 'courriel, fin de semaine, cellulaire'],
].map(([key, name, line]) => ({ key, name, line, tongue: key.slice(0, 2) }));
Object.assign(DIALECTS.find((d) => d.key === 'de-CH'), { name: 'Swiss Standard German' });

const TONES = [
  { key: 'friendly', name: 'Friendly', line: 'Warm, as to somebody you like' },
  { key: 'casual', name: 'Casual', line: 'Relaxed, as in a chat' },
  { key: 'polite', name: 'Polite', line: 'Considerate, nothing demanded' },
  { key: 'direct', name: 'Direct', line: 'Says it straight, without detours' },
  { key: 'formal', name: 'Formal', line: 'Correct and reserved' },
  { key: 'persuasive', name: 'Persuasive', line: 'Wins people over with good reasons' },
];
const CHANGES = ['lightly', 'clearly', 'wholly'], LENGTHS = ['shorter', 'longer'];
const TONGUES = { en: 'English', pt: 'Portuguese', es: 'Spanish', de: 'German', fr: 'French', it: 'Italian', nl: 'Dutch', sv: 'Swedish', da: 'Danish' };

const has = (list) => new Map(list.map((x) => [x.key, x]));
const levels = has(LEVELS), dialects = has(DIALECTS), tones = has(TONES);
const levelOf = (key) => levels.get(key) || null, dialectOf = (key) => dialects.get(key) || null, toneOf = (key) => tones.get(key) || null;
const KNOWN = { level: levelOf, dialect: dialectOf, tone: toneOf, change: (v) => CHANGES.includes(v), length: (v) => LENGTHS.includes(v) };

/** Only what is on the lists, whatever else was in it. @param ends whether null, which ends a choice, stays */
function clean(choice, { ends = false } = {}) {
  const out = {};
  for (const [key, known] of Object.entries(KNOWN)) {
    const v = choice && typeof choice === 'object' && Object.hasOwn(choice, key) ? choice[key] : undefined;
    if (ends && v === null) out[key] = null;
    else if (typeof v === 'string' && known(v)) out[key] = v;
  }
  return out;
}

/** A level or a choice in the words that Bob says: "British English", "grade 6", "very simple". */
const say = (key) => (key.startsWith('grade-') ? `grade ${key.slice(6)}` : dialectOf(key)?.name || (levelOf(key) || toneOf(key))?.name.toLowerCase() || key);
const inWords = (choice) => [choice.dialect, choice.level, choice.tone, choice.length].filter(Boolean).map(say).join(', ');

module.exports = { LEVELS, GRADES, DIALECTS, TONES, CHANGES, LENGTHS, TONGUES, levelOf, dialectOf, toneOf, clean, say, inWords };
