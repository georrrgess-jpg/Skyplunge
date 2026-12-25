'use strict';
// The guide that is there from the beginning: how learning sticks. It shows what a guide can be, works without a key and without
// the internet, and is worth reading. The figures are from Ebbinghaus (1885) and Roediger and Karpicke (2006).
module.exports = {
  title: 'How to remember what you learn', kind: 'example', source: 'Written for you to try this out',
  idea: 'Memory grows when you pull something out of your head, not when you put it in again.',
  parts: [
    {
      title: 'Why we forget',
      say: [
        { t: 'Most of what you learn is gone **within a day**, and that is normal. Your brain keeps what it needs again and lets go of the rest. Something you saw once looks like something you will never need.' },
        { t: 'Hermann Ebbinghaus measured it on himself in 1885. He learned rows of meaningless syllables and checked how much of the effort he saved when learning them again. The loss is steep at first and then almost stops: what survives the first days tends to stay for a long time.' },
        { t: 'So the best moment to act is early. Each time you bring something back, the curve starts again from the top, and it falls more slowly than before.' },
      ],
      points: ['Most forgetting happens in the first hours and days', 'After that the curve gets flat, and what is left stays', 'The brain keeps what is needed again', 'Bringing something back makes the next curve flatter'],
      figure: { kind: 'bar', title: 'How much was left of a learned list (Ebbinghaus, 1885)', lines: ['20 minutes: 58%', '1 hour: 44%', '1 day: 34%', '6 days: 25%', '31 days: 21%'] },
      formulas: [{ f: 'R = e^{-t/S}', where: [['R', 'share you still remember'], ['t', 'time since you learned it'], ['S', 'how strong the memory is']] }],
      example: { title: 'With numbers', t: 'Say a memory has a strength of $S = 2$ days. After one day you still have $e^{-1/2}$, about 61 percent. Bring it back once and the strength may double to 4 days: now it is about 78 percent after the same day.' },
      terms: [{ w: 'Forgetting curve', m: 'The line that shows how much of something learned is left as time passes.' }, { w: 'Memory strength', m: 'How slowly something is forgotten. It grows with every time you recall it.' }],
      mistakes: [{ think: 'Forgetting means you have a bad memory', but: 'Everybody forgets at much the same pace. What differs is how often, and how, people bring things back.' }],
      hook: { t: 'A path through high grass: walk it once and it closes again, walk it often and it stays.', for: [] },
      check: [{ q: 'Why is it better to look at something again tomorrow than in two weeks?', a: 'Most of it is lost in the first days. Tomorrow there is still enough left to bring back, and that makes the next loss slower.' }, { q: 'What does the flat end of the curve tell you?', a: 'What has survived the first days is likely to stay for weeks.' }],
      short: ['Steep loss in the first day, then almost flat', 'Every recall starts the curve again, and flatter', 'So review early: within a day'],
    },
    {
      title: 'Recall beats rereading',
      say: [
        { t: 'Reading a page again feels good because it looks familiar. But **familiar is not the same as known**. Nobody hands you the page in the exam.' },
        { t: 'When you close the book and try to say what was in it, your brain has to rebuild the way to it. That effort is what makes the way wider. It works even when you get stuck, as long as you look up the answer afterwards.' },
      ],
      points: ['Rereading creates a feeling of knowing, not knowledge', 'Trying to recall is what strengthens the memory', 'It works even when it is hard, if you check afterwards', 'After a week, those who recalled remember much more'],
      figure: { kind: 'bar', title: 'Remembered after one week (Roediger and Karpicke, 2006)', lines: ['Read four times: 40%', 'Read once, recalled three times: 61%'] },
      example: { title: 'The same twenty minutes', t: 'Instead of reading a chapter for the third time, put it away and write down everything you still know on an empty page. Then open it and add what is missing in another colour. What stands there in colour is exactly what you have to learn.' },
      terms: [{ w: 'Active recall', m: 'Getting something out of your own head before looking it up.' }, { w: 'Illusion of knowing', m: 'Taking the ease of reading something for knowing it.' }],
      mistakes: [{ think: 'If it feels hard, the method is not working', but: 'The effort is the method. Learning that feels easy is often gone the next week.' }],
      hook: { t: 'Close the book to open the mind.', for: [] },
      check: [{ q: 'Five minutes after learning, those who only read did a little better. Why is that misleading?', a: 'So shortly after it, everything is still fresh. The difference that matters shows after days, and then those who recalled are far ahead.' }, { q: 'What should you do when you cannot recall something?', a: 'Try for a moment, then look it up at once. The attempt prepares the place for the answer.' }],
      short: ['Familiar is not known', 'Close the book, say it, then check', 'Being stuck is fine: try first, then look'],
    },
    {
      title: 'Space it out',
      say: [
        { t: 'Five times twenty minutes on five days beat one hundred minutes in a row, although it is the same time. This is called the **spacing effect**, and it is one of the best proven facts about learning.' },
        { t: 'The best moment to come back is just before you would have forgotten. As the memory gets stronger, that moment moves further away, so the gaps may grow: a day, a few days, two weeks, a month.' },
      ],
      points: ['The same time spread over days works better than in one go', 'Come back just before you would forget', 'The gaps get longer each time', 'Cramming works for tomorrow and is gone next week'],
      figure: { kind: 'steps', title: 'Four short visits, with growing gaps', lines: ['Day 1: learn it', 'Day 2: first recall', 'Day 5: second recall', 'Day 14: third recall', 'Day 35: it stays'] },
      example: { title: 'An exam in two weeks', t: 'Split the subject into five topics. Learn one new topic each day, and begin every day with ten minutes of questions about the earlier ones. By the exam, you have met each topic four or five times without one long night.' },
      terms: [{ w: 'Spacing effect', m: 'Learning spread over time lasts longer than the same learning in one block.' }, { w: 'Cramming', m: 'Learning everything in one go, shortly before it is needed.' }],
      mistakes: [{ think: 'Once you know it, repeating is a waste of time', but: 'The recall just before you would forget is the one that helps most. Only the gaps should get longer.' }],
      check: [{ q: 'You have one hour for vocabulary this week. How do you use it best?', a: 'In several short sessions on different days, for example six times ten minutes, each beginning with what you learned before.' }],
      short: ['Same time, more days', 'Gaps grow: 1, 3, 9, 21 days', 'Begin each session with old questions'],
    },
    {
      title: 'Tie it to what you know',
      say: [
        { t: 'A new fact on its own has nothing to hold on to. Tied to something you know already, it can be reached from many sides. So ask **why** it is so, what it is like, and where you have met it before.' },
        { t: 'Words and pictures are kept in different ways. When you have both, a sentence and a sketch, there are two roads to the same thing. The sketch may be ugly: drawing it is what counts.' },
      ],
      points: ['New facts stick when they are linked to known ones', 'Asking why and how builds such links', 'A picture beside the words gives a second way to it', 'Telling it in your own words shows what is missing'],
      figure: { kind: 'mind', title: 'Four ways to give a fact something to hold on to', lines: ['New fact: ask why, compare it, draw it, teach it', 'ask why: causes, exceptions', 'compare it: like what?', 'draw it: a sketch', 'teach it: own words'] },
      example: { title: 'The planets in order', t: 'Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune are eight names without a reason for their order. “My Very Educated Mother Just Served Us Noodles” is one sentence that makes sense, and it carries all eight.' },
      terms: [{ w: 'Elaboration', m: 'Adding to a fact: reasons, comparisons, examples of your own.' }, { w: 'Mnemonic', m: 'A sentence, word or picture that carries something hard to remember.' }],
      hook: { t: 'My Very Educated Mother Just Served Us Noodles', for: ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] },
      mistakes: [],
      check: [{ q: 'Why does explaining something to a friend help you more than your friend?', a: 'You have to find the links and your own words. Where you get stuck, you have found a gap that reading would have hidden.' }],
      short: ['Ask: why, like what, where else', 'A sketch beside the words', 'Explain it aloud: gaps show at once'],
    },
    {
      title: 'Put it together',
      say: [
        { t: 'All of this fits into one small round that you can do with any subject. It takes twenty minutes, and you need nothing but the text and an empty page.' },
        { t: 'Read a short piece. Close it. Say or write what was in it. Open it again and look at what was missing. Then leave it alone until tomorrow, and begin with that. I can keep the days for you: press **Quiz me** at any part, and what you miss comes back in time.' },
      ],
      points: ['Read a short piece, then close it', 'Recall it, then compare', 'Leave it, and come back the next day', 'Begin with what was missing'],
      figure: { kind: 'cycle', title: 'One round, twenty minutes', lines: ['Read: a short piece', 'Close: put it away', 'Recall: in your own words', 'Compare: what was missing?', 'Wait: until tomorrow'] },
      example: null, terms: [], mistakes: [],
      hook: { t: 'Read, close, tell, compare, sleep.', for: [] },
      check: [{ q: 'Which step of the round do most people leave out, and what does it cost them?', a: 'The recall. Without it they only become familiar with the text, and most of it is gone within days.' }],
      short: ['Read, close, recall, compare, wait', '20 minutes a round, any subject', 'Tomorrow, start with the gaps'],
    },
  ],
};
