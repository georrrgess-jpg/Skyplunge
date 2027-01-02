'use strict';
// The small wishes at the keyboard that need no thought: "type my address here", "copy the address of this page", "which windows
// are open", "force quit Chrome". Whole sentences only: what has more to it goes on to the others.
const { sieve } = require('../later');

const one = (...forms) => new RegExp(`^(?:${forms.join('|')})(?: (?:now|here|for me|please|again))*$`, 'i');
const PLACE = "(?: (?:in|into|in here|here|there|for me|(?:in|into|to|on) (?:here|there|this|this (?:box|field|form|page)|the (?:box|field|form))|where (?:the|my) cursor is|at the cursor))*";
const WRITE = '(?:type(?: out| in)?|write(?: down| in)?|enter|insert|put(?: in| down)?|fill in|fill out|add|paste)';

// What is known about them, as ../paperwork/labels.js and ../memory/facts.js call it.
const OWN = [
  ['address', '(?:home |postal |mailing |full )?address', ['address']], ['email', 'e-?mail(?: address)?', ['email', 'email address']], ['phone', '(?:phone|mobile|cell|telephone)(?: ?phone)?(?: number)?|number', ['phone number']],
  ['name', '(?:full )?name', ['name']], ['firstName', 'first name', ['first name']], ['lastName', '(?:last name|surname|family name)', ['last name']], ['birthday', '(?:birthday|birth ?date|date of birth)', ['birthday']],
  ['postalCode', '(?:zip(?: code)?|post ?code|postal code)', ['zip code', 'postcode', 'postal code']], ['city', '(?:city|town)', ['city', 'town']],
].map(([key, said, facts]) => ({ key, facts, form: one(`${WRITE} my (?:${said})${PLACE}`, `put my (?:${said}) (?:in|down)${PLACE}`) }));
const DAYS = one(`${WRITE} (today|tomorrow|yesterday)'s date${PLACE}`, `${WRITE} (?:the|today's|the current) (date)(?: (?:of today|today))?${PLACE}`);
const HOUR = one(`${WRITE} (?:the )?(?:current )?time${PLACE}`);
// Written as numbers, since editors without the font for them show nothing. The arrow and the signs are in every font.
const SIGNS = [
  [/smil(?:e|ey)(?: face)?|happy face/, '\u{1F642}'], [/(?:red )?heart/, '\u2764\uFE0F'], [/thumbs? up/, '\u{1F44D}'], [/laugh(?:ing)?(?: face)?/, '\u{1F602}'], [/wink(?:ing|y)?(?: face)?/, '\u{1F609}'], [/sad(?: face)?|frown(?:y)?(?: face)?/, '\u{1F641}'],
  [/check ?mark|tick(?: mark)?/, '\u2713'], [/cross(?: mark)?/, '\u2717'], [/bullet(?: ?point)?/, '\u2022'], [/degrees?/, '\u00B0'], [/euro/, '\u20AC'], [/pound/, '\u00A3'], [/yen/, '\u00A5'], [/copyright/, '\u00A9'], [/trade ?mark/, '\u2122'], [/registered(?: trade ?mark)?/, '\u00AE'],
  [/em ?dash|long dash/, '\u2014'], [/en ?dash/, '\u2013'], [/(?:right )?arrow(?: to the right)?/, '\u2192'], [/left arrow|arrow to the left/, '\u2190'], [/plus[ -]minus/, '\u00B1'], [/multiplication|times/, '\u00D7'], [/division/, '\u00F7'], [/infinity/, '\u221E'], [/section|paragraph/, '\u00A7'], [/square root/, '\u221A'], [/pi/, '\u03C0'],
].map(([r, sign]) => [new RegExp(`^(?:${r.source})$`, 'i'), sign]);
const SIGN = one(`${WRITE} (?:an? |the )(.{2,28}?)(?: (?:emoji|sign|symbol|character|icon))?${PLACE}`);

