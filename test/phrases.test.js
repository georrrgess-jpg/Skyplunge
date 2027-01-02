'use strict';
// What people say, and who is to do it, with every part of Bob there at once.
// The table is the best of some eight hundred sentences that were tried.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { Skill } = require('../src/main/connect/skill');
const { isQuestion } = require('../src/main/quick');
const { begun } = require('../src/main/language');

// Who it goes to: [what is said]. "|" where either is fine. In brackets what came before.
const SAID = {
  memory: [
    // second thoughts: what they ended up with counts, see src/main/mended.js
    'remember that Sam is my brother, no, my cousin', 'remember that my boss is Karen no wait her name is Carol', 'Remember my locker is 14, sorry, 41', 'remember that Sam likes tea, I mean coffee', 'remember that my sister lives in Rome, actually in Milan',
    'Remember that Dana is my manager.', 'remember my son\'s name is Leo', 'My dentist is Dr. Patel, remember that.', 'okay so remember, my car is a blue Honda',
    'um remember that uh my license plate is B K R T 4 1 2', 'dont forget that i prefer aisle seats', 'remember im allergic to nuts', 'well actually remember my new address is 12 Elm Street',
    'remember that I don\'t like tea, coffee is fine though', 'whos my manager', 'whats my sisters name', 'What do you know about Dana?', 'show me what you know about Dana',
    'Forget about the spare key.', 'forget that my sister is Anna', 'Forget everything you know about me.', '[busy] remember that Sam is my brother',
  ],
  undo: [
    'Undo everything you just did.', 'can you undo all that', 'uh undo all that', 'undo all this', 'lets undo everything you did', 'Can you undo what you just did to my files?', 'What did you just do?',
    'show me what you did', 'show me your history', 'clear your history', '[moved] what happened', '[moved] move it back', '[busy] undo everything you just did', '[busy] what have you done so far',
  ],
  'undo|last': ['[moved] put it back'], // since 10.0 one order for all that he did, see parts/last.js
  skills: [
    'do my weekly invoice for Miller', 'do my weekly invoice for Miller and Sons', 'do my weekly invoice for Fix and Go', 'Can you run my morning routine', 'What skills do you have?', 'start recording a skill', 'Look at what I\'m doing',
    'let me show you how to do my taxes', 'start watching me', '[after: let me teach you my expense report] okay that\'s it bob',
    // since 10.0 two wishes in one breath are two: the program waits in line until the invoice is done, see together() in session.js
    'do my weekly invoice for Miller then open Spotify',
  ],
  tasks: [
    'Remember to buy milk.', 'don\'t forget to feed the cat', 'don\'t forget to call Sam tomorrow at 5', 'remember to pay the rent on Friday', 'remember to call the dentist tomorrow at nine', 'Remind me to teach Sam the invoice tomorrow at 10', 'remind me to undo the settings tomorrow at 9',
    'Every morning at 8 check my email', 'What\'s on my to-do list?',
  ],
  connections: [
    'Any new mail?', 'um any new mail', 'bob please check my mail', 'any mail from Dana', 'whats on today', 'so um whats on tomorrow', 'hey bob um am i free friday at 2', 'whens my next meeting', 'Do I have anything tonight?', 'Am I free this weekend?',
    'What\'s on Friday morning?', 'What\'s on tomorrow, I mean Friday?', 'what does my week look like', 'show my connections', '[after: what\'s on today] what about tomorrow', '[after: what\'s on today] and on Friday', '[after: any new mail] read it to me', '[busy] any new mail',
    'Did Dana write back?', 'Has Dana answered yet?', 'who emailed me', '[after: any new mail] what does she want',
  ],
  library: ['What does my lease say about pets?', 'what did the landlord say about the deposit', 'Did the landlord say anything about the deposit?', 'Search my documents for the insurance policy', 'find invoice 114 in my files', '[busy] find invoice 114 in my files', '[after: what does my lease say about pets] open it'],
  web: [
    'In the background, find me a quiet dishwasher under 600 dollars.', 'while I work find a used road bike under 600 near Ottawa', 'okay bob in the background find me a cheap kettle with good reviews', 'while I\'m at lunch, find a birthday gift for my dad under 50 dollars',
    'While I\'m in this meeting, look up reviews of the Dyson V15', 'Without touching my mouse, find the cheapest flight to Rome in May',
  ],
  alongside: ['in the background, research electric bikes', 'In the background find out who won the game', '[busy] who wrote Hamlet'],
  shelf: ['show me my boards', 'Make a chart of what I copied'],
  spaces: [
    'Save this as my school setup.', 'um remember this layout as work', 'okay save my windows as gaming', 'which setups do I have', 'open my gym setup', 'whats in my gym setup', 'show my setups', 'add Spotify to my gym setup', 'delete my gym setup', '[after: save this as my school setup] whats in my school setup',
    '[after: save this as my school setup] add Spotify to it', '[after: save this as my school setup] set up for school', '[after: save this as my school setup] undo that', '[after: save this as my school setup] open my school setup',
  ],
  ocr: [
    'Copy the text from this window', 'um can you copy the text from the screen please', 'read the text in this picture', 'what does this letter say', 'copy the text from this screenshot', 'copy the text from nowhere.png', 'summarise this scan', 'copy the text in the top half of the screen',
    'copy the table from this screenshot', 'copy just the phone number from this picture', 'whats the total on this receipt', 'read me the second paragraph of this letter', 'copy the email address from the picture I copied',
  ],
  'self|wake': ['Turn off hey Bob', 'Listen for your name'],
  art: ['draw a fox with mountains in the background'],
  quick: ['whats twelve times nine', 'can you hear me', 'thank you'],
  'in line': ['[busy] then do my weekly invoice for Miller', '[busy] after that, do my weekly invoice for Miller'],
  stop: ['never mind', '[busy] forget it'],
  // Nothing of this may be taken for something that Bob does there and then, nor go to the lane that has no eyes.
  agent: [
    // a skill, and something else besides
    'do my weekly invoice for Miller, no, for Baker', 'do my weekly invoice for Miller and then print it', 'do my weekly invoice for Miller and email it to him', 'don\'t do my weekly invoice',
    // second thoughts, and what is in front of them
    'Remember that the second paragraph is too long', 'remember to always use British spelling', 'don\'t forget to add the total at the bottom', 'don\'t forget to pay attention', 'remember to bring the window to the front', '[busy] don\'t forget to thank Sam', 'Forget the shed', 'forget about Dana\'s email', 'forget yesterday\'s meeting',
    // in the background of a picture, or of the PC
    'find the person in the background', 'find the photo with the red car in the background', 'search for a picture with a beach in the background', 'check if anything is downloading in the background', 'Look at the woman in the background', 'see what\'s eating the battery in the background',
    'which programs run in the background', 'who is the man in the background', 'write an email with a photo of us in the background', 'find some music to play while I work', 'find a mail for my boss in the background',
    // not a lesson
    'look at me', 'look at this', 'start watching', 'start recording', 'watch the clock', 'let me teach you a lesson',
    // not their files, not their history, not their mail
    'when does my contract end', 'Undo what you did to the table.', 'What happened?', 'what was that', 'New email.', 'put my phone back', 'Check my email address on this form', '[after: any new mail] delete it', '[moved] put the title back',
    // and something else besides
    'find the lease in my documents and email it to Dana', 'search my documents for the insurance policy and open it', 'find the email about the invoice and save the attachment',
    // what only eyes can tell
    'Did anyone write to me?', 'what does she want', 'did she answer', 'What time is the meeting?', 'what\'s on the second monitor', '[bare] any new mail',
    '[bare] do my weekly invoice',
    // no setup of windows
    'set up for the party', 'change the layout of this page', 'save this layout as a PDF', 'close everything else on this list', 'what does the setup file do',
  ],
  // two questions in one breath, and both are answered here
  connections: ['what\'s on today and what\'s the weather'],
  sense: ['Set a timer for the pasta, 9 minutes'],
  pc: ['Set up the printer'],
  question: ['when is Easter in Greece', 'What did Trump say about tariffs?'],
};

