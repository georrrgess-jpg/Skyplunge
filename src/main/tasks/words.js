'use strict';
// How Bob talks about tasks, and what he makes of the words of a request.
const { whenText, inline, repeats, cap, list, spanText } = require('./when');

// Things Bob can do on a PC, and things only a person can.
const DOES = 'open|launch|start|close|quit|check|read|summari[sz]e|play|pause|mute|unmute|search|google|look up|look for|look at|find|show|list|draft|write|update|refresh|reload|download|upload|copy|paste|move|rename|sort|sort out|organi[sz]e|clean up|tidy(?: up)?|back up|backup|export|import|convert|run|post|send|reply|answer|forward|email|message|text|take a screenshot|screenshot|add|put|enter|fill(?: in| out)?|log|record|track|compare|create|make|generate|print|translate|turn|switch|lock|shut down|restart|go to|visit|browse|book|order|tell me|give me|collect|gather|get me|get the|scan|monitor|watch|archive|unsubscribe|delete|clear|empty|remove|save|scrape|calculate|work out|review|proofread|prepare|set up|type|go through|see if|see whether|join|submit|publish|share|sync';
const HUMAN = 'buy|call|ring|phone|pick up|collect|drop off|pay|go|walk|take|clean|wash|water|feed|visit|meet|ask|tell|finish|study|exercise|stretch|drink|eat|cook|bake|sleep|wake up|get|bring|return|fix|repair|book|renew|cancel|schedule|plan|think|learn|practi[sc]e|call back|mail|sign|charge|stand|sit|breathe|rest|leave|turn|do|prepare|pack|order|find|check|talk|speak|thank|wish|congratulate|remind|move|change|replace|empty|vacuum|mow|iron|fold|hang|make|give|put|use|try|look|work|write|read|send|email|text|message|submit|start|stop|start on|review|register|apply|vote|invite|celebrate|look into|follow up|reply|respond|hand in|train|run|jog|swim|shower|brush|floss|shave|meditate|pray|play|watch|listen|open|close|lock|print|download|install|update|back up|sell|donate|deposit|withdraw|transfer|save|join|attend|confirm|reschedule|catch|set|say|order|smile|relax|be|have|keep|let|see|grab|clear|sort|organi[sz]e|tidy|dust|sweep|mop|polish|paint|build|draw|sew|knit|plant|weed|rake|shovel|defrost|marinate|preheat|mix|stir|chop|slice|teach|undo|explain|measure|weigh|mention|discuss|chase|wrap|unwrap|flip|file|refill|recharge|unplug|plug in|top up|warm up|heat|boil|thaw|freeze|serve|vote|swap|rotate|tighten|oil|register|apologi[sz]e|compliment|hug|choose|pick|verify|double[- ]check|approve|assign|delegate|rehearse|negotiate|deliver|drop|fetch|unload|carry|hydrate|unpack|check in|check out|check on|log|jot|settle|reimburse|return|redeem|catch up|touch base|circle back|reach out|get back|get ready|get up|go over|bring back|take out|put out|put away|set out|throw out|throw away|hand over|turn in|sign up|sign off|invite|babysit|help|volunteer|unlock|reset|switch|decide|swim|recycle|declutter';
const canDo = (text) => new RegExp(`^(?:${DOES})\\b`, 'i').test(text);
const isVerb = (text) => new RegExp(`^(?:${DOES}|${HUMAN})\\b`, 'i').test(text);
// Things around the house and in a person's day. Bob has no hands for these.
const HOUSE = /\b(?:kids?|children|baby|son|daughter|dogs?|cats?|puppy|kitten|horses?|chickens?|car|truck|van|bike|boat|t[iy]res?|shutters?|blinds?|curtains?|windows?|garage|doors?|gates?|shed|roof|gutters?|attic|basement|pool|oven|stove|grill|barbecue|bbq|microwave|kettle|heating|heater|radiators?|thermostat|boiler|furnace|fireplace|air ?con\w*|lights?|lamps?|candles?|laundry|dryer|dishwasher|dishes|washing(?: machine)?|washer|trash|garbage|bins?|rubbish|recycling|plants?|flowers|garden|lawn|yard|sprinklers?|fridge|freezer|dinner|lunch|breakfast|supper|coffee|tea|soup|roast|chicken|turkey|dough|bread|cake|cookies|pie|pasta|rice|eggs?|meat|medicine|meds|pills?|medication|vitamins?|milk|water|groceries|gifts?|presents?|keys|wallet|purse|glasses|shoes|coat|doctor|dentist|haircut|passport|table|bed|bath|shower|toilet|sink|tap|faucet|errands?|marathon|miles?|km|kilomet\w+|piano|guitar|violin|drums|football|soccer|basketball|baseball|tennis|golf|hockey|volleyball|parcels?|packages?|letters? in|mailbox|letterbox|stairs|rooms?|kitchen|bathroom|bedroom|house|home|flat|apartment|shop|store|desk|closet|wardrobe|cupboards?|drawers?|tv|television|router|modem|gym|school|park|beach|church|pharmacy|bank|post office|supermarket|smoke (?:alarm|detector)s?|chapters?|homework|workout|exercises)\b/i;
// Things that live on a PC or on the web.
const DIGITAL = /\b(?:e-?mails?|inbox|(?:my|new|unread) (?:new |unread )?mails?|messages?|dms?|notifications?|files?|folders?|documents?|docs?|downloads?|desktop|recycle bin|photos?|pictures?|videos?|screenshots?|backups?|disks?|pdfs?|spreadsheets?|sheets?|workbooks?|slides?|slideshow|presentations?|decks?|reports?|budgets?|invoices?|sales|orders?|numbers|stats|statistics|analytics|dashboards?|logs?|data|databases?|servers?|scripts?|code|repo\w*|pull requests?|builds?|pages?|web ?sites?|web ?pages?|sites?|links?|tabs?|browsers?|internet|wi-?fi|vpn|bluetooth|calendar|agenda|schedule|weather|forecast|news|headlines|stocks?|prices?|scores?|traffic|exchange rates?|bitcoin|crypto|flights?|tickets?|music|songs?|playlists?|podcasts?|radio|movies?|episodes?|volume|sound|audio|mic|microphone|webcam|screens?|displays?|monitors?|brightness|(?:dark|light|airplane|focus) mode|night light|do not disturb|computer|pc|laptop|updates?|software|apps?|programs?|antivirus|(?:virus|malware) scan|disk clean-?up|windows|accounts?|balance|statements?|transactions?|jobs? (?:board|listings?|ads?)|wrote|written|replied|answered|responded|posted|online|in stock|on sale)\b/i;
const NAMES = /\b(?:outlook|gmail|excel|word|power ?point|one ?note|teams|slack|zoom|skype|discord|whatsapp|telegram|signal|messenger|facebook|instagram|twitter|reddit|linkedin|tiktok|youtube|netflix|hulu|disney|twitch|spotify|itunes|apple music|chrome|edge|firefox|brave|opera|vivaldi|notion|trello|asana|jira|obsidian|evernote|figma|photoshop|illustrator|lightroom|premiere|blender|vs ?code|visual studio|github|gitlab|steam|minecraft|fortnite|roblox|notepad|paint|calculator|explorer|task manager|control panel|settings|terminal|powershell|command prompt|onedrive|dropbox|google|bing|wikipedia|amazon|ebay|paypal|quickbooks|salesforce|hubspot|shopify|chatgpt|bbc|cnn)\b|\b[\w-]+\.(?:com|org|net|io|co|ca|uk|de|gov|edu|tv|app|dev|ai|exe|bat|ps1|docx?|xlsx?|pptx?|pdf|txt|csv)\b/i;
// Words that people use for their own day as well, so they need to say what on the PC they mean:
// "check my email" is for Bob, "check my tires", "run 5 km", "read chapter 3" and "find my keys" are not.
const SHARED = /^(?:open|start|close|quit|lock|check|read|find|run|go to|visit|get|look (?:at|for)|look into|see (?:if|whether)|clean up|tidy(?: up)?|sort(?: out)?|organi[sz]e|update|copy|move|put|enter|turn|switch|restart|empty|clear|compare|collect|gather|watch|track|record|monitor|join|return|share|save|scan|log|order|book|text)\b/i;
const ALOUD = /^read (?:me|out|aloud|to me)\b|\b(?:to me|aloud|out loud)\b/i;
const FOR_EARS = /\b(?:e-?mails?|inbox|mails?|messages?|notifications?|news|headlines|subject lines?|weather|forecast)\b/i;
const NAMED = /^(?:open|launch|close|quit|run|restart|start) (?:up )?(?:the |my )?(?:[A-Z][\w.+-]*|[\w-]+[A-Z][\w.+-]*)/;

