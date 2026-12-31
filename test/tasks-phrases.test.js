'use strict';
// What people say about their tasks, and what must come of it. The clock of the
// test stands at Tuesday, December 22, 2026, 10:17 in the morning in Toronto.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert/strict');
const { TaskSkill } = require('../src/main/tasks/skill');
const { TaskList } = require('../src/main/tasks/list');
const { whenText } = require('../src/main/tasks/when');

const NOW = new Date(2026, 11, 22, 10, 17).getTime();
const show = (t) => {
  const kind = t.prompt ? 'job' : t.when?.type === 'timer' ? 'timer' : t.when ? 'remind' : 'todo';
  return `${kind} ${t.title}${t.prompt && t.prompt.toLowerCase() !== t.title.toLowerCase() ? ` [${t.prompt}]` : ''}${t.when ? ` @ ${whenText(t.when, { now: NOW })}` : ''}`;
};
const SOME = [
  { title: 'Buy milk' },
  { title: 'Call Sam', when: { type: 'once', day: '2026-12-22', times: [900] } },
  { title: 'Check my email', prompt: 'check my email', when: { type: 'week', n: 1, days: [1, 2, 3, 4, 5], times: [540], anchor: '2026-12-22' } },
  { title: 'Pasta timer', when: { type: 'timer', ms: 600e3, ends: NOW + 400e3, left: null } },
  { title: 'Water the plants', when: { type: 'day', n: 2, times: [540], anchor: '2026-12-22' } },
  { title: 'Old thing' },
];

/** The skill on a list that is never written to disk. */
function bob({ some = false, recent = '', live = {}, h24 = false, open = false, pinned = false } = {}) {
  let now = NOW, request = 0;
  const list = new TaskList('/nowhere/tasks.json', { now: () => now });
  list.save = () => {};
  if (some) for (const t of SOME) list.add(t);
  if (some) list.tick(list.items.find((t) => t.title === 'Old thing').id);
  const ran = [];
  const runner = { ringing: () => live.ringing || [], heard: () => live.heard || [], soon: () => live.soon || null, quiet() {}, run: (id) => ran.push(list.get(id).title), dismiss: (id) => ran.push(`dismiss ${list.get(id).title}`), snooze: (id, when) => ran.push(`snooze ${whenText(when, { now })}`), skip: () => ran.push('skip'), begin: () => ran.push('now'), putOff: (_, ms) => ran.push(`later ${ms}`) };
  list.panel.pinned = pinned;
  const panel = { log: [], shown: open || pinned, gone: (tasks) => panel.log.push(`gone ${tasks.length}`), show: (ids) => panel.log.push(ids.length), open: () => (panel.shown = true), close: () => (panel.shown = false), isOpen: () => panel.shown, pin() {} };
  const notes = [];
  const skill = new TaskSkill({ list, runner, panel, note: (n) => notes.push(n), now: () => now, request: () => request, h24, monthFirst: true });
  if (recent) skill.touch([list.items.find((t) => t.title === recent).id]);
  const id = (title) => list.items.find((t) => t.title === title)?.id;
  /** @returns what Bob answers, or null when it is not for this */
  const say = async (text, about = {}) => {
    request++;
    const told = await skill.match(text, { spoken: true, ...about })?.run();
    return told ? told.answer : null;
  };
  return { list, skill, panel, ran, notes, id, live, say, pass: (ms) => (now += ms) };
}

