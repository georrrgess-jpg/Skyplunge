'use strict';
// Which sentences start the film tool or the sound tool without a model being asked. They start work at once, so what is
// not sure has to stay out: the model on the screen can still call for the tool by itself.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { film, audio, followsFilm, followsAudio } = require('../src/main/craft/film/wishes');

const FILM = `cut my clips together
Bob, can you cut these clips together into one video?
make a highlight reel from the videos in my football folder
hey bob could you please make me a two minute film out of the holiday clips
put all the videos from the wedding folder together
edit my gopro footage into a short film
make a montage out of my surfing clips with music
turn my interview video into a reel
make a vertical version of beach day.mp4
make a 30 second short from my last vlog video
burn subtitles into my video
add subtitles to the video on my desktop
create an srt file for my lecture video
could you caption my video for instagram
caption this video
put some calm music under my video
trim the first ten seconds off holiday.mp4
cut the last minute off the video in my downloads
shorten my video to sixty seconds
remove the silences from my tutorial video
take the awkward pauses out of the talking head video I recorded
colour grade my drone footage
make the colours of my clips match
make a trailer for my short film from the raw footage
build me a timeline for da vinci resolve from the clips in this folder
create a premiere timeline from my footage with the best takes
join the three videos in my downloads folder
crop my video to nine by sixteen for tiktok
stabilise the shaky clip from my phone
I need a rough cut of my interview footage
please merge part1.mp4 and part2.mp4
would you make a recap video of our trip from the clips on my phone folder
go ahead and stitch the drone videos together with some nice transitions`.split('\n');

const AUDIO = `clean up my podcast
Bob, could you clean up this recording?
remove the background noise from my voice memo
take the hum out of interview.wav
edit my podcast episode, cut the pauses and the ums
get rid of the long pauses in my lecture recording
normalize my podcast to minus 16 LUFS
make the voice memo louder
even out the volume in my interview recording
split my lecture recording into chapters
join the two recordings from this morning into one file
convert interview.wav to m p 3
turn my voice memo into an mp3
put soft music under my narration
add intro music to my podcast episode
fade out the end of recording 3.wav
clean up the interview recording in audacity
take out the coughs in my podcast recording
can you please remove the hiss from the old tape recording
master my podcast episode
cut the first thirty seconds off my voice recording
hey bob remove the filler words from my podcast
make my recording sound better
fix the echo in my voice recording
convert all the wav files in this folder to mp3
extract the audio from my video as an mp3
put an EQ on my voice recording so it sounds clearer
split the concert recording into separate songs
could you make my interview recording sound professional
merge these audio files
trim the silence at the beginning of memo.m4a
polish the podcast I recorded yesterday`.split('\n');

const NEITHER = `play my holiday video
play some music
pause the video
mute the video
make the video full screen
make the video slower
skip the intro
find a good video about bread
open youtube and search for cat videos
summarise this video
summarise the lecture
what are the main points of this video
make a summary of the podcast
record my screen
start recording
record a podcast
record a voice memo
turn the volume up
make it louder
turn on captions
turn on the subtitles
turn off closed captions
make the captions bigger
show subtitles in German
make a beat
make a song about my dog
make some lofi music for studying
make a video of a cat
make a video of a dog on a bicycle
make a video tutorial about pivot tables
generate a video of a sunset with AI
make a video call to Anna
send this video to Anna
download this video
do what this video does
how do I cut a clip in Resolve?
how do I remove noise in audacity
what is a good loudness for a podcast?
can you tell me how to add subtitles to my video
which program is best to edit my videos
press export
split the clip here in Premiere
add a node
add a serial node and name it skin
cut the clip at the playhead
go to the deliver page in resolve
make a new timeline in resolve
import the clips into the media pool
delete this clip
trim this clip
stabilise this clip
shorten the video
cut the recording in the folder
add a video to my slides
put a video on this slide
cut the file and paste it
cut this text and paste it below
merge these cells
merge the two pdfs
join the meeting
trim the text
edit my essay
edit my photo
crop my photo to nine by sixteen
make a slideshow of my photos
clean up my desktop
clean up my recordings folder
clean up my inbox
write a description for my podcast
edit my podcast description
make a title for my video
write a script for my video
make a cover for my podcast
remind me to edit my podcast tomorrow
add edit the video to my to-do list
tell Anna I will cut the video tonight
convert this pdf to word
convert ten dollars to euros
let's have a movie night
what film should we watch tonight
find me the trailer for the new Dune film
play the trailer
why is there no sound in my video
the video has no sound
is my microphone on
delete the video on my desktop
rename my videos by date
move the clips to the holiday folder
upload my video to youtube
transcribe my interview
remove the background from my photo
remove the noise in the kitchen from my list
turn my notes into a podcast
make a podcast about black holes
clip that
make the podcast louder
cut the crap
I edited my podcast yesterday
don't cut my clips together yet
stop recording and save it
shorten this paragraph to sixty words
translate the subtitles into French
take a video of this
make a new folder for my clips
make a list of my clips
put the video next to the browser`.split('\n');

