'use strict';
// What people say to their PC itself: "turn Spotify down", "sound to my headphones", "how much space do I
// have left", "turn the PC off in half an hour". The whole sentence has to be about that, so a sentence that
// only mentions it goes on to the others.
const { sieve } = require('../later');
const { number } = require('../language');
const { meant } = require('./settings');

const orders = (t) => require('../sense/told').orders(t); // late, as the senses ask the phrases as well
const PC = '(?:(?:the|my|this) )?(?:computer|pc|laptop|machine|system|windows)';
const SCREEN = '(?:(?:the|my|this|both|all)(?: of)?(?: the| my)? )?(?:screens?|monitors?|displays?)';
const N = '(\\d{1,3}|[a-z]+(?:[- ][a-z]+)?)';
const one = (...forms) => new RegExp(`^(?:${forms.join('|')})(?: (?:now|for (?:me|now)|again|please))*$`, 'i');

// --- the volume of one program -----------------------------------------------------------------
const NAMES = '((?:the |my |just |only |just the |only the )?[a-z0-9][\\w .+&\'-]{1,28}?)';
const VOLUME = [
  [one(`(?:set|put|turn|change|make|bring)(?: the)?(?: volume (?:of|for|on|in))? ${NAMES}(?:'s)?(?: volume)?(?: down| up)? (?:to|at) ${N}(?: ?%| percent)?(?: volume)?`), (m) => ({ who: m[1], level: number(m[2]) })],
  [one(`(?:turn|bring) down (?:the )?(?:volume|sound) (?:of|for|on|in) ${NAMES}`, `(?:turn|bring) (?:the )?(?:volume|sound) (?:of|for|on|in) ${NAMES} down`, `(?:turn|bring) ${NAMES}(?:'s)?(?: volume| sound)? down(?: a (?:bit|little|touch))?`, `(?:turn|bring) down ${NAMES}(?:'s)?(?: volume| sound)?`, `(?:lower|reduce)(?: the)?(?: volume (?:of|for|on|in))? ${NAMES}(?:'s)?(?: volume)?`, `make ${NAMES} (?:(?:a (?:bit|little)|much) )?(?:quieter|softer)`, `${NAMES} (?:a (?:bit|little)|much) (?:quieter|softer)`), (m) => ({ who: m.slice(1).find(Boolean), by: -20 })],
  [one(`(?:turn|bring) up (?:the )?(?:volume|sound) (?:of|for|on|in) ${NAMES}`, `(?:turn|bring) (?:the )?(?:volume|sound) (?:of|for|on|in) ${NAMES} up`, `turn ${NAMES}(?:'s)?(?: volume| sound)? up(?: a (?:bit|little|touch))?`, `turn up ${NAMES}(?:'s)?(?: volume| sound)?`, `(?:raise|increase)(?: the)?(?: volume (?:of|for|on|in))? ${NAMES}(?:'s)?(?: volume)?`, `make ${NAMES} (?:(?:a (?:bit|little)|much) )?louder`, `${NAMES} (?:a (?:bit|little)|much) louder`), (m) => ({ who: m.slice(1).find(Boolean), by: 20 })],
  [one(`${NAMES}(?:'s)? volume (?:to |at )?${N}(?: ?%| percent)?`), (m) => ({ who: m[1], level: number(m[2]) })],
  [one(`${NAMES} is (?:way |much |a (?:bit|little) |far |still )?too (loud|quiet|low|soft)`), (m) => ({ who: m[1], by: /loud/i.test(m[2]) ? -20 : 20, alone: true })],
  [one(`unmute ${NAMES}`, `(?:turn|switch) (?:the sound|sound) (?:back )?on (?:in|for|of) ${NAMES}`), (m) => ({ who: m[1] || m[2], mute: false })],
  [one(`(?:mute|silence) ${NAMES}`, `(?:turn|switch) (?:the sound|sound) off (?:in|for|of) ${NAMES}`), (m) => ({ who: m[1] || m[2], mute: true })],
];
const LITTLE = / a (?:bit|little|touch)(?= |$)/i;
const BUT = one(`(?:mute|silence) (?:everything|all(?: (?:the )?(?:other )?(?:programs|apps|sounds?))?)(?: but| except| apart from| other than)(?: for)? ${NAMES}`);
// These are the PC as a whole, a tab, or something that has no volume of its own.
const NOT_ONE = /^(?:(?:the |my |this |that )?(?:volume|sound|audio|it|this|that|them|everything|pc|computer|laptop|speakers?|headphones|headset|tabs?|page|site|website|lights?|heat(?:ing)?|brightness|screen|contrast|window|mic|microphone|myself|me|yourself|notifications?|reminders?|alarms?|timers?|font|text|size|temperature|zoom|offer|invitation|call|meeting|conversation|chat|thread|group|channel|\d.*))$|\b(?:tabs?|size|font|text|brightness|width|height|price|widgets?|clock|note|lamp|lights?)\b/i;