// ---------------------------------------------------------------- new ones ---
// A question mark at the end: it is saved, and he asks for the time.
const NEW = [
  // times that people say without a number on the clock
  ['remind me after lunch to call the bank', 'remind Call the bank @ Today at 1:30 PM'],
  ['remind me to take my pills before bed', 'remind Take my pills @ Today at 10 PM'],
  ['remind me every day after work to walk the dog', 'remind Walk the dog @ Every day at 5:30 PM'],
  ['remind me at the end of the week to submit my hours', 'remind Submit my hours @ Friday at 4 PM'],
  ['remind me quarter past to join the call', 'remind Join the call @ Today at 11:15 AM'],
  ['remind me at the top of the hour to call Sam', 'remind Call Sam @ Today at 11 AM'],
  ['remind me at five-ish to leave', 'remind Leave @ Today at 5 PM'],
  ['remind me at 4 30 pm to call the school', 'remind Call the school @ Today at 4:30 PM'],
  ['remind me no later than 5 to leave', 'remind Leave @ Today at 5 PM'],
  ['remind me before 5 to call Sam', 'remind Call Sam @ Today at 4:45 PM'],
  ['remind me at ten to call Sam', 'remind Call Sam @ Today at 10 PM'],
  ['remind me in ten to check the oven', 'remind Check the oven @ Today at 10:27 AM'],
  ['remind me tomorrow at the same time to call grandma', 'remind Call grandma @ Tomorrow at 10:17 AM'],
  ['remind me on Friday the 1st to pay rent', 'remind Pay rent @ Fri, Jan 1 at 9 AM'],
  // Two days in one sentence: the first is when, the second belongs to what.
  ['remind me tonight to take the 9 am train tomorrow', 'remind Take the 9 am train tomorrow @ Today at 8 PM'],
  ['remind me in two days to pay the rent on Friday', 'remind Pay the rent on Friday @ Thursday at 9 AM'],
  ['remind me on Friday to call Sam next week', 'remind Call Sam next week @ Friday at 9 AM'],
  ['tomorrow remind me to call Sam at 5', 'remind Call Sam @ Tomorrow at 5 PM'],
  ['remind me to buy a present before Christmas', 'remind Buy a present @ Thursday at 9 AM'],
  ['remind me in 3 business days to chase the invoice', 'remind Chase the invoice @ Friday at 9 AM'],
  ['remind me ten minutes before my 3 o\'clock meeting to print the slides', 'remind Print the slides @ Today at 2:50 PM'],
  // again and again, with an end or a gap
  ['remind me three times a day to drink water', 'remind Drink water @ Every day at 9 AM, 2:30 PM and 8 PM'],
  ['remind me every 45 minutes until 5 to drink water', 'remind Drink water @ Every 45 minutes until 5 PM'],
  ['remind me every morning except Sunday to take vitamins', 'remind Take vitamins @ Every day except Sunday at 9 AM'],
  ['remind me every day this week at 4 to check the build', 'remind Check the build @ Every day at 4 PM until Sunday'],
  ['remind me every day at 8 for the next 5 days to take my antibiotics', 'remind Take my antibiotics @ Every day at 8 AM until Saturday'],
  ['remind me every weekday at 9 until January 15 to check the visa page', 'remind Check the visa page @ Every weekday at 9 AM until Fri, Jan 15'],
  ['remind me every year on March 3rd that it\'s Anna\'s birthday', 'remind It\'s Anna\'s birthday @ Every March 3 at 9 AM'],
  // when they are there again
  ['remind me when I\'m back to call Sam', 'remind Call Sam @ When you’re back'],
  ['remind me to send the file next time I\'m at my computer', 'remind Send the file @ When you’re back'],
  ['when I get back from lunch remind me to send the file', 'remind Send the file @ When you’re back'],
  // the same wish in other words
  ['make sure I call Sam at 3', 'remind Call Sam @ Today at 3 PM'],
  ['I have to call Sam at 3, remind me', 'remind Call Sam @ Today at 3 PM'],
  ['I need to remember to call Sam at 3', 'remind Call Sam @ Today at 3 PM'],
  ['give me a heads up at 2:45 for the meeting', 'remind The meeting @ Today at 2:45 PM'],
  ['poke me in 20 minutes about the laundry', 'remind The laundry @ Today at 10:37 AM'],
  ['let me know when it\'s 5', 'remind It’s 5 PM @ Today at 5 PM'],
  ['ping me in 20 minutes', 'remind 20 minutes are up @ Today at 10:37 AM'],
  ['alarm for 6', 'remind Alarm @ Tomorrow at 6 AM'],
  ['set an alarm for every weekday at 7', 'remind Alarm @ Every weekday at 7 AM'],
  // two at once
  ['remind me to call Sam at 3 and to email Dana at 4', 'remind Call Sam @ Today at 3 PM; remind Email Dana @ Today at 4 PM'],
  ['remind me tomorrow at 9 to call the bank and at 11 to call mom', 'remind Call the bank @ Tomorrow at 9 AM; remind Call mom @ Tomorrow at 11 AM'],
  ['wake me at 7 and 7:15', 'remind Wake up @ Tomorrow at 7 AM; remind Wake up @ Tomorrow at 7:15 AM'],
  // what is not whole goes to the model
  ['remind me to call Sam tomorrow or Friday', null],
  ['remind me on my birthday to call mom', null],
  ['Bob, create a task to check my email every morning at 9', 'job Check my email @ Every day at 9 AM'],
  ['remind me to call Sam at 3', 'remind Call Sam @ Today at 3 PM'],
  ['Add buy milk to my tasks.', 'todo Buy milk'],
  ['make a task that opens my budget and adds yesterday\'s sales, every Friday', 'job Open my budget and add yesterday\'s sales @ Every Friday at 9 AM'],
  ['Remind me in 20 minutes to check the oven.', 'remind Check the oven @ Today at 10:37 AM'],
  ['In 20 minutes remind me to check the oven', 'remind Check the oven @ Today at 10:37 AM'],
  ['remind me tomorrow at half past three to pick up the kids', 'remind Pick up the kids @ Tomorrow at 3:30 PM'],
  ['Remind me to take my pills every day at 8 am and 8 pm', 'remind Take my pills @ Every day at 8 AM and 8 PM'],
  ['Remind me every other day to water the plants', 'remind Water the plants @ Every other day at 9 AM'],
  ['set a reminder for 3 pm to call the dentist', 'remind Call the dentist @ Today at 3 PM'],
  ['set a reminder to stretch every 30 minutes', 'remind Stretch @ Every 30 minutes'],
  ['Set a daily reminder to drink water at 10.', 'remind Drink water @ Every day at 10 AM'],
  ['set an alarm for 7 tomorrow morning', 'remind Alarm @ Tomorrow at 7 AM'],
  ['wake me up at 6:30', 'remind Wake up @ Tomorrow at 6:30 AM'],
  ['wake me up in 20 minutes', 'remind Wake up @ Today at 10:37 AM'],
  ['set a timer for 10 minutes', 'timer Timer @ 10 minutes'],
  ['Set a 10-minute timer', 'timer Timer @ 10 minutes'],
  ['set a pasta timer for 8 minutes', 'timer Pasta timer @ 8 minutes'],
  ['Timer 5 minutes.', 'timer Timer @ 5 minutes'],
  ['start a 25 minute timer called focus', 'timer Focus timer @ 25 minutes'],
  ['set a timer for an hour and a half to check the roast', 'timer Check the roast @ 1 hour and 30 minutes'],
  ['new task: buy bread', 'todo Buy bread'],
  ['to-do: call the bank', 'todo Call the bank'],
  ['create a to-do to renew my passport', 'todo Renew my passport'],
  ['Add milk, eggs and bread to my list', 'todo Milk; todo Eggs; todo Bread'],
  ['add mac and cheese to my to-do list', 'todo Mac and cheese'],
  ['Add call Sam to my tasks for tomorrow at 3', 'remind Call Sam @ Tomorrow at 3 PM'],
  ['put pay rent on my to-do list for the first of the month', 'remind Pay rent @ Fri, Jan 1 at 9 AM'],
  ['remind me about the dentist on Friday at 2', 'remind The dentist @ Friday at 2 PM'],
  ['remind me to pay rent on the 1st of every month', 'remind Pay rent @ On the 1st of every month at 9 AM'],
  ['Remind me that the car is parked on level 3', 'todo The car is parked on level 3 ?'],
  ['every weekday at 9 open my email and read me the subject lines', 'job Open my email and read me the subject lines @ Every weekday at 9 AM'],
  ['Every morning at 8, tell me the weather', 'job Tell me the weather @ Every day at 8 AM'],
  ['open Spotify in 20 minutes', 'job Open Spotify @ Today at 10:37 AM'],
  ['at 5 pm close Chrome', 'job Close Chrome @ Today at 5 PM'],
  ['check my email every hour between 9 and 5 on weekdays', 'job Check my email @ Every hour from 9 AM to 5 PM on weekdays'],
  ['create a task called Email check that reads my inbox every morning at 9', 'job Email check [read my inbox] @ Every day at 9 AM'],
  ['make a task to back up my documents every Sunday night', 'job Back up my documents @ Every Sunday at 9 PM'],
  ['Create a task to open YouTube when Bob starts', 'job Open YouTube @ When Bob starts'],
  ['create a task that opens Slack when I start my PC', 'job Open Slack @ When Bob starts'],
  ['create a task', 'What should it be?'],
  ['remind me at 5', 'What should I remind you about?'],
  ['remind me to call mom', 'todo Call mom ?'],
  ['remind me to call mom later', 'todo Call mom ?'],
  ['don\'t let me forget to send the invoice tomorrow', 'remind Send the invoice @ Tomorrow at 9 AM'],
  ['can you remind me to join the standup at quarter to ten every weekday', 'remind Join the standup @ Every weekday at 9:45 AM'],
  ['schedule a task to clean up my downloads folder every month', 'job Clean up my downloads folder @ On the 22nd of every month at 9 AM'],
  ['create a reminder for the last day of every month to send invoices', 'remind Send invoices @ On the last day of every month at 9 AM'],
  ['remind me on March 3rd to call Dana', 'remind Call Dana @ Wed, Mar 3 at 9 AM'],
  ['remind me next Friday to submit the report', 'remind Submit the report @ Fri, Jan 1 at 9 AM'],
  ['remind me at noon to eat lunch', 'remind Eat lunch @ Today at noon'],
  ['remind me to eat at noon', 'remind Eat @ Today at noon'],
  ['tell me in 15 minutes to take a break', 'remind Take a break @ Today at 10:32 AM'],
  ['create a task to check my email every morning at 9 and summarize it', 'job Check my email and summarize it @ Every day at 9 AM'],
  ['add a task to buy flowers for Dana on Friday', 'remind Buy flowers for Dana @ Friday at 9 AM'],
  ['create a task for tomorrow to send the invoice', 'job Send the invoice @ Tomorrow at 9 AM'],
  ['Please create a new task for me to call the plumber at 4.', 'remind Call the plumber @ Today at 4 PM'],
  ['create a task to check the news daily at 7', 'job Check the news @ Every day at 7 AM'],
  ['remind me every year on March 3 about Sam\'s birthday', 'remind Sam\'s birthday @ Every March 3 at 9 AM'],
  ['set a reminder every monday, wednesday and friday at 7 am to go to the gym', 'remind Go to the gym @ Every Mon, Wed and Fri at 7 AM'],
  ['remind me to read chapter 9', 'todo Read chapter 9 ?'],
  ['remind me to buy tickets for Friday', 'todo Buy tickets for Friday ?'],
  ['Add a reminder: dentist, Tuesday at 10', 'remind Dentist @ Tue, Dec 29 at 10 AM'],
  ['remind me call Sam at 3', 'remind Call Sam @ Today at 3 PM'],
  ['set a timer', 'For how long?'],
  ['set an alarm', 'For what time?'],
  ['remind me to water the plants on weekends', 'remind Water the plants @ Every weekend at 9 AM'],
  ['remind me to check the build in 45 mins', 'remind Check the build @ Today at 11:02 AM'],
  ['remind me in an hour and 20 minutes to move the car', 'remind Move the car @ Today at 11:37 AM'],
  ['put pay rent on my to-do list for the first of the month', 'remind Pay rent @ Fri, Jan 1 at 9 AM'],
  ['create a reminder for the last day of every month to send invoices', 'remind Send invoices @ On the last day of every month at 9 AM'],
  ['remind me at noon to eat lunch', 'remind Eat lunch @ Today at noon'],
  ['remind me to eat lunch at 1', 'remind Eat lunch @ Today at 1 PM'],
  ['Add a reminder: dentist, Tuesday at 10', 'remind Dentist @ Tue, Dec 29 at 10 AM'],
  ['remind me next Friday to submit the report', 'remind Submit the report @ Fri, Jan 1 at 9 AM'],
  ['remind me this Friday to submit the report', 'remind Submit the report @ Friday at 9 AM'],
  ['remind me on Monday to call Dana', 'remind Call Dana @ Monday at 9 AM'],
  ['Could you please remind me to take out the trash tonight?', 'remind Take out the trash @ Today at 8 PM'],
  ['remind me to take out the trash every Tuesday night', 'remind Take out the trash @ Every Tuesday at 9 PM'],
  ['I need to remember to call the bank, can you remind me at 2?', 'remind Call the bank @ Today at 2 PM'],
  ['remind me on the 15th of next month to renew my licence', 'remind Renew my licence @ Fri, Jan 15 at 9 AM'],
  ['set a reminder for the last Friday of next month to do the payroll', 'remind Do the payroll @ Fri, Jan 29 at 9 AM'],
  ['remind me at 7 to have breakfast', 'remind Have breakfast @ Tomorrow at 7 AM'],
  ['remind me to check the roast in an hour, and again an hour later', 'remind Check the roast @ Today at 11:17 AM; remind Check the roast @ Today at 12:17 PM'],
  ['remind me 2 days before May 4 to buy a gift', 'remind Buy a gift @ Sun, May 2 at 9 AM'],
  ['remind me to call Dana two days before Friday', 'remind Call Dana @ Tomorrow at 9 AM'],
  ['remind me a day before next Friday to call Dana', 'remind Call Dana @ Thu, Dec 31 at 9 AM'],
  // two things that each wait for a time of their own
  ['remind me to turn off the oven in 20 minutes and take the bread out in 30 minutes', 'remind Turn off the oven @ Today at 10:37 AM; remind Take the bread out @ Today at 10:47 AM'],
  ['remind me to stretch in an hour and drink water every 2 hours', 'remind Stretch @ Today at 11:17 AM; remind Drink water @ Every 2 hours'],
  ['remind me after 5 to call mom', 'remind Call mom @ Today at 5:15 PM'],
  ['remind me after 5 minutes to call mom', 'remind Call mom @ Today at 10:22 AM'],
  ['remind me early tomorrow to pack', 'remind Pack @ Tomorrow at 8 AM'],
  ['remind me at 11 to start dinner', 'remind Start dinner @ Today at 11 AM'],
  ['remind me the day before Christmas to wrap the gifts', 'remind Wrap the gifts @ Thursday at 9 AM'],
  ['remind me to take the bins out Tuesday nights', 'remind Take the bins out @ Every Tuesday at 9 PM'],
  ['remind me the day after Christmas to return the gift', 'remind Return the gift @ Saturday at 9 AM'],
  ['set an alarm for 20 minutes', 'remind Alarm @ Today at 10:37 AM'],
  ['remind me in a bit to call back', 'remind Call back @ Today at 10:47 AM'],
  ['remind me at noon and again at 3 to drink water', 'remind Drink water @ Today at noon; remind Drink water @ Today at 3 PM'],
  ['remind me twice, at 2 and at 5, to take my pills', 'remind Take my pills @ Today at 2 PM; remind Take my pills @ Today at 5 PM'],
  ['remind me to feed the cat at 8 am, 1 pm and 6 pm', 'remind Feed the cat @ Tomorrow at 8 AM; remind Feed the cat @ Today at 1 PM; remind Feed the cat @ Today at 6 PM'],
  ['remind me tomorrow at 9 and at 5 to call Sam', 'remind Call Sam @ Tomorrow at 9 AM; remind Call Sam @ Tomorrow at 5 PM'],
  ['remind me to feed the cat twice a day', 'remind Feed the cat @ Every day at 9 AM and 8 PM'],
  ['remind me every 45 minutes to look away from the screen', 'remind Look away from the screen @ Every 45 minutes'],
  ['remind me every hour from 9 to 5 to stand up', 'remind Stand up @ Every hour from 9 AM to 5 PM'],
  ['remind me to check the oven in half an hour', 'remind Check the oven @ Today at 10:47 AM'],
  ['remind me to check the oven in a quarter of an hour', 'remind Check the oven @ Today at 10:32 AM'],
  ['remind me in an hour', 'What should I remind you about?'],
  ['set a reminder for tomorrow', 'What should I remind you about?'],
  ['set a reminder for my dentist appointment on January 14 at 2:30 pm', 'remind My dentist appointment @ Thu, Jan 14 at 2:30 PM'],
  ['set a reminder for the 5th to pay the credit card', 'remind Pay the credit card @ Tue, Jan 5 at 9 AM'],
  ['Hey Bob, set an alarm for quarter past seven every weekday', 'remind Alarm @ Every weekday at 7:15 AM'],
  ['wake me at 7 every day', 'remind Wake up @ Every day at 7 AM'],
  ['set a timer for 90 seconds', 'timer Timer @ 1 minute and 30 seconds'],
  ['set a timer for half an hour', 'timer Timer @ 30 minutes'],
  ['set a timer for the pasta for 8 minutes', 'timer Pasta timer @ 8 minutes'],
  ['set a timer for 8 minutes for the pasta', 'timer Pasta timer @ 8 minutes'],
  ['set a timer for 20 minutes to turn the chicken', 'timer Turn the chicken @ 20 minutes'],
  ['set a 5 minute tea timer', 'timer Tea timer @ 5 minutes'],
  ['set a timer for tea, 4 minutes', 'timer Tea timer @ 4 minutes'],
  ['start a countdown of 3 minutes', 'timer Timer @ 3 minutes'],
  ['set a timer for 1 hour 15 minutes', 'timer Timer @ 1 hour and 15 minutes'],
  ['a 20 minute timer please', 'timer Timer @ 20 minutes'],
  ['make me a to-do: water the plants', 'todo Water the plants'],
  ['make a to-do for buying a present for Dana', null],
  ['add a to-do to order printer paper', 'todo Order printer paper'],
  ['add "finish the slides" to my to-do list', 'todo Finish the slides'],
  ['add finish the slides to my list by Friday', 'remind Finish the slides @ Friday at 9 AM'],
  ['add buy milk and call the plumber to my list', 'todo Buy milk; todo Call the plumber'],
  ['Add bread to our to do list', 'todo Bread'],
  ['note down call the plumber on my to-do list', 'todo Call the plumber'],
  ['add a task: review the contract tomorrow at 11', 'job Review the contract @ Tomorrow at 11 AM'],
  ['create a new task called Weekly review every Friday at 4 pm', 'remind Weekly review @ Every Friday at 4 PM'],
  ['create a task named Budget to open my budget spreadsheet every Monday morning', 'job Budget [open my budget spreadsheet] @ Every Monday at 9 AM'],
  ['create a recurring task to empty my downloads folder every Sunday at 8 pm', 'job Empty my downloads folder @ Every Sunday at 8 PM'],
  ['create a weekly task to back up my photos', 'job Back up my photos @ Every Tuesday at 9 AM'],
  ['create a task that every morning opens Outlook and tells me what is new', 'job Open Outlook and tell me what is new @ Every day at 9 AM'],
  ['every Friday at 4 create a task to write the weekly report', 'job Write the weekly report @ Every Friday at 4 PM'],
  ['every day at noon play some music', 'job Play some music @ Every day at noon'],
  ['Every hour check my email and tell me if Dana wrote', 'job Check my email and tell me if Dana wrote @ Every hour'],
  ['every Monday morning open my calendar', 'job Open my calendar @ Every Monday at 9 AM'],
  ['every hour refresh the page', 'job Refresh the page @ Every hour'],
  // The time comes first, and it is something for a person: Bob has no hands for it
  ['at 7 run 5 km', 'remind Run 5 km @ Today at 7 PM'],
  ['every Sunday at 9 check my tires', 'remind Check my tires @ Every Sunday at 9 AM'],
  ['every evening at 9 lock the door', 'remind Lock the door @ Every day at 9 PM'],
  ['every night at 10 check the oven', 'remind Check the oven @ Every day at 10 PM'],
  ['tomorrow at 8 clean up the garage', 'remind Clean up the garage @ Tomorrow at 8 AM'],
  ['every morning at 7 open the shutters', 'remind Open the shutters @ Every day at 7 AM'],
  ['every weekday at 8 start the dishwasher', 'remind Start the dishwasher @ Every weekday at 8 AM'],
  ['at 5 pm close the shop', 'remind Close the shop @ Today at 5 PM'],
  ['every Monday at 6 play football', 'remind Play football @ Every Monday at 6 PM'],
  ['tomorrow at 10 check on the kids', 'remind Check on the kids @ Tomorrow at 10 AM'],
  ['every day at 8 pm read chapter 3', 'remind Read chapter 3 @ Every day at 8 PM'],
  ['in 30 minutes turn off the oven', 'remind Turn off the oven @ Today at 10:47 AM'],
  ['every evening at 9 tell me to lock the door', 'remind Lock the door @ Every day at 9 PM'],
  // ...and these are for him
  ['every evening at 10 lock the PC', 'job Lock the PC @ Every day at 10 PM'],
  ['every Friday at 5 clean up my downloads folder', 'job Clean up my downloads folder @ Every Friday at 5 PM'],
  ['every morning at 8 check my messages in Slack', 'job Check my messages in Slack @ Every day at 8 AM'],
  ['every weekday at 9 open QuickBooks', 'job Open QuickBooks @ Every weekday at 9 AM'],
  ['create a scheduled task that runs every hour', 'What should it be?'],
  ['when you start, open Outlook', 'job Open Outlook @ When Bob starts'],
  ['every time I start my PC open Chrome', 'job Open Chrome @ When Bob starts'],
  ['in half an hour close Netflix', 'job Close Netflix @ Today at 10:47 AM'],
  ['in 5 minutes lock the PC', 'job Lock the PC @ Today at 10:22 AM'],
  ['at 6 shut down the computer', 'job Shut down the computer @ Today at 6 PM'],
  ['tomorrow at 9 open Zoom', 'job Open Zoom @ Tomorrow at 9 AM'],
  ['open my budget every Friday at 9', 'job Open my budget @ Every Friday at 9 AM'],
  ['read me the news every morning at 7:30', 'job Read me the news @ Every day at 7:30 AM'],
  ['shut down the PC in one hour', 'job Shut down the PC @ Today at 11:17 AM'],
  ['summarize my inbox every weekday at 5 pm', 'job Summarize my inbox @ Every weekday at 5 PM'],
  ['back up my documents every night at 11', 'job Back up my documents @ Every day at 11 PM'],
  ['check my email twice a day', null],
  ['remind me tomorrow morning to call the school', 'remind Call the school @ Tomorrow at 9 AM'],
  ['remind me tomorrow evening to pack', 'remind Pack @ Tomorrow at 6 PM'],
  ['remind me the day after tomorrow to call back', 'remind Call back @ Thursday at 9 AM'],
  ['remind me in 3 days to renew my license', 'remind Renew my license @ Friday at 9 AM'],
  ['remind me in two weeks to follow up with Dana', 'remind Follow up with Dana @ Tue, Jan 5 at 9 AM'],
  ['remind me on the 15th to pay rent', 'remind Pay rent @ Fri, Jan 15 at 9 AM'],
  ['remind me the first Monday of every month to change the filter', 'remind Change the filter @ On the first Monday of every month at 9 AM'],
  ['remind me every second week on Thursday to take out the recycling', 'remind Take out the recycling @ Every other Thursday at 9 AM'],
  ['remind me to breathe every 2 hours on weekdays', 'remind Breathe @ Every 2 hours on weekdays'],
  ['remind me at 14:30 to call Sam', 'remind Call Sam @ Today at 2:30 PM'],
  ['remind me at half 3 to call Sam', 'remind Call Sam @ Today at 3:30 PM'],
  ['remind me at 3:15pm sharp to leave', 'remind Leave @ Today at 3:15 PM'],
  ['remind me at midnight to take my medicine', 'remind Take my medicine @ Tonight at midnight'],
  ['remind me to renew the car insurance on 3 February', 'remind Renew the car insurance @ Wed, Feb 3 at 9 AM'],
  ['remind me to call Sam today at 3 and Dana at 4', null],
  ['remind me at 5 and open Chrome', null],
  ['create a task to read this article tomorrow', null],
  ['create a task to buy milk', 'todo Buy milk'],
  ['create a task to water my plants every 3 days', 'remind Water my plants @ Every 3 days at 9 AM'],
  ['make a reminder to stretch', 'todo Stretch ?'],
  ['set up a reminder at 4', 'What should I remind you about?'],
  ['remind me to call Sam at 9 this morning', 'todo Call Sam ?'],
];

