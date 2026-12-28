'use strict';
// Ten invented Word documents of 5 to 60 comments, with what is known about each comment beside it: the words it hangs on,
// its sentence, its replies, what it asks for, and who it contradicts. Built here, so that the truth does not come from the
// reader that is tested. Documents 1 to 5 speak in one set of wordings, 6 to 10 in another.
const { make } = require('../src/main/rules/pages');
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', W14 = 'http://schemas.microsoft.com/office/word/2010/wordml', W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PEOPLE = ['Mira Holt', 'Jonas Weber', 'Priya Nair', 'Tom Ellery'];

const NOUNS = ['library', 'workshop', 'garden', 'museum', 'kitchen', 'ferry', 'school', 'market', 'bakery', 'harbor', 'theater', 'clinic', 'studio', 'depot', 'archive', 'orchard'];
const FRAMES = [
  (n, i) => `The ${n} opened its doors in ${1960 + i} and has been busy ever since.`, (n) => `Most visitors come to the ${n} in the early morning, when the light is best.`, (n, i) => `We expect the new wing of the ${n} to cost $${12 + i},500 and to take four months.`,
  (n) => `Dr. Lane looks after the ${n}, and she answers every letter herself.`, (n) => `A small team keeps the ${n} running, e.g. on public holidays.`, (n) => `Nobody could say why the ${n} was so quiet that week.`, (n, i) => `The report on the ${n} lists ${i + 3} open points, none of them urgent.`,
];
/** One comment: how it is said, on which words, and what is known about it. */
const SAY = [
  { // what documents 1 to 5 say
    swap: (a, b) => [`Change "${a}" to "${b}".`, `“${b}” instead of “${a}”`, `${a} -> ${b}`, `Please replace '${a}' with '${b}'.`],
    drop: ['Delete this word.', 'Please remove this.', 'Not needed.'], praise: ['Nice!', 'Great example.', 'I really like this sentence.', 'Well put.'],
    ask: ['Where does this number come from?', 'Is this still true?', 'Do we want to say this in public?'], large: ['This is hard to follow. Please rewrite it so that a newcomer understands it.', 'Add one sentence on what this means for the visitors.', 'Split this up, it says two things at once.'],
    done: ['Done.', 'Fixed, thanks.', 'Changed.'], clash: [['Too long, please shorten this.', 'I would expand this and add an example.'], ['Remove this sentence, it adds nothing.', 'Please keep this, it is the heart of the page.'], ['This sounds too casual.', 'This is too formal for our readers.']], note: ['This paragraph belongs further up.', 'Check the tone here.'],
  }, { // and what 6 to 10 say
    swap: (a, b) => [`should be "${b}"`, `Typo: "${a}" should be "${b}"`, `Use “${b}” here`, `"${b}" rather than "${a}".`],
    drop: ['cut this', 'Redundant.', 'Take this out please'], praise: ['Love it', 'Excellent, very clear.', 'Agreed.', 'Looks good to me'],
    ask: ['Who decided this?', 'Can we back this up?', 'Have we asked them about it?'], large: ['I stumbled here. Can you phrase it in a simpler way and say who is meant.', 'The reason is missing, please add it.', 'Merge this with the point before.'],
    done: ['Corrected.', 'Already done', 'updated the text'], clash: [['Could be tightened a lot.', 'More detail would help here.'], ['Drop this.', 'Leave this as it is, please.'], ['Please soften this a little.', 'Make this stronger.']], note: ['Not sure about the order of these.', 'The link to the plan is unclear.'],
  }];
const COUNTS = [5, 8, 12, 18, 26, 9, 15, 33, 45, 60];

