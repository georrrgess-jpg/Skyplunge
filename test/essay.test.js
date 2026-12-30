'use strict';
// What code can tell of an essay, see office/essay.js, and references in MLA 9, APA 7 and Chicago. The references are
// examples that the makers of these styles publish themselves, or are built on them.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/main/office/essay');
const { rig, sleep } = require('./rig');
const { world } = require('./pretend-gdocs');
const { OPS } = require('../src/main/ops');
const { notesFor } = require('../src/main/prompt');

const BARON = { author: 'Baron, Naomi S.', title: 'Redefining Reading: The Impact of Digital Communication Media', container: 'PMLA', volume: '128', number: '1', date: '2013-01', pages: '193-200' };
const GRADY = { author: 'Grady, Jessica S.; Her, May; Moreno, Geena; Perez, Carla; Yelinek, Jo', title: 'Emotions in storybooks: A comparison of storybooks that represent ethnic and racial groups in the United States', container: 'Psychology of Popular Media Culture', volume: '8', number: '3', date: '2019', pages: '207-217', doi: '10.1037/ppm0000185' };
const JACKSON = { author: 'Jackson, Lynne M.', title: 'The psychology of prejudice: From attitudes to social action', edition: '2', date: '2019', publisher: 'American Psychological Association' };
const ARON = { author: 'Aron, Lisa; Botella, Marion; Lubart, Todd', title: 'Culinary arts: Talent and their development', container: 'The psychology of high performance: Developing human potential into domain-specific talent', editor: 'Subotnik, Rena F.; Olszewski-Kubilius, Paula; Worrell, Frank C.', date: '2019', pages: '345-359', publisher: 'American Psychological Association', doi: 'https://doi.org/10.1037/0000120-016' };
const YU = { author: 'Yu, Charles', title: 'Interior Chinatown', publisher: 'Pantheon Books', date: '2020', place: 'New York' };
const DITTMAR = { author: 'Dittmar, Emily L.; Schemske, Douglas W.', title: 'Temporal Variation in Selection Influences Microgeographic Local Adaptation', container: 'American Naturalist', volume: '202', number: '4', date: '2023', pages: '471-485', doi: '10.1086/725865' };
const DOYLE = { author: 'Doyle, Kathleen', title: 'The Queen Mary Psalter', container: 'The Book by Design: The Remarkable Story of the World’s Greatest Invention', editor: 'Marks, P. J. M.; Parkin, Stephen', publisher: 'University of Chicago Press', date: '2023', pages: '64' };

test('MLA 9', () => {
  const c = (f) => E.cite('mla', f);
  assert.equal(c(BARON), 'Baron, Naomi S. “Redefining Reading: The Impact of Digital Communication Media.” *PMLA*, vol. 128, no. 1, Jan. 2013, pp. 193-200.');
  assert.equal(c({ author: 'Jacobs, Alan', title: 'The Pleasures of Reading in an Age of Distraction', publisher: 'Oxford University Press', date: '2011' }), 'Jacobs, Alan. *The Pleasures of Reading in an Age of Distraction*. Oxford UP, 2011.');
  assert.equal(c({ author: 'Dorris, Michael; Erdrich, Louise', title: 'The Crown of Columbus', publisher: 'HarperCollins Publishers', date: '1999' }), 'Dorris, Michael, and Louise Erdrich. *The Crown of Columbus*. HarperCollins Publishers, 1999.');
  assert.equal(c({ author: 'Copeland, Edward', title: 'Money', container: 'The Cambridge Companion to Jane Austen', editor: 'Copeland, Edward; McMaster, Juliet', publisher: 'Cambridge University Press', date: '1997', pages: '131-148' }), 'Copeland, Edward. “Money.” *The Cambridge Companion to Jane Austen*, edited by Edward Copeland and Juliet McMaster, Cambridge UP, 1997, pp. 131-48.');
  assert.equal(c({ author: 'Deresiewicz, William', title: 'The Death of the Artist—and the Birth of the Creative Entrepreneur', container: 'The Atlantic', date: '2014-12-28', url: 'https://www.theatlantic.com/x', accessed: '2015-09-03' }), 'Deresiewicz, William. “The Death of the Artist—and the Birth of the Creative Entrepreneur.” *The Atlantic*, 28 Dec. 2014, www.theatlantic.com/x. Accessed 3 Sept. 2015.');
  assert.match(c(GRADY), /^Grady, Jessica S\., et al\. “.*https:\/\/doi\.org\/10\.1037\/ppm0000185\.$/);
  assert.match(c({ title: 'Why Read?', container: 'The Site', url: 'https://a.b/c' }), /^“Why Read\?” \*The Site\*, a\.b\/c\.$/);
});

