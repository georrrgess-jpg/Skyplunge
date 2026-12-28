'use strict';
// What the scene maker has to know about each thing it can place: how tall it
// is in life (metres), how large it looks best alone (percent of the height),
// how high and wide its drawing really comes for that size, and where it lives.
const TABLE = `
raccoon 0.45 44 1.06 1.04 forest | redpanda 0.45 44 1 1.04 forest | leopard 0.8 48 0.95 0.86 desert | polarbear 1.6 54 0.95 0.6 snow | hamster 0.09 34 0.95 0.66 hills | otter 0.5 42 0.9 0.86 lake | skunk 0.35 40 0.95 1.04 forest
deer 1.5 58 1.15 1.06 forest | reindeer 1.6 58 1.19 1.2 snow | moose 2.2 62 1.23 1.24 forest | giraffe 5 76 1.01 0.92 desert | zebra 1.5 56 1 1.12 desert | donkey 1.3 54 0.95 1.1 hills | goat 0.9 50 0.95 1.02 mountains | sheep 0.9 58 0.7 1 hills | camel 2.1 60 0.88 1.18 desert | llama 1.7 60 0.98 0.82 mountains | bull 1.6 58 0.9 1.12 hills | hippo 1.5 58 0.7 1.38 lake | rhino 1.7 60 0.74 1.42 desert | boar 0.8 54 0.68 1.22 forest
flamingo 1.3 60 1 0.62 lake | swan 0.9 44 0.88 1.12 lake | eagle 0.9 48 1.15 1.9 mountains | parrot 0.4 60 0.92 0.72 forest | peacock 1.1 58 1.02 1.64 meadow | chicken 0.4 44 0.92 0.8 hills | rooster 0.45 46 0.92 1.14 hills
shark 1.4 46 0.98 1.76 reef | dolphin 1 44 0.98 1.6 reef | seahorse 0.12 58 1 0.6 reef | jellyfish 0.4 56 1 0.72 reef | starfish 0.15 40 0.98 1 beach | seal 0.8 52 0.72 1.36 snow | snake 0.4 46 0.88 1.06 desert | crocodile 0.6 60 0.4 1.84 lake
kangaroo 1.5 58 1.04 1.28 desert | squirrel 0.22 46 0.97 0.96 forest | hedgehog 0.15 44 0.68 1.18 forest | sloth 0.6 60 1.03 1.4 forest | dragon 4 64 1.04 1.82 mountains | ladybug 0.05 44 0.64 1.04 meadow | dragonfly 0.07 46 0.96 1.08 meadow | caterpillar 0.05 44 0.64 1.28 meadow
airplane 12 44 0.87 1.76 hills | helicopter 4 44 0.86 1.74 hills | bus 3 44 0.66 1.46 city | truck 3.4 46 0.72 1.48 city | tractor 2.7 46 0.93 1.18 hills | motorcycle 1.1 44 0.74 1.24 city | submarine 6 44 0.97 1.92 reef | ufo 5 40 0.84 1.24 hills
church 14 54 1.3 1.08 hills | skyscraper 90 68 1.26 0.52 city | barn 8 52 0.94 1.12 hills | pyramid 60 56 0.92 1.76 desert | eiffeltower 300 72 1.26 0.72 hills | igloo 2 60 0.54 1 snow | volcano 900 56 1.5 1.76 hills | waterfall 30 74 1.03 1.64 forest
icecream 0.2 68 1.07 0.52 still | burger 0.12 58 0.78 1 still | donut 0.1 62 0.92 0.92 still | cupcake 0.1 62 1.02 0.64 still | banana 0.15 60 0.72 1 still | strawberry 0.05 60 1.02 0.74 still | watermelon 0.2 64 0.5 1.16 still | cherries 0.05 58 0.98 1.12 still
teapot 0.2 58 0.92 1.3 still | lamp 0.5 66 0.98 0.68 still | clock 0.25 62 0.94 0.92 still | camera 0.1 62 0.72 0.96 still | piano 1.2 66 0.86 1.2 still | drum 0.4 60 0.98 0.88 still | ball 0.22 50 0.91 0.9 hills | trophy 0.35 66 1.01 0.86 still | chest 0.6 60 0.81 1 beach | sword 1 68 1.05 0.9 still | key 0.07 60 0.8 1.12 still | candle 0.25 66 1.04 0.52 still
kite 0.8 34 1 0.6 hills | chair 1 62 1 0.6 still | sofa 0.9 58 0.68 1.52 still | table 0.75 58 0.72 1.32 still | laptop 0.25 64 0.68 1.2 still | phone 0.15 68 1 0.5 still | tv 0.8 62 0.9 1.24 still | hourglass 0.25 66 0.98 0.56 still | diamond 0.03 56 0.92 0.96 still | anchor 1.2 62 1 1.12 still | skull 0.2 60 0.98 0.76 still | leaf 0.12 64 1.1 0.86 still | feather 0.2 64 1.09 0.78 still
king 1.75 60 1.08 0.44 hills | queen 1.7 60 1.08 0.54 hills | princess 1.65 58 1.02 0.54 meadow | wizard 1.75 58 1.31 0.52 hills | witch 1.7 58 1.22 0.64 forest | pirate 1.75 58 1.04 0.58 beach | knight 1.8 58 1.13 0.52 hills | astronaut 1.9 58 1.02 0.66 moon | mermaid 1.5 54 0.98 1.08 reef | santa 1.75 58 1.09 0.5 snow | partyballoon 0.4 60 1 0.46 hills | footballer 1.8 60 1 0.72 hills
window 1.5 62 1.05 1.24 still | panes 1 56 1 1.16 still | picture 0.7 60 1 0.74 still | mirrorglass 0.9 60 1 0.92 still | floorlamp 1.6 74 1 0.44 still | pendant 0.8 60 1 0.7 still | plant 0.8 72 1.02 0.86 still | bookcase 2 76 1.05 0.7 still | armchair 0.95 62 0.94 0.94 still
coffeetable 0.45 50 0.8 1.54 still | bed 1.1 56 1 1.66 still | nightstand 0.6 58 1 0.82 still | fridge 1.8 74 1 0.52 still | counter 2.1 54 1.15 2.36 still | bathtub 0.6 50 1.12 1.94 still | basin 0.9 60 1.14 1.02 still | fireplace 1.2 60 1 1.3 still
seaturtle 0.6 50 1.14 1.74 reef | stonebridge 8 56 0.82 3.2 river | train 4 41 1.2 3.24 hills | book 0.22 60 0.78 1.56 still`;