function draw(seed) { let s = seed; return (n) => { s = (s * 48271) % 2147483647; return s % n; }; }
/** @param n 1 to 10 @returns { name, bytes, truth: { comments, texts } } */
function document(n) {
  const rnd = draw(n * 7919 + 13), want = COUNTS[n - 1], say = SAY[n > 5 ? 1 : 0], google = n === 4 || n === 8, plain = n === 2, pick = (l) => l[rnd(l.length)];
  const body = [], notes = [], extra = [], truth = [], texts = [];
  let id = 0, change = 900, sentence = 0, count = 0;
  const para = () => (0x10000000 + n * 65536 + id).toString(16).toUpperCase().padStart(8, '0');
  const next = () => { const i = sentence++; return FRAMES[i % FRAMES.length](NOUNS[(i * 5 + n) % NOUNS.length], i); };
  const run = (t, look = '') => (t ? `<w:r>${look && `<w:rPr>${look}</w:rPr>`}<w:t xml:space="preserve">${x(t)}</w:t></w:r>` : '');
  /** A run that Word has cut up in the middle, as it does after every second keystroke. */
  const runs = (t) => { if (t.length < 9 || rnd(3)) return run(t); const k = 3 + rnd(t.length - 6); return run(t.slice(0, k), rnd(2) ? '<w:b/>' : '') + '<w:proofErr w:type="spellStart"/>' + run(t.slice(k)); };
  function note(who, text, parent, done) {
    const me = { id: String(id), para: para() };
    id++; count++;
    const day = `2026-0${1 + (n % 9)}-${String(1 + (count % 28)).padStart(2, '0')}T10:${String(count % 60).padStart(2, '0')}:00Z`;
    notes.push(`<w:comment w:id="${me.id}" w:author="${x(who)}" w:date="${day}" w:initials="${who[0]}"><w:p${plain || google ? '' : ` w14:paraId="${me.para}"`}><w:r><w:t xml:space="preserve">${x(text)}</w:t></w:r></w:p></w:comment>`);
    if (!plain && !google) extra.push(`<w15:commentEx w15:paraId="${me.para}"${parent ? ` w15:paraIdParent="${parent.para}"` : ''} w15:done="${done ? 1 : 0}"/>`);
    return me;
  }
  const open = (list) => list.map((c) => `<w:commentRangeStart w:id="${c.id}"/>`).join(''), shut = (list) => list.map((c) => `<w:commentRangeEnd w:id="${c.id}"/><w:r><w:commentReference w:id="${c.id}"/></w:r>`).join('');
  /** One commented sentence with a neighbor on each side. @returns the inside of a paragraph */
  function piece(kind) {
    const before = next(), own = next(), after = next(), who = PEOPLE[rnd(PEOPLE.length)], other = PEOPLE[(PEOPLE.indexOf(who) + 1 + rnd(3)) % 4], words = own.match(/[A-Za-z]{4,}/g), word = words[1 + rnd(words.length - 2)], at = own.indexOf(word), put = [];
    const know = (c, more) => truth.push({ id: c.id, who, sentence: own, words: own, replies: 0, kind, ...more });
    let from = 0, to = own.length, middle = '';
    if (kind === 'swap' || kind === 'drop') {
      const better = `${word}ish`, all = say.swap(word, better), text = kind === 'swap' ? pick(all) : pick(say.drop), c = note(who, text);
      [from, to] = [at, at + word.length];
      put.push(c);
      know(c, { text, words: word, after: kind === 'swap' ? own.slice(0, at) + better + own.slice(to) : (own.slice(0, at) + own.slice(to)).replace(/ {2,}/g, ' ').replace(/ ([,.])/g, '$1') });
    } else if (kind === 'clash') {
      const [a, b] = pick(say.clash), c = note(who, a), d = note(other, b);
      put.push(c, d);
      know(c, { text: a, with: d.id }); truth.push({ id: d.id, who: other, sentence: own, words: google ? own.slice(1) : own, replies: 0, kind, text: b, with: c.id });
      if (google) middle = 'apart'; // two comments on exactly the same words look like a comment and its reply there
    } else if (kind === 'pair') {
      const a = pick(say.large), c = note(who, a), d = note(other, pick(say.note));
      put.push(c); know(c, { text: a, with: d.id });
      truth.push({ id: d.id, who: other, sentence: own, words: word, replies: 0, kind, with: c.id });
      const inner = open([d]) + run(word) + shut([d]);
      return run(before + ' ') + open(put) + runs(own.slice(0, at)) + inner + runs(own.slice(at + word.length)) + shut(put) + run(' ' + after);
    } else if (kind === 'done') {
      const a = pick(say.large), c = note(who, a), d = note(other, pick(say.done), c);
      put.push(c, d); know(c, { text: a, replies: plain ? 0 : 1, ...(plain && { kind: 'large' }) });
    } else if (kind === 'talk') {
      const a = pick(say.ask), c = note(who, a), all = [c, note(other, 'I think it is from last year.', c), note(who, 'Then we should say so.', c)];
      put.push(...all); know(c, { text: a, replies: plain ? 0 : 2 }); // the older format knows no replies
    } else if (kind === 'settled' && !plain && !google) {
      const c = note(who, 'Old point, settled long ago.', null, true);
      put.push(c); know(c, { settled: true });
    } else if (kind === 'gone') {
      const c = note(who, pick(say.large));
      know(c, { words: '', gone: own });
      return run(before + ' ') + open([c]) + `<w:del w:id="${change++}" w:author="${x(other)}" w:date="2026-01-05T09:00:00Z"><w:r><w:delText xml:space="preserve">${x(own + ' ')}</w:delText></w:r></w:del>` + shut([c]) + run(after);
    } else if (kind === 'added') {
      const c = note(who, pick(say.large)); // on words that somebody has put in with changes tracked
      know(c, { kind: 'large' });
      return run(before + ' ') + open([c]) + `<w:ins w:id="${change++}" w:author="${x(other)}" w:date="2026-01-05T09:00:00Z">${run(own.slice(0, at))}${run(own.slice(at))}</w:ins>` + shut([c]) + run(' ' + after);
    } else {
      const list = say[kind === 'settled' ? 'large' : kind], text = pick(list), c = note(who, text);
      put.push(c); know(c, { text, kind: kind === 'settled' ? 'large' : kind });
    }
    const [a, b, z] = [own.slice(0, from), own.slice(from, to), own.slice(to)];
    if (middle) return run(before + ' ') + open([put[0]]) + open([put[1]]).replace(/^/, run(own.slice(0, 1))) + run(own.slice(1)) + shut(put) + run(' ' + after);
    return run(before + ' ') + runs(a) + open(put) + runs(b) + shut(put) + runs(z) + run(' ' + after);
  }
  const cell = (inner) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${inner}</w:tc>`, p = (inner, props = '') => `<w:p>${props}${inner}</w:p>`, table = (...rows) => `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>${rows.map((r) => `<w:tr>${r.map(cell).join('')}</w:tr>`).join('')}</w:tbl>`;
  const KINDS = ['swap', 'clash', 'ask', 'gone', 'talk', 'large', 'praise', 'drop', 'done', 'added', 'pair', 'swap', 'settled', 'note'];
  body.push(p(run(`Notes on our places, part ${n}`), '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'));
  for (let i = 0; count < want; i++) {
    let kind = KINDS[i % KINDS.length];
    const room = want - count;
    if (room < 3 && kind === 'talk') kind = 'swap';
    if (room < 2 && ['clash', 'done', 'pair'].includes(kind)) kind = 'ask';
    const inner = piece(kind);
    if (i % 5 === 3) body.push(table([p(run('Place')), p(run('Remark'))], [p(run(next())), p(run('See below.')) + table([p(inner), p(run('Inside'))]) + p('')])); // a table within a table
    else if (i % 5 === 1) body.push(p(inner, '<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>'));
    else body.push(p(inner));
    if (i % 4 === 2) body.push(p(run(next() + ' ' + next())));
  }
  texts.push(...truth.map((t) => t.sentence));
  const ns = `xmlns:w="${W}" xmlns:r="${R}" xmlns:w14="${W14}"`, extended = !plain && !google, over = (part, type) => `<Override PartName="/word/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`, link = (i, type, to) => `<Relationship Id="rId${i}" Type="${type}" Target="${to}.xml"/>`;
  const bytes = make({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${google ? '' : '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'}${over('document', 'document.main')}${over('styles', 'styles')}${over('numbering', 'numbering')}${over('comments', 'comments')}${extended ? over('commentsExtended', 'commentsExtended') : ''}</Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/>${google ? '' : `<Relationship Id="rId2" Type="${R}/extended-properties" Target="docProps/app.xml"/>`}</Relationships>`,
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${ns}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${link(1, R + '/styles', 'styles')}${link(2, R + '/numbering', 'numbering')}${link(3, R + '/comments', 'comments')}${extended ? link(4, 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended', 'commentsExtended') : ''}</Relationships>`,
    'word/styles.xml': `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style></w:styles>`,
    'word/numbering.xml': `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    ...(!google && { 'docProps/app.xml': '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application></Properties>' }),
    'word/comments.xml': `<w:comments ${ns}>${notes.join('')}</w:comments>`,
    ...(extended && { 'word/commentsExtended.xml': `<w15:commentsEx xmlns:w15="${W15}">${extra.join('')}</w15:commentsEx>` }),
  });
  return { name: `Notes ${n}${google ? ' (as from Google Docs)' : plain ? ' (without the newer parts)' : ''}.docx`, n, bytes, truth, count, google, plain };
}
module.exports = { document, COUNTS, PEOPLE };

/** A PDF in a typewriter face, so that it is known where every word stands.
 *  @param pages [[line]]  @param notes [{ page, line, on: words in that line, kind, who, text, to: the number of the note this answers, state }] */
function pdf(pages, notes) {
  const SIZE = 10, STEP = 6, TOP = 760, LEAD = 14, objects = [], add = (s) => objects.push(s), str = (s) => `(${s.replace(/[\\()]/g, '\\$&')})`, y = (l) => TOP - l * LEAD;
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  const first = 4 + pages.length * 2, kids = pages.map((_, i) => `${4 + i * 2} 0 R`);
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
  pages.forEach((lines, i) => {
    const body = `BT /F1 ${SIZE} Tf ${lines.map((l, k) => `1 0 0 1 50 ${y(k)} Tm ${str(l)} Tj`).join(' ')} ET`, own = notes.map((n, k) => [n, k]).filter(([n]) => (n.page || 0) === i).map(([, k]) => `${first + k} 0 R`);
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R /Annots [${own.join(' ')}] >>`);
    add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  notes.forEach((n, k) => {
    const line = pages[n.page || 0][n.line || 0], at = n.on ? line.indexOf(n.on) : 0, x1 = 50 + at * STEP, x2 = x1 + (n.on || '').length * STEP, b = y(n.line || 0) - 2, t = b + SIZE + 1;
    add(`<< /Type /Annot /Subtype /${n.kind || 'Highlight'} /NM (n${k}) /T ${str(n.who)} /M (D:20260${1 + (k % 9)}10120000Z) /Contents ${str(n.text || '')} /Rect ${n.on ? `[${x1} ${b} ${x2} ${t}]` : `[560 ${b} 580 ${t}]`}${n.on && n.kind !== 'Text' ? ` /QuadPoints [${x1} ${t} ${x2} ${t} ${x1} ${b} ${x2} ${b}]` : ''}${n.to !== undefined ? ` /IRT ${first + n.to} 0 R /RT /R` : ''}${n.state ? ` /StateModel (Review) /State (${n.state})` : ''} >>`);
  });
  let out = '%PDF-1.5\n';
  const places = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; }), start = out.length;
  return Buffer.from(`${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`, 'latin1');
}
module.exports.pdf = pdf;
