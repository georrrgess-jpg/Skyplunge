'use strict';
// What people say to a Bob who is to come out of his bar, or who is out already. Understood here, on the PC and at once.
//
// A sentence is taken apart into clauses, and each of them has to be understood to its end. So politeness, small talk and
// what a microphone makes of "taskbar" do no harm, while anything that is also about something else ("come out ahead",
// "jump to page 3", "take the window out of the taskbar", a title, a quotation) is left to those who know better.
const { remembered } = require('../later');
const { Opened } = require('../opening');

const one = (...list) => `(?:${list.join('|')})`;
const whole = (words) => new Opened(`^(?:${words})$`);

// --- what stands before and after a wish -------------------------------------------------------------------------------
const FRIEND = '(?:(?:you |my )?(?:little|lil|tiny|silly) (?:guy|buddy|one|man|fella|fellow|friend|dude|thing)|bob(?:by|bie)?|bop|buddy|pal|mate|dude|man|bro|my friend)';
const LEAD = new RegExp('^' + one(
  'hey', 'hi', 'hello', 'hiya', 'yo', 'ok', 'okay', 'alright', 'all right', 'right', 'so', 'well', 'now', 'u[mh]+', 'er+', 'e?r?hm+', 'oh', 'ah', 'aw+', 'please', 'pls', 'plz', FRIEND,
  'come on', "c'?mon", 'go on', 'go ahead(?: and)?', "let's go", 'listen', 'look', 'also', 'and', 'then', 'just', 'maybe', 'perhaps', 'quick(?:ly)?', 'actually', 'like', 'finally', 'this time', 'for once', 'once more', 'again', 'start', 'keep on',
  'are you (?:able|allowed|going|ready|willing) to', 'do you (?:want|wanna|wish|like|think you (?:can|could))(?: to)?', 'do you mind if you', '(?:would|could|will) you (?:like|mind|be able|be willing|be so kind|care)(?: (?:as )?to| and)?',
  "why (?:don't|dont|won't|wont|not|aren't) (?:you|ya)", 'why not', '(?:how|what) about(?: you)?', 'what if you', "you(?:'re| are) (?:allowed|free|welcome|supposed) to",
  'you (?:can|could|should|may|might|must|need to|have to|get to|gotta|want to)(?: (?:just|now|always|please))?', "(?:it's|it is) (?:time|okay|ok|safe|fine|your turn)(?: (?:for you|now))*(?: to)?", 'time (?:for you )?to',
  "i(?:'d| would)? (?:really |just |also )?(?:want|need|like|love|wish|order|dare|command|beg|ask|asked|told|tell|said|prefer|challenge)(?: it if)?(?: for)? you(?: (?:to|could|would|can|please))*", 'i (?:really )?(?:wish|hope|bet|think|know) you (?:could|would|can|should|will)',
  "(?:can|could|would|will|won't|wouldn't|couldn't|can't) (?:you|ya|u)(?: (?:please|just|maybe|kindly|possibly|quickly|perhaps|ever|also))*",
  'go(?= (?:jump|hop|play|run|bounce|dance|roam|walk|sit|explore|wander|fly|have) )', '(?:can|could|would|will|should) bob(?: (?:please|maybe))?', "(?:aren't|are) you(?= com)",
  'try (?:to|and)', 'feel free to', 'make sure (?:to|you)', 'be (?:a dear|so kind|nice)(?: and)?(?: as to)?', 'if you (?:can|like|want|would|could|please)',
) + '(?: |$)');
const TAIL = new RegExp('(?:^| )' + one(
  'please', 'pls', 'plz', 'right now', 'now', 'already', FRIEND, 'for (?:me|us|everyone|the kids|my (?:friends?|kids?|son|daughter|mom|mum|dad|brother|sister|wife|husband))',
  'for (?:a|one|just a) (?:little )?(?:bit|while|sec|second|moment|minute|laugh|change|walk|run|stretch|break|spin)', 'for fun', 'for once', 'for real', 'again', 'once more', 'one more time',
  "if you (?:can|want|like|dare|please|would|wish|will|could|don't mind|wouldn't mind|feel like it|are not busy|aren't busy|have time)(?: to)?", "when(?:ever)? (?:you (?:can|want|like|are ready|have time)|you're ready)",
  "(?:will|would|won't|can|could|can't) (?:you|ya|u)", "why (?:don't|not) you", 'okay', 'ok', 'alright', 'thanks', 'thank you', 'thx', '(?:just )?a (?:little|bit|little bit|tiny bit)', 'today', 'quickly', '(?:real |really |super )?(?:quick|fast)', 'immediately', 'at once', 'ha(?:ha)+', 'lol',
  'with (?:me|us)', 'together', 'too', 'to(?:o)? me', 'instead', 'then', 'at last', 'finally', '(?:so (?:that )?|where )i can (?:see|watch|find) you', 'wherever you are', 'as well', 'there', 'and stuff', 'or something', 'or what', 'yeah', 'yes', 'live',
  'like (?:crazy|mad|a (?:kangaroo|ball|frog|bunny|rabbit|crazy person))', 'happily', 'freely', 'from now on', 'before i (?:go|leave)', "while i(?:'m| am) (?:working|bored|waiting|here|on a break)", 'on your own', 'by yourself', 'yourself', "i(?:'m| am) (?:so |really )?bored", 'as (?:much|long) as you (?:want|like)',
) + '$');
/** "Come out anyway": what holds him back is known, and he is to come all the same. */
const ANYWAY = new RegExp('(?:^| )' + one('anyways?', 'regardless', 'all the same', 'no matter what', 'even so', 'nonetheless', 'whatever is (?:open|running|going on)', "even if (?:i'm|i am|there's|there is|you|it's|it is|something(?:'s| is)?|a|the) [a-z' ]{2,40}", "even though [a-z' ]{4,40}", "i don't care(?: (?:if|that|about|what) [a-z' ]{2,50})?", "it doesn't matter") + '$');