for (const [who, all] of Object.entries(SAID)) {
  test(`what people say: ${who}`, { timeout: 60000 }, async (t) => {
    const wrong = [];
    let i = 0;
    const work = async () => {
      while (i < all.length) {
        const [, state = '', text] = /^(?:\[([^\]]+)\] )?(.*)$/.exec(all[i++]);
        const b = await everyone(t, { busy: state === 'busy', moved: state === 'moved', bare: state === 'bare' });
        if (state.startsWith('after: ')) await b.route(state.slice(7), { wait: 5 });
        const got = await b.route(text, { wait: 5 });
        if (who === 'ocr' && process.platform !== 'win32' && got.tried?.includes(who)) got.who = who; // only Windows can read here, so elsewhere it is passed on
        if (!who.split('|').includes(got.who)) wrong.push(`${state && `[${state}] `}${text} -> ${got.all.join('+') || got.who}`);
        b.talk.stopEverything();
        b.talk.end();
        b.quit();
      }
    };
    await Promise.all(Array.from({ length: 8 }, work));
    assert.deepEqual(wrong, []);
  });
}

test('what he answers is true, and sounds like somebody who listened', async (t) => {
  const told = async (text, options) => {
    const b = await everyone(t, options);
    const { said } = await b.route(text, { wait: 5 });
    b.talk.end();
    return said;
  };
  assert.equal(await told('Forget about the spare key.'), 'Forgotten: the spare key is in the shed.');
  assert.equal(await told('What did you just do?'), 'There’s nothing in my history yet.');
  assert.match(await told('clear your history'), /Press “Clear” there/, 'it is not wiped yet, and he does not say so');
  assert.equal(await told('remember im allergic to nuts'), 'Got it. You’re allergic to nuts.');
});

