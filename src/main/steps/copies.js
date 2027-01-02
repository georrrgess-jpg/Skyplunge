'use strict';
// "Print just this page, one time", and the box still holds the two copies of the last time. Nobody looks at that little field, and
// what has come out of the printer stays there. So the number is read before Print is pressed: more than one copy is only right when
// somebody said so. Costs no request, and is told once.
const { plain } = require('../outline');

const PRINT = /^(?:print|drucken|imprimer|imprimir|stampa(?:re)?|afdrukken|drukuj)\b/i, COPIES = /^(?:(?:number of |no\.? of )?copies|copy count|exemplare|(?:anzahl (?:der )?)?kopien|(?:nombre de |número de |numero di )?(?:copies|copias|copie)|aantal(?: exemplaren)?|exemplaren)\b/iu;
// Any of these may be a number of copies: "twice", "for the four of us", "a few".
const SEVERAL = /\b(?:twice|double|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|couple|few|several|some|each|every\w*|both|sets?|copies|(?:[2-9]|\d{2,}) ?(?:x|times|copies|of (?:it|them|these|this))|same as last time|again)\b/i;

/** How many copies are set although nobody asked for more than one, or 0. */
function tooMany(items, wish) {
  if (SEVERAL.test(wish || '')) return 0;
  const boxes = (items || []).filter((r) => COPIES.test(plain(r.name || '')) && /^\s*\d{1,3}\s*$/.test(String(r.value ?? ''))), n = boxes.length === 1 ? Number(boxes[0].value) : 0;
  return n > 1 ? n : 0;
}

/** @throws before Print is pressed in such a box */
async function check(bob, name) {
  if (!PRINT.test(plain(name || '')) || bob.copiesTold) return;
  const list = await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 400 })).catch(() => null), n = tooMany(list?.items, bob.goal?.words() || bob.request || '');
  if (!n) return;
  bob.copiesTold = true;
  throw Object.assign(new Error(`“${name}” was not pressed: the box is set to ${n} copies, and they have not asked for more than one. Set it to 1 and press it then. If they do want ${n}, press it again`), { pushedBack: true });
}

module.exports = { check, tooMany };
