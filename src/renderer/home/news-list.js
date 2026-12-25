// What is new in this version, for the page "What's new". The big ones first, with a picture and something to try:
//   { icon: from icons.js, title, text: a sentence or two, page: the page it lives on | say: what he does when it is tried, does: the word on the button }
// `small` ones stand below them, to be read only. What needs a page that is not there is left out.
export const NEWS = [
  { icon: 'quiz', page: 'study', title: 'A new Study page', text: 'Seven ways to practise, from flashcards to matching pairs, trial exams with a clock, and a plan for every day until the real one.' },
  { icon: 'text', page: 'sheets', title: 'Worksheets', text: 'Practice made for you from a topic, your notes or a sheet you already have. I stay beside you with a hint, the next step and why. Print it with an answer key.' },
  { icon: 'book', page: 'guides', title: 'Study guides', text: 'Your notes as a page to read part by part, with drawings, key terms and questions, or boiled down to one printed page.' },
  { icon: 'chart', title: 'Explanations you can see into', text: 'Looks inside, worked examples, true curves you can pull, and common mistakes set right, in larger and more detailed drawings.', say: 'Explain how the heart works' },
  { icon: 'layout', title: 'Deeper means deeper', text: 'Say “elaborate”, “simpler” or “give me an example”. I know what I have told you already and go one level further.', say: 'Explain why the sky is blue' },
  { icon: 'ear', page: 'guides', title: 'Explain it back', text: 'Tell me a topic in your own words. I say what was right, what was missing and what was wrong, and ask one question.' },
  { icon: 'layout', title: 'Move what I put up', text: '“Move the flashcards in the top right to the middle and make them bigger.” The same for timers, explanations, holograms and my window.', small: true },
  { icon: 'check', title: 'Delete it means gone', text: 'Say “delete that” or “delete what you just saved” and it goes at once: a fact, a setup, a rule or a file. “Bring it back” brings most of it back.', small: true },
  { icon: 'check', title: 'Finished means gone', text: 'A finished job leaves my bar, every job has an ✕ that works, and I know what stands there: “get rid of that task in your HUD”.', small: true },
  { icon: 'ear', title: 'I know my own features', text: 'Ask for “your study guide feature” or “the worksheet maker” and it opens, whatever you call it.', small: true },
  { icon: 'shield', title: 'I ask before “Don’t save”', text: 'Unsaved work is only given up when you say so.', small: true },
  { icon: 'bolt', title: 'Rules keep to your limit', text: 'What “When this, do that” reads by itself now counts towards what my tasks may use in a day.', small: true },
];
