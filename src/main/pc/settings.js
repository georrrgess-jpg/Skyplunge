'use strict';
// The switches and pages of the Windows settings, by the words people have for them. A switch is used right on its page:
// the page opens, the switch is found by its name and pressed, and its new state is read before he says anything. Where only the
// user can choose (a wallpaper, a size), the right page opens with one sentence that says what to look for.
// Windows in another language calls its switches something else; then the page stays open and the model finds the switch.
const { sieve } = require('../later');
const TOGGLES = new Set([50000, 50002, 50013, 50031]); // button, check box, radio button and split button, as the switches of Settings say they are

const SWITCH = {
  quiet: { name: 'Do not disturb', page: 'notifications', names: ['Do not disturb', 'Do Not Disturb'], on: 'Do not disturb is on. Nothing pops up until you turn it off.' },
  notify: { name: 'Notifications', page: 'notifications', names: ['Notifications', 'Get notifications from apps and other senders'], many: true },
  saver: { name: 'Energy saver', page: 'powersleep', other: 'batterysaver-settings', names: ['Always use energy saver', 'Energy saver', 'Battery saver', 'Turn on energy saver now', 'Turn on battery saver now'] },
  airplane: { name: 'Airplane mode', page: 'network-airplanemode', names: ['Airplane mode', 'Aeroplane mode', 'Flight mode'], ask: 'Turn on airplane mode? Without the internet I can’t hear you until you turn it off again.' },
  hotspot: { name: 'The mobile hotspot', page: 'network-mobilehotspot', names: ['Mobile hotspot', 'Share my Internet connection with other devices'] },
  sticky: { name: 'Sticky keys', page: 'easeofaccess-keyboard', names: ['Sticky keys', 'Use Sticky Keys', 'Press one key at a time for keyboard shortcuts'], many: true },
  glass: { name: 'Transparency', page: 'personalization-colors', names: ['Transparency effects'] },
  motion: { name: 'Animations', page: 'easeofaccess-visualeffects', other: 'easeofaccess-display', names: ['Animation effects', 'Show animations in Windows'], many: true },
  clips: { name: 'Clipboard history', page: 'clipboard', names: ['Clipboard history'] },
};

const PC = '(?:(?:my|the|this) )?(?:pc|computer|laptop|windows|machine)', MY = '(?:(?:my|the|a|this|some)(?: (?:windows|pc|computer|laptop))? )?', CHANGE = '(?:change|set|choose|pick|adjust|switch|edit|update|get me|give me|i want)';
const one = (...forms) => new RegExp(`^(?:${forms.join('|')})(?: (?:now|for (?:me|now)|again|please|in windows|on (?:my|this|the) (?:pc|computer|laptop)))*$`, 'i');
const flip = (what) => one(`(?:turn|switch|put) (on|off) (?:the |my |windows )?(?:${what})`, `(?:turn|switch) (?:the |my |windows )?(?:${what}) (?:back )?(on|off)`, `(enable|disable|activate|deactivate|start|stop) (?:the |my )?(?:${what})`, `(?:the |my )?(?:${what}) (on|off)`);
const FLIPS = [
  ['quiet', flip("do not disturb|don't disturb|dnd|focus assist|quiet hours")], ['notify', flip('(?:all )?(?:the |my )?(?:windows )?notifications?|notification (?:pop ?ups|banners)')], ['saver', flip('(?:battery|energy|power) (?:saver|saving)(?: mode)?|low power mode')],
  ['airplane', flip('(?:air ?plane|aeroplane|flight|plane) mode')], ['hotspot', flip('(?:mobile |wi-?fi )?hot ?spot')], ['sticky', flip('sticky keys')], ['glass', flip('(?:the )?transparency(?: effects)?|see through (?:windows|taskbar)')],
  ['motion', flip('(?:the )?(?:windows )?animations?(?: effects)?')], ['clips', flip('(?:the )?clipboard history')],
];

