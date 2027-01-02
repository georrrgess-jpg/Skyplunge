'use strict';
// Which sentences ask for music to be made, and which are about the music just made. Both start work without a model
// being asked, so in doubt the answer is no: then the sentence goes its usual way and nothing is lost but a moment.
// "Play some lo-fi" wants to hear something, "write a song about rain" may want only words, "make the song louder" means the
// speakers unless something was made just now, and "how do I make a beat" wants an answer.
const { remembered } = require('../../later');
const { Opened } = require('../../opening');

const one = (...list) => `(?:${list.join('|')})`;
const built = new Map(); // each only once: some are needed for every sentence
const re = (s) => built.get(s) || built.set(s, new Opened(s, 'i')).get(s);

// --- the words of music --------------------------------------------------------------------------------------------------
const GENRE = one('trap', 'techno', 'tech house', 'deep house', 'house', 'hip[- ]?hop', 'rap', 'lo-?fi', 'drill', 'phonk', 'drum (?:and|n|&|\'n\') bass', 'd&b', 'dnb', 'jungle', 'dubstep', 'dub', 'ambient', 'jazz', 'jazzy', 'rock', 'pop', 'k-?pop', 'r ?(?:&|and|n) ?b', 'rnb', 'reggaeton',
  'reggae', 'afro-?beats?', 'amapiano', 'boom[- ]?bap', 'edm', 'electro(?:nic)?', 'trance', 'synth-?wave', 'retrowave', 'vaporwave', 'chill-?wave', 'chillout', 'chill-?hop', 'funk', 'funky', 'disco', 'country', 'metal', 'punk', 'classical', 'orchestral', 'cinematic', 'epic', 'eurodance', 'garage', 'grime', 'hardstyle', 'blues',
  'soul', 'gospel', 'latin', 'salsa', 'bossa nova', 'samba', 'folk', 'indie', 'acid', 'detroit', 'berlin', '8-?bit', 'chip-?tune', 'dance', 'club', 'party', 'old ?school', 'old school', 'west coast', 'east coast');
const PLAYED = one('drums?', 'kick', 'snares?', 'claps?', '(?:hi-?|high )?hats?', 'percussion', 'cymbals?', 'toms?', 'shakers?', 'tambourine', 'congas?', 'bongos?', 'bass(?:es)?', 'bass ?lines?', 'sub(?:[- ]?bass)?', '808s?', 'melod(?:y|ies)', 'leads?', 'chords?', 'pads?', 'pianos?', 'guitars?', 'strings', 'violins?', 'cellos?',
  'synths?', 'synthesi[sz]ers?', 'brass', 'horns?', 'trumpets?', 'saxophones?', 'sax', 'flutes?', 'organ', 'bells?', 'marimba', 'harp', 'choir', 'arps?', 'arpeggios?', 'plucks?', 'risers?', 'keys', 'rhodes', 'vocals?', 'harmon(?:y|ies)', 'counter ?melody', 'groove', 'ukulele', 'accordion', 'banjo');
// "Musik", "beet" and "base line" are how it is said or written down now and then. The last two only beside a word of music.
const STYLED = re(`\\b(${GENRE}|${PLAYED}|\\d+ ?bpm|instrumental|rap|dark|hard|chill)((?: \\w+)?) beets?\\b(?! (?:salad|soup|juice|root))`);

const ENGINE = one('fl studio', 'f\\.?l\\.? studio', 'fruity ?loops', '(?:ableton|abelton|able ton)(?: live)?(?: \\d+)?', 'bandlab', 'band lab', 'soundtrap', 'lmms', 'reaper', 'cubase', 'studio one', 'fender studio(?: pro)?', 'reason', 'logic(?: pro)?', 'garageband', 'pro tools', 'bitwig');
const FILE = "(?:[\\w()'-]+[ ]?){0,4}[\\w()'-]+\\.(?:wav|wave|mp3|flac|ogg|aiff?|m4a|aac)\\b";
const SCORE = "(?:[\\w()'-]+\\.midi?\\b|midi(?: file| track| clip)?\\b)";

