'use strict';
// Two weeks with Bob: thirty jobs as his history keeps them, and what is said about them on the afternoon after.
// Each sentence has what it should be taken for. `new` is what must not be taken for anything earlier.
const NOW = new Date(2026, 4, 21, 15, 0).getTime(); // a Thursday
const at = (day, hour, minute = 0) => new Date(2026, 4, day, hour, minute).getTime();

/** @param stages the first `done` of them are finished  @param tally [done, of, what the open ones are called] */
function job(id, day, hour, text, { outcome = 'done', said = '', file = '', stages = null, done = 0, tally = null, steps = [], words = [] } = {}) {
  const begun = at(day, hour);
  const far = stages || tally ? {
    ...(words.length ? { words } : {}),
    ...(stages ? { plan: { before: [], list: stages, at: done + 1 } } : {}),
    ...(tally ? { ledger: { tally: { items: Array.from({ length: tally[1] }, (_, i) => [`${tally[2]} ${i + 1}`, i < tally[0] ? 1 : 0, '']) } } } : {}),
    ...(file ? { saved: [file] } : {}),
  } : undefined;
  return {
    id, at: begun, text, how: 'job', end: begun + 6 * 60e3, said, ...(outcome === 'cut' ? { cut: true } : { outcome }), ...(far ? { far } : {}),
    steps: [...steps, ...(file ? [{ op: 'doc', file: `C:\\Users\\me\\Documents\\${file}`, copy: '', after: 'x' }] : [])],
  };
}
const sent = (what) => ({ op: 'out', what });