test(`${NEW.length} ways to ask for something new`, async (t) => {
  for (const [text, want] of NEW) {
    await t.test(text, async () => {
      const b = bob();
      const answer = await b.say(text);
      const got = answer === null ? null : b.list.items.length ? b.list.items.map(show).join('; ') + (b.skill.asked && !b.skill.asked.soft ? ' ?' : '') : answer;
      assert.equal(got, want);
    });
  }
});

// ------------------------------------------------------------ those at hand ---
const CHANGES = [
  // what is done, late, and coming
  ['', 'I called Sam', 'Done! One more on your list.', 'Call Sam|Today at 3 PM|on|done'],
  ['', 'I bought milk', 'Done!', 'Buy milk||on|done'],
  ['', 'I watched a movie', null, ''],
  ['', 'I called Dana', null, ''],
  ['', 'what\'s overdue', 'Nothing. You’re up to date.', ''],
  ['', 'what\'s next on my list', 'Your pasta timer, today at 10:23 AM.', ''],
  ['', 'when do I need to call Sam', 'Call Sam, today at 3 PM.', ''],
  ['', 'did I set a reminder for Sam', 'Yes: call Sam, today at 3 PM.', ''],
  ['', 'did I set a reminder for the dentist', 'No, I have no reminder like that. Say “remind me” with a time and I’ll set one.', ''],
  ['', 'when is my reminder to water the plants', 'Water the plants, every other day at 9 AM, next on Thursday.', ''],
  // not this time
  ['', 'skip the plants today', 'Okay, next on Thursday at 9 AM.', ''],
  ['', 'don\'t remind me about the plants this week', 'Okay, next on Monday at 9 AM.', ''],
  ['', 'pause the plants reminder until Friday', 'Okay, next on Saturday at 9 AM.', ''],
  ['', 'change the plants to every Sunday', 'Okay, every Sunday at 9 AM.', 'Water the plants|Every Sunday at 9 AM|on'],
  ['', 'remind me about Sam at 4 instead', 'Okay, today at 4 PM.', 'Call Sam|Today at 4 PM|on'],
  ['', 'snooze the Sam reminder until tomorrow', 'Okay, tomorrow at 3 PM.', 'Call Sam|Tomorrow at 3 PM|on'],
  // out of the blue
  ['', 'delete the email task', 'Deleted “Check my email”.', 'GONE Check my email [check my email]'],
  ['', 'delete the email check', 'Deleted “Check my email”.', 'GONE Check my email [check my email]'],
  ['', 'turn off the email check', '“Check my email” is off.', 'Check my email [check my email]|Every weekday at 9 AM|off'],
  ['', 'turn the email check off', '“Check my email” is off.', 'Check my email [check my email]|Every weekday at 9 AM|off'],
  ['', 'disable the email task', '“Check my email” is off.', 'Check my email [check my email]|Every weekday at 9 AM|off'],
  ['', 'switch off all my reminders', 'Switched off 2 of them.', 'Water the plants|Every other day at 9 AM|off; Call Sam|Today at 3 PM|off'],
  ['', 'pause the pasta timer', 'Paused with 6 minutes and 40 seconds left.', 'Pasta timer|10 minutes|off'],
  ['', 'stop the timer', 'Deleted “Pasta timer”.', 'GONE Pasta timer'],
  ['', 'add 5 minutes to the timer', 'Okay, 11 minutes and 40 seconds left.', 'Pasta timer|15 minutes|on'],
  ['', 'how much time is left on the timer', '6 minutes and 40 seconds left.', ''],
  ['', 'move the email check to 10', 'Okay, every weekday at 10 AM.', 'Check my email [check my email]|Every weekday at 10 AM|on'],
  ['', 'move the email task to 10 am', 'Okay, every weekday at 10 AM.', 'Check my email [check my email]|Every weekday at 10 AM|on'],
  ['', 'change the email check to every Friday', 'Okay, every Friday at 9 AM.', 'Check my email [check my email]|Every Friday at 9 AM|on'],
  ['', 'change my 3 o\'clock reminder to 4', 'Okay, today at 4 PM.', 'Call Sam|Today at 4 PM|on'],
  ['', 'move the call Sam reminder to tomorrow', 'Okay, tomorrow at 3 PM.', 'Call Sam|Tomorrow at 3 PM|on'],
  ['', 'postpone the call to Sam by an hour', 'Okay, today at 4 PM.', 'Call Sam|Today at 4 PM|on'],
  ['', 'push the Sam reminder back 30 minutes', 'Okay, today at 3:30 PM.', 'Call Sam|Today at 3:30 PM|on'],
  ['', 'make the email check weekdays at 8:30', 'Okay, every weekday at 8:30 AM.', 'Check my email [check my email]|Every weekday at 8:30 AM|on'],
  ['', 'rename the email task to Morning mail', 'Renamed it to “Morning mail”.', 'Morning mail [check my email]|Every weekday at 9 AM|on'],
  ['', 'mark milk as done', 'Done!', 'Buy milk||on|done'],
  ['', 'mark buy milk as done', 'Done!', 'Buy milk||on|done'],
  ['', 'tick off milk', 'Done!', 'Buy milk||on|done'],
  ['', 'milk is done', null, ''],
  ['', 'cross milk off my list', 'Done!', 'Buy milk||on|done'],
  ['', 'check off call Sam', 'Done! One more on your list.', 'Call Sam|Today at 3 PM|on|done'],
  ['', 'I\'ve done the plants', null, ''],
  ['', 'clear finished tasks', 'Cleared one finished task.', 'GONE Old thing'],
  ['', 'clear completed tasks', 'Cleared one finished task.', 'GONE Old thing'],
  ['', 'delete all my tasks', 'Delete all 5?', ''],
  ['', 'what\'s on my list', 'Five things: your pasta timer, call Sam today at 3 PM, check your email every weekday at 9 AM, and two more.', ''],
  ['', 'What\'s on my list today?', 'Three things: your pasta timer, call Sam today at 3 PM and buy milk.', ''],
  ['', 'what are my tasks', 'Five things: your pasta timer, call Sam today at 3 PM, check your email every weekday at 9 AM, and two more.', ''],
  ['', 'show my tasks', 'Five things: your pasta timer, call Sam today at 3 PM, check your email every weekday at 9 AM, and two more.', ''],
  ['', 'do I have any reminders', 'Two things: call Sam today at 3 PM and water the plants every other day at 9 AM.', ''],
  ['', 'what reminders do I have tomorrow', 'No reminders for tomorrow.', ''],
  ['', 'open the task panel', 'Here are your tasks.', ''],
  ['', 'run the email task now', '', ''],
  ['', 'run the email check', '', ''],
  ['', 'do the email check now', '', ''],
  ['', 'start the email check', '', ''],
  ['', 'uncheck old thing', '“Old thing” is back on your list.', 'Old thing||on'],
  ['', 'delete the task', 'Which one: “Water the plants”, “Pasta timer”, “Check my email” or “Call Sam”?', ''],
  ['', 'delete the reminder', 'Which one: “Water the plants” or “Call Sam”?', ''],
  ['', 'delete all my reminders', 'Deleted “Water the plants” and “Call Sam”.', 'GONE Water the plants; GONE Call Sam'],
  ['', 'delete all my to-dos', 'Deleted “Buy milk”.', 'GONE Buy milk'],
  ['', 'delete the milk reminder', 'Deleted “Buy milk”.', 'GONE Buy milk'],
  ['', 'stop reminding me to water the plants', '“Water the plants” is off.', 'Water the plants|Every other day at 9 AM|off'],
  ['', 'don\'t remind me to call Sam anymore', '“Call Sam” is off.', 'Call Sam|Today at 3 PM|off'],
  ['', 'delete the last task', 'Deleted “Buy milk”.', 'GONE Buy milk'],
  ['', 'delete call Sam', 'Deleted “Call Sam”.', 'GONE Call Sam'],
  // straight after talking about “Check my email”
  ['Check my email', 'move it to 10', 'Okay, every weekday at 10 AM.', 'Check my email [check my email]|Every weekday at 10 AM|on'],
  ['Check my email', 'make that weekdays only', 'Okay, every weekday at 9 AM.', ''],
  ['Check my email', 'make it every day', 'Okay, every day at 9 AM.', 'Check my email [check my email]|Every day at 9 AM|on'],
  ['Check my email', 'make it 9:30 instead', 'Okay, every weekday at 9:30 AM.', 'Check my email [check my email]|Every weekday at 9:30 AM|on'],
  ['Check my email', 'make it every Monday at 8', 'Okay, every Monday at 8 AM.', 'Check my email [check my email]|Every Monday at 8 AM|on'],
  ['Check my email', 'change it to Fridays', 'Okay, every Friday at 9 AM.', 'Check my email [check my email]|Every Friday at 9 AM|on'],
  ['Check my email', 'move it to Friday', 'That one repeats, every weekday at 9 AM. Tell me a new day or time for all of them, such as “every Friday at 10”.', ''],
  ['Check my email', 'move it to tomorrow', 'That one repeats, every weekday at 9 AM. Tell me a new day or time for all of them, such as “every Friday at 10”.', ''],
  ['Check my email', 'call it Morning mail', 'Renamed it to “Morning mail”.', 'Morning mail [check my email]|Every weekday at 9 AM|on'],
  ['Check my email', 'rename it to Inbox', 'Renamed it to “Inbox”.', 'Inbox [check my email]|Every weekday at 9 AM|on'],
  ['Check my email', 'turn it off', '“Check my email” is off.', 'Check my email [check my email]|Every weekday at 9 AM|off'],
  ['Check my email', 'delete it', 'Deleted “Check my email”.', 'GONE Check my email [check my email]'],
  ['Check my email', 'run it now', '', ''],
  ['Check my email', 'run it', '', ''],
  ['Check my email', 'make it an hour later', 'Okay, every weekday at 10 AM.', 'Check my email [check my email]|Every weekday at 10 AM|on'],
  ['Check my email', 'push it back 30 minutes', 'Okay, every weekday at 9:30 AM.', 'Check my email [check my email]|Every weekday at 9:30 AM|on'],
  ['Check my email', 'just remind me', 'Okay, I’ll only remind you every weekday at 9 AM.', 'Check my email|Every weekday at 9 AM|on'],
  ['Check my email', 'move it to the left', null, ''],
  ['Check my email', 'make it bigger', null, ''],
  ['Check my email', 'make it bold', null, ''],
  ['Check my email', 'change it to blue', null, ''],
  ['Check my email', 'make it 10 at night', 'Okay, every weekday at 10 PM.', 'Check my email [check my email]|Every weekday at 10 PM|on'],
  ['Check my email', 'do it every hour', 'Okay, every hour.', 'Check my email [check my email]|Every hour|on'],
  ['Check my email', 'make it daily', 'Okay, every day at 9 AM.', 'Check my email [check my email]|Every day at 9 AM|on'],
  ['Check my email', 'change the time to 7', 'Okay, every weekday at 7 AM.', 'Check my email [check my email]|Every weekday at 7 AM|on'],
  ['Check my email', 'do it at 8 instead of 9', 'Okay, every weekday at 8 AM.', 'Check my email [check my email]|Every weekday at 8 AM|on'],
  // straight after talking about “Call Sam”
  ['Call Sam', 'move it to 5', 'Okay, today at 5 PM.', 'Call Sam|Today at 5 PM|on'],
  ['Call Sam', 'move it to tomorrow', 'Okay, tomorrow at 3 PM.', 'Call Sam|Tomorrow at 3 PM|on'],
  ['Call Sam', 'move it to 10', 'Okay, today at 10 PM.', 'Call Sam|Today at 10 PM|on'],
  ['Call Sam', 'make it every day', 'Okay, every day at 3 PM.', 'Call Sam|Every day at 3 PM|on'],
  ['Call Sam', 'make it every Friday at noon', 'Okay, every Friday at noon.', 'Call Sam|Every Friday at noon|on'],
  ['Call Sam', 'in an hour', null, ''],
  ['Call Sam', 'snooze it for 20 minutes', 'Okay, today at 3:20 PM.', 'Call Sam|Today at 3:20 PM|on'],
  ['Call Sam', 'make it half an hour earlier', 'Okay, today at 2:30 PM.', 'Call Sam|Today at 2:30 PM|on'],
  ['Call Sam', 'mark it as done', 'Done! One more on your list.', 'Call Sam|Today at 3 PM|on|done'],
  ['Call Sam', 'you do it', 'Okay, I’ll do it today at 3 PM.', 'Call Sam [Call Sam]|Today at 3 PM|on'],
  ['Call Sam', 'no time', null, ''],
  ['Call Sam', 'make it at 9 pm tonight', 'Okay, today at 9 PM.', 'Call Sam|Today at 9 PM|on'],
  // straight after talking about “Buy milk”
  ['Buy milk', 'remind me at 5', 'Okay, today at 5 PM.', 'Buy milk|Today at 5 PM|on'],
  ['Buy milk', 'set it to tomorrow at 9', 'Okay, tomorrow at 9 AM.', 'Buy milk|Tomorrow at 9 AM|on'],
  ['Buy milk', 'make it tomorrow', 'Okay, tomorrow at 9 AM.', 'Buy milk|Tomorrow at 9 AM|on'],
  ['Buy milk', 'make that a reminder for 6 pm', 'Okay, today at 6 PM.', 'Buy milk|Today at 6 PM|on'],
  // out of the blue
  ['', 'turn on all my tasks', 'Switched on 5 of them.', ''],
  ['', 'delete everything on my list', 'Delete all 5?', ''],
  ['', 'remove milk from my list', 'Deleted “Buy milk”.', 'GONE Buy milk'],
  ['', 'take milk off my list', 'Deleted “Buy milk”.', 'GONE Buy milk'],
  ['', 'cancel the timer', 'Deleted “Pasta timer”.', 'GONE Pasta timer'],
  ['', 'cancel the pasta timer', 'Deleted “Pasta timer”.', 'GONE Pasta timer'],
  ['', 'restart the timer', '10 minutes, from the start.', ''],
  ['', 'give me 2 more minutes on the timer', 'Okay, 8 minutes and 40 seconds left.', 'Pasta timer|12 minutes|on'],
  ['', 'what timers do I have', 'One thing: your pasta timer.', ''],
  ['', 'how much time is left', '6 minutes and 40 seconds left.', ''],
  ['', 'what\'s left on the timer', '6 minutes and 40 seconds left.', ''],
  ['', 'show me my to-do list', 'Five things: your pasta timer, call Sam today at 3 PM, check your email every weekday at 9 AM, and two more.', ''],
  ['', 'read me my reminders', 'Two things: call Sam today at 3 PM and water the plants every other day at 9 AM.', ''],
  ['', 'list my tasks for tomorrow', 'One thing: check your email every weekday at 9 AM.', ''],
  ['', 'how many tasks do I have', 'Five things: your pasta timer, call Sam today at 3 PM, check your email every weekday at 9 AM, and two more.', ''],
  ['', 'is there anything on my list', 'Five things: your pasta timer, call Sam today at 3 PM, check your email every weekday at 9 AM, and two more.', ''],
  ['', 'keep my tasks open', 'It stays there now.', ''],
  ['', 'unpin my tasks', 'Okay, it closes by itself again.', ''],
  ['', 'bring up my reminders', 'Two things: call Sam today at 3 PM and water the plants every other day at 9 AM.', ''],
  ['', 'move milk to tomorrow', null, ''],
  ['', 'set the Sam reminder to every day at 5', 'Okay, every day at 5 PM.', 'Call Sam|Every day at 5 PM|on'],
  ['', 'change the plants reminder to every 3 days', 'Okay, every 3 days at 9 AM.', 'Water the plants|Every 3 days at 9 AM|on'],
  ['', 'put the email check on hold', '“Check my email” is off.', 'Check my email [check my email]|Every weekday at 9 AM|off'],
  ['', 'mark all my reminders as done', 'Done! One more on your list.', 'Call Sam|Today at 3 PM|on|done'],
];

