'use strict';
// A pretend month in front of a PC for Rewind: what somebody had open, and how they ask for it later,
// half remembered, misspelled, by a day or by a word. Used by rewind-finds.test.js.
const NOW = new Date(2026, 11, 23, 15, 0).getTime(); // a Wednesday
const MIN = 60e3;

// key | days ago | hour | minutes | app | title | address or file | first words
const THINGS = `
heat|1|10.2|34|Chrome|Heat pump costs in 2026: what you really pay - Energy Guide|https://energyguide.org/guides/heat-pumps-cost|What an air source heat pump costs to install and to run, with grants and examples for older houses
heatsearch|1|10.0|2|Chrome|heat pump cost older house - Google Search|https://www.google.com/search?q=heat+pump+cost+older+house|About 12,300,000 results
heatvideo|3|20.5|18|Chrome|I installed a heat pump myself. Was it worth it? - YouTube|https://www.youtube.com/watch?v=hp1|Subscribe Share Save 212K views
youtube|1|21.0|3|Chrome|YouTube|https://www.youtube.com/|Home Shorts Subscriptions
socks|1|16.1|5|Chrome|Merino wool socks, three pairs - Nordic Knit Co|https://nordicknit.com/products/merino-socks|Warm merino socks for winter in grey, navy and rust. Free returns
boots|2|19.4|11|Chrome|Women's waterproof hiking boots | TrailHouse|https://trailhouse.com/shop/womens-hiking-boots|Leather hiking boots with a grippy sole. Size guide. Reviews
bootsreview|9|21.1|14|Chrome|The 7 best hiking boots of 2026, tested on real trails|https://outsidelab.com/best-hiking-boots|We walked 900 miles to find the best boots for wet and rocky trails
lasagna|6|17.5|42|Chrome|Grandma's Lasagne al Forno Recipe - Sunday Table|https://sundaytable.com/recipes/lasagne-al-forno|Ingredients: minced beef, tomatoes, béchamel, parmesan. Bake for 45 minutes
curry|12|18.2|25|Chrome|Easy chickpea curry (30 minutes) - Cook With Mia|https://cookwithmia.com/chickpea-curry|One pot, coconut milk, spinach and spices
bread|20|11.0|31|Chrome|No-knead sourdough bread for beginners|https://breadnotes.net/no-knead-sourdough|Starter, flour, water, salt and time. Bake it in a dutch oven
flatlisbon|4|22.0|21|Chrome|Bright 2-bedroom apartment in Alfama, Lisbon - Stayfinder|https://stayfinder.com/rooms/88213|Entire flat hosted by Marta. Balcony with a river view, washing machine, wifi
flights|4|21.3|16|Chrome|Zurich to Lisbon, 12 Feb to 18 Feb - SkyCompare|https://skycompare.com/flights/zrh/lis/0212/0218|Direct from CHF 184. TAP Air Portugal, Swiss
lisbonguide|5|20.0|12|Chrome|3 days in Lisbon: the perfect itinerary|https://wanderpages.com/lisbon-3-days|Day one: Alfama and the castle. Tram 28, pastéis de nata, viewpoints
bankrates|8|12.5|9|Chrome|Mortgage rates today, December 15 - RateWatch|https://ratewatch.com/mortgage|Current average rates for 10 and 15 year fixed loans
jobpost|2|9.3|13|Edge|Senior Product Designer at Halden - Careers|https://careers.halden.io/jobs/4471|You will shape our mobile app with a small team. Hybrid in Basel. Apply by January 10
linkedin|2|9.0|7|Edge|(12) Feed | LinkedIn|https://www.linkedin.com/feed/|Start a post
teeth|11|8.3|6|Chrome|Dr. Amsler Dental Practice - Book an appointment|https://amsler-dental.ch/appointments|Choose a time for a check-up or cleaning
laptop|7|19.0|22|Chrome|ThinkBook 14 G7 review: a quiet, light laptop - NotebookLab|https://notebooklab.com/reviews/thinkbook-14-g7|Battery life, screen, keyboard and noise measured
laptopshop|7|19.5|8|Chrome|ThinkBook 14 G7, 32 GB - TechDepot|https://techdepot.com/p/thinkbook-14-g7|In stock. Delivery tomorrow. 1,149.00
whales|10|22.4|49|Chrome|Why whales sing: the deep sea explained - YouTube|https://www.youtube.com/watch?v=wh4|A documentary about humpback whales and their songs
guitar|15|20.8|27|Chrome|Learn fingerpicking in 10 minutes | Beginner Guitar Lesson - YouTube|https://www.youtube.com/watch?v=gt9|Fingerstyle pattern for beginners, slow and with tabs
jazz|1|22.1|55|Chrome|Rainy night jazz, 3 hours of soft piano - YouTube|https://www.youtube.com/watch?v=jz3|Relaxing music for work and study
redditdog|3|22.9|8|Chrome|Our rescue dog is scared of the stairs, any tips? : r/dogs|https://www.reddit.com/r/dogs/comments/st1/|He freezes on the first step. We tried treats
vet|3|11.1|4|Chrome|Opening hours - Seefeld Animal Clinic|https://seefeld-vet.ch/hours|Monday to Friday 8 to 18. Emergency number
pythonsort|2|14.2|6|Chrome|python - How do I sort a list of dictionaries by a value? - Stack Overflow|https://stackoverflow.com/questions/72899|The sorted() function takes a key= parameter
regex|5|15.4|17|Chrome|regex101: build, test, and debug regex|https://regex101.com/|Regular expression. Test string. Explanation
cssgrid|16|10.0|19|Chrome|A complete guide to CSS Grid Layout|https://layoutnotes.dev/css-grid|Grid container, tracks, areas, gaps
invoiceact|14|10.6|38|Excel|Expenses 2026.xlsx|C:\\Users\\me\\Documents\\Money\\Expenses 2026.xlsx|Date Vendor Category Amount Rent Groceries Fuel
budget|2|11.0|63|Excel|Household budget.xlsx|C:\\Users\\me\\Documents\\Money\\Household budget.xlsx|January February March income rent savings
budgetold|22|11.0|20|Excel|Household budget 2025.xlsx|C:\\Users\\me\\Documents\\Money\\Archive\\Household budget 2025.xlsx|January February March income rent
lease|13|9.8|15|Acrobat|Lease agreement Bergstrasse 14.pdf|C:\\Users\\me\\Documents\\Flat\\Lease agreement Bergstrasse 14.pdf|The landlord rents to the tenant the flat on the second floor. Notice period three months. Deposit
cv|2|9.6|47|Word|CV_Lena_2026_final2.docx|C:\\Users\\me\\Documents\\Job\\CV_Lena_2026_final2.docx|Work experience. Education. Languages. Skills
cover|2|10.4|29|Word|Cover letter Halden.docx|C:\\Users\\me\\Documents\\Job\\Cover letter Halden.docx|Dear hiring team, I would like to join Halden as a product designer
pitch|8|14.0|71|PowerPoint|Q1 roadmap pitch.pptx|C:\\Users\\me\\Documents\\Work\\Q1 roadmap pitch.pptx|Goals for the first quarter. Timeline. Risks. Budget
minutes|1|14.0|38|Word|Meeting notes 22 December.docx|C:\\Users\\me\\Documents\\Work\\Meeting notes 22 December.docx|Present: Tom, Aisha. Decisions: launch moved to March. Actions
biology|6|15.0|44|Acrobat|Chapter 7 - Cellular respiration.pdf|C:\\Users\\me\\Documents\\Uni\\Chapter 7 - Cellular respiration.pdf|Glycolysis, the Krebs cycle and the electron transport chain
essay|9|16.0|90|Word|Essay draft Weimar Republic.docx|C:\\Users\\me\\Documents\\Uni\\Essay draft Weimar Republic.docx|The hyperinflation of 1923 destroyed the savings of the middle class
wiki|9|15.5|12|Chrome|Hyperinflation in the Weimar Republic - Wikipedia|https://en.wikipedia.org/wiki/Hyperinflation_in_the_Weimar_Republic|A period of hyperinflation in Germany between 1921 and 1923
photoshop|18|13.0|52|Photoshop|birthday-card.psd @ 100% (RGB/8)||
slack|1|9.0|80|Slack|general - Halden workspace||
steam|5|21.5|120|Steam|Stardew Valley||
calc|3|10.0|2|Calculator|Calculator||
gmail|0|9.1|12|Chrome|Inbox (4) - lena@example.com - Gmail|https://mail.google.com/mail/u/0/|Primary Promotions Social
gcal|0|9.4|5|Chrome|Google Calendar - Week of December 21, 2026|https://calendar.google.com/calendar/u/0/r|Monday Tuesday Wednesday
parcel|0|11.3|4|Chrome|Track your parcel 9940 2211 - SwiftPost|https://swiftpost.ch/track/99402211|Out for delivery. Expected today between 14:00 and 17:00
solar|0|13.5|15|Chrome|Balcony solar panels: are they worth it? - Consumer Lab|https://consumerlab.org/balcony-solar|Plug-in solar for renters. Cost, yield and rules
news|0|12.9|9|Chrome|Snow expected on Christmas Eve across the Alps - Morning Post|https://morningpost.com/weather/snow-christmas|Up to 30 cm above 800 metres
weather|1|8.0|2|Chrome|Zurich weather - 14 day forecast|https://meteoview.com/zurich|Cloudy, 3 degrees
passport|17|12.0|10|Chrome|Renew your passport online - City of Zurich|https://stadt-zuerich.ch/passport-renewal|You need a photo and your old passport. Fee CHF 140
insurance|19|17.0|23|Chrome|Compare health insurance premiums 2027 - Premium Finder|https://premiumfinder.ch/2027|Deductible 300 or 2500. Models: family doctor, telemedicine
gym|21|18.5|6|Chrome|Membership prices - Boulder Hall West|https://boulderhallwest.ch/prices|Monthly 89, yearly 790, students 640
gift|6|12.2|14|Chrome|32 thoughtful gift ideas for dads who have everything|https://giftnotes.com/dads|From a pocket knife to a star map
gift2|0|10.6|8|Chrome|Personalised star map poster - Skyprint|https://skyprint.com/star-map|Choose a place and a night. Framed or rolled
crypto|24|23.0|9|Chrome|Bitcoin price today - CoinTable|https://cointable.com/bitcoin|Market cap, volume
concert|7|20.3|12|Chrome|The Paper Kites live in Zurich, 14 March 2027 - TicketNest|https://ticketnest.com/e/paper-kites-zurich|Doors 19:00. Standing CHF 48
spanish|13|19.0|33|Chrome|Spanish past tense explained: preterite vs imperfect - Lingua Path|https://linguapath.com/spanish/preterite-imperfect|When to use the preterite and when the imperfect, with exercises
plants|10|10.5|7|Chrome|Why are my monstera leaves turning yellow?|https://houseplanthelp.com/monstera-yellow-leaves|Too much water is the most common reason
sofa|14|21.0|19|Chrome|SÖDERLUND 3-seat sofa, dark green - Furnica|https://furnica.com/p/soderlund-3-seat|Removable cover, washable. Delivery in 2 weeks
taxes|12|13.0|28|Chrome|Tax return 2026: deadlines and deductions - Canton Zurich|https://zh.ch/taxes/return-2026|Due on March 31. You can ask for more time online
github|1|13.0|26|Chrome|Pull request #482: fix login redirect - halden/app|https://github.com/halden/app/pull/482|Files changed 4. Review required
figma|2|15.0|58|Figma|Onboarding flow v3||
knitting|11|20.0|36|Chrome|How to knit a hat for beginners, step by step - Woolly Corner|https://woollycorner.com/knit-a-hat|Cast on 88 stitches. Ribbing for 5 cm
`.trim().split('\n').map((l) => {
  const [key, back, hour, minutes, app, title, where, text] = l.split(/\|(?! LinkedIn| TrailHouse| Beginner)/);
  return { key, back: Number(back), hour: Number(hour), minutes: Number(minutes), app, title: title.replace(/\|/g, '|'), where: (where || '').replace(/\\\\/g, '\\'), text: text || '' };
});