const JOBS = [
  job('budget', 20, 16, 'Set up the household budget for May in Excel: income, rent, groceries, car, travel and savings', { outcome: 'cut', file: 'Household budget May.xlsx', stages: ['Enter the income', 'Enter the rent', 'Enter the groceries', 'Enter the car', 'Enter the travel', 'Enter the savings'], done: 4 }),
  job('dishwashers', 20, 10, 'compare the prices of three dishwashers and put them in a table', { file: 'Dishwashers.xlsx', said: 'The Bosch is the cheapest at 449 euros.' }),
  job('cover', 19, 11, 'write a cover letter for the job at Nordlicht', { file: 'Cover letter Nordlicht.docx', said: 'The letter is ready.' }),
  job('packing', 19, 15, 'make a packing list for the trip to Lisbon', { file: 'Packing list Lisbon.docx', said: 'The list has 32 things.' }),
  job('lisbon', 18, 9, 'plan the trip to Lisbon: flights, museum tickets, restaurants, airport parking, the hotel and the car', { outcome: 'stopped', stages: ['Find flights', 'Buy museum tickets', 'Pick restaurants', 'Reserve airport parking', 'Book the hotel', 'Rent the car'], done: 4 }),
  job('minutes', 18, 14, 'send Dana the minutes of the board meeting', { steps: [sent('Send the mail to Dana')], said: 'The minutes went to Dana.' }),
  job('photos', 17, 12, 'rename the holiday photos by date', { said: 'All 214 photos are renamed.' }),
  job('invoices', 16, 10, 'sort the invoices in Downloads into folders by customer', { outcome: 'cut', tally: [23, 60, 'Invoice'] }),
  job('backup', 16, 18, 'back up the photos to the external drive', { said: 'The photos are on the drive.' }),
  job('april', 15, 17, 'fill in the expense report for April', { file: 'Expenses April.xlsx', said: 'The report for April comes to 312 euros.' }),
  job('march', 15, 10, 'fill in the expense report for March', { file: 'Expenses March.xlsx', said: 'The report for March comes to 208 euros.' }),
  job('lease', 14, 9, 'summarise the lease and list the deadlines', { file: 'Lease summary.docx', said: 'There are three deadlines.' }),
  job('hotels', 14, 16, 'compare hotels in Lisbon near the old town', { said: 'The Casa Azul is the best value.' }),
  job('solar', 13, 10, 'make a presentation about solar panels for school', { outcome: 'stopped', file: 'Solar panels.pptx', stages: ['Title slide', 'How they work', 'Costs', 'Savings', 'Installation', 'Weather', 'Recycling', 'Sources'], done: 5 }),
  job('omar', 13, 15, 'reply to Omar about the deposit', { steps: [sent('Send the reply to Omar')], said: 'The reply is sent.' }),
  job('contract', 12, 11, 'translate the contract with Alder & Co into French', { outcome: 'failed', file: 'Contract Alder French.docx', tally: [6, 9, 'Page'] }),
  job('dentist', 12, 16, 'add the dentist appointment to my calendar', { said: 'It is in your calendar.' }),
  job('sales', 11, 10, 'make a chart of the sales by region', { file: 'Sales by region.xlsx', said: 'The chart is under the table.' }),
  job('desktop', 11, 17, 'clean up my desktop', { said: '41 files are in folders.' }),
  job('present', 10, 11, 'find a birthday present for Anna under 50 euros', { outcome: 'ask', said: 'Does she prefer books or games?' }),
  job('statements', 10, 15, 'download the bank statements from January to April', { outcome: 'stopped', stages: ['Statement January', 'Statement February', 'Statement March', 'Statement April'], done: 2 }),
  job('ink', 9, 10, 'order the printer ink', { steps: [sent('Place the order for 32 euros')], said: 'The ink is ordered.' }),
  job('heating', 9, 16, 'write a letter to the landlord about the heating', { file: 'Letter heating.docx', said: 'The letter is ready to print.' }),
  job('newsletters', 8, 9, 'unsubscribe me from the newsletters in my inbox', { outcome: 'cut', tally: [12, 30, 'Newsletter'] }),
  job('poster', 8, 13, 'make a poster for the summer party', { file: 'Summer party.png', said: 'The poster is in Pictures.' }),
  job('phone', 8, 17, 'compare phone plans with at least 20 GB', { said: 'The cheapest is 12 euros a month.' }),
  job('marathon', 7, 12, 'fill in the registration form for the marathon', { outcome: 'failed', said: 'The page did not accept the date of birth.' }),
  job('table', 21, 9, 'book a table at Trattoria Sole for Friday', { steps: [sent('Book the table for four')], said: 'The table is booked for seven.' }),
  job('timetable', 21, 11, 'make a timetable for the exam weeks', { outcome: 'stopped', file: 'Timetable.xlsx', stages: ['First week', 'Second week', 'Third week'], done: 1 }),
  job('quiz', 19, 9, 'make a quiz about the French Revolution', { file: 'Quiz French Revolution.docx', said: 'It has ten questions.' }),
].sort((a, b) => b.at - a.at);

