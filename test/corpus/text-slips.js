'use strict';
// Texts, wishes and what a model may well answer: at first with a slip, as models make them, and right once it
// is told. Each is [what goes wrong, text, wish, first reply, second reply, how the document must be in the end].
// `fine` are answers that are right at once and must not be asked for twice.
const MAIL = 'Hi Sam,\n\nthe meeting is on Monday at 3 pm. The budget is $12,500 and the file is at https://files.example.org/q3?id=77.\n\nThanks,\nAnn';
const LONG = 'The new office opens in spring and everybody who works in the old building will move there over two weekends. Boxes are handed out on the ground floor, and each team packs its own things. The lift is only for heavy furniture, so please use the stairs whenever you can.';

const slips = [
  // --- length
  ['too long for "two sentences"', LONG, 'Put this in two sentences', 'We move in spring. Each team packs. Please use the stairs.', 'We move in spring, and each team packs its own things. Please use the stairs.', (t) => t.split('. ').length === 2],
  ['over the words', LONG, 'Say this in under 15 words', 'The new office opens in spring and everybody moves there over two weekends with their own boxes.', 'We move to the new office in spring. Each team packs.', (t) => t.split(/\s+/).length < 15],
  ['over the characters', LONG, 'Get this under 100 characters', 'The new office opens in spring, everybody moves over two weekends, and each team packs its own things on the ground floor.', 'We move to the new office in spring. Pack your own things.', (t) => t.length < 100],
  ['not shorter at all', LONG, 'Shorten this', LONG.replace('new', 'brand-new'), 'We move in spring over two weekends. Each team packs, and the lift is for furniture only.', (t) => t.length < LONG.length * 0.7],
  ['not longer at all', 'The lift is broken. Use the stairs until Friday please.', 'Make this longer', 'The lift is broken. Use the stairs until Friday.', 'The lift is broken at the moment, so please use the stairs until it is repaired on Friday. Thank you for your patience.', (t) => t.length > 80],
  ['too many points', LONG, 'Turn this into three bullet points', '• We move in spring\n• Boxes downstairs\n• Teams pack\n• Take the stairs', '• We move in spring\n• Each team packs\n• Take the stairs', (t) => (t.match(/•/g) || []).length === 3],
  ['no list', LONG, 'Turn this into bullet points', 'We move in spring, each team packs, take the stairs.', '• We move in spring\n• Each team packs', (t) => t.startsWith('•')],
  ['a list although none was wanted', '• We move in spring\n• Each team packs its own things', 'Rewrite this as one paragraph', '• We move in spring.\n• Each team packs.', 'We move in spring, and each team packs its own things.', (t) => !t.includes('•') && !t.includes('\n')],
  ['half as long', LONG, 'Make this half as long', LONG.slice(0, 230), LONG.slice(0, 106), (t) => t.length < 160],
  ['one line', LONG, 'Get this into one line', 'We move in spring.\nEach team packs.', 'We move in spring, and each team packs.', (t) => !t.includes('\n')],
  // --- language
  ['answered in English to a German text', 'Wir sehen uns am Montag und ich bringe die Zahlen mit, wenn das für dich passt.', 'Make this friendlier', 'See you on Monday, and I will bring the numbers along if that works for you!', 'Ich freue mich auf Montag und bringe die Zahlen gern mit, wenn das für dich passt!', (t) => /freue/.test(t)],
  ['not translated', 'We will send you the new contract when it is ready, and you can sign it at home.', 'Translate this to German', 'We will send the new contract to you when it is ready, and you can sign it at home.', 'Wir schicken Ihnen den neuen Vertrag, wenn er fertig ist, und Sie können ihn zu Hause unterschreiben.', (t) => /Vertrag/.test(t)],
  ['the wrong language', 'We will send you the new contract when it is ready, and you can sign it at home.', 'Translate this to Portuguese', 'Le enviaremos el nuevo contrato cuando esté listo, y usted lo puede firmar en su casa con los suyos.', 'Enviaremos o novo contrato para você quando estiver pronto, e você pode assinar em casa.', (t) => /você/.test(t)],
  ['shorter and in Dutch, but only shorter', LONG, 'Make this shorter, and in Dutch', 'We move in spring and each team packs its own things. You can use the stairs.', 'We verhuizen in het voorjaar en ieder team pakt zijn eigen spullen in. Neem de trap als dat kan.', (t) => /verhuizen/.test(t)],
  // --- facts
  ['the link is gone', MAIL, 'Make this friendlier', MAIL.replace(/ and the file is at \S+/, '.').replace('the meeting', 'our meeting'), MAIL.replace('the meeting', 'our lovely meeting'), (t) => t.includes('https://files.example.org/q3?id=77.') && t.includes('lovely')],
  ['the link is changed', MAIL, 'Make this more formal', MAIL.replace('id=77', 'id=7').replace('Hi', 'Dear'), MAIL.replace('Hi', 'Dear'), (t) => t.includes('id=77') && t.includes('Dear')],
  ['a number is changed', MAIL, 'Make this more formal', MAIL.replace('12,500', '15,200').replace('Hi', 'Dear'), MAIL.replace('Hi', 'Dear'), (t) => t.includes('12,500')],
  ['a number is lost', 'We sold 480 units in May, which is 35 more than in April.', 'Reword this', 'We sold many units in May, which is more than in April.', 'In May we sold 480 units, 35 more than in April.', (t) => /480/.test(t) && /35/.test(t)],
  ['a number is made up', 'We sold more units in May than in April, and the team is happy.', 'Make this more professional', 'We sold 25% more units in May than in April, and the team is delighted.', 'Unit sales rose from April to May, to the delight of the team.', (t) => !/25/.test(t)],
  ['the day is gone', 'Please bring the report to Peter on Thursday, he waits for it.', 'Make this more polite', 'Could you please bring the report soon? He is waiting for it.', 'Could you please bring the report to Peter on Thursday? He is waiting for it.', (t) => /Peter/.test(t) && /Thursday/.test(t)],
  ['the mail address is gone', 'Write to jo.lee@example.org when you are done with the form.', 'Make this friendlier', 'Just drop us a line when you are done with the form!', 'Just drop a line to jo.lee@example.org when you are done with the form!', (t) => t.includes('jo.lee@example.org')],
  ['half of a long text is gone', Array(6).fill(LONG).join('\n\n'), 'Make this more formal', LONG, Array(6).fill(LONG.replace('everybody', 'all staff')).join('\n\n'), (t) => t.split('\n\n').length === 6],
  // --- words
  ['the word is still there', 'It is a very good plan and a very quick one for all of us.', 'Rewrite this without the word very', 'It is a very good and quick plan for all of us.', 'It is an excellent plan and a quick one for all of us.', (t) => !/\bvery\b/i.test(t)],
  ['still with emojis', 'See you soon! 🎉 It will be fun 😀 for all.', 'Make this more formal and remove the emojis', 'We look forward to seeing you. 🎉 It will be a pleasure.', 'We look forward to seeing you. It will be a pleasure.', (t) => !/\p{Extended_Pictographic}/u.test(t)],
  // --- how it stands there
  ['a full stop in the middle of a sentence', 'Please bring the numbers from last week to the office.', 'Reword this', 'Last week’s figures.', 'Last week’s figures.', (t) => t === 'Please bring last week’s figures to the office.', { selected: 'the numbers from last week' }],
  ['the quotation marks are gone', 'She said "we are late" twice.', 'Reword this', 'We are running behind.', 'x', (t) => /"We are running behind\.?"|"we are running behind\.?"/.test(t), { selected: '"we are late"' }],
  ['quotation marks around it', LONG, 'Reword this', `"${LONG.replace('The new', 'Our new')}"`, 'x', (t) => t.startsWith('Our new')],
  ['other list signs', '- bring the box\n- close the door', 'Make this more formal', '• Kindly bring the box\n• Kindly close the door', 'x', (t) => t === '- Kindly bring the box\n- Kindly close the door'],
  ['other numbers signs', '1) bring the box\n2) close the door', 'Make this more formal', '1. Kindly bring the box\n2. Kindly close the door', 'x', (t) => t === '1) Kindly bring the box\n2) Kindly close the door'],
  ['the blank lines are gone', 'Hi Sam,\n\nsee you there.\n\nAnn', 'Make this friendlier', 'Hi Sam,\nso happy to see you there!\nAnn', 'x', (t) => t === 'Hi Sam,\n\nso happy to see you there!\n\nAnn'],
  ['blank lines that were not there', 'Bring the box.\nClose the door.\nTurn off the light.', 'Make this more polite', 'Please bring the box.\n\nPlease close the door.\n\nPlease turn off the light.', 'x', (t) => !t.includes('\n\n')],
  ['the indents are gone', 'Steps:\n    bring the box\n    close the door', 'Make this more polite', 'Steps:\nplease bring the box\nplease close the door', 'x', (t) => t === 'Steps:\n    please bring the box\n    please close the door'],
  ['the line ends of Windows', 'Bring the box.\r\nClose the door.', 'Make this more polite', 'Please bring the box.\nPlease close the door.', 'x', (t) => t === 'Please bring the box.\r\nPlease close the door.'],
  ['the colon is gone', 'What to bring:\nyour box', 'Reword this', 'Please bring.', 'x', (t) => t.startsWith('Please bring:'), { selected: 'What to bring:' }],
  ['a remark in front', '"Hello there," he said.', 'Reword this', '```\n"Hello there," he told us.\n```', 'x', (t) => t === '"Hello there," he told us.'],
  // --- only a part
  ['more than the second paragraph', 'We are late.\n\nThe box is at the door.\n\nCall me.', 'Make the second paragraph friendlier', null, null, (t) => t.startsWith('We are late.\n\n') && t.endsWith('\n\nCall me.') && t.includes('*')],
  ['the first line is changed too', 'Moving day\nBring the box to the door.\nCall me when you are there.', 'Make this friendlier but keep the first line', null, null, (t) => t.startsWith('Moving day\n') && t.includes('*')],
  ['the last sentence only', 'We are late. The box is at the door. Call me.', 'Make the last sentence more polite', null, null, (t) => t.startsWith('We are late. The box is at the door. ') && t.includes('*')],
  // --- grammar: the model likes to change more than what is wrong
  ['more than the mistakes', 'I have recieved teh box. It is, like, super heavy and stuff.', 'Fix the spelling', { fix: 'have recieved teh box => have received the box', all: 'I have received the box. It is very heavy.' }, null, (t) => t === 'I have received the box. It is, like, super heavy and stuff.'],
  ['a name is "corrected"', 'Jon Smyth has went home.', 'Fix the grammar', { fix: 'has went home => has gone home', all: 'John Smith has gone home.' }, null, (t) => t === 'Jon Smyth has gone home.'],
  ['grammar in a long text', `${LONG}\n\nIt dont matter who come first.\n\n${LONG}`, 'Fix the grammar', { fix: 'It dont matter who come first => It doesn’t matter who comes first', all: `${LONG.replace('everybody who', 'everyone who')}\n\nIt doesn’t matter who comes first.\n\n${LONG}` }, null, (t) => t === `${LONG}\n\nIt doesn’t matter who comes first.\n\n${LONG}`],
  ['nothing is wrong', 'The box is at the door.', 'Check my grammar', { fix: 'NOTHING', all: 'The box is by the door.' }, null, (t) => t === 'The box is at the door.'],
];