// How people ask, and which of it they mean.
const ASKED = `
what was that site I had open yesterday morning about heat pumps|heat
find that page about what heat pumps cost I was reading|heat
what was that video about the heat pump I watched|heatvideo
which website did I have open yesterday about socks|socks
open that sock shop I was looking at yesterday|socks
what was the shop with the merino soks I had open|socks
find those hiking boots I was looking at on monday|boots
what was that article about the best hiking boots I read|bootsreview
where's that lasagna recipe I had open last week|lasagna
find that lasagnia recipe I saw|lasagna
what was the chickpea recipe I was looking at|curry
find the bread recipe I was reading a few weeks ago|bread
what was that apartment in lisbon I was looking at|flatlisbon
show me the flat in Alfama I found|flatlisbon
open the flights I was looking at on saturday|flights
what was that page with the flights to lisbon I had open|flights
find the lisbon itinerary I read|lisbonguide
what was that mortgage page I had open last week|bankrates
what was the job I was looking at on monday|jobpost
find that designer job at halden I saw|jobpost
which dentist did I look at|teeth
what was the site of that dentist I had open|teeth
find the review of that laptop I read last week|laptop
where was that laptop I found in stock|laptopshop
what was that documentary about whales I watched|whales
what was that youtube video about wales singing I watched|whales
find the guitar lesson I was watching|guitar
what was the jazz video I had on last night|jazz
what was that reddit post about the dog and the stairs I read|redditdog
what were the opening hours of the vet I looked at|vet
find that stack overflow page about sorting a list I had open|pythonsort
what was that regex site I was using|regex
find that css grid guide I was reading|cssgrid
open the expenses sheet I was working on|invoiceact
what spreadsheet did I have open on monday|budget
when did I last open the budget|budget
find the lease I was reading|lease
find that rental contract I had open|lease
which document was I working on yesterday afternoon|minutes
open the cv I was working on|cv
find my resume I was editing on monday|cv
find the cover letter I was working on|cover
what was that powerpoint I was working on last week|pitch
open the presentation about the roadmap I was working on|pitch
which pdf did I read last week about respiration|biology
find the essay I was writing about weimar|essay
find that wikipedia article about hyperinflation I read|wiki
what was that page about renewing my passport I had open|passport
what was that site for comparing health insurance I used|insurance
find the climbing hall prices I looked at|gym
what was the page with gift ideas for my dad I was reading|gift
what was that star map site I had open this morning|gift2
find those concert tickets I was looking at last week|concert
what was that spanish grammar page I was reading|spanish
what was that site about the yellow leaves on my plant I read|plants
find that green couch I was looking at|sofa
what was that tax page I had open|taxes
find the pull request I was looking at yesterday|github
what was that knitting page I had open|knitting
what was that solar thing I was reading today|solar
where can I track my package, I had that page open this morning|parcel
what was the site about the snow I had open earlier today|news
when did I last look at the bitcoin price|crypto
what was that thing about cellular resperation I was reading|biology
find the furnica page I had open|sofa
open the skycompare tab I had open|flights
what did I have open yesterday at 2 pm|minutes
what was I working on on monday at 11|budget
what was I looking at on sunday evening|heatvideo
what was I reading an hour and a half ago|solar
`.trim().split('\n').map((l) => l.split('|'));

