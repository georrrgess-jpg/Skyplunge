'use strict';
// Where a wish belongs is not only in its words. "Make name labels, the file is open there" is for the program that stands before
// them, and so is "make name labels" while a label printer does: a tool of his own behind it would make a second one that nobody
// asked for. And some of what is said between the wishes is no wish at all: "show me before you print" is how the one before it is
// to be done. It stays with that one, or whoever prints would never hear it.
const { unquoted } = require('./clauses');
const { productOf } = require('../craft/parts');

const straight = (t) => unquoted(String(t).replace(/[‘’]/g, "'"));

const ACT = '(?:you (?!go\\b|leave\\b|stop\\b|sleep\\b)\\w+|it|that|they|them|this|anything|printing|sending|ordering|buying|booking|paying|posting|publishing|submitting|saving|deleting|uploading|going on|moving on|the (?:print|order|upload))';
/** "Show me before you print", "let me check it first", "don't send it until I've seen it", "ask me before you order anything". */
const CHECKED = new RegExp('^(?:(?:and|but|so|then|please|just|also|oh)[, ]+)*(?:'
  + `(?:show|ask|tell|warn|check with|run it by|wait for)(?: (?:it|them|that))?(?: to)? me(?: (?:it|them|that|the (?:(?:final|finished|whole|new) )?(?:draft|text|result|picture|layout|preview|design|mail|e-?mail|letter|message|list|price|total|order|file|page|print|version)|how it looks|what it looks like|first|again))*,? (?:before|first before|until)\\b.*\\b${ACT}\\b.*`
  + '|(?:show|ask)(?: (?:it|them))?(?: to)? me first|(?:check|confirm) (?:it )?with me(?: first| before .+)?'
  + `|(?:let me|i (?:want|would like|'d like) to) (?:see|check|look at|read|approve|have a look at|go over)(?: (?:it|them|that|this|the \\w+))?(?: (?:over|first|myself))*(?:,? before .*\\b${ACT}\\b.*)?`
  + `|make sure (?:that )?i(?:'ve| have)? (?:see|seen|check|checked|read|approve|approved) .*\\bbefore\\b.*`
  + '|(?:book|buy|order|send|print|delete|remove|post|publish|submit|change|save|move|pay|upload) nothing\\b.*'
  + "|(?:don't|do not|never) (?:\\w+|hand in|send off|check out)(?: (?:it|them|that|anything|yet|off|out))* (?:until|before|unless|without) (?:i(?:'ve| have|'m| am)?|my|me|asking|telling|showing)\\b.*"
  + ')$', 'i');
/** @returns whether it says how the wish before it is to be done, and is none of its own */
const checked = (p) => CHECKED.test(straight(p).trim().replace(/[.!?\s]+$/, ''));

// "Draw a red circle around Day ticket": a mark on something goes where that something is, and no desk makes a picture of it.
const MARKS = /(?:^|[.!?,;]\s+|\b(?:and|then|please|you|to)\s+)(?:draw|put|make|add|place|set|do|paint|stick|trace)\b(?: me| us)?\s+(?:an?|the|two|three|some|another|one)\s+(?:(?!(?:of|with|for|about)\b)[\w-]+\s+){0,3}(?:circles?|rings?|ovals?|box(?:es)?|rectangles?|squares?|frames?|arrows?|lines?|cross(?:es)?|ticks?|check ?marks?|underlines?|outlines?|borders?|brackets?)\s+(?:right\s+)?(?:a?round|under(?:neath)?|below|over|through|next to|beside|above|from|pointing (?:at|to)|at|behind|between|to)\s+(?!(?:a|an)\b)\S/i;

