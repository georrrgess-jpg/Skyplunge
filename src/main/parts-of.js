'use strict';
// The small parts of a row, a card or a chip: the X of a name in a mail, the star, the bell, the arrow of a folder. They lie
// within the thing whose name is said, so a click on that name would open the whole of it. The word for what is to be done
// tells which part is meant: "remove Tom Reed" is the X of that name, not the name.
const { plain, PRESSABLE } = require('./outline');
const { opposite } = require('./agree');

const CHECK = 50002;
// `re` in the label, `name` of the part, `say` in a question. `lax`: without such a part the row itself will do.
const DEEDS = [
  { say: 'remove', re: /\b(?:remove|delete|discard|take (?:out|off))\b/, name: /\b(?:remove|delete|discard|clear|close|dismiss|entfernen|loschen|supprimer|retirer|eliminar|quitar|rimuovi|verwijderen)\b|^(?:x|×)$/ },
  { say: 'star', re: /\b(?:un)?(?:star|favou?rite|bookmark|heart)\b/, name: /\b(?:un|not )?(?:star(?:red)?|favou?rites?|bookmark(?:ed)?|heart|like)\b/ },
  { say: 'bell', re: /\b(?:un)?mute\b|\bbell\b/, name: /\b(?:un)?mute\b|\bbell\b|\bnotifications?\b|\bsound\b/ },
  { say: 'pin', re: /\b(?:un)?pin\b/, name: /\b(?:un)?pin\b/ },
  { say: 'arrow', re: /\b(?:expand|collapse|unfold|arrow|chevron|caret)\b/, name: /\b(?:expand|collapse|toggle|unfold|arrow|chevron)\b/, alone: true },
  { say: 'play button', re: /\b(?:play|pause)\b/, name: /\b(?:play|pause)\b/, lax: true },
];
const doing = (label) => DEEDS.find((d) => d.re.test(plain(label))) || null;

/**
 * The part of `row` that a label is about.
 * @param spots all that can be pressed, with or without a name  @param near (part) => whether the point is right beside it
 * @returns { item }, { many: the parts to tell apart }, or null when the label is about the row, or the row has no such parts
 */
function piece(label, row, spots, near) {
  const deed = doing(label);
  if (!deed || deed.re.test(plain(row.name)) || deed.name.test(plain(row.name))) return null;
  const inside = spots.filter((r) => !r.off && (PRESSABLE.has(r.type) || r.type === CHECK) && r.w * r.h < row.w * row.h * 0.4 && Math.abs(r.y - row.y) <= row.h / 2 && Math.abs(r.x - row.x) <= row.w / 2);
  const some = inside.filter((r) => r.name && deed.name.test(plain(r.name)) && !opposite(plain(label), plain(r.name)));
  if (some.length === 1) return { item: some[0] };
  const nameless = inside.filter((r) => !r.name);
  if (!some.length && nameless.length === 1 && (deed.alone || near(nameless[0]))) return { item: nameless[0] };
  return inside.length && !deed.lax ? { many: some.length ? some : inside } : null;
}

/** All the stars, bells or arrows that a label may be about, whichever row they are on. */
const among = (label, spots) => {
  const deed = doing(label);
  return deed && !deed.lax ? spots.filter((r) => r.name && !r.off && PRESSABLE.has(r.type) && deed.name.test(plain(r.name)) && !opposite(plain(label), plain(r.name))) : [];
};

module.exports = { doing, piece, among };