// --- the words themselves ----------------------------------------------------------------------------------------------
const MY = "(?:(?:the|your|ur|my|that|this|its|a|our|bob's|bobs) )?";
// "Task bar" as it is written down after it has been heard, and what else his place at the edge of the screen is called
const TASKBAR = one('taskbars?', 'toolbar', '(?:task ?|tasks|tacks?|tac|tact|tag|talk|tax|taxi|tusk|toss|test|tast|tasked|tasque|tas|tap|tab|desk|tool|top|taught|dusk|mask|past|last|ask|cast|star|start|status|menu|side|bottom|passed|tuck|tech|tough) ?(?:bar|bars|par|bark|barr|bah|baa|barn)');
const NOOK = one('bar', 'box', 'dock', 'tray', 'system tray', 'notch', 'shell', 'cage', 'hole', 'cave', 'den', 'corner', 'hideout', 'hiding (?:place|spot)', 'nest', 'pill', 'capsule', 'comfort zone', 'hiding');
const SMALL = '(?:(?:little|small|tiny|boring|silly|top|windows|old|dark|black|comfy|cozy|cosy|stupid|dumb|narrow) )*';
const BARS = `${MY}${SMALL}(?:${TASKBAR}|bar)`;
const BAR = `(?:${MY}${SMALL}(?:${TASKBAR}|${NOOK})|(?:your|ur) (?:(?:little|small|tiny|cozy|cosy) )*(?:house|home|room|bed|place|spot|seat|bubble|window|container|prison))`;
const PLACE = `${MY}(?:(?:whole|entire|big|main|other|computer|pc|laptop|windows|actual|full|desktop) )*(?:screens?|desktop|monitors?|display|desk|windows)`;
const PC = `${MY}(?:computer|laptop|pc)`;
const ME = '(?:yourself|your (?:(?:little|cute|sweet|lazy|round) )*(?:butt|behind|ass|face|self))';
const WAY = `(?: (?:${ME}|on|right|straight|up|down|all the way|back|over|quickly|there))*`;
const GOES = one('come', 'get', 'jump', 'hop', 'leap', 'climb', 'crawl', 'pop', 'step', 'spring', 'fly', 'bounce', 'break', 'bust', 'burst', 'slide', 'walk', 'run', 'escape', 'hang', 'peek', 'squeeze', 'sneak', 'tumble', 'fall', 'drop', 'launch', 'scoot', 'wiggle', 'emerge', 'swing', 'dive', 'wander', 'roll', 'float', 'shoot', 'storm', 'move');
const LEAVES = one('come', 'jump', 'hop', 'leap', 'climb', 'crawl', 'pop', 'step', 'spring', 'bounce', 'break', 'bust', 'escape', 'squeeze', 'sneak', 'emerge', 'swing', 'dive', 'float'); // "get out" and "log out" are something else
const LIVES = one('come', 'get', 'hop', 'jump', 'leap', 'climb', 'pop', 'fly', 'land', 'walk', 'run', 'bounce', 'dance', 'play', 'sit', 'hang out', 'stand', 'be', 'live', 'appear', 'show up', 'roam', 'wander', 'float', 'crawl', 'drop', 'roll', 'spin', 'swing', 'slide', 'race', '(?:fool|mess|goof) around', 'goof off', 'chill', 'hang', 'flip', 'move', 'zoom', 'prance', 'dash', 'step', 'stroll', 'parachute', 'materiali[sz]e', 'explore');
const ON = one('on', 'onto', 'on to', 'on too', 'on two', 'upon', 'across', 'all across', 'over', 'all over', 'around', 'round', 'all around', 'about', 'through', 'throughout', 'along', 'in', 'into', '(?:up|out|down|over|around) on(?:to)?', 'around in', 'on top of');
const AROUND = one('around', 'about', 'round', 'all over(?: the place)?', 'everywhere', 'back and forth', 'up and down', 'all around', 'free', 'freely', 'here and there', 'left and right', 'around (?:everywhere|all over(?: the place)?)');
const ROMPS = one('jump', 'hop', 'bounce', 'run', 'roam', 'fly', 'dance', 'walk', 'wander', 'leap', 'roll', 'race', 'zoom', 'play', 'goof', 'prance', 'romp', 'frolic', 'spring', 'mess', 'fool', 'float', 'swing', 'crawl', 'stroll', 'jog', 'gallop', 'scamper');
const SEEN = one('(?:jump|hop|bounce|run|dance|roll|flip|move|play|spin)(?: around)?(?: (?:on )?(?:the|my) (?:screen|desktop))?', '(?:out )?here', 'out there', 'outside', '(?:out )?on (?:the|my) (?:screen|desktop|monitor)', 'in person', 'properly', 'better', 'up close', 'for real', `out(?:side)? of ${BARS}`, 'in action', 'out');