const FOLLOWS_FILM = `make it shorter
make it a bit faster
more music
less music please
bigger titles
start with the second clip
take out the first two seconds
make a vertical version too
export it for premiere as well
swap the first two clips
end with the sunset
leave out the clip with the dog
add subtitles
no transitions please
use another song
make the titles white
warmer colours
cut the last clip
make it black and white
slower cuts
okay, now make it one minute long
give me a square version
make the music a bit quieter`.split('\n');
const FOLLOWS_AUDIO = `louder voice
export it as mp3 too
take out the first two seconds
shorter pauses
make the voice clearer
less noise reduction
split it into chapters
fade out at the end
make it a bit louder
more bass
there is still a hum in it
cut out the part where I cough
no music
save it as a wav as well
put some music under it
keep the pauses
make the music softer
add a fade in`.split('\n');
const NOT_FOLLOWS = `turn the volume up
make the window bigger
move it to the other screen
it's too loud
close it
open it
send it to Anna
play it
pause
stop
what time is it
turn the music down
make the text bigger
make the screen brighter
delete it
thanks
start the timer
start with the first email
cut it and paste it over there
add it to my calendar
export the sheet as pdf
make it bold
take out the trash
how long is it
turn on subtitles
make the captions bigger
next song
put it on the left screen
save it
end the call`.split('\n');