const KIND = Object.fromEntries(TABLE.trim().split(/[|\n]/).map((row) => {
  const [name, metres, size, high, wide, home] = row.trim().split(' ');
  return [name, { metres: +metres, size: +size, high: +high, wide: +wide, home }];
}));
const column = (key) => Object.fromEntries(Object.entries(KIND).map(([k, v]) => [k, v[key]]));

/** Other words for the same things. */
const WORDS = {
  plane: 'airplane', aeroplane: 'airplane', jet: 'airplane', aircraft: 'airplane', chopper: 'helicopter', lorry: 'truck', motorbike: 'motorcycle', spacecraft: 'ufo', flyingsaucer: 'ufo', saucer: 'ufo', schoolbus: 'bus',
  tower: 'skyscraper', highrise: 'skyscraper', chapel: 'church', farmhouse: 'barn',
  hamburger: 'burger', cheeseburger: 'burger', doughnut: 'donut', muffin: 'cupcake', icecreamcone: 'icecream', kettle: 'teapot', alarmclock: 'clock', soccerball: 'ball', football: 'ball', treasurechest: 'chest', treasure: 'chest', treasurebox: 'chest', couch: 'sofa', settee: 'sofa', houseplant: 'plant', pottedplant: 'plant', bookshelf: 'bookcase', shelf: 'bookcase', refrigerator: 'fridge', bath: 'bathtub', tub: 'bathtub', washbasin: 'basin', chandelier: 'pendant', hearth: 'fireplace', desk: 'table', computer: 'laptop', tablelamp: 'lamp', desklamp: 'lamp', smartphone: 'phone', television: 'tv', gem: 'diamond', jewel: 'diamond', drums: 'drum',
  stag: 'deer', doe: 'deer', fawn: 'deer', elk: 'moose', lamb: 'sheep', ram: 'sheep', ewe: 'sheep', alpaca: 'llama', hippopotamus: 'hippo', rhinoceros: 'rhino', ox: 'bull', jaguar: 'leopard', cheetah: 'leopard', hen: 'chicken', cockerel: 'rooster', hawk: 'eagle', falcon: 'eagle', macaw: 'parrot', sealion: 'seal', cobra: 'snake', serpent: 'snake', python: 'snake', alligator: 'crocodile', croc: 'crocodile', gator: 'crocodile', chipmunk: 'squirrel', guineapig: 'hamster', gerbil: 'hamster', ladybird: 'ladybug', wyvern: 'dragon',
  footballplayer: 'footballer', soccerplayer: 'footballer', goalkeeper: 'footballer', striker: 'footballer', spaceman: 'astronaut', cosmonaut: 'astronaut', santaclaus: 'santa', fatherchristmas: 'santa', sorcerer: 'wizard', warlock: 'wizard', merlin: 'wizard', emperor: 'king', empress: 'queen', kingpenguin: 'penguin', emperorpenguin: 'penguin', queenbee: 'bee',
};
/** Those who wear a costume: people all the same, with skin, hair and a name of their own. */
const ROLES = new Set(['king', 'queen', 'princess', 'wizard', 'witch', 'pirate', 'knight', 'astronaut', 'mermaid', 'santa', 'footballer']);
const of = (...homes) => Object.keys(KIND).filter((k) => homes.includes(KIND[k].home));

