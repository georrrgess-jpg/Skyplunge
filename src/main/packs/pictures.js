'use strict';
// How the richer kinds of diagram are written. They are understood by packs/drawing.js;
// this only tells the model of them when a request sounds as if one would help.
module.exports = {
  order: 41,
  when: /\b(?:charts?|graphs?|plot|(?:show|see|picture|visual\w*|understand|stands? out|look at) .{0,40}\b(?:data|csv|spreadsheet)|what if|calculat\w+|loan|mortgage|repay\w*|interest|savings?|budget|invest\w*|afford|formula|equation|theorem|heat ?map|sankey|money (?:flow|go(?:es)?)|options?|pros and cons|should i|decide|decision|before and after|annotate|sparklines?|layers?)\b/i,
  section: `# More kinds
diagram data [KIND] [clipboard|selection|FILE.csv]   charts the table in front unread, and sums it up
calc: | Rate: 5%, 1%-9%   | = Yearly: Loan * Rate   | line Yearly over Rate
sankey: | Pay -> Rent: 1200
heat, sparks, layers, cards: | Basic: $9, 1 user
decide: | Sue -> Win 30%: $90,000
before: | Time: 9 -> 4 days
formula: | a^2 + b^2 = c^2
shot: | 120 340: note on the screenshot`,
  ops: {},
};
