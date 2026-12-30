'use strict';
// What Bob can do by the names people give it: "your study guide feature", "the worksheet maker", "study mode".
// Each has its page in his window, or a sentence that shows how it is used. `sure` names are his alone; the
// others are said of programs and websites as well, so they need "your" or a word such as "feature" with them.
const W = (s) => new RegExp(`^(?:${s})$`, 'i');
const FEATURES = [
  { key: 'guides', page: 'guides', name: 'study guides', sure: W('(?:study|revision|learning|exam) ?-?guides?|cheat ?-?sheets?|guides? to study'), says: 'Here are your study guides. Tell me a topic and I’ll make a new one.', make: 'a study guide', on: (x) => `make a study guide about ${x}` },
  { key: 'sheets', page: 'sheets', name: 'worksheets', sure: W('(?:practi[cs]e |study |homework )?(?:work ?-?sheets?|problem sets?)|practi[cs]e (?:assignments?|sheets?|tests?|papers?|problems?)'), may: W('assignments?|homework(?: help(?:er)?)?|practi[cs]e'), says: 'Here are your worksheets. Tell me a topic and I’ll make one.', make: 'a worksheet', on: (x) => `make a worksheet about ${x}` },
  { key: 'study', page: 'study', name: 'Study', sure: W('study|study(?:ing)?(?: coach| cards| helper| buddy| hub)|(?:study )?flash ?-?cards?|learning (?:hub|coach)'), may: W('study(?:ing)?|learn(?:ing)?|quiz(?:zes)?|exam|trial exams?|decks?|revision'), says: 'Here is Study.', make: 'flashcards', on: (x) => `make flashcards about ${x}` },
  { key: 'tutorials', page: 'tutorials', name: 'tutorials', sure: W('tutorial (?:recorder|recordings?)'), may: W('tutorials?|how-?to'), says: 'Here are your tutorials.' },
  { key: 'rules', page: 'rules', name: 'When this, do that', sure: W('when this,? (?:do|then) that'), may: W('automations?|rules?|triggers?'), says: 'Here is “When this, do that”.' },
  { key: 'photos', page: 'photos', name: 'photo search', sure: W('photo ?-?search'), may: W('photos?|photo (?:albums?|gallery|finder)'), says: 'Here are your photos.' },
  { key: 'rewind', page: 'rewind', name: 'Rewind', sure: W('rewind'), says: 'Here is Rewind.' },
  { key: 'crew', page: 'crew', name: 'the Workshop', sure: W('(?:the )?workshop'), may: W('background (?:jobs|tasks|work)|jobs?|multi-?task(?:ing)?'), says: 'Here is the Workshop.' },
  { key: 'widgets', page: 'widgets', name: 'widgets', may: W('widgets?|cards|timers?|checklists?|sticky notes?'), says: 'Here’s what I can put on your screen.' },
  { key: 'spaces', page: 'spaces', name: 'setups', may: W('set ?ups?|work ?spaces?|layouts?'), says: 'Here are your setups.' },
  { key: 'skills', page: 'skills', name: 'skills', may: W('skills?|teach(?:ing)?|routines?'), says: 'Here is what you taught me.' },
  { key: 'learned', page: 'learned', name: 'what I’ve learned', may: W('lessons learned|corrections?|mistakes?'), says: 'Here is what I’ve learned.' },
  { key: 'memory', page: 'memory', name: 'memory', may: W('memory|memories'), says: 'Here is what I know about you.' },
  { key: 'files', page: 'files', name: 'your files', may: W('(?:file|document) search|files? (?:finder|index)'), says: 'Here are your files.' },
  { key: 'history', page: 'history', name: 'history', may: W('history|undo(?: history)?'), says: 'Here’s what I did lately.' },
  { key: 'connections', page: 'connections', name: 'connections', may: W('connections?|connected apps'), says: 'Here are your connections.' },
  { key: 'web', page: 'web', name: 'the background browser', sure: W('background browser'), may: W('browser'), says: 'Here is my own browser.' },
  { key: 'news', page: 'news', name: 'what’s new', may: W("what'?s new|news|updates?|release notes"), says: 'Here is what is new.' },
  { key: 'privacy', page: 'privacy', name: 'privacy', may: W('privacy'), says: 'Here is what stays on this PC, and what goes out.' },
  { key: 'settings', page: 'settings', name: 'settings', may: W('settings?|options|preferences'), says: 'Here are my settings.' },
  { key: 'start', page: 'start', name: 'the start page', may: W('(?:main |home |start )(?:page|screen|window|menu)|dashboard|home|spending|costs?'), says: 'Here it is.' },
  // Without a page: how it is asked for.
  { key: 'holo', name: 'holograms', may: W('holograms?|3-?d(?: models?)?'), says: 'Which one? Say for example “show me a hologram of the heart”.' },
  { key: 'scholar', name: 'finding papers', sure: W('(?:paper|literature) (?:search|finder)|citation (?:maker|generator|finder)|bibliography (?:maker|generator)'), may: W('citations?|bibliograph(?:y|ies)|zotero'), says: 'Papers about what? Say for example “find papers about sleep and memory”, and then “cite the first one in APA”.' },
  { key: 'craft-latex', name: 'LaTeX documents', may: W('la ?tex(?: documents?)?|overleaf'), says: 'What should I write? Say for example “write a lab report in LaTeX about my pendulum”.' },
  { key: 'craft-notebook', name: 'data analysis', sure: W('data analysis'), may: W('jupyter(?: notebooks?)?|statistics'), says: 'Which data? Say for example “analyse survey.csv”.' },
  { key: 'craft-cards', name: 'Anki decks', may: W('anki(?: (?:cards|decks?))?|quizlet(?: sets?)?'), says: 'From what? Say for example “make Anki cards from my biology notes”.' },
  { key: 'refs', name: 'reference boards', may: W('references?|(?:reference|mood) ?-?boards?|inspiration(?: boards?)?'), says: 'References for what? Say for example “show me references for a craftsman house”.' },
  { key: 'explain', name: 'explanations', may: W('explanations?|explainers?|explain(?:ing)?|teaching board'), says: 'What should I explain? Say for example “explain how the heart works”.' },
  { key: 'drawing', name: 'drawing', may: W('drawings?|diagrams?|mind ?maps?|charts?'), says: 'What should I draw? Say for example “draw a mind map of my project”.' },
];

