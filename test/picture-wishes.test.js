'use strict';
// Which sentences start the design tool without a model being asked, and which are about what it has just made.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { wants, follows, brings } = require('../src/main/craft/picture/wishes');
const { sizeOf } = require('../src/main/craft/picture/sizes');
const { PROGRAMS } = require('../src/main/guides');

const YES = `
make a poster for my garage sale
uh can you make me a like a poster for my garage sale
Can you design a flyer for the school fair on Saturday, please?
create a logo for my bakery called Sunny Buns
i need a logo for a dog walking business
design me a birthday invitation for my daughter who turns six
whip up a flyer for our bake sale
put together a poster about recycling for my class
could you do me a youtube thumbnail for my video about sourdough
make a thumbnail for my minecraft video called ten tips
i need a business card for my plumbing company
make me business cards for Rosa Lane, florist, with a phone number
design an album cover for my band the night owls
create a book cover for my novel The Last Tide
i want a banner for my etsy shop
make an instagram post about our summer sale
make an instagram story saying we are closed on monday
create a certificate for the best speller in class four
make a certificate of achievement for our swimming club
design a menu for my little cafe
make a cocktail menu for our wedding
i need labels for my jam jars
design a label for my homemade honey
make stickers for my laptop business that say handle with care
make a sticker that says fragile
create a desktop wallpaper with the quote stay curious
make me a minimal phone wallpaper with my initials
make an infographic about bees for instagram
make a leaflet for the church fete
i would like an invitation for a garden party in june
we need a poster for the football club's quiz night
hey bob make me a flyer for my babysitting service
okay so um i need a poster for the charity run
bob can you please make a nice colourful poster for the kindergarten summer party
create an A3 poster for the jazz night at the Blue Note
make three versions of a logo for a coffee shop called Bean There
give me two options for a poster about a jazz night
show nothing fancy just make a flyer for a lost cat|no
make a flyer for a lost cat named Milo
make a missing dog poster
make a garage sale flyer
make a lost cat flyer with a phone number on it
can you make a wedding invitation for anna and tom
please design for me a poster for concert|no
please design me a poster for concert of my choir
i want that you make a poster for my shop opening|no
i need you to make a poster for my shop opening
i'd like you to create a banner for our youtube channel
make a facebook cover for my photography page
make a linkedin banner for a software engineer
i need an app icon for my to do list app
design a favicon for my website
make a podcast cover for a show about old ships
make a poster that says keep calm and carry on
make a sign for the bathroom door that says out of order
make a yard sale sign for sunday
make a welcome sign for the wedding
create a gift voucher for a massage
design a postcard for our holiday home
make a product picture for my etsy shop
help me make a poster for a science fair about volcanoes
let's design a logo for our robotics team
come up with a logo for my gardening firm
knock up a flyer for the pub quiz
throw together a quick flyer for tonight's open mic
draft a poster for the blood drive
design the poster for the school play
create our christmas party invitation
make a poster for this saturday's flea market
generate a logo for a gym called Iron House
make raffle tickets for the village fete
make a quote card for instagram with a line about courage
make a pinterest pin about easy pasta
make place cards for the wedding with eight names
i could use a flyer for my piano lessons
make a poster for my photoshop workshop
Make a poster that says "Stop and send me a letter"
make a flyer and it should say free coffee
can you make a restaurant menu with pizza and pasta
make a story for instagram about cats
create a banner image for my blog about tea
make a price list for my hair salon
make a book fair poster in blue and yellow
make a poster for the bar with a drink on it to hang up
`.trim().split('\n');

