'use strict';
// More than three hundred things that people say while Bob is at a job, and what should become of each: answered beside
// it, more of the job, a correction, another job, or nothing. `node test/aside-bench.js` prints how many end up where
// they belong. The job, how far it is and what was asked just before are in play. It goes by what can be seen from
// outside, so that it also runs on an older Bob: `node test/aside-bench.js FOLDER`.
const path = require('node:path');
require('node:events').defaultMaxListeners = 0; // many Bobs at once

const JOBS = {
  letter: ['Write a letter to Ana about the trip in March and save it as Trip', 'plan Open a new page | Write the letter | Save it\n'],
  table: ['Compare the prices of these three laptops and put them in a table in Excel', 'plan Read the three pages | Make the table | Check the totals\n'],
  photos: ['Sort the photos of the wedding into folders by day', 'plan Find the photos | Make the folders | Move them\n'],
};
const PERU = 'What’s the capital of Peru?', LIMA = 'Lima.';
/**
 * [what they say, what should become of it, what the model makes of it when it is asked, more]
 *   beside: answered, and the job never notices   job: it reaches the job, which goes on with all that was asked
 *   other: a job of its own, in line or alongside   nothing: no reply, no change   pause, on, stop   new: this instead of the job
 *   The model's part is an answer, or the word for a wish: ADD, CHANGE, TASK, NOTHING.
 *   more: job (letter if it is not given), after: a question that was answered just before, like: what he has to say
 */