const KIND = '(?:features?|functions?|functionality|tools?|modes?|sections?|pages?|parts?|areas?|screens?|panels?|menus?|windows?|makers?|builders?|generators?|creators?|things?|stuff|apps?|options?|coach|helper|hub|centers?|capabilit(?:y|ies)|abilit(?:y|ies)|systems?)';
const OPEN = "(?:open(?: up)?|show(?: me)?|bring(?: me)?(?: up)?|pull(?: me)?(?: up)?|launch|start(?: up)?|begin|use|go (?:in)?to|take me(?: in)?to|load(?: up)?|switch(?: over)? to|get(?: me)?(?: up)?|give me|display|access|run|view|see|find|activate|enter|turn on|enable|where(?:'s| is| are| can i find)|(?:i(?:'d like| want| wanna| need| would like)(?: to| you to)?|let me|let's|can i|could i|may i|(?:how|where) (?:do|can) i)(?: (?:open(?: up)?|see|use|go to|have|access|get to|find|bring up|pull up|look at|view|try(?: out)?|check out))|(?:i(?:'d like| want| need| would like))(?= (?:your|the|that) )|try(?: out)?|check out)";
const TAIL = "(?: (?:up|again|for me|please|now|real quick|on (?:my|the) screen|(?:that|which) (?:you|i|we)(?:'ve| have)? .{2,30}|you(?:'ve)? (?:have|got|made|built)|(?:here|there)))*";
const ASK = new RegExp(`^(?:${OPEN} )?((?:up |the |my |that |this |a |an |some |all |of |in )*)((?:your|bob's|bobs|its|you're|you are) (?:own |built[- ]in )?)?(.+?)$`, 'i');
const POLITE = /^(?:(?:hey|hi|ok|okay|so|um+|uh+|and|now|then|bob|please|just|(?:can|could|would|will) you(?: please)?|i(?:'d like| want| need) you to|go ahead and)\b[\s,]*)+/i;
const phrase = (s) => String(s || '').replace(/[‘’]/g, "'").replace(/[“”"]/g, '').replace(/[.!?\s]+$/, '').replace(/\s+/g, ' ').trim().replace(POLITE, '');
const tidy = (s) => phrase(s).replace(/[\s,]+(?:please|bob|thanks|thank you|for me)$/i, '');

// Static examples only. FEATURES also supplies the list of pages the model can open.
const HELP = {
  reading: 'Ask “Highlight the word gravity on this page”. For 30 seconds, try “Help more”, “Next match” or “Highlight the whole line”. Say “Clear spotlight” to finish. Windows reads the visible words locally.',
  tour: 'In my window press F1 or ask “What can I say here?” Say “Next tip” to move on, “Help more” for a spotlight or “End tour” to finish.',
  lessons: 'Visual lessons are in Discover now. Choose a picture and press “Teach me”, or ask “Teach me fractions”. Then say “Next”, “Give me an example”, “Quiz me” or “Hint”.',
  play: 'Say “Come out of the taskbar”. Then try “Do a backflip”, “Dance” or “Sit on the taskbar”. Say “Go home” when you’re done.',
  saver: 'Say “go the cheapest way today”: until midnight I use a smaller model for simple things and the Windows voice. “Back to normal today” ends it. The Cost page has the same as a choice of three, for good.',
  find: 'In my window, press Ctrl+K. Choose Files to search your folders or Calculate to try “= 15% of 80”. Choose Tools to prepare a command and review it on Start.',
  row: 'Try “Show buttons in the row for Invoice 104”. Use a label visible in your app. Check the numbers, then say “Press 1” or “Hide numbers”.',
  lines: 'Highlight a list and ask “Remove duplicate lines from the selection” or “Sort the selected lines Z to A”. Check the preview, then choose Copy.',
  swap: 'Open Dinner planner and choose Swap or Faster next to one meal. Review the dish and shopping changes, then choose Replace dinner or cancel.',
  lens: 'Move your pointer and say “Show nearby controls”. I’ll number up to eight for 30 seconds. Check the numbers, then say “Describe 1”, “Press 1” or “Hide numbers”.',
  alert: 'Say “Tell me when the Export button is ready”. Keep that window in front. I’ll watch for up to five minutes without pressing it. Say “Cancel button alert” to stop.',
  cost: 'Say “open Cost” to see what I cost today and this month, what was dearest, and what each way of working would have cost.',
  pantry: 'In Dinner planner, check off groceries you have. Press “What can I cook?” or say “Open Pantry match” to see your planned meals with the fewest missing items first.',
  screen: 'Say “Make Bob full screen” or press F11 in my window. Press F11 again to exit.',
  paint: 'Say “Draw an apple in Paint”. I’ll save a new PNG in Pictures/Bob and open it in Paint. Add “with my mouse” for a stroke-by-stroke drawing instead.',
};

/** Only a question or a request for instructions. “Show nearby controls” and “Can you draw in Paint?” are commands. */
function helpFor(raw) {
  if (typeof raw !== 'string' || raw.length > 180) return null;
  // Keep “Bob” at the end of “in Bob” and “with Bob”.
  const text = phrase(raw).toLowerCase().replace(/[\s,]+(?:please|thanks|thank you)$/, '').replace(/\bfull[- ]?screen\b/g, 'full screen');
  const how = /^(?:how (?:do i|can i|to)|(?:show|tell|teach) me how to) (.+)$/.exec(text)?.[1];
  if (how) {
    if (/^(?:make|get|put|open) (?:bob|bob's window|your window) (?:go |in |into |to go )?full screen(?: mode)?$/.test(how)) return HELP.screen;
    if (/^(?:go|enter|exit|leave|toggle|use|turn on|turn off) full screen(?: mode)? in (?:bob|bob's window|your window)$/.test(how)) return HELP.screen;
    if (/^(?:(?:get|ask) (?:bob|you) to draw in (?:ms |microsoft )?paint|(?:draw in|use) (?:ms |microsoft )?paint with (?:bob|you))$/.test(how)) return HELP.paint;
    if (/^(?:set(?: up)?|start|cancel|stop) (?:a |the |my )?button alerts?$/.test(how)) return HELP.alert;
    if (/^(?:see|show|find|number|highlight) (?:the )?nearby (?:controls|buttons|links)$/.test(how)) return HELP.lens;
    if (/^(?:click|find|choose|press|show) (?:the |a )?buttons? (?:in|on) (?:one|the right|a specific|a particular) row(?: with bob)?$/.test(how)) return HELP.row;
    if (/^(?:remove duplicate lines|sort (?:a|my|the) list|clean up (?:a|my|the) list) (?:with|in|using) bob$/.test(how)) return HELP.lines;
    if (/^(?:swap|replace|change) (?:one|a|my) (?:meal|dinner) (?:in (?:the )?dinner planner|in bob|with bob)$/.test(how)) return HELP.swap;
  }
  if (/^how (?:does bob|do you) draw in (?:ms |microsoft )?paint$/.test(text)) return HELP.paint;
  const topic = (how && /^(?:use|open|find|access) (.+)$/.exec(how)?.[1])
    || /^(?:what(?:'?s| is| are)|where(?:'?s| is| are| can i find)|what can i do with|do you have|explain|tell me about|help (?:me )?with) (.+)$/.exec(text)?.[1]
    || /^how (?:does|do) (.+) work$/.exec(text)?.[1]
    || /^what (?:does|do) (.+) do$/.exec(text)?.[1];
  if (!topic) return null;
  if (/^(?:(?:your|bob's) full screen(?: mode| button)?|(?:the )?full screen(?: mode| button)? in bob)$/.test(topic)) return HELP.screen;
  const name = topic.replace(/^(?:the |a |your |bob's )/, '').replace(/ in bob$/, '').replace(/ (?:feature|tool)$/, '');
  if (/^(?:reading light|text highlighter|text highlights|screen highlighter)$/.test(name)) return HELP.reading;
  if (/^(?:visual lessons?|lesson studio|visual study)$/.test(name)) return HELP.lessons;
  if (/^(?:window tour|window guide|bob tour)$/.test(name)) return HELP.tour;
  if (/^(?:desktop play|desktop buddy)$/.test(name)) return HELP.play;
  if (/^(?:pointer lens|nearby controls)$/.test(name)) return HELP.lens;
  if (/^button alerts?$/.test(name)) return HELP.alert;
  if (name === 'cost coach') return HELP.cost;
  if (name === 'session saver') return HELP.saver;
  if (/^(?:ctrl\s*\+?\s*k|control (?:plus )?k|bob search|finder filters|search filters)$/.test(name) && /\bbob\b|\byour\b|finder filters/.test(topic)) return HELP.find;
  if (/^(?:row controls|buttons by row|row targeting)$/.test(name)) return HELP.row;
  if (/^(?:list cleanup|selected text tools|list preview)$/.test(name)) return HELP.lines;
  if (/^(?:dinner swaps?|meal swaps?)$/.test(name)) return HELP.swap;
  if (name === 'pantry match') return HELP.pantry;
  return null;
}

/** The feature that goes by these words. @param own "your" or "feature" was said with it */
const called = (name, own = false) => FEATURES.find((f) => f.sure?.test(name)) || (own && FEATURES.find((f) => f.may?.test(name))) || null;

/**
 * "Bring up your study guide feature and make one on photosynthesis"
 * @returns { feature, rest: what is wanted of it, as a request of its own, or '', sure: only Bob has this } or null
 */
function understand(raw) {
  const text = tidy(raw);
  if (!text || text.length > 200) return null;
  const opened = new RegExp(`^${OPEN} `, 'i').test(text), words = text.replace(new RegExp(`${TAIL}$`, 'i'), '');
  const read = (said) => {
    const m = ASK.exec(said);
    if (!m) return null;
    const own = !!m[2] || /\b(?:(?:of|in) bob|of yours)$/i.test(m[3]), name = m[3].replace(/ (?:(?:of|in|inside) bob|of yours)$/i, '').replace(/^bob /i, '');
    const kind = new RegExp(`^(.+?)((?: ${own ? `(?:${KIND}|tabs?)` : KIND})+)$`, 'i').exec(name); // "the study tab" may be one of the browser
    // "The settings page" and "the history tab" may be those of a website; "study mode" is not.
    const plain = kind && called(kind[1], own || /feature|maker|builder|generator|creator|coach|hub|capabilit|abilit/i.test(kind[2]) || (/^(?:study|tutorials?|widgets?)$/i.test(kind[1])));
    const feature = called(name, own) || plain;
    // Theirs: "find my worksheet", "where is the cheat sheet", "open my problem set", "the worksheet". What has no page is only asked for as a feature.
    if (feature && !own && !kind && (/^(?:find|where|see|view|access)\b/i.test(said) || /\bmy /i.test(m[1]) || (feature.key === 'sheets' && !/s$/i.test(name)))) return null;
    if (feature && !feature.page && !kind) return null;
    return feature && (opened || own || plain) ? { feature, own, kind: !!kind, sure: own || !!feature.sure?.test(name) || !!feature.sure?.test(kind?.[1] || '') } : null;
  };
  const whole = read(words) || read(text);
  if (whole) return { feature: whole.feature, rest: '', sure: whole.sure };
  // What it is to do comes with it.
  for (const m of text.matchAll(/,? (and(?: then)?|then|so (?:that )?you can|to) (?=\w)|,? (on|about|for|covering) (?=\w)/gi)) {
    const got = read(text.slice(0, m.index)), after = text.slice(m.index + m[0].length).trim();
    if (!got || !(got.kind || got.own)) continue; // "the study guide on cells" is one of theirs, which others open
    if (/^(?:my|the|your|this|that) (?:phone|computer|pc|laptop|tablet|ipad|screen|(?:other |second |main |left |right )?(?:monitor|screen)|web|internet|left|right)\b/i.test(after)) return null;
    if (m[2]) return got.feature.on ? { feature: got.feature, rest: got.feature.on(after), sure: got.sure } : null;
    const { make } = got.feature;
    if (!make) return null; // "use your browser to find flights" is one job, for the model
    const rest = make ? after.replace(/^(make|create|write|build|generate|give me|start|do) (?:me )?(?:one|it|some|a new one|another(?: one)?)\b/i, `$1 ${make}`).replace(/^(help me (?:study|learn|understand|practi[cs]e))(?: for| about| on)? (?=\S)/i, () => `make ${make} about `) : after;
    return { feature: got.feature, rest, sure: got.sure };
  }
  return null;
}

module.exports = { FEATURES, understand, called, tidy, helpFor };
