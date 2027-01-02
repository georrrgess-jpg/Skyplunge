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

/** The print box as it stands, as one line: what is set in it, and which windows are open. "" when this is no print box. */
function setting(bob, items) {
  if (!(items || []).some((r) => COPIES.test(plain(r.name || '')))) return '';
  const windows = (bob.input.listWindows?.() || bob.input.windows || []).map((w) => w.title || '').sort();
  return JSON.stringify([windows, bob.input.foregroundTitle?.() || '', items.filter((r) => r.value !== undefined || r.on !== undefined).map((r) => [r.name, r.value, r.on])]);
}

/**
 * The box goes as soon as Print was pressed and nothing on the screen says so, which looks as if it had not worked. A second press of
 * the same print in one job is therefore held back, once: paper cannot be taken back.
 * @throws before Print is pressed in such a box
 * @returns what to call when the press has landed
 */
async function check(bob, name) {
  if (!PRINT.test(plain(name || ''))) return;
  const list = await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 400 })).catch(() => null), wish = bob.goal?.words() || bob.request || '', n = bob.copiesTold ? 0 : tooMany(list?.items, wish);
  if (n) {
    bob.copiesTold = true;
    throw Object.assign(new Error(`“${name}” was not pressed: the box is set to ${n} copies, and they have not asked for more than one. Set it to 1 and press it then. If they do want ${n}, press it again`), { pushedBack: true });
  }
  const now = setting(bob, list?.items);
  if (now && bob.printed?.has(now) && !SEVERAL.test(wish) && !bob.printedTold) {
    bob.printedTold = true;
    throw Object.assign(new Error(`“${name}” was not pressed: just this was printed once already in this job, with the same settings. The box closes when it has worked, and nothing else shows. Close it and do not print again. Only if they want a second one, press it again`), { pushedBack: true });
  }
  return now ? () => (bob.printed ||= new Set()).add(now) : undefined;
}

module.exports = { check, tooMany };
