'use strict';
// Sentences that want to SEE something, with the form that is best for it and what it is about, and sentences that sound
// a little like it and mean something else. Written before src/main/visual/ was, so that they say what people say and
// not what the rules can do. test/visual-bench.js counts them, test/visual-words.test.js keeps the count.
//
// MEANT: 'wish form' -> { moment: [sentence, or [sentence, subject]] }. Several forms that do as well stand with a bar.
// Without a subject of its own a sentence is about what is going on, see MOMENTS there.
//   told     he has just answered how a heat pump works     tower    ... when the Eiffel Tower was built
//   money    ... what saving 200 a month comes to           board    the explanation of the heat pump is up
//   picture  a picture of a fox in the snow is up           diagram  a flowchart is up, "Coffee order"
//   holo     the hologram of a rocket is up                 refs     photos of craftsman houses are up
//   plan     a build plan of a bookshelf is up              ''       nothing is going on
const MEANT = {
  'see explain': {
    told: [
      'help me visualize this', 'Can you help me visualise that?', 'I can\'t picture it', 'I can\'t really picture that in my head', 'hmm I\'m having trouble picturing it', 'show me what you mean',
      'can you show me what you mean by that', 'give me a visual', 'could I get a visual on that please', 'I\'m more of a visual person', 'sorry I\'m a visual learner, can you show me', 'I need to see it to get it',
      'it would help to see it', 'can you illustrate that', 'show it to me instead of telling me', 'walk me through it visually', 'do you have a picture of how that works', 'help me visual eyes this',
      'okay I hear you but I kind of need to see it', 'is there a way to see that', 'could you show me instead', 'um can you like make that visual', 'I don\'t see it, can you show me', 'show me how that works',
      'show me visually', 'can you put that in pictures', 'yeah I still can\'t imagine it',
    ],
    '': [
      ['help me visualize how a transformer works', 'how a transformer works'], ['help me picture how gravity bends light', 'how gravity bends light'], ['I can\'t visualize how the stock market works', 'how the stock market works'],
      ['paint me a picture of how inflation works', 'how inflation works'], ['show me how photosynthesis works', 'how photosynthesis works'], ['give me a visual explanation of black holes', 'black holes'],
      ['I want to see how tides work', 'how tides work'], ['can you animate how a lock and key works', 'how a lock and key works'], ['let me see how sound travels through water', 'how sound travels through water'],
      ['visualize photosynthesis for me', 'photosynthesis'], ['explain the water cycle with pictures', 'the water cycle'], ['teach me how engines work but visually', 'how engines work'],
      ['I don\'t get how vaccines work, can you show me', 'how vaccines work'], ['how does a jet engine work, show me', 'how a jet engine works'], ['make me an animation of how blood flows through the heart', 'how blood flows through the heart'],
      ['could you illustrate how a zipper works', 'how a zipper works'], ['show me step by step how bread rises', 'how bread rises'], ['hey Bob so I\'m trying to understand recursion, could you show me visually', 'recursion'],
      ['I need a visual for how a bill becomes a law', 'how a bill becomes a law'], ['show me what happens when a star collapses', 'what happens when a star collapses'],
    ],
  },
  'deeper explain': {
    told: [
      'break it down for me', 'explain that in more detail', 'go deeper', 'can you elaborate on that', 'more detail please', 'dig into that a bit more', 'unpack that for me', 'can you go into more depth',
      'explain that more thoroughly', 'break that down step by step', 'could you expand on that', 'give me a deeper explanation', 'okay can you explain this in a bit more detail please', 'I want to really understand this',
      'take me deeper', 'explain it properly', 'tell me more about how that works', 'could you break that down a little more',
    ],
    board: ['go deeper', 'explain that in more detail', 'more detail'],
  },
  'simpler explain': {
    told: ['simpler please', 'dumb it down', 'explain it like I\'m five', 'that went over my head', 'in plain English', 'can you make that simpler'],
  },
  'see diagram': {
    told: ['as a diagram', 'can you diagram that', 'can you map that out for me', 'could you do that as a flowchart'],
    money: ['put those numbers in a chart', 'as a chart', 'can you graph that', 'show me that as a graph please', 'what would that look like on a chart'],
    diagram: ['like a diagram but nicer'],
    '': [
      ['draw a flowchart of how an order is handled', 'how an order is handled'], ['make a mind map about my trip to Italy', 'my trip to Italy'], ['give me a timeline of world war two', 'world war two'], ['I want a family tree of the Tudors', 'the Tudors'],
      ['show me a pie chart of world religions', 'world religions'], ['sketch out how the data flows between the app and the server', 'how the data flows between the app and the server'], ['graph y equals x squared', 'y equals x squared'],
      ['draw me a venn diagram of cats and dogs', 'cats and dogs'], ['make an infographic about sleep', 'sleep'], ['map out the steps to get a passport', 'the steps to get a passport'], ['make me a die a gram of the food chain', 'the food chain'],
      ['can I see a graph of how the population of India grew', 'how the population of India grew'],
    ],
  },
  'see holo': {
    told: ['put it in 3D', 'in 3D please', 'can I see that in three D', 'show me that as a hollow gram', 'I\'d rather see it in 3D', 'actually a hologram would be better'],
    tower: ['I want to see it from all sides', 'can you make that a hologram', 'make a 3D version of that', 'let me see it from the inside'],
    picture: ['make a 3D version of that', 'turn that into a hologram', 'make it a hologram', 'could you do this one in 3D for me', 'I want this in 3D'],
    board: ['turn the diagram into a hologram', 'put it in 3D instead', 'in 3D instead', 'no, in 3D', 'try it as a hologram'],
    refs: ['make a 3D version of that one', '3D instead please'],
    holo: ['let me see it from the inside', 'show me what\'s inside it'],
    '': [
      ['show me a hologram of the solar system', 'the solar system'], ['I want to see a heart in 3D', 'a heart'], ['give me a 3D model of a water molecule', 'a water molecule'], ['what does the inside of the Earth look like', 'the inside of the Earth'],
      ['spin up a hologram of a DNA strand', 'a DNA strand'], ['project a dragon above my desk', 'a dragon'], ['could you float a model of Saturn over my desktop', 'Saturn'], ['what does a caffeine molecule look like', 'a caffeine molecule'],
      ['let me walk around the Colosseum in 3D', 'the Colosseum'], ['three dimensional view of a cell', 'a cell'], ['make a free D model of a castle', 'a castle'], ['hey Bob could you do a hologram thing of a rocket', 'a rocket'],
      ['create a 3D hologram of a turtle for me', 'a turtle'],
    ],
  },
  'build build': {
    refs: [['how would I build one of those', 'craftsman houses']],
    picture: ['how would I build that'],
    '': [
      ['build me a rocket', 'a rocket'], ['I want to build a bookshelf', 'a bookshelf'], ['how do I build a birdhouse', 'a birdhouse'], ['help me build a treehouse for the kids', 'a treehouse for the kids'],
      ['I\'m thinking of building a coffee table out of pallets', 'a coffee table out of pallets'], ['can you design a desk for me that fits in a corner', 'a desk that fits in a corner'], ['give me plans for a raised garden bed', 'a raised garden bed'],
      ['let\'s build a lego castle', 'a lego castle'], ['let\'s make a robot arm', 'a robot arm'], ['I need instructions for a wooden toy car', 'a wooden toy car'], ['how would I put together a chicken coop', 'a chicken coop'],
      ['could you build me a little house', 'a little house'], ['construct a suspension bridge', 'a suspension bridge'], ['I wanna make a workbench this weekend', 'a workbench'], ['walk me through building a canoe', 'a canoe'],
      ['design me a space station', 'a space station'], ['build a castle', 'a castle'], ['can you build me a drone, like show how it goes together', 'a drone'], ['build plan for a dog house', 'a dog house'],
      ['what would I need to build a shed', 'a shed'], ['um so I was thinking we could build a go-kart', 'a go-kart'], ['bill me a rocket', 'a rocket'], ['okay so I want to build like a small greenhouse in the back yard', 'a small greenhouse in the back yard'],
      ['show me how to build a fire pit', 'a fire pit'], ['how do you make a paper airplane', 'a paper airplane'], ['I\'d like to make my own standing desk', 'standing desk'], ['make a step by step build of a catapult', 'a catapult'],
    ],
  },
  'see picture': {
    told: ['as a picture', 'can I get that as an image', 'paint that for me'],
    tower: ['what would that look like in the snow'],
    board: ['as a picture', 'make a picture of it instead'],
    holo: ['turn it into a painting', 'as a picture', 'no, a picture'],
    refs: ['paint it instead'],
    picture: ['what would it look like at night', 'what would that look like in green'],
    '': [
      ['mock up a poster for the school play', 'a poster for the school play'], ['mock up a poster', 'a poster'], ['what would my room look like in green', 'my room in green'], ['what would our living room look like with a blue couch', 'our living room with a blue couch'],
      ['design a logo for my bakery', 'a logo for my bakery'], ['make a picture of a castle in the clouds', 'a castle in the clouds'], ['show me what a city on Mars would look like', 'a city on Mars'], ['what would a cat astronaut look like', 'a cat astronaut'],
      ['imagine a house made of books and show it to me', 'a house made of books'], ['create an image of a samurai in the rain', 'a samurai in the rain'], ['generate a wallpaper with mountains', 'a wallpaper with mountains'],
      ['I have this idea of a treehouse hotel, can you show me what that would look like', 'a treehouse hotel'], ['mock up a business card for a plumber', 'a business card for a plumber'], ['I\'d love to see a dragon drinking tea', 'a dragon drinking tea'],
      ['show me a knight riding a snail', 'a knight riding a snail'], ['make me a concept image of a small cabin with a glass roof', 'a small cabin with a glass roof'], ['what would my kitchen look like with white cabinets', 'my kitchen with white cabinets'],
      ['help me visualize a cozy reading nook with a window seat', 'a cozy reading nook with a window seat'],
    ],
  },
  'see picture|sketch': { '': [['draw a fox in the snow at sunset', 'a fox in the snow at sunset'], ['draw me a dragon', 'a dragon'], ['can you draw a picture of a lighthouse', 'a lighthouse'], ['paint a sunset over the ocean', 'a sunset over the ocean']] },
  'see refs': {
    tower: ['what does that look like', 'what does it look like', 'show me pictures of it', 'photos of that please', 'can you show me what it looks like', 'got any pictures of that', 'let me see it', 'what does that look like in real life'],
    picture: ['show me real photos instead', 'no, real photos'],
    holo: ['what does that look like in real life'],
    sketch: ['I\'d rather see real pictures'],
    '': [
      ['show me some pictures of craftsman houses', 'craftsman houses'], ['I need references for a dragon', 'a dragon'], ['show me photos of the northern lights', 'the northern lights'], ['find me some inspiration for a small bathroom', 'a small bathroom'],
      ['what do craftsman houses look like', 'craftsman houses'], ['what does a capybara look like', 'a capybara'], ['what does an okapi look like again', 'an okapi'], ['give me some reference images of hands', 'hands'], ['pictures of art deco buildings', 'art deco buildings'],
      ['can I see some examples of brutalist architecture', 'brutalist architecture'], ['make me a mood board for a beach wedding', 'a beach wedding'], ['reference photos for a medieval blacksmith shop', 'a medieval blacksmith shop'],
      ['how does a Victorian kitchen look', 'a Victorian kitchen'], ['gimme some ref pics for a cyberpunk alley', 'a cyberpunk alley'], ['let me see what Santorini looks like', 'Santorini'], ['I need some refrences for a tiger', 'a tiger'],
      ['show me images of bullet journal layouts', 'bullet journal layouts'], ['got any pictures of a monstera plant', 'a monstera plant'], ['I\'m drawing a horse, can you get me some references', 'a horse'], ['I\'m looking for visual references of old lighthouses', 'old lighthouses'],
      ['show me what a proper German castle looks like', 'a proper German castle'],
    ],
  },
  'see sketch': {
    told: ['sketch that for me', 'can you sketch that for me', 'draw that', 'draw it for me', 'scribble it down for me', 'can you draw me what you mean', 'draw it out for me', 'could you draw that real quick'],
    holo: ['make the hologram a drawing', 'no hologram, just a drawing', 'no, a drawing', 'just draw it by hand'],
    refs: ['a drawing instead'],
    board: ['no a drawing'],
    '': [['doodle a cat', 'a cat'], ['draw a cat yourself', 'a cat'], ['sketch a bicycle in pencil', 'a bicycle'], ['could you do a quick sketch of a sailboat', 'a sailboat']],
  },
  'see example': {
    told: ['can you draw an example', 'can you show me an example of that', 'show me an example with real numbers', 'give me a worked example', 'draw an example so I get it', 'walk me through an example', 'illustrate it with an example'],
    '': [['draw me an example of a binary tree', 'a binary tree'], ['sketch out an example of a food chain', 'a food chain'], ['let me see an example of a SWOT analysis', 'a SWOT analysis'], ['can you draw an example of a parallel circuit', 'a parallel circuit']],
  },
  'see marks': {
    '': [
      ['circle it on my screen', ''], ['point to it on the screen', ''], ['draw an arrow to the save button', 'the save button'], ['highlight the important part on my screen', 'the important part'], ['show me where to click', ''], ['circle the mistake', 'the mistake'],
      ['mark it on the screen', ''], ['put a box around the total', 'the total'], ['draw a circle around the error on my screen', 'the error'], ['underline the key sentence on the page', 'the key sentence'], ['point out the menu you mean', 'the menu'],
      ['show me on my screen where the settings are', 'the settings'],
    ],
  },
};