const MIC = "(?:(?:the|my|this) )?(?:mic|mike|microphone)";
const TO = '(?:(?:the|my|this) )?(.{2,40}?)', MOUSE = '(?:(?:the|my) )?(?:mouse(?: (?:pointer|cursor))?|(?:mouse )?(?:pointer|cursor))';
const TIME = '(?:(?:at|by) (.{1,20}?)|in (.{2,24}?))';
const POWERS = [['off', `(?:shut ?down|turn off|switch off|power (?:off|down)|shut off) ${PC}|(?:shut|turn|switch|power) ${PC} (?:off|down)|shut ?down`], ['restart', `(?:restart|reboot)(?: ${PC})?`], ['sleep', `(?:put|send) ${PC} (?:to|into|in) sleep|(?:make|let|have) ${PC} (?:go to )?sleep|(?:go to )?sleep`]];

const named = (who) => (NOT_ONE.test(who) || /^(?:the |my )?(?:music|song|video|movie|film|show)$/i.test(who) ? null : { who });
const FORMS = [
  ['unmuteAll', one('(?:unmute|un-mute) (?:everything|all(?: of (?:it|them))?|all (?:the |my )?(?:programs|apps|sounds?))', '(?:turn|switch) (?:all |all the )?(?:the )?sounds? (?:of |for )?(?:everything|all (?:programs|apps)) (?:back )?on')],
  ['programIs', one(`how loud is ${NAMES}`, `(?:what(?:'s| is)|how (?:high|loud) is) (?:the )?volume (?:of|for|on) ${NAMES}`, `what(?:'s| is) ${NAMES}(?:'s)? volume(?: at| set to)?`, `is ${NAMES} (?:muted|silenced)`), (m) => named(m.slice(1).find(Boolean))],
  ['specs', one("(?:what(?:'s| is| are)|show me|tell me|list) (?:my |the |this )?(?:(?:pc|computer|laptop|system)(?:'s)? )?(?:specs|specifications)(?: of (?:my|this) (?:pc|computer|laptop))?", "what(?:'s| is) (?:inside|in|built into) (?:my|this) (?:pc|computer|laptop)", "(?:what|which) (?:kind of |sort of )?(?:pc|computer|laptop|processor|cpu|graphics card|gpu|video card)(?: model)? (?:do i have|is this|have i got|is in (?:my|this) (?:pc|computer|laptop)|am i using)", "(?:what|which) (?:version of windows|windows(?: version)?) (?:do i have|is this|am i (?:on|using|running)|have i got)", "what(?:'s| is) (?:my|the|this) (?:windows version|version of windows|processor|cpu|graphics card|gpu)"), (m) => ({ about: /windows/i.test(m[0]) ? 'windows' : /processor|cpu/i.test(m[0]) ? 'processor' : /graphics|gpu|video card/i.test(m[0]) ? 'graphics' : '' })],
  // the sound: where it comes out, and the microphone
  ['output', one(`(?:switch|change|move|send|put|route|set)(?: over)?(?: the| my| all)?(?: the)? (?:sound|audio|music|output|sound output|audio output)(?: output| device)?(?: over)? (?:to|into|through|onto|on) ${TO}`, `(?:play|put)(?: the| my| all)?(?: the)? (?:sound|audio|music|everything) (?:through|over|out of|from) ${TO}`, `(?:switch|change)(?: over| back)? to ${TO}(?<=headphones|headset|speakers?|earbuds|airpods|buds)`, `(?:switch|swap|change) (?:from )?(?:the |my )?(?:headphones|headset|speakers?|earbuds|tv) (?:to|for) ${TO}`, `use ${TO}(?<=headphones|headset|speakers?|earbuds|airpods|buds)(?: for (?:the )?(?:sound|audio))?`), (m) => ({ name: m.slice(1).find(Boolean) })],
  ['outputs', one("(?:which|what) (?:speakers?|headphones|headset|(?:sound|audio|output)(?: output)? device|(?:sound|audio) output)(?: (?:is|are))? (?:am i|are you|are we|is (?:it|the sound|this|my pc)|(?:being )?used?|in use|selected|on|using|playing)(?: using| on| through| playing (?:on|through)| coming (?:out of|from))?", "where (?:is|does) the sound (?:coming (?:out of|from|out)|playing|come (?:out|from|out of)|go(?:ing)?)", '(?:show|list)(?: me)?(?: all)?(?: (?:the|my))? (?:sound|audio|output)(?: output)? (?:devices|outputs)', '(?:what|which) (?:sound|audio|output)(?: output)? (?:devices|outputs) (?:do i have|are there)')],
  ['mic', one(`(?:mute|silence|turn off|switch off|disable) ${MIC}`, `(?:turn|switch) ${MIC} off`, `(?:the |my )?(?:mic|microphone) off`), () => ({ mute: true })],
  ['mic', one(`(?:unmute|turn on|switch on|enable) ${MIC}`, `(?:turn|switch) ${MIC} (?:back )?on`, `(?:the |my )?(?:mic|microphone) on`), () => ({ mute: false })],
  ['mic', one(`(?:is|am) (?:${MIC}|i) (?:muted|on|off)(?: (?:in windows|on (?:this|my) (?:pc|computer|laptop)))?`), (m) => (/^am i (?:on|off)/i.test(m[0]) ? null : {})],
  // Bluetooth, Wi-Fi, night light
  ...[['Bluetooth', 'blue ?tooth'], ['WiFi', 'wi-?\\s?fi|wireless']].map(([kind, said]) => ['radio', one(`(?:turn|switch) (on|off) (?:the |my )?(?:${said})`, `(?:turn|switch) (?:the |my )?(?:${said}) (?:back )?(on|off)`, `(enable|disable) (?:the |my )?(?:${said})`, `(?:the |my )?(?:${said}) (on|off)`), (m) => ({ kind, on: /^(?:on|enable)$/i.test(m[1] || m[2] || m[3] || m[4]) })]),
  ['radioIs', one('is (?:the |my )?(blue ?tooth|wi-?\\s?fi) (?:turned |switched )?(?:on|off|enabled)'), (m) => ({ kind: /blue/i.test(m[1]) ? 'Bluetooth' : 'WiFi' })],
  ['night', one('(?:turn|switch) (on|off) (?:the )?(?:night ?light|night mode|blue light filter|warm (?:colou?rs|light))', '(?:turn|switch) (?:the )?(?:night ?light|night mode|blue light filter) (?:back )?(on|off)', '(enable|disable|use) (?:the )?(?:night ?light|blue light filter)', '(?:the )?(?:night ?light|night mode|blue light filter) (on|off)', '(make) (?:the|my) screen (?:warmer|easier on (?:the|my) eyes)'), (m) => ({ on: !/off|disable/i.test(m.slice(1).find(Boolean)) })],
  // the screen
  ['screenOff', one(`(?:turn|switch) off ${SCREEN}`, `(?:turn|switch) ${SCREEN} off`, `put ${SCREEN} to sleep`, `(?:black out|blank) ${SCREEN}`)],
  ['awake', one(`(?:keep|leave) (?:${PC}|${SCREEN}) (?:awake|on|running|open)(?: for (.{2,24}?))?(?: long)?`, `(?:don't|do not|never) (?:let|allow) (?:${PC}|${SCREEN}) (?:to )?(?:go to sleep|sleep|fall asleep|turn off|go (?:off|dark|black)|lock)(?: for (.{2,24}?))?`, `(?:stop|prevent|keep) (?:${PC}|${SCREEN}) from (?:going to sleep|sleeping|turning off|going (?:off|dark|black)|locking)(?: for (.{2,24}?))?`, "(?:stay|keep) awake(?: for (.{2,24}?))?", "(?:don't|do not) (?:go to )?sleep for (.{2,24}?)"), (m) => ({ ms: m.slice(1).find(Boolean) ? duration(m.slice(1).find(Boolean)) : 0, vague: m.slice(1).find(Boolean) })],
  ['awakeOff', one(`(?:(?:you|${PC}|${SCREEN}) (?:can|may) (?:go to )?sleep(?: again)?)`, `(?:let|allow) (?:${PC}|${SCREEN}) (?:to )?(?:sleep|go to sleep|turn off)(?: again)?`, `stop keeping (?:${PC}|${SCREEN}|it) (?:awake|on)`)],
  ['region', one("(?:(?:let|have) me |i want to )?(?:pick|choose|select|drag|draw)(?: out)? (?:an?|the) (?:area|region|part|piece|section|bit)(?: of (?:the|my) screen)? (?:to|for a?) ?(?:screenshot|capture|snip|copy)", '(?:take |grab |do |make |get )?(?:me )?(?:a )?(?:screenshot|screen ?grab|snip|capture)(?: of)?(?: just| only)? (?:an?|the|this|my) (?:area|region|part|piece|section|bit|selection|rectangle)(?: of (?:the|my|it|this)(?: screen)?)?', '(?:open |use |start )?(?:the )?snipping tool')],
  ['half', one("(?:take |grab |get |make )?(?:me )?(?:a )?(?:screenshot|capture|screen ?grab)(?: of)?(?: only| just)? (?:the )?(left|right|top|bottom|upper|lower) half(?: of (?:the|my) screen)?", '(?:take |grab |get |make )?(?:me )?(?:a )?(?:screenshot|capture|screen ?grab)(?: of)?(?: only| just)? (?:the )?(top|upper|bottom|lower)[- ](left|right) (?:corner|quarter)(?: of (?:the|my) screen)?'), (m) => ({ part: m[1] ? HALF[m[1].toLowerCase()] : [HALF[m[2].toLowerCase()], m[3].toLowerCase()].join(' ') })],
  // what is plugged in
  ['eject', one('(?:eject|safely remove|unmount|safely eject)(?: the| my| this)? (?:(?:usb|flash|thumb|pen|external|removable)(?: hard)?(?: ?(?:stick|drive|key|disk|device|storage))?|memory (?:stick|card)|sd card|stick|(?:usb )?(?:drive|disk) ([a-z])|([a-z])(?: drive|:)|([a-z0-9][\\w -]{1,20}?))(?: safely)?'), (m) => ({ which: (m[1] || m[2] || '').toUpperCase(), name: m[3] || '' })],
  // the Recycle Bin
  ['binAsk', one("(?:how (?:full|big) is|what(?:'s| is) in|how much is in|is there anything in) (?:the|my) (?:recycle )?bin", "(?:how much|how many files) (?:is|are) in (?:the|my) recycle bin")],
  ['bin', one('(?:empty|clear|clean out|clean)(?: out)? (?:the |my )?(?:recycle|recycling) bin', '(?:empty|clear) (?:the |my )?(?:trash|bin)')],
  // how full, how busy, how long
  ['space', one(`is ${PC}(?:'s)? (?:disk|drive|hard drive|storage) (?:nearly |almost |getting )?full`, '(?:is|are) (?:the |my )?(?:disk|drive|hard drive|storage|drives) (?:nearly |almost |getting )?full'), () => ({})],
  ['space', one("how (?:much|many) (?:(?:disk |drive |storage |hard drive |free )*(?:space|storage|room|gigs|gigabytes|gb))(?: (?:do i have|have i got|is there|is|do i still have))?(?: (?:left|free|available|remaining|still))*(?: (?:on|in) (?:the |my |this )?(.{1,20}?))?", "how full (?:is|are) (?:the |my |this )?(.{1,20}?)", "(?:am i|is (?:my|this|the) (?:pc|computer|laptop|drive|disk)) (?:running )?(?:out of|low on) (?:disk |storage )?space", "(?:what(?:'s| is)|check|show me)(?: me)? (?:the |my )?(?:free |disk |storage |drive )+space(?: (?:left|on (?:the |my |this )?(.{1,20}?)))?"), (m) => spaceOf(m.slice(1).find(Boolean))],
  ['memory', one("how much (?:memory|ram) (?:(?:do i have|is|have i got|am i using|is there|does (?:this|my) (?:pc|computer|laptop) have)(?: (?:left|free|in use|used|being used|available|using))*|free|left|(?:is )?(?:in use|used))", "(?:what(?:'s| is)|check|show me)(?: me)? (?:the |my )?(?:memory|ram)(?: use| usage)?")],
  ['heavy', one(`(?:why|how come) (?:is|are) (?:(?:the |my )?(?:memory|ram)(?: usage| use)?|(?:${PC}|i) (?:always |already )?(?:out of|low on|running out of) (?:memory|ram))(?: (?:so|this|that|always|already|nearly|almost|very|really))*(?: (?:full|high|low|used up))?(?: (?:again|today|right now|all the time))?`,
    `is (?:the |my )?(?:memory|ram) (?:(?:nearly|almost|getting|already) )*full(?: (?:again|now))?|how full is (?:the |my )?(?:memory|ram)|(?:am i|is ${PC}|are we|i'm|${PC} is) (?:always |nearly |almost )?(?:running )?(?:out of|low on|short of) (?:memory|ram)`), () => ({ by: 'bytes', full: true })],
  ['heavy', one(`(?:is|are) (?:something|anything|some program|any program|any app|there anything) (?:using|eating|taking|hogging|filling)(?: up)?(?: (?:all|so much|too much|a lot))?(?: of)?(?: the| my)? (memory|ram|cpu|processor)(?: (?:up|right now))?`,
    `(?:what|who|which (?:program|app)) (?:fills|is filling|filled|eats|is eating|hogs|uses|takes)(?: up)?(?: (?:all|so much|most|too much))?(?: of)?(?: the| my)? (memory|ram)(?: up)?|what's filling(?: up)? (?:the |my )?(memory|ram)`), (m) => ({ by: /cpu|processor/i.test(m[1] || '') ? 'cpu' : 'bytes' })],
  ['heavy', one(`(?:free|clear|release|clean)(?: up| out)? (?:up )?(?:some |more |a bit of )?(?:of )?(?:the |my )?(?:memory|ram)(?: up)?(?: on ${PC})?`), () => ({ by: 'bytes', free: true })],
  ['heavy', one("(?:what|which)(?: (?:program|app)s?)?(?:'s| is| are)? (?:using|eating|taking|hogging)(?: up)?(?: all| most)?(?: of)?(?: the| my)?(?: most)? (memory|ram|cpu|processor|processing power|power|resources)(?: (?:up|right now))?", "(?:what|which) (?:program|app)s? (?:use|uses|take|takes) (?:the )?most (memory|ram|cpu|processor)"), (m) => ({ by: /memory|ram/i.test(m[1] || m[2]) ? 'bytes' : 'cpu' })],
  ['slow', one(`why (?:is|does) (?:${PC}|everything|it)(?: being| running| feel)? (?:so |this |really |very )?(?:slow|sluggish|laggy|lagging|hot|loud|noisy)(?: (?:today|right now))?`, `why (?:is|does) (?:${PC}|everything)(?: keep)? (?:freezing|lagging|hanging|lag)`, `what(?:'s| is) (?:slowing (?:down )?|making )(?:${PC})(?: down| (?:so )?slow)?`, `${PC} is (?:so |really |very |super )?(?:slow|sluggish|laggy|lagging)(?: (?:today|right now))?`)],
  ['state', one(`how(?:'s| is) ${PC}(?: doing| running| feeling)?(?: today)?`, `(?:check|show me)(?: on)? ${PC}(?:'s)? (?:health|status|state|performance)`, 'how much (?:cpu|processor) (?:am i|is) (?:using|used|in use|being used)', "(?:what(?:'s| is)|check) (?:the |my )?(?:cpu|processor)(?: use| usage| load)?")],
  ['charging', one(`is (?:${PC}|(?:the |my )?battery) (?:charging|plugged in|on battery)`, `(?:when|how long until|how long till) (?:is|will|does)? ?(?:${PC}|(?:the |my )?battery) (?:is |be |run |go )?(?:empty|dead|out|flat|die|dies|full|charged|last)(?: of (?:battery|power))?`, `how long (?:will|does|can) (?:${PC}|(?:the |my )?battery) (?:last|hold|still last)`)],
  ['uptime', one(`how long (?:has|have) (?:${PC}|i)(?: had (?:it|this))? been (?:on|running|up|awake|turned on)`, `when (?:did|was) (?:i |${PC} )?(?:last )?(?:restart(?:ed)?|reboot(?:ed)?|start(?:ed)?|turn(?:ed)? on)(?: ${PC})?(?: last| the last time)?`, `when (?:was the last|did i last) (?:time i )?(?:restart(?:ed)?|reboot(?:ed)?)(?: ${PC})?`, "what(?:'s| is) (?:the |my )?uptime")],
  ['network', one("(?:which|what) (?:wi-?\\s?fi|network|internet)(?: network)?(?: (?:am i|are we|is (?:this|my (?:pc|computer|laptop))|is it))? (?:on|connected to|using|connected|in)(?: to)?", "what(?:'s| is) (?:my|the|this) (?:wi-?\\s?fi|network)(?: network)?(?:'s)? (?:called|name)", "what(?:'s| is) the name of (?:my|the|this) (?:wi-?\\s?fi|network)", "how (?:good|strong)(?:'s| is) (?:my|the) (?:wi-?\\s?fi|signal|connection)(?: signal)?", "is (?:the |my )?(?:internet|wi-?\\s?fi|network|connection) (?:working|on|up|down|connected|okay|ok)", "am i (?:connected|online|on (?:the )?(?:internet|wi-?\\s?fi))(?: to (?:the )?(?:internet|wi-?\\s?fi))?")],
  ['address', one("what(?:'s| is) (?:my|this pc's|this computer's|the) (?:local )?(?:ip|ip address)(?: address)?(?: of (?:this|my) (?:pc|computer|laptop))?", '(?:show|tell|give)(?: me)? (?:my|the) ip(?: address)?')],
  // turning off later
  ['cancel', one(`(?:cancel|stop|abort|forget|call off) (?:the |that |my )?(?:shut ?down|restart|reboot|sleep timer|sleep|timed shut ?down)`, `(?:don't|do not) (?:shut ?down|restart|turn off|switch off)(?: ${PC})?(?: (?:after all|anymore|any more|then|tonight))*`)],
  ['whenOff', one(`how long (?:until|till|before) (?:the |my )?(?:shut ?down|restart|(?:${PC} )?(?:shuts down|turns off|restarts|sleeps|goes to sleep))`, `when (?:will|does|is) ${PC} (?:shut ?down|turn off|restart|go to sleep|going to (?:shut ?down|turn off|sleep))`)],
  ...POWERS.map(([kind, said]) => ['later', one(`(?:${said}) ${TIME}`), (m) => ({ kind, at: m.at(-2), after: m.at(-1) })]),
  // pages of Windows that have no name of their own among the programs
  ['page', one('(?:open |show me |bring up |start |launch )(?:the |my )?(task manager|quick settings|device manager|control panel|notification (?:cent(?:re|er))|emoji (?:panel|picker)|disk cleanup)'), (m) => ({ name: m[1].toLowerCase() })],
  ['page', one('(?:open |show me |show |bring up |start |i need |give me )(?:the |my |an? )?(?:on[- ]?screen|virtual|touch) keyboard'), () => ({ name: 'on-screen keyboard' })],
  // small things
  ['shown', one('(show|hide|display|don\'t show)(?: me)? (?:the |my |all )?(?:hidden (?:files|folders|items)|(?:files|folders) that are hidden)(?: and folders)?'), (m) => ({ what: 'hidden', on: /^(?:show|display)$/i.test(m[1]) })],
  ['shown', one('(show|hide|display|don\'t show)(?: me)? (?:the |all )?(?:file ?(?:name )?(?:extensions|endings)|(?:extensions|endings) of (?:the |my )?files)'), (m) => ({ what: 'endings', on: /^(?:show|display)$/i.test(m[1]) })],
  ['mouse', one(`(?:make|set|turn) ${MOUSE}(?: speed)? (?:go |move |to )?(?:a (?:bit|little|lot) |much |way |more )?(faster|quicker|slower|sensitive)`, `(speed up|slow down) ${MOUSE}(?: a (?:bit|little))?`, `${MOUSE} (?:is|moves|goes) (?:way |far |much |a (?:bit|little) )?too (slow|fast|quick|sensitive|slowly|quickly)(?:ly)?`), (m) => ({ faster: /^(?:faster|quicker|speed up|slow|slowly)$/i.test(m.slice(1).find(Boolean)) || /more sensitive/i.test(m[0]) })],
  ['caps', one('(?:turn|switch) (on|off) (?:the )?caps(?: ?lock)?', '(?:turn|switch) (?:the )?caps(?: ?lock)? (on|off)', '(?:caps(?: ?lock)?) (on|off)'), (m) => ({ on: /on/i.test(m.slice(1).find(Boolean)) })],
  ['caps', one("(?:why am i|i(?:'m| am)|it(?:'s| is)|everything(?:'s| is)) (?:typing|writing|coming out)(?: everything)? in (?:all )?(?:caps|capitals|capital letters)"), () => ({ on: false })],
  ['keyLights', one('(?:turn|switch) (?:on|off|up|down) (?:the )?(?:lights?|backlight|back ?lighting|lighting|glow)(?: (?:on|of|in|under|behind) (?:my|the) (?:keyboard|keys))', '(?:turn|switch) (?:on|off|up|down) (?:my |the )?(?:keyboard|key)(?:\'s)? (?:lights?|backlight|back ?lighting|lighting)', '(?:turn|switch) (?:my |the )?(?:keyboard|key)(?:\'s)? (?:lights?|backlight|back ?lighting|lighting) (?:on|off|up|down)', '(?:make|turn) (?:my |the )?keyboard (?:light up|glow)')],
  ['again', one('(?:restart|reset|reconnect|reboot) (?:the |my )?(?:wi-?\\s?fi|wireless)', '(?:turn|switch) (?:the |my )?(?:wi-?\\s?fi) off and(?: back)? on(?: again)?'), () => ({ kind: 'WiFi' })],
  ['again', one('(?:restart|reset|reconnect) (?:the |my )?blue ?tooth', '(?:turn|switch) (?:the |my )?blue ?tooth off and(?: back)? on(?: again)?'), () => ({ kind: 'Bluetooth' })],
  ['slowNet', one("why (?:is|does) (?:my |the )?(?:internet|wi-?\\s?fi|connection|network)(?: being| running| feel)? (?:so |this |really |very )?(?:slow|bad|terrible|weak|laggy)(?: (?:today|right now))?", "(?:my |the )?(?:internet|wi-?\\s?fi|connection) is (?:so |really |very |too )?(?:slow|bad|terrible|laggy)(?: (?:today|again))?")],
  ['speedTest', one('(?:run|do|start|make) (?:a |an )?(?:internet |wi-?\\s?fi |broadband )?speed ?test', '(?:how fast is|test|check|measure) (?:my |the )?(?:internet|wi-?\\s?fi|connection)(?: speed)?')],
  ['printerIs', one("(?:is|does) (?:my |the )?printer (?:working|on|online|ready|connected|ok(?:ay)?|broken|offline|work|print)", "(?:what(?:'s| is) (?:wrong|the matter|up) with|check|how is) (?:my |the )?printer", "why (?:isn't|won't|doesn't|does not) (?:my |the |it )?(?:printer|it) (?:print|printing|working|work)", "what(?:'s| is) (?:printing|in the (?:print(?:er|ing)? )queue)")],
  ['unprint', one('(?:cancel|stop|abort) (?:all )?(?:the |my |that )?(?:printing|print(?: ?(?:job|out))?s?|printer)', '(?:clear|empty) (?:the |my )?print(?:er|ing)? (?:queue|jobs)')],
];
const HALF = { left: 'left', right: 'right', top: 'top', upper: 'top', bottom: 'bottom', lower: 'bottom' };
function spaceOf(where) {
  if (!where) return {};
  if (/^(?:pc|computer|laptop|machine|disk|hard ?(?:drive|disk)|drive|drives|disks|ssd|system|it|this|here|storage)$/i.test(where)) return {};
  const m = /^(?:drive )?([a-z])(?: drive|:)?$/i.exec(where);
  return m ? { drive: m[1].toUpperCase() } : null; // "how much space on my phone" is not this PC
}

