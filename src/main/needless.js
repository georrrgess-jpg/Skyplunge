'use strict';
// A click that would change nothing, or undo what the one before it did: the tab that is open already, a menu that is open
// and would close, a box right before `set` fills it in, the same button once more although it worked. It is left out, and the
// model is told so in the report, which costs no request. Whoever asks for it again in the next reply gets it.
const { holds, isCloser, pick, plain, short } = require('./outline');
const { named, dares, WAVES } = require('./agree');

const BUTTON = 50000, CHECK = 50002, LIST = 50003, EDIT = 50004, MENU = 50011, RADIO = 50013, NUMBER = 50016, TAB = 50019, SPLIT = 50031;
const OPENS = new Set([BUTTON, LIST, MENU, SPLIT]);
const AGAIN_MS = 15e3, DOTS = 40;
const REPEAT = /\b(?:twice|thrice|times|again|once more|\d+ ?x|double|each|every|all|both)\b/i; // they want it more than once
const TICKS = /\b(?:tick|check|enable|turn on|switch on|select|agree|accept)\b/i, UNTICKS = /\b(?:un\w+|disable|turn off|switch off|deselect|clear|toggle|remove)\b/i;
// What brings something up that the same button would put away again, and what goes out: neither is pressed twice in a row.
const SHOWS = /\b(?:open|show|view|see|details?|filters?|settings|preferences|options|properties|menu|search|edit|help|info(?:rmation)?|about|preview|profile|account|notifications|history|advanced|customi[sz]e|configure|tools|expand|comments?|share|einstellungen|optionen|anzeigen|afficher|mostrar|mostra|filter)\b/;
const GOES_OUT = /\b(?:place (?:\w+ )?order|order now|pay|buy|purchase|submit|send|book|subscribe|register|sign up|publish|post|bestellen|senden|absenden|acheter|envoyer|comprar|enviar|paga|invia)\b/;
const WANTS_GONE = /\b(?:clos|dismiss|hid|get rid|remov|clear|away|wegg?|cookie|banner|pop ?up|\bad\b|notif|bubble|message|box)/i;

const same = (a, b) => a.type === b.type && a.name === b.name && Math.abs(a.x - b.x) <= 6 && Math.abs(a.y - b.y) <= 6;

// A popup can replace its launcher at the very same coordinates. A point
// alone has no layer information, so only use identities Windows supplied.
function changedTarget(bob, p, hit) {
  const hwnd = bob.workWindow?.() || bob.input.foreground?.();
  if (p.hwnd && hwnd && String(p.hwnd) !== String(hwnd)) return true;
  const a = p.hit;
  if (a.origin && hit.layer || a.layer && hit.origin) return true;
  return ['layer', 'automationId', 'url', 'rowLabel', 'rowKey'].some((key) => a[key] && hit[key] && a[key] !== hit[key]);
}

/** The words of a click that is only to bring a window to the front, which the keyboard does not need when it is there. */
const BARE = new Set([50030, 50032, 50033, 50037]); // the page, the window itself, a bare part of it and its title
const FOCUS = /\b(?:to focus|focus (?:it|on|the)|to activate|activate|bring (?:it )?to (?:the )?front)\b/i;
const focuses = ({ input }, label, under) => FOCUS.test(label || '') && BARE.has(under.type) && (!input.windowAt || !input.windowAt(under.x, under.y) || String(input.windowAt(under.x, under.y)) === String(input.foreground()));

/** The line after this one, as far as it is there. */
const upcoming = (batch) => (batch?.upcoming?.() || '').trim();

/** What the latest list says about a thing, as the point it is at does not tell its state. */
function stateOf({ uia, input }, hit) {
  const list = uia.seen;
  if (!list || String(list.hwnd) !== String(input.foreground?.()) || list.at <= Math.max(input.injectedAt || 0, input.lastUserAt || 0)) return hit;
  const r = list.spots?.find((s) => s.type === hit.type && s.name === hit.name && (!hit.layer || s.layer === hit.layer) &&
    (!hit.origin || !s.layer) && (!hit.automationId || hit.automationId === s.automationId) && holds(s, hit) && holds(hit, s));
  return r ? { ...hit, open: r.open === 1, on: [0, 1].includes(r.toggle) ? r.toggle === 1 : r.type === TAB || r.type === RADIO ? !!r.selected : hit.on, front: r.front } : hit;
}