// Many programs have display settings, notifications and backgrounds of their own. These have none, so that Windows is meant.
const PLAIN = /^(?:|explorer|winword|excel|notepad|chrome|msedge|firefox|brave|opera|vivaldi|spotify|systemsettings|applicationframehost|calculatorapp)$/i;
const WINDOWS = /\b(?:windows|desktop|pc|computer|laptop)\b/i;
const plain = (t, about) => WINDOWS.test(t) || PLAIN.test(about.front || '');
const ADD = '(?:add|install|set up|connect)';
/** [what, the words for it, its page, what it is called, what he says] */
const PAGES = [
  ['text', one(`make ${MY}(?:text|writing|words|letters|fonts?|print) (?:a (?:bit|little|lot) |much )?(?:bigger|larger|smaller)(?: (?:on|in) (?:my|the|this) (?:screen|windows|pc|computer|laptop)| everywhere| in windows)`, `${CHANGE} ${MY}(?:text|font) size (?:on|in|of) (?:windows|${PC}|(?:my|the) screen)`, 'the (?:text|writing) (?:on|in) (?:my|the|this) (?:screen|windows|pc|computer|laptop) is too (?:small|big)'), 'easeofaccess-display', 'Text size', 'Move the slider to the size you like and press “Apply”.', (t, about) => !about.browser],
  ['pointer', one(`make ${MY}(?:mouse ?)?(?:pointer|cursor|arrow)(?: on (?:my|the) screen)? (?:a (?:bit|little|lot) |much )?(?:bigger|larger|smaller|easier to see)`, `${CHANGE} ${MY}(?:mouse )?(?:pointer|cursor) (?:size|colou?r|style)`, 'my (?:mouse )?(?:pointer|cursor) is too (?:small|big)'), 'easeofaccess-mousepointer', 'Mouse pointer', 'The slider makes it bigger, and you can give it a color there too.'],
  ['turned', one(`(?:rotate|turn|flip) ${MY}(?:screen|display|monitor)(?: (?:around|sideways|upside down|the other way(?: round)?|back|by 90 degrees|90 degrees))?`, `${CHANGE} ${MY}(?:screen|display) (?:orientation|rotation)`, '(?:my|the) screen is (?:sideways|upside down|the wrong way (?:up|round|around))'), 'display', 'Display settings', '“Display orientation” turns the picture; choose “Landscape” to have it the usual way up.'],
  ['pixels', one(`${CHANGE} ${MY}(?:(?:screen|display|monitor)(?:'s)? )?resolution(?: of ${MY}(?:screen|display|monitor))?`), 'display', 'Display settings', '“Display resolution” is a little further down. The one marked “Recommended” is the sharpest.'],
  ['display', one(`(?:open|show me|show|go to|bring up) (?:the |my )?(?:display|screen|monitor) (?:settings|options)`), 'display', 'Display settings', '', plain],
  ['wallpaper', one(`(?:change|set|choose|pick|switch) ${MY}(?:desktop )?(?:wall ?paper|background)(?: (?:picture|image|photo))?(?: (?:of|on|for) ${MY}(?:desktop|screen|pc|computer|laptop))?`, 'i want a (?:new|different) (?:wall ?paper|(?:desktop )?background)'), 'personalization-background', 'Background settings', 'Pick one of the pictures, or press “Browse photos” for one of yours.', (t, about) => plain(t, about) && (/wall ?paper/i.test(t) || WINDOWS.test(t) || /^(?:|explorer)$/i.test(about.front || ''))],
  ['lock', one(`(?:change|set|choose|pick) ${MY}lock ?screen(?: (?:picture|image|background|photo|wallpaper))?`), 'lockscreen', 'Lock screen settings', 'Choose “Picture” to take one of your own.'],
  ['startup', one(`(?:which|what) (?:programs|apps|things) (?:start|open|launch|run|load)(?: up)?(?: by themselves| automatically)? (?:with windows|(?:when|as) (?:i start|i turn on|i boot|windows starts|the (?:pc|computer) starts)(?: ${PC})?|at start ?up|on start ?up)`, `(?:stop|keep|prevent) (?:programs|apps|things|everything|them) (?:from )?(?:starting|opening|launching|running)(?: up)?(?: by themselves| automatically)? (?:with windows|(?:when|as) (?:i (?:start|turn on|boot)(?: up)?|windows starts)(?: ${PC})?|at start ?up|on start ?up)`, `(?:turn off|disable|manage|change|show me|show|open) (?:the |my )?start ?up (?:apps|programs)`, 'too many (?:programs|apps) (?:start|open) (?:with windows|at start ?up)',
    `(?:(?:don'?t|do not|never) (?:let |have )?(?:(?:open|start|launch|run|auto ?start) .{2,30}?|.{2,30}? (?:open|start|launch|run))(?: up)?|(?:stop|keep|prevent) .{2,30}? (?:from )?(?:starting|opening|launching|running)(?: up)?)(?: by itself| automatically)? (?:with windows|(?:when|as) (?:i (?:start|turn on|boot)(?: up)?|windows starts)(?: ${PC})?|(?:at|on) start ?up)`), 'startupapps', 'Startup apps', 'What is switched on here starts with Windows. Switch off what you don’t need.'],
  ['password', one(`${CHANGE} ${MY}(?:windows |login |log ?in |sign ?in |pc |computer |laptop )*(?:password|pin|passcode)(?: (?:of|for|on) ${PC})?`, 'set up (?:a )?(?:fingerprint|face (?:login|unlock|recognition)|windows hello)'), 'signinoptions', 'Sign-in options', 'Choose what you want to change. Windows asks for the old one first, and I leave typing those to you.', (t) => /\b(?:windows|pc|computer|laptop|log ?in|sign ?in|pin|hello)\b/i.test(t)],
  ['zone', one(`${CHANGE} ${MY}time ?zone(?: to .{3,30})?`, `(?:my|the) (?:clock|time)(?: on ${PC})? is wrong`, `(?:the )?(?:clock|time) (?:on|of) ${PC} is wrong`), 'dateandtime', 'Date and time', 'Choose your time zone there, or press “Sync now” when only the clock is off.'],
  ['language', one(`${CHANGE} ${MY}keyboard (?:language|layout)(?: to .{3,20})?`, `add (?:a|another) keyboard(?: language| layout)?`, `${CHANGE} (?:the )?(?:windows|system|display) language(?: to .{3,20})?`), 'regionlanguage', 'Language and region', 'Add a language there. The Windows key with the space bar switches between the keyboards you have.'],
  ['printer', one(`${ADD} (?:a|my|the|another|this)(?: new)? printer`, "(?:why )?(?:can't|won't) (?:windows|my (?:pc|computer|laptop)) find my printer"), 'printers', 'Printers and scanners', 'Press “Add device”. Your printer has to be on and in the same Wi-Fi.'],
  ['pair', one(`(?:pair|add) (?:a |another |my |some )?(?:new )?(?:bluetooth )?(?:device|headphones|headset|earbuds|speakers?|mouse|keyboard|controller)`, `${ADD} (?:a |another )?(?:new )?bluetooth (?:device|headphones|headset|earbuds|speaker|mouse|keyboard|controller)`), 'bluetooth', 'Bluetooth settings', 'Press “Add device”, choose “Bluetooth”, and hold the button on the other one until its light blinks.'],
  ['key', one("(?:show(?: me)?|what(?:'s| is)|find|tell me|see) (?:the |my |our )?(?:wi-?\\s?fi|wireless|network)(?:'s)? (?:password|key|code)", "what(?:'s| is) the password (?:of|for) (?:the|my|our) (?:wi-?\\s?fi|network)"), 'network-wifi', 'Wi-Fi settings', 'Choose the properties of your network, then “View” next to “Wi-Fi security key”. I leave passwords to you.'],
  ['temp', one(`(?:delete|remove|clear|clean(?: up)?|get rid of) (?:the |my |all (?:the |my )?)?(?:temp|temporary|junk)(?: windows)? files`), 'storagesense', 'Storage settings', 'Choose “Temporary files”, tick what may go, and press “Remove files”.'],
  ['apps', one('(?:show me|show|open|list) (?:all )?(?:my |the )?(?:installed )?(?:programs|apps) (?:i have|that are installed|installed)(?: on (?:my|this) (?:pc|computer|laptop))?', '(?:which|what) (?:programs|apps) (?:do i have|are)(?: installed)(?: on (?:my|this) (?:pc|computer|laptop))?'), 'appsfeatures', 'Installed apps', 'They are all listed there.'],
];
const BROWSER = { chrome: 'Google Chrome', 'google chrome': 'Google Chrome', firefox: 'Firefox', edge: 'Microsoft Edge', 'microsoft edge': 'Microsoft Edge', brave: 'Brave', opera: 'Opera Stable', vivaldi: 'Vivaldi' };
const DEFAULT = one(`(?:make|set|use) (${Object.keys(BROWSER).join('|')}) (?:as |to be |to )?(?:my |the )?(?:default|standard|main|normal)(?: (?:web )?browser)?`, `(?:change|set) (?:my |the )?default browser to (${Object.keys(BROWSER).join('|')})`);

