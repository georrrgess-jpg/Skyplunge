'use strict';
// What Bob clears out of the way by himself when a step fails: boxes that anyone
// would wave off, by the button that turns them down. Never more than that. It has
// to be certain: the refusing button, the button beside it that shows what kind of
// box it is, and where those two are not enough, words that settle it.
// Anything else is for the model.
const { plain } = require('./outline');
const { hitIt } = require('./aim');
const { isBrowser } = require('./apps');

const MOST = 6; // boxes in one job; more than that is not a detour but the way
const LIST_MS = 700; // what a step that failed waits for the list of what is there
const NEW_MS = 2200; // and for a box that has only just come up: many programs need a second before they can say what is in it, and the model takes longer

const OFFERS = [
  {
    // "Accept all" and "Reject all" are in Google Docs as well, for the suggestions in a text. So the word cookie has to be there.
    what: 'the cookie box',
    no: /^(?:(?:reject|decline|refuse|deny)(?: all| optional| non essential| additional| unnecessary)?(?: cookies)?|(?:use |allow |accept )?(?:only )?(?:strictly )?(?:necessary|essential|required)(?: cookies)?(?: only)?|continue without (?:accepting|agreeing|consent)|(?:alle )?ablehnen|alles ablehnen|nur (?:notwendige|erforderliche|essenzielle)(?: cookies)?|(?:tout )?refuser(?: tout)?|continuer sans accepter|rechazar(?: tod[oa]s?)?|rifiuta(?: tutt[oi])?|continua senza accettare|alles (?:weigeren|afwijzen)|(?:rejeitar|recusar)(?: tud[oa]| tod[oa]s)?)$/,
    beside: /^(?:yes )?(?:(?:i )?(?:accept|agree|allow|consent|understand)|ok$|got it|(?:alle[sn]? )?(?:akzeptieren|zulassen|annehmen|accepteren|toestaan)|(?:tout )?accepter|aceptar|accetta|aceitar)/,
    words: ['cookie', 'cookies', 'Cookies', 'Before you continue', 'value your privacy'],
    asked: /\bcookies?\b|\bprivacy\b|\bconsent\b/i,
    browser: true,
  },
  {
    what: 'the offer to sign in',
    no: /^(?:stay signed out|no thanks|not now|maybe later|skip(?: for now)?|(?:continue|use) without (?:an account|signin|signing in|signup)|nicht jetzt|spater|plus tard|pas maintenant|ahora no|mas tarde|non ora|niet nu|agora nao)$/,
    beside: /^(?:signin|signup|log ?in|create (?:an )?account|continue as .+|turn on sync|continue with (?:google|apple|microsoft|facebook|email)|anmelden|registrieren|se connecter|sidentifier|s identifier|iniciar sesion|accedi|inloggen|aanmelden|entrar)(?: |$)/,
    asked: /\b(?:sign|log)(?:ing|ged)?[ -]?(?:in|up|on)\b|\blogin\b|\baccount\b|\bsync\b/i,
  },
  {
    what: 'the update notice',
    no: /^(?:later|remind me later|not now|maybe later|update later|skip this version|no thanks)$/,
    beside: /^(?:update(?: now)?|upgrade(?: now)?|install(?: now| update)?|restart (?:now|to update)|download (?:update|now))$/,
    asked: /\b(?:updat|upgrad|instal|restart|version)/i,
  },
  {
    what: 'the question about notifications',
    no: /^(?:block|dont allow|not now|no thanks|never|maybe later|later)$/,
    beside: /^(?:allow|enable|turn on)\b/,
    words: ['Show notifications', 'send you notifications', 'send notifications', 'turn on notifications', 'enable notifications', 'allow notifications'], // not a question about the camera or where one is
    asked: /\bnotif/i,
  },
  {
    what: 'the newsletter box',
    no: /^(?:no thanks|no thank you|maybe later|not now)$/,
    beside: /^(?:subscribe(?: now)?|sign me up|join(?: now| the list)?|get my .+|get \d+ ?%? off|yes please)$/,
    asked: /\bnewsletter|\bsubscri|\bdiscount|\bcoupon|\bmailing list/i,
  },
  {
    what: 'the request for a rating',
    no: /^(?:no thanks|not now|maybe later|remind me later|later|dont ask again)$/,
    beside: /^(?:rate(?: now| us| it| this app)?|leave a review|give feedback|take (?:the )?survey|start survey)$/,
    asked: /\brat(?:e|ing)\b|\breview|\bsurvey|\bfeedback/i,
  },
  ...require('./steps/offers'),
];

/**
 * What may be the box that is in the way, each with the one thing to press that waves it off.
 * @param items of an outline  @param wish what the user is after: whoever asks about cookies wants to deal with them
 * @returns [{ offer, item }]; one with `words` only counts once those have been seen
 */
function inTheWay(items, wish = '', { browser = true } = {}) {
  const named = items.filter((r) => r.name && !r.password).map((item) => ({ item, name: plain(item.name) }));
  return OFFERS.flatMap((offer) => {
    if ((offer.browser && !browser) || offer.asked.test(wish)) return [];
    const no = named.filter((r) => offer.no.test(r.name));
    if (no.length !== 1) return []; // none, or it is not clear which
    return named.some((r) => r !== no[0] && offer.beside.test(r.name)) ? [{ offer, item: no[0].item }] : [];
  });
}

/**
 * Waves off a box that is in the way, with the same checks as any other click.
 * @param came whether it has come to the front by itself, just now  @returns true when one was there and has been dealt with
 */
async function clearTheWay(bob, batch, { came = false } = {}) {
  const { uia, input, settings } = bob, { signal } = batch;
  if (settings.get('approval') === 'always' || (bob.cleared || 0) >= MOST) return false;
  const hwnd = input.foreground();
  const list = await uia.outline?.(hwnd, { patience: came ? NEW_MS : LIST_MS });
  let found = null;
  for (const one of list?.items ? inTheWay(list.items, bob.wish, { browser: isBrowser(bob.front() || {}) }) : []) {
    if (!found && (!one.offer.fits || one.offer.fits(list, bob.wish, input.foregroundTitle())) && (!one.offer.words || (await uia.sees(hwnd, one.offer.words)))) found = one;
  }
  if (!found || signal.aborted) return false;
  const waited = await bob.yieldToUser(signal).catch(() => true);
  if (waited || String(input.foreground()) !== String(hwnd)) return false; // they were at it themselves, so things may have changed
  bob.emit('state', 'acting', `Closing ${found.offer.what}`);
  const { granted } = bob; // a yes is for the step that failed, not for this
  bob.granted = false;
  try {
    await hitIt(bob, async () => found.item, 'click', { signal, notes: [] });
  } catch {
    return false;
  } finally {
    bob.granted = granted;
  }
  bob.cleared = (bob.cleared || 0) + 1;
  batch.touched = true;
  batch.settled = false;
  batch.moves = (batch.moves || 0) + 1;
  await bob.settle({ quiet: 150, max: 1500, expectChange: true }, signal);
  batch.notes.push(`Closed ${found.offer.what} with “${found.item.name.slice(0, 40)}”.`);
  return true;
}

module.exports = { inTheWay, clearTheWay, OFFERS };
