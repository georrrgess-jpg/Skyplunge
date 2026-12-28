'use strict';
// More sentences like those of visual.js, written on the same day before the first rule of src/main/visual/, and not looked
// at while the rules were made. The number of the first look stands in visual-bench.js; since then they only guard what works.
const MEANT = {
  'see explain': {
    told: [
      'I can\'t wrap my head around it, show me', 'mind showing me that?', 'could you visualize that', 'a visual would be great', 'I\'d understand it better if I could see it', 'words aren\'t doing it for me, show me', 'can you give me a visual of that', 'make it visual',
    ],
    '': [
      ['show me how a clutch works', 'how a clutch works'], ['help me see how DNA copies itself', 'how DNA copies itself'], ['can you visually explain the greenhouse effect', 'the greenhouse effect'], ['I can\'t picture how a sewing machine makes a stitch', 'how a sewing machine makes a stitch'],
      ['could you please show me how earthquakes happen', 'how earthquakes happen'], ['explain supply and demand with a picture', 'supply and demand'],
    ],
  },
  'deeper explain': { told: ['go into more detail', 'I want more detail on that', 'get deeper into it', 'could you explain it a bit more in depth', 'elaborate please', 'walk me through that slowly'] },
  'simpler explain': { told: ['too complicated', 'say that in simple words'] },
  'see diagram': {
    told: ['make that a diagram', 'draw a diagram of that'], money: ['plot that for me', 'can I see that as a bar chart'],
    '': [['draw a mind map of my thesis', 'my thesis'], ['timeline of the Roman empire please', 'the Roman empire'], ['make a flow chart for returning a package', 'returning a package']],
  },
  'see holo': {
    told: ['three D please'], picture: ['now in 3D', 'can we get a hologram of this'], board: ['switch to 3D', 'show me the 3D version'],
    '': [['show me a 3D model of a submarine', 'a submarine'], ['can you make a hologram of a skull', 'a skull'], ['I want a 3D whale over my desk', 'a whale'], ['let me see a volcano in 3D', 'a volcano']],
  },
  'build build': {
    '': [
      ['help me design a bunk bed', 'a bunk bed'], ['I want to make a wooden chess board', 'a wooden chess board'], ['how can I build a simple boat', 'a simple boat'], ['build me a windmill', 'a windmill'], ['let\'s design a tiny house together', 'a tiny house'],
      ['plans for a garden bench please', 'a garden bench'], ['how do you put together a wardrobe', 'a wardrobe'], ['I\'m going to build a skateboard ramp', 'a skateboard ramp'],
    ],
  },
  'see picture': {
    told: ['make that into a picture'], holo: ['a picture instead'], picture: ['what would it look like in winter'],
    '': [
      ['mock up a flyer for our yard sale', 'a flyer for our yard sale'], ['what would my car look like in matte black', 'my car in matte black'], ['show me what a robot chef would look like', 'a robot chef'], ['make an image of two owls on a branch', 'two owls on a branch'],
      ['what would our garden look like with a pond', 'our garden with a pond'],
    ],
  },
  'see refs': {
    tower: ['can I see a photo of it', 'show me what that looks like'], picture: ['actual photos please'],
    '': [
      ['show me pictures of golden retriever puppies', 'golden retriever puppies'], ['what does a narwhal look like', 'a narwhal'], ['I need some reference pictures of old trucks', 'old trucks'], ['photos of Scandinavian living rooms', 'Scandinavian living rooms'],
      ['ideas for a kids bedroom, show me pictures', 'a kids bedroom'], ['what do olive trees look like', 'olive trees'], ['find reference images for a knight in armor', 'a knight in armor'],
    ],
  },
  'see sketch': { told: ['just sketch it', 'draw me that'], refs: ['draw it instead'], '': [['quick doodle of a penguin please', 'a penguin']] },
  'see example': { told: ['draw me an example', 'show me a real example'], '': [['draw an example of a bar graph', 'a bar graph']] },
  'see marks': { '': [['circle the button I need', 'the button'], ['put an arrow on the screen pointing to the menu', 'the menu']] },
};

const NOT = {
  '': [
    'draw the blinds', 'draw up a will', 'who drew first blood', 'the match was a draw', 'draw a name out of the hat', 'build the solution in debug mode', 'build a mailing list', 'build a better credit score', 'the new build crashes', 'build some rapport with him',
    'make an appointment with the dentist', 'make a copy of this file', 'create a zoom meeting', 'design a survey about lunch', 'make me a coffee', 'picture perfect day today', 'delete the photos from yesterday', 'where are my pictures saved', 'share the photo album with Sam',
    'show me my unread messages', 'show me the traffic', 'show me restaurants nearby', 'let me see the document', 'explain to the landlord that the heater is broken', 'can you explain to me why you closed that', 'open the 3D builder app', 'which iPhone model is newest', 'what does my week look like',
    'does it look like rain tomorrow', 'looks like he\'s late', 'send him more details', 'the details are in the email', 'open the visual editor', 'update the reference list', 'example number three in the book is wrong', 'paint the town red', 'I need to buy paint and brushes', 'sketch comedy recommendations',
    'chart topping songs of 2020', 'mark this email as important', 'point me to the nearest pharmacy', 'circle K opening hours', 'see what Tom wrote', 'imagine that', 'what\'s the view count', 'can you see my screen', 'who designed the Sydney opera house', 'how long does it take to build muscle',
    'frame rate of this video', 'turn the display to landscape mode', 'photo printer is offline', 'show me how much I spent this month',
  ],
  told: ['great', 'no thanks', 'who invented it', 'what year was that', 'email that to me', 'okay next question', 'remind me about that tomorrow', 'in five minutes', 'as I said', 'look it up', 'no, Friday', 'put that on my list'],
  picture: ['delete it', 'share it', 'copy it', 'move it to the left'],
  holo: ['stop', 'put it away', 'slower'],
  board: ['back', 'close', 'print this'],
};

module.exports = { MEANT, NOT };