/** A sentence without its greetings and politeness, in small letters and with plain marks. */
const LEAD = new RegExp(`^${one('hey', 'hi', 'hello', 'ok', 'okay', 'alright', 'right', 'so', 'well', 'now', 'um+', 'uh+', 'yo', 'and', 'also', 'then', 'please', 'bob', 'bop', 'buddy', 'mate', 'just', 'quickly', 'maybe', 'actually', 'cool', 'great', 'nice', 'thanks', 'perfect', 'good', 'yes', 'yeah', 'no(?=[,!.])', 'hmm+', 'oh',
  "(?:can|could|would|will|can't|couldn't) you(?: (?:please|maybe|just|quickly|kindly|possibly|also))*(?: (?:help me(?: to)?|try to|go ahead and))?", '(?:would|do) you mind', "(?:would|could) it be possible to", 'can we', 'could we', "let's", 'let us', 'go ahead and', 'try to', 'help me(?: to)?', 'start(?: to)?', 'be so kind and',
  "(?:i want|i need|i(?:'d| would) like|i want for|i wish|i(?:'d| would) love)(?: for)? you to", "(?:i want|i(?:'d| would) like|i wish)(?: it)?(?:,)? (?:that|if) you(?: (?:can|could|would))?", 'you (?:can|could|should|must)', "i(?:'d| would) love it if you(?: could)?", 'how about you', "why don't you")}(?:[,!.:]* |[,!.:]+$)`, 'i');
const TAIL = /[,. ]+(?:please|thanks|thank you|bob|buddy|for me|if you can|if possible|okay|ok|right now|now|quickly|will you|can you|would you)$/i;
const BASE_LINE = new RegExp(`\\b(${GENRE}|heavy|deep|fat|slap|funky) base ?lines?\\b`, 'g');
const plain = remembered((text) => {
  let s = String(text || '').toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, ', ').replace(/\s+/g, ' ').trim();
  s = s.replace(/\bmusi[ck]k?\b/g, 'music').replace(/\bmusics\b/g, 'music').replace(/\blow[- ]?(?:fi|five|fly|phi)\b/g, 'lofi').replace(/\blo[- ](?:fi|five|phi)\b/g, 'lofi').replace(/\bhip[- ]hop\b/g, 'hiphop').replace(/\bdrum (?:and|in|n) (?:base|bass)\b/g, 'drum and bass').replace(/\btekk?no\b/g, 'techno').replace(/\b(instrument)(?:ell?|al)\b/g, '$1al')
    .replace(BASE_LINE, '$1 bassline').replace(STYLED, '$1$2 beat').replace(/, please,? (?=\S)/g, ', ').replace(/ please,? (?=\S)/g, ' ');
  for (let was = ''; was !== s;) { was = s; s = s.replace(/[.!?;,\s]+$/, '').replace(LEAD, '').replace(TAIL, '').trim(); }
  return s;
});

// --- making ----------------------------------------------------------------------------------------------------------------
const MAKE = '(?:make|create|produce|compose|build|generate|cook(?: up)?|come up with|whip up|put together|lay down|craft|do|making|creating|producing|composing)';
const TO = '(?: (?:me|us|him|her|them|my (?:son|daughter|wife|husband|mum|mom|dad|friend|brother|sister|kids|girlfriend|boyfriend)))?(?: up)?(?: real quick| quickly)?';
const ONE = '(?:an?|one|some|another|two|three|four|five|a few|a couple(?: of)?|several|a bit of|a little(?: bit of)?|a piece of|a kind of|something like an?|my own|a new|the)';
// What may not stand between "make a" and "beat": then it is another thing that is made, or something that is there already.
const OTHER = one('of', 'for', 'about', 'to', 'from', 'that', 'which', 'where', 'with', 'without', 'on', 'by', 'at', 'into', 'like', 'than', 'if', 'when', 'is', 'are', 'was', 'be', 'sure', 'it', 'this', 'these', 'those', 'the', 'my', 'your', 'his', 'her', 'their', 'our', 'or', 'not', "don't", 'no',
  'videos?', 'play ?lists?', 'lyrics?', 'poems?', 'lists?', 'slides?', 'presentations?', 'pictures?', 'images?', 'photos?', 'posters?', 'logos?', 'covers?', 'websites?', 'apps?', 'pages?', 'documents?', 'essays?', 'emails?', 'reminders?', 'folders?', 'files?', 'notes?', 'plans?', 'games?', 'quiz(?:zes)?', 'reports?', 'alarms?', 'calls?', 'tables?',
  'backup', 'cop(?:y|ies)', 'screenshots?', 'heart', 'while', 'infinite', 'for-?', 'fruit', 'python', 'code', 'react', 'time', 'widgets?', 'heads?', 'race', 'running', 'title');
