'use strict';
// How well the gaps of a template are found: node test/templates-bench.js [--first]. Sixteen kinds of invented texts, each
// written five times with other words in the places in braces. One of the five is the text they select, the others are the
// earlier ones. The first eight kinds were used to build this, the other eight only to measure it.
const { align } = require('../src/main/templates/align');

const FAMILIES = [
  ['Hi {person:Paula|Peter|Anna|Lukas|Mia},\n\nthank you for your interest in {text:the garden house|a wooden shed|the small barn|our summer house|the blue door}. We are glad to offer it to {text:Miller Ltd|Brook & Sons|Hill Farm|Stone Bakery|Lake School} for {amount:$1,250.00|$980.00|$2,400.00|$3,150.00|$410.00}. The offer is valid until {date:October 13, 2026|September 2, 2026|August 21, 2026|July 7, 2026|May 30, 2026}.\n\nIf you have any questions, just call me.\n\nBest regards,\nTom'],
  ['Dear {person:Mr. Brown|Ms. Green|Mr. White|Ms. Gray|Mr. Black},\n\ninvoice number {text:2201|2214|2230|2251|2267} over {amount:€ 120.00|€ 89.50|€ 340.00|€ 75.00|€ 1,200.00} was due on {date:03.02.2026|14.03.2026|28.04.2026|09.05.2026|11.06.2026}. Perhaps it was forgotten. Please pay it by {date:17.02.2026|28.03.2026|12.05.2026|23.05.2026|25.06.2026}.\n\nKind regards,\nEva Stern'],
  ['Hello {person:Jonas|Sara|Emil|Lea|Ben},\n\nyour appointment is on {date:Monday, March 2|Tuesday, April 14|Friday, May 8|Thursday, June 11|Monday, July 6} at {text:9:30|14:00|11:15|8:45|16:30}. Please bring {text:your insurance card|the old papers|your passport|the signed form|two photos} and come ten minutes early.\n\nSee you then'],
  ['Order: {text:A-1001|A-1044|A-1102|A-1187|A-1230}\nCustomer: {person:Nora Field|Karl Wood|Ida Moss|Finn Reed|Olga Marsh}\nItem: {text:desk lamp|office chair|book shelf|desk lamp|door mat}\nPrice: {amount:$45.90|$129.00|$88.00|$45.90|$12.50}\nDelivery: {date:2026-03-02|2026-03-09|2026-04-01|2026-04-15|2026-05-04}\n\nThe goods stay ours until they are paid.'],
  ['Hi team,\n\nthis is the report for week {text:12|13|14|15|16}. We finished {text:the login page|the search box|the export|the new menu|the help texts} and fixed {text:4|7|2|9|5} bugs. Next week we work on {text:the search box|the export|the new menu|the help texts|the mobile view}. {text:Nobody is away.|Jan is away on Monday.|Nobody is away.|Mia is away all week.|Nobody is away.}\n\nThanks'],
  ['Dear {person:Oliver Lane|Emma Ford|Noah Hill|Ella Park|Theo Wells},\n\nwe confirm your room from {date:June 3, 2026|July 12, 2026|August 1, 2026|May 5, 2026|September 9, 2026} to {date:June 7, 2026|July 15, 2026|August 9, 2026|May 6, 2026|September 12, 2026} with {text:breakfast|half board|breakfast|breakfast|half board}. The price is {amount:€480|€390|€1,120|€95|€420} in total. Check-in starts at 3 pm.\n\nWe look forward to your stay.'],
  ['Hi {person:Marta|Chris|Nils|Vera|Paul},\n\nthanks for coming in on {date:Monday, May 4|Wednesday, May 6|Friday, May 8|Monday, May 11|Tuesday, May 12}. We liked talking to you about the job as {text:a cook|a driver|an accountant|a cook|a nurse}. We will tell you by {date:May 11|May 13|May 15|May 18|May 19} how we decide.\n\nAll the best'],
  ['Good morning {person:Ms. Winter|Mr. Sommer|Ms. Berg|Mr. Tal|Ms. Bach},\n\nyour car with the plate {text:B-AX 1201|M-LO 88|HH-ZZ 417|K-RT 90|S-UV 5521} is ready. We changed {text:the tires|the oil and the brakes|the battery|the front lights|the tires}. It comes to {amount:$320.00|$510.00|$180.50|$95.00|$320.00}. You can pick it up until {text:6 pm|5 pm|6 pm|6 pm|4 pm}.'],
  // --- measured only
  ['Dear {person:Clara|Hugo|Lena|Oskar|Ruth},\n\nplease find the minutes of our meeting on {date:January 12|February 9|March 9|April 13|May 11}. We agreed to {text:buy two printers|move the archive|hire a student|paint the hall|change the phone plan}. The next meeting is on {date:February 9|March 9|April 13|May 11|June 8} in room {text:204|118|204|301|204}.\n\nRegards,\nIda'],
  ['Hello {person:Mr. Vogel|Ms. Fuchs|Mr. Wolf|Ms. Hase|Mr. Baer},\n\nthe rent for {text:12 Oak Street|3 Mill Lane|45 High Road|7 Church Hill|22 Park Row} goes up from {amount:$900|$1,150|$780|$1,020|$640} to {amount:$950|$1,200|$820|$1,080|$675} a month on {date:January 1, 2027|March 1, 2027|February 1, 2027|April 1, 2027|May 1, 2027}. The rest of your contract stays as it is.\n\nYours, the house office'],
  ['Hi {person:Alex|Sam|Kim|Robin|Toni},\n\nyour parcel {text:7781204|7790311|7802235|7811190|7820404} left us today. It should be with you on {date:Thursday, October 8|Tuesday, October 13|Friday, October 16|Monday, October 19|Wednesday, October 21}. If nobody is there, the driver leaves it {text:with a neighbor|at the shop next door|with a neighbor|in the garage|with a neighbor}.\n\nHave a nice day'],
  ['Dear parents,\n\non {date:March 5, 2026|April 16, 2026|May 21, 2026|June 18, 2026|October 1, 2026} class {text:4b|5a|3c|6b|4b} goes to {text:the zoo|the science museum|the town library|the old castle|the theater}. We meet at {text:8:00|8:30|7:45|8:15|8:00} in front of the school. The trip costs {amount:$12.00|$8.50|$3.00|$10.00|$15.00} for each child. Please sign the form and give it back in time.\n\nThank you'],
  ['Project: {text:Harbor|Lighthouse|Meadow|Bridge|Orchard}\nStatus: {text:on time|late|on time|on time|late}\nBudget used: {amount:€12,400|€8,150|€22,000|€17,900|€5,300}\nNext step: {text:order the windows|find a new roofer|pour the floor|test the heating|plant the trees}\nContact: {person:Greta Lund|Milo Brand|Greta Lund|Ivo Klein|Milo Brand}\n\nMore about it on Friday.'],
  ['Hi {person:Nina|David|Julia|Simon|Laura},\n\nI’m out of the office from {date:July 6|August 10|December 21|April 6|May 25} to {date:July 17|August 21|December 31|April 10|May 29}. For anything urgent please write to {text:karl@example.com|office@example.com|jana@example.com|office@example.com|karl@example.com}. I answer everything else when I’m back.\n\nBest, Rosa'],
  ['Hello {person:Mrs. Adler|Mr. Falk|Mrs. Specht|Mr. Star|Mrs. Meise},\n\nthank you for your {text:donation|membership|help at the summer party|donation|letter}. With {amount:$50|$120|$25|$200|$75} we can {text:plant ten trees|repair the slide|buy new books|build a bench|feed the ducks}. A receipt for the tax office comes by mail.\n\nWarm regards from the park club'],
  ['Dear {person:Viktor|Amelie|Bruno|Celine|Dario},\n\nyour trial of {text:the Plus plan|the Team plan|the Plus plan|the Basic plan|the Plus plan} ends in {text:3|5|2|7|3} days, on {date:Nov 14, 2026|Nov 20, 2026|Dec 2, 2026|Dec 9, 2026|Dec 16, 2026}. After that it costs {amount:$9.99|$29.99|$9.99|$4.99|$9.99} a month. You can stop at any time with one click.\n\nThanks for trying it'],
];