const NO = `
find a photo of a lighthouse
take a screenshot
draw a circle on the screen
make a poster in Canva
create a logo in Photoshop
design a flyer in Word
make a banner in figma for my shop
make a poster with paint
make a poster for the fair using powerpoint
print the poster
open the flyer
send the flyer to Anna
where is my logo
what makes a good poster
how do i make a poster
how can i design a logo for my bakery
write a text for the poster
write a slogan for my flyer
make a slide deck about volcanoes
make a 3D logo in Blender
make a 3d logo for my company
make a video thumbnail bigger on my screen
put my logo on the slide
generate a photo of a cat
draw a cat
make a picture of a sunset
make a drawing of a poster
make a website banner blocker
create a logo folder
make a folder for the posters
make a poster and send it to Anna
make a flyer for the fair and write an email to the parents
make a flyer for the party and a playlist
create a logo for my shop and a website
make a poster then print it
don't make a poster
do not make a flyer for the party yet
you don't need to make a poster
never make a logo without asking
make a poster
make me a logo
i need a flyer
can you make a nice poster for me please
make a poster of a tiger
make a sticker of an avocado
make a cat sticker
make a wallpaper of a mountain lake
make a mock-up of a poster for a jazz night
mock up a poster for a jazz night
make a poster in this style
make a logo like this one
make a poster from this text
turn this into a poster
make the poster bigger
make my logo bigger
make the banner blue
make my logo transparent
make a list of poster ideas
make a poster template for the club
create a label for invoices in gmail
create a label for my work emails
create a menu for the week
make a dinner menu for tonight
create an ssl certificate for my server
make a sign up form for the club
i need to sign a contract
make a cookie banner for my website
make an infographic about bees
write an instagram post about my bakery
make a linkedin post about my new job
make a post on instagram
download the instagram story
buy a poster for my room
show me posters of paris
how much does a flyer cost
is the poster ready
did you make the poster for the fair
i made a poster for the fair
i like the poster for the concert
remind me to make a poster for the fair
set a reminder to design the logo
delete the poster
save the logo as pdf
translate the flyer into french
move the logo to the top
who designed the logo for nike
what is a banner ad
make a bookmark for this page
make a birthday card for my mum
make a poster presentation about bees
create a sticker pack folder
make a business plan for a poster shop
make a logo with my photo
make the background of the poster blue
make a poster for
make a calendar event for the poster meeting
create a ticket for the logo bug
make a poster of the water cycle
let me see the flyer
close the banner
make a logo quiz for my class
make a poster and hang it in the hall
could you make a shorter flyer
make a calendar invite for monday
create a teams invite for the call
make an invite for lunch with sam tomorrow
do i need a poster for the exam
make a gif sticker for whatsapp
make the flyer for the bake sale shorter
make a poster that i made last week again
create a sign up sheet
make a label maker app
create a shortcut icon on the desktop
make a website for my poster shop
`.trim().split('\n');

test('a plain wish for a design is taken', () => {
  const [yes, not] = [YES.filter((t) => !t.endsWith('|no')), YES.filter((t) => t.endsWith('|no')).map((t) => t.slice(0, -3))];
  assert.ok(yes.length >= 60);
  assert.deepEqual(yes.filter((t) => !wants(t)), []);
  assert.deepEqual(not.filter((t) => wants(t)), [], 'what is not plainly said is left to the model');
});

test('whatever else has a poster or a logo in it is not', () => {
  assert.ok(NO.length >= 60);
  assert.deepEqual(NO.filter((t) => wants(t)), []);
  for (const t of ['', null, 'poster', '   ']) assert.equal(wants(t), false);
});