test('APA 7', () => {
  const c = (f) => E.cite('apa', f);
  assert.equal(c(GRADY), 'Grady, J. S., Her, M., Moreno, G., Perez, C., & Yelinek, J. (2019). Emotions in storybooks: A comparison of storybooks that represent ethnic and racial groups in the United States. *Psychology of Popular Media Culture*, *8*(3), 207–217. https://doi.org/10.1037/ppm0000185');
  assert.equal(c(JACKSON), 'Jackson, L. M. (2019). *The psychology of prejudice: From attitudes to social action* (2nd ed.). American Psychological Association.');
  assert.equal(c(ARON), 'Aron, L., Botella, M., & Lubart, T. (2019). Culinary arts: Talent and their development. In R. F. Subotnik, P. Olszewski-Kubilius, & F. C. Worrell (Eds.), *The psychology of high performance: Developing human potential into domain-specific talent* (pp. 345–359). American Psychological Association. https://doi.org/10.1037/0000120-016');
  assert.equal(c({ author: 'National Institute of Mental Health', title: 'Anxiety disorders', container: 'U.S. Department of Health and Human Services, National Institutes of Health', date: '2018-07', url: 'https://www.nimh.nih.gov/health' }), 'National Institute of Mental Health. (2018, July). *Anxiety disorders*. U.S. Department of Health and Human Services, National Institutes of Health. https://www.nimh.nih.gov/health');
  assert.equal(c({ author: 'World Health Organization', title: 'Questions', container: 'World Health Organization', url: 'https://who.int/q', accessed: '2024-01-05' }), 'World Health Organization. (n.d.). *Questions*. Retrieved January 5, 2024, from https://who.int/q');
  const many = Array.from({ length: 22 }, (_, i) => `Name${String.fromCharCode(97 + i)}, Ann`).join('; ');
  assert.match(c({ author: many, title: 'T', container: 'J', volume: '1' }), /Names, A\., \. \. \. Namev, A\. \(n\.d\.\)\./);
});

test('Chicago, 18th and 17th edition, with notes and author-date', () => {
  assert.equal(E.cite('chicago', YU), 'Yu, Charles. *Interior Chinatown*. Pantheon Books, 2020.');
  assert.equal(E.cite('chicago17', YU), 'Yu, Charles. *Interior Chinatown*. New York: Pantheon Books, 2020.');
  assert.equal(E.chicago({ ...YU, pages: '45' }, 'note'), 'Charles Yu, *Interior Chinatown* (Pantheon Books, 2020), 45.');
  assert.equal(E.cite('chicago', DITTMAR), 'Dittmar, Emily L., and Douglas W. Schemske. “Temporal Variation in Selection Influences Microgeographic Local Adaptation.” *American Naturalist* 202, no. 4 (2023): 471–85. https://doi.org/10.1086/725865.');
  assert.equal(E.cite('chicago-date', DITTMAR), 'Dittmar, Emily L., and Douglas W. Schemske. 2023. “Temporal Variation in Selection Influences Microgeographic Local Adaptation.” *American Naturalist* 202 (4): 471–85. https://doi.org/10.1086/725865.');
  assert.equal(E.cite('chicago', DOYLE), 'Doyle, Kathleen. “The Queen Mary Psalter.” In *The Book by Design: The Remarkable Story of the World’s Greatest Invention*, edited by P. J. M. Marks and Stephen Parkin. University of Chicago Press, 2023.');
  assert.equal(E.chicago(DOYLE, 'note'), 'Kathleen Doyle, “The Queen Mary Psalter,” in *The Book by Design: The Remarkable Story of the World’s Greatest Invention*, ed. P. J. M. Marks and Stephen Parkin (University of Chicago Press, 2023), 64.');
  assert.equal(E.chicago({ author: 'Kwon, Hyeyoung', title: 'Inclusion Work: Children of Immigrants Claiming Membership in Everyday Life', container: 'American Journal of Sociology', volume: '127', number: '6', date: '2022', pages: '1842-1843', doi: '10.1086/720277' }, 'note'), 'Hyeyoung Kwon, “Inclusion Work: Children of Immigrants Claiming Membership in Everyday Life,” *American Journal of Sociology* 127, no. 6 (2022): 1842–43, https://doi.org/10.1086/720277.');
  assert.equal(E.cite('chicago', { author: 'Google', title: 'Privacy Policy', container: 'Privacy & Terms', date: '2023-11-15', url: 'https://policies.google.com/privacy' }), 'Google. “Privacy Policy.” Privacy & Terms. November 15, 2023. https://policies.google.com/privacy.');
  assert.match(E.cite('chicago', { ...YU, pages: '', edition: '2' }), /\*Interior Chinatown\*\. 2nd ed\. Pantheon/);
});