// Written after the patterns, without a look at them: each new batch of these said how often they really hit.
const MORE_FILM = [
  "Bob, I've got a bunch of clips from the ski trip, can you make a video out of them", 'splice my two dance videos together',
  'can you make a TikTok out of my cooking video', 'add english subtitles to interview.mp4', 'chop off the last five seconds of my clip',
  'could you do a quick recap video from the footage in the event folder', 'put the song summer.mp3 under my holiday video',
  'make my drone clips look more cinematic', 'cut the best moments out of my gaming recordings into one highlight video',
  'give me a fifteen second teaser from the wedding footage', 'get rid of all the ums in my presentation video',
  'I want you to edit the birthday clips into a two minute movie', 'turn these videos into a montage',
  'make a DaVinci Resolve project with my clips already cut together', 'cut down my hour long stream recording into a ten minute video',
  'we filmed a lot at the lake, here are the clips, edit them into something nice', 'please caption the video I just recorded so I can post it',
  'take all my ski videos and cut them to music', 'cut a trailer from my documentary footage', 'make a before and after video from these two clips',
  'turn my zoom recording into three short clips for linkedin', 'remove the boring parts from our wedding video',
  'make our vacation videos into a short movie with titles', 'get my interview footage ready as a timeline for premiere',
  'would you cut the first half minute from the video dance.mov', 'hardcode the subtitles into movie.mkv', 'mix my clips into a fast paced edit',
  'put together a little film of the garden from the clips on my desktop', 'can you take the clips in my iceland folder and make a travel video',
  "cut my unboxing video so it's under a minute", 'give my video some subtitles in spanish', 'fade the end of my wedding video to black',
  'remove the first clip from my holiday video', 'I need subtitles for my tutorial.mp4', 'clean up the sound in my vlog',
  'make an edit of my basketball highlights footage', 'Bob, cut my surf clips to this song beach.mp3',
  'could you turn the footage of the concert into a short film', 'make me a highlight video of our volleyball match from the videos in downloads',
  'trim the end of my clip where I walk to the camera', 'add captions to my reel', 'I want a square version of my product video',
  'combine all my dashcam clips into one file', 'make my travel video brighter and warmer', 'write subtitles for the video lecture5.mp4',
  'please cut out the quiet bits from my screencast',
  'make a trailer from the videos of our school play', 'cut my skateboard clips into a thirty second edit', 'can you burn the srt into my video',
  'make my video vertical and add captions', 'stitch my gopro videos into one long video', "I'd like a short film from our holiday footage",
  'crop the interview clip from my downloads for instagram stories', 'remove the silences and the ums from my youtube video',
  'make a rough cut from the raw footage in the project folder', 'lay my voice over under the product video',
];
const MORE_AUDIO = [
  'take the wind noise out of my voice memo please', 'can you clean the audio of my podcast up',
  'bring my podcast episode to the right loudness for spotify', 'this recording is full of noise, clean it up', 'cut the silence out of lecture.mp3',
  'my voice note is too quiet, make it louder', 'combine these voice memos into one mp3', 'remove the clicks and pops from my vinyl recording',
  'make an mp3 of the sound in my concert video', 'split podcast.wav in two', 'make the two speakers in my interview recording equally loud',
  'shorten all the pauses in the recording', 'add a fade in and fade out to my podcast', 'reduce the echo in the zoom recording',
  'improve the sound quality of this voice recording', 'chop the audiobook file into ten minute parts',
  'get the background hum out of my guitar recording', 'edit out the ums in episode 12', 'trim my voice memo to two minutes',
  "please make my dad's old tape recording easier to understand", 'cut my podcast into three parts', 'save my voice memo as a wav file',
  'put a jingle at the start of my podcast', 'can you level out the voices in the interview recording', 'clean up lecture 4.m4a and split it by topic',
  'delete all the silences in this audio file', 'make this recording sound like a real podcast', 'add chapters to my audiobook',
  'this podcast episode has a lot of ums, take them out', 'make my voice sound deeper in the recording',
  'put my three voice memos together into a single file', 'get my podcast ready for publishing', 'lower the music in my podcast',
  'turn my recording down by three decibels', 'edit my interview recording down to ten minutes', 'can you make the recording of grandma clearer',
  'cut out where the phone rings in my podcast recording', 'convert my m4a voice notes to wav', 'noise reduction on my lecture recording please',
  'add a short silence between the parts of my recording', 'please get rid of the fan noise in my recording',
  'make my podcast episode the same loudness as the others', 'cut the beginning off my voice memo', 'hey bob clean up the audio file on my desktop',
  'turn my lecture recording into an mp3', 'could you add some music at the start of our podcast episode', 'edit my voice memo so the pauses are gone',
  'split my band recording into songs', 'take the echo out of the interview recording', 'merge intro.wav and episode4.wav',
  'clean my podcast recording and make it louder', 'remove the long silences in voice memo 12.m4a',
  'my interview recording has a buzz in it, get rid of it', 'could you equalize my podcast recording', 'export my recording as wav',
  'fade the music out at the end of my podcast', 'put chapters into my lecture recording', 'make this voice memo sound less muffled',
  'join my two podcast recordings', 'reduce background noise in the recording of the meeting',
];
const MORE_NEITHER = [
  'show me the clips from yesterday', 'make a video about climate change for school', 'put the video in full screen',
  'turn the video into a transcript', 'cut the video call short', 'make a list of the videos in this folder', 'I made a montage of my clips last week',
  'edit the title of this video on youtube', 'take a voice memo', 'make a backup of my videos', 'clean the recording studio booking list',
  'make a trailer hitch checklist', 'put on some music for the video call', 'sort my videos into folders', 'add the podcast to my library',
  'reduce the brightness of the video', 'make my voice louder in the meeting', 'turn off the background noise',
  'edit the podcast tab in my spreadsheet', 'make a new recording', 'remove the podcast app', 'cut costs in my film budget',
  'put the recording in the shared drive', 'merge my film notes into one document', 'make a short summary of the video', 'add a clip to the timeline',
  'add music to my playlist', 'convert this video link to a citation', 'get the lecture recording from teams', 'make an appointment to edit my video',
  'add my video to the presentation', 'make the podcast play faster', 'split the screen', 'trim my beard video tutorial please find one',
  'create a folder for the footage from the trip', 'make a clip art of a dog', 'cut the grass video', 'add subtitles to the netflix show',
  'play my recording', 'delete my recording', 'delete my podcast', 'delete the clips', 'edit the recording settings', 'fix my microphone',
  'cut my hair', 'turn this video off', 'turn the video up', 'make this video a favourite', 'put this video on the tv',
  'put my videos on the usb stick', 'make my videos folder private', 'add this podcast to my favourites', 'turn the podcast into notes',
  'make flashcards from my lecture recording', 'make notes from this video', 'make a quiz from the video', 'write an essay about the film',
  'make a presentation from my recording', 'mix a cocktail', 'split the bill for the film', 'get the video to work',
  'get the sound in my video to work', 'clean my camera', 'turn my essay into a video', 'make a video from my slides',
  'combine the clips of both teams in a table', 'change the video quality to 1080p', 'set the video to repeat', 'put the subtitles on',
  'add a voice memo to my notes', 'convert the recording time to minutes', 'make the recording stop', 'make my video call background blurry',
  'edit my video call settings', 'put music on in the living room', 'add this clip to my favourites', 'edit the video description',
  'make my phone recording app open', 'turn my speakers into a recording', 'how about we make a film together', 'film me',
  'make me a playlist of film music', 'cut the lights for the film', 'put this recording on repeat', 'make a table of all the podcasts I follow',
  'cut the sound', 'turn off the voice', 'edit my voice settings', 'make the voice of Bob louder', 'make your voice deeper', 'change your voice',
  'put the film on pause', 'make a copy of the recording', 'move my recordings to the desktop', 'put my podcast on', 'get my podcast from spotify',
  'add the lecture video to my reading list', 'make the clip loop', 'take my film camera off the list', 'create an album for my movies',
  'make a poster for my film', 'write the credits for my movie', 'fix the wind noise in the car', 'combine my film ideas',
  'edit the subtitles file name', 'trim the hedge in the film', 'put the kids film on', 'shorten the link to my video',
  'add voice memos to the start menu', 'join the video conference', 'join the audio of the zoom call', 'make the sound of the video louder',
  'take the podcast off my phone', 'clean the lens before the video', 'give my video a title', "what's in this recording", 'how long is my podcast',
  'make a new podcast playlist', 'is there a video about this', 'put the subtitles in German on', 'write me a podcast script', 'cut the video feed',
  'turn my camera on', 'make the recording light blink', 'add captions to the photo in my document', 'show my clips from last summer',
  'delete the first clip', 'make the video call louder', 'find my lecture recording', 'make a video chat link', 'edit this', 'trim it',
  'clean up this folder', 'take the recording out of my downloads', 'turn off the music in the game', 'I hate this video', 'make a song from my voice',
  'make a rap out of my essay', 'the podcast was great', 'record the lecture and take notes',
  'edit the document about my podcast', 'cut the cake video call', 'play my recordings one after the other',
  'open the clips folder and sort it by name', 'send my voice memo to Tom', 'add the video link to the invitation', 'make my phone record the lecture',
  'give me ideas for my next video', 'make a thumbnail for my video', 'turn the podcast off', 'is my video too long', 'what do you think of my film',
  'make subtitles bigger on netflix', 'write a review of the film', 'buy a film for my camera', 'take a clip of the last thirty seconds of the game',
  'put captions on my photos', 'cut the meeting recording from the agenda', 'write down what is said in my recording', 'make a video of my screen',
];
const MORE_FF = [
  'can you make it a little longer', 'use the drone shot first', 'make the subtitles yellow', 'cut the bit where I fall over',
  'put the beach clip at the end', 'I need a version for tiktok too', 'give the ending a fade out', 'it needs to be snappier', 'remove the third clip',
  'the titles are too small', 'switch the order of the first two clips', 'shorter titles', 'put a title saying summer 2026 at the start',
  'make the transitions faster', 'can we have it in black and white', 'lose the music', 'lower the music under the talking',
  "it's too long, make it a minute", 'zoom in on the third shot', 'make the whole thing calmer', 'could you start it with the sunset clip',
  'subtitles bigger please', 'put the date in as a title at the start', 'shorten the last shot', 'make the film a minute longer',
  'fade to black at the end', 'without subtitles please', 'make it a little snappier', 'start on the clip with the waterfall', 'change the music',
  'no captions in the video', 'give me one for instagram too', 'take the last clip out',
];
const MORE_FA = [
  'make her voice louder', "there's still some echo", 'keep the breaths in', 'a bit less bass', 'give me an mp3 of it', 'cut out the first minute',
  'the music is too loud under my voice', 'put chapters in it', 'trim the end a bit', 'make the pauses a bit longer', "it's still a bit muffled",
  'turn the intro music down', 'can I have that as an mp3', 'leave the ums in', 'make his voice as loud as hers', 'cut the last thirty seconds',
  'shorten the intro', 'fade the music out at the end', 'split it up into two parts', 'the voice is still too quiet', 'fade the intro in',
  'cut the coughs too', 'make it sound warmer', 'and as mp3', 'split it at the pauses', 'make the intro shorter', 'reduce the hum a bit more',
  'can you make it clearer', 'export that as wav', 'more bass please',
];
const MORE_NOT = [
  'make it darker outside', 'start with the kitchen', 'make the chrome window smaller', 'turn it off', 'mute', 'make a note', 'cut it out',
  'take out the third paragraph', 'make it a pdf', 'next one', 'how do I export it', 'keep the lights on', 'remove the last row',
  'make the letters bigger', 'turn up the bass on my speakers', 'end the meeting', 'add an alarm', 'save the document', 'make me a coffee',
  'open the first one', 'louder please in the living room', 'turn my music down', 'change the title of the document', 'make the mouse faster',
  'make the fan quieter', 'save it as a word file', 'leave me alone', 'cut', 'remove the background', 'more coffee', 'no thanks', 'split the window',
  'start with the hardest question', 'keep the window open', 'put the kettle on', 'the room is too dark', 'make a second version of the letter',
  'use the other browser', 'switch the lights', 'less light', 'make my coffee stronger', 'fade the lights', 'play the last clip',
  'make the keyboard louder', 'start the car', 'show me the first clip', 'end it', 'cut my workout in half', 'make it a meeting', 'put it on my list',
  'next slide', 'move the last tab to the front', 'the wifi is slow', "what's the title", 'give me a minute', 'make the lamp brighter',
  'change the wallpaper', 'take a break', 'start with chapter two', 'make it louder in the kitchen', 'open the last file', 'cut the call',
  'move the clock', 'shorter answers please', 'no',
];

