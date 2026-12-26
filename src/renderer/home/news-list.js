// What is new in this version, for the page "What's new". The big ones first, with a picture and something to try:
//   { icon: from icons.js, title, text: a sentence or two, page: the page it lives on | say: what he does when it is tried, does: the word on the button }
// `small` ones stand below them, to be read only. What needs a page that is not there is left out.
export const NEWS = [
  { icon: 'key', title: 'I say what is wrong with OpenAI', text: 'When OpenAI refuses something, I tell you the reason and what helps. If only one way of listening is refused, I use the other one and go on.', page: 'settings', does: 'Check my key' },
  { icon: 'flow', title: 'I stay with the job', text: 'Ask me something in the middle of a task: I answer and carry on where I was. Add something, change something, or give me another job for later.' },
  { icon: 'clock', title: 'Leave long jobs to me', text: 'I count what is done, wait while the internet is gone or the PC sleeps, and offer to go on after a restart. At the end I say what I could not do.' },
  { icon: 'check', title: 'Fewer wrong clicks', text: 'I look at what is under the pointer before I click, leave out clicks that change nothing, and put it right when a button slips away.' },
  { icon: 'layout', title: 'Move and resize explanations', text: '“Put it on the left and make it bigger”, “it’s in my way”, “swap them”. For explanations, 3D models, pictures and widgets, by voice or by hand.', say: 'Explain how the heart works' },
  { icon: 'brush', title: 'Much better in Paint', text: 'I copy a picture with your mouse in its true colours, look at it as I go and mend what is off. It takes a few minutes: say “quickly” or “in detail”.' },
  { icon: 'compass', page: 'lab', title: 'Discover', text: 'Pictures you can go into: turn them, pull a slider, see what happens, and try a mission. 17 topics from the heart to compound interest, or one of your own.' },
  { icon: 'layout', title: 'Deeper explanations', text: 'Told inside a picture of the thing itself, in four levels. Press a part to see what it does, take it away, or guess before I show it.', small: true },
  { icon: 'undo', title: 'Pick up earlier tasks', text: '“Carry on with the budget from yesterday”, “how far did you get with the trip?”, “same as last time, but for March”.', small: true },
  { icon: 'tasks', title: 'Several wishes in one breath', text: 'I take them apart, do side by side what can be, try a failed one once more and tell you everything in one go.', small: true },
  { icon: 'flow', title: 'Whole ways through menus', text: 'File, Export, PDF in one step, right-click menus too, and I remember the way for next time.', small: true },
  { icon: 'spark', title: 'Think ahead', text: 'I mention a clash in your calendar or a missing attachment. How often is up to you, in Settings under How I work.', small: true },
];