const UPDATES = one(`(?:check|look|search) for (?:(?:windows|system|new|any|pc) )*updates?(?: for (?:windows|${PC}))?`, `(?:is|are) (?:${PC}|everything) up ?to ?date`, `(?:are there|do i have|have i got) (?:any )?(?:windows |system )updates?`, `(?:update|upgrade) (?:${PC})`);
const VIRUS = one(`(?:check|scan)(?: ${PC})? for (?:viruses|a virus|malware|spyware|anything bad)`, `(?:do|run|start) (?:a |an )?(?:virus|malware|antivirus|security) (?:scan|check)`, `(?:do i have|have i got|is there) (?:a virus|any viruses|malware)(?: on ${PC})?`, `scan ${PC}`);
const VPN = one(`(connect|disconnect)(?: me)?(?: ${PC})? (?:to |from )?(?:my |the |a |our )?(?:work )?vpn`, `(?:turn|switch) (on|off) (?:my |the )?vpn`, `(?:turn|switch) (?:my |the )?vpn (on|off)`);

const flipping = sieve(FLIPS.map(([, form]) => form)), paging = sieve(PAGES.map(([, form]) => form));
/** @param about { browser: whether one is in front, front: the program in front, as "chrome" }: what is said may be about that  @returns { act, … } or null */
function meant(t, about = {}) {
  const { browser = false } = about;
  for (const [at, m] of flipping(t)) {
    const [key] = FLIPS[at];
    if (!(['notify', 'motion', 'glass'].includes(key) && (!plain(t, about) || (browser && !WINDOWS.test(t))))) return { act: 'flip', key, on: /^(?:on|enable|activate|start)$/i.test(m.slice(1).find(Boolean)) };
  }
  let m = UPDATES.exec(t);
  if (m && !(browser && !/windows|computer|pc|laptop|system/i.test(t))) return { act: 'updates', asked: /^(?:is|are|do|have)\b/i.test(t) };
  if (VIRUS.test(t)) return { act: 'virus' };
  if ((m = VPN.exec(t))) return { act: 'vpn', on: /^(?:connect|on)$/i.test(m.slice(1).find(Boolean)) };
  if ((m = DEFAULT.exec(t))) return { act: 'standard', browser: BROWSER[(m[1] || m[2]).toLowerCase()] };
  for (const [at] of paging(t)) {
    const [what, , page, name, say, sure] = PAGES[at];
    if (!sure || sure(t, about)) return { act: 'settings', what, page, name, say };
  }
  return null;
}

