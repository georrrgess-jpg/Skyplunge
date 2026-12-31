'use strict';
// Sentences of real people for goals: large ones that become a goal, small ones and those of Bob's other abilities that must
// not, and what is said about goals that are there. `fresh` ones were written after the rules, and the rules were mended by them.
const LARGE = [
  'Get me ready for my trip to Lisbon in March', 'Help me with my science fair project, it is due on the 14th of March', 'Plan Mum’s 60th, it’s on Saturday', 'Help me plan our wedding in September',
  'I want to plan a surprise party for my brother at the end of March', 'Let’s organise the family reunion for the summer', 'Help me get ready for my driving test on the 12th of March', 'I need to finish my thesis by the end of May',
  'We’re moving house in June, help me plan it', 'Help me plan a two week holiday in Japan for October', 'Get us ready for the move to Leeds next month', 'I want to run a half marathon by June', 'Plan a road trip along the coast for Easter',
  'Help me organise the school fair on 20 March', 'I’d like to plan our honeymoon in Greece', 'Prepare me for my job interview on the 3rd of March', 'Help me apply for the scholarship, the deadline is 1 April', 'Let us plan Leo’s birthday party for the 27th',
  'I want to renovate the bathroom before the summer', 'Help me plan the garden for this spring', 'Plan my sister’s baby shower on 6 March', 'I need to get my portfolio ready by 15 April', 'Help me with the group project for biology, it’s due in three weeks',
  'I want to launch my online shop by June', 'New goal: learn enough Spanish for the summer', 'Make a goal of it', 'New goal, clear out the garage by Easter', 'Get everything ready for the camping weekend on the 12th of March', 'We have to organise the company party in December',
  'Help me prepare the conference in Vienna in May', 'I need to write my dissertation by August', 'Can you help me plan a trip to Norway?', 'Could you help us organise a charity run in May?', 'I want to organise a street party for the 5th of June',
  'My history project is due on the 9th of March, help me with it', 'I’m getting married in September, can you help me plan it?', 'Help me prepare for the move', 'Let’s plan the trip to Rome', 'Please get me ready for the marathon in April', 'Plan our anniversary weekend in Paris in May',
  'I have to give a big presentation at the conference on 18 March, help me get ready', 'Help me plan a retirement party for my dad', 'I want to redecorate the living room by the end of April', 'Start a goal: open a small bakery stall by May', 'Help me plan the exhibition for next month',
  'We need to prepare the open day on the 13th of March', 'I’d like to organise a class trip to Berlin in May', 'Help me get my application for university done by 15 March', 'Plan a hen weekend for Clara in April', 'Hey Bob, help me plan my trip to Lisbon in March please',
  'Get me ready for university in October', 'I need to sort out the renovation before Easter', 'Help me plan a fundraiser for the animal shelter', 'I want to build a shed by the end of May', 'Let’s get ready for the science olympiad on 21 March', 'Help me plan the launch of our app in April',
  'Set a goal to finish my novel by December', 'Help my son prepare for his bar mitzvah in May', 'We’re having a baby in June, help us get ready', 'I want to move to Spain by the end of the year',
];
const LARGE_FRESH = [
  'so my cousin gets married in may and I have to organise the bachelor party, can you help', 'I’ve got a chess tournament on the 20th of March, get me ready for it', 'help me plan grandpa’s 80th birthday on the 28th', 'we want to go to Iceland in September, help us plan the trip',
  'I need a plan for moving to Berlin by May', 'could you help me prepare for my citizenship test on March 24', 'let’s plan the kitchen renovation, it has to be done by June', 'I want to get my motorbike licence by the summer', 'Help me organise my daughter’s confirmation in April',
  'I’d love to plan a hiking trip in the Alps for July', 'I need to finish my master’s thesis by 30 April', 'please help me get the flat ready for the new tenants by the 1st of April', 'plan a weekend in Edinburgh for me and Tom in April', 'Help me plan the neighbourhood flea market on 10 April',
  'I have a big exam on the 22nd of March, help me prepare', 'We have to move out by the end of March, help us organise everything', 'I want to finish my photo book for Christmas', 'make a goal out of that', 'new goal: get the car through its inspection by April',
  'Let’s get everything ready for the baby, it’s due in May', 'Help me plan our silver wedding in June', 'I want to write a children’s book by the autumn', 'help me with my project about volcanoes, I have to hand it in on 12 March', 'Get me ready for the ski trip on the 6th of March',
  'I need to plan the summer camp for forty kids in July', 'Help me put together an exhibition of my paintings in May', 'My wife turns 40 on 3 April, help me plan a party', 'we’re hosting Thanksgiving this year, help me plan it', 'I want to set up a small business by September', 'can you help me with the trip to Lisbon in March',
  'I need to have my tax return finished by the end of May, help me with it', 'Help me plan a proposal in Venice in April', 'I want to pass my piano exam in June', 'Prepare us for the house move on the 19th of March', 'let us organise a reunion of our old class in the summer',
  'Help me plan and organise a music festival at school in June', 'I want to swim across the lake by August, help me train', 'get us ready for our holiday in Croatia', 'Help me plan a workshop on photography for the 17th of April', 'I need to plan a funeral',
];

