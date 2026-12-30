'use strict';
// Which sentences start making music by themselves, and which are about what was just made. Written as people speak, with what a microphone mishears.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { wants, follows } = require('../src/main/craft/music/wishes');

const YES = `
make a beat|Make me a beat.|hey Bob, make me a trap beat|Can you make a beat for me?|could you please make a lo-fi beat|make a low fi beat with vinyl crackle|make a low five hip hop beat|Bob, produce a dark techno track at 135 bpm
create a drum loop|make a drum and base loop at 174 bpm|make a trap beet with 808s|give me a boom bap beat|I need a beat for my freestyle|I want a drill beat|I want a hard trap beat, 140 bpm, F minor|I'd like a chill beat to rap over
make some background music for my video|I need background music for my vlog|make music for my YouTube intro|I need a jingle for my podcast|make a jingle for a bakery|create a short intro music for my podcast|make a soundtrack for my game|I need a song for my wedding video
compose a sad piano piece|compose a melody in D minor|write a melody in C major|write me a bassline|write a funky base line at 110 bpm|come up with a chord progression in A minor|make a happy ukulele tune|compose a lullaby for my daughter|write a song in G major with guitar and drums
make a song|make me a song about my dog|make a birthday song for Anna|create a pop song|make a techno loop for Ableton|make a trap beat in FL Studio|produce a house track and put it into Ableton Live|make a beat and open it in FL Studio|make a lo-fi beat and save it as a wav
make a ringtone|make a new ringtone for my phone|make an 8-bar loop with piano|make a two minute ambient track|generate a drum pattern|build me a hip-hop instrumental|cook up a phonk beat|let's make a beat|can we make a techno track together|make another beat|make two beats
turn my humming in hum.wav into a beat|turn this humming into a song|turn hum.wav into a melody|convert my whistling to midi|make a beat out of my beatboxing|make a beat that fits vocals.wav|make a beat for vocals.wav|put drums under guitar.wav|add a beat to vocals.wav|make a remix of loop.wav
what key and tempo is this wav|what key and tempo is loop.wav|what's the bpm of loop.wav|find the bpm of track.mp3|analyse loop.wav for key and tempo|explain this midi file|explain song.mid|what chords are in song.mid|how fast is this loop, what bpm|tell me the key of this audio file|what is in this midi file
make me please a beat with drums and bass|I want that you make a techno beat|I would like to have a hip hop beat|please produce me a techno track|make a musik for my video|can you build me a beat with 90 bpm|make me one instrumental for rap|create please a melody for piano|I wish that you make a sad song
I'm making a video about my cat, make a funny tune for it|it's my mum's birthday, please make a song for her|um, make a, uh, chill beat|okay so make a reggaeton beat|make some beats|make some music|make me some lofi music|lo-fi beat, 80 bpm, A minor|a trap beat please|make an epic orchestral soundtrack|produce an afrobeat instrumental
make a synthwave track like in the eighties|create a slow and sad piano melody|make a beat but don't use hi-hats|make an instrumental without drums|make a beat with lyrics about money|make a beat for my lyrics|create a drum fill|make a simple rock drum track|make a dance song for the kids|I need a theme song for my channel`;

const NO = `
play some lo-fi|play a beat|put on a beat|put on some music|play me a song|play some background music for my presentation|play that song again|listen to techno|I want to hear a song|I want a song|give me a song|I need music for my workout|I need a beat to relax
what song is this|what key is this song in|who made this beat|what is a trap beat|how do I make a beat in FL Studio|how do you make music|can you make music?|make music|make beats|can you make beats?|do you make songs|what makes a good song|is making a beat hard|why is this beat so good|tell me about techno|teach me to make a beat|show me how to make a beat
next song|turn the music down|make the music louder|make the song louder|make the song stop|make this song my ringtone|stop the music|pause the song|repeat this song|loop this song|drop the beat|skip the beat
beat the traffic|beat him at chess|music to my ears|don't make a song and dance about it|make a song and dance about it|let's beat the high score|my heart skipped a beat|can you beat that|face the music
make a playlist|make me a playlist with sad songs|make a song request|create a music playlist for the party|make a list of songs|make a music video|make a video with music|make a music quiz|build a beat maker app|create a music player in python|make a website for my beats|make a song list|make a while loop|write a loop in python|make a drum machine app
buy tickets for a concert|find a jingle for my video|find the sheet music for Für Elise|download the song|search for trap beats|order Beats headphones|I want Beats headphones|I need beats by Dre
write lyrics for a song about rain|write a poem about music|write a song about rain|write the lyrics for a trap song|write an essay about music|write an email about the beats|write an email to Tom that the beat is ready|write a story about a melody|write a report about the music industry|make a presentation about techno|make a poster for my song|make a cover for my album
add a reverb to this track in Ableton|record a new track in FL Studio|open FL Studio|make a new track in Ableton|create a new pattern in FL Studio|open my beat in FL Studio|add a beat to my vocals in Ableton|export this song|make a new MIDI track
don't make a beat|never make a song again|remind me to make a beat|remind me tomorrow to finish the song|make a beat and send it to Tom|make a beat with Suno|use ChatGPT to write a song|make a beet salad|make a track record of my expenses|track my package|make a baseline for the project|turn this article into a song|convert loop.wav to mp3
make a call|make a reminder|make it louder|summarize interview.mp3|transcribe voice.wav|what are the key points in meeting.mp3|what does this file say|make sure the music is off|make a backup of my songs|make a copy of song.mp3|delete song.mp3|open song.mid|what time is it|make a ringtone from song.mp3|play loop.wav`;