// [what is said, what it is, which job or jobs]
const MEANT = [
  // go on
  ['carry on with the budget from yesterday', 'on', 'budget'], ['finish the Lisbon trip', 'on', 'lisbon'], ['continue sorting the invoices', 'on', 'invoices'],
  ['can you pick up the presentation where you left off', 'on', 'solar'], ['go on with the solar panels', 'on', 'solar'], ['let’s get back to the timetable', 'on', 'timetable'],
  ['Bob, please finish the translation of the contract', 'on', 'contract'], ['do the rest of the newsletters', 'on', 'newsletters'], ['you never finished the bank statements, do that now', 'on', 'statements'],
  ['back to the budget', 'on', 'budget'], ['keep going with the trip planning', 'on', 'lisbon'], ['resume the thing with the invoices', 'on', 'invoices'],
  ['continue what you were doing for Anna’s birthday', 'on', 'present'], ['complete the household budget', 'on', 'budget'], ['carry on with what you started this morning', 'on', 'timetable'],
  ['work on the solar presentation some more', 'on', 'solar'], ['try the marathon registration again', 'on', 'marathon'],
  // once more, with a change
  ['do the same as last time but for May, the expense report', 'again', 'april'], ['do the expense report again but for May', 'again', 'april'], ['make another packing list like the one for Lisbon, but for Oslo', 'again', 'packing'],
  ['same as the dishwasher comparison but for fridges', 'again', 'dishwashers'], ['the same letter as for Nordlicht, but for Siemens', 'again', 'cover'], ['back up the photos again like last week', 'again', 'backup'],
  ['order the same printer ink as last time', 'again', 'ink'], ['do that thing with the desktop again', 'again', 'desktop'], ['repeat the phone plan comparison', 'again', 'phone'],
  ['make a quiz like the one about the French Revolution but about Rome', 'again', 'quiz'], ['redo the sales chart', 'again', 'sales'],
  // a question about one
  ['did you ever finish that comparison of phone plans', 'about', 'phone'], ['did you finish the budget', 'about', 'budget'], ['how far did you get with the Lisbon trip', 'about', 'lisbon'],
  ['have you sent the minutes to Dana', 'about', 'minutes'], ['what’s left on the solar presentation', 'about', 'solar'], ['is the timetable done', 'about', 'timetable'], ['what happened to the marathon form', 'about', 'marathon'],
  ['where did you save the lease summary', 'about', 'lease'], ['what did you change in the sales sheet', 'about', 'sales'], ['how many invoices have you sorted', 'about', 'invoices'],
  ['did you reply to Omar', 'about', 'omar'], ['how is the translation going', 'about', 'contract'], ['when did you order the ink', 'about', 'ink'], ['did you add the dentist to my calendar', 'about', 'dentist'],
  ['why did you stop with the marathon registration', 'about', 'marathon'], ['what’s still open for Lisbon', 'about', 'lisbon'], ['what did you find out about the hotels in Lisbon', 'about', 'hotels'],
  ['have you booked the table at the trattoria', 'about', 'table'], ['what’s the status of the bank statements', 'about', 'statements'], ['weren’t you going to find a present for Anna', 'about', 'present'],
  ['did you rename the photos', 'about', 'photos'], ['where were we with the budget', 'about', 'budget'],
  // what came of it
  ['open that file you made on Tuesday for Nordlicht', 'open', 'cover'], ['show me the poster you made', 'open', 'poster'], ['open the letter you wrote to the landlord', 'open', 'heating'],
  ['bring up the quiz you made the day before yesterday', 'open', 'quiz'], ['open the expense report you did for March', 'open', 'march'], ['where’s that packing list you made', 'about', 'packing'],
  // two that fit
  ['open the expense report you made', 'which', ['april', 'march']], ['open the letter you wrote', 'which', ['cover', 'heating']], ['open that file you made on Tuesday', 'which', ['cover', 'packing', 'quiz']], ['did you finish the Lisbon one', 'about', 'lisbon'] /* the only one of three that is open */,
  // without a name
  ['where were we', 'about', 'timetable'], ['what did you leave unfinished', 'open ones', []], ['is anything still unfinished', 'open ones', []],
];

const NOT = [
  'make a budget for the garden', 'finish my sentence', 'continue reading', 'resume the music', 'go on, tell me more', 'compare the prices of three fridges', 'write a cover letter for Siemens', 'plan a trip to Oslo',
  'fill in the expense report for May', 'finish the video', 'continue the video', 'how far is Lisbon from Madrid', 'what’s left in my budget', 'what is left to do today', 'did Dana finish the minutes', 'remind me to finish the budget tomorrow',
  'I finished the budget myself yesterday', 'send Dana an invoice', 'open the lease', 'open Excel', 'did you know that Lisbon has seven hills', 'is the hotel in Lisbon expensive', 'do the same for the next row', 'what’s the weather in Lisbon',
  'tell Omar that I will finish the contract on Friday', 'write to Anna: carry on with the presentation', 'add milk to the shopping list', 'where did I save my passport scan', 'open the last file I downloaded', 'print the packing list',
  'delete the old invoices', 'make the title bigger', 'did you sleep well', 'have you seen the new Dune film', 'is it done raining', 'what did you say', 'set a timer for ten minutes', 'how is the euro doing', 'go back to the last page', 'make a chart of the temperatures in Oslo',
  'continue with Google', 'where is Trattoria Sole', 'can you finish the essay about bees', 'try again', 'show me hotels in Porto', 'finish the installation of Teams', 'how many invoices are in Downloads', 'what happened in the French Revolution',
];

