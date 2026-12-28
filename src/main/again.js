'use strict';
// A press of which nothing came. Pages swallow clicks while they are still loading, some programs say that they
// did it and only hear the real mouse, and a file wants two clicks. A person sees that nothing happens and does it
// again another way, so this does the same before the model is asked: only where nothing at all has moved, and
// never with what must not be done twice.
const { plain, short } = require('./outline');
const { labelRisk } = require('./risk');
const { commits } = require('./aftermath');
const { Aborted } = require('./input');
const { dated, stillThere } = require('./aim');

const BUTTON = 50000, LINK = 50005, MENU = 50011, TAB = 50019, SPLIT = 50031;
const LISTED = new Set([50007, 50024, 50029]), PRESSED = new Set([BUTTON, LINK, MENU, TAB, SPLIT]);
const DOTS = 6; // so few of the small picture may be a blinking cursor
const OLD_MS = 12e3, MOST = 2;
const FRAME_MS = 30; // it takes at least that long until a picture shows what a press has done; a later one is no picture of before
// What goes back to how it was when it is pressed twice, or does its work without showing it.
const TWICE = /\b(?:(?:un)?mute|play|pause|(?:un)?like|(?:un)?follow|(?:un)?subscribe|(?:un)?star|favou?rite|(?:un)?pin|bookmark|next|previous|prev|skip|forward|back|undo|redo|plus|minus|increase|decrease|up|down|zoom|rotate|(?:down|up)loads?|install|file|print|copy|cut|paste|record|start|stop|call|join|like|vote|roll|spin|refresh|reload|volume|toggle|switch|turn (?:on|off)|power|shut ?down|restart|log ?out|sign ?out|new|insert|append|run|execute|launch|generate|convert|invite|approve|accept|agree|sync|reset|clear|duplicate|donate|withdraw|bid|sell|trade|swap|rent|claim|redeem|check|mark|tick|complete|resend|dial|ring|unlock|lock|shuffle|repeat|close|dismiss|hide|snooze|archive|allow|merge|push|deploy|connect|pair|eject|schedule|extend|renew|assign|raise|tip|bet|boost|react|re(?:post|tweet|name|place)|(?:up|down)vote)\b/;
// A button is only pressed again when its name says that it brings something to look at. A link leads to the same place both times.
const BRINGS = /\b(?:open|show|view|see|details?|filters?|sort(?:ed)?|settings|preferences|options|properties|menu|search|find|edit|browse|choose|select|help|info(?:rmation)?|about|preview|profile|account|notifications|history|home|overview|dashboard|library|more|load more|advanced|customi[sz]e|configure|manage|explore|tools|calendar|inbox|contacts|einstellungen|optionen|mehr|suchen?|offnen|anzeigen|parametres|plus de|rechercher|ouvrir|afficher|ajustes|opciones|buscar|abrir|mostrar|impostazioni|cerca|apri|mostra|instellingen|zoeken|openen)\b/;
const PROGRAM = /\.(?:exe|msi|bat|cmd|com|ps1|vbs|js|jar|scr|reg|lnk|appx|msix|py)$/i;

/** How many dots of the small picture differ, leaving out the place where the pointer is. @param except the thing under it, or several places  @param area only in here */
function stirred(was, now, { x: left, y: top, width, height }, { except = null, area = null, room = 12 } = {}) {
  if (!was || !now || was.length !== now.length) return Infinity;
  const cols = 384, rows = was.length / cols;
  const spared = [except || []].flat();
  let n = 0;
  for (let i = 0; i < was.length; i++) {
    if (Math.abs(was[i] - now[i]) <= 9) continue;
    const x = left + (((i % cols) + 0.5) * width) / cols, y = top + ((Math.floor(i / cols) + 0.5) * height) / rows;
    if (spared.some((e) => Math.abs(x - e.x) <= e.w / 2 + room && Math.abs(y - e.y) <= e.h / 2 + room)) continue;
    if (area && (x < area.x || y < area.y || x > area.x + area.w || y > area.y + area.h)) continue;
    n++;
  }
  return n;
}

