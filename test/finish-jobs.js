'use strict';
// Sixty short tasks with hand-written examples and a held-out continuation.
// Each entry is a name and 3+ rows. A pipe separates columns. The last
// column is the intended answer and is never part of a rule's input.
const cases = [
  ['Packing labels','north dock|NORTH DOCK','south dock|SOUTH DOCK','gate b|GATE B','yard 3|YARD 3'],
  ['Normalize product codes','Ex-80|EX-80','pr120|PR120','kg9s|KG9S'],
  ['Lowercase login names','BlueSky|bluesky','CloudOne|cloudone','Meadow12|meadow12'],
  ['Photo tags','MOUNTAIN|mountain','WALK|walk','SUNSET|sunset','BEACH|beach'],
  ['Capitalize menu','red curry|Red Curry','lemon tea|Lemon Tea','honey cake|Honey Cake'],
  ['Book catalog','the LONG road|The Long Road','OPEN sky|Open Sky','the quiet river|The Quiet River'],
  ['Clean import spacing','  city  hall |city hall',' unit  42|unit 42','a    b   c |a b c'],
  ['Trim barcode labels','  0010|0010','  0048|0048','  0093|0093'],
  ['Meeting initials','Ada Green|AG','John Park|JP','Kat M Li|KML'],
  ['Project initials','school bus|SB','fire station|FS','open water course|OWC'],
  ['First name','Maya Lee|Maya','Dean Snow|Dean','Ren Sky|Ren','Kim Lane|Kim'],
  ['Family name','Mina Li|Li','Sam Roy|Roy','Ali D Khan|Khan'],
  ['Part suffix','EQ-78|78','AB-12|12','CD-4-90|90'],
  ['Branch from SKU','A.404.8|A','B.235.7|B','C.003.6|C'],
  ['Mail host','me@example.org|example.org','info@example.net|example.net','team@example.com|example.com'],
  ['Mail alias','events@example.org|events','west@example.net|west','press@example.com|press'],
  ['City from address','4 Main, Reno, NV|Reno','3 Canal, Durham, NC|Durham','7 Hill, Aspen, CO|Aspen'],
  ['Campaign year','push_2024_april|2024','deal_2023_june|2023','kick_2025_fall|2025'],
  ['Folder basename','public/leaf.png|leaf.png','drafts/tree.png|tree.png','book/pages/sun.png|sun.png'],
  ['File extension','apples.jpg|jpg','report.pdf|pdf','report.final.docx|docx'],
  ['Return warehouse','East: Rack 3|East','North: Bin 1|North','Dock: Bay 7|Dock'],
  ['Ticket reference','site - 002 - slow|002','app - 008 - reset|008','app - 023 - help|023'],
  ['Address book','Sol|Park|Sol Park','Tim|Lee|Tim Lee','Tia|Singh|Tia Singh'],
  ['Library sort keys','Joe|Hunt|Hunt, Joe','Jay|Frost|Frost, Jay','Sam|Hill|Hill, Sam'],
  ['Route labels','LHR|FCO|LHR-FCO','SEA|LAX|SEA-LAX','SFO|YVR|SFO-YVR'],
  ['Invoice identifier','AB|012|AB012','BQ|208|BQ208','ZC|940|ZC940'],
  ['Path from columns','Music|one.ogg|Music/one.ogg','Art|two.png|Art/two.png','Docs|help.txt|Docs/help.txt'],
  ['Class roster','Mia|K|Lane|Mia K Lane','Finn|U|Pond|Finn U Pond','Andy|B|Snow|Andy B Snow'],
  ['Product keys','RED|XL|1|RED_XL_1','GRN|S|7|GRN_S_7','BLU|M|2|BLU_M_2'],
  ['Club account','chair|example.org|chair@example.org','lead|example.com|lead@example.com','news|example.net|news@example.net'],
  ['Pick list','Salt|2|bags|2 bags Salt','Lime|4|boxes|4 boxes Lime','Rice|8|cups|8 cups Rice'],
  ['City and state','Akron|OH|Akron, OH','Madison|WI|Madison, WI','Tampa|FL|Tampa, FL'],
  ['US receipts','11/24/2025|2025-11-24','3/23/2026|2026-03-23','2/1/2026|2026-02-01'],
  ['UK bookings','21/04/2026|2026-04-21','30/12/2026|2026-12-30','08/11/2027|2027-11-08'],
  ['Ambiguous days','02/02/2026|2026-02-02','04/04/2026|2026-04-04','11/12/2026|2026-11-12'],
  ['Supplier dates','2024-02-29|29.02.2024','2025-05-31|31.05.2025','2026-01-01|01.01.2026'],
  ['Make US dates','2026.01.21|01/21/2026','2026.10.04|10/04/2026','2026.11.07|11/07/2026'],
  ['International export','02-28-2026|28/02/2026','12-31-2026|31/12/2026','01-07-2027|07/01/2027'],
  ['Reformat appointment','17.1.2026|2026/01/17','29.9.2026|2026/09/29','2.2.2027|2027/02/02'],
  ['Calendar compact','2026-04-05|20260405','2026-06-06|20260606','2026-10-07|20261007'],
  ['Stock numbers','apple|B-009','pear|B-010','berry|B-011','orange|B-012'],
  ['Course order','intro|1','history|2','practice|3','quiz|4'],
  ['House numbers','Lake|120','Grove|122','Fox|124'],
  ['Photo sequence','desk|IMG_001.png','store|IMG_002.png','closet|IMG_003.png'],
  ['Slide order','opening|Slide 10','summary|Slide 20','questions|Slide 30'],
  ['Countdown','stage A|6 days','stage B|5 days','stage C|4 days'],
  ['Delivery zones','WA|OR|Portland|Seattle','OR|NY|Albany|Portland','NY|WA|Seattle|Albany'],
  ['Currency codes','EUR|USD|Dollar|Euro','JPY|EUR|Euro|Yen','USD|JPY|Yen|Dollar'],
  ['Stock price','M2|M1|8|9','M3|M2|9|3','M1|M3|3|8'],
  ['Team names','B|C|Red|Blue','C|A|Green|Red','A|B|Blue|Green'],
  ['Bin locations','tape|glue|R1|R3','glue|pens|R2|R1','pens|tape|R3|R2'],
  ['Lookup region in reverse','East|70|West|20','West|12|North|70','North|20|East|12'],
  ['Folder · scans','bill.pdf|Bills','rent.pdf|Bills','heat.PDF|Bills'],
  ['Folder · pictures','blue.jpg|Photos','red.PNG|Art','sun.JPG|Photos','moon.png|Art'],
  ['Folder · exports','old.csv|Tables','notes.txt|Notes','new.csv|Tables','tasks.txt|Notes'],
  ['Folder · media','read.ogg|Sound','intro.mp4|Clips','last.mp4|Clips'],
  ['Folder · more image types','trip.jpg|Photos','view.png|Photos','dog.jpeg|Photos'],
  ['Clean up phone separators','555-0110|5550110','555-0198|5550198','555-0102|5550102'],
  ['Repeat a label around titles','Lake|[Lake]','Grain|[Grain]','Winter|[Winter]'],
  ['Project code prefix','RED013|RED','SUN087|SUN','MIX099|MIX'],
];
function score() {
  const { infer } = require('../src/main/daily/pattern');
  return cases.map(([name,...lines]) => {
    const rows = lines.map((s) => s.split('|')), expected = rows.map((r) => r.pop());
    const edits = expected.slice(0,2).map((after,i) => ({i,after}));
    const options = infer(rows,edits,name.startsWith('Folder ·'));
    const fits = options.some((x) => x.results.every((s,i) => s === expected[i]));
    const verdict = !options.length ? 'no rule' : fits ? options.length === 1 ? 'exact' : 'ask' :
      options.some((x) => x.results.includes(null)) ? 'stopped' : 'wrong';
    return {name,verdict};
  });
}
if (require.main === module) {
  const result = score();
  console.table(result.filter((x) => x.verdict !== 'exact'));
  console.log(result.length,Object.fromEntries(Object.entries(Object.groupBy(result,x => x.verdict)).map(([k,v]) => [k,v.length])));
}
module.exports = { score };
