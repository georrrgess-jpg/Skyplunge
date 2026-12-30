'use strict';
// Websites for school, research, shops and work: whether Bob knows where he is, hears which one is meant,
// and gets the line that helps. As a program: node test/know-web.test.js [folder of another version] --bench
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { measureWeb, SENTENCES, LATER, TITLES, SILENT, chrome, NEW } = require('./know/web-cases');
const guides = require('../src/main/guides');
const { advice, appOf, mentioned, PROGRAMS } = guides;

if (process.argv.includes('--bench')) {
  const other = process.argv.slice(2).find((a) => !a.startsWith('--'));
  for (const [name, g] of [...(other ? [['before', require(path.join(path.resolve(other), 'src/main/guides'))]] : []), ['now', guides]]) {
    const m = measureWeb(g), later = measureWeb(g, LATER);
    console.log(`${name}: sentences ${m.told} of ${SENTENCES.length} and ${later.told} of ${LATER.length}, titles ${m.titles} of ${TITLES.length}, silent ${m.silent} of ${SILENT.length}, letters ${m.letters.toFixed(0)}, for programs that were known before ${m.known.toFixed(0)}`);
  }
} else {
  const said = (text, front) => advice({ front, texts: text, wish: text }).map((l) => l.text).join('\n');

  test('there are enough ways of saying it', () => {
    assert.ok(SENTENCES.length >= 120 && TITLES.length >= 60 && SILENT.length >= 40, [SENTENCES.length, TITLES.length, SILENT.length].join());
    assert.equal(new Set(SENTENCES.map((s) => `${s[0]}|${s[3] || ''}`)).size, SENTENCES.length, 'each only once');
  });

  test('a request about a site brings the line that helps', () => {
    const missed = [...SENTENCES, ...LATER].filter(([text, key, must, title]) => {
      const front = title ? chrome(title) : { title: '', exe: 'explorer' };
      return !(mentioned(text).includes(key) || appOf(front) === key) || !said(text, front).includes(must);
    }).map(([text, key, must]) => `${text} -> ${key}: ${must}`);
    assert.deepEqual(missed, []);
  });

  test('a site is known by its title, and a page about it is not the site', () => {
    assert.deepEqual(TITLES.map(([title]) => [title, appOf(chrome(title))]), TITLES);
  });

  test('ordinary words do not bring a site', () => {
    const wrong = SILENT.map((text) => [text, mentioned(text).filter((k) => NEW.includes(k) || ['trello', 'asana', 'jira', 'slack', 'x', 'shop'].includes(k))]).filter(([, keys]) => keys.length);
    assert.deepEqual(wrong, []);
  });

  test('what is handed in, posted or booked is asked about first, and graded tests stay the student’s', () => {
    const by = (key) => PROGRAMS.find((p) => p.key === key);
    const all = (key) => [by(key).guide, ...(by(key).jobs || []).map((j) => j[1]), ...(by(key).more || []).map((m) => m[1])].join('\n');
    for (const key of ['canvaslms', 'moodle', 'classroom', 'blackboard', 'brightspace', 'schoology', 'gradescope', 'turnitin', 'coursera', 'stays', 'stackoverflow', 'confluence', 'jira', 'trello', 'asana', 'monday', 'linear', 'clickup', 'miro', 'dropbox', 'slack']) assert.match(all(key), /confirm/, key);
    for (const key of ['canvaslms', 'moodle', 'classroom', 'blackboard', 'brightspace', 'schoology', 'coursera']) assert.match(by(key).guide, /student’s own: do not answer them/, key);
    for (const key of ['canvaslms', 'moodle', 'classroom', 'blackboard', 'brightspace', 'schoology', 'gradescope']) {
      const line = by(key).jobs.map((j) => j[1]).find((t) => t.startsWith('Handing in'));
      assert.match(line, /file name, course, due date and time zone, then confirm/, key);
    }
  });

  test('a line on Wikipedia comes once, whether it is open, named or both', () => {
    const wiki = chrome('Bee - Wikipedia');
    for (const text of ['cite this article for me', 'cite this wikipedia article for me']) assert.equal(said(text, wiki).split('CiteThisPage').length, 2, text);
    assert.doesNotMatch(said('cite this article for me', chrome('Bees are dying - The Daily News')), /CiteThisPage/);
  });

  test('the keys in the further lines are ones Bob can press too', () => {
    const table = /const VK = \{([^]*?)\n\};/.exec(require('node:fs').readFileSync(require.resolve('../src/main/input/win32'), 'utf8'))[1];
    for (const p of PROGRAMS.filter((x) => NEW.includes(x.key))) {
      for (const [, text] of [[0, p.guide], ...(p.jobs || []), ...(p.more || [])]) {
        for (const [combo] of text.matchAll(/(?<![\w@+])(?:ctrl|alt|shift|win|tab)\+[^\s".,;:]+/g)) {
          for (const k of combo.split('+')) assert.ok(/^[a-z0-9]$|^f\d+$/.test(k) || table.includes(`${k}: 0x`) || table.includes(`'${k}': 0x`), `${combo} in ${p.key}`);
        }
      }
    }
  });
}