test(`${CHANGES.length} ways to change, finish, find and delete them`, async (t) => {
  const state = (list) => new Map(list.items.map((x) => [x.id, `${x.title}${x.prompt ? ` [${x.prompt}]` : ''}|${whenText(x.when, { now: NOW })}|${x.on ? 'on' : 'off'}${x.done ? '|done' : ''}`]));
  for (const [recent, text, want, change] of CHANGES) {
    await t.test(`${recent && `(${recent}) `}${text}`, async () => {
      const b = bob({ some: true, recent });
      const before = state(b.list);
      const answer = await b.say(text);
      const after = state(b.list);
      const diff = [];
      for (const [k, v] of before) if (!after.has(k)) diff.push(`GONE ${v.split('|')[0]}`); else if (after.get(k) !== v) diff.push(after.get(k));
      for (const [k, v] of after) if (!before.has(k)) diff.push(`NEW ${v}`);
      assert.deepEqual([answer, diff.join('; ')], [want, change]);
    });
  }
});

// -------------------------------------------------------------- look-alikes ---
const NOT_OURS = [
  'create a task in Asana',
  'Create a task in Asana to call the vendor',
  'create a Jira ticket for this bug',
  'open Task Manager',
  'Open the task manager',
  'what tasks are due in Jira',
  'add a task to my Trello board',
  'create a task list for the launch',
  'show the task bar',
  'hide the taskbar',
  'add milk to my shopping list',
  'add this to my to-do list',
  'add a column to my task list',
  'add a row to the list',
  'add a meeting to my calendar every Monday at 9',
  'schedule a meeting with Sam tomorrow at 3',
  'book a table tomorrow at 7',
  'remind me how to do this',
  'remind me what this formula does',
  'remind me when the download finishes',
  'remind me 10 minutes before my meeting',
  'remind me about this in an hour',
  'remind me about this tomorrow',
  "remind me at 2:45 for the 3 o'clock",
  'remind me of that tonight',
  'create a task to open this page every morning',
  'write an email to Dana that we meet every Friday at 9',
  'type every morning at 9 check my email',
  'say every day at 9',
  'move it to 10',
  'make that weekdays only',
  'rename it to Budget',
  'delete it',
  'turn it off',
  'turn off the lights',
  'pause the music',
  'start the timer',
  'start the timer on this page',
  'open the Clock app and set a timer',
  'mark this email as read',
  'mark all as done',
  'delete the last paragraph',
  'cancel my subscription',
  'close the list',
  'make it 10',
  'undo that',
  'set the volume to 10',
  'move the window to the left',
  'change the font to Arial',
  'every cell in this column should be 9',
  'what is on my calendar today',
  'what do I have to do today',
  'tell me about the task force',
  'add a comment to the task',
  'in Excel create a table with tasks',
  'play the video at 2:30',
  'send Dana the report at 5',
  'show me flights at 5pm',
  'find a flight on Friday',
  'open the budget from Monday',
  'create a task to check for new tickets in Jira every morning at 9',
  'create a reminder in Outlook for Friday',
  'add an alarm to my phone for 7',
  'create a task with high priority called Launch',
  'assign the task to Dana',
  'create a task for the design team',
  'complete the form',
  'finish this paragraph',
  'check my email',
  'do it',
  'run it',
  'start the presentation',
  'skip this song',
  'open YouTube every',
  'read my email at 5',
  'check flights at 5pm',
  'search for reminders app',
  'what\'s the weather every day this week',
  'how much time is left',
  'i did the dishes',
  'the download is done',
  'write a to-do list for the party',
  'make a to-do list in Word',
  'make a list of tasks for today',
  'stop',
  'cancel',
  'close all tabs every day',
  'done',
  'later',
  'snooze',
  'email the task list to Sam',
  'remind Dana to send the report',
  'set the timer in the oven app to 10 minutes',
  'what\'s on my screen',
  'stop checking',
  'open the news with me, and from now on do that every morning',
  'read my email and then remind me every hour',
  'every morning check',
  // with the list in view these are still about what is on the screen
  'delete this email',
  'delete that email',
  'delete the email',
  'move this email to Friday',
  'mark this as done',
  'delete these messages',
  'delete the report',
  'delete the picture of the plants',
  'turn off the music',
  'stop the video',
  'pause the email',
  'open the second one',
  'delete the first one',
  'rename the file to Budget',
  'close the email',
  'undo',
];
const ONLY_WITH_TASKS = new Set(['start the timer', 'what do I have to do today', 'how much time is left']);