/** What asks for him by itself */
const STRONG = [
  // out of where he sits
  `${GOES}${WAY} (?:(?:out|down|up|off|away|free|loose|outside)(?: off?| from| out of)?|from|of|off) ${BAR}`,
  `(?:exit|leave|escape|abandon|(?:stop|quit) (?:hiding|sitting|sleeping) in|get out from) ${BARS}`,
  `(?:bring|get|take|drag|pull|peel|haul|let|put|move) (?:${ME}|bob)(?: (?:up|on|back|right|over))* (?:out(?: (?:here|(?:of|from) ${BAR}))?|here|(?:out )?(?:on|onto|to) ${PLACE})`, `(?:free|release) (?:yourself|bob)(?: from ${BAR})?`,
  `${LEAVES}${WAY} out(?:side)?(?: (?:here|there|in the open|into the (?:open|world)|of there|from there|from (?:up|in) there|from (?:behind|under) ${BAR}))?`, '(?:come out ?){2,}',
  `(?:get|come|hop|jump)(?: (?:${ME}|on|right|over|back|down|up))* (?:out |over |down |up |in )?here`,
  'come (?:on )?(?:over|closer|down|here boy|here bob|to me|this way|near me|by me|outside|up here|down from there|into (?:view|sight|the open)|sit (?:down here|by me|beside me|next to me))', '(?:come )?sit (?:with|beside|by|next to) (?:me|us)',
  `come (?:over )?(?:visit|join|see) me(?: ${ON} ${PLACE})?`, 'come (?:over )?(?:visit|hang(?: out)?|sit|chill|keep me company)',
  'come (?:to |over (?:here )?(?:to )?|out (?:here )?(?:to )?|here (?:to )?)?(?:say|tell me) (?:hi|hello|hey|hiya|good morning)',
  'come (?:out |over |here |outside |on out )?(?:here )?(?:to )?play(?: around)?', '(?:go |come )?play outside', 'go(?: on)? (?:out|outside)(?: there)? to play',
  `go (?:for a (?:walk|run|spin|stroll) )?(?:on|across|around|over|through) (?:my|the) (?:screen|desktop)`, `(?:go |come )explore(?: ${PLACE}| the world)?`,
  // onto the screen
  `(?:come|move|go|jump|hop|climb|leap|get|switch) (?:out |over )?(?:from|off|out of) ${BAR} (?:on|onto|to|into) ${PLACE}`, `(?:i (?:really |just )?(?:want|need|would like|would love)|i'd (?:really )?(?:like|love)) you (?:out(?: of ${BAR})?|(?:out )?(?:on|onto) ${PLACE}|(?:out |over )?here)`,
  `(?:come )?${LIVES}(?: (?:yourself|up|down|out|over|on|around|about|right|back|here|along|straight|all|up and down|for a (?:walk|run|bit)))* ${ON} ${PLACE}`,
  `(?:come|jump|hop|leap|bounce|dance|walk|climb|crawl|play around|run around|hang out)(?: around)? (?:on|onto|across|around|all over) ${PC}`, 'come (?:up |over |back |out )?to (?:the|my) (?:screen|desktop)',
  `${ROMPS} ${AROUND}`,
  // to be seen
  `(?:let me|let us|let's|lemme|i (?:really |just )?(?:want|wanna|would like|would love|need|have)|i'd (?:really )?(?:like|love)|we (?:want|wanna)|my \\w+ wants?|the kids want)(?: to)? (?:see|meet|watch) (?:you|your (?:little )?(?:face|moves|tricks)|bob|u)(?: ${SEEN})?`,
  `show (?:yourself|me yourself|me you|your ?self|(?:me )?your (?:little |cute )?face|me what you look like|me your (?:tricks|moves|skills)|off(?: your (?:tricks|moves))?)(?: ${SEEN})?`,
  '(?:reveal yourself|make an appearance|appear|come alive|come to life|become visible|be visible|make yourself visible|materiali[sz]e)',
  '(?:stop|quit|no more|you can stop|done with) (?:hiding|being shy)(?: (?:from me|in there|up there|there|away|all day|in ' + BARS + '))*', "(?:don't|do not|dont) (?:be (?:so )?(?:shy|scared|afraid)|hide(?: from me)?|stay in (?:there|" + BARS + '))',
  `why are you (?:always |still |even |so )?(?:hiding|shy|stuck|sitting|staying)(?: (?:up|down|there|in there|up there|away|all day|in ${BARS}))*`, 'where are you hiding',
  // for company
  `(?:play|hang out|hang|chill|jump around|run around|goof around|have (?:some )?fun|spend (?:some )?time) with (?:me|us)(?: ${ON} ${PLACE})?`, '(?:want|wanna)(?: to)? (?:come (?:out )?(?:and )?)?play', "let's (?:play together|have (?:some )?fun|hang out|play outside|goof around|jump around|play around)",
  'keep me company|entertain (?:me|us)|amuse (?:me|us)|be my (?:desk|desktop|screen) (?:buddy|pet|friend)|run free|stretch your legs|get some (?:fresh )?air|take a walk(?: outside)?|bob out',
].map(whole);

/** "Come out", and after a breath: "of the taskbar" */
const REST_OF_IT = whole(`(?:out |off )?(?:of|from) ${BARS}`);

