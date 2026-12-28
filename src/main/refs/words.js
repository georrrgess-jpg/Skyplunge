'use strict';
// The words that are looked for. What people say is a wish ("a small cosy kitchen for my flat"), what a collection of
// pictures understands is a few plain names: "small cosy kitchen", "kitchen interior". Made here, without asking anybody.

const lower = (s) => s.toLowerCase();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const LEAD = /^(?:(?:an?|the|some|any|my|our|one|two|three|different|various|all kinds of|kinds of|types of|styles of) )+/i;
const EMPTY = /\b(?:something|anything|somewhere|a place|stuff|things?|looks?|ideas?|vibes?|feeling|mood|really|very|kind of|sort of|that (?:is|looks|feels)|which (?:is|looks|feels)|to look at|in real life|for (?:a|an|the)? ?(?:project|drawing|painting|picture|poster|sketch|game|comic|book))\b/gi;
const VAGUE = /\b(?:something|anything|somewhere|stuff|vibes?|feeling|mood|atmosphere|aesthetics?|looks?|ideas)\b/i;

// Beings that nobody has photographed. A photograph of a dragon is a boat, a tree or a man in a costume.
const NEVER_SEEN = /\b(?:dragons?|unicorns?|griffins?|gryphons?|phoenix(?:es)?|mermaids?|centaurs?|minotaurs?|krakens?|trolls?|goblins?|orcs?|elves|elf|fair(?:y|ies)|dwarves|dwarfs?|wizards?|witch(?:es)?|demons?|angels?|vampires?|werewol(?:f|ves)|basilisks?|hydras?|pegasus|cyclops|cerberus|sphinx(?:es)?|gnomes?|ogres?|giants|sea monsters?|monsters?|knights?|valkyries?|norse gods?|greek gods?|zeus|medusa|odin|dinosaurs?|t-?rex|tyrannosaurus|triceratops|velociraptors?|mammoths?|aliens?|ufos?)\b/i;
const NOT_SO = /\b(?:dragon ?fruit|dragon ?fl(?:y|ies)|dragon ?boat|komodo|angel ?fish|angel falls|giant (?:panda|squid|tortoise|sequoia)s?|monster truck|knight rider|costume|cosplay|museum|statue|sculpture|tattoo)\b/i;
const PAPER = /\b(?:posters?|logos?|paintings?|drawings?|illustrations?|engravings?|woodcuts?|sketch(?:es)?|art|comics?|manga|cartoons?|prints?|book covers?|album covers?|stamps?|maps?|typography|lettering|calligraphy|patterns?|wallpaper patterns?|tarot|botanical)\b/i;
const ROOMS = /\b(?:kitchens?|living ?rooms?|bedrooms?|bathrooms?|dining ?rooms?|hallways?|nurser(?:y|ies)|offices?|studys?|caf[eé]s?|coffee ?shops?|restaurants?|bars?|librar(?:y|ies)|shops?|stores?|bakery|bakeries|lofts?|attics?|lob(?:by|bies)|hotel rooms?|stud(?:y|ios?)|flats?|apartments?|book ?shops?|classrooms?)$/i;
const HOUSES = /\b(?:houses?|homes?|cottages?|villas?|cabins?|bungalows?|mansions?|farmhouses?|townhouses?|treehouses?|barns?|chalets?)$/i;

const IRREGULAR = { wolves: 'wolf', leaves: 'leaf', mice: 'mouse', geese: 'goose', children: 'child', people: 'person', knives: 'knife', elves: 'elf', dwarves: 'dwarf', feet: 'foot', teeth: 'tooth', lives: 'life', shelves: 'shelf', loaves: 'loaf', scarves: 'scarf' };
/** One of them: "art deco posters" is looked up as "art deco poster". */
function single(words) {
  return words.replace(/[\p{L}'-]+$/u, (w) => {
    const l = lower(w);
    if (IRREGULAR[l]) return IRREGULAR[l];
    if (/^[A-Z]/.test(w) || l.length < 4 || /(?:ss|us|is|ous|ics|news|series|species|lens|dress|glasses|lights|stairs|clothes|jeans|scissors|shorts|paris|swiss|alps|falls|rapids)$/.test(l)) return w;
    if (/ies$/.test(l) && l.length > 4) return `${w.slice(0, -3)}y`;
    if (/(?:sh|ch|x|ss|zz)es$/.test(l)) return w.slice(0, -2);
    return /s$/.test(l) ? w.slice(0, -1) : w;
  });
}

/**
 * @param subject as they said it  @param kind 'photo', 'drawing' or ''
 * @returns { title, main: what a hit has to do with, article: the name of an article about it, photo: [searches], drawing: [searches], kind, vague }
 */
function plan(subject, kind = '') {
  const said = String(subject).replace(/[’‘]/g, "'").replace(/["“”]/g, '').replace(/\s+/g, ' ').trim(), vague = VAGUE.test(said);
  let t = said.replace(LEAD, '').trim();
  if (vague) {
    // "Something cosy for my café" is a cosy café.
    const m = /^(.*?)\bfor (?:(?:my|our|the|an?|her|his|their) )*(.+)$/i.exec(t), what = (m ? m[1] : t).replace(EMPTY, ' ').replace(/\s+/g, ' ').trim();
    t = m ? `${what} ${m[2]}`.trim() : what || t;
  } else t = t.replace(/ (?:for|in) (?:my|our) (?:new |little |small )?(?:flat|apartment|house|home|place|project|room)$/i, '');
  t = t.replace(EMPTY, ' ').replace(/\b(?:my|our)\b/gi, ' ').replace(/\s+/g, ' ').replace(LEAD, '').replace(/^[\s,]+|[\s,]+$/g, '').trim() || said;
  const one = single(t), unseen = NEVER_SEEN.test(t) && !NOT_SO.test(t), paper = PAPER.test(t);
  const photo = [one], drawing = paper ? [one] : [`${one} illustration`, `${one} drawing`, `${one} painting`];
  if (ROOMS.test(one) && !paper && !/\binterior\b/i.test(one)) photo.push(`${one} interior`);
  else if (HOUSES.test(one) && !paper) photo.push(`${one} architecture`, `${one} exterior`);
  return { title: cap(t).slice(0, 60), main: one, article: one, photo, drawing, kind: kind || (unseen || paper ? 'drawing' : ''), vague };
}

// Letters without their accents, and endings off: "Cafés" and "cafe" are the same word here.
const bare = (s) => lower(String(s)).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const stem = (w) => w.replace(/(?:ies|y)$/, 'i').replace(/(?<=.{3})(?:es|s|ing|ed)$/, '');
const SMALL = new Set('a an the of in on at for with and or by to from style old new small big large little nice red blue green very real'.split(' '));
const wordsOf = (s) => bare(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
/** The words by which a hit is judged, the last of them being what it is about. */
const tellers = (main) => {
  const all = wordsOf(main).filter((w) => !SMALL.has(w)).map(stem);
  return all.length ? all : wordsOf(main).map(stem);
};

module.exports = { plan, single, cap, tellers, wordsOf, stem, bare };