const GOOD = {
  mla: 'Reading on a screen is “a matter of habit and not of nature for most of us” (Baron 194). Jacobs disagrees and takes pleasure for the better guide (12).\nWorks Cited\nBaron, Naomi S. “Redefining Reading.” PMLA, vol. 128, no. 1, Jan. 2013, pp. 193-200.\nJacobs, Alan. The Pleasures of Reading. Oxford UP, 2011.',
  apa: 'Storybooks differ (Grady et al., 2019; Jackson, 2019, p. 4). Smith and Jones (2020) found the same (see Figure 3).\nReferences\nGrady, J. S., & Her, M. (2019). Emotions. Journal, 8(3), 2–7.\nJackson, L. M. (2019). The psychology of prejudice. APA.\nSmith, A., & Jones, B. (2020). More. Press.',
  chicago: 'Selection varies (Dittmar and Schemske 2023, 471). In the war (May 1945) it did not.\nReferences\nDittmar, Emily L., and Douglas W. Schemske. 2023. “Temporal Variation.” American Naturalist 202 (4): 471–85.',
};
test('citations and the list are matched both ways', () => {
  for (const [style, text] of Object.entries(GOOD)) {
    const m = E.match(text);
    assert.deepEqual([m.missing, m.unused], [[], []], style);
    assert.deepEqual([...new Set(m.cited.map((c) => c.style).filter(Boolean))], [style]);
    assert.deepEqual(E.check({ text, request: `an essay in ${style}`, read: 'It is a matter of habit and not of nature for most of us, she says.' }), [], style);
  }
  const bad = E.match(GOOD.apa.replace('(Grady et al., 2019;', '(Miller, 2018;'));
  assert.deepEqual(bad.missing, ['Miller, 2018']);
  assert.equal(bad.unused.length, 1);
  assert.deepEqual(E.match(GOOD.apa.replace('Jackson, 2019, p. 4', 'Jackson, 2017, p. 4')).missing, ['Jackson, 2017, p. 4'], 'the year counts');
  assert.deepEqual(E.match('It rose (van der Berg, 2020).\nReferences\nvan der Berg, A. (2020). Tides. Press.').missing, []);
  assert.deepEqual(E.match('So it was (Müller 12).\nWorks Cited\nMuller, Eva. Tides. Press, 2001.').missing, []);
});

test('quotations stand in what was read, or are found out', () => {
  const read = 'The harbour was dredged in 1887, and the town, which had been asleep for a century, woke up with a start.';
  const of = (q) => E.unread(`He writes ${q} and goes on.`, read);
  assert.deepEqual(of('“the town, which had been asleep for a century, woke up”'), []);
  assert.deepEqual(of('"[T]he harbour was dredged in 1887 . . . and the town [had] woke up with a start"').length, 0);
  assert.deepEqual(of('“the town … woke up with a start in 1887”').length, 1);
  assert.equal(of('“the town slept for a hundred years and then awoke”').length, 1);
  assert.deepEqual(of('“asleep like stones”'), [], 'a few words are no quotation to look up');
});

test('what was left in, stands twice or is out of order', () => {
  for (const s of ['By [Your Name]', 'TODO: more', 'as shown [insert source here]', 'Lorem ipsum dolor', '(Author, Year)', 'is so [citation needed]']) assert.ok(E.check({ text: s }).some((x) => /still in it/.test(x)), s);
  for (const s of ['He said [sic] so', '“[T]he end”', 'See [1] and […]', 'the [royal] page', 'Lorenzo wrote it']) assert.deepEqual(E.check({ text: s }), [], s);
  assert.match(E.check({ text: 'It is **bold and\n## Head' }).join(), /signs of markup/);
  const p = 'The old harbour was dredged in 1887 by order of the town council, and ships came in.';
  assert.equal(E.repeated(`${p}\nOther\n${p}`).length, 1);
  assert.equal(E.disorder(['Baron, N.', 'Adams, P.']), 'Adams, P.');
  assert.equal(E.disorder(['Baron, N.', '“The Coal Trade.” X.', 'Dorris, M.']), null);
  assert.match(E.check({ text: GOOD.apa.replace('(Grady et al., 2019; Jackson, 2019, p. 4)', '(Grady et al., 2019) and (Jackson 4)') }).join(), /more than one style/);
  assert.match(E.check({ text: GOOD.mla, hanging: false, request: 'essay in APA', read: '' }).join(), /MLA, not APA.*hanging/);
});