const APP = "([a-z0-9][\\w .+&'-]{1,28}?)";
const FORMS = [
  ['isOpen', one(`is (?:my |the )?${APP} (?:still |already |currently )?(?:open|running)(?: somewhere| anywhere| right now| at the moment| on (?:my|the|this) (?:pc|computer|laptop))?`, `(?:do i|have i) (?:still )?(?:have|got) (?:my |the )?${APP} (?:still )?(?:open|running)`), (who) => ({ who })],
  ['clipIs', one("(?:what(?:'s| is| do i have)|show me what(?:'s| is)|read(?: me)? what(?:'s| is)) (?:on|in) (?:my|the) clipboard", 'what (?:did i|have i) (?:just |last )?cop(?:y|ied)(?: last)?', 'read (?:me )?(?:my|the) clipboard')],
  ['clipClear', one('(?:clear|empty|wipe|delete) (?:my |the )?clipboard')],
  ['clipOld', one('paste (?:the )?(?:thing|text|one|picture|stuff|what) (?:that )?i (?:had )?copied (?:before(?: that| this)?|earlier|previously)', '(?:show me|open) (?:the |my )?(?:last )?(?:things|stuff|texts) (?:that )?i(?:\'ve| have)?(?: last)? copied', 'paste (?:the|an) (?:older|earlier|previous) (?:copy|one|thing)')],
  ['pageUrl', one("(?:copy|get|give me|grab) (?:the |this )?(?:page(?:'s)? |web ?site(?:'s)? |site(?:'s)? )?(?:url|link|web address|address)(?: (?:of|to|for|from) (?:this|the|that)(?: (?:web ?)?(?:page|site|tab|website|article|video))?)?", 'copy (?:this|the) (?:page|site|tab)\'?s? (?:link|address|url)'), { web: true }],
  ['tabCount', one('how many tabs (?:do i have(?: open)?|have i got(?: open)?|are(?: there)?(?: open)?)'), { web: true }],
  ['stopPage', one('stop (?:loading|the page|this page|the page from loading|loading (?:this|the) page)'), { web: true }],
  ['history', one('(?:clear|delete|erase|remove|wipe) (?:my |the |all my )?(?:browsing |browser |chrome |edge |firefox |search |web )?(?:history|cookies(?: and cache)?|cache|browsing data)'), { web: true }],
  ['closeTabs', one('close (?:all (?:of )?(?:the |my |these )?|every |all the )(?:open )?tabs?'), { web: true }],
  ['windows', one("(?:which|what) (?:windows|programs|apps|things) (?:are|do i have|have i got) (?:currently )?(?:open|running)", "what(?:'s| is| do i have) (?:currently )?open(?: on (?:my|the|this) (?:pc|computer|screen|desktop|laptop))?", '(?:list|show me) (?:all )?(?:my |the )?open (?:windows|programs|apps)')],
  ['kill', one(`(?:force|make) ${APP} (?:to )?(?:quit|close|stop)`, `force[- ]?(?:quit|close|stop) ${APP}`, `kill (?!(?:it|this|that|the (?:sound|audio|noise|music|lights?|mood))$)${APP}`, `end (?:the )?task (?:on|of|for) ${APP}`, `end task ${APP}`), (m) => (/^(?:this|that|it|the)(?: (?:program|app|window|thing|task))$|^(?:this|it|that)$/i.test(m) ? { who: '' } : { who: m })],
  ['mail', one('(?:open|show|show me|go to|bring up|check|launch) (?:up )?my (?:e-?mails?|inbox|mail|mailbox)', 'take me to my (?:e-?mail|inbox|mail)')],
  ['saveAs', one('save (?:this |it |the (?:file|document) )?as(?: (?:something|a (?:new|different) (?:file|name)|another file))?(?:\\.\\.\\.)?', 'save (?:a copy|it under (?:a |another |a different )(?:new )?name)')],
  ['saveClose', one('save (?:this|it|the (?:file|document)|everything)?(?: first)?,? ?(?:and|then|and then) (?:close|quit|exit)(?: (?:it|this|the (?:window|file|document|program)|word|excel))?')],
  ['join', one("(?:join|open|start|go to|get me into|take me to) (?:my |the )?(?:next |current )?(?:meeting|call|video call|zoom|teams call|teams meeting|zoom call|zoom meeting|google meet|stand ?up)")],
  // Those that leave the screen are gone: they do not go on in the corner by the clock as Discord does.
  ['notOpen', one('(?:close|quit|exit|shut(?: down)?|turn off) (?:the |my )?(calculator|notepad|word|excel|power ?point|paint|word ?pad|chrome|edge|firefox|snipping tool|task manager|control panel)(?: (?:app|window|program))?'), (m) => ({ who: m.replace(/^power point$/i, 'powerpoint') })],
  // Said in so many words, so what is not saved may go.
  ['discard', one("(?:close|quit|exit|shut) (?:this|it|that|the (?:window|file|document|program))?,? ?(?:without saving|and (?:don'?t|do not) save(?: (?:it|this|anything|the changes))?|and (?:discard|throw away|lose) (?:the |my )?changes)(?: it| anything)?", "(?:don'?t|do not) save,? (?:just |and )(?:close|quit)(?: (?:it|this))?")],
  ['selectAll', one("(?:select|mark|highlight) (?:all(?: of)? (?:the |my |these )?(?:files|things|items|pictures|photos|documents)?|every(?:thing| file| item))(?: (?:here|in here|in (?:this|the) folder))?"), { folder: true }],
  ['closeDesktop', one('(?:close|remove|delete|get rid of) (?:this|the|that) (?:virtual )?desktop')],
  ['shotTo', one('(?:take|grab|make|get) a screen ?shot,? (?:and |then )*(?:save|put|store|keep|drop) (?:it|that) (?:to|on|onto|in|into) (?:my |the )?(desktop|documents|downloads)(?: folder)?'), (m) => ({ to: m.toLowerCase() })],
  ['lastShot', one("(?:show me|open|find|where(?:'s| is)) (?:my |the )?(?:last|latest|newest|most recent) screen ?shot(?: i took)?", 'open the screen ?shot(?: (?:i|you) just took)')],
];

const owning = sieve(OWN.map((o) => o.form)), fitting = sieve(FORMS.map(([, form]) => form));
/** @param t the sentence without its wrapping  @param about { browser, folder: whether one is in front }  @returns { act, … } or null */
function understand(t, { browser = false, folder = false } = {}) {
  if (!t || t.length > 110) return null;
  const mine = owning(t).next().value, own = mine && OWN[mine[0]];
  if (own) return { act: 'own', key: own.key, facts: own.facts, said: own.key === 'postalCode' ? 'postcode' : own.facts[0] };
  let m = DAYS.exec(t);
  if (m) return { act: 'write', what: 'date', day: { tomorrow: 1, yesterday: -1 }[(m[1] || '').toLowerCase()] || 0 };
  if (HOUR.test(t)) return { act: 'write', what: 'time' };
  if ((m = SIGN.exec(t))) {
    const sign = SIGNS.find(([r]) => r.test(m[1]))?.[1];
    if (sign) return { act: 'write', what: sign, name: m[1].toLowerCase() };
  }
  for (const [at, m] of fitting(t)) {
    const [act, , more] = FORMS[at];
    if ((more?.web && !browser) || (more?.folder && !folder)) continue;
    const r = typeof more === 'function' ? more(m.slice(1).find(Boolean) || '') : {};
    if (r) return { act, ...r };
  }
  return null;
}

module.exports = { understand };