// Written once the ones above were all understood. The first time 33 of the 50 were, and 3 of the 45 were taken for something wrongly.
const LATER = [
  ['pick the budget back up', 'on', 'budget'], ['could you keep working on the timetable', 'on', 'timetable'], ['let’s continue with the Lisbon planning', 'on', 'lisbon'], ['please get the rest of the invoices sorted', 'on', 'invoices'],
  ['go on where you stopped with the contract', 'on', 'contract'], ['finish what you started with the newsletters', 'on', 'newsletters'], ['you still need to finish the bank statements', 'on', 'statements'], ['continue my exam timetable from this morning', 'on', 'timetable'],
  ['I want to go on with the solar slides', 'on', 'solar'], ['take up the present for Anna again', 'on', 'present'], ['finish off the household budget spreadsheet', 'on', 'budget'], ['carry on translating the Alder contract', 'on', 'contract'],
  ['resume downloading the bank statements', 'on', 'statements'], ['the budget isn’t finished, carry on with it', 'on', 'budget'],
  ['do the packing list again, but for Rome', 'again', 'packing'], ['fill in the expense report the same way as for April, but for May', 'again', 'april'], ['write the same letter as for the heating, but about the broken lift', 'again', 'heating'],
  ['tidy my desktop again like last time', 'again', 'desktop'], ['same comparison as with the dishwashers, only for dryers', 'again', 'dishwashers'], ['make one more poster like the one for the summer party, but for Halloween', 'again', 'poster'],
  ['send Dana the minutes again', 'again', 'minutes'], ['book the same table as last time, but for six people', 'again', 'table'], ['rerun the backup of the photos', 'again', 'backup'], ['make me another quiz like the French Revolution one', 'again', 'quiz'],
  ['did you manage to finish the registration for the marathon', 'about', 'marathon'], ['are the invoices sorted yet', 'about', 'invoices'], ['how’s the budget coming along', 'about', 'budget'], ['did the minutes go out to Dana', 'about', 'minutes'],
  ['what still has to be done for the trip to Lisbon', 'about', 'lisbon'], ['how much of the contract is translated', 'about', 'contract'], ['where did you put the cover letter', 'about', 'cover'], ['have you already ordered ink for the printer', 'about', 'ink'],
  ['what was the result of the phone plan comparison', 'about', 'phone'], ['which dishwasher was the cheapest when you compared them', 'about', 'dishwashers'], ['did you ever get through the newsletters', 'about', 'newsletters'], ['is the French Revolution quiz ready', 'about', 'quiz'],
  ['how many statements did you download', 'about', 'statements'], ['did you finish translating the contract', 'about', 'contract'], ['when did you back up the photos', 'about', 'backup'], ['why isn’t the solar presentation finished', 'about', 'solar'],
  ['what did you do with the holiday photos', 'about', 'photos'], ['did you answer Omar already', 'about', 'omar'], ['how far along is the timetable', 'about', 'timetable'], ['didn’t you want to look for a present for Anna', 'about', 'present'],
  ['show me the chart you made last week', 'open', 'sales'], ['open the summary of the lease you wrote', 'open', 'lease'], ['can I see the timetable you started', 'open', 'timetable'], ['open what you made for the solar thing', 'open', 'solar'],
  ['open the Excel file with the dishwashers that you made yesterday', 'open', 'dishwashers'], ['pull up the packing list from Tuesday that you made', 'open', 'packing'],
];
const LATER_NOT = [
  'make a timetable for the football club', 'write a letter to the tax office', 'compare washing machines', 'translate this page into French', 'sort these by date', 'rename this file', 'back to work', 'continue', 'keep it down',
  'did you like the poster in the hallway', 'have you got a minute', 'how far did the marathon runners get', 'what happened to Anna', 'where did the photos go that I took in Rome', 'why did the printer stop', 'is the table free', 'are the photos sharp',
  'did Omar reply', 'when is the dentist appointment', 'what did Dana say about the minutes', 'how is Anna doing', 'finish the level for me', 'carry on with the audiobook', 'resume the download in Steam', 'pick up my phone', 'keep the budget under 500 euros',
  'open the budget', 'show me my invoices', 'find the contract with Alder & Co', 'do it again', 'the same again but in blue', 'make another tab', 'write the same thing in German', 'repeat after me', 'what is left of the pizza', 'how many photos did I take',
  'send the poster to Anna', 'add a row for insurance to the budget', 'read me the lease', 'delete the timetable', 'put the solar slides on the big screen', 'did you hear about the printer recall', 'what’s missing in this picture', 'is Lisbon worth a trip', 'did I send the minutes',
];