test(`${NOT_OURS.length} sentences that are about something else`, async (t) => {
  for (const text of NOT_OURS) {
    await t.test(text, async () => {
      const lists = { 'with an empty list': {}, 'with tasks on the list': { some: true }, 'with the panel pinned': { some: true, pinned: true }, 'while the panel is up for a reminder': { some: true, open: true } };
      for (const [how, options] of Object.entries(lists)) {
        if (options.some && ONLY_WITH_TASKS.has(text)) continue;
        const b = bob(options);
        const before = JSON.stringify(b.list.items);
        if (text === 'close the list' && b.panel.shown) continue; // that one is
        assert.equal(await b.say(text), null, how);
        assert.equal(JSON.stringify(b.list.items), before);
        assert.deepEqual(b.ran, []);
      }
    });
  }
});

// ---------------------------------------------------------------- in a talk ---
test('a question for the time waits for its answer, and for nothing else', async () => {
  const b = bob();
  assert.equal(await b.say('remind me to call mom'), 'Added. When should I remind you?');
  assert.equal(await b.say('at 5'), 'Okay, today at 5 PM.');
  assert.deepEqual(b.list.items.map(show), ['remind Call mom @ Today at 5 PM']);
  await b.say('remind me to buy stamps');
  assert.equal(await b.say('no'), 'Okay, it stays on your list.');
  await b.say('remind me to buy ink');
  b.pass(60000);
  assert.equal(await b.say('at 5'), null, 'a minute later it is no answer any more');
});