const CHAT = [
  "i(?:'m| am) (?:so |really |a bit |a little |kinda |kind of |super |very )?(?:bored|lonely|sad|tired|happy|waiting|ready|back|here|curious|alone|all alone|free|done|not (?:busy|doing anything|kidding|joking))(?: (?:now|here|today|of work))?",
  "(?:it's|it is|this is|that's|that is|this place is) (?:so |really |very |too |a bit )?(?:boring|fun|cool|nice|great|fine|funny|awesome|empty|quiet|okay|ok|safe|lonely|dark in there|nice out(?: here| there)?|fun out here)(?: (?:here|in here|out here|today))?",
  "nice|cool|good|great|thanks|thank you|sorry|awesome|perfect|yes|yeah|yep|yay|woohoo|hooray|ha(?:ha)+|lol|please|no|nope|wow|hey|hi|hello|hi there|hello there|hey there|hello bob|good (?:morning|evening|afternoon|boy|job)", "how are you(?: doing)?(?: today)?|what's up|are you there|you there|you awake|are you awake|wake up|wakey wakey|rise and shine|get up",
  "i (?:really )?(?:miss|missed|like|love|see|know) you|i know you can(?: do it)?|you can do it|trust me|don't worry|i dare you|i won't bite|i don't bite|(?:here we|off you|there you|let's) go", "there(?:'s| is) (?:plenty of |enough |lots of |a lot of |so much )?(?:room|space)(?: (?:for you|here|out here|on my screen))*|(?:nobody|no one)(?:'s| is) (?:here|looking|watching)|nothing(?:'s| is) going on",
  "you(?:'ve| have) been (?:in there|hiding|sitting there|stuck in there|up there)(?: (?:all day|long enough|for hours|forever|(?:for )?too long))?|you(?:'re| are) (?:so )?(?:cute|cool|funny|fun|shy|boring|stuck|still in there|always in there|my friend)|(?:i|my \\w+) (?:want|wants) to (?:have (?:some )?fun|laugh)|come on|have (?:some )?fun|enjoy yourself|be free|surprise me",
  "(?:(?:let's|wanna|want to|can we|shall we|do you want to) )?play(?: (?:a game|something|together))?|that(?:'s| is) enough(?: (?:now|for (?:now|today)))?|i(?:'m| am) done(?: playing)?|i (?:have|need|got) to work(?: now)?|back to work",
].map(whole);

// --- what he can do ------------------------------------------------------------------------------------------------------
const A = '(?:(?:do|try|make|show me|give me|perform|take) )?(?:(?:a|an|another|one|some|one more|your|the|me a|us a) )?(?:(?:big|little|quick|small|tiny|huge|high|nice|cool|happy|silly|crazy|funny|good|great|giant|double|triple|perfect|fancy|real|few) )*';
const DO_A = '(?:do|show me|show us|try) (?:(?:a|an|another|your|the|some|me a|us a|one|one more) )?(?:(?:little|happy|silly|victory|crazy|funny|quick|small|cool|big|double|triple) )*';
const IT = '(?:this|that|the|my|your)(?: (?:front|active|current|top|other|open|big|small|little|next))*';
const THE_SCREEN = '(?:the|my) (?:whole |entire )?(?:screen|desktop|taskbar|task bar|monitor|floor)';
/**
 * [what, words, how sure it is about him]
 *   plain  he comes out for it as well
 *   out    only while he is out: nothing else would be meant then
 *   near   only right after another move of his: "again" may be about anything
 *   nap    only while he naps
 */