const NOT = {
  '': [
    // Drawing that is none
    'draw the curtains', 'draw up a contract', 'draw a conclusion from this report', 'draw me a bath', 'draw attention to the deadline in the email', 'draw the line somewhere', 'draw some money out of savings', 'it ended in a draw', 'who won the lottery draw',
    'open the top drawer', 'draw up the invoice for March', 'draw a card', 'luck of the draw', 'when is the raffle draw', 'draw straws for us', 'what time is the draw', 'draw down the loan', 'he\'s quite a draw',
    // Building that is none
    'build the project', 'run the build', 'the build failed', 'build a website', 'build my confidence', 'build a habit of reading', 'build up my savings', 'build an app', 'build a spreadsheet for my budget', 'build me a playlist for running',
    'build a relationship with the client', 'build the docker image', 'build me a list of leads', 'build my resume', 'start the gradle build', 'build the release branch', 'rebuild the index', 'what build of Windows am I on', 'build muscle fast', 'build a team',
    'build me a report on sales', 'which build is installed', 'how do I build trust', 'make me a sandwich', 'make a reservation for two', 'make a note', 'make me laugh', 'make a phone call to mom', 'make it snappy', 'design a workout plan',
    'create a folder called taxes', 'create a new document', 'create a strong password', 'create an event on Friday', 'make a shopping list', 'create a checklist for moving', 'construct a sentence with however', 'make a backup', 'how do I make pancakes', 'help me make a decision',
    'put together a team for the project', 'instructions for my dishwasher',
    // Pictures that are there already, and turns of phrase
    'picture this: a guy walks into a bar', 'picture this, you\'re on a beach, now write me a story', 'take a picture', 'send the picture to Anna', 'open the pictures folder', 'delete that picture', 'set this as my profile picture', 'what\'s the bigger picture here',
    'I get the picture', 'he\'s out of the picture', 'crop the picture', 'turn on picture in picture', 'attach the photo', 'print the photos', 'upload the picture to Drive', 'move the pictures to the desktop', 'rename the image', 'find the photo from last summer',
    'show me my photos', 'show me the picture Dana sent me', 'insert a picture into the slide', 'who is in the picture', 'open my photos', 'what\'s the image size', 'resize this image', 'mount the disk image', 'close the image', 'print the poster', 'when did motion pictures get sound',
    'take a photo of this document', 'pictures from my trip to Rome', 'copy the image',
    // What is his and theirs to be shown
    'show me my downloads', 'show me my calendar', 'show me the weather', 'show me the time', 'show me the desktop', 'show me my emails', 'show me the latest news', 'show me my tasks', 'show me what\'s new', 'show me the score', 'show me my files', 'show me the money',
    'show me flights to Paris', 'show me the way home', 'let me see my notes', 'show me my last screenshot', 'show me the bill', 'let me see the email from Dana', 'show me what\'s in my downloads folder', 'show me your settings', 'show me pants on Amazon', 'show me the website',
    // Explaining that is none
    'explain yourself', 'explain to Dana why I\'m late', 'write an explanation for the delay', 'I\'ll explain later', 'don\'t explain, just do it', 'no need to explain', 'he explained it to me already', 'email my boss and explain that I\'m sick', 'explain in the letter why we cancelled',
    // Models and 3D
    'model number', 'open 3D Viewer', 'what\'s the model number of this laptop', 'open Paint 3D', 'buy 3D glasses', 'what GPU model do I have', 'search for 3D printers', 'is Avatar showing in 3D near me', 'switch to 3D view in Google Maps', 'what\'s our business model', 'she\'s a role model',
    'which language model are you', 'how much is a Tesla Model 3', 'play the 3D movie', 'open my 3D print file',
    // How it looks
    'what does my day look like', 'what does my calendar look like tomorrow', 'what does the weather look like', 'looks like rain', 'it looks like it\'s broken', 'what does the rest of the week look like', 'does this look right', 'how does my email look', 'that looks good',
    'looks like you\'re wrong', 'what does your schedule look like', 'how am I looking on time', 'look up the train times', 'what does tomorrow look like', 'make the text look nicer',
    // Details and depths
    'send me the details of the meeting', 'add the details to the invite', 'fill in my details', 'what are the payment details', 'play deep house', 'go into the documents folder', 'break it up into two files', 'take a break', 'my car broke down', 'break the link',
    'set a deep work timer', 'more detailed directions to the airport', 'go back', 'go up one level in the folder', 'where are the shipping details',
    // Visual, reference, example
    'open Visual Studio', 'open Visual Studio Code', 'turn off visual effects', 'install Visual C++', 'write a visual basic macro', 'add a reference to the letter', 'what\'s my reference number', 'write me a reference for my tenant', 'fix the references in my essay',
    'for reference, the meeting is at 3', 'write a reference letter for Sam', 'go to example.com', 'use however in an example sentence', 'give me an example of a haiku', 'for example John could do it', 'cite the references in APA', 'she asked for two references',
    // Paint, sketch, maps, charts
    'open Paint', 'remind me to paint the fence', 'how much paint do I need for 20 square meters', 'play Paint It Black', 'buy white paint', 'open SketchUp', 'that link looks sketchy', 'play that SNL sketch', 'open Google Maps', 'map the network drive', 'map this key to escape',
    'play the top charts', 'what\'s number one on the charts', 'cancel my data plan', 'what\'s the plan for today', 'plan my week', 'when does my plan renew', 'book a table for two at seven', 'open the design folder', 'reply to the designer',
    // Points, circles, marks
    'what\'s the point', 'get to the point', 'point taken', 'open PowerPoint', 'create a restore point', 'circle back with Tom next week', 'show me the highlights of the game', 'mark it as done', 'mark all as read', 'call Mark', 'mark my words',
    // Seeing and imagining
    'see you later', 'I see', 'let me see', 'see if Dana replied', 'I can\'t see my screen', 'I can\'t see the cursor', 'play Imagine by John Lennon', 'play Imagine Dragons', 'I can\'t imagine why he\'d do that', 'imagine you\'re a pirate and tell me a joke', 'I\'ll see what I can do', 'wait and see',
    // Plain questions
    'who painted the Mona Lisa', 'how tall is the Eiffel Tower', 'when was Rome founded', 'how much does a heat pump cost', 'how old is the universe', 'what time does the museum open', 'write a story about a dragon', 'who built the pyramids', 'how many bones does a hand have', 'what is a poster child',
    'what\'s the capital of France', 'how do I get to the castle', 'how far is the moon',
    // Cards, tables of figures, what is on the screen: found among what the other tests of the project say
    'make a big clock', 'make me a pomodoro clock', 'make a digital clock', 'make a world clock with London and Tokyo', 'make a table on my screen with names and scores', 'create a blank table', 'make an empty table with 3 columns and 5 rows', 'make a budget table in Excel', 'make a comparison table of cats and dogs', 'make an evidence table', 'make a plan for moving house', 'make a video tutorial about pivot tables', 'make the chart a table', 'show me how pivot tables work', 'I want a countdown for my driving test', 'draw a picture of what is on the screen', 'make a picture of what I just said', 'make an image of a rose bigger', 'show me everything about cats', 'explain this photo', 'can you see this', 'I still can\'t see it', 'do it yourself', 'draw it again', 'do you like drawing?',
  ],
  told: [
    'thanks', 'okay cool', 'got it', 'what\'s the capital of France', 'set a timer for 10 minutes', 'as soon as possible', 'in three days', 'no, Thursday', 'send that to Dana', 'copy that', 'write that down', 'make a note of that', 'is that true', 'say that again', 'what was that', 'in Spanish please', 'how much does one cost',
    'where can I buy one', 'read that again', 'who said that', 'search for that', 'open it', 'I see', 'that makes sense', 'no, a timer', 'put it in an email', 'let me know',
    'no picture', 'can you see it', 'draw a picture of me', 'draw me a family tree', 'do it yourself', 'show me the photos',
  ],
  picture: ['save it', 'as a PDF', 'put it in the folder', 'send it to Dana', 'close it', 'print it', 'put it in my document', 'as usual', 'set it as my wallpaper'],
  holo: ['make it bigger', 'close it', 'put it on the left', 'spin faster', 'save it', 'play some jazz', 'open Chrome', 'the hologram', 'make the hologram as small as it can be', 'show me the hologram again'],
  board: ['close the board', 'copy it', 'make it bigger', 'next', 'what time is it', 'save it as a PDF', 'pause', 'make the diagram bigger', 'show me the diagram again', 'make the chart nicer'],
};

/** How many there are, and all of them in one list: { text, moment, wish, forms, subject } or, for those that mean something else, { text, moment }. */
function rows(meant = MEANT, not = NOT) {
  const yes = Object.entries(meant).flatMap(([key, moments]) => {
    const [wish, forms] = key.split(' ');
    return Object.entries(moments).flatMap(([moment, list]) => list.map((x) => ({ text: Array.isArray(x) ? x[0] : x, moment, wish, forms: forms.split('|'), subject: Array.isArray(x) ? x[1] : undefined })));
  });
  const no = Object.entries(not).flatMap(([moment, list]) => list.map((text) => ({ text, moment })));
  return { yes, no };
}

module.exports = { MEANT, NOT, rows };
