'use strict';
// The ready example on the empty page: a short lease in two versions. It opens without a key, without cost and without
// a file, and shows every kind of change there is.
const { createHash } = require('node:crypto');
const LINES = [
  ['Lease agreement'],
  ['This agreement is made between the owner of the house and the tenant named on the last page. It begins on March 1, 2027 and runs for 12 months.', 'This agreement is made between the owner of the house and the tenant named on the last page. It begins on March 1, 2027 and runs for 24 months.'],
  ['Rent'],
  ['The rent is $1,200 a month. It is paid by the third day of each month.', 'The rent is $1,350 a month. It is paid by the third day of each month.'],
  ['The deposit is two months of rent and is kept in an account of its own.'],
  ['Notice'],
  ['Either side may end the agreement in writing. A letter is answered within three days.', 'Either side may end the agreement in writing. A letter is answered within ten days.'],
  ['Living here'],
  ['Pets are allowed.', 'Pets are not allowed.'],
  ['The tenant may paint the walls in any color and leaves them as they are.', 'The tenant may paint the walls in any color and paints them white before moving out.'],
  ['Small repairs up to $100 are for the tenant to pay.'],
  [null, 'The garden is shared by all tenants of the house.'],
  ['The key to the bicycle room is handed over on the first day.', null],
  ['Both sides have read this agreement and received a copy.'],
];
/** @returns the two versions as sources of ./read.js, with their text in place of a file */
function example() {
  return ['Lease, March.txt', 'Lease, April.txt'].map((name, i) => {
    const data = Buffer.from(LINES.map((l) => (l.length === 1 ? l[0] : l[i])).filter(Boolean).join('\n\n'));
    return { name, kind: 'txt', data, time: Date.UTC(2027, 1 + i, 3, 9), stamp: createHash('sha256').update(data).digest('hex'), example: true };
  });
}
module.exports = { example };