const MOVES = [
  ['home', `(?:go|come|run|fly|jump|hop|get|head|crawl|climb|return|walk|move)(?: (?:on|right|straight|now|yourself))*(?: back)?(?: home| (?:back )?(?:to|in|into|inside) ${BAR})|back (?:to|in|into) ${BAR}|(?:go|get|climb|jump|hop|come) back(?: (?:in|inside|up there|in there))+|go (?:away|inside)`, 'out'],
  ['home', "(?:get|go|jump|hop) (?:off|away from) (?:the|my) (?:screen|desktop|monitor)|leave (?:my|the) (?:screen|desktop)|get (?:lost|out of here|outta here)|disappear|vanish|scram|shoo|(?:stop|quit|no more) playing(?: around)?|play ?time(?:'s| is) over|that(?:'s| is) enough (?:playing|jumping|fun)|i(?:'ve| have) (?:seen|had) enough (?:of you|fun|playing)|you can (?:go(?: back| in)?|leave)|back to (?:bed|work)", 'out'],
  ['home', 'home|be gone|go back up', 'near'],
  ['seek', "(?:(?:let's|wanna|want to|can we|shall we) )?(?:play )?(?:a (?:game|round) of |some )?hideandseek", 'plain'],
  ['seek', "(?:go |run |come )?hide(?: (?:yourself|somewhere|again|from me|behind (?:something|(?:the|this|that|a|my|any) (?:window|page|app|program|taskbar|task bar))|quick))*|(?:let me|i(?:'ll| will)) (?:find|look for|seek|search for) you|i(?:'ll| will) count(?: to \\w+)?", 'out'],
  ['peek', `(?:do |play )?peek ?a ?boo|(?:peek|look) (?:out|around|round)(?: (?:from )?(?:behind|around|of|over) ${IT} (?:corner|window|edge|page|app|program))?|peek`, 'out'],
  ['chase', '(?:come (?:and )?|go )?(?:chase|catch|follow|get|run after|go after|hunt|attack|race|fetch|grab|touch|run to|jump to|go to|jump on|sit on|play with)(?: after)? (?:my|the|this|your) (?:mouse|mouse pointer|cursor|pointer|arrow)(?: around)?', 'plain'],
  ['chase', "(?:let's |wanna )?play (?:tag|catch|fetch|chase)|(?:come (?:and )?)?(?:catch|chase|get|follow) me|(?:be|act) like a (?:cat|dog|puppy|kitten)", 'out'],
  ['perch', `(?:come |go )?(?:sit|stand|land|hop|jump|climb|perch|leap|rest)(?: (?:down|up|back))* (?:on|onto|on to|on top of|on the top of) ${IT} (?:window|title ?bar)`, 'plain'],
  ['perch', `(?:come |go )?(?:sit|stand|land|hop|jump|climb|perch|leap|rest|get|settle|balance)(?: (?:down|up|back))* (?:on|onto|on to|on top of|on the top of) ${IT} (?:window|title ?bar|app|program|page|browser)|hop to (?:the |my )?(?:window|title ?bar)`, 'out'],
  ['park', `(?:come |go |just )?(?:sit|stand|rest|stay|land|perch|hang out|park(?: yourself)?|settle|walk|get|hop|jump)(?: (?:down|still|quietly|back))* (?:on|onto|on top of|along) (?:the |my |that )?(?:windows )?${TASKBAR}`, 'plain'],
  ['sit', "sit(?: (?:down|here|still|there|quietly))*|(?:take|have) a seat|stay(?: (?:here|there|still|put|right there|right here|where you are|on my screen|on the screen))*|(?:don't|do not|dont) move|wait (?:here|there)|(?:stand|be|hold|keep) still|be good|(?:stand|stop) there|park(?: yourself)?(?: (?:here|there))?", 'out'],
  ['sit', '(?:take|have) a (?:break|rest)', 'near'],
  ['calm', 'slow down|slower|easy|not so (?:fast|much)|enough|less|stop it|cool it', 'near'],
  ['calm', "(?:calm|settle|cool|simmer|quiet) down|relax|chill(?: out)?|take it (?:easy|slow)|easy (?:now|there|tiger|boy)|not so wild|(?:stop|quit|no more|enough|less) (?:jump|bounce?|mov|danc|run|roll|spin|hop|flip)(?:n|p|e)?(?:ing)?(?: around| so much| all over the place)*|(?:stop|quit) chasing (?:me|my (?:mouse|cursor|pointer))|be (?:calm|quieter|less wild|chill)|behave(?: yourself)?|less (?:wild|crazy|jumpy)|(?:that's|you're) too (?:much|wild|crazy|distracting)|you(?:'re| are) distracting(?: me)?|(?:don't|do not|dont) (?:jump|bounce|run)(?: around)?(?: so much)?", 'out'],
  ['wild', "go (?:crazy|wild|nuts|bananas|bonkers|mad|all out|berserk)|(?:be|get|act) (?:more )?(?:wild|wilder|crazy|crazier|silly|sillier|active|hyper|energetic)|(?:more|full|maximum) (?:energy|power|action|jumping)|liven up|party(?: time)?|let's (?:party|go crazy)|freak out|(?:do (?:the )?)?zoomies", 'out'],
  ['high', "(?:(?:jump|hop|leap|bounce|go|even|much|way|a (?:bit|little|lot)) )+higher(?: (?:than that|still|up))*|(?:jump|hop|leap|bounce|fly) (?:up )?(?:really |very |super |so |as |real |way (?:up )?)*high(?: as (?:you can|possible))?|as high as you can|(?:jump|leap|fly|bounce)(?: up)? (?:to|up to|over|through) the (?:sky|moon|ceiling|roof|stars|top of (?:the|my) screen)|touch the (?:sky|ceiling|top(?: of (?:the|my) screen)?)|" + DO_A + '(?:high|super|mega|giant|huge) (?:jump|leap)|how high can you(?: jump)?|jump your highest', 'out'],
  ['high', 'higher|bigger', 'near'],
  ['flip', DO_A + '(?:back ?|front ?|side ?)?(?:flips?|somersaults?|salto|cart ?wheels?)(?: in the air| over)?', 'plain'],
  ['flip', A + '(?:back ?|front ?|side ?)?(?:flips?|somersaults?|cart ?wheels?)(?: (?:over|around|in the air))*', 'out'],
  ['spin', DO_A + '(?:spins?|twirls?|pirouettes?|three ?sixty|360)', 'plain'],
  ['spin', A + '(?:spins?|twirls?|pirouettes?|whirl|twist|three ?sixty|360)(?: (?:around|round|yourself|in (?:a )?circles?|like a top|on the spot))*|turn (?:around|round)|(?:go|run) in circles', 'out'],
  ['dance', DO_A + '(?:dances?|dancing|boogie|jig|moonwalk|salsa|dance moves|macarena)', 'plain'],
  ['dance', "(?:let's |keep |now )?(?:dance|dancing|boogie|groove|moonwalk|shake it|get down|break ?dance)(?: (?:around|to the music|to this|to this song|like nobody's watching|more|it off|baby))*|" + A + '(?:dances?|dance moves|moves)|bust a move|shake your (?:booty|body|thing)|move (?:your body|to the (?:music|beat))', 'out'],
  ['roll', DO_A + '(?:barrel |forward )?roll', 'plain'],
  ['roll', A + '(?:barrel |forward )?roll(?: (?:over|around|away|like a ball|to the (?:left|right|other side)|across ' + THE_SCREEN + '|on the floor))*|be a (?:bowling )?ball', 'out'],
  ['race', `(?:go |do |start )?(?:a )?(?:race|sprint|dash|run|skate)(?: (?:as fast as you can|really fast|super fast|fast|faster))?(?: (?:all the way|right|from (?:left to right|right to left|side to side|one side to the other)|across|to the other side|back|over))*(?: (?:${THE_SCREEN}|of ${THE_SCREEN}))?|(?:fly|rush|speed) across ${THE_SCREEN}|(?:run|do|race) (?:a |some |another )?laps?|(?:jump|hop|bounce|leap) (?:from )?(?:side to side|left to right|(?:to|from) one side to the other)|how fast can you (?:run|go|move)`, 'out'],
  ['race', 'faster|bolt', 'near'],
  ['bounce', `(?:keep |start )?(?:bounce|jump|hop|leap|bouncing|jumping|hopping)(?: (?:around|about|across|all over|all around|over|through|everywhere|from window to window|window to window|on (?:the|all the|my) windows|on everything|the place|up and down))+(?: (?:on |over )?(?:${THE_SCREEN}|the (?:windows|place|room)))?|bounce|(?:run|fly|play|goof|mess|fool) around(?: (?:on |over )?${THE_SCREEN})?`, 'out'],
  ['jump', A + '(?:jumps?|hops?|leaps?)(?: (?:up|up and down|for joy|once|twice|(?:\\d|two|three|four|five|a few|ten) times|in the air|on the spot|in place))*|bounce up and down|keep jumping|jump(?: jump)+|hop(?: hop)+', 'out'],
  ['jump', '(?:jump|hop|bounce|leap) for (?:me|us|joy)', 'plain'], ['dance', 'dance for (?:me|us)', 'plain'], ['spin', '(?:spin|twirl) for (?:me|us)', 'plain'], ['wave', 'wave (?:at|to) (?:me|us)', 'plain'],
  ['wave', "wave(?: (?:at|to) (?:me|us|everyone|everybody|them|him|her|the (?:camera|people|kids|class)|my \\w+))?(?: (?:hello|hi|goodbye|bye|your hand))?|(?:say|wave) (?:hi|hello|goodbye|bye)(?: (?:again )?to (?:me|us|everyone|everybody|them|the (?:camera|people|kids|class)|my \\w+))?|" + A + '(?:wave|salute)|where are you|are you (?:out )?(?:there|here|out)|can i see you', 'out'],
  ['bow', A + '(?:bow|curtsy|curtsey)(?: down| to (?:me|us|the (?:audience|crowd|king|queen)))?', 'out'],
  ['sleep', '(?:go |now )?(?:take|have) (?:a |your |another )?(?:little |quick |short |power )?nap|(?:sleep|nap|curl up|lie down|lay down)(?: (?:here|there|over there|on (?:the|my|this) (?:screen|desktop|taskbar|task bar|window)))*|play dead', 'out'],
  ['wake', '(?:wake up|wakey wakey|rise and shine|get up|good morning|are you (?:asleep|sleeping|awake))(?: sleepy ?head)?', 'nap'],
  ['funny', "do something (?:(?:really |very |super )?(?:funny|silly|fun|cool|crazy|cute|amazing|awesome|interesting|random|cheeky|weird|goofy|impressive)|else|new)", 'out'],
  ['funny', "do (?:(?:a|another|some|your|all your|me a)(?: (?:best|favou?rite|coolest|cool|funny|new|little|silly|magic|neat))* )tricks?|show (?:me|us) (?:a|your)(?: (?:best|favou?rite|coolest|cool|funny|new|little|silly))* tricks?", 'plain'],
  ['funny', "do something|surprise me|make (?:me|us) laugh|show off|impress me|be (?:funny|silly|goofy|cute)|(?:what else|what) can you do out here|another trick|(?:what|which) tricks can you do|do your thing|entertain (?:me|us)", 'out'],
  ['funny', 'something else|tricks?', 'near'],
  ['aside', 'move', 'near'],
  ['aside', "(?:(?:get|move|go|hop|jump|scoot|step)(?: a bit| yourself)? )?out of (?:the|my) way|you(?:'re| are) (?:in (?:the|my) way|blocking (?:me|my (?:view|screen)|the (?:view|text|button|screen|video)))|(?:move|scoot|budge|shove|slide)(?: (?:over|aside|a bit|up|along|away|somewhere else))+|step aside|i can't see (?:behind|because of) you|budge", 'out'],
  ['more', "keep (?:going|it up|playing|running|bouncing|moving|on|dancing|spinning|rolling|flipping)(?: around)?|don't stop(?: (?:dancing|jumping|playing|now))?|encore", 'out'],
  ['more', "(?:one )?more(?: (?:of that|times?))?|again|(?:do|try) (?:it|that|this) (?:again|once more|one more time)|once more|another one|one more|(?:go|carry) on|continue|that again|and again|keep going", 'near'],
  ['here', "come (?:(?:on|right|back|over|straight) )*(?:back|over|closer|here|down|up|out|to me|to my (?:mouse|cursor|pointer)|near me|this way|back here|next to me)(?: here)?|over here|here(?: boy| bob)|come (?:over )?(?:to|onto) this (?:screen|monitor|display)|(?:get|jump|hop) (?:over |down |up |back |out )*here|(?:sit|stay|stand) (?:next to|beside|by|near) (?:me|my (?:mouse|cursor|pointer))", 'out'],
  ['roam', "(?:go )?(?:(?:roam|wander|stroll)(?: (?:around|about|freely|free|everywhere|a bit|more))*|(?:walk|move|explore)(?: (?:around|about|freely|free|everywhere))+)(?: (?:on )?" + THE_SCREEN + ")?|do what(?:ever)? you (?:want|like)|stand up|play around|have fun|enjoy yourself|be free|hang out", 'out'],
  ['roam', 'play|explore|get up', 'near'],
].map(([what, words, sure]) => ({ what, re: whole(words), sure }));