/** Coats and colours in which these come, so that two of them need not look the same. */
const COATS = {
  cat: ['#f2a154', '#8d8f9b', '#3f3a45', '#f3e3c8', '#b98a63'], dog: ['#d29a5e', '#8a5a3a', '#f1dfc0', '#5a4a48', '#c98146'], fox: ['#ee7f3a', '#dd6a2c', '#f0924a'], horse: ['#9b5f3a', '#6b4230', '#d9b48a', '#5a4a4a', '#c98a52'], rabbit: ['#cbb7a5', '#f4efe8', '#9a8574', '#8f929c'], bear: ['#9a6741', '#7a4e34', '#b0794c'], wolf: ['#7f8797', '#9a948c', '#5f6472'], owl: ['#a87c54', '#8a6a58', '#c9a27a'],
  butterfly: ['#f58634', '#3f7fdc', '#8655c7', '#f0b429', '#e8718d'], fish: ['#f58634', '#3fa7d6', '#f0b429', '#e8718d', '#7a63d0'], bird: ['#3f7fdc', '#e5605a', '#f0b429', '#4fa38b'], parrot: ['#e5484d', '#35a35b', '#2f8fd4'], dragon: ['#4f9e6b', '#c2473f', '#5a6fc4', '#7d58a8', '#3f9a9a'], squirrel: ['#c56b35', '#8f6a58', '#8a8a94'], deer: ['#b97a4a', '#a4673c', '#c98f5c'], seahorse: ['#f0a04b', '#e8718d', '#f0c23c'], jellyfish: ['#c98bea', '#f28fb8', '#6fb4ee'],
  car: ['#e5484d', '#3f7fdc', '#f0b429', '#3fa38b', '#f1ede6'], boat: ['#e5484d', '#3f7fdc', '#2f6f63', '#f0b429'], balloon: ['#e5484d', '#f0b429', '#3f7fdc', '#8655c7'], house: ['#fbf1dc', '#f2d2b0', '#cfe0e6', '#f1c7b8'], kite: ['#e5484d', '#8655c7', '#23a094'], rose: ['#d8344a', '#f08aa8', '#fdf0e0', '#f0b45a'], tulip: ['#e8445a', '#f7a928', '#b46ad0', '#f48fb1'], motorcycle: ['#c9343f', '#2f5fa8', '#2f6f63'], tractor: ['#4b9b4f', '#c9403c', '#3f7fdc'], icecream: ['#f6a5bf', '#a8e0c8', '#fbe39a'], cupcake: ['#f6a5bf', '#c9b0ee', '#a8e0c8'], donut: ['#f28fb1', '#8a5236', '#a8d8f0'],
};

module.exports = { KIND, column, WORDS, ROLES, COATS, of };
