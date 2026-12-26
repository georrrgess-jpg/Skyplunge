'use strict';
// A command to another voice assistant can be a perfectly good command to Bob too.
// Check who was called before taking out greetings, joining turns or starting a shortcut.
const OTHER = '(?:alexa|siri|cortana|bixby|(?:microsoft |github )?co[ -]?pilot|(?:open ?ai )?chat[ -]?g[ .-]?p[ .-]?t|(?:google )?gemini|claude|grok|perplexity|meta ai|google assistant|(?:windows )?voice access|dragon)';
const GREETING = '(?:hey|hi|hello|ok(?:ay)?|yo|wake up)';
const SEP = '[\\s,.:;!?…–—-]+';
const CALLED = new RegExp('^(' + GREETING + SEP + ')?(' + OTHER + '|google|meta|spotify|xbox)\\b(' + SEP + ')?', 'i');
const TRAILING = new RegExp('(?:,\\s*|\\s+hey )' + OTHER + '[.!?]*$', 'i');
const REQUEST = /^(?:please|can you|could you|would you|will you|help|what|when|which|why|how|where|who|do you|are you|i need|i want|give|answer|tell|show|set|add|make|create|write|read|explain|translate|summari[sz]e|find|look|search|open|close|switch|go|turn|dim|play|pause|resume|skip|next|previous|raise|lower|volume|mute|unmute|remind|call|send|take|start|stop|cancel|yes|no|thank|thanks)\b/i;
const NOT_YOU = /^(?:(?:sorry|no|wait)[\s,]+)*(?:i(?: wasn'?t| was not| am not|'m not) (?:talking|speaking) to you|that (?:wasn'?t|was not) (?:for|to) you|(?:i was (?:talking|speaking) to|that was (?:for|to)) (?:another (?:app|program|assistant)|someone else|somebody else))\b/i;
const CALL = /^(?:can (?:you(?: all| guys)?|everybody|everyone|anyone|anybody) (?:see (?:my|the shared) screen|hear me)(?: now| okay| clearly)?|you(?:'re| are) (?:still )?(?:on mute|muted|breaking up)|i(?:'m| am) (?:sharing my screen|on (?:a|the) call)|(?:hi|hello|hey|thanks|thank you|good (?:morning|afternoon|evening)) (?:everyone|everybody|team|guys)|i(?:'ll| will) (?:share my screen|put (?:that|it|the link) in (?:the )?chat))[\s,.!?]*$/i;
const MEETING = /^(?:zoom(?:meetings|workplace)?|teams|ms-?teams|discord|webex|ciscocollabhost|skype|slack)$/i;
const MEETING_PAGE = /^(?:meet|zoom meeting|google meet|microsoft teams) [-–—|] | [-–—|] (?:google meet|microsoft teams|discord|zoom meeting)(?: [-–—|] |$)/i;
const BOB = /^(?:(?:hey|hi|hello|okay|ok|yo|please|so|well|oh|now|listen|sorry|um+|uh+)[\s,.:!?-]+)*(?:bob|bobby|skydive)\b/i;
const BOB_LAST = /[,\s]+(?:bob|bobby|skydive)[.!?]*$/i;
const CONTENT = /^(?:type|write|say|repeat|dictate|search|google|look up|ask|send|tell|text|email)\b/i;
const CHAT = /^(?:stop generating|regenerate (?:that|your (?:last )?(?:answer|response))|(?:start|switch to|end) (?:advanced )?voice mode|(?:read|use|edit) (?:my |the )?(?:last|previous) prompt)[\s,.!?]*$/i;
const ASSISTANT = /^(?:chatgpt|claude|copilot|gemini|perplexity|grok)$/i;
const ASSISTANT_PAGE = /(?:^| [-–—|] )(?:chatgpt|claude|(?:microsoft )?copilot|(?:google )?gemini|perplexity|grok)(?: [-–—|] |$)/i;

/** 'wake' is a name all by itself. Give the next breath to the same listener. */
function addressed(text, front, waiting = false) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/^(?:(?:um+|uh+|oh|well|so|and|then)[\s,.!]+)+/i, '');
  if (!t || BOB.test(t)) return '';
  const m = CALLED.exec(t);
  if (m) {
    const rest = t.slice(m[0].length);
    // "Google train times", "Spotify isn't working" and "ChatGPT vs Claude" are about them.
    const cue = m[1] || /[,;:!—–]/.test(m[3] || '');
    if (!rest) return m[1] || /^(?:alexa|siri|cortana|bixby)$/i.test(m[2]) ? 'wake' : '';
    if (cue || (!/^(?:google|meta|spotify|xbox)$/i.test(m[2]) && REQUEST.test(rest))) return 'other';
  }
  if (BOB_LAST.test(t)) return '';
  if (waiting || NOT_YOU.test(t) || (!CONTENT.test(t) && TRAILING.test(t))) return 'other';
  // An open call alone says very little. Consult the foreground only for words
  // normally said to the people in it, never for control of the PC or an answer.
  if (CALL.test(t)) {
    const w = front?.();
    if (w && (MEETING.test(w.exe) || MEETING_PAGE.test(w.title))) return 'other';
  }
  if (CHAT.test(t)) {
    const w = front?.();
    if (w && (ASSISTANT.test(w.exe) || ASSISTANT_PAGE.test(w.title))) return 'other';
  }
  return '';
}

module.exports = { addressed };
