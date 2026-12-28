'use strict';
// Three more sets of sentences for visual/wish.js, in the form of corpus/visual.js. Each was written without a look at the rules
// and counted once before anything was mended for it: 45 of 72, 49 of 65 and 58 of 65 were understood then; 4, 4 and 2 were pulled in.
const MEANT = {
  'see explain': {
    told: [
      'honestly I think I need a picture to understand this', 'could you maybe show me that with some kind of animation', 'my brain needs pictures', 'can you make me see it',
      'okay but what does that actually look like when it happens', 'show me that visually please bob', 'hang on, show me that', 'can I get that in a more visual way',
      'I am having a hard time following, any chance of a visual', 'can you make that visual for me', 'could we see that instead of hearing it', 'yeah show me',
      'can you show it to me with pictures', 'I want to see that in action', 'turn that into a little animation', 'would you mind showing me', 'I still do not get it, show me',
      'okay now show me what that means', 'can you turn that into something I can look at', 'words are not helping, draw me something', 'visualize that for me',
      'I need to picture this somehow', 'any way to see that', 'would love to see how that works', 'show me instead of telling me',
    ],
    '': [
      ['can you show me how a sewing machine works', 'how a sewing machine works'], ['I wish I could see how an elevator works', 'how an elevator works'],
      ['give me the visual version of how credit scores work', 'how credit scores work'], ['walk me through how a camera works with pictures', 'how a camera works'],
      ['whats happening inside a microwave, show me', 'what happens inside a microwave'], ['make a little animation that shows how gears work', 'how gears work'],
      ['help me understand visually how batteries store energy', 'how batteries store energy'], ['I never understood how tides work, show me', 'how tides work'],
      ['I want to visualize how a black hole bends light', 'how a black hole bends light'], ['can you animate how a zipper works', 'how a zipper works'],
      ['use pictures to explain how vaccines work', 'how vaccines work'], ['show me what happens when you mix bleach and ammonia', 'what happens when you mix bleach and ammonia'],
      ['show me how a lock works', 'how a lock works'], ['help me picture how the heart pumps blood', 'how the heart pumps blood'], ['animate how rain forms', 'how rain forms'],
      ['show me why the moon has phases', 'why the moon has phases'], ['can you visually explain how a transistor works', 'how a transistor works'],
      ['I would like to see how a jet engine works', 'how a jet engine works'],
    ],
  },
  'deeper explain': {
    told: [
      'okay go a level deeper', 'can you explain that a little more in detail', 'I want the long version', 'break this down for me please', 'give me the full explanation',
      'tell me more details about that', 'can you dig into that more', 'I would like more detail on that', 'elaborate', 'okay explain that better', 'go into more detail please',
      'explain it more thoroughly', 'can you expand on that', 'break it down step by step',
    ],
  },
  'see diagram': {
    told: [
      'could that be a diagram', 'throw that in a flowchart for me', 'make a diagram out of that', 'diagram please', 'could you map that out for me', 'give me a flowchart of that',
      'sketch me a diagram of it',
    ],
    money: [
      'can you chart that out', 'turn those numbers into a graph', 'show me a graph of that', 'plot that', 'can you graph those numbers for me',
    ],
    '': [
      ['I need a diagram of the human heart', 'the human heart'], ['make a flowchart showing how to reset a password', 'how to reset a password'],
      ['draw a diagram of the solar system', 'the solar system'], ['make me a timeline of the space race', 'the space race'],
      ['make a mind map about climate change', 'climate change'], ['draw me a flowchart for making coffee', 'making coffee'],
    ],
  },
  'see holo': {
    told: [
      'do that in 3D', 'can you make it three dimensional', 'show me a 3D view of it', 'let me look at it in three dimensions', 'hologram please', 'put that in 3D for me',
      'can I see this as a 3D model',
    ],
    tower: [
      'let me see that as a hologram', 'pull it up in 3D', 'bring that up as a hologram', 'give me a hologram of that',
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
      ['show me a DNA helix in 3D', 'a DNA helix'], ['create a hologram of a dinosaur', 'a dinosaur'], ['let me see the solar system in 3D', 'the solar system'],
      ['project a car engine over my desk', 'a car engine'],
    ],
    diagram: [
      'can that be in 3D',
    ],
    board: [
      '3D please', 'how about a hologram',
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
      ['I wanna build a go kart', 'a go kart'], ['build me a treehouse', 'a treehouse'], ['help me design a chicken coop', 'a chicken coop'],
      ['how can I build a simple desk', 'a simple desk'], ['give me instructions for building a picnic table', 'a picnic table'],
      ['let\'s make a cardboard castle', 'a cardboard castle'], ['can you help me build a lego spaceship', 'a lego spaceship'],
      ['I am thinking about building a pergola', 'a pergola'],
    ],
  },
  'see picture': {
    tower: [
      'what would it look like made of ice', 'what if it was pink, show me', 'what would it look like at sunset',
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
      ['what would a cat with wings look like', 'a cat with wings'], ['draw a cat astronaut', 'a cat astronaut'], ['make me a picture of a beach at night', 'a beach at night'],
      ['what would a purple elephant look like', 'a purple elephant'], ['show me a robot playing chess', 'a robot playing chess'], ['mock up a birthday card', 'a birthday card'],
    ],
    refs: [
      'paint one of those for me',
    ],
    holo: [
      'paint it instead',
    ],
  },
  'see refs': {
    tower: [
      'show me what it looks like', 'do you have a photo of that', 'pictures please', 'got any pictures of it', 'I want to see the real thing', 'let me see some photos',
      'show me photos of it', 'what does it look like in real life',
    ],
    '': [
      ['I want to see what a ragdoll cat looks like', 'a ragdoll cat'], ['show me some mid century modern living rooms', 'mid century modern living rooms'],
      ['find me pictures of blue butterflies', 'blue butterflies'], ['I need inspiration for my balcony', 'my balcony'], ['what does kintsugi look like', 'kintsugi'],
      ['get me some photo references of old men laughing', 'old men laughing'], ['show me a picture of a quokka', 'a quokka'], ['what do capybaras look like', 'capybaras'],
      ['I need some reference pictures of hands', 'hands'], ['show me tiny houses', 'tiny houses'], ['find some pictures of vintage cars for me', 'vintage cars'],
      ['what is a monstera, show me a photo', 'a monstera'], ['pull up some photos of the northern lights', 'the northern lights'], ['show me different kinds of roofs', 'roofs'],
      ['what does a pangolin look like', 'a pangolin'], ['show me pictures of art deco buildings', 'art deco buildings'],
      ['I need references for a medieval village', 'a medieval village'], ['find me some inspiration for a tattoo', 'a tattoo'], ['can I see some photos of Iceland', 'Iceland'],
      ['get reference images for hands holding a cup', 'hands holding a cup'],
    ],
  },
  'see sketch': {
    told: [
      'draw it on the board', 'can you just draw me that', 'maybe sketch it out for me', 'can I get a quick drawing of that', 'just doodle it', 'sketch it',
      'a quick sketch would help',
    ],
    '': [
      ['sketch me a teapot', 'a teapot'], ['do a quick sketch of a bicycle', 'a bicycle'], ['doodle a dog for me', 'a dog'],
    ],
    picture: [
      'no, just a sketch',
    ],
  },
  'see example': {
    told: [
      'can you show an example', 'like can you draw me an example of that', 'draw me an example please', 'an example would help, can you draw one', 'show me an example of that',
      'could you draw me one example',
    ],
    '': [
      ['draw an example of a Punnett square', 'a Punnett square'], ['show me a worked example of long division', 'long division'],
      ['draw me an example of a flow chart', 'a flowchart'],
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
    'chart my weight, one eighty two', 'draw the winner from the list', 'build number please', 'run the build script', 'build a report on sales',
    'build me a spreadsheet for my budget', 'make a dentist appointment', 'make dinner plans with Alex', 'create an invoice for Dana', 'design meeting at three',
    'show me flights to Rome', 'show me my photos from June', 'show me the weather in Rome', 'show me how to print this', 'show me the settings', 'can I see my bank balance',
    'let me see your settings', 'I want to see the game tonight', 'looks like it is going to rain', 'does it look like I have time', 'what does the invoice look like',
    'what is this in the picture', 'send her the picture', 'put a picture in my document', 'explain this error to me', 'explain the rules of chess to my son in an email',
    'example dot com', 'open example dot com', 'for example Tuesday', 'the model of my car is a Civic', 'what model is the printer', 'my 3D printer is jammed',
    'visual design course near me', 'image a disk', 'imagine dragons playlist', 'play Pictures of You', 'sketch out some time for me tomorrow', 'graph the call with Tom at two',
    'reference check for the new hire', 'who drew Garfield', 'when was it built', 'plan my day', 'plan a trip to Rome', 'deeper sleep tips',
  ],
  told: [
    'cool, thank you', 'and how much is that in euros', 'is there a cheaper one', 'when was that', 'in English please', 'as far as I know', 'put it on my calendar',
    'make it a reminder', 'show me my list', 'okay stop', 'no', 'save that', 'who told you that', 'as a reminder for tomorrow', 'okay got it', 'nice', 'how old is it',
    'what is the price', 'and in Germany', 'read it to me', 'send that to Sam', 'thanks that helps', 'translate that to Spanish', 'can you google it', 'that is a good example',
    'what an example', 'what about in winter', 'is that expensive', 'why', 'never mind', 'can you repeat that', 'that looks good', 'looks good to me', 'sounds good',
    'add that to my notes', 'you are wrong', 'pretty cool',
  ],
  picture: [
    'use that one', 'close that', 'save it as a png', 'send that to Tom', 'make it bigger', 'the other one',
  ],
  holo: [
    'turn it around', 'put it on the other screen', 'spin it', 'turn it to the left',
  ],
  board: [
    'go back one', 'say that again', 'stop there',
  ],
  refs: [
    'the second one', 'more like this',
  ],
};

module.exports = { MEANT, NOT };