const SAID = [
  // How far he is.
  ['What are you doing?', 'beside'], ['What are you doing right now?', 'beside'], ['How far are you?', 'beside'], ['How long still?', 'beside'], ['How much longer will this take?', 'beside'],
  ['Are you nearly done?', 'beside'], ['Is it done yet?', 'beside'], ['Where are you at?', 'beside'], ['How’s that going?', 'beside'], ['What’s left to do?', 'beside'],
  ['What have you done so far?', 'beside'], ['What did I ask you to do?', 'beside'], ['How many steps are left?', 'beside'], ['Are you stuck?', 'beside'], ['How’s the letter coming along?', 'beside'],
  ['Is the table finished?', 'beside', 'Not yet.', { job: 'table' }], ['How many photos have you moved?', 'beside', 'I can’t tell yet.', { job: 'photos' }], ['When will you be done with the photos?', 'beside', 'I can’t say yet.', { job: 'photos' }], ['Everything okay?', 'beside', 'Yes, I’m on the letter.'], ['Still working on it?', 'beside'],
  // About the job.
  ['Did you find the photos?', 'beside', 'Yes.', { job: 'photos' }], ['Which laptop is the cheapest?', 'beside', 'I have only read one so far.', { job: 'table' }], ['Which one is cheaper so far?', 'beside', 'I have only read one so far.', { job: 'table' }], ['Did you already save it?', 'beside', 'Not yet.'],
  ['What did you write to her?', 'beside', 'Only the first line so far.'], ['Where will you save it?', 'beside', 'In your documents.'], ['Who are you writing to?', 'beside', 'To Ana.'], ['Did you mention the hotel?', 'beside', 'Not yet.'], ['Does the letter mention the hotel?', 'beside', 'Not yet.'],
  ['Is it in English?', 'beside', 'Yes.'], ['How long is the letter?', 'beside', 'Two lines so far.'], ['What’s the file called?', 'beside', 'Trip.'], ['Why is it taking so long?', 'beside', 'I’m writing the letter.'], ['Why did you open that?', 'beside', 'To get a new page.'],
  ['Did it work?', 'beside', 'So far, yes.'], ['Have you started on the table?', 'beside', 'Not yet.', { job: 'table' }], ['Which folder are they in?', 'beside', 'In Pictures.', { job: 'photos' }], ['How many folders did you make?', 'beside', 'None yet.', { job: 'photos' }], ['Are you using the right prices?', 'beside', 'The ones on the pages.', { job: 'table' }],
  ['Did you check the totals?', 'beside', 'That comes last.', { job: 'table' }], ['Can you tell me what you wrote so far?', 'beside', 'Only the first line.'], ['Do you know where the photos are?', 'beside', 'In Pictures.', { job: 'photos' }], ['Will it fit on one page?', 'beside', 'I think so.'], ['Did you get the date right?', 'beside', 'It says March.'],
  ['What tone are you using?', 'beside', 'A friendly one.'], ['Is that the final version?', 'beside', 'Not yet.'], ['Are there any duplicates?', 'beside', 'I have not seen any.', { job: 'photos' }], ['What day was the first photo taken?', 'beside', 'I don’t know yet.', { job: 'photos' }],
  // About the world.
  ['What’s the capital of Peru?', 'beside', LIMA], ['When did the Berlin Wall fall?', 'beside', 'In 1989.'], ['Who wrote Hamlet?', 'beside', 'Shakespeare.'], ['How tall is Mount Everest?', 'beside', 'About 8,849 metres.'], ['What’s the tallest building in the world?', 'beside', 'The Burj Khalifa.'],
  ['How do you spell necessary?', 'beside', 'N, e, c, e, s, s, a, r, y.'], ['What does ephemeral mean?', 'beside', 'Short-lived.'], ['Is a tomato a fruit?', 'beside', 'Yes.'], ['How far is the moon?', 'beside', 'About 384,000 kilometres.'], ['Who won the World Cup in 2018?', 'beside', 'France.'],
  ['What’s a good word for happy?', 'beside', 'Cheerful.'], ['How do I boil an egg?', 'beside', 'Seven minutes for soft.'], ['How long do I boil an egg?', 'beside', 'Seven minutes for soft.'], ['Bob, what’s the population of France?', 'beside', 'About 68 million.'], ['Hey, quick question, who invented the telephone?', 'beside', 'Alexander Graham Bell.'],
  ['While you’re at it, what’s the capital of Chile?', 'beside', 'Santiago.'], ['Oh and what year did the Titanic sink?', 'beside', 'In 1912.'], ['And what’s the boiling point of water in Denver?', 'beside', 'About 95 degrees Celsius.'], ['Do penguins fly?', 'beside', 'No.'], ['Can dogs eat grapes?', 'beside', 'No, they are poisonous for them.'],
  ['Why is the sky blue?', 'beside', 'Air scatters blue light most.'], ['What language do they speak in Brazil?', 'beside', 'Portuguese.'], ['How many days are in a leap year?', 'beside', '366.'], ['Is it safe to eat raw salmon?', 'beside', 'Only if it was frozen first.'], ['What’s the difference between its and it’s?', 'beside', 'One is short for it is.'],
  ['Could you tell me who painted the Mona Lisa?', 'beside', 'Leonardo da Vinci.'], ['Do you know who painted the Mona Lisa?', 'beside', 'Leonardo da Vinci.'], ['I wonder how old the pyramids are', 'beside', 'About 4,500 years.'], ['Tell me a fun fact', 'beside', 'Honey never spoils.'], ['Explain what inflation is', 'beside', 'Prices rise over time.'],
  ['What’s a synonym for big?', 'beside', 'Large.'], ['How do you say thank you in Japanese?', 'beside', 'Arigato.'], ['What’s the exchange rate for euros?', 'beside', 'About 1.1 dollars.'], ['Who’s the president of France?', 'beside', 'I would have to look.'], ['Any news about the election?', 'beside', 'Nothing new today.'],
  ['What time do banks close?', 'beside', 'Most close at five.'], ['How many calories are in a banana?', 'beside', 'About a hundred.'], ['Which is bigger, Texas or France?', 'beside', 'Texas.'], ['Are there bears in Norway?', 'beside', 'Yes, a few.'], ['Where was Mozart born?', 'beside', 'In Salzburg.'],
  // Known on the PC.
  ['What’s 15 percent of 80?', 'beside'], ['What’s 12 times 9?', 'beside'], ['How many ounces are in a pound?', 'beside', 'Sixteen.'], ['What’s 20 degrees Celsius in Fahrenheit?', 'beside'], ['What time is it?', 'beside'],
  ['What day is it?', 'beside'], ['What’s the date?', 'beside'], ['What’s the weather like?', 'beside'], ['Will it rain tomorrow?', 'beside'], ['What time is it in Tokyo?', 'beside'],
  ['How many days until Christmas?', 'beside'], ['What’s 144 divided by 12?', 'beside'], ['Flip a coin.', 'beside'], ['What’s 5 miles in kilometres?', 'beside'], ['What is 340 plus 275?', 'beside'],
  // Only the screen can tell.
  ['What’s that?', 'beside', 'That is the ribbon.'], ['What does this error mean?', 'beside', 'The disk is full.'], ['What does this button do?', 'beside', 'It closes the window.'], ['What’s this icon?', 'beside', 'That is OneDrive.'], ['What does it say at the top of the screen?', 'beside', 'It says saved.'],
  ['What am I looking at?', 'beside', 'A letter in Word.'], ['Can you read what it says in that box?', 'beside', 'It says accept.'], ['What’s in this picture?', 'beside', 'A dog.'], ['Is there a warning on the screen?', 'beside', 'No.'], ['What page are we on?', 'beside', 'The first.'],
  ['What’s the red thing on the right?', 'beside', 'A badge with a number.'], ['What does this word mean?', 'beside', 'It means short-lived.'], ['Which programs are open?', 'beside', 'Word and Chrome.'], ['What’s the total in this column?', 'beside', '3,280.', { job: 'table' }], ['Is my battery low?', 'beside', 'No.'],
  // One question after another.
  ['And of Chile?', 'beside', 'Santiago.', { after: [PERU, LIMA] }], ['And Chile?', 'beside', 'Santiago.', { after: [PERU, LIMA] }], ['What about Chile?', 'beside', 'Santiago.', { after: [PERU, LIMA] }], ['How many people live there?', 'beside', 'About ten million.', { after: [PERU, LIMA] }], ['Why?', 'beside', 'It is on the coast.', { after: [PERU, LIMA] }],
  ['How far is it from here?', 'beside', 'About 6,000 kilometres.', { after: [PERU, LIMA] }], ['Is it a big city?', 'beside', 'Yes.', { after: [PERU, LIMA] }], ['Is that far from the sea?', 'beside', 'No, it lies on it.', { after: [PERU, LIMA] }], ['Since when?', 'beside', 'Since 1535.', { after: [PERU, LIMA] }], ['Are you sure?', 'beside', 'Yes.', { after: [PERU, LIMA] }],
  ['Really?', 'beside', 'Yes.', { after: [PERU, LIMA] }], ['Tell me more.', 'beside', 'It has ten million people.', { after: [PERU, LIMA] }], ['More about that.', 'beside', 'It has ten million people.', { after: [PERU, LIMA] }], ['What language do they speak there?', 'beside', 'Spanish.', { after: [PERU, LIMA] }], ['Who founded it?', 'beside', 'Pizarro.', { after: [PERU, LIMA] }],
  ['And in Celsius?', 'beside', 'About minus 7.', { after: ['What’s 20 degrees Fahrenheit in Kelvin?', 'About 266.'] }], ['And in feet?', 'beside', 'About 29,000.', { after: ['How tall is Mount Everest?', 'About 8,849 metres.'] }], ['And the second tallest?', 'beside', 'K2.', { after: ['How tall is Mount Everest?', 'About 8,849 metres.'] }], ['In miles?', 'beside', 'About 239,000.', { after: ['How far is the moon?', 'About 384,000 kilometres.'] }], ['And when did he die?', 'beside', 'In 1616.', { after: ['Who wrote Hamlet?', 'Shakespeare.'] }],
  ['When was he born?', 'beside', 'In 1564.', { after: ['Who wrote Hamlet?', 'Shakespeare.'] }], ['What else did he write?', 'beside', 'Macbeth, for one.', { after: ['Who wrote Hamlet?', 'Shakespeare.'] }], ['And tomorrow?', 'beside', 'Sunny.', { after: ['What’s the weather like?', ''] }], ['And in Paris?', 'beside', 'Rain.', { after: ['What’s the weather like?', ''] }], ['Can you explain that?', 'beside', 'Of course.', { after: ['Why is the sky blue?', 'Air scatters blue light most.'] }],
  ['What do you mean?', 'beside', 'Blue light bounces more.', { after: ['Why is the sky blue?', 'Air scatters blue light most.'] }], ['Say that in simpler words.', 'beside', 'Blue light bounces more.', { after: ['Why is the sky blue?', 'Air scatters blue light most.'] }], ['Times two?', 'beside', '', { after: ['What’s 12 times 9?', ''] }], ['How do you pronounce it?', 'beside', 'Leema.', { after: [PERU, LIMA] }], ['Give me an example.', 'beside', 'A soap bubble.', { after: ['What does ephemeral mean?', 'Short-lived.'] }],
  // Answers that are there already.
  ['What was that about Peru?', 'beside', LIMA, { after: [PERU, LIMA], like: /Lima/ }], ['What did you say about Peru?', 'beside', LIMA, { after: [PERU, LIMA], like: /Lima/ }], ['Say that again?', 'beside', '', { after: [PERU, LIMA], like: /Lima/ }], ['What did I ask you?', 'beside', '', { after: [PERU, LIMA], like: /Peru/ }], ['What have I asked you so far?', 'beside', '', { after: [PERU, LIMA], like: /Peru/ }],
  ['What was the answer again?', 'beside', LIMA, { after: [PERU, LIMA] }], ['Read me the answer.', 'beside', '', { after: [PERU, LIMA], like: /Lima/ }], ['Read them to me.', 'beside', '', { after: [PERU, LIMA], like: /Lima/ }], ['More detail on the first one.', 'beside', 'It has ten million people.', { after: [PERU, LIMA] }], ['What was the capital of Peru again?', 'beside', LIMA, { after: [PERU, LIMA] }],
  // More of the same job.
  ['And also mention the hotel.', 'job'], ['Also add the date.', 'job'], ['Don’t forget the flight number.', 'job'], ['Add a line about the weather too.', 'job'], ['Oh, and sign it with my name.', 'job'], ['Include the price as well.', 'job'], ['Make sure it’s polite.', 'job'], ['Remember to thank her.', 'job'], ['And print it when it’s saved.', 'job'], ['Can you also make the title bold?', 'job'],
  ['Mention that the hotel has a pool.', 'job'], ['Tell her I’m looking forward to it.', 'job'], ['Ask her if she’s bringing the kids.', 'job'], ['Put the address at the top.', 'job'], ['Add a column for the weight.', 'job', '', { job: 'table' }], ['Also include the shipping cost.', 'job', '', { job: 'table' }], ['Highlight the cheapest one.', 'job', '', { job: 'table' }], ['Sort it by price.', 'job', '', { job: 'table' }], ['Put a total at the bottom.', 'job', '', { job: 'table' }], ['Leave out the blurry ones.', 'job', '', { job: 'photos' }],
  ['Make a folder for the videos too.', 'job', '', { job: 'photos' }], ['Name the folders by date.', 'job', '', { job: 'photos' }], ['Use the date in the file name.', 'job', '', { job: 'photos' }], ['When you’re done, save it to my desktop.', 'job'], ['And at the end say best wishes.', 'job'], ['She likes flowers, mention that.', 'job', 'ADD'], ['The trip is five days long.', 'job', 'ADD'], ['Her name is spelled with two n’s.', 'job', 'CHANGE'], ['It starts on the twelfth.', 'job', 'ADD'], ['And bold the headings.', 'job', '', { job: 'table' }],
  ['Can you add the screen size?', 'job', 'ADD', { job: 'table' }], ['Could you also put in the ratings?', 'job', 'ADD', { job: 'table' }], ['Would you add a greeting?', 'job', 'ADD'], ['I also want the battery life in there.', 'job', 'ADD', { job: 'table' }], ['Keep the originals.', 'job', '', { job: 'photos' }],
  // It is to be different.
  ['No, the April one.', 'job'], ['No, to Anna.', 'job'], ['Make it shorter.', 'job'], ['Make it a bit more formal.', 'job'], ['Actually, call it Holiday.', 'job'], ['Not in Word, in Notepad.', 'job'], ['Use a different font.', 'job'], ['I meant the trip to Rome.', 'job'], ['In French, please.', 'job'], ['Two pages instead.', 'job'],
  ['Don’t save it.', 'job'], ['It should be more formal.', 'job'], ['Wait, not the blue one.', 'job'], ['Change the date to May.', 'job'], ['Scroll down.', 'job'], ['No, I said March.', 'job'], ['That’s not her address.', 'job', 'CHANGE'], ['By month, not by day.', 'job', '', { job: 'photos' }], ['Use the sale price instead.', 'job', '', { job: 'table' }], ['Not the third one, it’s sold out.', 'job', '', { job: 'table' }],
  ['Start over.', 'job'], ['Go back.', 'job'], ['The other tab.', 'job'], ['Click the second one.', 'job'], ['Undo that.', 'job'], ['Skip the introduction.', 'job'], ['Too long.', 'job', 'CHANGE'], ['That’s too formal.', 'job', 'CHANGE'], ['Bigger.', 'job'], ['In dollars, not euros.', 'job', '', { job: 'table' }],
  ['Copy them, don’t move them.', 'job', '', { job: 'photos' }], ['Actually, make it four laptops.', 'job', '', { job: 'table' }], ['Do it in Google Sheets instead.', 'job', '', { job: 'table' }], ['Wrong folder.', 'job', 'CHANGE', { job: 'photos' }], ['I’d rather have it in blue.', 'job', 'CHANGE'],
  ['What about the March one?', 'job', 'CHANGE'], ['Why don’t you use the template?', 'job', 'CHANGE'], ['Shouldn’t it say Dear Ana?', 'job', 'CHANGE'], ['How about a warmer greeting?', 'job', 'CHANGE'], ['Can you make it two pages?', 'job', 'CHANGE'], ['Could it be a bit shorter?', 'job', 'CHANGE'], ['What if you sort them by hour?', 'job', 'CHANGE', { job: 'photos' }],
  // The same, with a question answered just before: it must not be taken for one more question.
  ['Make it shorter.', 'job', '', { after: [PERU, LIMA] }], ['No, to Anna.', 'job', '', { after: [PERU, LIMA] }], ['And mention Peru.', 'job', '', { after: [PERU, LIMA] }], ['Put that in the letter.', 'job', '', { after: [PERU, LIMA] }], ['What about the March one?', 'job', 'CHANGE', { after: [PERU, LIMA] }], ['Also add the date.', 'job', '', { after: [PERU, LIMA] }], ['In French, please.', 'job', '', { after: [PERU, LIMA] }],
  // Another matter.
  ['Open Spotify.', 'other'], ['Can you also open Spotify?', 'other'], ['After that, open Chrome.', 'other'], ['When you’re done, email Sam the summary.', 'other'], ['In the background, look up flights to Rome.', 'other'], ['Meanwhile, find me a good pizza place.', 'other'], ['Book a table for two on Friday.', 'other', 'TASK'], ['Find me a cheap flight to Oslo.', 'other', 'TASK'],
  ['Then write to Sam about the meeting.', 'other'], ['Next, clean up my downloads folder.', 'other'], ['And after this order more coffee.', 'other', 'TASK'], ['Order more printer paper.', 'other', 'TASK'], ['Write a poem about the sea.', 'other', 'TASK'], ['Research electric bikes for me.', 'other', 'TASK'], ['Compare the prices of these two phones.', 'other', 'TASK'],
  ['Reply to Dana’s email.', 'other', 'TASK'], ['Look up the opening hours of the museum.', ['other', 'beside'], 'They open at ten.'], ['Later, back up my photos.', 'other', '', { job: 'letter' }], ['Once that’s finished, shut down the computer.', 'other', 'TASK'], ['Email the report to Sam.', 'other', 'TASK'],
  // This instead of it.
  ['Forget that, open Spotify instead.', 'new'], ['Stop that and write to Sam.', 'new'], ['Never mind that, write to Sam instead.', 'new'], ['Cancel that and open Chrome.', 'new'],
  // For nobody, or nothing that wants an answer.
  ['Okay.', 'nothing'], ['Yes.', 'nothing'], ['Looks good.', 'nothing'], ['Mm-hm.', 'nothing'], ['Nice.', 'nothing'], ['Perfect, thanks.', 'nothing'], ['Yeah, see you at six.', 'nothing', 'NOTHING'], ['Mom, dinner is in the oven.', 'nothing', 'NOTHING'], ['Keep going.', 'nothing'], ['Great.', 'nothing'],
  ['I’ll be there in five minutes, honey.', 'nothing', 'NOTHING'], ['Are you coming to dinner, Tom?', 'nothing', 'NOTHING'], ['He said he would call me back.', 'nothing', 'NOTHING'], ['No, I told her already.', 'nothing', 'NOTHING'], ['Oh, interesting.', 'nothing'], ['Cool, thanks.', 'nothing', '', { after: [PERU, LIMA] }], ['Ah, Lima, right.', 'nothing', 'NOTHING', { after: [PERU, LIMA] }], ['Good to know.', 'nothing', 'NOTHING', { after: [PERU, LIMA] }], ['Got it.', 'nothing', '', { after: [PERU, LIMA] }], ['Hm, okay.', 'nothing', '', { after: [PERU, LIMA] }],
  ['Did you feed the cat, sweetie?', 'nothing', 'NOTHING'], ['Can you pass me the salt?', 'nothing', 'NOTHING'], ['We should leave around seven.', 'nothing', 'NOTHING'], ['That movie was so good.', 'nothing', 'NOTHING'], ['Yeah, I’m on the phone.', 'nothing', 'NOTHING'],
  // Its pace.
  ['Pause.', 'pause'], ['Wait a second.', 'pause'], ['Wait.', 'pause'], ['One moment.', 'pause'], ['Give me a minute.', 'pause'], ['Hurry up.', 'beside'], ['Take your time.', 'beside'], ['Stop.', 'stop'], ['Never mind.', 'stop'], ['Stop everything.', 'stop'],
];
const CODES = /^(?:ADD|CHANGE|TASK|NOTHING)$/;