const HOST = /^(?:systemsettings|applicationframehost)$/i, nap = (ms) => new Promise((r) => setTimeout(r, ms));
/** Works the window of Settings from the inside, without the mouse. */
class Settings {
  /** @param open (name, cmd) opens it  @param input, uia as everywhere  @param wait how long a page may take */
  constructor({ open, input, uia, wait = 5000 }) {
    Object.assign(this, { open, input, uia, wait });
  }
  window(exe = HOST) {
    return (this.input?.listWindows?.() || []).find((w) => exe.test(w.exe || '') && w.front) || null;
  }
  /** @returns { id, mine }: `mine` when it was not open before, so that it may be closed again; or null */
  async page(page, name = 'Settings', exe = HOST) {
    const was = new Set((this.input?.listWindows?.() || []).filter((w) => exe.test(w.exe || '')).map((w) => w.id));
    if (!(await this.open(name, ['explorer.exe', /^[a-z]+:/.test(page) ? page : `ms-settings:${page}`]))) return null;
    for (const end = Date.now() + this.wait; ; await nap(100)) {
      const w = this.window(exe);
      if (w) return { id: w.id, mine: !was.has(w.id) };
      if (Date.now() > end) return { id: 0, mine: false };
    }
  }
  /** The first of these names that is there. @param fits what else must be true of it  @returns the item, or null once the time is up */
  async item(id, names, fits = () => true, ms = this.wait) {
    if (!id || !this.uia?.find) return null;
    for (const end = Date.now() + ms; ; await nap(120)) {
      const it = await this.uia.find(id, names, { exact: true, types: TOGGLES }).catch(() => null);
      if (it && !it.many && fits(it)) return it;
      if (Date.now() > end) return null;
    }
  }
  /**
   * Puts a switch the way it is wanted, and looks again.
   * @returns { was, now }, or { open: true } when its page is there but the switch is not, or null
   */
  async flip(key, on) {
    const s = SWITCH[key], isSwitch = (it) => typeof it.on === 'boolean';
    let w = await this.page(s.page, `${s.name} settings`), it = w && (await this.item(w.id, s.names, isSwitch, s.other ? 2000 : this.wait));
    if (w && !it && s.other) (w = { ...(await this.page(s.other, `${s.name} settings`)), mine: w.mine }), (it = await this.item(w.id, s.names, isSwitch));
    if (!w) return null;
    if (!it) return { open: true };
    const was = it.on, done = () => (w.mine && this.input.closeWindow?.(w.id), { was, now: on });
    if (was === on) return done();
    const r = await this.uia.pressIn(w.id, it).catch(() => null);
    if (!r?.quiet) return { open: true };
    return (await this.item(w.id, s.names, (x) => x.on === on, 3000)) ? done() : { open: true };
  }
  /** Presses one button and waits for what shows that it worked. @returns whether it did */
  async press(id, names, then, ms = 8000) {
    const it = await this.item(id, names, () => true, 3000);
    if (!it || !(await this.uia.pressIn(id, it).catch(() => null))?.quiet) return false;
    return this.sees(id, then, ms);
  }
  async sees(id, names, ms = this.wait) {
    for (const end = Date.now() + ms; ; await nap(250)) {
      for (const n of names) if (await this.uia.sees?.(id, [n]).catch(() => false)) return n;
      if (Date.now() > end) return '';
    }
  }
}

module.exports = { meant, Settings, SWITCH, HOST };
