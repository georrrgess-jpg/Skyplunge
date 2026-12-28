'use strict';
// The ready example on the empty page: a short guide for guests that two people have looked over. It opens without a key,
// a file or cost, with the sorting that the model would do ready made.
const { make } = require('../rules/pages');
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', W14 = 'http://schemas.microsoft.com/office/word/2010/wordml', W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
const LINES = [
  ['# A guide for our guests'], ['Welcome to the house by the lake. We are happy that {0:your} here. {1:The key is in the small box beside the door, and the code comes by mail on the day before you arrive.}'],
  ['# Mornings'], ['{2:Breakfast is served until ten.} Fresh bread hangs at the door from eight. {3:In the event that you require additional towels, it is requested that you make contact with the reception, which is staffed at all times during the hours of daylight.}'],
  ['# The boat'], ['{5:The boat is free for all guests.} {4:Children wear a life vest.} Please bring it back before dark.'], ['The path around the lake takes {6:about two hours}. {8:The view from the north side is worth every step.}'],
];
const NOTES = [
  ['Mira Holt', 'should be "you’re"'], ['Mira Holt', 'Lovely start, very clear.'], ['Jonas Weber', 'Is that still true on Sundays?'], ['Mira Holt', 'This is stiff. Can we say it the way we talk?'],
  ['Jonas Weber', 'Please add up to which age.'], ['Mira Holt', 'Delete this sentence, everybody will want it on the same day.'], ['Jonas Weber', 'three hours, I walked it last week'], ['Jonas Weber', 'Please keep this, the boat is why people come.', 5], ['Jonas Weber', 'Nice.'],
];
const ANSWER = { groups: [
  { id: 'c0', kind: 'small', after: null, reply: 'Fixed, thank you.', ask: '', clash: '' }, { id: 'c1', kind: 'praise', after: null, reply: 'Thank you!', ask: '', clash: '' },
  { id: 'c2', kind: 'question', after: null, reply: '', ask: 'Until when is breakfast served on Sundays?', clash: '' },
  { id: 'c3', kind: 'large', after: ['If you need more towels, just ask at the reception. Somebody is there all day.'], reply: 'Yes, it is much shorter now.', ask: '', clash: '' },
  { id: 'c4', kind: 'question', after: null, reply: '', ask: 'Up to which age do children wear a life vest?', clash: '' },
  { id: 'c5', kind: 'opinion', after: ['The boat is free for all guests who have put their names on the list.'], reply: 'It stays, but with a list, so that everybody gets a turn.', ask: '', clash: 'Mira Holt wants the sentence gone, Jonas Weber wants to keep it.' },
  { id: 'c6', kind: 'small', after: ['The path around the lake takes about three hours.'], reply: 'Changed to three hours, thanks for checking.', ask: '', clash: '' }, { id: 'c8', kind: 'praise', after: null, reply: '', ask: '', clash: '' },
], opposed: [] };
const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function example() {
  const run = (t) => (t ? `<w:r><w:t xml:space="preserve">${x(t)}</w:t></w:r>` : ''), kids = (id) => NOTES.flatMap((n, i) => (i === id || n[2] === id ? [i] : [])), para = (i) => `4A0000${String(10 + i)}`;
  const line = (s) => s.split(/(\{\d+:[^}]*\})/).map((part) => {
    const m = /^\{(\d+):([^}]*)\}$/.exec(part);
    if (!m) return run(part);
    const all = kids(+m[1]);
    return all.map((i) => `<w:commentRangeStart w:id="${i}"/>`).join('') + run(m[2]) + all.map((i) => `<w:commentRangeEnd w:id="${i}"/><w:r><w:commentReference w:id="${i}"/></w:r>`).join('');
  }).join('');
  const body = LINES.map(([s]) => (s.startsWith('# ') ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run(s.slice(2))}</w:p>` : `<w:p>${line(s)}</w:p>`)).join('');
  const over = (p, t) => `<Override PartName="/word/${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`, rel = (i, t, to) => `<Relationship Id="rId${i}" Type="${t}" Target="${to}.xml"/>`, P = 'http://schemas.openxmlformats.org/package/2006/';
  const data = make({
    '[Content_Types].xml': `<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${over('document', 'document.main')}${over('styles', 'styles')}${over('comments', 'comments')}${over('commentsExtended', 'commentsExtended')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="${P}relationships">${rel(1, R + '/officeDocument', 'word/document')}</Relationships>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="${P}relationships">${rel(1, R + '/styles', 'styles')}${rel(2, R + '/comments', 'comments')}${rel(3, 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended', 'commentsExtended')}</Relationships>`,
    'word/document.xml': `<w:document xmlns:w="${W}"><w:body>${body}<w:sectPr/></w:body></w:document>`,
    'word/styles.xml': `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style></w:styles>`,
    'word/comments.xml': `<w:comments xmlns:w="${W}" xmlns:w14="${W14}">${NOTES.map(([who, text], i) => `<w:comment w:id="${i}" w:author="${who}" w:date="2027-03-0${2 + Math.floor(i / 3)}T1${i}:20:00Z" w:initials="${who[0]}"><w:p w14:paraId="${para(i)}">${run(text)}</w:p></w:comment>`).join('')}</w:comments>`,
    'word/commentsExtended.xml': `<w15:commentsEx xmlns:w15="${W15}">${NOTES.map((n, i) => `<w15:commentEx w15:paraId="${para(i)}"${n[2] === undefined ? '' : ` w15:paraIdParent="${para(n[2])}"`} w15:done="0"/>`).join('')}</w15:commentsEx>`,
  });
  return { name: 'Guide for guests.docx', kind: 'docx', data, stamp: 'example', example: true, answer: ANSWER };
}
module.exports = { example };
