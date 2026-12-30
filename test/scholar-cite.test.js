'use strict';
// Citations in seven styles, against what the open reference styles make of the same 50 works (./scholar/expected.json, made once
// with citeproc-js and the styles of the citation-style-language project), and .bib and .ris files written, read and checked.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cite, bibliography, styleOf, toBib, keysOf, parseBib, toRis, parseRis, checkBib, cited } = require('../src/main/scholar');
const WORKS = require('./scholar/works.json');
const EXPECTED = require('./scholar/expected.json');

/** Where he does it otherwise, and why. Every other line has to be the same to the letter. */
const OWN = {
  particle: { styles: ['mla', 'chicago', 'notes'], has: /Using t-SNE/ }, // the reference makes “T-SNE” of it
  italics: { styles: ['mla', 'chicago', 'notes'], has: /<i>Escherichia coli<\/i>/ }, // and “Escherichia Coli” of a species
  conf0: { styles: ['mla', 'chicago', 'notes'], has: /Association for Computational Linguistics/ }, // it leaves out who published it
  jurl: { styles: ['ieee'], has: /5, 2013\. \[Online\]/ }, // it writes “2013, [Online]”
  jnovol: { styles: ['harvard'], has: /<i>Ocean Letters<\/i>\. Available/ }, // it calls what has no volume “in press”
  chap2: { styles: ['harvard'], has: /’, in <i>Ways/ }, chap3: { styles: ['harvard'], has: /U\. Ash, V\. Birch and W\. Cole \(eds\)/ },
};
for (const [style, lines] of Object.entries(EXPECTED)) test(`${style}: as the reference style does it`, () => {
  let own = 0;
  for (const w of WORKS) {
    const got = cite(w, style), [entry, inside] = [].concat(lines[w.id]);
    if (OWN[w.id]?.styles.includes(style)) { assert.match(got.html, OWN[w.id].has); assert.notEqual(got.html, entry); own++; continue; }
    assert.equal(got.html, entry, w.id);
    if (inside) assert.equal(got.inHtml, inside, w.id);
  }
  assert.ok(own <= 3 && WORKS.length === 50);
});

test('a list in its order, with letters for the same author and year, and numbers where they belong', () => {
  const two = [{ ...WORKS[0], id: 'b', title: 'Second thoughts', DOI: '10.1/b1234' }, WORKS[0], WORKS[7]];
  const b = bibliography(two, 'apa');
  assert.deepEqual(b.items.map((x) => x.inText), ['(LeCun et al., 2015a)', '(LeCun et al., 2015b)', '(“A Note on the Tides,” 1988)']);
  assert.match(bibliography(two, 'ieee').text, /^\[1\] Y\. LeCun.*\n\[2\] .*\n\[3\] “A note/);
  assert.match(bibliography(two, 'vancouver').html, /^<p>1\. LeCun Y, Bengio Y, Hinton G\. Second/);
  assert.equal(cite({ type: 'book', title: 'Tom & <script>x</script>', author: [{ family: 'A<b', given: 'C' }] }, 'apa').html.includes('<script'), false);
  assert.deepEqual(['in APA style', 'chicago footnotes', 'the Chicago style', 'i triple e', 'Harvard referencing', 'in Dutch'].map(styleOf), ['apa', 'notes', 'chicago', 'ieee', 'harvard', '']);
  assert.throws(() => cite(WORKS[0], 'nonsense'), /I can do APA/);
});

test('.bib: keys that stay, capitals that stay, signs that are safe, and the same works when it is read again', () => {
  const text = toBib(WORKS), back = parseBib(text);
  assert.equal(back.length, WORKS.length);
  assert.equal(back.broken.length, 0);
  assert.equal(new Set(back.map((e) => e.key)).size, WORKS.length);
  assert.deepEqual([...keysOf([...WORKS].reverse())].map(([w, k]) => `${w.id} ${k}`).sort(), [...keysOf(WORKS)].map(([w, k]) => `${w.id} ${k}`).sort());
  const twins = [{ ...WORKS[0], id: 'x', DOI: '10.1/zzzz' }, WORKS[0]];
  assert.deepEqual([...keysOf(twins).values()].sort(), ['lecun2015deepa', 'lecun2015deepb']);
  assert.equal(keysOf(twins).get(twins[1]), keysOf([...twins].reverse()).get(twins[1]));
  assert.match(text, /title = \{Visualizing data using \{t-SNE\}\}/);
  assert.match(text, /author = \{van der Maaten, Laurens and Hinton, Geoffrey\}/);
  assert.match(text, /journal = \{Mind \\& Language\}/);
  assert.match(text, /pages = \{436--444\}/);
  const odd = { type: 'article-journal', title: '50% of $100 & #1_x {a} ~ ^ \\ the DNA of Paris', author: [{ family: 'Müller', given: 'Zoë' }, { literal: 'R and D Group' }], issued: { 'date-parts': [[2020]] }, 'container-title': 'A & B' }, one = toBib([odd]);
  assert.ok(one.includes('title = {50\\% of \\$100 \\& \\#1\\_x \\{a\\} \\textasciitilde{} \\textasciicircum{} \\textbackslash{} the {DNA} of {Paris}}'), one);
  const [e] = parseBib(one);
  assert.equal(e.work.title, odd.title);
  assert.deepEqual(e.work.author, odd.author);
  // What a .bib has no field for is lost: von at the end of a given name, days of newspapers, places of web pages.
  const same = WORKS.filter((w, i) => cite(w, 'apa').text === cite(back[i].work, 'apa').text).length;
  assert.ok(same >= 42, `${same} of ${WORKS.length}`);
});

