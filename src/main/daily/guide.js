'use strict';
// What the one guide says, page by page. It can point and explain. A step only names a part of the page: the window looks for it
// (home/wayfinder.js) and leaves out what cannot be seen. Only sentences from here are ever read aloud.
// Reading a story or a dish uses that private page's own reviewed record.
const sections = {
  calendar:{ open:['Add an event','Press an empty hour, choose New event, or say “Add my dentist appointment for Tuesday at 3 pm”.'],review:['Move it','Drag an event to another time, or pull its edge to make it longer. Undo takes it back.'] },
  writing:{ open:['One switch','Turn on “Suggest words while you write”, or say “Help me while I write”. It stays on, in the programs you choose.'],review:['Control a suggestion','Tab takes all the words. Ctrl and Right takes one. Escape hides the suggestion.'] },
  proof:{ open:['Try it here','Write something with a mistake in it. Press a correction to take it.'],review:['Two levels','The first one stays on this PC. The second sends each finished paragraph to OpenAI. Under each stands what leaves the PC.'] },
  templates:{ open:['Make one','Paste a text, or select one anywhere and say “Make this a template”.'],review:['Use it','Type its mark in any program, or say its name. I fill in what I know and ask for the rest.'] },
  movies:{ open:['Who is watching?','Write who is on the sofa, or start with the same people as last time.'],review:['Three films','Press a poster to see why it suits each of you. Say “seen it” and I bring another, for free.'] },
  paper:{
    topics:['What you want to read','Press what interests you. I know good news sites for each.'],
    feeds:['A site of your own','Write a name such as BBC, or the address of a site. I look for its news myself.'],
    timing:['How long, and when','Choose 3, 5 or 10 minutes. I make it when you ask, or each morning.'],
    build:['Make it','Press Make my paper. It uses a little of your OpenAI credit; the price stands beside it.'],
    front:['Front page','Select a headline to jump to it. Say “read the headlines” for a quick summary of the page.'],
    story:['Read a story','Say “next story” or “read this story”. Open a source to check the report.'],
    feedback:['More of this, less of that','Point at a story and press the thumb. The next paper is closer to what you like.'],
    export:['Listen or save','I can read it to you, or save it as a PDF to print.'],
  },
  dinner:{
    servings:['Who eats?','Choose how many people eat with you.'],
    allergies:['What must stay out','Press the allergies, and write others below. I leave out every dish with them. Always read the labels too.'],
    time:['Time and budget','Choose how long cooking may take on a weekday, and what the groceries may cost.'],
    gear:['What you cook with','Press what you have: stove, oven or microwave.'],
    days:['Which evenings','Press each evening you want to cook.'],
    fridge:['Use what you have','Write what is there, with commas. Then press Plan dinners.'],
    review:['Look them over','Check the ingredients of every dinner, then press Use these dinners.'],
    plates:['Choose a plate','Pick a day or say “show Wednesday’s dinner”. You can swap just one plate.'],
    ingredients:['Check the ingredients','Look at the amounts, and read every label for what must not be in it.'],
    cooking:['Cook with me','Say “start cooking” to follow the recipe one step at a time. Start the timer when the step calls for it.'],
    shopping:['Shopping list','Tick what you have by aisle, or say “check off” and the ingredient. You can copy the rest or email it to yourself.'],
  },
  finish:{
    file:['Open your list','Drop an Excel or CSV file here, or choose one. The example costs nothing.'],
    paste:['Or paste it','Copy the cells in Excel and paste them here.'],
    target:['Which column','Choose a new column, or one that has gaps.'],
    examples:['Do two rows','Write the first two rows of the last column. The rest fills in while you type.'],
    choose:['Which one is right?','Your rows fit more than one way. Press the one you mean, or write one more row.'],
    preview:['Look it over','Here you see how many rows I filled in, and how. Change what is wrong right in the list.'],
    apply:['Put it in','You see it once more before anything goes into your file. Undo takes it out again.'],
    done:['Done','The cells are in your file. Undo brings back the file as it was.'],
  },
  camera:{ open:['Choose one picture','Choose a camera and take one photo, or import a picture.'],review:['Review it first','Check the picture and your question before you press Send.'] },
  paperwork:{ open:['Choose the form','Drop a PDF or a picture of the form here. I fill in what I know from your details.'],review:['Check the fields','Green answers I am sure of, yellow ones are guesses. You sign and send it yourself.'] },
  translation:{ open:['Choose your language','Set it at the top, beside the windows.'],review:['Press a window','I read it on this PC and put the words back in your language. Say “keep going” to read on, and “stop translating” when you’re done.'] },
  guard:{ open:['Check it here','Paste a link, an address or a message, and I tell you what I think of it.'],review:['What I found','One sentence says what I think and why. I can miss a fake, so no warning is no promise.'] },
  evidence:{ open:['Choose documents','Choose the documents and the columns you want to compare.'],review:['Verify the source','Review the source for each value before exporting the table.'] },
  review:{ open:['The steps first','Say “Show me first” and what you want. I list the steps and do nothing yet.'],review:['Review every change','Uncheck anything you don’t want before you allow the job.'] },
  sheets:{ open:['What for?','Practice, homework to print, or a test with a clock. The rest waits under More.'],review:['Your worksheets','They stay here. Press one to go on with it.'] },
  sidekick:{ open:['Say “I’m stuck”','Say it while you play. I look at the game once and give you one small clue.'],review:['Ask for more','Say “hint”, then “answer”. I stay quiet in matches with others.'] },
  play:{ open:['Call me out','Say “come out and play”, or press the button.'],review:['Send me home','Say “go home” and I’m back in my bar.'] },
};