const MADE = { title: 'Garage sale poster', request: 'make a poster for my garage sale', options: { size: 'a3' }, source: '<h1>Garage Sale</h1><p>Saturday, May 3, 10 am</p><p>12 Hill Road</p><p>555 0100</p>' };
const THEN = `
bigger title
make the title bigger
make the title a bit bigger
can you make the title bigger please
in blue
in dark green
make it blue
square for Instagram
a version for A3
a square version
also as a story
now as an instagram story
darker background
make the background darker
swap the date to june 5
change the date to june 5
less text
more space around the title
another font
use another font
more playful
make it more playful
a bit more modern
remove the phone number
take out the address
move the logo to the top
move the title a bit lower
add a qr code
add our logo in the corner
put the date under the title
change saturday to sunday
replace hill road with park lane
the title should be red
the text is too small
it should say huge garage sale
give it a gold border
make it landscape
make the letters white and bolder
use warmer colours
make another version in green
without the photo
use blue instead
the logo on the left
with a red border
in german
try a different font
make it a4
`.trim().split('\n');
const ELSE = `
make my window bigger
turn the volume up
make it louder
move the file
put it on my desktop
change the wallpaper
make a new folder
take a screenshot
give me the weather
turn it off
turn on the lights
make a presentation about bees
give me the time
give me the address of the hotel
take the phone number down for me
add milk to the shopping list
add a reminder for june 5
change the date of the meeting to june 5
put the date in my calendar
move the picture to my documents
make the text on the screen bigger
make the font bigger in word
add a title to the slide
try again later
use the other headphones
in five minutes
in 10 minutes wake me up
change my password
the weather is nice
make it so
make me a coffee
now play some music
remove the last row
make it bigger and send it to anna
scale the image in photoshop
what font is that
another song
make the picture on my phone brighter
take a break
make this shorter
make it more formal
make this photo smaller
turn this text into a table
turn on the subtitles
it is busy
it should be sunny tomorrow
put word left and chrome right
use edge
make your text bigger
change my time zone
change the date in this pdf to the 4th of may
add the date to the letter
remove my phone number from the email
remove duplicate lines from this text
use my details to fill out this form
make the icons bigger
make space
add a line break
make a text for anna
make a picture of a dog
change my address on amazon
make the image a pdf
add anna to the contacts
set a timer
delete the last sentence
add a picture of the eiffel tower to my essay
make the lights blue
more coffee
move it to the other screen
`.trim().split('\n');

test('a change to what was just made is taken, and nothing else', () => {
  assert.ok(THEN.length >= 25 && ELSE.length >= 25);
  assert.deepEqual(THEN.filter((t) => !follows(t, MADE)), []);
  assert.deepEqual(ELSE.filter((t) => follows(t, MADE)), []);
  assert.equal(follows('make the title bigger', null), false);
  assert.equal(follows('make the wallpaper darker', { ...MADE, title: 'Quote wallpaper' }), true);
});

test('the part that hears it lets all of these through', () => {
  const [, source] = /^const ON = \/(.+)\/i;/m.exec(fs.readFileSync(path.join(__dirname, '../src/main/parts/craft.js'), 'utf8'));
  const on = new RegExp(source, 'i');
  assert.deepEqual(THEN.filter((t) => !on.test(t)), []);
  for (const t of ['in 10 minutes', 'in five minutes', 'in an hour', 'a cup of tea', 'what is that']) assert.ok(!on.test(t), t);
});

test('size, paper and number are read from the wish', () => {
  const said = {
    'an A3 poster for the fair': ['a3', true, 1], 'a poster for the fair': ['', true, 1], 'an a3 landscape poster for the fair': ['a3 landscape', true, 1], 'an instagram story about the sale': ['story', false, 1], 'an instagram post about the sale': ['portrait', false, 1],
    'a square post for instagram': ['square', false, 1], 'business cards for my firm': ['card', true, 1], 'a business card for my american firm': ['uscard', true, 1], 'three versions of a logo for a cafe': ['logo', false, 3], 'two options for a flyer': ['a5', true, 2], 'a few ideas for a logo': ['logo', false, 3],
    'six versions of a poster': ['', true, 4], 'a youtube thumbnail about bread': ['thumbnail', false, 1], 'a banner for my youtube channel': ['channel', false, 1], 'a book cover for my novel': ['book', false, 1], 'a poster 1200 by 800': ['1200x800', false, 1], 'a poster 210 x 297 mm': ['210x297mm', true, 1],
    'a flyer with our logo': ['a5', true, 1], 'a poster with my logo': ['', true, 1], 'a poster for my storytelling night': ['', true, 1], 'a phone wallpaper with a quote': ['phone', false, 1], 'an album cover': ['cover', false, 1], 'a flyer for two people': ['a5', true, 1],
  };
  for (const [text, [size, print, count]] of Object.entries(said)) {
    assert.deepEqual(brings(text), { size, print, count }, text);
    if (size) assert.ok(sizeOf(size), size);
  }
});

test('what the guides propose for other programs is not taken', () => {
  for (const p of PROGRAMS) for (const idea of p.ideas || []) assert.equal(wants(idea), false, idea);
});