const UNIT = { s: 1e3, m: 6e4, h: 36e5 };
/** "half an hour", "2 hours and 15 minutes" in milliseconds, or 0 */
function duration(text) {
  const t = String(text || '').trim().toLowerCase();
  if (/^half an hour$/.test(t)) return 18e5;
  if (/^an hour and a half$/.test(t)) return 54e5;
  let ms = 0;
  const rest = t.replace(/\b(\d+(?:\.\d+)?|[a-z]+(?:[- ][a-z]+)??)(?: |(?<=\d))(seconds?|secs?|minutes?|mins?|hours?|hrs?|h|m|s)\b( and a half)?/g, (all, n, unit, half) => {
    const v = /^an?$/.test(n) ? 1 : /^(?:a )?couple(?: of)?$/.test(n) ? 2 : /^\d*\.\d+$/.test(n) ? Number(n) : number(n);
    if (!(v > 0)) return all;
    ms += (v + (half ? 0.5 : 0)) * UNIT[unit[0]];
    return '';
  });
  return /[a-z\d]/.test(rest.replace(/\band\b/g, '')) ? 0 : ms;
}
/** "11 pm", "23:30", "midnight" as the next time that comes round, or 0 */
function clock(text, now = Date.now()) {
  const t = String(text || '').trim().toLowerCase().replace(/\s*o'?clock/, '').replace(/([ap])\.?m\.?$/, '$1m');
  const past = /^(half|(?:a )?quarter) (past|to) (.+)$/.exec(t);
  if (past) {
    const at = clock(past[3], now);
    return at && at + (past[2] === 'to' ? -15 : past[1] === 'half' ? 30 : 15) * UNIT.m;
  }
  const m = /^(?:(\d{1,2})(?::(\d{2}))?|([a-z]+)) ?(am|pm)?$/.exec(t);
  let h, min = 0;
  if (t === 'midnight') h = 0;
  else if (t === 'noon') h = 12;
  else if (m) {
    h = m[1] ? Number(m[1]) : number(m[3]);
    min = Number(m[2] || 0);
    if (!Number.isInteger(h) || h > 23 || min > 59 || (m[4] && (h < 1 || h > 12))) return 0;
    if (m[4]) h = (h % 12) + (m[4] === 'pm' ? 12 : 0);
  } else return 0;
  const next = (hour) => {
    const d = new Date(now);
    d.setHours(hour, min, 0, 0);
    if (d <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  };
  // "At eleven" is the next eleven o'clock, morning or evening.
  return m && !m[4] && h >= 1 && h <= 12 && !m[2]?.length && !/^\d{1,2}:/.test(t) ? Math.min(next(h % 12), next((h % 12) + 12)) : next(h);
}

/** @param t the sentence without its wrapping  @param about { browser: whether one is in front }  @returns { act, … } or null */
// "This thing's so slow I could scream. Do I need a new one?", "is it normal that my laptop is this loud?": a complaint with a question, and the
// figures of this very PC belong into the answer as they do for "why is my laptop so slow?".
const MACHINE = "(?:(?:my|the|this|our) (?:old |new |poor |work )?(?:computer|pc|laptop|machine|notebook)|this thing|the (?:computer(?:'s)? |laptop(?:'s)? |pc(?:'s)? )?fans?|my (?:computer|laptop|pc)(?:'s)? fans?)";
const AILS = '(?:slow|sluggish|laggy|lagging|crawling|freezing|hanging|loud|noisy|hot|boiling|warm)';
const SUFFERS = new RegExp(`\\b${MACHINE}(?: here)?(?:'s| is| are| gets| has been| has become| has gotten| runs| feels| sounds| keeps| got)(?: (?:getting|being|running|always|constantly|just|so|this|really|very|too|such|awfully|incredibly|painfully|a (?:bit|little)|all of a sudden|suddenly|again))* ${AILS}\\b|\\b${MACHINE} (?:takes (?:forever|ages)|(?:sounds|is) like a (?:jet|plane|vacuum|hoover|hair ?dryer))|\\bwhy (?:is|are|does|do) ${MACHINE} .{0,20}${AILS}\\b`, 'i');
const NEW_ONE = /\b(?:need|get|buy|time for|want) (?:an? )?(?:new|better|faster) (?:one|computer|pc|laptop|machine|notebook)\b|\b(?:replace|upgrade) (?:it|this|my)\b|\bis it (?:dying|broken|time)\b/i;
/** @returns { act: 'slow', need, loud } or null. Nothing that asks for a deed or is about a single program. */
function suffers(text) {
  const t = String(text).replace(/[‘’]/g, "'").trim();
  if (t.split(/\s+/).length > 32 || !SUFFERS.test(t) || orders(t) || /^(?:please |can you |could you )?(?:make|set|turn|open|write|send|find|search|remind|buy|order|look up|type|put|note)\b|\b(?:write|email|tell|complain to|chrome|word|excel|browser|website|internet|wi-?fi|game) (?:is|to|about)\b/i.test(t)) return null;
  // "My laptop is loud" alone may be about the music.
  if (/\b(?:loud|noisy)\b/i.test(t) && !/\bfans?\b|\bjet\b|\?|\b(?:why|normal|worr\w+|new one|replace)\b/i.test(t)) return null;
  return { act: 'slow', need: NEW_ONE.test(t), loud: /\b(?:loud|noisy|hot|boiling|warm|fans?|jet|vacuum|hoover|dryer)\b/i.test(t) };
}

const fitting = sieve(FORMS.map(([, form]) => form)), loud = sieve(VOLUME.map(([form]) => form));
function understand(t, now = Date.now(), about = {}) {
  const ill = suffers(t);
  if (!t || t.length > 90) return ill;
  for (const [at, m] of fitting(t)) {
    const [act, , more] = FORMS[at];
    const r = more ? more(m) : {};
    if (!r) continue;
    if (act === 'awake' && r.vague && !r.ms) continue;
    if (act === 'later') {
      const at = r.after ? now + duration(r.after) : clock(r.at, now);
      if (!(at > now)) continue;
      return { act, kind: r.kind, at };
    }
    return { act, ...r };
  }
  const page = meant(t, about);
  if (page) return page;
  if (/^(?:(?:can|could|would) you )?(?:please )?(?:open|go|take|bring|show|navigate|pull|get|where|find)\b/i.test(t)) {
    const destination = require('./destinations').destination(t, about);
    if (destination) return { act: 'destination', destination };
  }
  if (ill) return ill;
  const but = BUT.exec(t);
  if (but) return { act: 'only', who: but[1] };
  for (const [at, m] of loud(t)) {
    const r = VOLUME[at][1](m), alone = /^(?:just|only) |,? (?:but )?not (?:the )?\S.*$/i;
    if (r.by && LITTLE.test(t)) r.by /= 2;
    r.who = r.who.replace(/ a (?:bit|little|touch|lot)$/i, '');
    // "The music but not the game" is about one program, where "the music" alone is the PC as a whole.
    if (alone.test(r.who)) Object.assign(r, { who: r.who.replace(/^(?:just|only) /i, '').replace(/,? (?:but )?not (?:the )?\S.*$/i, ''), alone: true });
    if (/^(?:the |my )?(?:music|song|video|movie|film|show)$/i.test(r.who) && !r.alone) continue;
    if (NOT_ONE.test(r.who) || (('level' in r) && !(Number.isFinite(r.level) && r.level >= 0 && r.level <= 100))) continue;
    return { act: 'program', ...r };
  }
  return null;
}

module.exports = { understand, suffers, duration, clock };
