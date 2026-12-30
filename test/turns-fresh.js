'use strict';
// A second set of sentences for turns-bench.js, written without knowledge of how Bob decides that somebody is done.
// It shows whether what was tuned on turns-said.js also holds for people he has never heard, so nothing may be
// tuned on it. Same notation: a number in angle brackets is a pause in ms. All of it counts as unseen.
const KINDS = {
  'short commands': { say: `Shuffle this album
Quieter please
Bring back the tab I just closed
Rotate the picture
Put the laptop to sleep
Next slide
Hang up
Start the game` },
  'long wishes': { say: `In the essay that I have open <420> swap the second and third paragraph <510> and check that it still makes sense
I have a job interview on Wednesday <640> so could you ask me some questions <380> one after the other
There should be a scan of our lease somewhere <560> probably in documents <470> and I need the page with the notice period
Every weekday at half past seven <430> read me the headlines <360> but skip the sports
Crop the photo so that only the dog is left <520> and make the background white
When the download is finished <390> unzip it <340> and put the installer on the desktop
My function returns undefined when the list is empty <610> have a look at it <450> and tell me why
Out of all the mails I got this week <480> which ones am I still supposed to answer
Let the robot vacuum do the kitchen <350> once everybody has left the house
We're moving in October <720> so I'd like a checklist <410> sorted by week <530> with the boring paperwork first
Using the figures in column C <440> work out the average for each month <390> and highlight the highest one` },
  hesitations: { say: `Where did I save the <980> the thing for the dentist
Put on that <760> um <540> that rainy day playlist
I'm looking for an email from <1150> from the kindergarten I think
Could you turn the <680> what's it called <720> the subtitles off
Is there a way to <890> to get rid of these pop-ups
Make a new <740> uh <480> spreadsheet for the football club
The picture with the <1020> with the red canoe <610> can you open that
Go back to the page about <930> solar panels
So I was thinking <850> maybe we could <700> put the logo at the top
Let's see <1080> let's do the one with the blue cover
Rename this function to <1240> parse header
Wake me at <790> quarter to six
Tell the group that we're meeting at <1130> at the station <520> by the clock
Increase the <660> line spacing <870> to one and a half` },
  lists: { say: `From the hardware store I'll need screws <620> sandpaper <710> a tube of glue <540> and some hooks
Mute the group chat <480> the calendar <530> and anything from the news app
Subjects are maths <450> biology <570> history <490> and French <880> oh and art
The colours should be navy <640> cream <590> and a sort of mustard yellow
For breakfast I had two eggs <700> toast <830> half a grapefruit
Resize the window <420> move it to the left <460> and keep it on top
Queue up something by a brass band <650> then some samba <720> then anything with a cello
Tomorrow it's swimming at nine <560> dentist at eleven <610> lunch with my aunt <740> and then nothing
Delete rows four <390> seven <430> and nineteen` },
  'spelled out': { say: `The surname is spelled K <420> O <380> W <450> A <360> L <400> E
Put the reservation under Berglund <680> that's B E R G <520> L U N D
The network is called upstairs <590> dash <430> guest <470> all lower case
Type capital R <480> seven <410> hash <530> lower case q
My username is pixel <370> underscore <440> otter <620> ninety one
It's info <350> at <390> riverside bakery <560> dot co <310> dot uk
The booking code is X four T <670> nine nine <540> B
Browse to docs dot <460> example dot com <580> slash install` },
  numbers: { say: `The meter says zero four <610> eight eight one <570> three point two
What's eighteen percent of <740> two hundred and sixty
My card ends in <820> double six <390> one four
The parcel number is three zero seven <640> five five two <590> nine one eight <700> six
How far is twenty six <530> point two miles in kilometres
We measured two metres ten <660> by three metres <480> forty five
The invoice comes to one thousand <450> three hundred and twelve <520> euros <360> and eight cents
Divide nine hundred by <690> twelve <570> and then add six
The flight leaves at sixteen <410> fifty five from gate <640> B twenty two` },
  questions: { say: `Which planet has the most moons?
Did anybody write to me while I was away?
If I plant tomatoes now <530> will they still be ripe before autumn?
What's the difference between <620> a virus and a bacterium?
How come my fan is so loud <470> when I'm not even doing anything?
Has the match started yet?
Why does the printer say offline <560> even though it's plugged in?
Who was it that <810> invented the zipper?
Can you eat the skin of a kiwi?` },
  answers: { say: `Sure, why not
Nope, leave it as it is
The one on the far right
Around half past four <520> if that works
Both of them
Hmm <740> the longer version`, asked: true },
  'self-corrections': { say: `Move the meeting to the fourteenth <480> sorry <320> the fifteenth
Paint the wall green <610> hmm <430> no <350> more of a turquoise
Skip to chapter six <390> I mean seven
Address it to the school <540> or rather <370> to the head teacher
Close the left window <450> not that one <420> the other left
Turn the heating down to eighteen <580> make that nineteen
Export it as a PDF <660> oh hang on <490> as a picture is better
Look for flights to Porto <510> scratch that <380> trains to Porto
It starts at eight <430> eight thirty sorry
Put my sister <340> no my cousin <460> on the guest list` },
  'in one breath': { say: `Dim the lights <420> then start the film
Save the spreadsheet <350> and shut the computer down
Add oat milk to the list <760> oh and also <390> dishwasher tablets
Read me the last message <480> and answer with a thumbs up
Order the photos by size <430> and show me the biggest
Run the tests <370> then commit if they're green
Remind me about the oven in twenty minutes <880> and yeah <310> put the radio on
Find the lyrics <460> and make the font huge so we can all sing` },
  'costly wishes': { say: `Wipe the memory card
Pay the electricity bill <640> but take it from the savings account
Forward this to everybody in the course <720> except the teacher
Order the same ink again <590> but only one pack
Uninstall that game <530> and keep my saved levels
Post the picture <810> just for close friends` },
  'a fast speaker': { say: `Grab the link from that tab and drop it in the chat
Can you check if the shop's still open and if not find me another one
Just get rid of the grey border <280> and centre the title
Yeah so basically I want the same thing as last week <320> only with the new prices
Mute him and put me on the other headset
Pull up the map and zoom in on the harbour <260> no wait the airport`, rate: 1.45 },
  'a slow speaker': { say: `Now <720> would you be so kind <850> and read me <640> the letter from the bank
My screen <780> has gone <690> all dark
I am trying <820> to find <940> the crossword
How <560> do I answer <730> when my grandson <680> calls on here
Make <610> the arrow <870> easier to see
Yesterday <900> there was a recipe here <1050> with plums
Please write <760> dear neighbours <1180> the lift is broken again`, rate: 0.7 },
  'somebody who stammers': { say: `Sh sh <520> show me the <780> the t timetable
Is is there <690> any any n <830> new mail
L let's <940> let's play ch <610> chess
Could you d <870> d dim the screen
The the <730> the file is on my <1020> my m memory stick`, rate: 0.8 },
  'a child': { say: `Bob <820> Bob do you know <760> how big a whale is
Put the <940> put the song on <680> the one with the bus
I made a house in my game and <1110> and now there's a creeper in it
What's seven times <1230> times eight
My teacher said we have to <870> we have to write about <1040> about volcanoes
Can you make it <790> make it pink <900> with sparkles and <720> and a unicorn
How do you spell <1160> because
Is it <650> is it bedtime already`, rate: 0.85 },
  'not for him': { say: `And that brings us to the traffic <430> with long delays on the ring road
Sweetie, put your jacket on, it's freezing out there
Yeah no I'm still at my desk <670> I'll call you back when I'm in the car
What a goal <390> right in the last minute
Did you feed the cat or should I do it?
In the next episode <520> they finally open the vault
I told the builder twice already <610> and he keeps forgetting the tiles
Two coffees and a croissant <480> to go please`, others: true },
  'other languages': { say: `Lies mir bitte vor <620> was in der letzten Nachricht steht
Leg einen Ordner an für <940> für die Steuer <510> und schieb die Rechnungen rein
Stell den Wecker auf sechs <570> ach nein <390> halb sieben
Enséñame las fotos de <830> de la boda <460> en pantalla completa
Apunta aceite <590> cebollas <640> y papel de cocina
Combien font douze <480> fois dix-sept?
Baisse la lumière <530> et mets quelque chose de <760> de calme
Traduci questa frase <550> in inglese
Zoek even op <610> hoe laat de winkel dichtgaat
Abre o documento que <880> que eu escrevi ontem
Włącz <700> jakąś spokojną muzykę` },
  'never finished': { say: `Put a reminder in for
Could you maybe
Change the colour of the <740> of the
I need to know if the
Play something by
Copy the first three rows and
So what I want is <860> um
The email address is info at`, open: true },
};

/** @type {{ kind: string, parts: (string | number)[], whole: string, unseen: true, rate: number }[]} */
const said = Object.entries(KINDS).flatMap(([kind, { say, ...how }]) => say.split('\n').map((line) => {
  const parts = line.trim().split(/\s*<(\d+)>\s*/).map((p, n) => (n % 2 ? Number(p) : p));
  return { kind, parts, whole: parts.filter((p) => typeof p === 'string').join(' '), unseen: true, rate: 1, ...how };
}));

module.exports = { said };
