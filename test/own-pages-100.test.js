'use strict';
// What everybody means by “my browser”, “maps” or “my videos” is no page of Bob's. A new page must not take such a word again.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { pageFor } = require('../src/main/self/pages');
const { everyone } = require('./all-parts');

const USUAL = ['browser', 'the internet', 'the web', 'maps', 'the map', 'google maps', 'my videos', 'videos', 'my photos', 'my music', 'the camera', 'the clock', 'my mail', 'my calendar', 'the news', 'the store', 'messages', 'the calculator',
  'paint', 'my notes', 'the terminal', 'the recorder', 'movies', 'the video editor', 'voice recorder', 'connections', 'network connections', 'updates', 'programs', 'my programs', 'documents', 'drive', 'google drive', 'my drive', 'a pdf', 'pdfs', 'comments',
  'the ring', 'word', 'files', 'the dictionary', 'translator', 'the tab', 'tabs', 'history', 'downloads', 'the paper', 'the newspaper', 'the planner', 'doctor', 'my trips', 'trips', 'privacy settings', 'sound settings', 'the player', 'games', 'the timer', 'spelling', 'research', 'the shop'];

test('an everyday word after “open” is no page of Bob’s', () => {
  assert.deepEqual(USUAL.filter((w) => pageFor(`open ${w}`)), []);
  for (const [said, page] of [['open your browser', 'web'], ['open the background browser', 'web'], ['open your videos page', 'video'], ['show me your maps', 'map'], ['open your google drive page', 'drive'], ['open the workshop', 'crew'], ['open the studio', 'studio'], ['open the templates page', 'templates']])
    assert.equal(pageFor(said)?.page, page, said);
});

test('the browser, the maps and the videos of the user are opened, and Bob’s own by name', async (t) => {
  const { route, opened, log, captions } = await everyone(t), until = async (re) => { for (let i = 0; i < 300 && !re.test(log.join()); i++) await new Promise((r) => setTimeout(r, 10)); };
  for (const [said, said2] of [['open my browser', /your browser/], ['open the internet', /your browser/], ['switch to my browser', /your browser/], ['take me to the web', /your browser/], ['open maps', /Google Maps/], ['open google drive', /Google Drive/], ['open my videos', /your videos/]]) {
    await route(said, { direct: 'spoken' });
    assert.match(captions.at(-1), said2, said);
  }
  assert.deepEqual(opened, []);
  log.length = 0;
  await route('open the browser and go to youtube', { direct: 'spoken' });
  await until(/^browser|,browser/);
  assert.deepEqual(log.filter((l) => /^browser/.test(l)), ['browser usual https://www.youtube.com'], 'one page, not two');
  await route('open the browser and search for cheap flights', { direct: 'spoken' });
  await until(/cheap/);
  assert.match(log.join(), /search\?q=cheap%20flights/);
  await route('open your maps page', { direct: 'spoken' });
  assert.equal(opened.at(-1), 'map');
});
