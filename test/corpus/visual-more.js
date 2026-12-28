'use strict';
// Two more sets of sentences for visual/wish.js, in the form of corpus/visual.js. Each was written without a look at the rules
// and counted once before anything was mended for it: 45 of 72 and 49 of 65 were understood then, and 4 pulled in each time.
const MEANT = {
  'see explain': {
    told: [
      'honestly I think I need a picture to understand this', 'could you maybe show me that with some kind of animation', 'my brain needs pictures', 'can you make me see it',
      'okay but what does that actually look like when it happens', 'show me that visually please bob', 'hang on, show me that', 'can I get that in a more visual way',
      'I am having a hard time following, any chance of a visual', 'can you make that visual for me', 'could we see that instead of hearing it', 'yeah show me',
      'can you show it to me with pictures', 'I want to see that in action', 'turn that into a little animation', 'would you mind showing me',
    ],
    '': [
      ['can you show me how a sewing machine works', 'how a sewing machine works'], ['I wish I could see how an elevator works', 'how an elevator works'],
      ['give me the visual version of how credit scores work', 'how credit scores work'], ['walk me through how a camera works with pictures', 'how a camera works'],
      ['whats happening inside a microwave, show me', 'what happens inside a microwave'], ['make a little animation that shows how gears work', 'how gears work'],
      ['help me understand visually how batteries store energy', 'how batteries store energy'], ['I never understood how tides work, show me', 'how tides work'],
      ['I want to visualize how a black hole bends light', 'how a black hole bends light'], ['can you animate how a zipper works', 'how a zipper works'],
      ['use pictures to explain how vaccines work', 'how vaccines work'], ['show me what happens when you mix bleach and ammonia', 'what happens when you mix bleach and ammonia'],
    ],
  },
  'deeper explain': {
    told: [
      'okay go a level deeper', 'can you explain that a little more in detail', 'I want the long version', 'break this down for me please', 'give me the full explanation',
      'tell me more details about that', 'can you dig into that more', 'I would like more detail on that', 'elaborate', 'okay explain that better',
    ],
  },
  'see diagram': {
    told: [
      'could that be a diagram', 'throw that in a flowchart for me', 'make a diagram out of that', 'diagram please', 'could you map that out for me',
    ],
    money: [
      'can you chart that out', 'turn those numbers into a graph', 'show me a graph of that',
    ],
    '': [
      ['I need a diagram of the human heart', 'the human heart'], ['make a flowchart showing how to reset a password', 'how to reset a password'],
      ['draw a diagram of the solar system', 'the solar system'], ['make me a timeline of the space race', 'the space race'],
    ],
  },
  'see holo': {
    told: [
      'do that in 3D', 'can you make it three dimensional', 'show me a 3D view of it', 'let me look at it in three dimensions', 'hologram please',
    ],
    tower: [
      'let me see that as a hologram', 'pull it up in 3D', 'bring that up as a hologram',
    ],
    picture: [
      'cool, now do a 3D one',
    ],
    refs: [
      'can I see one of those in 3D',
    ],
    '': [
      ['make me a hologram of a jellyfish', 'a jellyfish'], ['I\'d love a 3D model of the titanic', 'the titanic'], ['show me the moon in 3D', 'the moon'],
      ['can you put a floating skull over my desk', 'a floating skull'], ['what does a virus look like up close', 'a virus'], ['show me a human skeleton in 3D', 'a human skeleton'],
      ['spin up a hologram of the earth', 'the earth'], ['I want to look inside a volcano', 'a volcano'], ['give me a 3D T rex', 'a T rex'],
    ],
    diagram: [
      'can that be in 3D',
    ],
  },
  'build build': {
    '': [
      ['I\'m trying to build a bird feeder', 'a bird feeder'], ['help me make a wooden box for my tools', 'a wooden box for my tools'],
      ['how do you build a campfire bench', 'a campfire bench'], ['design a treehouse with me', 'a treehouse'], ['can you show me how to make a kite', 'a kite'],
      ['let us build a spaceship out of cardboard', 'a spaceship out of cardboard'], ['I need to build shelves for the garage', 'shelves for the garage'],
      ['could you come up with a design for a planter box', 'a planter box'], ['build me something like a mini greenhouse', 'a mini greenhouse'],
      ['how would I build a coffee table', 'a coffee table'], ['I am building a doghouse, help me out', 'a doghouse'], ['let\'s design a robot', 'a robot'],
      ['walk me through building a birdhouse', 'a birdhouse'], ['make me a plan for a workbench', 'a workbench'], ['I feel like building a model bridge', 'a model bridge'],
      ['build a castle for me', 'a castle'], ['we want to put together a loft bed', 'a loft bed'], ['show me how to put together a bookcase', 'a bookcase'],
    ],
  },
  'see picture': {
    tower: [
      'what would it look like made of ice', 'what if it was pink, show me',
    ],
    picture: [
      'how would that look with snow',
    ],
    '': [
      ['what would a house on stilts in the ocean look like', 'a house on stilts in the ocean'], ['draw up a picture of a wizard cat', 'a wizard cat'],
      ['I want to see a penguin wearing a suit', 'a penguin wearing a suit'], ['mock up a sign for my coffee shop', 'a sign for my coffee shop'],
      ['picture of a fox reading a newspaper, make one', 'a fox reading a newspaper'], ['how would my bathroom look with black tiles', 'my bathroom with black tiles'],
      ['paint me a sunset over the mountains', 'a sunset over the mountains'], ['show me a dragon drinking tea', 'a dragon drinking tea'],
      ['can you visualize a city in the clouds', 'a city in the clouds'], ['make a picture of a lonely lighthouse', 'a lonely lighthouse'],
      ['what would a cat with wings look like', 'a cat with wings'],
    ],
    refs: [
      'paint one of those for me',
    ],
  },
  'see refs': {
    tower: [
      'show me what it looks like', 'do you have a photo of that', 'pictures please', 'got any pictures of it', 'I want to see the real thing', 'let me see some photos',
    ],
    '': [
      ['I want to see what a ragdoll cat looks like', 'a ragdoll cat'], ['show me some mid century modern living rooms', 'mid century modern living rooms'],
      ['find me pictures of blue butterflies', 'blue butterflies'], ['I need inspiration for my balcony', 'my balcony'], ['what does kintsugi look like', 'kintsugi'],
      ['get me some photo references of old men laughing', 'old men laughing'], ['show me a picture of a quokka', 'a quokka'], ['what do capybaras look like', 'capybaras'],
      ['I need some reference pictures of hands', 'hands'], ['show me tiny houses', 'tiny houses'], ['find some pictures of vintage cars for me', 'vintage cars'],
      ['what is a monstera, show me a photo', 'a monstera'], ['pull up some photos of the northern lights', 'the northern lights'], ['show me different kinds of roofs', 'roofs'],
    ],
  },
  'see sketch': {
    told: [
      'draw it on the board', 'can you just draw me that', 'maybe sketch it out for me', 'can I get a quick drawing of that', 'just doodle it',
    ],
    '': [
      ['sketch me a teapot', 'a teapot'], ['do a quick sketch of a bicycle', 'a bicycle'],
    ],
  },
  'see example': {
    told: [
      'can you show an example', 'like can you draw me an example of that', 'draw me an example please', 'an example would help, can you draw one',
    ],
    '': [
      ['draw an example of a Punnett square', 'a Punnett square'], ['show me a worked example of long division', 'long division'],
    ],
  },
};
const NOT = {
  '': [
    'draw the shades please', 'build me up buttercup', 'play build me up buttercup', 'build a case for my raise', 'build an email campaign', 'make me an omelette recipe',
    'make a new playlist', 'make my text bigger', 'design me a logo contest announcement email', 'show me how to change the font in Word', 'show me how to turn on dark mode',
    'show me the last email from Sam', 'show me my heart rate', 'can you show me the invoice', 'see if there is milk on my list', 'how do I look today', 'what does this button do',
    'picture day is Friday, remind me', 'move the photo to the left', 'who is the model in this ad', 'explain my charges', 'explain why my flight is late',
    'can you explain this email to Tom', 'put the plans for tomorrow on my calendar', 'what are the plans for tonight', 'instructions for the new employee, write them',
    'give me directions to the castle', 'how do I build credit', 'how to build self esteem', 'I want to build a business', 'help me build a study schedule',
    'chart a course to Hawaii', 'what is on the charts this week', 'paint my nails appointment at 4', 'visual studio keeps crashing', 'my vision is blurry', 'turn on live view',
    'open the camera', 'sketch is my favorite app, open it', 'circle back to this tomorrow', 'what time do the pictures start', 'image search is broken', 'reference number 4417',
    'can you look at my screen', 'does that look okay to you', 'what does it look like outside', 'what does my inbox look like', 'show yourself', 'show me around the settings',
    'draw a random number between 1 and 10', 'draw the line there', 'can you draw a conclusion from this report', 'build the solution in Visual Studio', 'the build failed again',
    'make me a sandwich shop list', 'make a list of things to build', 'make room on my disk', 'make a call to Dana', 'create a new folder', 'create a password',
    'design is due on Monday, remind me', 'show me the news', 'show me how much I spent', 'show me who called', 'show my desktop', 'can I see the calendar',
    'let me see the last message', 'I want to see a doctor', 'I want to see a movie tonight', 'what does this error mean', 'what does he look like he wants',
    'what does Friday look like', 'how does Tuesday look', 'how does that sound', 'explain the joke in the chat', 'explain it to my boss in an email',
    'can you explain the late fee to them', 'picture frames near me', 'picture quality is bad', 'image of the disk, back it up', 'model the budget for next year in Excel',
    'which model is my laptop', 'buy a 3D printer', 'print this in color', 'visual voicemail please', 'visualize success they said', 'I have a vision appointment', 'just imagine',
    'references available on request', 'add references to my paper', 'plot twist', 'tell me the plot of Inception', 'graph paper, add it to my list',
    'chart my weight, one eighty two',
  ],
  told: [
    'cool, thank you', 'and how much is that in euros', 'is there a cheaper one', 'when was that', 'in English please', 'as far as I know', 'put it on my calendar',
    'make it a reminder', 'show me my list', 'okay stop', 'no', 'save that', 'who told you that', 'as a reminder for tomorrow', 'okay got it', 'nice', 'how old is it',
    'what is the price', 'and in Germany', 'read it to me', 'send that to Sam', 'thanks that helps', 'translate that to Spanish', 'can you google it', 'that is a good example',
    'what an example',
  ],
  picture: [
    'use that one', 'close that', 'save it as a png', 'send that to Tom', 'make it bigger',
  ],
  holo: [
    'turn it around', 'put it on the other screen', 'spin it',
  ],
  board: [
    'go back one', 'say that again', 'stop there',
  ],
};

module.exports = { MEANT, NOT };