// A third lot, after that. The first time 23 of the 34 were understood, one was taken for the wrong thing, and none of the 26 for something earlier.
const LAST = [
  ['get going on the budget again', 'on', 'budget'], ['pick up the timetable where you stopped', 'on', 'timetable'], ['let’s get the Lisbon trip finished', 'on', 'lisbon'], ['can you go back to the invoices', 'on', 'invoices'],
  ['continue the translation at page 7', 'on', 'contract'], ['carry on unsubscribing from newsletters', 'on', 'newsletters'], ['finish the solar energy deck please', 'on', 'solar'], ['resume the statement downloads', 'on', 'statements'],
  ['I’d like you to finish the household budget now', 'on', 'budget'], ['try the marathon registration again', 'on', 'marathon'], ['do the last two parts of the Lisbon plan', 'on', 'lisbon'],
  ['make the same quiz but about the Roman Empire', 'again', 'quiz'], ['same as the sales chart but for the south', 'again', 'sales'], ['redo the lease summary but shorter', 'again', 'lease'], ['order the ink again', 'again', 'ink'],
  ['write another cover letter like the Nordlicht one, but for Seaborg', 'again', 'cover'], ['repeat the photo backup', 'again', 'backup'], ['do the expense report for March again', 'again', 'march'],
  ['did the trip planning get done', 'about', 'lisbon'], ['how many invoices are left', 'about', 'invoices'], ['have you finished with the newsletters', 'about', 'newsletters'], ['what’s the state of the household budget', 'about', 'budget'],
  ['did you find a gift for Anna', 'about', 'present'], ['where’s the poster for the summer party that you made', 'about', 'poster'], ['which phone plan did you say was cheapest', 'about', 'phone'], ['did you tidy up my desktop', 'about', 'desktop'],
  ['why did the marathon registration fail', 'about', 'marathon'], ['what’s missing for Lisbon', 'about', 'lisbon'], ['have you put the dentist in the calendar', 'about', 'dentist'], ['what did the dishwasher comparison say', 'about', 'dishwashers'],
  ['show me the quiz you made', 'open', 'quiz'], ['open that budget you were working on', 'open', 'budget'], ['bring up the April expense report you filled in', 'open', 'april'], ['find the letter you wrote to the landlord', 'open', 'heating'],
];
const LAST_NOT = [
  'make a poster for the school play', 'summarize this article', 'order a pizza', 'compare the two open tabs', 'did you see the sales numbers', 'have you heard from Omar', 'what did Omar write', 'how many invoices came in today', 'where is the dentist', 'is the heating on',
  'finish my sentence', 'continue reading', 'go back to the budget tab', 'play the podcast again', 'say that again but slower', 'open the calendar', 'show me photos of Lisbon', 'write a letter to Omar', 'when does the marathon start', 'what is a phone plan',
  'did Dana finish the minutes', 'move the poster to the left', 'close the budget', 'how far is the airport from the hotel in Lisbon', 'rename the poster to final', 'are we still going to Lisbon',
];

module.exports = {
  LAST, LAST_NOT,
  LATER, LATER_NOT, NOW, JOBS, MEANT, NOT, job, at };
