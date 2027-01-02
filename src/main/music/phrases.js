'use strict';
// What people say about music. Two kinds: the buttons of a player, which are steps
// like any other instant command and can be joined with them ("skip two songs and
// turn it up"), and wishes that take more than a button (`wish`): what is playing,
// a playlist by its name, a song by its singer.

const SONG = '(song|track|tune)', MUSIC = '(music|song|track|tune|playback)';
// "Shuffle this" is about a pile of cards or slides when that is what they are looking at.
const PILES = /^(?:powerpnt|winword|excel|acrobat|soffice)$/, PILE = /\b(?:Google (?:Slides|Docs|Sheets)|Presentation|Quizlet|Anki|Canva|Keynote|Solitaire)\b/i;

/** A button of the player. Where Windows can't be asked, a media key does it, if there is one. */
const button = (deed, note, about = {}) => (about.combo ? { kind: 'key', media: deed, note, ...about } : { kind: 'media', media: deed, note, ...about });
const shuffle = (on) => button('shuffle', on ? 'Shuffle is on' : 'Shuffle is off', { value: on });
const repeat = (how) => button('repeat', { one: 'This one repeats now', all: 'It starts over when it ends', off: 'Repeat is off' }[how], { value: how });

/** Adds the buttons to the instant phrases. @param has { number, front } from phrases.js */
function add(P, { number, front }) {
  const few = (n) => (Number.isInteger(n) && n > 0 && n <= 10 ? n : 0);
  const skip = (deed, combo, back) => ({ n }) => {
    const times = few(number(n));
    return times ? button(deed, times === 1 ? (back ? 'Previous track' : 'Next track') : `Went ${back ? 'back' : 'on'} ${times} songs`, { combo, ...(times > 1 && { repeat: times }) }) : null;
  };
  P.add([`(skip|next) [the] [next] {n} (songs|tracks|tunes)`, `(skip|jump|go) (ahead|forward|on) [by] {n} (songs|tracks|tunes|song|track)`], skip('next', 'nexttrack'));
  P.add([`(skip|jump|go) (back|backwards) [by] {n} (songs|tracks|tunes)`], skip('previous', 'prevtrack', true));
  P.add([
    `(go|skip|jump|take me) [back] to the (start|beginning) of (the|this|that) ${SONG}`, `restart (the|this|that) ${SONG}`, `(start|play) (the|this|that) ${SONG} (over|over again|from the (start|beginning|top)|again from the (start|beginning|top))`,
    `(play|start) (this|that) ${SONG} again`, `(rewind|back) to the (start|beginning) of (the|this|that) ${SONG}`,
  ], () => button('restart', 'Back at the start'));
  P.add([
    '(turn|switch|put) [the] shuffle (on|off)', '(turn|switch|put) (on|off) [the] shuffle', '[the] shuffle [mode] (on|off)', '(enable|disable|stop) [the] (shuffle|shuffling)', "(don't|do not) shuffle [(it|this|the music)]", 'unshuffle [(it|this)]',
  ], (_, c, t) => shuffle(!/\b(?:off|disable|stop|don't|not)\b|^unshuffle/i.test(t)));
  P.add([
    `shuffle (the|my|this) (music|songs|queue|playlist|album)`, 'shuffle (this|these|it|all|everything|them)', '(put|play) (this|it|the music|my music|the playlist|this playlist|this album|the album) on shuffle',
  ], (_, c, t) => {
    const w = front(c);
    return w && /\b(?:this|these|it|all|everything|them)$/i.test(t) && (PILES.test(w.exe) || PILE.test(w.title)) ? null : shuffle(true);
  });
  P.add([`(repeat|loop) (this|that|the) ${SONG}`, `(put|play|have) (this|that|the) ${SONG} on (repeat|loop|a loop)`, `keep (playing|repeating) (this|that|the) ${SONG}`, `repeat [the] current ${SONG}`], () => repeat('one'));
  P.add(['(repeat|loop) (this|that|the) (playlist|album|queue)', '(put|play) (this|that|the) (playlist|album) on (repeat|loop|a loop)', '(turn|switch) [the] repeat on', '(turn|switch) on [the] repeat', '[the] repeat on'], () => repeat('all'));
  P.add(['(turn|switch) [the] repeat off', '(turn|switch) off [the] repeat', '[the] repeat off', `stop repeating [(this|that|the) ${SONG}]`, `(stop|quit) looping [(this|that|the) ${SONG}]`, `(don't|do not) repeat (this|that|the) ${SONG}`], () => repeat('off'));
  P.add([`(play|resume|unpause) [(the|this|my|that)] [${MUSIC.replace(')', '|video|media)')}] [again]`, 'unpause it'], () => button('play', 'Playing', { combo: 'playpause' }));
  P.add([`pause [(the|this|my|that)] [${MUSIC.replace(')', '|video|media)')}] [again]`, 'pause it', `stop (the|this|that) (${MUSIC.slice(1, -1)}|video)`], () => button('pause', 'Paused', { combo: 'playpause' }));
}

// --- wishes -----------------------------------------------------------------------
const NOW = '(?: (?:right now|now|currently|at the moment|please|here))*';
const THIS = '(?:this|that|the|the current)', TUNE = '(?:song|track|tune|music)';
const TITLE = new RegExp(`^(?:(?:tell me |do you know )?(?:what|which) ${TUNE} (?:is|'s) (?:this|that|it|playing|on)|(?:tell me )?what(?:'s| is) (?:currently |now )?playing|what(?:'s| is) (?:${THIS} ${TUNE}|the (?:name|title) of ${THIS} ${TUNE}|${THIS} ${TUNE} called)|(?:tell me )?what ${THIS} ${TUNE} is(?: called)?|name (?:this|that) (?:song|track|tune)|what am i listening to|what are (?:we|you) (?:listening to|playing))${NOW}$`, 'i');
const ARTIST = new RegExp(`^(?:who (?:sings|sang|performs) (?:this|that|it|${THIS} ${TUNE})|who (?:made|wrote|plays|played) ${THIS} ${TUNE}|who(?:'s| is) singing (?:this|that|it|${THIS} ${TUNE})|who(?:'s| is) (?:singing|the (?:singer|artist|band))(?: (?:of|here|on) ?(?:this|that|${THIS} ${TUNE})?)?|who(?:'s| is) ${THIS} ${TUNE} (?:by|from)|what (?:artist|band|singer) is this|who(?:'s| is) (?:this|that|it) by)${NOW}$`, 'i');
const ALBUM = new RegExp(`^(?:(?:what|which) album is (?:this|that|it|${THIS} ${TUNE})(?: (?:on|from|off))?|what(?:'s| is) (?:this|the) album(?: called)?)${NOW}$`, 'i');
const SHOW = new RegExp(`^(?:show|put up|bring up|display)(?: me)? (?:what(?:'s| is) playing|the (?:song|music player|player|music controls)|now playing|the music card)(?: on (?:the|my) screen)?${NOW}$`, 'i');

const SERVICE = '(?: (?:on|in|from|with|using) (?:my )?(spotify|youtube music|you ?tube|apple music))?';
const GO = '(?:(?:go ahead and|start|begin) )?(play|put on|shuffle play|shuffle|start playing|start|listen to|i want to (?:hear|listen to)|let\'s (?:hear|listen to)|queue up|throw on|blast)(?: me)?';
const MIXED = '((?:,? (?:on|in|with) shuffle|,? shuffled|,? and shuffle it|,? in (?:a )?random order))?';
const CALLED = new RegExp(`^${GO} (?:(?:my|the|our|that) )?play ?list (?:called |named |titled )?(.{2,60}?)${MIXED}${SERVICE}${MIXED}$`, 'i');
const PLAYLIST = new RegExp(`^${GO} (?:(?:some|something) (?:from|off) )?(?:(my|the|our|that) )?(.{1,60}?) (?:play ?list)${MIXED}${SERVICE}${MIXED}$`, 'i');
const LIKED = new RegExp(`^${GO} (?:all )?(?:(?:some|something) (?:from|of) )?my (?:(?:liked|favou?rite|saved) (?:songs|tracks|music|tunes)|(?:liked|favou?rites|likes))${MIXED}${SERVICE}${MIXED}$`, 'i');
const KNOWN = new RegExp(`^${GO} (?:my |the |our )?(.{2,60}?)${MIXED}${SERVICE}${MIXED}$`, 'i');
// "The next playlist", "a new playlist" and "a playlist for a wedding" are no names.
const NO_NAME = /^(?:this|that|a|an|any|another|some|new|next|last|previous|same|first|second|third|other|right|current|whole|entire|random|good|nice|best|\d+)\b|\b(?:slides?|cards?|deck|pages?|questions?|files?|folder|videos? in)\b/i;

const BY = new RegExp(`^(?:play|put on|listen to|i want to (?:hear|listen to)|throw on|blast) (?:me )?(?:the (?:song|track|tune) )?(.{1,70}?),? by (?!the (?:door|window|way|end|book|rules?|hour|time)\\b)(.{2,50}?)${SERVICE}$`, 'i');
const NO_SONG = /^(?:(?:the|this|that|my|a|an|our|some|any|these|those) )?(?:videos?|films?|movies?|clips?|files?|recordings?|voice ?(?:note|memo)s?|games?|next|previous|first|last|second|one|ones|audio ?books?|podcasts?|episodes?|slide ?shows?|presentations?|slides?|it|this|that|something|anything|music|songs?|tracks?|album|albums|chess|cards|poker|attachment|lecture|trailer|part|role)\b/i;
const NO_SINGER = /^(?:me|myself|him|her|them|us|you|hand|ear|heart|default|accident|mistake|now|then|tomorrow|tonight|noon|\d.*|my|your|this|that|it)\b/i;

const LEARN = [
  /^(?:(?:please )?(?:remember|save|keep|store|add) (?:that )?)?(?:this|that|it)(?: (?:link|one|playlist|here))?(?:'s| is) (?:my|the|our) (.{2,60}?) (?:play ?list|mix)$/i,
  /^(?:this|that)(?: (?:link|one))?(?:'s| is) (?:my|the|our) play ?list (?:called |named )?(.{2,60})$/i,
  /^(?:remember|save|keep|store) (?:this|that|the|it)(?: (?:play ?list|link))?(?: (?:i|that i) (?:just )?copied)? as (?:my |the |our )?(.{2,60}?)(?: play ?list)?$/i,
  /^the (?:play ?list|link)(?: (?:that )?i (?:just )?copied| (?:on|in) (?:my|the) clipboard)? is (?:my |the |our )?(.{2,60}?)(?: play ?list)?$/i,
];
const LIST_ALL = /^(?:(?:what|which) playlists (?:do you|have you|can you) (?:know|remember|saved?|learned|learnt|play|got)|(?:show|tell) me (?:the|which|what) playlists you (?:know|remember))$/i;
const FORGET = /^(?:forget|don't remember|stop remembering) (?:about )?(?:my|the|our|that) (.{2,60}?) (?:play ?list|mix)(?: link)?$/i;

const service = (said) => (!said ? '' : /music/i.test(said) ? (/apple/i.test(said) ? 'Apple Music' : 'YouTube Music') : /spotify/i.test(said) ? 'Spotify' : 'YouTube');

/**
 * @param t the sentence without its politeness
 * @param knows (name) => whether a playlist goes by that name, for "shuffle gym"
 * @returns { act, ... } or null
 */
function wish(t, knows = () => false) {
  t = t.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[.!?,\s]+$/, '');
  if (!t || t.length > 140) return null;
  if (TITLE.test(t)) return { act: 'title' };
  if (ARTIST.test(t)) return { act: 'artist' };
  if (ALBUM.test(t)) return { act: 'album' };
  if (SHOW.test(t)) return { act: 'show' };
  if (LIST_ALL.test(t)) return { act: 'list' };
  let m = FORGET.exec(t);
  if (m) return { act: 'forget', name: m[1] };
  const mixed = (go, ...rest) => /shuffle/i.test(go) || rest.some(Boolean);
  m = LIKED.exec(t);
  if (m) return { act: 'playlist', name: 'liked songs', liked: true, shuffle: mixed(m[1], m[2], m[4]), service: service(m[3]) };
  m = CALLED.exec(t);
  if (m && !NO_NAME.test(m[2])) return { act: 'playlist', name: m[2], shuffle: mixed(m[1], m[3], m[5]), service: service(m[4]) };
  m = PLAYLIST.exec(t);
  if (m && !NO_NAME.test(m[3])) return { act: 'playlist', name: m[3], shuffle: mixed(m[1], m[4], m[6]), service: service(m[5]) };
  if (/\bplay ?list\b|\bmix\b/i.test(t)) for (const re of LEARN) if ((m = re.exec(t)) && !NO_NAME.test(m[1])) return { act: 'learn', name: m[1] };
  m = BY.exec(t);
  if (m && !NO_SONG.test(m[1]) && !NO_SINGER.test(m[2])) return { act: 'song', title: m[1], artist: m[2], service: service(m[3]) };
  if (SOME.test(t)) return { act: 'some' };
  m = KNOWN.exec(t);
  if (m && knows(m[2].replace(/ (?:music|mix|songs)$/i, ''), m[2])) return { act: 'playlist', name: m[2].replace(/ (?:music|mix|songs)$/i, ''), said: m[2], shuffle: mixed(m[1], m[3], m[5]), service: service(m[4]) };
  m = MOODY.exec(t);
  if (m) return { act: 'anyone', name: `${(m[1] || m[2]).trim().toLowerCase().replace(/ and /, ' ')} music` };
  m = ANYONE.exec(t);
  if (m) {
    const name = (m[2] || m[3] || m[4]).trim();
    if (SINGERS.has(plainName(name)) || ((m[1] || m[5] || KIND.test(name)) && name.split(' ').length < 6 && !NO_SONG.test(name) && !NOT_ON.test(name))) return { act: 'anyone', name };
  }
  return null;
}
const SOME = /^(?:(?:play|put on|have|stick on)(?: me)? (?:some |a bit of |a little )?(?:music|tunes|songs)|(?:put|stick|have|get|turn|switch) (?:the |some |a bit of )?(?:music|tunes)(?: back)? on|(?:turn|switch) on (?:the |some )?(?:music|tunes)|(?:i want to |i(?:'d| would) like to )?listen to (?:some |a bit of )?music)(?: (?:in the background|for me|please|now))*$/i;
// "Play something calm while I read": how it is to feel is all that they care about.
const MOOD = '(?:calm(?:ing)?|quiet|relax(?:ing|ed)|chill|soft|gentle|peaceful|soothing|mellow|cheerful|happy|upbeat|energetic|lively|sad|slow|romantic|dreamy|ambient|instrumental|festive)';
const MOODY = new RegExp(`^(?:play|put on|stick on|throw on)(?: me)? (?:something (${MOOD}(?:,? (?:and )?${MOOD})?)|(?:some |a bit of |a little )?((?:${MOOD} )+)(?:background )?(?:music|tunes|songs|sounds))(?: (?:while|when) (?:i|we)(?:'m|'re)? \\w+(?: \\w+){0,2}| (?:for|to) (?:\\w+ ){0,2}(?:dinner|reading|work(?:ing)?|study(?:ing)?|sleep(?:ing)?|cooking|relax(?:ing)?|wind down|guests|party)(?: (?:to|by))?| in the background)?$`, 'i');
// "Play Taylor Swift", "put on some Ed Sheeran". Games, shows and much else are played too, so a bare name
// counts only when it is a well-known singer's, or when they say "play some" or "on Spotify". The rest is for the model.
const ANYONE = /^(?:play(?: me)?( some)? (.{2,40}?)|put on (?:some )?(.{2,40}?)|(?:put|stick) (?:some |on )?(.{2,40}?)(?: on)?)( (?:on|in) spotify)?$/i;
const SINGERS = new Set(('taylor swift|ed sheeran|the weeknd|billie eilish|adele|drake|beyonce|rihanna|dua lipa|harry styles|ariana grande|olivia rodrigo|sabrina carpenter|justin bieber|bruno mars|coldplay|the beatles|queen|abba|eminem|kendrick lamar|kanye west|travis scott|post malone|bad bunny|sza|lana del rey|lady gaga|katy perry|' +
  'shakira|miley cyrus|selena gomez|chappell roan|noah kahan|hozier|lewis capaldi|sam smith|stormzy|central cee|arctic monkeys|oasis|radiohead|the killers|imagine dragons|twenty one pilots|one direction|little mix|bts|blackpink|fleetwood mac|elton john|david bowie|michael jackson|whitney houston|madonna|' +
  'stevie wonder|bob marley|the rolling stones|pink floyd|led zeppelin|ac/dc|metallica|nirvana|linkin park|green day|foo fighters|red hot chili peppers|u2|george michael|robbie williams|take that|kylie minogue|mozart|beethoven|chopin|ludovico einaudi|hans zimmer').split('|'));
const plainName = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
const KIND = /^(?:(?:smooth|soft|quiet|calm|chill|old|classic|good|loud|happy|sad|slow|light|modern|eighties|nineties|[789]0s) )*(?:jazz|rock|pop|hip[- ]?hop|rap|classical|blues|country|techno|house|metal|reggae|soul|funk|disco|folk|indie|lo-?fi|ambient|edm|r&b|punk|salsa|bossa nova|gospel|opera|k-?pop)(?: music)?$/i; // "put on some jazz"
const NOT_ON = /^(?:(?:the|this|that|my|a|an|your|our|his|her|with|around|along|again|back|on|more|other|of|them|and|as|at|from|to|for|in|out|up|down|about|against|together|something|anything|sound|sounds|audio|games?|number|track|part)\b)|\b(?:this|that|it|here|page|screen|slide|videos?|games?|chess|cards|catch|tag|chart|border|document|chapter|episodes?|trailer|clips?|film|movie|podcasts?|radio|recordings?|playlists?|recipe|tricks?|youtube|netflix|\w+ball|tennis|golf|sudoku|solitaire|poker|minecraft|roblox|fortnite|wordle|kahoot|and|then)\b/i;

module.exports = { add, wish };