const atHome = (text) => HOUSE.test(text) || /^play with\b/i.test(text);

/** Would Bob do this himself, or is it something for the person? When in doubt it is theirs: a reminder too many does no harm. */
function forBob(text) {
  if (!canDo(text)) return false;
  const thing = text.replace(/^\S+ /, ''); // "update Dana" has nothing to do with updates
  const digital = DIGITAL.test(thing.replace(/\bwindows?\b(?! updates?)/gi, '')) || NAMES.test(thing);
  if (digital) return !/^read\b/i.test(text) || ALOUD.test(text) || FOR_EARS.test(text);
  if (atHome(text)) return false;
  if (ALOUD.test(text)) return true;
  // "Open Figma", also typed as "open figma"
  return !SHARED.test(text) || NAMED.test(text) || /^open (?!(?:the|my|an?|up) )[\w.+-]+(?: [\w.+-]+)?$/i.test(text);
}

const IRREGULAR = { goes: 'go', does: 'do', has: 'have', is: 'be', tells: 'tell', gives: 'give' };
const base = (w) => IRREGULAR[w.toLowerCase()] || (/ies$/i.test(w) ? w.replace(/ies$/i, 'y') : /(?:ch|sh|ss|x|zz)es$/i.test(w) ? w.slice(0, -2) : w.replace(/s$/i, ''));
/** "opens my budget and adds the sales" to "open my budget and add the sales" */
function commanding(text) {
  const said = (verb) => (isVerb(base(verb)) && !/(?:ss|us)$/i.test(verb) ? base(verb) : verb);
  // After "and" a word may also be a thing: "reads my news and emails".
  return text.replace(/^[a-z]+s\b/i, said).replace(/(,? (?:and then|and|then|or) |, )([a-z]+s)(?= (?:the|my|me|an?|all|any|it|them|what\w*|every|each|that|to|up|out|new|yesterday|today|tomorrow|both|some|if|for)\b)/gi, (_, join, verb) => join + said(verb));
}

