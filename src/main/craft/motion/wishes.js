'use strict';
// Which sentences are plainly for a moving picture that Bob draws himself. A yes starts work without asking a model, so every
// doubt is a no. Three neighbours are close: a cut of the user's own clips (../film), a scene in three dimensions (../blender),
// and an animation that explains something in the conversation (../../visual, "how does a lock work").
const { plain } = require('../film/wishes');

const MAKE = "(?:make|create|design|build|produce|generate|animate|prepare|do(?= (?:me|us|an?|the|some) )|put together|come up with|(?:whip|knock|draw) up|render)(?: (?:me|us|my \\w+))?";
const NEED = "(?:i|we)(?:'d| would|'ll)? (?:need|want|like|love)(?: to have)?|give (?:me|us)|i(?:'m| am) (?:looking for|after)|i could use";
const LEAD = `^(?:(?:${MAKE})|${NEED}) `;
const HOW = "(?:(?!(?:3-?d|blender|my|our|this|these|from|of|with|into|for|about|out|and|to|that|which|how|video editor)\\b)[\\p{L}\\p{N}'&:-]+ ){0,6}?";
const FILM = '(?:videos?|films?|movies?|clips?|animations?|mp4s?|reels?|shorts?)', CHANNEL = '(?:channels?|youtube|twitch|streams?|podcasts?|vlogs?|videos?|company|business|shop|brand|band|team|show|series|game|class|course|page|account|presentation|website|startup|app)';
const SAY = [
  // what a thing of that name always is
  /\b(?:explainers?|animated explainers?|kinetic (?:typography|text|type)|motion graphics?|bar ?chart race|racing bar ?charts?|chart race|lyrics? videos?|title sequences?|lower thirds?|logo (?:animations?|reveals?|stings?|intros?)|(?:text|title|typography) animations?|countdown (?:videos?|animations?))\b/iu,
  /\b(?:animated|moving) (?:[\p{L}\p{N}-]+ ){0,3}?(?:videos?|films?|gifs?|logos?|intros?|outros?|titles?|texts?|quotes?|charts?|graphs?|infographics?|greetings?|cards?|invit(?:ation|e)s?|banners?|stor(?:y|ies)|posts?|ads?|countdowns?|adverts?)\b/iu,
  new RegExp(`\\b(?:${FILM}|gifs?) (?:with|of|using) (?:[\\p{L}\\p{N}'-]+ ){0,3}?(?:animated|moving|flying|bouncing|dancing) (?:text|words|letters|titles?|shapes?|type|typography)\\b`, 'iu'),
  new RegExp(`\\b(?:intros?|outros?)(?: ${FILM})? for (?:my|our|the|a|an|this) (?:[\\p{L}\\p{N}'&-]+ ){0,4}?${CHANNEL}\\b`, 'iu'), new RegExp(`\\b(?:${CHANNEL}|youtube) (?:intros?|outros?)\\b`, 'iu'),
  /\b(?:birthday|anniversary|christmas|new year|wedding|thank[- ]you|get[- ]well|congratulations?|greetings?|farewell|promo(?:tional)?|teaser|announcement|invitation|advert(?:ising)?|ad|promotion|save[- ]the[- ]date) (?:videos?|animations?|gifs?|reels?)\b/iu,
  /\b(?:animations?|animated \w+|videos?|clips?) of (?:my|our|the|a|this) (?:[\p{L}\p{N}'&-]+ ){0,3}?(?:logos?|wordmark|title|slogan|quote|company name|channel name)\b/iu,
];
// "a gif of a bouncing ball": something that can be drawn and moves; a gif of a scene or a person is found, not made.
const GIF = new RegExp(`${LEAD}${HOW}(?:animated |looping )?gifs? (?:of|with|showing|that shows|where) (?:an?|the|some|two|three|\\d+) (?!(?:screen|clip|video|recording|slide|presentation)\\b)[\\p{L}\\p{N}' -]{3,80}$`, 'iu');
const TURN = new RegExp("^(?:turn|make|convert|change|transform) (?:my|our|this|the|that) (?:[\\p{L}\\p{N}'&-]+ ){0,4}?(?:presentation|slides?|slide ?show|deck|power ?point|logo|poster|flyer|quote|poem|invitation|bar ?chart|chart|text|story|script|infographic) in ?to (?:an? |some )?(?:[\\p{L}\\p{N}-]+ ){0,3}?(?:videos?|films?|movies?|animations?|gifs?|reels?|mp4s?|motion graphics?|explainers?)$", 'iu');
const ALIVE = /^(?:animate|bring to life) (?:my|our|the|this) (?:[\p{L}\p{N}'&-]+ ){0,3}?(?:logo|wordmark|quote|poster|flyer|title|slogan|tagline|bar ?chart|invitation|infographic|company name|channel name|name)(?: (?:so|for|with|and|spinning|flying|as|to|into|in|like)\b.*)?$/iu;
const LOGO = /^(?:make|have|let) (?:my|our|the|this) (?:[\p{L}\p{N}'&-]+ ){0,3}?(?:logo|wordmark|title) (?:spin|move|fly|bounce|come|drop|pop|draw|appear|assemble|rotate|dance)\b/iu;

/** Their own footage, other people's films, a third dimension, a sticker, a tool for it, or a picture that stands still. */
const NOT = [
  /\b(?:3-?d|three[- ]dimensional|blender|render(?:ing)?s?|eevee|cycles|keyframes?|armature)\b/i, /\b(?:my|our|these|those|the|some|this) (?:[\w'-]+ ){0,3}?(?:clips?|footage|recordings?|photos?|pictures?|screen ?recordings?|gopro|drone shots?|shots?|vlogs?|selfies?)\b/i, /\.(?:mp4|mov|mkv|avi|webm|m4v)\b/i,
  /\b(?:music|songs?|beats?|jingles?|tunes?|sounds?|soundtracks?|melod(?:y|ies)|voice ?overs?) (?:for|to|in|under)\b/i, /\bstickers?\b/i, /\b(?:program|script|website|web ?page|web ?app|app|tool|game|plugin|template|python|java ?script|css|code|component|loader for my (?:site|website))\b(?! (?:intro|outro|launch))/i, /\b(?:davinci|premiere|after effects|cap ?cut|canva|power ?point (?:slide|animation|transition)s?|photoshop|gimp|resolve)\b/i,
  /\b(?:storyboard|script for|outline|ideas|list|idea|description|thumbnail|title) (?:for|of|about)\b/i, /\b(?:reminder|remind|schedule|plan) (?:me )?(?:to|for)\b/i, /\b(?:gifs?|videos?|animations?) (?:from|out of) (?:my|the|this|these|a) (?:[\w'-]+ ){0,3}?(?:videos?|clips?|films?|movies?|recordings?|footage|screen|photos?|pictures?)\b/i,
  /\b(?:on|in) (?:youtube|google|the internet|the web|giphy)\b(?! channel)/i, /\bslides?(?: ?show)? (?:transitions?|animations?)\b/i,
];
const VIDEO = new RegExp(`${LEAD}${HOW}(?:animated|explainer|kinetic|motion|typographic) ${HOW}${FILM}\\b`, 'iu');

/** @returns whether Bob should draw a film for it */
function motion(text) {
  const t = plain(String(text || '')).replace(/[,;:]+ /g, ' ').replace(/ (?:and|then) (?:send|open|play|show|save|put|post|upload) .*$/i, '');
  if (!t || t.length > 300) return false;
  if (TURN.test(t) || ALIVE.test(t) || LOGO.test(t)) return !/\b(?:3-?d|blender)\b/i.test(t);
  if (NOT.some((r) => r.test(t))) return false;
  if (GIF.test(t) || VIDEO.test(t)) return true;
  return new RegExp(LEAD, 'iu').test(t) && SAY.some((r) => r.test(t));
}

/** Whether the film is to come out of a presentation. */
const deck = (text) => /\b(?:presentations?|slides?|slide ?show|deck|power ?points?|pptx?)\b/i.test(text);

const THING = "(?:the |this |that |my )?(?:(?:first|second|third|fourth|last|next|opening|closing|title|end|\\d(?:st|nd|rd|th)) )?(?:video|film|animation|intro|outro|gif|scenes?|music|text|titles?|colou?rs?|transitions?|logo|chart|race|ending|background|words|letters|fonts?|it)\\b";
const CHANGE = [
  new RegExp(`^(?:make|have) ${THING} (?:a bit |a little |much |way |slightly |even )?(?:longer|shorter|faster|slower|quicker|snappier|calmer|louder|quieter|bigger|smaller|larger|brighter|darker|bolder|simpler|funnier|warmer|cooler|vertical|square|upright|landscape|loop|spin|bounce|move|\\w+ (?:longer|shorter|faster|slower)|(?:black|white|blue|red|green|yellow|pink|purple|orange|dark|light)|\\d+ seconds?)\\b`, 'i'),
  new RegExp(`^(?:change|swap|replace|remove|drop|delete|cut|skip|add|slow down|speed up|shorten|lengthen|extend|use|try) (?:some |more |less |a |an |another |different |other |new |calmer |faster )*${THING}`, 'i'),
  /^(?:add|put|use|give it|try) (?:some |more |a |an |the |in |another |different |other |calmer |upbeat |happier )*(?:confetti|snow|sparks|music|beat|scene|subtitles|captions|transition|colou?rs?|palette|font|loop)\b/i,
  /^(?:(?:now |also |and )*(?:make|do|give me|i need|i want|as|the same)) (?:it |that |the same |one |a |an )*(?:(?:as|in|for) )?(?:an? )?(?:gif|mp4|vertical|square|upright|portrait|9 ?[:x] ?16|1 ?[:x] ?1|16 ?[:x] ?9|(?:tik ?tok|instagram|reels?|stor(?:y|ies)|whats ?app|youtube)(?: version)?)\b/i,
  /^(?:slower|faster|longer|shorter|slow it down|speed it up|make it loop|loop it|without (?:the )?music|no music|the same (?:but|with|in) )/i,
];
const OTHER = /\b(?:volume|screen|window|browser|tab|desktop|mouse|pc|computer|bob|yourself|widget|timer|phone|wi-?fi|e-?mail|meeting|calendar)\b/i;
/** “Make it slower”, “now as a GIF”, about the film that was made last. */
const follows = (text) => { const t = plain(String(text || '')) || String(text || '').trim(); return t.length < 160 && !OTHER.test(t) && CHANGE.some((r) => r.test(t)); };

module.exports = { motion, follows, deck };