function family(line) {
  const parts = line.split(/\{(\w+):([^}]*)\}/g), out = [];
  for (let k = 0; k < 5; k++) {
    let text = '';
    const gaps = [];
    for (let i = 0; i < parts.length; i += 3) { text += parts[i]; if (i + 2 < parts.length) { const v = parts[i + 2].split('|')[k]; gaps.push({ from: text.length, to: text.length + v.length, kind: parts[i + 1], all: parts[i + 2].split('|') }); text += v; } }
    out.push({ text, gaps });
  }
  return out;
}
function measure(list, earlier) {
  const sum = { gaps: 0, found: 0, kind: 0, extra: 0, exact: 0 }, bad = [];
  for (const [line] of list) for (let k = 0; k < 5; k++) {
    const all = family(line), it = all[k], others = all.filter((_, i) => i !== k).slice(0, earlier).map((x) => x.text), got = align(it.text, others), used = new Set();
    for (const g of it.gaps) {
      // Words that are the same in all of these texts can't be seen to change.
      const changes = others.length ? others.some((_, i) => g.all.filter((_, j) => j !== k)[i] !== g.all[k]) : true;
      if (!changes) continue;
      sum.gaps++;
      const hit = got.find((x) => x.from < g.to && x.to > g.from);
      if (!hit) { bad.push(`missed: ${it.text.slice(g.from, g.to)}`); continue; }
      used.add(hit);
      sum.found++;
      if (hit.from === g.from && hit.to === g.to) sum.exact++;
      if (hit.kind === g.kind || (g.kind === 'text' && hit.kind === 'choice')) sum.kind++;
      else bad.push(`${hit.kind} for ${g.kind}: ${it.text.slice(g.from, g.to)}`);
    }
    for (const x of got) if (!used.has(x) && !it.gaps.some((g) => x.from < g.to && x.to > g.from)) { sum.extra++; bad.push(`too much: ${it.text.slice(x.from, x.to)}`); }
  }
  return { ...sum, bad };
}

if (require.main === module) {
  const first = process.argv.includes('--first'), list = first ? FAMILIES.slice(0, 8) : FAMILIES.slice(8);
  for (const earlier of [4, 2, 1, 0]) {
    const at = performance.now(), r = measure(list, earlier);
    console.log(`${earlier} earlier: ${r.found} of ${r.gaps} gaps, ${r.exact} exactly, ${r.kind} with the right kind, ${r.extra} too many, ${((performance.now() - at) / 40).toFixed(1)} ms each`);
    if (first || process.argv.includes('--show')) console.log([...new Set(r.bad)].slice(0, 14).map((b) => `   ${b}`).join('\n'));
  }
}
module.exports = { FAMILIES, family, measure };
