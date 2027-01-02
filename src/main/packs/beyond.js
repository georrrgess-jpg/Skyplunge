'use strict';
// A short wish names only the main thing: "make an apple". What a professional would add unasked is told here, and only to
// those who are making something in a program. What each program needs for it stands in ../know, the last check in ../finish.js.
// For everyday things there is a line for each kind, and only that one goes along: with the wish itself, see
// ../parts/forward.js, and with the job of a helper.
const MAKE = '(?:make|create|build|set up|put together|draw up|prepare|start|do|work out|plan|write|draft|design|type|give|come up with|organi[sz]e|help(?: me)?(?: with| make| write| plan)?|need|want)';
const kind = (re, line) => [new RegExp(re.replace(/MAKE/g, MAKE), 'i'), line];
const KINDS = [
  kind('\\b(?:clean up|tidy(?: up)?|sort out|organi[sz]e|clear up|dedupe|remove (?:the )?(?:doubles|duplicates)|get .{0,30} in order)\\b.{0,40}\\b(?:lists?|contacts?|tables?|sheets?|data|names|addresses|spreadsheet|inventory|catalogue|folders?|files|downloads)\\b', 'one form for all names, dates and numbers; doubles and near doubles found and counted; nothing thrown away without saying so; at the end what was changed, how much, and what was left alone and why'),
  kind('\\b(?:minutes|notes) (?:of|from|for) (?:this|the|our|my|today.s|yesterday.s) (?:meeting|call|stand-?up|session)\\b|\\bmeeting (?:minutes|summary)\\b|\\b(?:summari[sz]e|sum up|write up) (?:the|our|this|my) (?:call|meeting|session)\\b', 'the decisions first, then each task with who does it and until when, then what is still open; nothing that was not said'),
  kind('\\b(?:compare|comparison of|(?:which|what) .{0,40}\\b(?:is|are) (?:the )?(?:better|best)|pros and cons)\\b(?!.{0,20}\\b(?:files?|versions?|documents?|tabs?)\\b)', 'a clear pick at the top with its reason; the same points for each, side by side; prices with their date; who should take the other one instead'),
  kind('\\b(?:reply|answer|respond|write back)\\b.{0,50}\\b(?:customers?|mail|email|message|her|him|them|landlord|client|letter|review|request|inquiry|to [a-z]+)\\b', 'every question in their message answered; what happens next, who does it and until when; their tone; anything only the user can know left as one open point that you name, never made up'),
  kind('\\b(?:cover|application|motivation|recommendation|reference) letter\\b', 'the two or three things this place asks for, each with a proof from what is known of them; why this place and no other; one page, no phrases; what only the user knows is asked for or named at the end, never made up'),
  kind('\\b(?:complain|complaint|refund|dispute|appeal|cancell?ation|terminat\\w+|notice to|claim(?! that)|letter to|(?:formal|resignation|business) letter|resign(?:ation)?)\\b', 'the facts with their dates in order; what is wanted and until when; calm and short; what follows otherwise, in one sentence. Facts that only the user knows are asked for or named at the end, never made up'),
  kind('\\b(?:cv|c\\.v\\.|resume|résumé|curriculum vitae)\\b', 'results with figures before duties, the newest first, one page if it fits, worded for the job they name; what is missing asked for in one line, never made up'),
  kind('\\binvit(?:e|ation|ations|ing)\\b.{0,60}', 'what, when with the weekday, where, how to get there, until when and to whom to answer, what to bring; one warm sentence that is not a set phrase'),
  kind('\\b(?:chart|graph|diagram) (?:of|from|for|with|showing|about)\\b|\\b(?:bar|line|pie) (?:chart|graph)\\b', 'the kind that fits (bars to compare, a line over time, a pie only for a few parts of a whole); a title that says what it shows; units; sorted; colours that can be told apart; what stands out named in one sentence'),
  kind('\\binvoices? (?:for|to|over|of|about|from me|template)\\b|\\b(?:MAKE|bill)\\b.{0,30}\\b(?:invoice|quotation|cost estimate|credit note|receipt|(?:price )?quote(?! (?:from|by|of|about)\\b))\\b', 'its own number, next in their sequence if that can be seen, its date and until when it is due; who sends and who receives it with their addresses; each item with amount and price, totals as formulas; how to pay. Nothing on it that they did not say or that is not known: no extra item, reserve, discount or tax. What is missing is left as a marked blank and named at the end, the tax line above all'),
  kind('\\b(?:budget|expenses?|spending|household costs|savings plan|cost (?:plan|overview|estimate)|price list)\\b', 'totals and shares as formulas, not typed figures; the usual items people forget; a small reserve; amounts in one currency; the largest item named at the end; guesses marked as guesses'),
  kind('\\b(?:study|revision|exam|learning|training|workout|running|marathon|practice) (?:plan|schedule|timetable|program)\\b|\\btimetable\\b|\\bschedule for (?:my )?(?:exams?|studies|revision|training)\\b', 'worked back from the date; the hardest first and often; short blocks with breaks and what to do in each; repeats spread out; a day in reserve; fixed appointments left free'),
  kind('\\b(?:MAKE|plan)\\b.{0,30}\\b(?:dinners?|meals?|menus?|lunches|breakfasts?|recipes?)\\b|\\bmeal plan\\b|\\bshopping list for\\b', 'amounts for the number of people; one shopping list in the order of a shop; what is left over used again; one quick meal for a late day; what can be made ahead'),
  kind('\\b(?!plan\\b)MAKE\\b.{0,40}\\b(?:checklist|packing list|to-?do list|list of)\\b', 'grouped and in the order it is done; what most people forget; amounts where they matter; nothing twice'),
  kind('\\b(?:seat(?:ing)?|sitting|table) (?:plans?|charts?|arrangements?)\\b', 'every table with its number and as many places as they said; the hosts marked; lines to write on where no names were given, and none made up; with names also one list from A to Z that says who sits where; big enough to read at the door'),
  kind('\\b(?:plan|itinerary|organi[sz]e|programme|program|schedule|put together|work out)\\b.{0,40}\\b(?:trip|day|weekend|week|holiday|vacation|tour|visit|party|wedding|event|afternoon|evening|route|journey|night out|picnic|birthday)\\b|\\bitinerary\\b', 'times that fit, with the way from one to the next; opening days looked up; one alternative for rain or a full house; what has to be booked ahead and until when; room to breathe'),
  kind('\\bMAKE\\b.{0,40}\\b(?:report|essay|article|blog post|newsletter|proposal|handout|guide|instructions|manual)\\b', 'the point in the first lines; each part with one thing to say; examples or figures with their source; a last line on what to do with it; no filler'),
];
/** A deed on something that is there already wants nothing added. */
// "Drag the club budget to the other window" names a budget and wants none.
const HANDS_ON = /^(?:(?:please|bob|can you|could you|now|and|then|just)[, ]+)*(?:(?:drag|drop|pull|press|push|tap|hit|switch|select|tick|line up|pin|unpin|swap|put|place|stick|nudge|shift|resize|minimi[sz]e|maximi[sz]e|hide|attach) (?:the|that|this|my|it|them|all|both|our)\b|(?:the|that|this|my|there's) .*\b(?:pull|press|drag|line|move|nudge|shift|push|click|tap) (?:it|that|them|the|this)\b)/i;
const MERE = /^(?:(?:please|bob|can you|could you|now|and)[, ]+)*(?:open|close|print|save|find|show(?: me)?|delete|rename|move|copy|read|send|download|upload|look at|go to|click|scroll|undo|translate|fix the (?:spelling|typo)|what|when|where|who|how much|how many|is|are|do i|did)\b/i;
/**
 * What somebody of the trade would add unasked to a thing of this kind, for the model that makes it.
 * @returns one line, or ''
 */
function beyond(text) {
  const t = String(text).replace(/[‘’]/g, "'").trim();
  const line = !MERE.test(t) && !HANDS_ON.test(t) && t.split(/\s+/).length >= 3 && KINDS.find(([re]) => re.test(t))?.[1];
  return line ? `They named only the main thing. Without being asked, somebody of the trade sees to this: ${line}. Leave out what does not fit the wish, and say in half a sentence what you added` : '';
}

module.exports = {
  beyond,
  order: 44,
  when: /\b(?:make|create|build|model|design|sculpt|compose|produce|draw up|put together|edit|lay ?out|set up)\b.*\b(?:blender|3-?d|fl studio|ableton|bandlab|soundtrap|garage ?band|lmms|reaper|cubase|studio one|photo ?shop|photopea|gimp|krita|illustrator|affinity|inkscape|figma|canva|power ?point|google slides|slides?|presentation|poster|flyer|logo|banner|thumbnail|beat|song|track|melody|video|reel|trailer|montage|premiere|resolve|after effects|cap ?cut|clipchamp|website|web ?page|on (?:the |my )?screen)\b/i,
  section: `# Making something: go a step beyond the wish
They name only the main thing. Do unasked what a professional would not hand over without, before done:
3D: a material with a fitting colour on each part, the small parts one knows it by, smooth shading, light, shown in Material Preview
Music: drums, bass, chords and a melody that fit, an intro, a change, an ending, levels that leave room
Pictures and slides: one clear accent, few colours, even margins, a picture or chart where it helps, no placeholder left
Video: a strong first second, cuts on the beat, even sound, a title and a clean end
Then look at it once as a strict customer and better the weakest point. Add nothing that contradicts the wish, costs money or touches their other work. Say in half a sentence what you added.`,
};