test('counting words, and what was asked', () => {
  assert.equal(E.count('One two – three.\nfour-five it’s'), 5);
  assert.equal(E.count(GOOD.chicago, { list: false }), 15);
  const w = (s) => { const { least, most } = E.wanted(s); return [Math.round(least), Math.round(most)]; };
  assert.deepEqual(w('a 1,500-word essay'), [1350, 1650]);
  assert.deepEqual(w('an essay of 800 to 1000 words'), [800, 1000]);
  assert.deepEqual(w('at least 500 words'), [500, Infinity]);
  assert.deepEqual(w('no more than 300 words'), [0, 300]);
  assert.deepEqual(w('a two page paper'), [413, 688]);
  assert.equal(E.wanted('an MLA paper with three good sources').sources, 3);
  assert.match(E.check({ text: 'Short.', request: 'a 500 word essay' }).join(), /1 words without the list, 450 to 550/);
});

test('the lines for papers go along only with such a wish, and cite takes its fields', () => {
  const has = (text) => notesFor({ text }).some((n) => n.key === 'essay.js');
  for (const s of ['write a 1500 word essay on the Dust Bowl', 'help me with my research paper in APA', 'write me a paper about bees']) assert.ok(has(s), s);
  for (const s of ['open my mail', 'write a letter to Ann', 'order printer paper', 'rename the paper folder']) assert.ok(!has(s), s);
  const c = OPS.get('cite').parse('mla author=Baron, Naomi S. & Lee, Ann; title=Reading; a history; container=PMLA; url=https://a.b/?title=x&date=3; date=2013');
  assert.deepEqual(c.fields, { author: 'Baron, Naomi S.; Lee, Ann', title: 'Reading; a history', container: 'PMLA', url: 'https://a.b/?title=x&date=3', date: '2013' });
  assert.throws(() => OPS.get('cite').parse('harvard title=x'), /style/);
});

const long = (n, from = 0) => Array.from({ length: n }, (_, i) => `word${from + i}`).join(' ');
async function job(t, wish, replies) {
  const r = rig(t), w = world(r, [{ id: 'a1', title: 'Harbour essay' }]);
  r.script.push(...replies.map((text) => ({ text })));
  r.talk.submit(wish);
  for (let i = 0; i < 200 && !r.agent.running; i++) await sleep(2);
  await r.idle();
  return { r, w, told: r.requests.slice(1).map((q) => JSON.stringify(q.input.filter((i) => i.role !== 'developer'))) };
}
test('before done the paper is looked over once, and a good one passes without a word', async (t) => {
  const bad = await job(t, 'write a 200 word essay in MLA about the harbour', [`write # The harbour\\n${long(140)} (Baron 194).\ndone Your essay is ready.\n`, 'done Your essay is ready.\n']);
  assert.equal(bad.told.length, 1);
  assert.match(bad.told[0], /The paper was checked: .*has no list.*words without the list/);
  const good = await job(t, 'write a 150 word essay in MLA about the harbour', [`cite mla author=Baron, Naomi S.; title=Reading; publisher=Oxford University Press; date=2013\ncite mla author=Adams, Pat; title=Tides; publisher=Press; date=2001\nwrite # The harbour\\n${long(140)} (Baron 194; Adams 3).\ncitelist\ndone Your essay is ready.\n`]);
  assert.equal(good.r.requests.length, 1, good.told.join());
  assert.deepEqual(good.w.doc.text.split('\n').slice(-3), ['Works Cited', 'Adams, Pat. Tides. Press, 2001.', 'Baron, Naomi S. Reading. Oxford UP, 2013.']);
  assert.match(E.hang('<h1>Works Cited</h1><p>A</p><h2>B</h2><p>C</p>'), /<p style="[^"]*text-indent:-36pt">A<\/p><h2>B<\/h2><p>C/);
});