/** Whether something can be seen of the last press. */
async function cameOf(bob, p) {
  const { input } = bob, before = await p.look, bounds = bob.batch?.shot?.bounds;
  if (input.foregroundTitle() !== p.title || input.listWindows().length !== p.windows) return true;
  if (!before?.seen || !bounds || !bob.screen?.look) return false;
  const { stirred } = require('./again'); // that one needs aim.js, which needs this
  const now = await Promise.resolve(bob.screen.look()).catch(() => null);
  return !!now && now.length === before.seen.length && stirred(before.seen, now, bounds, { except: p.hit }) > DOTS;
}

/**
 * @param hit what would be clicked  @param label what the model called it  @param named it was pressed by name, so it is certainly this one
 * @returns what to tell the model when the click is left out, or ''
 */
async function needless(bob, hit, label, batch, { named: byName = false } = {}) {
  if (!batch || batch.going || !hit?.type) return '';
  if (focuses(bob, label, hit)) return 'That window is in front already and takes the keyboard, so it was not clicked.';
  const it = stateOf(bob, hit), name = short(hit.name || label || '', 40), wish = bob.wish || '', say = plain(label || '');
  const key = JSON.stringify([bob.input.foreground?.()?.toString(), hit.layer, hit.automationId, hit.rowLabel, hit.rowKey, hit.type, hit.name, Math.round(hit.x), Math.round(hit.y)]);
  const leave = (why) => {
    if (bob.spared?.key === key && bob.spared.batch !== batch && Date.now() - bob.spared.at < 30e3) return (bob.spared = null), '';
    bob.spared = { key, batch, at: Date.now() };
    return why;
  };
  if (!it.front && it.on && (it.type === TAB || it.type === RADIO)) return leave(`“${name}” is ${it.type === TAB ? 'open' : 'chosen'} already, so it was not clicked.`);
  if (it.type === CHECK && it.on !== undefined && !byName && (it.on ? TICKS.test(say) && !UNTICKS.test(say) : UNTICKS.test(say) && !/\btoggle\b/.test(say))) return leave(`“${name}” is ${it.on ? 'on' : 'off'} already, so it was not clicked.`);
  if (OPENS.has(it.type) && it.open === true && !it.front && !isCloser(hit.name) && !/\b(?:close|collapse|hide)\b/.test(say)) return leave(`“${name}” is open already, so it was not clicked, which would close it.`);

  if (it.type === EDIT || it.type === NUMBER) {
    const next = upcoming(batch), set = /^set\s+(.+?)\s*:/i.exec(next)?.[1];
    if (set && hit.name && named(set, hit.name) === 2) return `A click on “${name}” before \`set\` is not needed, so it was left out.`;
    if (/^(?:type|paste|write)\s/i.test(next)) {
      const now = await bob.uia.focused?.({ value: true });
      if (now?.type === it.type && now.value === '' && holds(now, hit, 8) && holds(hit, now, 8)) return leave(`“${name}” had the cursor already, so it was not clicked.`);
    }
    return '';
  }

  const p = bob.pressed;
  if (p?.tried !== undefined && p.tried === bob.tried - 1 && p.how === 'click' && Date.now() - p.at < AGAIN_MS && same(p.hit, hit) && !REPEAT.test(wish)) {
    const text = plain(hit.name || ''), goes = GOES_OUT.test(text);
    if ((goes || (SHOWS.test(text) && [BUTTON, MENU, SPLIT].includes(hit.type) && !/\bmore\b/.test(text) && !changedTarget(bob, p, hit))) && (await cameOf(bob, p))) return (goes && (bob.heldBack = true)), leave(`“${name}” was pressed a moment ago and something came of it, so it was not pressed again. Look at what is there now.`);
  }

  // Something is waved off that is not in the way of the next step.
  if (!it.front && [BUTTON, MENU].includes(hit.type) && (isCloser(hit.name) || WAVES.test(plain(hit.name || ''))) && !WANTS_GONE.test(wish)) {
    const next = /^(?:press\s+(?!#)|click\s+\d+\s+\d+\s+)(.+)$/i.exec(upcoming(batch))?.[1], list = bob.uia.seen;
    if (next && list?.items && !list.items.some((r) => r.front) && !list.spots.some((r) => r.dialog)) {
      const to = pick(list.items, next.split('|').map((n) => n.trim()), { exact: true })?.item;
      if (to && !same(to, hit) && !dares(next, to.name) && (await bob.uia.lookAt?.(to.x, to.y, to))?.mine) return leave(`“${name}” is not in the way of “${short(to.name, 40)}”, so it was left alone.`);
    }
  }
  return '';
}

module.exports = { needless };