/** The first sentence on a page: what it is for, and what one can say there. */
const tips = {
  start: 'Tell me here what you want done. Below stand today’s tasks and events, and the tools you use.',
  documents: 'Everything I can do with your files. Each opens with an example, so nothing of yours is needed to look.',
  learn: 'Everything for learning: pictures you can play with, cards, practice sheets and guides.',
  everyday: 'Small helpers for the day. Press the pin on one, and it stays in the list at the left.',
  automate: 'Work I do for you again and again. You always see what I may do.',
  study: 'Questions and answers on cards. I bring back the ones you find hard. Say “Quiz me”.',
  lab: 'Choose a picture and press “Teach me”, or say “Teach me fractions”. Then say “Next”, “Give me an example” or “Hint”.',
  guides: 'Your notes in a good order. Say “Open my flashcards” to practice.',
  sheets: 'Practice on paper or here, and I check it.',
  tutorials: 'Record a job once, and you get a guide with pictures.',
  coach: 'What I cost you, where it goes, and what you can save.',
  play: 'Say “Jump out of your bar”, then “Do a backflip”. Say “Go home” to end the visit.',
  settings: 'Type what you’re looking for in the search, or say it: “Make your text bigger”.',
  changes: 'Choose the newer file first. I look for the earlier one in your folders or a mail. Say “Accept all but the third” to go through a marked copy.',
  marks: 'Open an article, a contract or a paper and say “Mark the sentences that matter”. Then “less”, “only the risks” or “copy the marks”.',
  webtable: 'Open a page with a list and say “Turn this website into a table”. I show you the columns first.',
  manuscript: 'Open a document and you get a map of it. I tell you what a job costs before I begin.',
  comments: 'Drop in a Word document or a PDF with comments. Say “Do all the small ones” to settle the easy ones at once.',
  doctor: 'Drop a workbook in, or take the one that is open in Excel. Click a number to see where it comes from.',
  pdf: 'Drop a PDF and choose what to do. Say “Sign this contract”, or “Take out my address and all account numbers”.',
  programs: 'Say “Learn this program” while it’s in front. You can read what I know and take it away here.',
  browserlink: 'Say “Connect to Chrome”. I ask once, then set it up or show you where to press.',
  calendar: 'Switch to Day to see open times. Try “Am I free tomorrow at 10:15 AM?”.',
  crew: 'What I’m working on, and what waits for you.',
  dinner: 'Say “Show my meal plan” for the week, or “Show my dinner shopping list” for groceries.',
  history: 'What I did, and how to take it back.',
  memory: 'What I remember about you. You can change or forget each line.',
  learned: 'What you corrected once, and what I do now.',
  rules: 'I do these by myself when something happens. Each can be switched off.',
  skills: 'Show me a job once, and I do it from then on.',
  spaces: 'Save how your windows stand, and get them back with one sentence.',
  connections: 'Your accounts. I only look into the ones you connect.',
  files: 'Ask what stands in your own documents.',
  photos: 'Say “Show me my photos from Italy”, then “without people” or “make an album of these”.',
  rewind: 'Find what you had open before.',
  widgets: 'Timers, lists and notes that stay on your screen.',
  privacy: 'What stays on this PC, what goes out, and how to delete it.',
  news: 'What this version brought.',
};
/** The parts of the window itself come last, and most of them on Start alone. */
const around = {
  leaves: ['More on this', 'These tabs belong to the same page.'],
  find: ['Find anything', 'Press Ctrl K to find a page, a setting or a file. You can also say “Take me to my study guides”.'],
};
const once = {
  style: ['Make it yours', 'Colors, what stands on Start, and how I look while I work.'],
  side: ['Side panel', 'My window gets narrow and moves to the edge, so you can work beside it.'],
  screen: ['Full screen', 'Press F11, or say “Full screen”. Press Esc to return.'],
};
/** All that can be said on a page, by the part it is about, in this order. */
const guideFor = (page, title = 'Bob') => ({ page: [title, tips[page] || `This is ${title}. Ask “Where is …” with the name of a button.`], ...sections[page], ...around, ...(page === 'start' && once) });
module.exports = { guideFor, sections };