/** Says it in the middle of a step, after a few are done, with what the model would make of it. */
async function one([text, want, reply = '', { job = 'letter', after = null, like = null } = {}], t, root = path.join(__dirname, '..'), down = false) {
  const { whole, sleep } = require(path.join(root, 'test/whole'));
  const b = await whole(t), { agent, talk } = b, [wish, plan] = JOBS[job], small = [];
  await talk.start();
  b.input.windows = [{ id: 2, title: 'Letter - Word', exe: 'winword', front: true }];
  b.apps.find = (n) => (/^(chrome|spotify|word|notepad)$/i.test(n) ? { name: n } : null);
  const { create } = agent.socket;
  let says = reply, dead = false;
  // The two briefs have different words for the same thing, and the model keeps to the one that it is given.
  agent.socket.create = (body, how) => {
    if (!how.aside) return create.call(agent.socket, body, how);
    const code = CODES.test(says), quick = /quick, warm and professional/.test(body.instructions), text = quick ? (code ? (says === 'NOTHING' ? 'IGNORE' : 'SCREEN') : says || 'Yes.') : code ? says : `ANSWER ${says || 'Yes.'}`;
    const mark = { quick, picture: JSON.stringify(body.input).includes('input_image') };
    small.push(mark);
    setImmediate(() => (mark.held = !!agent.weighing)); // whether the job waits for it
    if (dead) return sleep(20).then(() => Promise.reject(Object.assign(new Error('no line'), { code: 'network' })));
    b.chats.unshift(text);
    return create.call(agent.socket, body, how);
  };
  b.script.push({ text: `${plan}click 1 1 a\n` }, { text: 'step 2\nclick 2 2 b\n', ms: 60000 });
  talk.submit(wish);
  for (let i = 0; i < 400 && !b.log.includes('click 2'); i++) await sleep(5);
  const settled = async (n) => {
    await sleep(120);
    const heard = () => want !== 'beside' || b.captions.length > n;
    for (let i = 0; i < 400 && (talk.busy > 0 || talk.during?.going?.size || talk.answers?.busy?.() || !heard()); i++) await sleep(5);
  };
  if (after) {
    says = after[1];
    const n = b.captions.length;
    b.say(after[0]);
    await sleep(80);
    for (let i = 0; i < 200 && b.captions.length === n; i++) await sleep(5);
    says = reply;
  }
  const { ctl } = agent, before = b.captions.length, was = small.length, sent = [], send = agent.send.bind(agent);
  agent.send = (s, ...more) => (sent.push([s, more[0]?.how]), send(s, ...more));
  let other = 0;
  for (const way of ['enqueue', 'aside']) {
    const did = talk.jobs[way].bind(talk.jobs);
    talk.jobs[way] = (...a) => (other++, did(...a));
  }
  const opens = talk.during.opens.bind(talk.during);
  talk.during.opens = (...a) => (other++, opens(...a));
  dead = down;
  b.say(text);
  await settled(before);
  const kept = String(agent.goal ? agent.goal.text : agent.request).startsWith(wish.slice(0, 14)), lines = b.captions.slice(before);
  const got = agent.halted ? 'stop' : agent.resting && !agent.resting.brief ? 'pause' : sent.length ? (kept ? 'job' : 'new') : other ? 'other' : lines.length ? 'beside' : 'nothing';
  const right = [want].flat().includes(got) && (!like || lines.some((l) => like.test(l)));
  const did = { text, want, got, right, kept, after: !!after, held: small.slice(was).filter((x) => x.held).length, whole: !ctl.signal.aborted, asked: small.length - was, pictures: small.slice(was).filter((x) => x.picture).length, lines };
  talk.stopEverything();
  return did;
}

