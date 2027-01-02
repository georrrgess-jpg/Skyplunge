'use strict';
// There is nobody in Bob's studio who sings or reads aloud: his own voice is heard live and is never written into a file. Who
// asks for a film with a narrator or a song with a singer is told so in the first sentence, before anything is made, and hears
// what there is instead. The maker is told as well, so that it makes that and promises nothing else.
//
//   silent('motion', 'a film with somebody talking') => { line: what Bob says, given: what the maker is told }, both '' when no voice is asked for
const WHO = '(?:some(?:body|one)|a (?:man|woman|person|child|girl|boy|narrator|speaker|presenter)|people|you|bob)';
const SPOKEN = new RegExp([
  '\\bvoice-? ?overs?\\b', '\\bnarrat(?:ion|ions|ed|or|ors|ing)\\b', '\\b(?:read|spoken) (?:aloud|out loud|by)\\b', '\\bspoken (?:words?|text|intro\\w*|comment\\w*|explanation)\\b',
  `\\b(?:with|and|where|then|plus|by) (?:then )?${WHO} (?:is |who |that )?(?:talk|speak|explain|tell|say|read|announc|narrat|present)\\w*\\b`, `\\b${WHO} (?:is |who |that |should |to )?(?:talk|speak|read|narrat|say)\\w* `,
  '\\b(?:a|the|an?y? \\w+|some|nice|deep|calm|warm|friendly|female|male|your|bob[\'’]?s) voice (?:that |which |to |then )?(?:says?|saying|reads?|reading|tells?|explains?|explaining|talks?|talking|announc\\w*|for it|in it|on it)\\b',
  '\\b(?:with|and|plus|add|has|have) (?:an? |some |your |the )?(?:\\w+ ){0,2}?voice\\b(?! (?:memo|recording|note|message|file|track))', '\\bspeak(?:s|ing)? (?:the|this|my) (?:text|words|lines)\\b',
].join('|'), 'i');
const SUNG = /\b(?:sing(?:s|ing|er|ers)?|sung|vocals?|vocalists?|a choir singing|with (?:the )?lyrics|rapp(?:er|ed|ing))\b/i;
const WORDS = /\b(?:birthday|anniversary|wedding|farewell|goodbye|love|lullaby|children['’]?s|kids?['’]?|name|school|team|club|thank[- ]you|retirement|christmas) song\b|\bsongs? (?:for|about|to) (?:my|our|his|her|their|the)\b|\b(?:my|these|the|our) (?:lines|lyrics|words|poem|verses?)\b/i;
const NO = /\b(?:no|without(?: any| a)?|not? need(?: for)?|don['’]?t (?:want|need)(?: any| a)?|instrumental|leave out(?: the)?) ?(?:voice|vocals?|singing|sing(?:er|ers)|narrat\w+|voice-? ?over|lyrics|talking|speaking)?\b/i;
const THEIRS = /\b(?:my|our|his|her|the|this|these|their) (?:\w+ )?(?:vocals?|voice|singing|narration|voice-? ?over|recordings?)\b|\b(?:vocals?|voice|narration)\S*\.\w{2,4}\b|\bi (?:sing|speak|talk|read|narrate)\b|\b(?:for|so) (?:me|i can|we can) (?:to )?(?:sing|speak|talk)\b/i; // their own voice is there or comes from them

const NONE = { line: '', given: '' };
function silent(key, text) {
  const t = String(text);
  if (NO.test(t) && !SPOKEN.test(t.replace(NO, ' ')) && !SUNG.test(t.replace(NO, ' '))) return NONE;
  if (['motion', 'slides', 'film'].includes(key)) {
    if (THEIRS.test(t) || !(SPOKEN.test(t) || /\b(?:that|who|which) sings?\b|\bwith (?:some(?:body|one) )?singing\b/i.test(t))) return NONE;
    return key === 'slides' ? { line: 'I can’t record a voice for them, so what would be said goes into the notes.', given: 'There is no voice: what would be said goes into the speaker notes, in full sentences that can be read aloud.' }
      : { line: 'I can’t record a voice for it, so what would be said stands on the screen, with room to read it or to speak over it.', given: 'There is no voice and no way to record one. What would be said stands on the screen in short captions, in step with the pictures, and the scenes leave time to speak over them. In the done sentence say that there is no voice.' };
  }
  if (key === 'music') {
    if (THEIRS.test(t) && !/\b(?:my|our|the|these) (?:lines|lyrics|words|poem)\b/i.test(t)) return NONE;
    if (SPOKEN.test(t)) return { line: 'I can’t record a voice, so I make the music with a quiet place where you speak the words.', given: 'There is no voice and no way to record one. Leave the music thin and quiet where the words are spoken, and say in the done sentence from which second to which.' };
    if (SUNG.test(t) || WORDS.test(t)) return { line: 'Nobody sings on it: you get the tune and the music, to sing your words to.', given: 'Nobody can sing here. The melody is played by an instrument that is easy to follow, in the range of an ordinary voice (A3 to D5), with one note for each syllable of the words that they gave and room to breathe between the lines. In the done sentence say that nobody sings on it.' };
  }
  return NONE;
}
module.exports = { silent };
