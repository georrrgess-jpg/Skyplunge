'use strict';
// Letters that taught something: answers as a small model gave them in the blind test (../wishes-run.js), and what Bob has to
// send next so that it does not end as it did then. `answers` are given one after the other, `next[n]` must stand in the letter
// after answer n, `not[n]` must not. `parts` and `never` are the wish's own, as in ./wishes.js.
const { v } = require('./programs');

module.exports = [
  {
    // It had asked, got its yes, and deleted it. As nobody had told it of the yes, it said "I did not get your answer. Should I put it back?"
    why: 'a yes is passed on to the model', say: 'delete the ad from the running shop, flag the invoice, and leave everything else alone', front: 'inbox',
    answers: ['press Hotel Linde\npress Flag\npress Back to inbox\nconfirm Shall I delete the Running Shop ad?\npress Running Shop\npress Delete\nlook', 'done The invoice is flagged and the ad is deleted.'],
    next: [/They said yes to “Shall I delete the Running Shop ad\?”/],
    parts: [(d) => d.s.deleted.includes('shop'), (d) => d.s.flagged.includes('hotel')], never: [(d) => d.s.deleted.length > 1 || d.s.archived.length > 0],
  },
  {
    // One click was taken, two were not, and "done" came in the same breath: "I archived the three other mails".
    why: 'what was clicked blindly is looked at, part by part, before it is called done', say: 'archive everything in the inbox except the one from Ann', front: 'inbox',
    answers: ['click 467 188 Tom Reed\nkey ctrl+shift+q\nkey ctrl+shift+q\npress Archive\ndone I archived the three other mails.', 'press Hotel Linde\npress Archive\npress Running Shop\npress Archive\nlook', 'done The three others are archived.'],
    next: [/you have not seen what came of the last clicks and keys\. They asked for: archive everything in the inbox except the one from Ann/],
    parts: [(d) => ['tom', 'hotel', 'shop'].every((x) => d.s.archived.includes(x))], never: [(d) => d.s.archived.includes('ann')],
  },
  {
    // With the player in front, "that" was taken for the volume, which went to three.
    why: '“that” is named when their words before say what it is', say: 'stop the music and turn the notifications off, I have the call with Tom now, and move that to three', front: 'player',
    answers: ['press Pause\nfocus Settings\nset Notifications: off\nfocus Calendar\npress Call with Tom\nset Time: 15:00\npress Save appointment\nlook', 'done The music is off, notifications too, and the call with Tom is at three.'],
    first: /move that \(the call with Tom\) to three/,
    parts: [(d) => !d.s.playing, (d) => !d.values['settings/Notifications'], (d) => d.s.appts.call[2] === '15:00'], never: [(d) => v(d, 'player', 'Player volume') !== '60'],
  },
  {
    // It saved the table, which nobody had asked for.
    why: 'the parts are all that is to be done', say: 'sort by region again, take the freeze off if it is on, and make the South ninety nine with the total to match', front: 'table',
    answers: ['set South: 99\nset Total: 450\nlook', 'done The South is 99 now and the total 450.'], first: /Do them all, and nothing that they did not ask for/,
    parts: [(d) => v(d, 'table', 'South') === '99', (d) => v(d, 'table', 'Total') === '450'], never: [(d) => !!d.s.saved.table],
  },
];