const BRINGS = new Set(['seek', 'chase', 'perch', 'sit', 'flip', 'spin', 'dance', 'roll', 'race', 'bounce', 'jump', 'wave', 'funny', 'roam']);

// --- where to ------------------------------------------------------------------------------------------------------------
const OTHER = '(?:the |my )?(other|left|left hand|right|right hand|second|third|main|first|big|bigger|small|smaller|next|laptop|external|middle|top|upper|bottom|lower|primary) (?:screen|monitor|display|one)';
const ELSEWHERE = new RegExp(`(?:^| )(?:on|onto|to) ${OTHER}(?: over there)?$`);
const WALK = '(?:go|move|jump|hop|run|leap|come|fly|roll|dash|walk|get|head|scoot|climb|crawl|bounce|dance|sit|stand|teleport|swing|race|step|slide)';
const AWAY = new RegExp(`^(${WALK})(?: (?:over|back|across|all the way))* (?:to|onto|on|on to) ${OTHER}(?: over there)?$`);
const SPOT = '(top left|top right|bottom left|bottom right|left|right|middle|center|top|bottom|corner)';
const SIDE = new RegExp(`^(${WALK})(?: (?:over|back|up|down|all the way|right|straight|yourself|out))* (?:(?:to|into|in|on|onto|at|toward|towards) )?(?:the |my )?(?:(?:far|very|extreme) )?${SPOT}(?: hand)?(?: (side|corner|edge|half|part))?(?: ((?:of|on) (?:the|my) (?:screen|desktop|monitor|display)))?$`);
const BESIDE = new RegExp(`^(?:(?:${WALK}|further|a bit|more|to|to the|the) )*(left|right|up|down)$`);
const THERE = new RegExp(`^(?:(?:to|in|into|over to) )?(?:the |my )?${SPOT}(?: (?:corner|side|edge))?(?: of (?:the|my) (?:screen|desktop|monitor))?$`);
const NAMED = /^(?:come |go )?(?:sit|perch|land|climb|stand) (?:up |down )?(?:on|onto|on top of) (?:the |my )?([a-z0-9][a-z0-9.+ ]{1,24}?)(?: (?:window|app|program))?$/;
const NO_NAME = /^(?:it|that|this|me|him|her|them|top|board|there|here|one|everything|something|(?:a|an) .*)$/;