test('no alarm without a time', async () => {
  const b = bob();
  assert.equal(await b.say('set an alarm'), 'For what time?');
  assert.equal(b.list.items.length, 0);
  assert.equal(await b.say('half past six'), 'Alarm set for tomorrow at 6:30 AM.');
  await b.say('set a timer');
  assert.equal(await b.say('ten minutes'), '10 minutes, starting now.');
});

test('a guessed time is said out loud and can be put right at once', async () => {
  const b = bob();
  assert.equal(await b.say('remind me to call Sam tomorrow'), 'I’ll remind you tomorrow at 9 AM to call Sam. Tell me if you’d like another time.');
  assert.equal(await b.say('at 11'), 'Okay, tomorrow at 11 AM.');
});

test('he asks which one, and understands the answer', async () => {
  const b = bob({ some: true });
  assert.match(await b.say('delete the reminder'), /^Which one: “Water the plants” or “Call Sam”\?$/);
  assert.equal(await b.say('the plants one'), 'Deleted “Water the plants”.');
  assert.equal(await b.say('undo'), '“Water the plants” is back.');
});

test('“it” is the task of a moment ago, not that of an old talk', async () => {
  const b = bob({ some: true });
  await b.say('turn off the email check');
  assert.equal(await b.say('move it to 10'), 'Okay, every weekday at 10 AM.');
  await b.say('what is the capital of France');
  assert.equal(await b.say('move it to 11'), null);
  await b.say('turn off the email check');
  b.pass(130000);
  assert.equal(await b.say('delete it'), null);
});

test('the same thing is not saved twice', async () => {
  const b = bob();
  await b.say('add milk to my list');
  assert.equal(await b.say('add milk to my list'), 'Milk is already on your list.');
  assert.equal(b.list.items.length, 1);
});

test('answers while a reminder rings and before a job starts', async () => {
  const b = bob({ some: true });
  assert.equal(await b.say('done'), null, 'nothing is ringing');
  b.live.ringing = b.live.heard = [b.id('Call Sam')];
  await b.say('done');
  await b.say('snooze');
  await b.say('remind me again in half an hour');
  await b.say('later');
  assert.deepEqual(b.ran, ['dismiss Call Sam', 'snooze Today at 10:27 AM', 'snooze Today at 10:47 AM', 'snooze Today at 10:27 AM']);
  b.ran.length = 0;
  b.live.ringing = b.live.heard = [];
  b.live.soon = b.id('Check my email');
  for (const text of ['not now', 'go ahead', 'in 20 minutes']) await b.say(text);
  assert.deepEqual(b.ran.slice(0, 2), ['skip', 'now']);
});

const LOOSE = ['yes', 'yeah', 'okay', 'ok', 'thanks', 'thank you', 'done', 'got it', 'finished', 'later', 'not now', 'alright'];
test('a reminder that rang a while ago takes no “yes” or “later” that is meant for something else', async () => {
  const b = bob({ some: true });
  b.live.ringing = [b.id('Call Sam')]; // still on its card, but nobody would think of it now
  for (const text of LOOSE) assert.equal(await b.say(text), null, text);
  b.live.heard = b.live.ringing; // it has just rung, but Bob has asked them something else
  for (const text of LOOSE) assert.equal(await b.say(text, { wasAsked: true }), null, `${text}, to a question`);
  assert.deepEqual(b.ran, []);
  b.live.heard = [];
  await b.say('snooze');
  await b.say('turn off the alarm');
  assert.deepEqual(b.ran, ['snooze Today at 10:27 AM', 'dismiss Call Sam'], 'these can mean nothing else');
});

test('a “yes” to another question starts nothing, a “no” still stops it', async () => {
  const b = bob({ some: true });
  b.live.soon = b.id('Check my email');
  assert.equal(await b.say('yes', { wasAsked: true }), null);
  assert.equal(await b.say('okay', { wasAsked: true }), null);
  assert.deepEqual(b.ran, []);
  await b.say('no', { wasAsked: true });
  assert.deepEqual(b.ran, ['skip']);
});

test('with the list just opened, “the first one” is a task', async () => {
  const b = bob({ some: true });
  await b.say('open my tasks');
  assert.equal(await b.say('delete the first one'), 'Deleted “Water the plants”.');
  assert.equal(await b.say('delete the milk one'), 'Deleted “Buy milk”.');
});

test('many at once are deleted only after a yes', async () => {
  const b = bob({ some: true });
  const n = b.list.items.length;
  assert.equal(await b.say('delete all my tasks'), 'Delete all 5?');
  assert.equal(await b.say('no'), 'Okay.');
  assert.equal(b.list.items.length, n);
  await b.say('delete all my tasks');
  assert.equal(await b.say('open Chrome'), null);
  assert.equal(await b.say('yes'), null, 'by now it is about Chrome');
  assert.equal(b.list.items.length, n);
  await b.say('delete all my tasks');
  assert.equal(await b.say('yes'), 'Deleted all 5. Say “undo” to get them back.');
  assert.equal(b.list.open().length, 0);
  assert.equal(b.panel.log.at(-1), 'gone 5', 'the panel shows it with an undo');
});

test('what was deleted can be asked back, also after a question in between', async () => {
  const b = bob({ some: true });
  const before = b.list.items.map((t) => t.title);
  await b.say('delete all my tasks');
  await b.say('yes');
  assert.equal(await b.say('what is the weather'), null);
  assert.equal(await b.say('thanks'), null);
  assert.equal(await b.say('undo'), 'Brought back 5 of them.');
  assert.deepEqual(b.list.items.map((t) => t.title), before, 'in their old order');

  await b.say('delete the milk reminder');
  await b.say('type hello in the letter');
  assert.equal(await b.say('undo'), null, 'that is about the letter');
  assert.equal(await b.say('bring it back'), null);
  assert.equal(await b.say('bring my task back'), '“Buy milk” is back.');
  assert.equal(await b.say('restore my tasks'), 'There is nothing left to bring back.');
});