const GAP = `(?:(?!${OTHER}\\b)[\\w'&#./-]+,? ){0,9}?`;
/** Words that turn the thing into another one: a beat maker, a song list, a music video. */
const AFTER = `(?!-\\w)(?! ?-?(?:variables?\\b|(?:maker|making|machine|app|apps|game|games|player|program|website|site|page|store|shop|bot|quiz|video|videos|clip|clips|lists?|playlist|play ?list|library|folder|file names?|titles?|names?|lyrics?|texts?|requests?|recommendations?|suggestions?|ideas?|book|books|sheets?|notation|lessons?|teacher|taste|collection|album|albums|poster|cover|logo|festival|concert|tickets?|charts?|quotes?|poem|essay|contest|school|theory|genres?|history|streaming|subscription|visuali[sz]er|calendar|headphones|headset|headphone|earbuds|speakers?|pill|studio \\d|studio pro|solo|flex|by dre|contract|salad|soup|juice|label|counter|detector|louder|quieter|softer|stop|play|playing|pause|start playing|full ?screen|bigger|smaller|repeat|and dance|to think|animation|emoji|sticker|icon|symbol|chart|changes|record|pad|in (?:javascript|python|java|c\\+\\+|excel|word|html|css|rust|go|bash|powershell|code)|ready for|my (?:ringtone|alarm))\\b))`;

const SOUND = one('(?:back|drum|rap|type|hard|trap)?beats?', 'instrumentals?', 'bass ?lines?', '(?:drum|percussion|kick|hi-?hat|bass|synth|piano|chord|guitar|rhythm|snare|melody) (?:patterns?|loops?|grooves?|fills?|parts?|tracks?|riffs?|sequences?|rolls?|breaks?)', 'jingles?', 'ring ?tones?', 'sound ?tracks?', 'backing tracks?', '(?:play)?backing tracks?',
  '(?:background|intro|outro|theme|title|film|game|elevator|waiting|meditation|relaxing|menu|boss|hold|battle) (?:music|songs?|tunes?|melod(?:y|ies)|loops?|sound ?tracks?)', '(?:boss|battle|victory|main|title) themes?(?= for)', '(?:chord|harmonic) progressions?', 'melod(?:y|ies)', 'riffs?', 'arpeggios?', 'diss ?tracks?', 'lullab(?:y|ies)', 'fanfares?', 'anthems?', 'earcons?');
const SONG = one('songs?', 'tunes?', 'musi(?:c|cal) (?:pieces?|tracks?|loops?)', 'music', 'pieces? of music', '(?:piano|orchestral|classical) pieces?', 'sonatas?', 'waltz(?:es)?', 'symphon(?:y|ies)', 'nocturnes?', 'choruses', 'mixes?(?= (?:of|with) (?:drums|beats|synths))');
/** A track, a loop or an EP of something is music only when it is said what kind. */
const KIND = `(?:${GENRE}|${PLAYED}|instrumental|music|sad|happy|dark|chill|chilled|relaxing|calm|melodic|dreamy|atmospheric|aggressive|upbeat|\\d+[- ]?bpm|\\d+[- ]bar)`;
const TRACK = `(?:${KIND},? (?:[\\w'&-]+,? ){0,3}?(?:tracks?|loops?|grooves?|tunes?|numbers|chords|patterns?|bangers?|anthems?|drops?|build-?ups?|interludes?|stems?|samples?|demos?|remix(?:es)?|songs?|beats?|music|intros?|outros?))`;
const PURPOSE = `(?:for|under|behind|to go with) (?:my|the|our|an?|this|his|her) (?:[\\w'-]+ ){0,3}?(?:videos?|vlogs?|games?|podcasts?|intro|outro|films?|movies?|trailers?|ads?|adverts?|commercials?|presentations?|slide ?shows?|streams?|reels?|tik ?toks?|you ?tube|channel|website|app|project|short|documentary|cutscene|animation|theatre|play|radio show|brand|company)`;
const KEYED = '(?:\\b\\d{2,3} ?(?:bpm|beats per minute)\\b|\\bin (?:the key of )?[a-g](?:[- ]?(?:sharp|flat|#|b))? ?(?:minor|major|moll|dur)\\b|\\bas an? (?:wav|midi|mp3)\\b)';

