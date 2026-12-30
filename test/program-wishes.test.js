'use strict';
// Which sentences ask for a small program, which don’t though they sound like it, and which go on with the one just made.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wants, follows } = require('../src/main/craft/program/wishes');

const YES = `programme a timer
Program a pomodoro timer for me
code a stopwatch with laps
code me a tic tac toe game
make a website for my bakery
Bob, make me a website about foxes
build a landing page for my dog walking business
create a simple web page with my CV
can you build me a small web app to split bills?
could you please make a snake game
make a snake game
build tetris clone
make me a tetris game with a dark look
create a breakout game with three levels
write a python script that renames my photos by date
write a powershell script to list big files
write a script that converts csv to json
make a script that sorts my downloads by type
I need a script that finds duplicate files
I want a website for my wedding
I'd like a web app where I can track my plants
I'd like you to build a website for our club
let's make a flappy bird game
let's build a small browser game
help me make a quiz game about planets
make a two-player pong game
create a memory card game for kids
make a maze game
write a small program that calculates my grades
write a program to check palindromes
make an app that tells me what to cook
build an app that lets me count my water glasses
create a tool that checks how strong a password is
code a unit converter
develop a kanban board
implement a priority queue in Python with tests
implement a roman numeral converter with tests
write a node script which finds dead links in a folder
write a javascript function that sorts by last name
write a python function that parses dates
write a python class for a bank account with tests
build a command line tool for counting words
create a one-page website for a yoga teacher
design a website for a photographer
design a landing page for an app
create an interactive web page that explains fractions
make a game where you catch falling apples
make a game with levels and a score
okay Bob, build me a retro space invaders game
please programme a calculator that shows its steps
quickly make a web page with a countdown to New Year
make a responsive website for my restaurant with a menu and opening hours
build a markdown previewer web app
generate a website for a small museum
create a typing game
put together a small website for the school fair
whip up a minesweeper game
prototype a habit tracker
code a digital clock in html
write an html page that shows a colour palette
make me a cool 2d platformer game with coins
create a hangman game in German
build a personal website with a blog page and a contact page`.split('\n');

const NO = `open VS Code
what does this error mean
website about foxes
find a website about foxes
find me a website that sells bakery boxes
open a website about snakes
go to the snake game website
how do I make a website?
how do you build an app
what is a python script
explain how to write a python script
show me how to code a timer
tell me a story about a snake game
set a timer for five minutes
make a timer for ten minutes
start a pomodoro timer
play a game
play snake with me
open the game I was playing
make a game plan for Monday
plan a game night
write a script for my YouTube video
write a script for a short film about foxes
write a script for the sales call
make a training program for a half marathon
make a workout program
write the program for the concert
create a programme for the wedding
make this website bigger
make the website full screen
make the app window smaller
create a website account for me
create an app password
write a review of this app
write a website description for Google
make a list of websites about foxes
make a poster for our website
make a logo for my app
write an essay about web apps
write a mail about the website
build a website in WordPress
make a website with Wix
make a website in Canva
make a game in Unity
make a game in Scratch
make a presentation about computer games
create a shortcut to the website
save a website as PDF
write a function in this file that adds two numbers
add a function to my project
write a python script in this notebook
fix the script
run the script
write a commit message
create a branch for the website
make a board game night invitation
program the thermostat
programme the coffee machine for seven
remind me to make a website
should I make a website or an app
make a 3d printed snake game box
write a story about a programmer
make a playlist for gaming
make a snake game and write an essay about snakes
build a website for my bakery and tidy my downloads
make an app folder on my desktop
make a model of a snake
write a formula that adds the column
create a widget with a timer`.split('\n');

test('sixty and more wishes for a small program', () => {
  assert.ok(YES.length >= 60);
  assert.deepEqual(YES.filter((t) => !wants(t)), []);
});
test('sixty and more that only sound like it', () => {
  assert.ok(NO.length >= 60);
  assert.deepEqual(NO.filter((t) => wants(t)), []);
});

const bakery = { title: 'Bakery', source: '=== index.html ===\n<h1>Crumb & Crust</h1><img alt="croissant"><p>Opening hours</p>' };
const GO_ON = `add a dark mode
make the player faster
make the ball slower
make it blue
make it bigger
make it look more modern
make the title bigger
make the croissant bigger
add a high score
add sound effects
add a second level
add a page with the opening hours
add tests
change the background to green
change the font
remove the footer
turn the buttons red
give the snake more food
make it work on my phone
use a bigger font
make the timer 45 minutes
replace the logo with a loaf
move the menu to the left
add an undo button`.split('\n');
const OTHER = `turn the music up
turn up the music please
make the screen brighter
turn on the light
switch to dark mode
pause the music
turn the page
go to the next page
close the page
dim the screen
open the menu
turn the sound off
add milk to my shopping list
add a meeting tomorrow at ten to my calendar
turn the volume up
turn on dark mode in Windows
make the window bigger
change my wallpaper
make a note
move this file to the desktop
give me the news
take a screenshot
make this slide prettier
put the kettle on my to-do list
turn off bluetooth
change your voice
make a snake game
use Chrome from now on
add a reminder for six
move the mouse left
make a list of capitals`.split('\n');
test('what goes on with it, and what is about something else', () => {
  assert.deepEqual(GO_ON.filter((t) => !follows(t, bakery)), []);
  assert.deepEqual(OTHER.filter((t) => follows(t, bakery)), []);
});