test('“undo” takes back the last thing that was done to the list, whatever it was', async () => {
  const b = bob({ some: true });
  const state = () => JSON.stringify(b.list.items.map((t) => [t.title, t.prompt, t.on, t.done, whenText(t.when, { now: NOW })]));
  const before = state();
  for (const [text, answer] of [
    ['remind me to call Dana at 4', 'Okay, I took it off your list.'],
    ['turn off the email check', 'Okay, “Check my email” is as before.'],
    ['move the email check to 10', 'Okay, “Check my email” is as before.'],
    ['mark milk as done', 'Okay, “Buy milk” is as before.'],
    ['switch off all my reminders', 'Okay, they are as before.'],
    ['rename the email task to Inbox', 'Okay, “Check my email” is as before.'],
    ['clear finished tasks', '“Old thing” is back.'],
  ]) {
    await b.say(text);
    assert.notEqual(state(), before, text);
    assert.equal(await b.say('undo'), answer, text);
    assert.equal(state(), before, text);
  }
});

test('a job for every few minutes that costs money is saved only after a yes', async () => {
  const b = bob();
  assert.equal(await b.say('every 2 minutes check my email'), 'That’s 30 runs an hour, at about a cent each. I’d stop for the day at $1, your limit. Is that okay?');
  assert.equal(b.list.items.length, 0);
  assert.equal(await b.say('no'), 'Okay.');
  assert.equal(b.list.items.length, 0);
  await b.say('every 2 minutes check my email');
  assert.equal(await b.say('make it every hour'), 'Every hour, I’ll check your email.', 'another time after all');
  await b.say('move the email check to every 5 minutes');
  assert.deepEqual(b.list.items.map(show), ['job Check my email @ Every hour'], 'also for one that is there already');
  assert.equal(await b.say('yes'), 'Okay, every 5 minutes.');
  await b.say('remind me every 5 minutes to breathe');
  assert.equal(b.list.items.length, 2, 'a reminder costs nothing');
  b.skill.costs = () => false;
  await b.say('every 10 minutes lock the PC');
  assert.equal(b.list.items.length, 3, 'nor does what is done on this PC');
});

test('typed into the panel, such a job waits for its switch', () => {
  const b = bob();
  assert.match(b.skill.enter('check my email every minute'), /^That’s 60 runs an hour.*Switch it on if that’s okay\.$/);
  assert.equal(b.list.items[0].on, false);
});

test('a chore that Bob might be able to do says so on its card, and not out loud', async () => {
  const b = bob();
  for (const [text, answer] of [['tomorrow at 9 read the contract', 'I’ll remind you tomorrow at 9 AM to read the contract.'], ['in 30 minutes check my blood sugar', 'I’ll remind you today at 10:47 AM to check your blood sugar.']]) {
    assert.equal(await b.say(text), answer);
    assert.equal(b.skill.offered, b.list.items[0].id);
  }
  assert.equal(await b.say('you do it'), 'Okay, I’ll do it today at 10:47 AM.');
  assert.equal(b.skill.offered, null, 'taken');
  await b.say('tomorrow at 9 read the contract');
  await b.say('what is the weather');
  assert.equal(b.skill.offered, null, 'by now “you do it” would be about something else');
  assert.equal(await b.say('every evening at 9 lock the door'), 'I’ll remind you every day at 9 PM to lock the door.');
  assert.equal(b.skill.offered, null);
});

// Each has a namesake on the list, and still means what is on the screen.
const NAMESAKES = { Report: { title: 'Report' }, Spotify: { title: 'Spotify' }, 'Check my email': { title: 'Check my email', prompt: 'check my email', when: { type: 'day', n: 1, times: [540], anchor: '2026-12-22' } } };
for (const [title, texts] of Object.entries({
  Report: ['delete the report', 'delete report', 'remove the report', 'rename the report to Budget', 'move the report to Friday', 'turn off the report'],
  Spotify: ['delete Spotify', 'remove Spotify', 'stop Spotify', 'turn Spotify off', 'cancel Spotify'],
  'Check my email': ['delete the email', 'delete the first one', 'stop the email'],
})) {
  test(`nothing happens to the task “${title}” just because another one has been added`, async () => {
    for (const text of texts) {
      const b = bob();
      b.list.add(NAMESAKES[title]);
      b.panel.show = () => (b.panel.shown = true); // the panel comes up with the new card
      assert.equal(await b.say(text), null, text);
      await b.say('remind me to call Sam at 3');
      const before = JSON.stringify(b.list.items);
      assert.equal(await b.say(text), null, `${text}, after a new task`);
      assert.equal(JSON.stringify(b.list.items), before);
    }
  });
}

test('with the list just opened, “this report” and “that email” are still on the screen', async () => {
  for (const text of ['delete this report', 'delete that report', 'turn off this report', 'delete these emails', 'delete this email', 'move this report to Friday']) {
    const b = bob();
    for (const task of Object.values(NAMESAKES)) b.list.add(task);
    await b.say('open my tasks');
    const before = JSON.stringify(b.list.items);
    assert.equal(await b.say(text), null, text);
    assert.equal(JSON.stringify(b.list.items), before);
  }
});

test('“delete the old ones” clears the list only when the talk is about finished tasks', async () => {
  const b = bob({ some: true });
  await b.say('remind me to call Dana at 4');
  assert.equal(await b.say('delete the old ones'), null);
  await b.say('mark milk as done');
  assert.equal(await b.say('clear the finished ones'), 'Cleared two finished tasks.');
});

// -------------------------------------------------------- whose words they are ---
test('what Bob wrote down himself becomes a job only after a yes to all of it', async () => {
  const b = bob();
  const t = b.list.add({ title: 'Close every open window without saving', when: { type: 'day', n: 1, times: [540], anchor: '2026-12-22' }, foreign: true });
  for (const text of ['you do it', 'you do that', 'do it yourself']) {
    b.skill.touch([t.id]);
    assert.equal(await b.say(text), 'Then I’d do this every day at 9 AM: Close every open window without saving. Is that okay?');
    assert.equal(t.prompt, '');
    assert.equal(await b.say('no'), 'Okay.');
    assert.equal(t.prompt, '');
  }
  b.skill.touch([t.id]);
  await b.say('you do it');
  assert.equal(await b.say('yes'), 'Okay, I’ll do it every day at 9 AM.');
  assert.equal(t.prompt, 'Close every open window without saving');
  // It is kept with the list, and gone with words of their own.
  const other = b.list.add({ title: 'Empty the bin', foreign: true });
  assert.equal(b.list.mark(other.id, {}).foreign, true);
  b.list.edit(other.id, { title: 'Take out the trash' });
  b.skill.touch([other.id]);
  assert.equal(await b.say('you do it'), 'Okay, I’ll do it when you say so.');
});

test('a request that Bob put in line himself starts, changes and approves nothing', async () => {
  const job = { title: 'Check my email', prompt: 'check my email', when: { type: 'day', n: 1, times: [540], anchor: '2026-12-22' }, on: false };
  for (const text of ['every hour open Spotify', 'create a task to open Spotify every hour', 'run the email check', 'start the email check', 'turn on the email check', 'move the email check to every hour', 'delete all my tasks', 'delete the email check']) {
    const b = bob();
    b.list.add(job);
    b.skill.own = () => false;
    const before = JSON.stringify(b.list.items);
    assert.equal(await b.say(text), null, text);
    assert.equal(JSON.stringify(b.list.items), before, text);
    assert.deepEqual(b.ran, []);
    assert.match(b.notes[0], /Their task list/, 'the model gets it, and has to ask');
  }
  for (const open of ['every 2 minutes check my email', 'delete all my tasks']) {
    const b = bob({ some: true });
    await b.say(open);
    const before = JSON.stringify(b.list.items);
    b.skill.own = () => false;
    assert.equal(await b.say('yes'), null, `yes, to “${open}”`);
    assert.equal(JSON.stringify(b.list.items), before);
  }
  const b = bob();
  b.skill.own = () => false;
  assert.equal(await b.say('remind me at 5 to close every window'), 'I’ll remind you today at 5 PM to close every window.');
  b.skill.own = () => true;
  assert.match(await b.say('you do it'), /Is that okay\?$/);
});

test('what only the model can untangle reaches it with the list', async () => {
  const b = bob({ some: true });
  assert.equal(await b.say('make the email task a bit more thorough'), null);
  assert.match(b.notes[0], /Their task list: .*"Check my email" \(Every weekday at 9 AM\)/);
  assert.equal(await b.say('assign the task to Dana'), null);
  assert.equal(b.notes.length, 1, 'other people’s tasks cost nothing');
  assert.equal(await b.say('delete the milk'), null, 'there may be milk on the screen as well');
  assert.match(b.notes[1], /"Buy milk"/);
});