/** Whether a thing may be pressed once more without harm. @param opens whether it was meant to open; a file that was only to be marked must not */
function harmless({ hit, asked, how }, opens = true) {
  const name = plain(hit.name || '');
  if (asked || how === 'right' || how === 'middle' || !name || labelRisk(hit.name)) return false;
  if (LISTED.has(hit.type)) return how === 'click' && opens && !PROGRAM.test(hit.name.trim());
  return hit.type === TAB || ((hit.type === LINK || BRINGS.test(name)) && (PRESSED.has(hit.type) && hit.on === undefined && !TWICE.test(name) && !commits({ op: 'press', label: hit.name })));
}

/** Whether everything is as it was before the last press. */
async function nothingCame(bob, p) {
  const { input } = bob, bounds = bob.batch?.shot?.bounds, before = bounds && (await p.look), was = before && before.at <= p.at + FRAME_MS ? before.seen : null;
  const onIt = was && p.spot.x >= bounds.x && p.spot.y >= bounds.y && p.spot.x < bounds.x + bounds.width && p.spot.y < bounds.y + bounds.height; // not on another monitor than the picture
  if (!onIt || input.foregroundTitle() !== p.title || input.listWindows().length !== p.windows || String(input.foreground()) !== String(p.hwnd) || input.popupsOver?.(p.hwnd).length) return false;
  const now = await Promise.resolve(bob.screen.look()).catch(() => null), room = 12 * (input.windowInfo?.(p.hwnd)?.scale || 1);
  return stirred(was, now, bounds, { except: p.hit, area: input.area?.(input.foreground()), room }) <= DOTS;
}

/**
 * Does the last press another way when nothing came of it.
 * @param since how many steps have been begun after it that did nothing themselves  @param opens see harmless()
 * @param here whether it is certain that no page is on its way
 * @returns true when it was done again
 */
async function again(bob, batch, { since = 0, opens = true, here = false } = {}) {
  const { pressed: p, uia, input } = bob, { signal } = batch;
  if (!p?.look || p.tries >= MOST || Date.now() - p.at > OLD_MS || p.moves === undefined || batch.moves - p.moves !== since || !harmless(p, opens) || signal.aborted) return false;
  if ((input.lastUserAt || 0) > p.at || !(await nothingCame(bob, p))) return false;
  if (!here && (await bob.coming?.(batch))) return false;
  const { hit, spot } = p, there = await uia.lookAt?.(spot.x, spot.y, hit);
  if (!there?.mine || signal.aborted) return false; // it has gone, so something did come of it
  if (LISTED.has(hit.type) && p.tries) return false;
  if (await bob.yieldToUser(signal).catch(() => true)) return false;
  const name = short(hit.name, 40), look = dated(bob.screen.look());
  Object.assign(p, { tries: p.tries + 1, at: Date.now(), look });
  // The page may answer the first click at this very moment, and then something else lies there.
  const sure = () => stillThere(bob, hit, spot, hit.by);
  const click = (more) => input.click(spot.x, spot.y, { ...more, signal, sure }).then(() => true, (e) => {
    if (e.moved) return false;
    throw e;
  });
  let how = 'clicked it again';
  if (LISTED.has(hit.type)) {
    how = 'opened it with two clicks';
    if (!(await click({ count: 2 }))) return false;
  } else if (p.way === 'mouse' && p.tries > 1) {
    how = 'pressed it without the mouse';
    if (!(await uia.act?.(p.hwnd, hit, 'press'))) return false;
    input.mark?.();
  } else if (!(await click())) return false;
  if (signal.aborted) throw new Aborted();
  uia.seen = null;
  batch.touched = true;
  batch.settled = false;
  batch.notes.push(`Nothing came of pressing “${name}” at first, so I ${how}.`);
  return true;
}

module.exports = { again, stirred, harmless };