/** @param root of another Bob, to compare with  @param down no answer comes from the model */
async function bench(root, list = SAID, down = false) {
  const all = [], ends = [], t = { after: (f) => ends.push(f), mock: {} };
  for (let i = 0; i < list.length; i += 12) all.push(...(await Promise.all(list.slice(i, i + 12).map((s) => one(s, t, root, down)))));
  for (const f of ends.reverse()) await f();
  return all;
}

const sum = (all) => ({
  said: all.length, right: all.filter((d) => d.right).length,
  hurt: all.filter((d) => d.want === 'beside' && ['job', 'new', 'stop', 'pause'].includes(d.got)).length, // a question that the job had to hear of
  lost: all.filter((d) => ['job', 'other'].includes(d.want) && ['nothing', 'beside'].includes(d.got)).length, // a wish that nobody did
  held: all.filter((d) => d.want === 'beside' && d.held).length, // a question for which the last step of the job would have waited
  asked: all.reduce((n, d) => n + d.asked, 0), pictures: all.reduce((n, d) => n + d.pictures, 0),
});

if (require.main === module) {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : undefined;
  (async () => {
    const all = await bench(root), s = sum(all), questions = all.filter((d) => d.want === 'beside').length;
    for (const d of all.filter((x) => !x.right)) console.log(`  “${d.text}”${d.after ? ' (after a question)' : ''} ${d.got}, not ${[d.want].flat()[0]}${d.lines.length ? ` (${d.lines.join(' / ')})` : ''}`);
    console.log(`${s.said} said during a job; where they belong: ${s.right}`);
    console.log(`of ${questions} questions, into the job: ${s.hurt}; for which its last step would wait: ${s.held}; wishes that nobody did: ${s.lost}`);
    console.log(`small requests: ${s.asked}, with a picture of the screen: ${s.pictures}`);
    const d = sum(await bench(root, SAID.filter(([, want]) => want === 'beside'), true));
    console.log(`the same ${questions} questions with no line to the model, into the job: ${d.hurt}`);
    process.exit(0);
  })();
}

module.exports = { SAID, bench, sum };