const FLIP = { my: 'your', mine: 'yours', me: 'you', i: 'you', "i'm": 'you’re', "i've": 'you’ve', "i'll": 'you’ll', "i'd": 'you’d', myself: 'yourself', am: 'are', your: 'my', yours: 'mine', our: 'your', we: 'you', us: 'you' };
/** From the user's side to Bob's: "check my email" to "check your email". */
const yours = (text) => text.replace(/[‘’]/g, "'").replace(/(?<!\d )\b(?:i'm|i've|i'll|i'd|my|mine|me|i|myself|am|yours?|our|we|us)\b/gi, (w) => FLIP[w.toLowerCase()] || w).replace(/'/g, '’');

/** As short as `short`, for a sentence that is read out: it ends with a word that can stand at the end. */
const aloud = (s, n = s.length) => {
  const cut = short(s, n);
  return cut.endsWith('…') ? cut.slice(0, -1).replace(/(?:\s+(?:(?:if|that|whether|when|so|because)\s+(?:it|you)|on|at|in|to|from|the|an?|of|for|with|and|or|by|my|your|every|this|that|until|before|after|while|whether|if|than|as|so|but|i|he|she|they|we|is|are|was|will|not|do|does))+$/i, '') : cut;
};

const ACRONYM = /^(?:[A-Z]{2,}|I\b|I')/;
/** For the middle of a sentence. Names keep their capital: "Dentist" loses it, "Sam's party" does not. */
const lower = (title) => (ACRONYM.test(title) || !(isVerb(title) || /^(?:The|A|An|My|Your|Our|Some|All)\b/.test(title)) ? title : title.charAt(0).toLowerCase() + title.slice(1));

/** A short title for the card. */
function titleOf(text) {
  const t = text.trim().replace(/^["“'‘]+|["”'’.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
  if (t.length <= 72) return cap(t);
  const cut = t.slice(0, 70);
  return cap(`${cut.slice(0, Math.max(40, cut.lastIndexOf(' '))).replace(/[\s,]+$/, '')}…`);
}

/** No longer than this, cut between two words unless the last one is most of it. */
function short(s, n = 60) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1), at = /\s/.test(s[n - 1]) ? n - 1 : cut.search(/\s\S*$/);
  return `${cut.slice(0, at > n / 2 ? at : n - 1).replace(/[\s,;:–-]+$/, '')}…`;
}
// Older saved alarms only had the default title. New alarms can have a label.
const isAlarm = (t) => !t.prompt && t.when?.type !== 'timer' && (t.alarm === true || /^(?:alarm|wake up)$/i.test(t.title));

// "The car needs gas", "it's Anna's birthday": a whole sentence, and not the name of a thing.
const CLAUSE = /^(?:(?:[Ii]t|[Hh]e|[Ss]he|[Tt]here|[Tt]hat|[Tt]he\b.{1,40}?|[Mm]y\b.{1,40}?|[Oo]ur\b.{1,40}?|[Ww]e|[Tt]hey|I|[A-Z]\w+)(?:['’](?:s|re|m|ve|ll)|\s+(?:is|are|was|will|has|have|needs?|must|should|starts?|ends?|expires?|closes?|opens?|leaves?|arrives?|comes?|goes|runs? out)))\b(?! (?:birthday|party|appointment)\b)/;
const clause = (title) => (/^(?:It|He|She|There|That|The|My|Our|We|They)\b/.test(title) ? title.charAt(0).toLowerCase() + title.slice(1) : title);

/** "to call Sam", "about the dentist", "that the car needs gas" */
const about = (title) => (CLAUSE.test(title) ? `that ${yours(clause(title))}` : isVerb(title) ? `to ${yours(lower(title))}` : `about ${yours(lower(title)).replace(/^(?=[a-z])/, '')}`);

/** Nothing but the time itself: "let me know when it's 5". */
const JUST_TIME = /^(?:It’s \S+(?: [AP]M)?|Time’s up|.{1,30} (?:are|is) up)$/;

/** Several that were saved at once: "at 3 PM to call Sam, and at 4 PM to email Dana". */
function savedAll(tasks, { now, h12 }) {
  if (tasks.length > 3 || !tasks.every((t) => t.when && !t.prompt && t.when.type !== 'timer')) return `Added ${tasks.length} things to your list.`;
  const at = (t, i) => inline(whenText(t.when, { now, h12, long: true })).replace(/^(today|tomorrow) (?=at)/, (w, d) => (i && inline(whenText(tasks[0].when, { now, h12, long: true })).startsWith(d) ? '' : w));
  if (tasks.every(isAlarm)) return `Alarms set for ${tasks.map(at).join(' and ').replace(/ and at /g, ' and ')}.`;
  if (tasks.every((t) => t.title === tasks[0].title)) return `I’ll remind you ${list(tasks.map(at)).replace(/, at /g, ', ').replace(/^((?:today|tomorrow) at [^,]+, .+) and at /, '$1 and ')} ${about(aloud(tasks[0].title, 70))}.`;
  return `I’ll remind you ${tasks.map((t, i) => `${at(t, i)} ${about(aloud(t.title, 60))}`).join(', and ')}.`;
}

/** When it is time. */
function timeFor(t) {
  if (t.says) return t.says;
  if (t.when?.type === 'timer') return `Time’s up. ${/^timer$/i.test(t.title) ? `Your ${spanText(t.when.ms).replace(/(\d+) (\w+?)s?\b(?=$| and|,)/g, '$1-$2')} timer is done` : / timer$/i.test(t.title) ? `Your ${lower(t.title).replace(/^(?:the|my|your) /i, '').toLowerCase()} is done` : cap(isVerb(t.title) ? yours(lower(t.title)) : yours(t.title))}.`;
  if (/^alarm$/i.test(t.title)) return 'This is your alarm.';
  if (JUST_TIME.test(t.title)) return `${t.title}.`;
  if (/^wake up$/i.test(t.title)) return 'Time to wake up!';
  if (t.prompt || isVerb(t.title)) return isVerb(t.title) ? `Time to ${yours(lower(t.title))}.` : `Time for your ${yours(lower(t.title)).replace(/^(?:the|your|a|an) /i, '')}.`;
  return `Here’s your reminder: ${yours(CLAUSE.test(t.title) ? clause(t.title) : lower(t.title))}.`;
}

/** "$1", "$2.50" */
const money = (usd) => `$${usd.toFixed(usd % 1 ? 2 : 0)}`;

/** What Bob says when he has saved something. */
function saved(t, { now, h12, guessed = false, ask = false }) {
  const when = inline(whenText(t.when, { now, h12, long: true }));
  if (ask) return `Added. When should I remind you?`;
  if (!t.when) return t.prompt ? `Saved. Say “run it” or press play and I’ll ${aloud(yours(lower(t.title)), 70)}.` : `Added “${aloud(t.title, 50)}” to your list.`;
  // The 31st of a month that has none: on the last day, and that is said.
  const short = (t.when.type === 'month' && t.when.dom > 28) || (t.when.type === 'year' && t.when.month === 1 && t.when.dom === 29);
  const other = (short ? ` In ${t.when.type === 'year' ? 'other years' : 'shorter months'} it’s on the last day.` : '') + (guessed ? ' Tell me if you’d like another time.' : '');
  if (JUST_TIME.test(t.title)) return `I’ll let you know ${when.replace(/^today /, '')}.`;
  if (isAlarm(t)) return `Alarm set for ${when.replace(/^on /, '')}.${other}`;
  if (!t.prompt) return `I’ll remind you ${when} ${about(aloud(t.title, 70))}.${other}`;
  const todo = isVerb(t.title) ? `I’ll ${aloud(yours(lower(t.title)), 70)}` : `I’ll run “${aloud(t.title, 50)}”`;
  return repeats(t.when) ? `${cap(when)}, ${todo}.${other}` : `${todo} ${when}.${other}`;
}

module.exports = { forBob, canDo, atHome, isVerb, commanding, yours, lower, titleOf, timeFor, saved, savedAll, short, aloud, isAlarm, money, list };