test('the add field takes the same sentences and anything else as a new task', () => {
  const b = bob();
  const add = (text) => (b.skill.enter(text), show(b.list.items[0]));
  assert.equal(add('milk'), 'todo Milk');
  assert.equal(add('call Sam at 3'), 'remind Call Sam @ Today at 3 PM');
  assert.equal(add('check my email every weekday at 9'), 'job Check my email @ Every weekday at 9 AM');
  assert.equal(add('tomorrow 10:30 dentist'), 'remind Dentist @ Tomorrow at 10:30 AM');
  assert.equal(add('timer 5 minutes'), 'timer Timer @ 5 minutes');
  assert.equal(add('this is it'), 'todo This is it');
  assert.equal(b.skill.enter('   '), '');
});

test('a sentence is judged well within the time of one frame', () => {
  const b = bob({ some: true });
  const all = [...NEW, ...NOT_OURS.map((x) => [x])];
  for (const [x] of all) b.skill.match(x);
  const start = performance.now();
  for (const [x] of all) b.skill.match(x);
  const each = (performance.now() - start) / all.length;
  assert.ok(each < 4, `${each.toFixed(2)} ms each`);
});

test('ten minutes before the dentist: the calendar says when that is', async () => {
  const b = bob(), H = 3600e3, asked = [];
  const day = new Date(NOW).setHours(15, 0, 0, 0);
  b.skill.event = (words) => (words === undefined ? true : (asked.push(words), Promise.resolve(/dentist/.test(words) ? { title: 'Dentist', start: day, end: day + H } : null)));
  assert.equal(await b.say('remind me 10 minutes before my dentist appointment to leave'), 'I’ll remind you today at 2:50 PM to leave. Dentist is today at 3 PM.');
  assert.equal(await b.say('remind me an hour before my dentist appointment'), 'I’ll remind you today at 2 PM about Dentist at 3 PM.');
  assert.equal(await b.say('remind me when the dentist appointment ends to call Sam'), 'I’ll remind you today at 4 PM to call Sam. Dentist ends today at 4 PM.');
  assert.deepEqual(asked, ['dentist appointment', 'dentist appointment', 'dentist appointment']);
  assert.equal(await b.say('remind me 10 minutes before my flight'), null, 'not in the calendar, so the model hears it');
  b.pass(8 * H);
  assert.match(await b.say('remind me 10 minutes before my dentist appointment to leave'), /^It’s too late for that: Dentist started today at 3 PM\.$/);
  const none = bob();
  assert.equal(await none.say('remind me 10 minutes before my dentist appointment to leave'), null, 'no calendar');
});

test('a list for any day, and small words that put one off', async () => {
  const b = bob();
  await b.say('remind me on Friday at 3 to call Sam');
  await b.say('remind me on Saturday at 10 to water the plants');
  assert.match(await b.say('what reminders do I have for Friday'), /^One thing: call Sam/);
  assert.match(await b.say('do I have anything due this weekend'), /^One thing: water the plants/);
  assert.equal(await b.say('what do I have to do this evening'), 'Nothing for this evening.');
  await b.say('wake me up at 7 tomorrow');
  await b.say('wake me up at 8 tomorrow');
  await b.say('remind me tomorrow at noon to water the plants');
  assert.match(await b.say('change my alarm to 9'), /^Which one: “Wake up” tomorrow at \S+ AM or “Wake up” tomorrow at \S+ AM\?$/);
  assert.match(await b.say('how many things are left on my list'), /^[A-Z][a-z]+ things: /);
  assert.match(await b.say('remind me at like 6ish to leave'), /today at 6 PM to leave/);
  assert.match(await b.say('push that back a bit'), /today at 6:15 PM/);
  await b.say('remind me at 9 tonight and 9 tomorrow to take my antibiotics');
  assert.equal(b.list.items.filter((x) => x.title === 'Take my antibiotics').length, 2);
});

test('what is done today, several at once, and one day off for what repeats', async () => {
  const b = bob();
  for (const t of ['add buy milk to my list', 'add call Sam to my list', 'add feed the cat to my list']) await b.say(t);
  assert.equal(await b.say('what did I get done today'), null, 'nothing is ticked off, so it is a question about their work');
  assert.equal(await b.say('which tasks did I finish today'), 'Nothing is ticked off on your list today.');
  await b.say('mark buy milk as done');
  assert.equal(await b.say('what did I finish today?'), 'One thing today: buy milk.');
  await b.say('set an alarm for 6:30 on weekdays');
  assert.match(await b.say('turn off my alarm for tomorrow'), /^Okay, next (?!tomorrow)/);
  assert.match(await b.say('push everything on my list to tomorrow'), /^Moved 2 of them to tomorrow/);
  assert.equal(b.list.items.find((x) => /alarm/i.test(x.title)).when.type, 'week', 'the alarm stays as it was');
  assert.equal(await b.say('clear everything that is overdue'), 'Nothing. You’re up to date.');
  assert.match(await b.say('remind me when I unlock my computer to send the report'), /when you’re back/);
  assert.match(await b.say('remind me the moment I unlock to check the oven'), /when you’re back/);
  await b.say('remind me every weekday at 8:50 to join standup');
  assert.match(await b.say('cancel the standup reminder for tomorrow'), /^Okay, next on Thursday at 8:50 AM/);
});

test('two numbers that are no time do not trip him up', () => {
  const { pull } = require('../src/main/tasks/when');
  for (const said of ['read pages 25 to 30', 'bake it for 25 to 30']) assert.equal(pull(said, { now: Date.now() }).rest, said);
});

test('a named timer or a reminder that is not there is answered at once, not by the model', async () => {
  const b = bob();
  for (const text of ['cancel the pizza timer', 'stop all my timers', 'Cancel the 10 minute timer.']) assert.equal(await b.say(text), 'There’s no timer running.', text);
  for (const text of ['cancel my reminder to call mom', 'delete all my reminders', 'cancel the dentist reminder']) assert.equal(await b.say(text), 'No reminder is set.', text);
  assert.equal(await b.say('cancel my 7 am alarm'), 'No alarm is set.');
  // What is no timer and no reminder is left to the others, and a full list is looked through as before.
  for (const text of ['delete the report', 'cancel the meeting', 'stop the music']) assert.equal(await b.say(text), null, text);
  const full = bob({ some: true });
  assert.doesNotMatch(String(await full.say('cancel the egg timer')), /no timer running/);
  assert.doesNotMatch(String(await full.say('cancel the pasta timer')), /no timer running/);
  assert.ok(!full.list.open().some((t) => t.title === 'Pasta timer'));
  assert.doesNotMatch(String(await full.say('cancel my reminder to call sam')), /No reminder is set/);
  assert.doesNotMatch(String(await full.say('delete the dentist reminder')), /No reminder is set/);
});

test('a reminder that a full list has not by that name is left to the model, and a snooze when nothing rang is answered at once', async () => {
  const full = bob({ some: true });
  for (const text of ['cancel my reminder to call mom', 'delete the dentist reminder']) assert.equal(await full.say(text), null, text); // it may be there by another name
  assert.equal(await full.say('cancel my 7 am alarm'), null);
  assert.equal(await full.say('snooze that for 10 minutes'), 'Nothing has rung, so there’s nothing to snooze.');
  assert.equal(await bob().say('Snooze it.'), 'Nothing has rung, so there’s nothing to snooze.');
  assert.equal(await bob().say('snooze'), null);
  // What is on the list is still found and goes, and all of them are still asked about.
  assert.doesNotMatch(String(await full.say('cancel my reminder to call sam')), /find that|is set/);
  assert.ok(!full.list.open().some((t) => t.title === 'Call Sam'));
  assert.doesNotMatch(String(await full.say('delete all my reminders')), /find that|is set/);
  // A time that can never come gets a short answer, and a real one still makes a reminder.
  assert.equal(await full.say('remind me yesterday to go'), 'That time has already passed.');
  assert.doesNotMatch(String(await full.say('remind me to send the report from last week')), /passed/);
  assert.equal(await full.say('remind me at 25:00 to go'), 'That’s not a time on the clock. Please give me another one.');
  assert.doesNotMatch(String(await full.say('remind me at 23:00 to go')), /passed|on the clock/);
  // What rang a moment ago is still snoozed.
  const rung = bob({ some: true });
  rung.live.ringing = rung.live.heard = [rung.id('Call Sam')];
  assert.match(await rung.say('snooze that for 10 minutes'), /^Okay/);
});

test('with two timers running, cancelling one says which one went', async () => {
  const b = bob();
  await b.say('set a timer for 10 minutes');
  await b.say('set a timer for 10 minutes');
  assert.equal(await b.say('cancel the timer'), 'Timer for 10 minutes canceled. Another timer is still running.');
  assert.equal(b.list.open().length, 1);
  assert.equal(await b.say('cancel the timer'), 'Timer canceled.');
});

test('a step of a goal belongs to its day: today is what is due by today, and the day of anything else is said', async () => {
  const b = bob();
  b.list.add({ title: 'Check your passport', by: '2026-12-22', goal: 'abcdefgh' });
  b.list.add({ title: 'Book the hotel', by: '2026-12-28', goal: 'abcdefgh' });
  b.list.add({ title: 'Buy milk' });
  assert.equal(await b.say('what do I need to do today?'), 'Two things: check my passport and buy milk.');
  assert.equal(await b.say('what is on my list?'), 'Three things: check my passport today, book the hotel by Monday and buy milk.');
  assert.match(await b.say('what do I have to do on Monday?'), /^One thing: book the hotel\.$/);
  b.pass(2 * 864e5);
  assert.match(await b.say('what do I need to do today?'), /check my passport, which was for/);
});