// None of these may become a goal or touch one, whatever goals there are.
const SMALL = [
  // the design names these
  'Make me a poster', 'Remind me tomorrow to call the bank', 'Plan my day', 'How do I plan a wedding?', 'Plan my week', 'Plan my evening', 'Plan dinner', 'Give me ideas for a birthday present', 'What should I pack for Lisbon?', 'Should I plan a trip in March?',
  // craft
  'Make a presentation about volcanoes', 'Make the slides for my talk on Friday', 'Create a logo for the bakery', 'Make a birthday card for Mum', 'Write a birthday poem for my dad', 'Create a video about our trip', 'Design an invitation for the party', 'Make a 3D model of a house', 'Make flashcards for my exam', 'Write a song for the wedding',
  'Make a mind map about the French Revolution', 'Draw me a picture of a castle', 'Make a quiz about planets', 'Build me a small website for my garden', 'Compose a short piece for piano',
  // aides
  'Ask Claude to plan a trip to Lisbon', 'Have ChatGPT help me with my project', 'Let Gemini write a plan for the move', 'Use Claude to plan my wedding', 'Ask ChatGPT how to organise a party',
  // trips
  'Show my trip', 'Open Trip Keeper', 'Check my flight', 'When does my flight leave?', 'What is my next booking?', 'Import my bookings', 'Is my flight on time?',
  // calendar
  'Add the dentist on Friday at 3 to my calendar', 'What do I have on Friday?', 'Move the dentist to Monday', 'Am I free on Saturday?', 'Put the party on the 27th in my calendar', 'Show my calendar', 'What’s next on my calendar?', 'Cancel the meeting tomorrow', 'When is Easter?', 'Schedule a call with Dana on Friday',
  // tasks
  'Remind me to book the hotel on Friday', 'Add milk to my shopping list', 'What’s on my list?', 'Set an alarm for seven', 'Set a timer for ten minutes', 'Remind me every Monday to water the plants', 'Tick off milk', 'Add pack the suitcase to my tasks', 'Delete all my tasks', 'I have to call the bank by Friday', 'I need to pay the invoice by the 14th',
  'I need to buy a present by Saturday', 'I need to send the letter by Monday', 'Remind me about the party on the 27th', 'I need to return the books by next Friday', 'I have to pick up the cake on Saturday',
  // widgets
  'Show me a countdown to my holiday', 'Make a checklist for packing', 'Put a clock on the screen', 'Count down to the wedding on 4 September', 'Add a sticky note', 'Make a packing list for Lisbon', 'Show the weather widget', 'Make a budget table for the trip',
  // study
  'Quiz me on chapter three', 'Help me study for my biology exam', 'Make a study plan for my exam', 'Start a study session', 'Explain photosynthesis', 'Help me with my homework', 'Help me learn French words', 'What should I study today?', 'Test me on the capitals of Europe', 'Help me understand this chapter',
  // the PC, files, windows
  'Open the project folder', 'Close the window', 'Open Word and write a letter', 'Move the photos of the trip to the folder Lisbon', 'Delete the file trip.docx', 'Find the photos from the party', 'Rename the project file', 'Open my thesis', 'Print the plan', 'Save the project', 'Search for hotels in Lisbon', 'Look up flights to Rome', 'Install Spotify', 'Turn up the volume',
  'Go to the next page', 'Undo that', 'Stop', 'Next', 'Go on', 'Yes', 'No', 'Skip this song', 'Pause the music', 'Start the video', 'Open the plan in Excel', 'Export the project as PDF', 'Run the project', 'Build the project', 'Commit the project', 'Help me with this email',
  // questions and talk
  'How far is it to Lisbon?', 'How far is Lisbon from Porto?', 'What’s the weather in Lisbon in March?', 'Who scored the goal?', 'How many goals did Messi score?', 'What is a good goal for a beginner?', 'Tell me about the history of weddings', 'What does a wedding cost?', 'How do I get ready for a marathon?', 'Can you plan things?', 'What can you do?', 'Who is getting married in Friends?',
  'When is the science fair?', 'What is the capital of Portugal?', 'How much is 800 euros in pounds?', 'What did we talk about yesterday?', 'I’m tired', 'Thanks', 'Good morning', 'I was in Lisbon last year', 'My trip was great', 'The party is on Saturday', 'The budget is tight this year', 'We are moving the sofa', 'I love planning trips', 'Use goal seek in Excel',
  // writing, mail, money
  'Write an email to Anna about the trip', 'Send the plan to Dana', 'Write a letter to the landlord by Friday', 'Reply that I’ll be there on Saturday', 'Help me write an essay about Rome', 'Write a packing list for our trip in Word', 'Book a table for Saturday', 'Order a cake for the party', 'Buy tickets to the concert on the 27th', 'Pay the invoice',
  'Plan the week’s meals', 'Plan a route to the station', 'Plan meals for the holiday', 'Help me plan dinners', 'Help me plan my day', 'Let’s plan the evening', 'Give me a plan for today', 'Help me with Excel', 'Help me move this window to the left', 'Help me prepare dinner', 'I want to go home by six', 'I want to watch a film by Nolan', 'I want to see the pictures from the wedding', 'I need the project open by the time I’m back',
];
const SMALL_FRESH = [
  'help me find the photos from our holiday', 'I need to get to the airport by five', 'plan a workout for tonight', 'can you help me with the printer', 'get me ready for bed in ten minutes', 'I want a poster of the trip', 'what’s the plan for tomorrow', 'let’s go on a trip', 'I want to plan ahead more', 'help me with the wedding speech in Word',
  'is there a birthday this week', 'let’s get ready to rumble', 'write down that the move is in June', 'the exam went well', 'open the wedding pictures', 'translate the party invitation into French', 'make the project title bigger', 'I need to book a flight by Friday', 'the trip starts on Monday, right?', 'show me hotels in Rome for our holiday',
  'help me move the files from the project to the new drive', 'read me the plan', 'who is organising the party', 'help me choose a dress for the wedding', 'I need to prepare a cup of tea', 'let’s plan world domination tomorrow', 'plan the seating in Excel', 'can you check my application letter for mistakes', 'I need to submit the form by the 20th', 'finish the presentation',
  'start the project in Visual Studio', 'close the project', 'my goal is to be happy', 'did my team score a goal', 'set the volume goal to fifty', 'get the birthday list from my mail', 'I want to listen to wedding music', 'help me with my presentation, slide three looks odd', 'plan for rain', 'remind me to plan the trip on Friday',
];

