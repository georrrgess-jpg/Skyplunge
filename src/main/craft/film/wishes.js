'use strict';
// Is a sentence a wish for the film tool (a cut from their own clips) or for the sound tool (work on a recording)? Told from
// the words alone, since both begin to work at once. So a wish has to name three things: what is to be done, that it is done to
// something of theirs, and that this is moving pictures or a recording. What names less ("make it louder", "make a video
// of a cat", "clean up my desktop") is somebody else's or the model's, which can still call for the tool.
const { Opened } = require('../../opening');

const some = (...alts) => `(?:${alts.join('|')})`;
const re = (s) => new Opened(s, 'i');

// --- the sentence, made plain ------------------------------------------------------------------------------------------------
/** What the speech recogniser makes of names and kinds of files. */
const SPELT = [
  [/[‘’]/g, "'"], [/[“”"]/g, ''], [/\bda ?vinci\b/gi, 'davinci'], [/\bcap ?cut\b/gi, 'capcut'], [/\bpod ?casts?\b/gi, (m) => (/s$/i.test(m) ? 'podcasts' : 'podcast')], [/\bm\.? ?p\.? ?(?:3|three)\b/gi, 'mp3'], [/\bm\.? ?p\.? ?(?:4|four)\b/gi, 'mp4'],
  [/\b(?:the|that|this|those|these|an?) ((?:[\w'-]+ ){0,3}?[\w'-]+) (?:that |which )?(?:i|we)(?:'ve| have)? (?:just |already )?(?:recorded|made|filmed|shot|took|exported|captured|did)\b(?: (?:yesterday|today|earlier|last \w+|this \w+|just now|on my phone))*/gi, 'my $1'], // by this it is theirs
  [/\b(?:wave|w a v|dot wav)(?= files?\b)/gi, 'wav'], [/\bs\.? ?r\.? ?t\b/gi, 'srt'], [/\b(?:9|nine)(?: ?(?::|x|by|to) ?| )(?:16|sixteen)\b/gi, 'vertical'], [/\bvoice[- ]?(?:over|note|memo)/gi, (m) => m.replace(/^voice[- ]?/i, 'voice ')], [/\bsub[- ]titles?\b/gi, 'subtitles'], [/\btik tok\b/gi, 'tiktok'], [/\s+/g, ' '],
];
const HI = /^(?:(?:hey|hi|hello|ok(?:ay)?|so|and|now|well|then|also|alright|all right|right|great|cool|nice|perfect|good|thanks|actually|please|bob|buddy|um+|uh+|yeah|yes)\b[\s,.!:-]*)+/i;
const NICE = /^(?:(?:(?:can|could|would|will) (?:you|we)|would you mind|i(?:'d| would) (?:like|love) (?:for )?you to|i (?:want|need) you to|you (?:can|could|should)|go ahead and|let's|try to|please|maybe|just|quickly|kindly|also|now|then|and|start to|be so kind and)\b[\s,]*)+/i;
const BYE = /(?:[\s,]+(?:please|thanks|thank you|bob|now|for me|if you can|if you could|if possible|when you have (?:time|a moment)|real quick|quickly|right away|today|ok(?:ay)?))+$/i;
const ASKS = /^(?:how|what|what's|why|when|where|who|which|whose|is|are|was|were|am|do (?:you|i|we|they|the|these|those|my)|does|did|has|have (?:you|i|we|they)|had|should|shall|may|can i|could i|will (?:it|the|this|that)|(?:can|could) (?:it|the|this|that|resolve|audacity|premiere|capcut)|explain|tell|teach|show|help|describe|remind|find|search|look|google|open|play|watch|listen|don't|do not|never|stop|cancel|forget|press|click|hit|type|select|go to|send|upload|post|share|email|write to)\b/i;

/** The wish alone, without the politeness around it, or '' for a question, a ban and what is no sentence. */
function plain(text) {
  let t = typeof text === 'string' && text.length < 400 ? text.trim() : '';
  for (const [from, to] of SPELT) t = t.replace(from, to);
  t = t.replace(HI, '').replace(/^(?:can|could|may) (?:i|we) (?:please |also )*(?:have|get)\b/i, 'please give me').replace(/ (?:so (?:that )?(?:i|we) can|because|since) .*$/i, '');
  const asked = NICE.exec(t);
  t = t.replace(NICE, '').replace(/[\s.!?]+$/, '').replace(BYE, '').replace(/[\s,.]+$/, '');
  return !t || ASKS.test(t) || (/\?\s*$/.test(text) && !asked) ? '' : t;
}

// --- what is worked on -------------------------------------------------------------------------------------------------------
const NOT_IT = "(?!'s| ?-| (?:folders?|names?|titles?|descriptions?|notes?|scripts?|covers?|thumbnails?|playlists?|lists?|cards?|games?|calls?|chats?|players?|lessons?|tutorials?(?: about| please)|settings|summar\\w+|transcripts?|ideas?|topics?|questions?|outlines?|agenda|invitation|website|page|links?|tabs?|windows?|editor|app|program|software|equipment|studio|conference)\\b)";
const FILM_FILE = '\\S*[\\w)\u00c0-\uffff]\\.(?:mp4|mov|mkv|avi|m4v|webm|mts|wmv)\\b', SOUND_FILE = '\\S*[\\w)\u00c0-\uffff]\\.(?:mp3|wav|m4a|flac|ogg|opus|aac|wma|aiff?)\\b';
const CLIPS = `${some('(?:video |film |movie |gopro |drone |phone |raw |screen )?(?:clips|footage)', 'videos', 'video files?', 'movie files?', '(?:raw |phone |drone |gopro )?(?:shots|takes)', FILM_FILE)}\\b${NOT_IT}`;
const VIDEO = `${some('videos?', 'clips?', 'footage', 'films?', 'movies?', 'vlogs?', 'screencasts?', 'timelapses?', 'reels?', FILM_FILE)}\\b${NOT_IT}`;
const RECORDING = `${some('voice (?:recordings?|memos?|notes?|over)', '(?:audio|sound|wav|mp3|m4a|flac) (?:recordings?|files?|tracks?)', '(?<!screen )(?<!video )recordings?', 'podcasts?(?: episodes?)?', '(?<!video )episodes?', 'narration', 'dictation', 'audio ?books?(?: files?)?', SOUND_FILE)}\\b${NOT_IT}`;
const WORDS = "(?:(?!(?:and|then|to|into|from|for|with|of|about|like|that|which|under|behind|over|in|on|at|as|or|so)\\b)[\\w'&-]+ ){0,4}?"; // a few words before the thing itself
const THEIRS = '(?:all (?:of )?)?(?:my|our|the|these|those|this|that|both|his|her|their|all|every|each)(?: (?:two|three|four|five|six|seven|eight|nine|ten|\\d{1,3}))? ';
/** Recorded play, talks and streams: a film can be cut from them, though by the word alone they might be sound. */
const SCREENED = `${some('(?:gaming|game|gameplay|stream|streaming|screen|zoom|meeting|dashcam|camera|match) recordings?', 'streams?', 'gameplay', 'screen captures?')}\\b${NOT_IT}`;
const mine = (what, file) => some(`${THEIRS}${WORDS}${what}`, `(?:[\\w-]+ ){0,3}${file}`); // by name, a file needs no "my"
const MY_CLIPS = mine(CLIPS, FILM_FILE), MY_VIDEO = mine(VIDEO, FILM_FILE), MY_SOUND = some(mine(RECORDING, SOUND_FILE), `episode (?:number )?(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\b`), MY_ANY = some(MY_CLIPS, MY_VIDEO, `${THEIRS}${WORDS}${SCREENED}`);

/** What belongs to the open window, the web, the calendar or to paper, whatever else is said. */
const ELSEWHERE = re(some(
  '(?<!\\b(?:my|our) )\\byou ?tube video\\b', '\\bplay ?head\\b', '\\b(?:slides?|presentation(?! (?:video|recording))|power ?point|deck|essay|paragraph|e-?mail|spread ?sheet|pdfs?)\\b', '\\b(?:to-?do|shopping|task) list\\b|\\bmy (?:list|calendar|tasks|agenda)\\b', '\\bfull ?screen\\b', '\\bwatch(?:ing)?\\b(?! ?time)',
  '\\b(?:layer|node|media pool|bin|adjustment)\\b', '\\bwith (?:ai|artificial intelligence|sora|veo|runway)\\b', '\\bvolume (?:of|on) (?:my|the|this) (?:pc|computer|laptop|speakers?|headphones)\\b', '\\b(?:next to|beside) the\\b.*\\b(?:browser|window)\\b'));
/** Said of a window with an editor in it, not of a file. */
const IN_EDITOR = /\b(?:right |just )?here(?: (?:in|on)\b.*)?$|\bon (?:v|a|track|video track|audio track) ?\d\b|\bat this (?:point|spot|frame)\b/i;

// --- films -------------------------------------------------------------------------------------------------------------------
const RESULT = some('(?:short |home |little |new )?(?:film|video|movie)', '(?:highlights?|sizzle|show|demo|video|instagram|insta|travel|wedding|holiday)(?: |-)?reels?', 'highlights?(?: (?:video|film|clip|cut))?', 'montages?', 'trailers?', 'teasers?', 'reels?', 'shorts?', '(?:recap|promo|after|travel|birthday|holiday|wedding|family|training|product|music|review|event|summary|instagram|tiktok|youtube|vertical)[- ]?(?:video|film|movie|clip|short)s?', 'tiktoks?', 'edits?', 'recap', 'vlog', 'compilation', 'super ?cut', 'best[- ]of', '(?:rough|first|final|director\'s|short|long|new|clean|fine) (?:cut|edit|assembly)', 'time ?-?lapse', '(?:(?:davinci|resolve|premiere|pro|final cut|editing) )*(?:timeline|sequence|project|xml|fcp ?xml|edl)');
const MAKE = '(?:make|create|build|put together|cut|edit|produce|assemble|give me|do|compile|prepare|get me|generate|knock together|whip up|throw together|i (?:need|want|would like)|i\'d like)';
const VERTICAL = '(?:vertical|portrait|square|tiktoks?|instagram|insta|(?:youtube )?shorts?|reels?|stories|story|upright|snapchat)';
const SUBS = '(?:subtitles?|captions?|srt(?: files?)?|vtt(?: files?)?|closed captions)';
const SOUNDLESS = "(?:silences?|pauses?|dead air|gaps|quiet (?:parts|bits)|ums?(?: and (?:the )?(?:ah|uh|er)s)?|uhs?|filler(?: words)?|breaks|awkward \\w+|bloopers?|mistakes|retakes?|bad takes?|boring (?:parts|bits)|shaky (?:parts|bits))";
const LENGTH = '(?:(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty-?five|sixty|ninety|half a|couple of|few|half|\\d+)[ -]?)+(?:seconds?|secs?|minutes?|mins?|hours?)';
const PIECE = `(?:(?:the )?(?:very )?(?:first|last|opening|final) (?:${LENGTH}|bit|part|few seconds|second|minute|scene)|${LENGTH}|the (?:beginning|start|end|ending|intro|outro|opening)|both ends|everything (?:before|after) .+)`;
const FILMS = [
  // a film from clips: "make a montage out of my surfing clips"
  re(`^${MAKE}(?: me| us| up)? (?:(?:an?|the|some|one|two|three|another) )?(?:(?!of\\b|from\\b)[\\w'-]+ ){0,6}?${RESULT}\\b.* (?:from|out of|of|with|using|for|in|on)\\b(?=.*${MY_CLIPS})`),
  re(`^${MAKE}(?: me| us)? (?:an?|the|some|two|three|four|five|\\d) (?:(?!of\\b|from\\b)[\\w'-]+ ){0,5}?${some('(?:vertical|square|short|subtitled) (?:one|cut|edit)', 'version', RESULT)} (?:of|from|out of)\\b(?=.*${MY_VIDEO})`),
  re(`^(?:cut|edit|turn|make|compile|assemble|combine|join|merge|stitch|splice|string|put|bring|glue|mix|piece|weave)\\b(?: together)? ${MY_CLIPS}.*\\b(?:together|(?:in)?to (?:an?|one|a single)\\b(?!.*\\b(?:folder|list|zip|playlist)\\b))`),
  re(`^(?:cut|combine|join|merge|stitch|splice|assemble|glue|string)\\b(?: together)? ${MY_CLIPS}(?!.*\\b(?:to|into) (?:the|my|a) (?:\\w+ )?(?:folder|recycle|bin|desktop|drive)\\b)(?!.*\\bpaste\\b)`),
  re(`^(?:edit|recut|re-cut|re-edit) ${MY_VIDEO}`),
  re(`^(?:cut|take|pull|collect|pick|gather|put|get)\\b(?: out| together)? (?:all )?(?:the |our |my )?(?:[\\w'-]+ ){0,3}?(?:moments|parts|scenes|shots|bits|goals|plays|kills|highlights|takes|tricks)\\b(?: together)? (?:out of|from|of|in) (?:.*?)${MY_ANY}.* (?:together|(?:in)?to (?:an?|one) .*\\b${RESULT})\\b`),
  re(`^(?:cut|trim|condense|turn|edit|shorten|boil|make)\\b(?: down)? ${MY_ANY}(?: down)? (?:in)?to (?:an? |one |some |the )?(?:[\\w'-]+ ){0,4}?${RESULT}\\b`),
  re(`^(?:turn|make|cut|convert|reframe|crop|change|resize|transform)\\b ${MY_VIDEO}.*\\b(?:(?:in)?to|for|as|fit|down)?\\b.*\\b(?:${VERTICAL}|${RESULT}|gif)\\b`),
  re(`^fade (?:.*? )?${MY_VIDEO}`), re(`^(?:speed up|slow down) (?:my|our) ${WORDS}${VIDEO}`),
  re(`^(?:remove|cut|take|delete|leave|drop)\\b(?: out)? the (?:first|second|third|fourth|fifth|last|\\d+(?:st|nd|rd|th)) (?:clip|shot|scene|part)(?: out)? (?:of|from|in) ${MY_VIDEO}`),
  // shorter
  re(`^(?:trim|cut|shorten|chop|clip|snip|condense|tighten|get) (?:down )?${MY_VIDEO}.*\\b(?:down to|to|by|under|from|between)\\b (?=.*(?:\\d|${LENGTH}|\\bhalf\\b))(?!.* folder\\b)`),
  re(`^(?:trim|shorten|tighten up|tighten) (?:down |up )?${MY_VIDEO}`),
  re(`^(?:trim|cut|chop|take|remove|delete|snip|clip|get rid of|lop)\\b(?: off| out| away)? ${PIECE}(?: off| out)?(?: (?:of|off|from|in|at))+ ${MY_VIDEO}`),
  re(`^(?:trim|cut|chop|take|remove|delete|snip|edit|get rid of|clean)\\b(?: off| out| away| up)? (?:all )?(?:of )?(?:the |my |any )?(?:[\\w-]+ ){0,2}?${SOUNDLESS}\\b.* (?:of|off|from|in|out of|between) (?:.*?)${MY_VIDEO}`),
  // words in the picture, music, colour, calm
  re(`^(?:add|put|burn|hard-?code|embed|make|create|generate|write|give(?: me)?|produce|get me|i (?:need|want)|do)\\b(?!.*\\b(?:turn(?:ed)? on|live)\\b)(?: me)? (?:(?!of\\b|on\\b)[\\w'-]+ ){0,5}?${SUBS}\\b.* (?:on|onto|to|in|into|for|of|from|under)\\b(?: \\w+){0,3}? ?${MY_VIDEO}`),
  re(`^(?:subtitle|caption|add subtitles to|give) ${MY_VIDEO}(?: (?:some )?${SUBS}| (?:in|for|with)\\b.*|$)`),
  re(`^(?:add|put|lay|mix|place|set)\\b (?:(?!on\\b)[\\w'-]+ ){0,5}?(?:music|song|soundtrack|track|tune|beat|voice over|narration|sound effects?|\\S+\\.(?:mp3|wav|m4a))\\b.* (?:under|underneath|to|behind|on|onto|over|into|in|for|below|beneath)\\b (?:.*?)${MY_VIDEO}`),
  re(`^(?:cut|edit|put|set|sync|time|match) ${MY_VIDEO} to (?:the |some |a |my )?(?:\\w+ )?(?:music|beat|beats|song|track|rhythm|\\S+\\.(?:mp3|wav|m4a))\\b`),
  re(`^(?:edit|cut|turn|make) ${MY_CLIPS} (?:in)?to something\\b`),
  re(`^(?:get|prepare|set up|lay out|arrange) ${MY_VIDEO} (?:.* )?(?:timeline|davinci|resolve|premiere|rough cut)\\b`),
  re(`^set ${MY_VIDEO} to (?:music|a song|some)\\b`),
  re(`^(?:add|put) (?:(?!on\\b)[\\w'-]+ ){0,5}?(?:titles?|title card|transitions?|intro|outro|credits|fade[- ]?(?:in|out)|text|lower thirds?|zooms?|effects?)\\b.* (?:to|between|in|into|at|over)\\b (?:.*?)${MY_VIDEO}`),
  re(`^(?:colou?r(?:[- ](?:grade|correct|match))?|grade|stabili[sz]e|steady|reframe|denoise|sharpen|brighten(?: up)?|de-?shake)\\b ${MY_VIDEO}`),
  re(`^(?:fix|match|correct|improve|do|adjust|even out|make)\\b (?:the )?(?:colou?rs?(?: grading| grade)?|exposure|white balance|shak(?:e|ing|iness)|lighting|camera shake)\\b.* ${MY_VIDEO}`),
  re(`^(?:remove|reduce|get rid of|take out|clean up|fix|take)\\b (?:the )?(?:[\\w-]+ ){0,2}?(?:noise|hum|hiss|echo|wind|audio|sound|shake|camera shake)\\b.* (?:in|from|of|on|out of)\\b (?:.*?)${MY_VIDEO}`),
  re(`^(?:make|turn) ${MY_VIDEO} (?:.*\\b)?(?:shorter|snappier|more cinematic|cinematic|(?:a (?:bit|little) )?(?:brighter|warmer|cooler|darker|calmer)|look (?:better|cinematic|professional|nicer|warmer)|less shaky|black and white|slow ?mo(?:tion)?|into slow ?mo(?:tion)?|(?:one|two|three|\\d+|thirty|sixty|ninety)[ -](?:seconds?|minutes?) long)\\b`),
  re(`^convert ${mine(some('videos?', 'clips?', 'films?', 'movies?', FILM_FILE), FILM_FILE)}.* (?:in)?to (?:an? )?(?:mp4|mov|mkv|h\\.? ?26[45]|gif|webm)\\b`),
];
const NO_FILM = [
  /^(?!caption|subtitle)(?:\w+(?: up| down)?|get rid of) (?:the|this|that) (?:whole )?(?:video|clip|film|movie|footage|shot|reel|timeline)$/i, // "trim this clip": the one in front, in whatever editor that is
  /\b(?:in|into|to|on) (?:an? |the |my )?(?:\w+ )?(?:table|spreadsheet|list|document|notes)$|\b(?:into|to|onto) (?:an? |the |my )?(?:\w+ )?(?:folder|drive|(?:usb )?stick)$|\bto work$/i,
  /^(?:make|turn|put) (?:the|this|that) (?:video|clip|film|movie) (?:(?:a )?(?:bit|little|lot|much) )?(?:slower|faster|louder|quieter|bigger|smaller|full|play|stop|go|start|on|off)\b/i,
  /^(?:make|create|write|give me|generate|draw|design|do|i need|i want)\b(?: me)? (?:an? |the |some )?(?:[\w'-]+ ){0,3}?(?:titles?|names?|script|description|thumbnail|cover|list|folder|plan|storyboard|summary|caption|note|playlist|shot list|call|tags|hashtags|backup|copy|zip)\b(?!.*\b(?:burn|srt)\b)(?=.* (?:for|of|with|about) )/i,
  /\b(?:translate|transcribe|summari[sz]e|rename|upload|download|back ?up|zip)\b/i,
];

// --- recordings --------------------------------------------------------------------------------------------------------------
const NOISE = `(?:(?:background |wind |room |traffic |fan |tape |static |white |keyboard |mouth )?(?:noises?|sounds?)|hiss(?:ing)?|hum(?:ming)?|buzz(?:ing)?|echo(?:es)?|reverb|static|wind|clicks?(?: and (?:the )?pops)?|pops|crackl(?:e|es|ing)|rumble|plosives|breath(?:s|ing)|cough(?:s|ing)?|barking|dog|traffic|interference|feedback|${SOUNDLESS.slice(3)}`;
const LEVEL = '(?:easier to (?:understand|hear|follow|listen to)|(?:the )?(?:right|same|proper|normal|a good) (?:loudness|volume|level)|equally loud|loud(?:er)?|quieter|clearer|cleaner|better|less (?:noisy|muffled|echoey|boomy)|more (?:professional|even|clear)|(?:sound|sounds) \\w+|even|the same (?:volume|loudness)|shorter|crisper|warmer|nicer|podcast ready)';
const SPOKEN = `${THEIRS}${WORDS}(?:interviews?|lectures?|talks?|speech(?:es)?|sermons?|webinars?|meeting recordings?|voice|audio|sound|soundtracks?|singing|vocals?)\\b${NOT_IT}`; // these need work on sound beside them to be sound
const ANY_SOUND = some(MY_SOUND, SPOKEN);
const SOUNDS = [
  re(`^(?:clean up|clean|edit|master|polish(?: up)?|tidy up|enhance|restore|repair|denoise|de-?noise|remaster|produce|mix(?: and master)?|improve|normali[sz]e|level|even out|equali[sz]e|compress|post-?produce|touch up|fix(?: up)?)\\b ${MY_SOUND}`),
  re(`^(?:clean|tidy|polish|touch|fix) ${MY_SOUND} up\\b`),
  re(`^(?:clean up|clean|fix|improve|enhance|normali[sz]e|even out|boost|raise|level|repair|restore|balance|match|equali[sz]e|edit)\\b (?:the |my |our )?(?:[\\w-]+ ){0,2}?(?:audio|sound|volume|voices?|levels?|loudness|echo|noise|quality|sound quality|audio quality|eq|volume levels?|hum)\\b.* (?:in|of|on|from|across|for)\\b (?:.*?)${MY_SOUND}`),
  re(`^(?:remove|cut|take|get(?: rid of)?|filter|strip|reduce|delete|kill|edit|clean|trim|shorten|lower|tighten(?: up)?|clear)\\b(?: down| out| away| up)? (?:all )?(?:of )?(?:the |my |any |that |those |some )?(?:[\\w-]+ ){0,3}?${NOISE}\\b.* (?:in|from|of|on|out of|at|between)\\b (?:.*?)${ANY_SOUND}`),
  re(`^(?:make|get|bring) ${mine(some('voice (?:recordings?|memos?|notes?|over)', '(?:audio|sound) (?:recordings?|files?)', '(?<!screen )(?<!video )recordings?', 'narration', 'dictation', SOUND_FILE, '(?<=\\b(?:my|our) (?:\\w+ ){0,2}?)podcasts?(?: episodes?)?'), SOUND_FILE)} (?:.*\\b)?(?:${LEVEL}|to (?:minus |-)?\\d+)\\b`),
  re(`^(?:make|get) (?:my|the|his|her|their|our|everyone's|both|all) (?:[\\w-]+ ){0,2}?(?:voices?|speakers?|guest|music|speech|sound|audio|volume|levels?)\\b.*\\b${LEVEL}\\b.* (?:in|of|on)\\b (?:.*?)${MY_SOUND}`),
  re(`^(?:make|get) (?:my|the|both|all) (?:[\\w-]+ ){0,2}?(?:voices?|speakers?|sound|audio|volume|levels?) (?:in|of|on) ${MY_SOUND} .*\\b${LEVEL}\\b`),
  re(`^(?:make|give|write|create|export|save)\\b(?: me)? (?:an? )?(?:clean|cleaned up|louder|shorter|edited|mastered|noise[- ]free|mp3|wav)(?: \\w+)? (?:version|copy|cut|edit|mix|master)?(?: ?(?:of|from))\\b (?:.*?)${MY_SOUND}`),
  re(`^(?:put|use|add|apply|run)\\b (?:an? |some |the )?(?:[\\w-]+ ){0,2}?(?:eq|equali[sz]er|compress(?:or|ion)|limiter|noise (?:reduction|gate)|high[- ]pass|fades?|fade[- ]?(?:in|out)|de-?esser|reverb|bass)\\b.* (?:on|to|onto|over|in|at)\\b (?:.*?)${MY_SOUND}`),
  re(`^(?:put|add|lay|mix|place)\\b (?:(?!on\\b)[\\w'-]+ ){0,5}?(?:music|song|jingle|intro|outro|tune|beat|theme|soundtrack|silence|\\S+\\.(?:mp3|wav|m4a))\\b.* (?:under|underneath|to|behind|below|beneath|into|over|at|before|between|on)\\b (?:.*?)${some(MY_SOUND, `(?:my|our|his|her|the) (?:${WORDS})(?:speech|interview|lecture)\\b${NOT_IT}`)}`),
  re(`^(?:lower|raise|duck|turn (?:up|down)|boost|soften)\\b (?:the |my |his |her )?(?:[\\w-]+ ){0,2}?(?:music|voices?|song|intro|outro|guest|speech|bass|treble)(?: (?:up|down))? (?:in|of|on) ${MY_SOUND}`),
  re(`^turn ${MY_SOUND} (?:up|down) by\\b`), re(`^get ${MY_SOUND} ready (?:for|to)\\b`), re(`^(?:noise reduction|noise removal|eq|compression) (?:on|for|to) ${MY_SOUND}`),
  re(`^(?:cut|take|edit|leave)\\b out (?:the )?(?:(?:part|bit|section|place|moment)s? )?(?:where|when)\\b .* (?:in|of|from|on) ${MY_SOUND}`),
  re(`^fade (?:(?:in|out|in and out)\\b.*?)?${MY_SOUND}|^fade\\b.* (?:of|in|on|to) ${MY_SOUND}`),
  re(`^(?:split|cut|divide|separate|break|chop|slice)\\b(?: up)? ${some(MY_SOUND, SPOKEN)}(?: up)? (?:into|in (?:half|two|three|four|five|\\d+|equal|separate|several|parts|pieces|chapters)|at|by|after|every)\\b`),
  re(`^(?:add|make|set|put|find|create)\\b (?:some |the )?(?:chapters?|chapter marks?|chapter markers)\\b.* (?:to|for|in|into|from|of)\\b (?:.*?)${MY_SOUND}`),
  re(`^(?:join|merge|combine|stitch|splice|put|glue|string)\\b(?: together)? ${MY_SOUND}(?!.* folder\\b)(?=.*\\b(?:together|(?:in)?to one|(?:in)?to a single|and|with|one after)\\b|$)`),
  re(`^(?:trim|cut|chop|shorten)\\b(?: down)? ${MY_SOUND}(?: (?:down|(?:in)?to|in (?:half|two|three|\\d)|by|at|so|and|under|between)\\b(?!.*\\b(?:paste|folder|desktop|bin|phone)\\b).*)?$`),
  re(`^(?:trim|cut|chop|take|remove|delete|snip|shorten|get rid of)\\b(?: off| out| away| down)? ${PIECE}(?: off| out)?(?: (?:of|off|from|in|at))+ ${MY_SOUND}(?!.*\\b(?:paste|folder|desktop|bin)\\b)`),
  re(`^(?:trim|cut|remove|shorten)\\b(?: off| out)? (?:the )?(?:[\\w-]+ ){0,2}?${SOUNDLESS}\\b.* (?:of|from|in|at)\\b (?:.*?)${MY_SOUND}`),
  re(`^(?:convert|turn|change|export|save|transcode|make|get)\\b ${some(MY_SOUND, MY_VIDEO)}.*\\b(?:(?:in)?to|as)\\b (?:an? )?(?:mono |stereo )?(?:mp3|wav|m4a|flac|ogg|aac|opus|aiff)s?\\b`),
  re(`^(?:extract|pull|rip|take|get|grab|save|export|strip|(?:make|give me) an? (?:mp3|wav|m4a) (?:file )?(?:of|from|with))\\b(?: out)? (?:only |just )?(?:the )?(?:audio|sound|soundtrack|voice|music)(?: track)?(?: out)? (?:from|of|out of|in)\\b (?:.*?)${MY_VIDEO}`),
  re(`^(?:speed up|slow down) (?:my|our) ${WORDS}${RECORDING}`),
];
const NO_SOUND = [
  /^(?:cut|delete|remove|trim) (?:the|my|this|that|these|those|all) (?:[\w-]+ ){0,3}?(?:recordings?|memos?|notes?|podcasts?|files?|episodes?)$/i, // to throw away
  /\bto work$/i, /\b(?:translate|transcribe|transcript|summari[sz]e|rename|upload|download|publish|subscribe|unsubscribe|back ?up|zip)\b/i, /\bmeeting notes\b/i,
  /^(?:edit|make|create|write|produce|do)\b.* (?:podcast|episode) (?:about|on|from (?:this|my|the) (?:article|notes?|pdf|text|essay|document))\b/i,
];

const fits = (t, yes, no) => !!t && !no.some((n) => n.test(t)) && yes.some((y) => y.test(t));
/** "I've got some clips from the ski trip, make a film out of them": the thing is named first and only pointed at where it is asked for. */
const SAYS = /^(?:(?:i|we)(?:'ve| have)? (?:just )?(?:got|have|recorded|filmed|shot|made|took|did)?|there(?:'s| is| are)|here(?:'s| is| are)|this|these|those|that|my|our|the|(?:take|get|grab|use) (?:all )?(?:of )?(?:my|our|the|these|those))\b/i;
const FAULTY = re(`\\b${NOISE}\\b`), AWAY = /^(?:take|cut|edit|remove|delete|get rid of|filter)\b(?: out)? (?:it|them|that|those)(?: all)?(?: out| away)?$/i;
const THING = [[re(MY_VIDEO), ''], [re(MY_SOUND), ''], [re(`\\b(?:\\w+ )?${CLIPS}`), 'my clips'], [re(`\\ban? (?:\\w+ ){0,2}?${VIDEO}`), 'my video'], [re(`\\b(?:an?|some|two|three) (?:\\w+ ){0,2}?${RECORDING}`), 'my recording']];
const MAKES_ONE = re(`^${MAKE}(?: me| us)? (?:an?|one|the) (?:[\\w'-]+ ){0,4}?${RESULT}$`);
function pointed(t) {
  if (!SAYS.test(t)) return t;
  for (const gap of t.matchAll(/(?:\s*[,.;:!]|\s+so|\s+and)+\s+/gi)) {
    const wish = plain(t.slice(gap.index + gap[0].length));
    if (MAKES_ONE.test(wish) && re(CLIPS).test(t.slice(0, gap.index))) return `${wish} from my clips`;
    if (!/\b(?:it|them|that|those|these|this)\b/i.test(wish)) continue;
    for (const [way, name] of THING) { const thing = way.exec(t.slice(0, gap.index)); if (thing) return AWAY.test(wish) && FAULTY.test(t.slice(0, gap.index)) ? `remove the noise from ${name || thing[0].trim()}` : wish.replace(/\b(?:it|them|that|those|these|this)\b/i, name || thing[0].trim()); }
  }
  return t;
}
/** Most of what is said has none of these words, and then none of the long expressions is needed at all. */
const ABOUT = /\b(?:videos?|clips?|footage|films?|movies?|vlogs?|reels?|screencasts?|time-?lapses?|gameplay|streams?|shots|takes|recordings?|voice|audio ?books?|pod ?casts?|episodes?|narration|dictation|(?:audio|sound) \w+|(?:wav|mp3|m4a|flac|audio) files?)\b|\.[a-z][a-z\d]{1,3}\b/i;
const ready = (text) => { const t = ABOUT.test(text) ? pointed(plain(text)) : ''; return t && !ELSEWHERE.test(t) && !IN_EDITOR.test(t) ? t : ''; };
/** Whether the video is what comes out, or only where the sound comes from. */
const ONLY_SOUND = re(`\\b(?:(?:in)?to|as) (?:an? )?(?:mp3|wav|m4a|flac|ogg|aac)s?\\b|^(?:extract|pull|rip|(?:make|give me) an? (?:mp3|wav|m4a))\\b.*\\b(?:audio|sound|voice|music)\\b`);

/** A film, a cut, subtitles or a timeline from their own clips. */
const film = (text) => { const t = ready(text); return !!t && !ONLY_SOUND.test(t) && fits(t, FILMS, NO_FILM); };
/** Work on a recording of theirs. */
const audio = (text) => { const t = ready(text); return !!t && fits(t, SOUNDS, NO_SOUND) && !film(text) && !require('../music/wishes').wants(text); }; // “put drums under guitar.wav” makes something new

// --- what is to be changed about the last one ----------------------------------------------------------------------------------
// Only while something of it has just been made; see parts/craft.js. Each is a whole sentence with nothing left over, since
// "turn the volume up" and "make the window bigger" are said in the same minute.
const BIT = '(?:(?:a )?(?:(?:little|tiny) )?(?:bit|little|lot|touch|tad)|much|slightly|even|way|some|just a (?:bit|little|touch))';
const N = '(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|next to last|\\d+(?:st|nd|rd|th)|opening|closing|final|other)';
const AT_END = '(?: (?:at|in|to|from|of|on|for) (?:the |my )?(?:very )?(?:beginning|start|end|ending|middle|video|film|movie|cut|clip|reel|trailer|montage|recording|podcast|episode|voice|sound|audio|version)(?: of (?:it|the (?:film|video|recording|podcast)))?)?';
const TOO = '(?:,? (?:too|as well|also|instead|again|this time|then|a bit|a little|a lot|everywhere|though|at (?:the|its) \\w+|in (?:it|there|the (?:film|video|movie|recording|podcast))|overall))*';
const whole = (...alts) => re(`^(?:${alts.join('|')})${TOO}$`);
const IT = '(?:it|that|this|the (?:whole )?(?:thing|video|film|movie|cut|edit|reel|trailer|montage|short|recording|podcast|episode|result|version))';
const PC = /\b(?:volume|windows?|screens?|monitors?|desktop|browser|tabs?|speakers?|headphones|brightness|computer|pc|laptop|taskbar|mail|e-?mails?|message|calendar|sheets?|slides?|text|letters?|essay|rest|cells?|rows?|columns?|paragraphs?|sentences?|pages?|document|pdf|bold|italic|font|cursor|timer|alarm|call|trash|to-?do|list|game|your)\b/i;
const CUTS = [
  `(?:take|cut|leave|chop|trim|snip|edit) (?:out |off |away )?${PIECE}(?: (?:out|off|away))?${AT_END}`, `(?:remove|delete|drop|lose|shorten|get rid of) ${PIECE}${AT_END}`,
  "(?:take|cut|leave|edit)(?: out)? (?:the|that|this|all the) (?:part|bit|place|section|sentence|moment|passage|scene)s? (?:where|when|with|about|in which|that|at|from|between) .+", "(?:remove|delete|drop|lose|get rid of) (?:the|that|this) (?:part|bit|section|moment|passage|scene)s? (?:where|when|with|about|in which|at|from|between) .+",
  `make ${IT} (?:${LENGTH} long|(?:about |around )?(?:an?|one|half a) minute|(?:about |around )?(?:[\\w-]+ )?[\\w-]+ seconds)`, `(?:keep|get|cut|bring|trim) ${IT} (?:down )?(?:to|under|below) ${LENGTH}`, `(?:make |cut )?${IT} (?:in|by) half`,
];
const FILM_WORDS = '(?:titles?|subtitles?|text on (?:the )?screen|captions? in the (?:video|film)|transitions?|cuts?|shots?|clips?|zooms?|credits|intro|outro|colou?rs?|music|song|soundtrack|voice over|original sound|sound of the clips|fades?|slow motion|effects|ending|opening|beginning)';
const MORE = '(?:more|less) (?:cinematic|dramatic|colou?rful|dynamic|energetic|exciting|emotional|relaxed|calm|lively|funny|epic|modern|intense|saturated|contrast|contrasty|shaky|boring|hectic|busy|fast|zoomed in|bouncy|playful)';
const HOW = `(?:shorter|longer|faster|slower|quicker|snappier|calmer|punchier|livelier|smoother|tighter|warmer|colder|cooler|brighter|darker|${MORE}|black and white|vertical|square|wides?creen|horizontal|portrait|funnier|sadder|happier|softer|quieter|louder|bigger|larger|smaller|higher|lower|thicker|bolder|white|yellow|red|blue|green|black|orange|pink)`;
const THE_CLIP = `(?:the )?(?:${N} (?:(?:two|three|\\d+) )?(?:clips?|shots?|scenes?|title|part|video)|(?:clips?|shots?|scenes?|video|part) (?:${some('one', 'two', 'three', 'four', 'five', '\\d+')}|(?:with|of|where|from) .+))`;
const FOLLOW_FILM = whole(
  `make ${IT} (?:${BIT} )?(?!louder|quieter|bigger|larger|smaller|higher|lower|white|yellow|red|blue|green|black$|orange|pink)${HOW}`, `make (?:the |all the |those )?${FILM_WORDS} (?:${BIT} )?${HOW}`, `(?:${BIT} )?(?:shorter|longer|slower|faster|quicker|bigger|larger|smaller|warmer|cooler|brighter|darker|stronger|softer|calmer|other|different|better|quieter|louder|more|less|fewer|no|nicer|simpler|white|yellow) ${FILM_WORDS}${AT_END}`,
  `(?:a |the )?(?:${FILM_WORDS}) (?:is|are|should be|could be|can be|needs? to be) (?:${BIT} |too )?(?:${HOW}|long|short|fast|slow|small|big|dark|bright|loud|quiet|early|late)`,
  `give me ${IT} (?:in|as) (?:an? )?(?:${VERTICAL}|black and white|colou?r|4k|mp4|mov|gif)`, '(?:lower|raise|duck|turn down) the music (?:under|behind|when|while|where) .+',
  `(?:use|take|put|show|move) (?:the|my) (?:[\\w'-]+ ){1,3}?(?:clip|shot|scene|part|title|one) (?:first|last|(?:at|to) the (?:end|start|beginning|front)|earlier|later|(?:before|after) .+)`, `(?:it|${FILM_WORDS}) (?:needs? to|should|could|has to) be (?:${BIT} )?(?!louder|quieter|bigger|larger|smaller)${HOW}`, `give (?:it|the (?:start|beginning|end|ending|opening|title|video|film)) (?:an? )?(?:fade(?: |-)?(?:in|out)?|title|music|(?:\\w+ )?transition|intro|outro)`,
  `${FILM_WORDS} (?:${BIT} )?(?!in\\b)${HOW}`, `(?:put|add|write|show) .+ as (?:a |the )?titles?${AT_END}`, `make ${IT} (?:${LENGTH}|(?:a )?(?:few|couple of) seconds) (?:longer|shorter)`, `fade (?:${IT} )?(?:in |out )?(?:to|from) (?:black|white)${AT_END}`,
  `take ${THE_CLIP} out`, '(?:change|replace|swap) the (?:music|song|soundtrack)(?: (?:to|for|with) .+)?', `(?:give me|make|i(?: also)? (?:need|want)) (?:another )?one for (?:${VERTICAL}|youtube|whatsapp|linkedin|facebook)`,
  `(?:start|begin|open|end|finish|close) (?:${IT} )?(?:with|on) (?:${THE_CLIP}|the (?!(?:[\\w'-]+ )*(?:tasks?|homework|reports?|questions?|chapters?|dishes|kitchen|essay|easy|easiest|hard|hardest|basics|intro(?:duction)?|conclusion|greeting|confirmation|summary|joke|files?|news|exercises?|math|first|last|next|one)\\b)(?:[\\w'-]+)(?: [\\w'-]+){0,3})`, `(?:swap|switch|flip|change) (?:round |around )?(?:the order of )?(?:${THE_CLIP}|the (?:first|last) (?:two|three) (?:clips?|shots?)|the order)(?: (?:and|with) ${THE_CLIP})?(?: around| round)?`,
  `(?:move|put) ${THE_CLIP} (?:to the (?:end|start|beginning|front|middle)|(?:before|after|behind|in front of) ${THE_CLIP}|first|last|earlier|later|at the (?:end|start|beginning))`,
  `(?:take|leave|cut|throw|kick) out ${THE_CLIP}`, `(?:remove|delete|drop|lose|shorten|lengthen|repeat|cut|replace|slow down|speed up|stabili[sz]e|zoom in on|brighten) ${THE_CLIP}(?: with .+)?`, ...CUTS,
  `(?:make|give me|export|i(?: also)? (?:need|want)|create|do|render)(?: me)?(?: also)? (?:an?|the|another|one) (?:[\\w-]+ )?(?:${VERTICAL}|widescreen|shorter|longer|calmer|${LENGTH}|clean|subtitled)(?: (?:version|cut|edit|video|film|reel|copy))(?: of (?:it|that|this))?(?: for [\\w ]+)?`,
  `(?:export|save|render|give(?: me)?|make|i(?: also)? (?:need|want)) (?:${IT} |a timeline |an? xml |the timeline |a version )?(?:also )?(?:for|as|in|to) (?:an? )?(?:mp4|mov|mkv|gif|srt|h\\.?26[45]|4k|1080p|720p|60 (?:fps|frames)|davinci(?: resolve)?|resolve|premiere(?: pro)?|final cut(?: pro)?|instagram|tiktok|youtube|${VERTICAL})`,
  `(?:add|put|give it|with|burn)(?: in)? (?:some |a |an |the |more |my )?(?:\\w+ )?(?:subtitles|titles?|title card|transitions?|music|song|fades?(?: (?:in|out))?|credits|intro|outro|zooms?|slow motion|voice over)${AT_END}(?: (?:under|over|behind|between|to) (?:it|them|the (?:clips?|video|film|cuts?|shots?)))?(?: (?:saying|that says|which says|called) .+)?`,
  `(?:use|try|take|pick) (?:another|a different|other|the other|a calmer|a faster|a happier|more|fewer|less|only|the) (?:\\w+ )?(?:songs?|music|tracks?|clips?|shots?|transitions?|font for the titles|titles?|colou?rs|soundtrack)(?: (?:for|with|from) .+)?`,
  `(?:remove|take out|leave out|drop|lose|without|no|get rid of)(?: the| all the| any| all)? (?:subtitles|titles?|transitions?|music|song|fades?(?: (?:in|out))?|credits|intro|outro|zooms?|slow motion|voice over|soundtrack|text)${AT_END}`,
  `(?:change|set|rename) the (?:${N} )?(?:title|headline) (?:to|into) .+`, `(?:the )?title should (?:be|say|read) .+`, `turn ${IT} (?:in)?to (?:an? )?(?:${VERTICAL}|black and white)(?: (?:version|video|one))?`,
  `keep (?:the )?(?:original sound|sound of the clips|${THE_CLIP}|music|subtitles|titles)${AT_END}(?: longer| shorter| (?:up|on screen) (?:a bit |a little )?longer)?`, `(?:mute|turn (?:up|down)) (?:the )?(?:clips?|original sound|sound of the clips|music in the (?:film|video)|${THE_CLIP})`,
);
const VOICE = '(?:my |the |his |her |their |our |both )?(?:voices?|speech|speaker|guest|host|sound|audio|recording|words|speakers? (?:one|two|a|b))';
const EAR = '(?:louder|quieter|softer|clearer|cleaner|warmer|deeper|brighter|darker|crisper|drier|fuller|thinner|calmer|shorter|longer|faster|slower|smoother|tighter|better|nicer|(?:more|less) (?:clear|natural|even|bassy|boomy|muffled|noisy|echoey|harsh|tinny|sharp|compressed|loud|quiet|present|professional sounding)|as (?:loud|quiet|clear) as .+|mono|stereo)';
const FAULT = "(?:background )?(?:noise|hiss|hum|humming|buzz|echo|reverb|clicks|pops|breath(?:s|ing)|coughs?|pauses?|silences?|ums?(?: and (?:ah|uh)s)?|filler(?: words)?|crackle|rumble|sibilance)";
const FOLLOW_SOUND = whole(
  `(?:make|get|bring) ${IT} (?:sound )?(?:${BIT} )?(?!brighter|darker)${EAR}`, `make ${IT} (?:${LENGTH}|(?:a )?(?:few|couple of) seconds) (?:longer|shorter)`, '(?:as|to) (?:an? )?(?:mp3|wav|m4a|flac)(?: file)?', `(?:make|get|bring) ${some( VOICE, '(?:the )?(?:music|intro|outro|pauses|fades?(?: (?:in|out))?|jingle)')} (?:${BIT} )?${EAR}`, `(?:${BIT} )?(?:louder|quieter|softer|clearer|warmer|deeper|cleaner|brighter|better) (?:voices?|speech|music|sound|intro|outro|jingle)${AT_END}`,
  `(?:${BIT} )?(?:more|less|no|fewer|shorter|longer) (?:bass|treble|music|highs|lows|mids|eq|compression|reverb|noise reduction|cleaning|fade(?: (?:in|out))?|warmth|${FAULT})${AT_END}`,
  `(?:there(?:'s| is| are) (?:still )?(?:an? |some |too much |too many |a lot of )?${FAULT}|(?:i can )?still (?:hear )?(?:an? |the |some )?${FAULT}|it still (?:hums|hisses|buzzes|echoes|clicks))${AT_END}(?: in (?:it|there))?`,
  `(?:remove|take out|cut out|cut|get rid of|reduce|leave|keep|shorten|delete)(?: out)?(?: the| all the| my| more| more of the| some)? ${FAULT}${AT_END}(?: in)?(?: ${BIT})?(?: more)?`, ...CUTS,
  `(?:export|save|give(?: me)?|make|convert|i(?: also)? (?:need|want))(?: ${IT})?(?: also)?(?: (?:as|to|into|in))? (?:an? )?(?:mp3|wav|m4a|flac|ogg|aac)(?: (?:file|version))?(?: of (?:it|that))?`,
  `(?:split|cut|divide) ${IT} (?:up )?(?:in(?:to)?|at|by|every) (?:the )?(?:pauses|chapters|parts|two|three|four|songs|tracks|topics|sections|files|labels|${LENGTH})(?: (?:parts|files|pieces))?`, '(?:add|make|set|put|give it) (?:some |the )?chapters?(?: marks?| markers)?(?: (?:in|to|into) (?:it|the recording|the episode|the podcast))?', `(?:the )?(?:music|intro|outro|jingle|song) (?:is|sounds?) (?:still )?(?:${BIT} |too )(?:loud|quiet|long|short)(?: (?:under|behind|over) (?:my|the|his|her) (?:voice|speech))?`,
  '(?:lower|raise|duck|turn down) the music (?:under|behind|when|while|where) .+', 'turn (?:the )?(?:intro|outro|background) music (?:up|down)', 'turn (?:up|down) the (?:intro|outro|background) music', `it(?:'s| is| sounds) (?:still )?(?:${BIT} |too )?(?:muffled|boomy|thin|harsh|dull|tinny|echoey|noisy)`,
  `fade ${some('(?:it|that|the (?:music|voice|end|start|beginning|outro|intro)) (?:in|out)', '(?:in|out|in and out)')}${AT_END}(?: over ${LENGTH})?`, `(?:add|put|give it|with)(?: in)? (?:a |an |some |the )?(?:\\w+ )?(?:fade(?: |-)?(?:in|out)|fades?|music|intro|outro|jingle|bass|eq|compression|limiter)${AT_END}(?: (?:under|behind|to|on|over) (?:it|that|the (?:voice|speech|recording|whole thing)|my voice))?`,
  `(?:use|try|take) (?:another|a different|other|the other|a calmer|a softer) (?:\\w+ )?(?:song|music|track|jingle|intro)`, `(?:remove|take out|leave out|drop|lose|without|no|get rid of)(?: the| all the| any)? (?:music|song|fades?(?: (?:in|out))?|intro|outro|jingle|chapters|eq|compression)${AT_END}`,
  `(?:bring|get|set|normali[sz]e|master) ${IT} (?:up |down )?(?:to|at|for) (?:(?:minus |-)\\d+(?: lufs| db| decibels?)?|\\d+ (?:lufs|db|decibels?)|podcasts?|spotify|youtube|broadcast)`, `${VOICE} (?:is|are|sounds?) (?:still )?(?:${BIT} |too )?(?:quiet|muffled|boomy|thin|harsh|sharp|dull|tinny|dry|noisy|echoey)`,
);

/** "It's too long, make it a minute": what is wrong with it goes before what is to be done. */
const again = (text) => plain(text).replace(/^(?:it|that|this)(?:'s| is| was) (?:still )?(?:too|a bit|a little) \w+[,.;:]? +(?:so |and )?(?=make|cut|give|take|start|end|add|use|put)/i, '');
const PLAYER = /^make (?:the|this|that) (?:video|film|movie|clip) (?:.* )?(?:faster|slower)$/i; // that is how fast it plays
const follows = (made, text, way) => { const t = made ? again(text) : ''; return !!t && !PC.test(t) && !PLAYER.test(t) && way.test(t); };
/** A change to the film that Bob has just made. @param made what it is about; without it there is nothing to change */
const followsFilm = (text, made) => follows(made, text, FOLLOW_FILM);
/** A change to the recording that Bob has just worked on. */
const followsAudio = (text, made) => follows(made, text, FOLLOW_SOUND);

module.exports = { film, audio, followsFilm, followsAudio, plain };