const fine = [
  [LONG, 'Make this more formal', LONG.replace('everybody', 'all staff')],
  ['We have 2 options and 3 days.', 'Make this more formal', 'We have two options and three days.'],
  ['The call is at 3 pm on 14 March 2026.', 'Translate this to German', 'Der Anruf ist am 14. März 2026 um 15 Uhr, und er ist nicht lang.'],
  ['It costs $1,250.50 for each of the 40 guests.', 'Translate this to German', 'Es kostet 1.250,50 $ für jeden der 40 Gäste.'],
  ['Hi Sam, can you send me the numbers for Monday?', 'Make this more formal', 'Dear Sam, could you please send me the numbers for Monday?'],
  ['Der Umzug ist im Frühling und jeder packt seine Sachen selbst ein.', 'Mach das kürzer', null],
  ['Der Umzug ist im Frühling und jeder packt seine Sachen selbst ein.', 'Make this friendlier', 'Im Frühling ziehen wir um, und jeder packt seine Sachen gern selbst ein!'],
  [MAIL, 'Make this friendlier', MAIL.replace('the meeting is', 'just a reminder that our meeting is')],
  [LONG, 'Summarize this in three bullet points', null],
  [LONG, 'Shorten this to about 20 words', 'The new office opens in spring. Everybody moves over two weekends, each team packs its things, and the lift is for furniture.'],
  ['Thanks for the box.', 'Make this longer', 'Thank you so much for the box, it arrived safely and looks great.'],
  ['I think we should wait. It is late.', 'Make it sound more confident', 'We should wait. It is late.'],
  ['The price is 99 euros.', 'Reword this', 'It costs 99 euros.'],
  ['See you at 10:30 in room 214.', 'Make this friendlier', 'Looking forward to seeing you at 10:30 in room 214!'],
  ['Ann, Bob and Carol will come.', 'Reword this', 'We expect Ann, Bob and Carol.'],
  ['Quarterly results', 'Make this punchier', 'Our best quarter yet'],
  ['We need to talk about the plan for the house.', 'Translate this to French', 'Nous devons parler du plan pour la maison avec vous.'],
  ['We need to talk about the plan for the house.', 'Translate this to Japanese', '家の計画について話し合う必要があります。'],
  [LONG, 'Turn this into a tweet', 'We’re moving in spring! Each team packs its own things, and the lift is for furniture only.'],
  ['Please pay 1000 dollars by May 5.', 'Make this more polite', 'Would you kindly pay $1,000 by May 5?'],
  ['She works at Acme Corp in Berlin.', 'Reword this', 'Her job is at Acme Corp in Berlin.'],
  ['- milk\n- eggs\n- bread', 'Translate this to Spanish', '- leche\n- huevos\n- pan'],
];

module.exports = { slips, fine: fine.filter((f) => f[2]), MAIL, LONG };