test('.bib as people write it', () => {
  const text = `% my file\n@string{jml = "Journal of Machine Learning"}\n@comment{old {stuff} @article{no,}}\n@Article{ Knuth84 , author = "Donald E. Knuth and {\\"O}zg{\\"u}r {\\c{C}}elik and Ludwig van Beethoven and others", title = {Literate {P}rogramming in \\emph{C}}, journal = jml # " Letters", year = 1984, month = may, pages = "97--111",}\n@book(key2, author={{World Health Organization}}, title={Health}, publisher={WHO}, year={2001})\n@article{broken, title = {Never closed, year = 2000\n\n@misc{after, title={Still read}, howpublished={\\url{https://example.org/a_b}}, year={2020}}`;
  const all = parseBib(text), [k, w] = all;
  assert.deepEqual(all.map((e) => e.key), ['Knuth84', 'key2', 'after']);
  assert.deepEqual(all.broken.map((b) => b.key), ['broken']);
  assert.deepEqual(k.work.author, [{ family: 'Knuth', given: 'Donald E.' }, { family: 'Çelik', given: 'Özgür' }, { family: 'Beethoven', given: 'Ludwig', 'non-dropping-particle': 'van' }]);
  assert.deepEqual([k.work.title, k.work['container-title'], k.work.page, k.work.issued], ['Literate Programming in <i>C</i>', 'Journal of Machine Learning Letters', '97-111', { 'date-parts': [[1984, 5]] }]);
  assert.deepEqual(w.work.author, [{ literal: 'World Health Organization' }]);
  assert.equal(all[2].work.URL, 'https://example.org/a_b');
});

test('.bib checked: what is missing, there twice, wrong, never cited or not there', () => {
  const bib = '@article{a1, author={Lee, Kim}, title={On the shape of water}, journal={J}, year={2001}, doi={https://doi.org/10.1000/abc}}\n@article{a2, title={On the Shape of Water}, author={Lee, Kim}, year={2001}}\n@book{a1, author={X, Y}, title={T}, publisher={P}, year={20011}}\n@article{c, author={Doe, Jane, Roe, Rick, Poe, Paul}, title={Commas}, journal={J}, year={2002}, doi={nonsense}}';
  const tex = '\\cite{a1,A2} % \\cite{hidden}\n\\citep[see][p.~3]{c} \\textcite{ghost}\\parencites{a1}{ghost2}', got = checkBib(bib, tex).map((x) => `${x.kind} ${x.key}`);
  assert.deepEqual(cited(tex), ['a1', 'A2', 'c', 'ghost', 'ghost2']);
  assert.deepEqual(got.sort(), ['authors c', 'doi a1', 'doi c', 'duplicate a1', 'missing a2', 'same a2', 'unknown A2', 'unknown ghost', 'unknown ghost2', 'unused a2', 'year a1'].sort());
  assert.deepEqual(checkBib(toBib([WORKS[0], WORKS[1]])), []);
});

test('.ris: written, and the same works when it is read again', () => {
  const back = parseRis(toRis(WORKS));
  assert.equal(back.length, WORKS.length);
  assert.ok(WORKS.filter((w, i) => cite(w, 'apa').text === cite(back[i], 'apa').text).length >= 45);
  assert.match(toRis([WORKS[0]]), /^TY  - JOUR\r\nTI  - Deep learning\r\nAU  - LeCun, Yann\r\n[^]*DO  - 10\.1038\/nature14539\r\n[^]*ER  - \r\n$/);
});