/** "The file is open there", "I have it open": what they mean stands before them. */
const IS_OPEN = /\b(?:(?:is|are|it's|that's|they're|'s) (?:already |still |right )?open(?: (?:there|here|already|now|in front|on (?:my|the) screen|in (?!the (?:evening|morning))\w+))?(?=$|[,.;]| and )(?! (?:on|from|until|till|at|all|late|today|tomorrow))|(?:i(?:'ve| have)(?: got)?|i left) (?:it|them|that|the [\w-]+(?: [\w-]+)?|everything) (?:already )?open\b|(?:on|in) (?:my|the) screen(?: (?:right )?now)?$|(?:in|with) the (?:program|app|window|editor|tool) (?:that(?:'s| is) )?(?:open|in front(?: of me)?|here)\b)/i;
// These hold the user's own work, and no tool of his stands behind them: what is to be done to "my picture in Paint" is done in Paint.
const EDITORS = '(?:ms |microsoft )?(?:paint(?:\\.net| 3d)?|gimp|krita|word|publisher|canva|figma|affinity|procreate|one ?note|notepad|google (?:docs|slides|drawings))';
const OWN_THERE = new RegExp(`\\b(?:on|onto|around|round|in|into|to|under|over|above|below|behind|beside|next to|of|from|remove|crop|resize|rotate|change|recolou?r|erase|fix|fill|flip|edit|paint|sharpen|brighten|darken) (?:my|the|this|that) (?:(?!(?:in|on|of)\\b)[\\w-]+ ){1,3}(?:that(?:'s| is) )?(?:open )?in ${EDITORS}\\b`, 'i');
const SOMETHING_NEW = /^(?:(?:please|now|then|and|also)[, ]+)*(?:make|create|design|write|build|turn|convert|compose|prepare)(?: me| us)? .*\b(?:from|out of|of|using|based on|like) (?:my|the|this|that) /i; // made of it, and not done to it
const marks = (p) => MARKS.test(straight(p));
const pointsAt = (p) => { const t = straight(p).replace(/[.!?\s]+$/, ''); return IS_OPEN.test(t) || (OWN_THERE.test(t) && !SOMETHING_NEW.test(t)); };

const MAKER = /^(?:maker|printer|print|creator|create|designer|design|builder|build|studio|editor|edit|generator|writer|composer|pro|master|wizard|factory|press|shop)$/;
const single = (w) => w.toLowerCase().replace(/(?<=[^s])s$/, '');
/** The words of a program's name: "LabelPrinter.exe" is "label" and "printer". What it has open is not looked at: a page about posters makes none. */
const called = (app) => String(app).replace(/\.exe$/i, '').replace(/(?<=\p{Ll})(?=\p{Lu})/gu, ' ').split(/[^\p{L}]+/u).filter(Boolean).map(single);
/** Whether the program in front is there for the very thing: labels in a label printer, a badge in "Badge Maker". */
function madeBy(p, app) {
  const names = called(app), own = names.filter((w) => w.length > 2 && !MAKER.test(w));
  if (!own.length || (own.length === names.length && !/(?:maker|printer|creator|designer|builder|editor|writer|generator)$/.test(own.at(-1)))) return false;
  const head = straight(p).split(/\b(?:about|on|of|for|with|in|from|that|which|to|showing|called|named)\b|[,.:(]/i)[0], words = (productOf?.(p)?.thing || head).toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2).map(single);
  return words.slice(1).some((w) => own.some((o) => o === w || o.startsWith(w) && MAKER.test(o.slice(w.length)))) || own.includes(words.at(-1));
}

// "Scroll to the reviews and tell me what people complain about": a step through what stands in front of them, and what is to be
// read there. A helper with a browser of his own sees neither the place nor their basket, so the two are one wish for the same hand.
const STEP = new RegExp('^(?:(?:please|now|then|just|quickly|also)[, ]+)*(?:'
  + 'scroll\\b(?! (?:through|of)\\b.*\\b(?:online|web)\\b)|(?:page|zoom) (?:up|down|in|out)\\b|(?:double.?click|right.?click|click|tap|press|hover)\\b'
  + "|(?:go|jump|switch|flip|turn|skip|move|change|get)(?: me)?(?: (?:back|down|up|over|on|forward|ahead))* to (?:the )?(?:(?:next|previous|last|first|other|right|left|second|third|fourth|fifth|sixth|\\w+)(?: one)? (?:page|tab|sheet|slide|chapter|section|paragraph|column|row|window|cell|step|screen)s?\\b|(?:page|tab|sheet|slide|chapter|section|paragraph|row|column|cell|line|step) [\\w.]+|(?:very )?(?:top|bottom|end|beginning|start)\\b|(?:reviews|comments|ratings|settings|menu|footer|basket|cart|checkout|description|details)\\b)"
  + '|open (?:the )?(?:next|previous|last|first|other|second|third|fourth|fifth|\\d+(?:st|nd|rd|th)) (?:tab|sheet|slide|link|result|one)\\b)', 'i');
const READ_THERE = /^(?:(?:please|then|just|also)[, ]+)*(?:(?:tell|show|read|explain|give)(?: (?:me|us|it|that|this|them))?\b|explain\b|(?:check|see|look|find out|make sure)\b|(?:what|which|who|how|is|are|does|do)\b)/i;
/** Whether the first is a step in what is in front and the second what is to be read off where it leads. */
const stepThere = (p) => STEP.test(straight(p).trim()), readsThere = (a, b) => stepThere(a) && READ_THERE.test(straight(b).trim());

module.exports = { checked, marks, pointsAt, madeBy, stepThere, readsThere };