const MAKES = re(`^${MAKE}${TO} (?:${ONE} )?(?:${GAP}(?:${SOUND}|${SONG})|${GAP}${TRACK})\\b${AFTER}`);
const THE = re(`^${MAKE}${TO} the (?!(?:next|last|first|previous|current)\\b)(?:${GAP})(?:${SOUND}|${SONG})\\b(?! (?:louder|quieter|longer|shorter|faster|slower|bigger|smaller|play|stop))${AFTER} ${PURPOSE}`);
const PLURAL = re(`^${MAKE}${TO} (?:good |great |nice |cool |your own )?(?:beats|music|songs|melodies|instrumentals)$`);
// "Write" is for words as well, so a song is written only when it says that it is to be heard. A melody always is.
const WRITES = re(`^(?:write|writing|program|sequence|arrange|record|design|play me)${TO} (?:${ONE} )?${GAP}(?:${SOUND.replace(/^\(\?:/, '(?:')}|${TRACK})\\b${AFTER}`);
const HEARD = re(`\\b(?:with|has|having|using) (?:an? |some |the )?(?:[\\w'-]+ ){0,3}?(?:${PLAYED}|beat|instrumental)\\b|${KEYED}|\\b(?:in|for|with) ${ENGINE}\\b`);
const COMPOSE = re(`^compos(?:e|ing)${TO} (?:${ONE} )?${GAP}(?:pieces?|scores?|themes?|preludes?|minuets?|fugues?|ballads?|marches|march|tracks?|intros?)\\b${AFTER}`);
// To need or to want a song is mostly to hear one. A beat, a bass line or a jingle is wanted to be made.
const WANT = "(?:i (?:really |just |also |urgently )?(?:need|want|require)|i(?:'d| would) like(?: to have)?|give me|get me|we need|we want|do me|my \\w+ needs|(?:it|there|he|she) needs|i'm looking for|i am looking for|i want to have)";
const WANTED = one('(?:back|drum|rap|trap)?beat', 'instrumentals?', 'bass ?lines?', '(?:drum|percussion|bass|synth|piano|chord|guitar) (?:patterns?|loops?|grooves?|fills?|riffs?)', 'jingles?', 'backing tracks?', 'chord progressions?', 'melod(?:y|ies)', 'riffs?', 'beats(?= (?:for|to rap|in|at))', 'theme (?:song|tune|music)', 'sound ?track');
const WANTS = re(`^${WANT} (?:${ONE} )?${GAP}${WANTED}\\b${AFTER}(?! (?:to|for) (?:relax|stud|sleep|work|listen|fall|jog|run|danc|chill|focus|concentrat|train))`);
const WANTS_FOR = re(`^${WANT} (?:${ONE} )?${GAP}(?:${SOUND}|${SONG}|${TRACK})\\b${AFTER}[^]*(?:${PURPOSE}|${KEYED}|\\b(?:in|for) ${ENGINE}\\b)`);
/** Only the name of it, with a number that nobody says who wants to hear something: "lo-fi beat, 80 bpm, A minor". */
const NAMED = re(`^(?:an? |one )?${GAP}(?:beat|instrumental|bass ?line|drum loop|melody|${TRACK})\\b${AFTER}[^]*${KEYED}`);
const BARE = re(`^(?:an? |one )(?:[\\w-]+ ){0,3}?${GENRE} (?:beat|instrumental|loop|bass ?line)$`);

// From something they sang or recorded
const SUNG = "(?:humming|hums?|whistling|whistles?|beat-?box(?:ing)?|singing|tapping|vocals?|acapella|a cappella|melody|voice memo|recorded (?:melody|tune))";
const TURNS = re(`^(?:turn|convert|transform|make|change|develop|build)\\b(?:(?!\\b(?:text|words|lyrics)\\b)[^]){0,60}?(?:\\b${SUNG}\\b|${FILE}|${SCORE})[^]{0,40}?\\b(?:into|to|in to|in)\\b (?:an? |some |the |one )?(?:[\\w'&-]+ ){0,4}?(?:beats?|songs?|tracks?|instrumentals?|melod(?:y|ies)|bass ?lines?|music|loops?|tunes?|midi(?: notes| file)?|remix)\\b(?! (?:text|note)s?)`);
const OUT_OF = re(`^${MAKE}${TO} (?:${ONE} )?${GAP}(?:${SOUND}|${SONG}|${TRACK}|remix) (?:out of|from|based on|of|with|over|to|around) (?:the |my |this |that )?(?:[^]{0,40}\\b${SUNG}\\b|${FILE}|${SCORE})`);
const UNDER = re(`^(?:put|add|lay|write|set|give|make|create)\\b (?:an? |some |the )?(?:[\\w'&-]+ ){0,4}?(?:${PLAYED}|beats?|instrumentals?|chord progression|accompaniment|backing)\\b(?: [\\w'-]+){0,3}? (?:to|under|behind|over|on|beneath|for|around|that fits?|which fits?) (?:the |my |this )?(?:[^]{0,30}\\b(?:humming|singing|acapella|vocals?|voice memo)\\b|${FILE})`);