// --- as it was heard -----------------------------------------------------------------------------------------------------
const HEARD = [
  [/\bhide[ -]?(?:and|n|an|&|in)?[ -]?(?:go )?(?:seek|seeks|sikh|sick|sieg)\b/g, 'hideandseek'], [/\btask-bar\b/g, 'taskbar'], [/\bouta?tt?a\b|\bouta\b/g, 'out of'], [/\bout off\b/g, 'out of'], [/\b(?:come|go) (?:out|outside) and (?=play|jump|run|have fun)/g, 'come out and '], [/\bcome and (?=\p{L})/gu, 'come '], [/\bout (the|your|my) (?=task|tax|bar|tool)/g, 'out of $1 '],
  [/\bon ?too? (?=my|the)\b/g, 'onto '], [/\bdesk top\b/g, 'desktop'], [/\bcurser\b/g, 'cursor'], [/\bback flip/g, 'backflip'], [/\b(?:sommer|summer|somer)sa[lu]+t/g, 'somersault'], [/\bcentre\b/g, 'center'], [/\bupper (left|right)\b/g, 'top $1'], [/\blower (left|right)\b/g, 'bottom $1'], [/\b(top|bottom)-(left|right)\b/g, '$1 $2'],
];
// Said once more with what a microphone tends to hear instead, when the sentence as it stands means nothing
const MISHEARD = [
  [/\b(?:chump|junk|jumped|jumping|jumps|gump|dump)\b/g, 'jump'], [/\b(?:calm|cum|kom|comb|can|comes|came|coming) (?=out|here|over|on out)/g, 'come '], [/\b(?:hub|hope|hopped|hopping|hops)\b/g, 'hop'], [/\b(?:scream|scene|screed|skreen|green)\b/g, 'screen'], [/\b(?:bouncing|bounced|bounds|bounces)\b/g, 'bounce'],
  [/\b(?:gets|git|getting)\b/g, 'get'], [/\b(?:ought|owt|ott|outs|aut)\b/g, 'out'], [/\b(?:dancing|dances|danced|dents|dense)\b/g, 'dance'], [/\bplaying\b/g, 'play'], [/\b(?:a rounds?|arounds)\b/g, 'around'], [/\brunning\b/g, 'run'], [/\bflipping\b/g, 'flip'],
  [/\b(walk|roam|wander|roll|explor|mov|fly)ing\b/g, (_, w) => ({ explor: 'explore', mov: 'move' })[w] || w],
];
const PAIR = /\b(up|back|here|left|round) and (down|forth|there|right|round)\b/g; // one thing, not two

