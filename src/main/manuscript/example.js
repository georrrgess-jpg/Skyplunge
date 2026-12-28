'use strict';
// The ready example on the empty page of "Review a long text": a short handbook with a few things to find in it. It
// opens without a key, without cost and without a file.
const LINES = ['Handbook for new colleagues', 'Chapter 1', 'Welcome to the workshop. This handbook says how we work, whom to ask, and what to do when something breaks.',
  'The office opens at 8 in the morning. Everybody has a key of their own, and whoever comes first makes the the coffee.', 'A bicycle can be left in the yard. The parking lot behind the house has room for 12 cars.',
  'Chapter 2', 'Time off', 'You have 25 days of vacation a year. Ask for them two weeks before, so that somebody can take over.',
  'When you are ill, call before nine. You recieve your full pay from the first day.', 'The answer to a request takes 3 days.',
  'Chapter 3', 'Tools and machines', 'Read the card at the machine before you switch it on for the first time. The saw in the back room is only for those who have been shown how it works, because its blade goes on turning for a while after it has been switched off and because the guard has to be set anew for each kind of wood that is cut on it.',
  'Seperate the waste: wood goes into the brown box, metal into the grey one, and everything else into the box at the door.', 'Broken tools are written down on the gray board next to the stairs.',
  'Chapter 4', 'Money', 'Keep every receipt and hand it in by the end of the month. The answer to a request takes 5 days.', 'Nothing above 100 dollars is bought without asking first.',
  'Welcome to the workshop. This handbook says how we work, whom to ask, and what to do when something breaks.'];
const example = () => ({ name: 'Handbook for new colleagues', paragraphs: LINES.map((text, i) => ({ id: 'p' + (i + 1), text, page: 1, heading: i === 0 ? 0 : ['Time off', 'Tools and machines', 'Money'].includes(text) ? 2 : 0 })) });
module.exports = { example };