// What is in a file. "What key is this song in" is about what plays, and only a file can be looked into.
const THING = `(?:${FILE}|[\\w()'-]+\\.midi?\\b|\\b(?:this|that|the|my|these) (?:\\w+ )?(?:wavs?|mp3s?|midis?|(?:audio|sound|midi|wav|mp3|music|song|beat) ?files?|loops?|samples?)\\b)`;
const ABOUT = '\\b(?:tempo|bpm|beats per minute|key(?! (?:points?|takeaways?|ideas?|facts?|messages?|words?|phrases?|figures?|findings))|chords?|scale|pitch|time signature|tonality|how fast)\\b';
const ASKS = re(`^(?:what|which|how|tell me|find|find out|detect|get|check|give me|analy[sz]e|show me|figure out|work out|determine|look up|recogni[sz]e|measure|i need|i want to know|do you know|is)\\b`);
const LOOKS = re(`^(?:analy[sz]e|explain|describe|break down|go through|take apart|look (?:at|into)|tell me (?:about|what(?:'s| is) in)|what(?:'s| is)(?: happening| going on)? in|what (?:notes|instruments|tracks|chords) (?:are|is) (?:in|on|used in))\\b[^]*(?:[\\w()'-]+\\.midi?\\b|\\bmidi (?:file|track|clip|song)\\b|\\b(?:this|that|my) midi\\b)`);