// About the three goals of test/goals-example.js: what they become with goals open. [text, do, more]
const ABOUT = [
  ['What’s next for the trip?', 'next', { id: 'lisbonab' }], ['What’s next for Lisbon?', 'next', { id: 'lisbonab' }], ['What do I have to do next for the science fair?', 'next', { id: 'fairabcd' }], ['How far are my goals?', 'far', {}], ['How far are we with Lisbon?', 'far', { id: 'lisbonab' }], ['How is the science project going?', 'far', { id: 'fairabcd' }],
  ['Are we on time for the Lisbon trip?', 'far', { id: 'lisbonab' }], ['What do you need from me?', 'needs', {}], ['What do you need from me for Lisbon?', 'needs', { id: 'lisbonab' }], ['What decisions are open?', 'needs', {}], ['Open my goals', 'open', {}], ['Show me the Lisbon plan', 'open', { id: 'lisbonab' }], ['Forget the Lisbon trip', 'forget', { id: 'lisbonab' }],
  ['Delete the science fair goal', 'forget', { id: 'fairabcd' }], ['Pause the Lisbon trip', 'pause', { id: 'lisbonab' }], ['Go on with the Lisbon trip', 'go', { id: 'lisbonab' }], ['Begin the goal “Science fair project”', 'begin', { id: 'fairabcd' }], ['Start the science fair project', 'begin', { id: 'fairabcd' }],
  ['The flight is on the 9th now', 'ops', { id: 'lisbonab' }], ['We leave on the 11th now', 'ops', { id: 'lisbonab' }], ['The science fair is on the 16th of March now', 'ops', { id: 'fairabcd' }], ['The budget for Lisbon is 700 now', 'ops', { id: 'lisbonab' }], ['We’re three people now for Lisbon', 'ops', { id: 'lisbonab' }],
  ['I’ve booked the flight', 'ops', { id: 'lisbonab' }], ['Leave out the tram tickets', 'ops', { id: 'lisbonab' }], ['Put my steps for Lisbon in my calendar', 'calendar', { id: 'lisbonab' }], ['You can spend up to a dollar on Lisbon', 'limit', { id: 'lisbonab', usd: 1 }], ['Set the limit for Lisbon to 80 cents', 'limit', { id: 'lisbonab', usd: 0.8 }],
  ['Make the poster for the science fair', 'make', { id: 'fairabcd' }], ['For Lisbon, find somewhere to hear fado', 'change', { id: 'lisbonab' }], ['Make the Lisbon trip cheaper', 'change', { id: 'lisbonab' }], ['Add a visit to the tile museum to the Lisbon trip', 'change', { id: 'lisbonab' }],
];

module.exports = { LARGE, LARGE_FRESH, SMALL, SMALL_FRESH, ABOUT };