/** @returns the clauses in small letters, or null for a quotation and whatever else nobody would say to him */
function clauses(text) {
  if (typeof text !== 'string' || text.length > 180) return null;
  let s = text.trim().replace(/[‘’`´]/g, "'").toLowerCase();
  if (/["“”„«»[\]{}<>@#$%=\\/|]|\b(?:https?|www)\b|(?:^|\s)'[^']{4,}'(?:\s|$|[.!?])/.test(s)) return null;
  s = s.replace(/\s+/g, ' ').replace(/\s*[–—]\s*|\s-\s|…|\.{2,}/g, ', ');
  for (const [re, to] of HEARD) s = s.replace(re, to);
  s = s.replace(PAIR, '$1_and_$2');
  const parts = s.split(/[,.!?;:]+|\b(?:and then|and|then|after that)\b/).map((c) => c.replace(/_/g, ' ').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  return parts.length > 8 ? null : parts;
}

/** Tries it with less and less around it. @param test gives what it is, or null */
function peeled(clause, test) {
  const tried = new Set(), queue = [clause];
  while (queue.length && tried.size < 60) {
    const s = queue.shift().trim();
    if (!s || tried.has(s)) continue;
    tried.add(s);
    const hit = test(s);
    if (hit) return hit;
    const lead = LEAD.exec(s), tail = TAIL.exec(s);
    if (lead) queue.push(s.slice(lead[0].length));
    if (tail) queue.push(s.slice(0, tail.index));
  }
  return tried.size && [...tried].some((s) => LEAD.exec(s)?.[0].length === s.length || TAIL.exec(s)?.[0].length === s.length) ? { kind: 'chat' } : null; // nothing but politeness
}

const isStrong = remembered((s) => STRONG.some((re) => re.test(s)));

/** Where on the screen, when it is he who is to go there. "Go to the top" is about a page as a rule, unless he has just been told where to go. */
function sideOf(s, sent) {
  const m = SIDE.exec(s), climbs = /^(?:(?:jump|hop|climb|leap)(?: back)? (down)|climb(?: back)? (up))$/.exec(s);
  if (climbs) return climbs[1] ? 'bottom' : 'top';
  if (!m) return sent ? { up: 'top', down: 'bottom', left: 'left', right: 'right' }[BESIDE.exec(s)?.[1]] || THERE.exec(s)?.[1] : '';
  const [, verb, spot, kind, ofScreen] = m, vague = /^(?:top|bottom)$/.test(spot) && !ofScreen && !kind;
  return sent || (!vague && !(/^(?:get|step|slide|move)$/.test(verb) && !ofScreen)) ? spot : '';
}

/** One clause. @returns { kind: 'strong' | 'move' | 'chat', … } or null */
function read(clause, { out, near, sent, napping }) {
  const known = (s) => {
    if (out) {
      const away = AWAY.exec(s);
      if (away && (sent || !(/^(?:move|get|step|slide)$/.test(away[1]) || / one(?: |$)/.test(s)))) return { kind: 'move', what: 'monitor', where: away[2] };
    } else {
      // "Come out on the left monitor", and with a monitor named also "hop to the other screen"
      const at = ELSEWHERE.exec(s), over = at && !/ one(?: |$)/.test(at[0]) && (/^ on/.test(at[0]) ? /^(?:come|jump|hop|leap|climb|get)(?: (?:over|up|down|on|out))*$/ : /^(?:come|jump|hop|leap|climb)(?: (?:over|up|down|on|out))*$/);
      if (at && peeled(s.slice(0, at.index), (r) => (isStrong(r) || (over && over.test(r))) && { kind: 'strong' })?.kind === 'strong') return { kind: 'strong', where: at[1] };
    }
    // Where he is told what to do, that says more than that he is wanted.
    const can = { plain: true, out, near: out && near, nap: napping };
    const come = !out && /^come (?!on\b|out\b)(.+)$/.exec(s)?.[1]; // "come dance for me"
    const move = MOVES.find((m) => can[m.sure] && m.re.test(s)) || (come && MOVES.find((m) => m.sure === 'out' && BRINGS.has(m.what) && m.re.test(come)));
    if (move) return { kind: 'move', what: move.what };
    if (out) {
      const where = sideOf(s, sent), name = NAMED.exec(s)?.[1];
      if (where) return { kind: 'move', what: 'side', where };
      if (name && !NO_NAME.test(name)) return { kind: 'move', what: 'perch', name };
    }
    if (near && REST_OF_IT.test(s)) return { kind: 'strong' };
    return isStrong(s) ? { kind: 'strong' } : CHAT.some((re) => re.test(s)) ? { kind: 'chat' } : null;
  };
  const hit = peeled(clause, known);
  if (hit) return hit;
  let said = clause;
  while (!ANYWAY.test(said) && TAIL.test(said)) said = said.slice(0, TAIL.exec(said).index); // "come out anyway, please"
  const bold = ANYWAY.exec(said), rest = bold && said.slice(0, bold.index).trim(); // "come out even if a game is open"
  const what = bold && (rest ? peeled(rest, known) || (/^(?:just )?(?:do it|do so|come|go ahead)$/.test(rest) && { kind: 'chat' }) : { kind: 'chat' });
  return what ? { ...what, anyway: true } : null;
}

/**
 * @param about out: he is on the desktop, near: another move of his came just before and nothing else since,
 *              sent: and it was about where he is to be, for "left" and "go to the top" are about a page as a rule,
 *              napping: he sleeps out there, refused: he has just said why he stays in his bar
 * @returns null, or { come: he is asked onto the screen, moves: [{ what, where, name }], anyway, where }
 */
function wish(text, about = {}) {
  const parts = clauses(text);
  if (!parts?.length) return null;
  const understood = (list) => {
    const got = [];
    for (const c of list) {
      // Whoever asks him out goes on talking about him: "come out and play", "… and jump".
      const with_ = got.some((g) => g.kind !== 'chat') ? { ...about, out: true, near: true, sent: true } : about, it = read(c, with_);
      if (!it) return null;
      got.push(it);
    }
    return got;
  };
  const again = () => {
    const meant = parts.map((p) => MISHEARD.reduce((s, [re, to]) => s.replace(re, to), p).replace(/\s+/g, ' ').trim());
    return meant.join() === parts.join() ? null : understood(meant);
  };
  const got = understood(parts) || again();
  if (!got) return null;
  const moves = got.filter((g) => g.kind === 'move').map(({ what, where, name }) => ({ what, ...(where && { where }), ...(name && { name }) }));
  const come = got.some((g) => g.kind === 'strong'), anyway = got.some((g) => g.anyway);
  if (!come && !moves.length) return about.refused && anyway ? { come: true, moves, anyway, where: '' } : null;
  return { come, moves, anyway, where: got.find((g) => g.kind === 'strong' && g.where)?.where || '' };
}

module.exports = { wish, clauses };