test('about the calendar he says neither more nor less than he looked at', async () => {
  const at = (...a) => new Date(2027, 0, ...a).getTime(); // the 5th is a Tuesday
  const lunch = { n: 1, title: 'Lunch', start: at(5, 12), end: at(5, 13) };
  const asked = async (text, days = (from, to) => Array.from({ length: Math.round((to - from) / 86400e3) }, (_, i) => ({ day: from + i * 86400e3, open: true, gaps: [], allDay: [] }))) => {
    const calendars = {
      list: async (from, to) => ({ events: [lunch].filter((e) => e.start < to && e.end > from), failed: [], old: NaN }),
      free: async (from, to) => ({ days: days(from, to), hours: [540, 1020], failed: [], old: NaN }),
    };
    const skill = new Skill({ calendars, hasMail: () => false, hasCalendar: () => true, now: () => at(5, 9) });
    let told = '';
    for (const one of text.split(' / ')) told = (await skill.match(one)?.run())?.answer;
    return told;
  };
  assert.equal(await asked('What’s on today?'), 'Today: 12 PM Lunch.');
  assert.equal(await asked('Do I have anything tonight?'), 'Nothing on your calendar tonight.', 'there is lunch today');
  assert.equal(await asked('What’s on this morning?'), 'Nothing on your calendar this morning.');
  assert.equal(await asked('What’s on Friday morning?'), 'Nothing on your calendar on Friday morning.');
  assert.equal(await asked('Am I free this weekend?'), 'Between 9 AM and 5 PM you’re free Saturday the whole time; Sunday the whole time.');
  assert.doesNotMatch(await asked('When am I free this week?'), /Saturday|Sunday/, 'a week is about its working days');
  assert.equal(await asked('What’s on today? / And tomorrow?'), 'Nothing on your calendar tomorrow.');
  assert.equal(await asked('And tomorrow?'), undefined, 'after nothing about a day it may be about anything');
});

test('a question about somebody unnamed goes on in the conversation it belongs to, and else to where the mails are', () => {
  assert.ok(isQuestion('was he married', { after: true }));
  assert.ok(isQuestion('when was he born', { after: true }));
  assert.ok(!isQuestion('what does she want'));
});

test('only the noise at the start goes, and what is to be written down stays', () => {
  assert.equal(begun('um whats on today'), 'what\'s on today');
  assert.equal(begun('hey Bob, uh, undo that'), 'hey Bob, undo that');
  assert.equal(begun('type um dont panic'), 'type um dont panic');
  assert.equal(begun('Ernie is here'), 'Ernie is here');
  assert.equal(begun('um'), 'um');
});
