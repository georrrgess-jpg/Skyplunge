'use strict';
// What people say to Bob, with where they stop for breath or for a word, for turns-bench.js. A number in angle
// brackets is a pause in ms. Every third of a kind is kept away while anything is being tuned.
// "=" begins what he had asked before, "!" stands for a sentence that they never finish.
const KINDS = {
  'short commands': { say: `Open Chrome|Stop|Next song|Pause the music|Close this tab|Turn it up|Scroll down|Mute|Take a screenshot|Go back|Zoom in|Open Spotify|Maximize this|Lock the computer|Undo that|Turn off Wi-Fi|Open my downloads|Switch to Slack|Copy that|Volume to thirty|Close everything|Play some jazz|Minimize all windows|New tab|Refresh the page|Turn on night light|Louder|Open the calculator|Go to YouTube|Set a timer for ten minutes|Show my desktop|Previous song|Paste it here|Full screen|Read this to me|Open settings|Turn the brightness down|Bold this|Save it|Print this page|What time is it?|Start a stopwatch` },
  'long wishes': { say: `Look through my downloads <320> and put everything that is older than a month <410> into a folder called archive
Write an email to the landlord <350> and tell him the heating has been broken since Tuesday
Find three hotels in Lisbon <300> with breakfast included <380> and put them into a table
Open my budget spreadsheet and add a row for groceries <420> forty five dollars
Go through this document and fix the spelling mistakes <360> but leave the names alone
Compare the two laptops on my screen <450> and tell me which one is better for video editing
Make a presentation about bees <380> five slides <340> with a picture on each one
Take the numbers from this page <290> and make a bar chart out of them
Search my mail for the invoice from the printers <400> and save it in the folder called taxes
Rename all the photos from the beach <330> so that they have the date in front
Read the article that is open <360> and give me the three most important points
Put the browser on the left and the notes on the right <400> and then start some quiet music
Plan a week of dinners for four people <420> with nothing that takes longer than half an hour
Book a table for Friday evening <370> somewhere near the office <330> for six people
Write a reply that says I can come on Thursday <390> but only after three
Translate this letter into German <310> and keep it polite
Look up when the library closes today <350> and remind me an hour before that
Tidy up my desktop <400> and make a folder for each project
Check my calendar for next week <300> and tell me when I have two free hours in a row
Make this paragraph shorter <340> and a bit friendlier
Find the cheapest flight to Rome in June <460> that leaves in the morning
Draw a floor plan of a small flat <380> with a kitchen and two bedrooms
Explain what this error means <330> and how I can get rid of it
Turn the notes from this morning into a list of tasks <410> with who does what
Open the file I worked on yesterday <350> and go to the last page
Download the report from the website <300> and print two copies of it
Write a birthday card for my grandmother <420> she is turning ninety
Show me how to make a pivot table <390> in the spreadsheet that is open
Summarize the meeting <310> and send me the action points
Set up my desk for studying <360> with the textbook on the big screen
Look for a recipe with chickpeas and spinach <430> that my kids would eat
Fill in this form with my details <380> but leave the phone number empty
Find out how much the train to Boston costs <340> on Saturday morning
Clean up the table on this page <300> and sort it by price
Make a flowchart of how a bill becomes a law <370> simple enough for a ten year old
Go to the shop where I bought the lamp <450> and see whether they have it in black` },
  hesitations: { say: `Open the <900> the budget file
Can you <700> uh <600> find my passport scan
Send an email to <1100> to my accountant
Remind me to <1300> call the plumber tomorrow
I need a <800> a picture of a red kite
What was the <1000> the name of that song from yesterday
Search for <950> cheap standing desks
Put the window <620> on the other screen
Write that I will be <880> about ten minutes late
Um <700> open my mail
Could you make this <750> a little bit bigger
Show me the <1200> photos from Portugal
Move this file to <1050> the folder with the invoices
Set the volume to <850> twenty
I want to <940> book a haircut for Saturday
Find the document about <1150> about the garden fence
Tell Marcus that <990> the keys are under the mat
Play that <800> that playlist with the piano music
Add <700> two cups of flour to the shopping list
Go to the <1000> website of the city library
What is the best way to <1250> get a wine stain out
Change the title to <1400> our summer in Norway
Open up <650> what is it called <900> Photoshop
Write a text about <1100> why cats purr
Make the first column <760> a bit wider
Book me a <870> table for two at eight
I would like you to <900> check this contract
Explain how <700> a heat pump works
Copy the table <840> into the spreadsheet
Turn on <780> the captions please
Rename it <720> to holiday plans
Look up <900> how tall the Eiffel Tower is
Let me see <800> the one from last Tuesday
Delete the <1000> the second paragraph
Find me something <830> to watch tonight
Create a folder <690> called receipts
Draw me a <1200> a lighthouse in a storm
Ask Priya whether <1000> she can cover my shift
Schedule a call with <1300> the insurance people
Take the last <740> three photos and put them in an email` },
  lists: { say: `Add milk <500> eggs <450> butter <600> and bread to my shopping list
Make a list <400> tent <550> sleeping bags <500> torch
Put apples <480> pears <520> and grapes on the list
Buy onions <600> garlic <550> rice <500> and a lemon
Invite Anna <500> Tom <450> Priya <600> and Marcus to the meeting
Open Word <420> Excel <460> and my mail
I need three folders <500> one for bills <650> one for photos <600> and one for letters
Remind me to pay the rent <550> water the plants <600> and call my brother
Add to my list sunscreen <700> a hat <650> two towels
Pack socks <500> shirts <550> chargers <700> and the passports
Create columns for name <500> date <450> price <500> and shop
Compare the Nova <480> the Pixel <500> and the Galaxy
My ingredients are chicken <600> peppers <550> and cream
Check the weather in Paris <500> Rome <520> and Athens
Write down batteries <800> light bulbs <750> tape
Close the browser <430> the calculator <450> and the notes
Add these names Olivia <500> Noah <520> Mia <480> Lucas
We need paint <600> brushes <550> <300> and a ladder
Translate hello <500> thank you <550> and goodbye into Italian
Look up the birthdays of Mozart <600> Bach <550> and Chopin` },
  'spelled out': { say: `Send it to anna dot smith <600> at gmail dot com
My email is j <300> dot <350> miller <500> at outlook dot com
Write to info at <700> blue harbor <500> dot org
The address is tom underscore <650> forty two at yahoo dot com
Go to www dot <500> garden club <450> dot net
My name is spelled S I O <500> B H A N
Her last name is K O <550> W A L <500> S K I
Type A B C <600> one two three
Email maria <500> dot lopez at <600> mail dot com
Forward it to office <550> at north lake dot com
The password hint is N <400> Z <450> four <400> seven
It is spelled M A <600> C <400> L E O D
Send the file to peter <700> at stone works dot de
Open maps <500> dot google dot com
The code is X <400> Y <350> nine nine
Write it to support at <900> tiny shop dot io
The street is spelled G R <500> A C <450> H T
Add the contact lena dot <800> weber at gmx dot de` },
  numbers: { say: `Call five five five <500> one two three <450> four five six seven
My phone number is zero seven nine <600> four one two <550> eight eight three
Add forty five <400> plus thirty two <500> plus seventeen
Set the width to one thousand <600> two hundred and eighty
What is three hundred and <700> twelve divided by four
The invoice number is two zero <500> two six <450> one one four
Convert a hundred and <800> forty pounds to kilos
Enter nineteen <500> twenty three <550> and forty one into the cells
The meeting is at half past <700> three
The code is four eight <550> one five <500> nine two
Remind me at quarter <500> to nine
The total is twelve hundred <650> and thirty five euros
Set a timer for one hour <600> and twenty minutes
Transfer two <500> thousand five hundred to savings
Dial one eight hundred <600> five five five <500> zero one nine nine
What is seventeen percent <600> of two hundred and forty
The date is the third <500> of March <450> nineteen eighty four
Put five <400> ten <450> fifteen <500> in the first column
My account ends in seven seven <600> three one
Take ninety eight <700> minus thirty nine` },
  questions: { say: `What is the capital of Australia?|How do I get a grass stain out of jeans?|Who wrote Pride and Prejudice?|Is it going to rain tomorrow?|How long do I boil an egg?|What does this button do?|Why is my computer so slow?|When does the shop close?|How many ounces are in a cup?|What can you do?
Do you know <500> how old the oldest tree is?
What happens <450> if I delete this folder?
Is there a way <600> to get the old version back?
How far is it <500> from Berlin to Munich?
Which of these <700> would you buy?
Can you tell me <500> what this word means?
What should I cook <600> with leftover rice?
Where did I put <800> the tax letter?
Who is the actor <700> with the grey beard in this film?
How do you say <900> good luck in Japanese?
Does this phone <500> have a headphone jack?
What is the difference between <700> a crocodile and an alligator?
When was <600> the first moon landing?
Why do <800> leaves turn red in autumn?
How much is <650> two hundred dollars in euros?
Are there any <700> trains after midnight?
What was I doing <600> before lunch?
Is this email <800> a scam?
Which file is <500> the newest one?
Would it be faster <700> to take the bus?` },
  answers: { asked: true, say: `Yes|No|Yes please|The second one|The blue one|Tomorrow|Nine thirty|No thanks|Go ahead|Neither|Both|To Anna|The one on the left|Friday|Not now|Sure|In my documents|About forty|Yes <600> but without the pictures|The first one <500> no <300> the third|Only the <800> last page|To my sister <600> and to Tom|No <500> make it shorter first|Whatever is cheaper` },
  'self-corrections': { say: `Set a timer for ten <500> no wait <300> twenty minutes
Send it to my boss <400> no <350> to my wife
Open Word <600> actually <300> open Excel
Book it for Monday <500> no I mean Tuesday
Remind me at three <550> sorry <250> at four
Play some rock <600> no <300> something quieter
Put it on the left <500> or rather on the right
Delete the last line <700> no wait <300> the last two lines
Write to Tom <600> no wait <300> to Anna
Turn it up to fifty <500> no <300> forty
Search for flights to Rome <650> no <300> to Naples
Call it summer trip <700> actually <400> call it Norway
Translate it into Spanish <500> sorry <300> Portuguese
Make it red <600> no <250> dark red
Order two of them <700> no <300> three
Move the meeting to ten <500> I mean eleven
Close the browser <500> no wait <400> just this tab
Draw a cat <600> or no <300> a fox
Go to the first page <550> I mean the last page
Add ten dollars <600> no <300> twelve` },
  'in one breath': { say: `Open Chrome <500> and go to YouTube
Pause the music <400> and mute the microphone
Take a screenshot <450> and paste it into Word
Turn the volume down <500> and open my mail
Close this <600> then open the calculator
Open Spotify <500> and play the news
Copy this <350> and send it to Tom
Switch to Excel <500> and save it
What time is it <400> and what is the weather like?
Maximize the window <450> and scroll to the end
First open the report <600> then make the title bigger
Set a timer for five minutes <500> and play some music
Go to the next page <500> and read it to me
Zoom in <400> a bit more
Turn on Bluetooth <550> and connect my headphones
Next song <500> and a little louder` },
  'costly wishes': { say: `Send it|Delete these files|Buy the cheaper one|Send this to the whole team <700> but not to Karen
Delete everything in this folder <800> except the pictures
Order the shoes <600> in size forty two
Pay the electricity bill <750> from the joint account
Reply to all <500> that I agree <600> with the second proposal
Empty the trash|Post it <700> on the company page
Forward this to Sam <650> and ask him what he thinks
Cancel my subscription <800> at the end of the month
Delete the photos <700> from last weekend
Send the letter <600> as a PDF
Shut down the computer <650> in an hour
Buy two tickets <700> for the late show` },
  'a fast speaker': { rate: 1.45, say: `Open my mail and find the one from Karen|Make a list of everything in the fridge|Put this on the other screen and play it|Send Tom the address <300> of the restaurant|Find a cheap flight to Madrid <280> for next weekend|Turn it down a bit|What’s the weather in Oslo?|Write back <250> that I’m on my way|Take this out and put that in|Where’s the file from this morning?|Close all of it|Add tomatoes <260> and basil <240> and some pasta|Look at this <300> and tell me what’s wrong|Set an alarm for six|Go to the news <280> and read me the first one|Change the font to something nicer|Give me five ideas for a present|Skip this one|Rename it to final version <250> two|Open the last three files` },
  'a slow speaker': { rate: 0.7, say: `Please <600> open my <700> mail
I would like <800> to write <650> a letter to my daughter
Can you <700> make the letters <600> bigger
Where <500> are my <800> photographs
Please read <700> this page <600> to me
I want to see <900> the pictures from <700> Christmas
How do I <800> print <600> this
Call <700> my son <500> please
What day <600> is it today
Play the <900> radio
Close <600> this window
I cannot find <850> the letter from the bank
Please remind me <750> to take my pills <900> at eight
Is there any <700> news about <800> the storm
Show me <700> how to <850> send a picture
Write down <900> two pounds of <700> potatoes
Turn the <800> sound up
Thank you <700> that will be all
Go back to <900> the first page
What does <750> this <600> mean` },
  'somebody who stammers': { rate: 0.8, say: `O o <450> open my <900> my mail
C can you <1000> f find the <800> the report
I I want to <1100> to w write a letter
P play <1200> some music
S send it to <1300> to M Mark
W what is the <1000> the weather t tomorrow
Set a t <700> timer for <1000> five minutes
T turn it <900> d down
Make a <1200> a list for the p party
Go to the <1100> the n next page
Show me <1000> my c calendar
R remind me to <1300> to b buy bread
Close <1000> this t tab
Search for a <1200> a g guitar teacher` },
  'a child': { rate: 0.85, say: `Can you <900> can you draw a <800> a dragon with <1000> with big teeth
I want <1000> I want the one with the dinosaurs
Tell me a story about <1300> about a robot <900> and a dog
Why is the <900> why is the sky blue
Play the <1100> the song from the movie
What is <800> seven times <1000> eight
How big is <900> a blue whale
Make him <900> make him green
Can we <700> play a game
Write my <1000> my name in <800> in big letters
What do <900> what do frogs eat
Show me <1000> a real volcano` },
  'not for him': { others: true, say: `She said that she would come on Friday but then she didn’t|Good evening and welcome to the six o’clock news|Mum, where are my shoes?|He told her that he was leaving <500> and she just laughed|Honey, dinner’s ready|Police say the man was last seen near the station on Tuesday night|We were at my sister’s place last weekend and they had this huge dog|I’m on the phone, I’ll call you back in ten minutes|And then he went to the wrong house <400> and nobody was there|Coming up after the break <500> the weather for the weekend|My boss asked me the same thing yesterday and I just said no|They were so happy when they got the news|Thanks for watching and don’t forget to subscribe|Dad, did you eat the last cookie?|She was really angry and he never called her again` },
  'other languages': { say: `Öffne den Browser|Wie spät ist es?|Mach die Musik leiser|Schreib eine E-Mail an <900> meine Schwester|Such nach <800> einem Rezept für Apfelkuchen|Kannst du mir sagen <500> wie das Wetter morgen wird?|Erinnere mich daran dass <1000> ich den Arzt anrufen muss|Öffne die <900> Datei von gestern|Stell einen Timer auf <700> zehn Minuten|Übersetze das ins Englische und <800> schick es an Tom
Abre el navegador|Qué hora es?|Busca un vuelo a <800> Madrid|Escribe un correo para <900> mi jefe|Pon la música más baja|Quiero que <900> cierres todas las ventanas|Recuérdame que <1000> tengo que comprar pan|Cuánto cuesta el <700> tren a Sevilla?
Ouvre le navigateur|Quelle heure est-il?|Cherche un restaurant avec <900> une terrasse|Envoie un message à <800> Pierre|Mets un peu de <700> musique|Est-ce que tu peux <800> fermer cette fenêtre?|Je voudrais <900> écrire une lettre
Apri il browser|Che ore sono?|Cerca una ricetta per <800> il tiramisù|Scrivi a Marco che <1000> arrivo tardi|Metti la <700> musica più bassa` },
  'never finished': { open: true, say: `Send it to|Open the|Search for|Remind me to|Set the volume to|Turn off the|Write to Anna and tell her that|Rename it to|Translate this into|Book a table at|What is the capital of|Move this to the` },
};

/** @returns [{ kind, parts: ['Open the', 900, 'budget file'], whole, unseen, ...}] */
function said() {
  const out = [];
  for (const [kind, { say, ...how }] of Object.entries(KINDS)) say.split(/\n|\|/).map((s) => s.trim()).filter(Boolean).forEach((line, i) => {
    const parts = line.split(/\s*<(\d+)>\s*/).map((p, n) => (n % 2 ? Number(p) : p)).filter((p) => p !== '');
    for (let n = 1; n < parts.length; n++) if (typeof parts[n] === 'number' && typeof parts[n - 1] === 'number') parts.splice(n - 1, 2, parts[n - 1] + parts[n]), n--;
    out.push({ kind, parts, whole: parts.filter((p) => typeof p === 'string').join(' '), unseen: i % 3 === 2, rate: 1, ...how });
  });
  return out;
}

module.exports = { said, KINDS };