const QUESTION = /^(?:how|what|why|who|when|where|which|is|are|do|does|did|should|has|have|was|were|am|will it|can (?:i|anyone|people|it|he|she|they|bob)|could i|tell me (?:how|what|why|about|if)|explain (?:how|what|why|to)|show me how|teach me|learn|do you know)\b/i;
const NO = /^(?:don't|do not|never|not|no need|stop|quit|cancel|forget|remind|play|put on|listen|search|find|google|open|buy|order|download|send|write (?:an?|the) (?:e?-?mail|essay|letter|report|article|story|review|post|message)|e-?mail|text|message|tell|call|ask|schedule|remember|translate|summari[sz]e|read|delete|move|rename)\b/i;
/** Another assistant or site is to do it. */
const ELSEWHERE = /\b(?:in|on|with|using|via|by) (?:suno|udio|aiva|soundraw|mubert|chat ?gpt|gemini|copilot|spotify|you ?tube(?: music)?|apple music|canva|capcut|tik ?tok)\b(?! (?:videos?|channel|intro|clips?|shorts?))/i;
/** More than one thing is wanted, and only the first of them is music: that is for those who plan. */
const ALSO = /(?:,| and| then| but)+ (?:then |also |please )?(?:send|e-?mail|text (?:it|him|her|them|my)|message|post|upload|share|publish|remind|search|google|buy|order|book|call (?:him|her|my|mum|mom|dad)|delete|close|shut|turn (?:off|on)|(?:write|make|create|draw|design) (?:me )?(?:an?|the) (?:[\w-]+ ){0,2}?(?:e?-?mail|letter|essay|report|slides?|presentation|video|poster|website|cover|picture|image|logo|page|document|spreadsheet|poem))\b/i;
const HANDS = new RegExp(`^(?:make|create|add|record|insert|do) (?:an? |another |the )?(?:new |empty |blank |second |midi |audio )*(?:track|channel|pattern|clip|project|instrument|scene|region)\\b`, 'i'); // a click in a window that is open

/** Whether one part of a sentence asks for it. */
function asks(s) {
  if (!s || HANDS.test(s)) return false;
  if (LOOKS.test(s) || (ASKS.test(s) && re(ABOUT).test(s) && re(THING).test(s) && !/\b(?:press|shortcut|hotkey|play|transcri|summar)/i.test(s))) return true;
  if (QUESTION.test(s) || NO.test(s)) return false;
  const adds = UNDER.test(s);
  if (adds) return !re(`\\b(?:in|on) ${ENGINE}\\b`).test(s);
  if (TURNS.test(s) || OUT_OF.test(s)) return !/\b(?:article|text|essay|e-?mail|poem|document|story|ringtone)\b/i.test(s.replace(/\b(?:into|to) an? ringtone\b/, 'ringtone'));
  if (/\bring ?tones? (?:from|out of|of)\b|\b(?:lyrics|words) (?:only|for)\b|\bonly (?:the )?(?:lyrics|words)\b|\bjust (?:the )?(?:lyrics|words)\b|\blike a (?:rolling|broken)\b/i.test(s)) return false;
  if (WRITES.test(s) || COMPOSE.test(s) || THE.test(s)) return true;
  if (/^(?:write|writing)\b/i.test(s)) return re(`^(?:write|writing)${TO} (?:${ONE} )?${GAP}(?:${SONG})\\b${AFTER}`).test(s) && HEARD.test(s);
  if (/^(?:do|making|creating) (?:the|some)\b/i.test(s) && !re(`${TRACK}|${SOUND}`).test(s)) return false;
  const the = re(`^${MAKE}${TO} the\\b`).test(s);
  return (!the && MAKES.test(s)) || WANTS.test(s) || WANTS_FOR.test(s) || NAMED.test(s) || BARE.test(s);
}

/** What comes before the wish itself: "I'm filming my cat, make a funny tune for it". */
const BEFORE = /^(?:i|i'm|i'll|i've|i am|we|we're|my|our|it's|it is|he|she|there's|the|this|for|as|because|since|ok|if|today|tomorrow|tonight)\b/i;

/** What opens a podcast or a radio show is heard and not seen: music, to which somebody then speaks. */
const ON_AIR = /^(?:make|create|produce|compose|design|build|generate|i need|i want|i would like|i'd like)(?: me| us)? (?:an?|some|the) (?:[\w'-]+ ){0,4}?(?:(?:podcast|radio(?: show)?) (?:intros?|outros?|openers?|openings?|stings?)|(?:intros?|outros?|openers?|openings?|stings?) (?:for|to|of) (?:(?:my|our|the|a|his|her|their) )?(?:[\w'-]+ ){0,3}?(?:podcasts?|radio(?: show)?))\b(?!.*\b(?:text|script|words|video|film|animat\w+|visual|moving|gif|clip|logo)\b)/i;
const onAir = (text) => ON_AIR.test(String(text || '').replace(/^(?:(?:hey |ok(?:ay)? )?bob[, ]+|please |(?:can|could|would|will) you (?:please )?)+/i, '').replace(/[’]/g, "'")) && !/\bvideo podcast\b/i.test(text);

/** @returns whether a sentence plainly asks for music to be made, or for a file of music to be looked into */
function wants(text) {
  const said = String(text || '');
  if (said.length < 6 || said.length > 900) return false;
  const s = plain(said);
  if (onAir(said) && !ELSEWHERE.test(s) && !ALSO.test(s)) return true;
  if (ELSEWHERE.test(s) || ALSO.test(s)) return false;
  // "Can you make beats?" asks what he can do, and its politeness may be gone before it gets here. "Make some beats" is a wish.
  if (PLURAL.test(s)) return false;
  if (/\bhelp me\b/i.test(said) && re(`\\b(?:in|with) ${ENGINE}\\b`).test(s)) return false; // they do it themselves, and ask how
  if (asks(s)) return true;
  const parts = s.split(/[.!?;]+ |, (?:and |so |but )?(?=\S)| and (?=(?:i |we )?(?:need|want|make|create|compose|produce|turn|write)\b)| so (?=(?:i |we |please |can |could |make |create ))/).map((p) => plain(p));
  if (parts.length < 2 || NO.test(s) || QUESTION.test(s)) return false;
  const at = parts.findIndex(asks);
  return at > 0 && at < 4 && parts.slice(0, at).every((p) => !p || BEFORE.test(p) || p.split(' ').length < 3);
}

// --- going on with what was made ---------------------------------------------------------------------------------------------
// Things of the PC and of the day that are made, added and turned as well
const FOREIGN = /\b(?:lists?|reminders?|meetings?|calendar|diary|timers?|alarms?|e?-?mails?|lights?|lamps?|wallpaper|desktop|phone calls?|a call|call (?:him|her|them)|fonts?|text size|windows?|tabs?|screens?|pages?|slides?|pictures?|photos?|images?|folders?|chrome|browser|apps?|cells?|rows?|columns?|tables?|documents?|volume|brightness|milk|bread|eggs|cart|basket|events?|appointments?|notes? to|contacts?|spread ?sheets?|presentation|website|shopping|bluetooth|wi-?fi|computer|pc|laptop|heating|thermostat|password|break(?= (?:from|at|in my))|spotify|youtube|play ?list|cursor|mouse|keyboard|colou?rs?|headings?|paragraphs?|sentences?|poster|logo|model|fox|bridge (?:over|across|to)|doorbell)\b/i;
const IDIOM = /\b(?:take (?:a|the|your) (?:break|lead|part|hint|stairs)|(?:have|need|give me|get) a break|drop me|(?:turn|go|move) (?:left|right)|beat (?:him|her|them|me|the)|key (?:points?|takeaways?|facts?)|lead (?:the|me|time)|take part|strings attached|the bass player|next|previous|resume|pause)\b/i;
/** The speakers, not the piece */
const SPEAKERS = /^turn (?:it|this|that) off\b|^(?!make the (?:song|track|beat) )(?:(?:turn|make|put|set) (?:it|that|this|(?:the |this )?(?:music|sound|song|volume|audio)) (?:all the way |a (?:little|bit|little bit) |much )?(?:down|up|off|on|louder|quieter|to \d+(?: ?%| percent)?)(?: (?:a (?:bit|little)|again|please))*$)|^(?:play|stop|pause|skip|mute|unmute|next|louder|quieter|softer|again|repeat|shuffle)(?: it| this| that| the (?:song|music))?$/i;

const PART = re(`\\b(?:the |a |an |some |more |less |no |another |my |those |its |other |second |extra |without |with |only |just )?(?:[\\w-]+ )?(?:${PLAYED}|beat|rhythm|effects|reverb|delay|echo|distortion|swing|side-?chain|sub|mix|master(?:ing)?|stems?|midi|bpm|tempo|octaves?|semi-?tones?|half steps?|bars|(?<=(?:more|fewer|another|extra|new|add|without|less) )instruments?|autotune|vinyl crackle|crackle|fills?|rolls?|adlibs?)\\b`);
const SECTION = /\b(?:the|an?|another|every|each|second|first|last|longer|shorter|no|without) (?:[\w-]+ ){0,2}?(?:intro|outro|verse|chorus|hook|bridge|drop|break ?down|build[- ]?up|pre-?chorus|ending|break|middle part|part|section|transition|key change)\b/i;
const NOTE = /\b(?:to|in|into) (?:the key of )?[a-g](?:[- ]?(?:sharp|flat|#|b))? ?(?:minor|major|moll|dur)\b|\b(?:another|a different|a higher|a lower|a minor|a major) key\b/i;
const LIKE = '(?:slow|fast|dark|bright|happi|happy|sad|hard|soft|long|short|warm|cold|old|new|fat|punchi|clean|dirti|rough|smooth|simpl|calm|chill|mood|groovi|funki|catchi|epic|deep|high|low|tight|loos|dreami|aggressiv|heavi|light|full|thin|big|small|loud|quiet|jazz|jazzi|sadd|fatt|bigg|dimm|weird|spac|wid|busi|gentl|nice|good|bett|crazi|scari|wild)';
const MORE = `(?:${LIKE}(?:er|ier|r)|(?:more|less|not (?:so|as)|too) (?!than\\b)[\\w-]+|better|older)`;
const SMALL = '(?:(?:a (?:little|bit|little bit|tiny bit|lot|touch)|much|way|even|slightly|quite a bit|sound|sounds|feel|be|just|all) )*';
/** Said alone, these are as likely about Bob's voice or the speakers. */
const ALONE = /^(?:(?:a (?:little|bit|little bit)|much|even|slightly) )*(?:slower|faster|louder|quieter|bigger|smaller|longer|shorter|higher|lower|better|softer|(?:more|less|too) (?:slowly|quickly|loud|light))$/i;
const LOOKS_LIKE = new RegExp(`^(?:make|have|let|give) (?:it|that|this|the (?:whole )?(?:song|track|beat|thing|loop|piece|melody|tune|music)) ${SMALL}(?:${MORE}|sound|less|more|like|feel)\\b`, 'i');
const JUST_MORE = new RegExp(`^${SMALL}${MORE}(?:,? (?:and|but|with) ${SMALL}(?:${MORE}|[\\w ]+))*$`, 'i');
const LENGTH = /\b(?:\d+|one|two|three|four|five|half an?|ten|fifteen|thirty|sixty|ninety|a) ?-?(?:minutes?|seconds?|mins?|secs?|bars|bpm|beats per minute)\b/i;
const FORM = /\b(?:stems?|midi|wavs?|mp3|flac|project file|instrumental|loop|acapella|sheet music|score)\b/i;
const VERB = /^(?:make|give|add|remove|take|change|turn|put|move|try|use|swap|replace|loop|repeat|extend|shorten|lengthen|cut|drop|lose|kill|mute|solo|transpose|pitch|shift|tune|speed|slow|double|halve|bring|let|start|end|begin|finish|fade|keep|leave|lower|raise|boost|reduce|increase|get rid of|throw|switch|pan|quanti[sz]e|humani[sz]e|vary|save|export|render|split|have|do|set|tone|crank|mix|master|layer|write|pull|push|introduce|include|insert|combine|simplify)\b/i;

/** @returns whether a sentence is about the piece in `made`, which is the newest thing that was made */
function follows(text, made) {
  if (!made || !text || String(text).length > 400) return false;
  const s = plain(text).replace(/^(?:but|or|instead|again|(?:the )?same(?: thing| again| one)?,?(?: but)?) /, '');
  if (!s || FOREIGN.test(s) || IDIOM.test(s) || SPEAKERS.test(s) || ALONE.test(s) || ELSEWHERE.test(s) || /^(?:don't|do not) (?:make|change|do) (?:anything|it)\b/i.test(s)) return false;
  if (QUESTION.test(s)) return false;
  const about = PART.test(s) || SECTION.test(s) || NOTE.test(s) || /\b\d{2,3} ?(?:bpm|beats per minute)\b/i.test(s);
  const it = /\b(?:it|this|that|the (?:song|track|beat|loop|piece|tune|whole thing|music))\b/i;
  if (/^(?:the )?[\w-]+(?: and (?:the )?[\w-]+)?(?: only| alone)?$/.test(s) && /\b(?:only|just|alone)\b/i.test(text) && about) return true;
  if (VERB.test(s)) {
    if (about) return !/\b(?:vocals?|sounds?|bells?|keys|organ|horns?|parts?|bars|instruments?)$/i.test(s) || !/^(?:do|have|start|let|save|set)\b/i.test(s);
    if (LOOKS_LIKE.test(s)) return !/\b(?:easier|cheaper|safer)\b/i.test(s);
    if (/^(?:transpose|humani[sz]e|quanti[sz]e|loop|remix|master|extend|shorten|lengthen|repeat) (?:it|this|that|the (?:song|track|beat|loop|piece))\b/i.test(s) || /^transpose\b/i.test(s)) return true;
    if (it.test(s) && LENGTH.test(s)) return true;
    if (/^(?:slow|speed) (?:it|this|that|the (?:song|track|beat|loop)) (?:down|up)\b/i.test(s)) return true;
    if (it.test(s) && FORM.test(s)) return true;
    if (/^(?:give me|save|export|get me) (?:the |an? )?(?:\w+ )?(?:stems|midi|wav|mp3|flac)(?: files?| version)?$/i.test(s)) return true;
    if (/^(?:put|make|get|save|export|move) (?:it|this|that|the (?:song|track|beat|loop))\b/i.test(s) && re(`\\b(?:in|into|to|for|an?) ${ENGINE}\\b`).test(s)) return true;
    if (/^(?:make|give me|try|do) (?:another|a second|two more|three|two|an? [\w-]+) (?:versions?|variations?|takes?|remix)\b/i.test(s)) return true;
    return /^(?:make|change) the (?:beat|song|loop|track|tune) /i.test(s) && new RegExp(MORE, 'i').test(s);
  }
  // Without a verb: "the hats are too loud", "without the melody", "only the stems", "slower and darker", "same but at 140 bpm"
  if (/^(?:without|with|only|just|no|more|less|fewer|same|another|the|a bit|a little|much|its|it|not so much|not as much|too much|too many|i want|i need|i'd like|i would like|i don't like|i want to have|now|in|at)\b/i.test(s)) {
    if (/^the\b/i.test(s)) return about && /\b(?:is|are|should|needs?|sounds?|could|must|comes?|has to|have to|drags?|clash(?:es)?|too|don't|doesn't|isn't|aren't)\b/i.test(s) && !/\b(?:key|sound|keys|bells?) (?:is|are) (?:on|in|under|broken|gone|missing|not working|off)\b/i.test(s);
    if (/^it\b/i.test(s)) return new RegExp(`^it (?:is|should be|should|needs|sounds|could be|must be|has to be)\\b.*(?:${MORE}|\\bmore\\b|\\bless\\b)`, 'i').test(s) && (about || /\b(?:sounds?|slower|faster|darker|happier|sadder)\b/i.test(s));
    if (about || (/^(?:only|just|another|same)\b/i.test(s) && FORM.test(s))) return true;
    if (/^another (?:version|variation|take|one but)\b/i.test(s)) return true;
  }
  if (JUST_MORE.test(s) && s.split(' ').length < 9) return !/\b(?:time|money|info|information|details?|results?|than|of|please)\b/i.test(s);
  return false;
}

module.exports = { wants, follows, plain, onAir };