const list = (s) => s.trim().split(/[|\n]/).map((x) => x.trim()).filter(Boolean);
const wrong = (all, is, ask) => all.filter((x) => ask(x) !== is);

test('a wish to make music starts it, however it is said', () => {
  assert.ok(list(YES).length >= 90, String(list(YES).length));
  assert.deepEqual(wrong(list(YES), true, wants), []);
});

test('playing, knowing, writing words and clicking are something else', () => {
  assert.ok(list(NO).length >= 90, String(list(NO).length));
  assert.deepEqual(wrong(list(NO), false, wants), []);
});

const ON_IT = `
make the drums harder|slower and darker|add a bridge|without the melody|loop it to two minutes|only the stems|transpose to A minor|make it 140 bpm|more bass|swap the piano for a guitar|the hats are too loud|take out the clap in the intro|make it sound older|give me the MIDI|make the song louder
add some strings|less reverb|make it longer|make it slower|make it happier|can you make the bass deeper|please remove the snare|turn the kick up|turn down the hi-hats|give me the stems|replace the synth with a flute|put more swing on the drums|try another key|make the intro shorter|the bass is too quiet|speed it up
make it two minutes long|another version|same but with a guitar|add a drop after the second verse|change the tempo to 90|move it up an octave|no drums in the bridge|make the beat more aggressive|a bit darker please|I want more bass|make it an FL Studio project|double the tempo|make the ending fade out|use a real piano|the melody should be simpler|extend it by 8 bars|just the drums|same but slower and darker`;
const OFF_IT = `
make a shopping list|add milk to the list|turn off the light|change the wallpaper|make a call|open chrome|turn it down|stop|next|add a meeting|make the font bigger|put it in an email|turn it up|louder|make it louder|slower|turn the music down|pause the song|play it again|what time is it
take a break|give me a break|turn left at the bridge|make a reminder|add a slide|make the window bigger|move this window to the left|change the volume|give me the news|use the other microphone|try again|add an appointment|make the text bold|remove the last row|drop me a line|make the picture brighter|make a new folder|replace the word cat with dog
turn the volume up|give me more information|more details please|put on Spotify|the key is under the mat|take the lead on this|make coffee|move the file to the desktop|give me the weather|the meeting is too long|only the first page|faster|what key is it in|beat him at chess`;

test('what is said about the piece just made is about it', () => {
  const made = { tool: 'music', title: 'Night Drive' };
  assert.ok(list(ON_IT).length >= 40 && list(OFF_IT).length >= 40);
  assert.deepEqual(wrong(list(ON_IT), true, (x) => follows(x, made)), []);
  assert.deepEqual(wrong(list(OFF_IT), false, (x) => follows(x, made)), []);
  assert.equal(follows('make the drums harder', null), false, 'nothing was made');
});

test('odd input does no harm, and a long text is quick', () => {
  for (const x of [undefined, null, '', ' ', '?!', 'a', '.'.repeat(800)]) assert.equal(wants(x) || follows(x, { title: 'x' }), false);
  const long = `make a ${'very nice and slow and '.repeat(35)}thing`, before = Date.now();
  wants(long); wants(`turn ${'my nice loud '.repeat(60)}`); follows(`make the ${'very '.repeat(75)}`, { title: 'x' });
  assert.ok(Date.now() - before < 200);
});