const at = (back, hour) => { const d = new Date(NOW); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 0, Math.round(hour * 60)).getTime(); };

/** Puts all of it into a store, and as many other pages as wanted. @returns { id of a title: key } */
function fill(store, more = 0) {
  const keys = new Map();
  for (const x of THINGS) {
    const page = /^https?:/.test(x.where), from = at(x.back, x.hour);
    const what = { kind: page ? 'page' : x.where ? 'file' : 'window', app: x.app, title: x.title, text: x.text, ...(page ? { url: x.where } : x.where ? { file: x.where } : {}) };
    store.add(what, from, from + x.minutes * MIN);
    keys.set(x.title, x.key);
  }
  // Days are full of pages that nobody asks about.
  const WHO = 'Harbor,Juniper,Quartz,Maple,Orbit,Saffron,Tundra,Velvet,Willow,Zephyr'.split(','), WHAT = 'weekly update,team page,sign in,release notes,account settings,search results,order overview,help centre,forum thread,dashboard'.split(',');
  for (let i = 0; i < more; i++) {
    const from = at(i % 28, 8 + ((i * 7) % (i % 28 ? 130 : 50)) / 10);
    store.add({ kind: 'page', app: 'Chrome', title: `${WHO[i % 10]} ${WHAT[(i * 3 + Math.floor(i / 10)) % 10]} ${i}`, url: `https://${WHO[i % 10].toLowerCase()}.example.com/p/${i}`, text: `Page ${i} of ${WHO[(i + 3) % 10]}. Overview, details and settings for the ${WHAT[i % 10]}` }, from, from + (1 + (i % 9)) * MIN);
  }
  return keys;
}

module.exports = { NOW, THINGS, ASKED, fill };