const wrong = (list, fits) => list.filter((t) => !fits(t));
const FILM_MADE = { id: 'a', tool: 'film', title: 'Beach day' }, AUDIO_MADE = { id: 'b', tool: 'audio', title: 'Episode 4' };

test('a wish for a film from their own clips', () => {
  assert.ok(FILM.length >= 30);
  assert.deepEqual(wrong(FILM, film), []);
  assert.deepEqual(FILM.filter(audio), [], 'and it is not for the sound tool as well');
});
test('a wish for work on a recording', () => {
  assert.ok(AUDIO.length >= 30);
  assert.deepEqual(wrong(AUDIO, audio), []);
  assert.deepEqual(AUDIO.filter(film), []);
});
test('what only sounds like it starts nothing', () => {
  assert.ok(NEITHER.length >= 60);
  assert.deepEqual(NEITHER.filter(film), []);
  assert.deepEqual(NEITHER.filter(audio), []);
});
test('what is to be changed about the last one', () => {
  assert.ok(FOLLOWS_FILM.length + FOLLOWS_AUDIO.length >= 20 && NOT_FOLLOWS.length >= 20);
  assert.deepEqual(wrong(FOLLOWS_FILM, (t) => followsFilm(t, FILM_MADE)), []);
  assert.deepEqual(wrong(FOLLOWS_AUDIO, (t) => followsAudio(t, AUDIO_MADE)), []);
  assert.deepEqual(NOT_FOLLOWS.filter((t) => followsFilm(t, FILM_MADE)), []);
  assert.deepEqual(NOT_FOLLOWS.filter((t) => followsAudio(t, AUDIO_MADE)), []);
});
test('without anything made there is nothing to change, and nothing said is no wish', () => {
  for (const t of [...FOLLOWS_FILM, ...FOLLOWS_AUDIO]) assert.equal(followsFilm(t, null) || followsAudio(t, undefined), false, t);
  for (const t of ['', ' ', null, undefined, 'video', 'my podcast', 'x'.repeat(5000)]) for (const f of [film, audio]) assert.equal(f(t), false);
});
test('and said in ways that nobody had in mind', () => {
  assert.deepEqual(wrong(MORE_FILM, (t) => film(t) && !audio(t)), []);
  assert.deepEqual(wrong(MORE_AUDIO, (t) => audio(t) && !film(t)), []);
  assert.deepEqual(MORE_NEITHER.filter((t) => film(t) || audio(t)), []);
  assert.deepEqual(wrong(MORE_FF, (t) => followsFilm(t, FILM_MADE)), []);
  assert.deepEqual(wrong(MORE_FA, (t) => followsAudio(t, AUDIO_MADE)), []);
  assert.deepEqual(MORE_NOT.filter((t) => followsFilm(t, FILM_MADE) || followsAudio(t, AUDIO_MADE)), []);
});
test('a long and winding sentence does not hold him up', () => {
  film('cut my clips together'); audio('clean up my podcast'); followsFilm('make it shorter', FILM_MADE); followsAudio('more bass', AUDIO_MADE); // made ready once
  for (const bit of ['my video and my recording of the ', 'cut the part of the noise in my ', 'make a a a a ', 'the clips, and so it, ', 'put my my my music in the video on ']) {
    const t = bit.repeat(40).slice(0, 390), from = performance.now();
    for (const f of [film, audio]) f(t);
    followsFilm(t, FILM_MADE); followsAudio(t, AUDIO_MADE);
    assert.ok(performance.now() - from < 400, `${Math.round(performance.now() - from)} ms: ${bit}`);
  }
});
