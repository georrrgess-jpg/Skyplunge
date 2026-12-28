'use strict';
// Longer tasks in programs and pages: what Bob sees to by himself before he asks the model again (src/main/steps).
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene, button, field, box, close } = require('./steady-scene');

const FORM = { ask: 'fill in the registration up to the last page', start: 'one' };
const page = (n, more = {}) => ({ title: `Registration, step ${n}`, url: `forms.example/${n}`, text: `Step ${n} of 4\nPlease fill in all the fields.`, items: [field(n === 1 ? 'Name' : 'Town'), button('Back'), button('Next', (d) => d.go('two'))], ...more });
const acts = (d, what) => d.acts.filter((a) => a.startsWith(what)).length;

test('a page whose wheel still turns after six seconds is waited for, without asking the model', async () => {
  const r = await scene({ ...FORM, slow: () => 15e3, screens: { one: () => page(1), two: () => page(2) } }, ['set Name: Sam\npress Next\nexpect Step 2 of 4\nset Town: Ottawa\ndone Filled in.']);
  assert.equal(r.told.length, 1);
  assert.equal(r.d.values['two/Town'], 'Ottawa');
  assert.equal(acts(r.d, 'press one/Next'), 1, 'and Next is not pressed a second time');
});

test('a page that has come to rest without the words is not waited for any longer than before', async () => {
  const r = await scene({ ...FORM, screens: { one: () => page(1), two: () => page(2, { text: 'Something else' }) } }, ['press Next\nexpect Step 3 of 4', 'done It shows another page.']);
  assert.match(r.told[1], /Expected “Step 3 of 4”, but it has not come up in 6 seconds/);
  assert.ok(r.when[1] < 12e3, `${r.when[1]}`);
});

test('what the page says since the press is told at once, with what it wants', async () => {
  let wrong = false;
  const one = () => page(1, { text: `Step 1 of 4\nPlease fill in all the fields.${wrong ? '\nEnter the date as DD/MM/YYYY' : ''}`, items: [field('Date of birth'), field('Name'), button('Back'), button('Next', (d) => ((wrong = d.value('Date of birth') === 'May 4'), wrong ? d.show('one') : d.go('two')))] });
  const r = await scene({ ...FORM, screens: { one, two: () => page(2) } }, ['set Date of birth: May 4\npress Next\nexpect Step 2 of 4\nset Town: Ottawa\ndone Filled in.', 'set Date of birth: 04/05/1990\npress Next\nexpect Step 2 of 4\nset Town: Ottawa\ndone Filled in.']);
  assert.match(r.told[1], /Since that press the page says <<<Enter the date as DD\/MM\/YYYY>>>/);
  assert.ok(r.when[1] - r.when[0] < 5000, `it took ${r.when[1] - r.when[0]} ms`);
  assert.equal(r.d.values['two/Town'], 'Ottawa');
});

test('the next page of a form may say "Enter your town" without anything being wrong', async () => {
  const two = () => page(2, { title: 'Registration, step 1', text: 'Step 1 of 4, continued\nEnter your town as it is in your passport' });
  const r = await scene({ ...FORM, screens: { one: () => page(1), two } }, ['press Next\nexpect Step 2 of 4', 'done It shows another page.']);
  assert.doesNotMatch(r.told[1], /Since that press the page says/);
});

const interrupted = (screens) => {
  let asked = false;
  return { ...FORM, screens: { one: () => page(1, { items: [field('Name'), button('Back'), button('Next', (d) => (asked ? d.go('two') : ((asked = true), d.show('stop'))))] }), two: () => page(2), ...screens } };
};
const ACCOUNT = box('Forms', 'Save time with an account.\nYou can sign in at any time.', [button('Sign in'), button('Not now', close)]);

test('a press that a box had come in between of is made once more', async () => {
  const r = await scene(interrupted({ stop: ACCOUNT }), ['set Name: Sam\npress Next\nexpect Step 2 of 4\nset Town: Ottawa\ndone Filled in.']);
  assert.equal(r.told.length, 1, r.told[1]);
  assert.equal(acts(r.d, 'press one/Next'), 2);
  assert.equal(r.d.values['two/Town'], 'Ottawa');
});

test('but never one that sends, or anything on a page that has changed', async () => {
  let asked = 0;
  const one = () => page(1, { text: 'Your order', items: [field('Name'), button('Back'), button('Send order', (d) => (asked++ ? d.go('two') : d.show('stop')))] });
  const r = await scene({ ...FORM, ask: 'send the order', screens: { one, two: () => page(2), stop: ACCOUNT } }, ['press Send order\nexpect Step 2 of 4', 'done I could not send it.']);
  assert.equal(acts(r.d, 'press one/Send order'), 1);
  let known = false;
  const changed = () => page(1, { items: [field('Name'), ...(known ? [field('Second name')] : []), button('Back'), button('Next', (d) => (known ? d.go('two') : ((known = true), d.show('stop'))))] });
  const q = await scene({ ...FORM, screens: { one: changed, two: () => page(2), stop: ACCOUNT } }, ['press Next\nexpect Step 2 of 4', 'done It wants a second name.']);
  assert.equal(acts(q.d, 'press one/Next'), 1, 'there is a new field to fill in first');
});

test('a tour, news and something to turn on are waved off when they come up', async () => {
  for (const [text, yes, no] of [['New: focus time\nTake a short tour?', 'Start tour', 'Skip'], ['What is new in Forms\nSee the new look.', 'Show me', 'Skip for now'], ['Turn on design ideas?\nWe suggest layouts while you work.', 'Turn on', 'Not now'], ['Stay up to date\nMay we show you news from time to time?', 'Allow', 'No thanks'], ['Follow this trip?\nWe write to you when the fare changes.', 'Track prices', 'No thanks']]) {
    let yeses = 0;
    const r = await scene(interrupted({ stop: box('Forms', text, [button(yes, () => yeses++), button(no, close)]) }), ['press Next\nexpect Step 2 of 4\ndone There.']);
    assert.equal(r.told.length, 1, `${yes} | ${no}: ${r.told[1]}`);
    assert.equal(yeses, 0);
  }
});

test('a box that has to do with the request, or that may cost something, is left to the model', async () => {
  for (const [ask, text, yes, no] of [
    ['turn on design ideas in the presentation', 'Turn on design ideas?\nWe suggest layouts while you work.', 'Turn on', 'Not now'], ['fill in the form', 'Turn on backup?\nWithout it your files may be lost.', 'Turn on', 'Not now'],
    ['give me the tour of the program', 'Take a short tour?', 'Start tour', 'Skip'], ['fill in the form', 'Allow the camera to scan your card?', 'Allow', 'Not now'], ['make a layout with two columns', 'Turn on design ideas?\nWe suggest layouts while you work.', 'Turn on', 'Not now'],
  ]) {
    const r = await scene({ ...interrupted({ stop: box('Forms', text, [button(yes), button(no, close)]) }), ask }, ['press Next\nexpect Step 2 of 4\ndone There.', 'done I leave that to you.']);
    assert.equal(r.told.length, 2, `${ask}: ${text}`);
    assert.equal(acts(r.d, `press stop/${no}`), 0);
    assert.match(r.told[1], new RegExp(`A box has come up: <<<.*>>> \\(${yes} \\| ${no}\\)`, 's'));
    assert.ok(r.when[1] - r.when[0] < 5500, 'he does not wait for the page behind it');
  }
});

test('an offer that has to do with safety, access or money is theirs to turn down, in the other languages too', () => {
  const [, on] = require('../src/main/steps/offers'), list = (text) => ({ items: [{ name: 'Yes', front: true }, { name: 'No', front: true }], headings: [{ name: text, front: true }] });
  for (const text of [
    'Your PC may be at risk. Turn on the firewall?', 'Real-time virus scanning is off', 'Use a passkey next time?', 'Set up a PIN for this device?', 'Turn on Find my device?', 'Turn on fingerprint sign-in?', 'Turn on automatic renewal?', 'Turn on parental controls?', 'Turn on tracking prevention?', 'Malware scan is off',
    'Bestätigung in zwei Schritten einschalten?', 'Sicherung einschalten?', 'Kennwörter speichern?', 'Activer la double authentification ?', 'Activer la sauvegarde automatique ?', '¿Activar la verificación en dos pasos?', '¿Activar la copia de seguridad?', 'Attivare la protezione in tempo reale?', 'Back-up inschakelen?', 'Tweestapsverificatie inschakelen?', 'Ativar a verificação em duas etapas?', 'Standort freigeben?', 'Partager votre position ?',
  ]) assert.equal(on.fits(list(text), 'fill in the form', 'Forms'), false, text);
  for (const text of ['Turn on design ideas? We suggest layouts while you work.', 'Vorschläge für das Layout einschalten?', 'Activer les idées de conception ?', 'Turn on the new look?']) assert.equal(on.fits(list(text), 'fill in the form', 'Forms'), true, text);
});

test('what covers a thing is told with its words and buttons', async () => {
  const lib = () => ({ title: 'Photos', exe: 'photos', id: 4, text: 'October', items: [['row', 'IMG_1'], ['row', 'IMG_2'], button('Rename', (d) => d.show('taken'))] });
  const r = await scene({ ask: 'rename the photos', start: 'lib', screens: { lib, taken: box('Photos', 'There is a photo with this name already', [button('Replace it', close), button('Keep both', close)]) } }, ['press Rename\nwait 1\npress IMG_2\npress Rename', 'press Keep both\ndone Renamed.']);
  assert.match(r.told[1], /"IMG_2" is covered by .*On top lies a box: <<<There is a photo with this name already>>> \(Replace it \| Keep both\)/s);
});

test('a small box over a sheet is waved off before the cells are filled in', async () => {
  let filled = 0;
  const sheet = () => ({ title: 'Stations.xlsx - Excel', exe: 'excel', id: 2, text: 'A1', items: [button('Bold'), button('Sort')], pastes: () => filled++ });
  const r = await scene({ ask: 'put the numbers in my sheet', start: 'sheet', screens: { sheet, news: box('Excel', 'What is new in Excel\nSee the new look of the ribbon.', [button('Show me'), button('Not now', close)]) } }, ['say One moment.\nwait 1\nfill A1 a\\tb\\n1\\t2\ndone The numbers are in.'], { at: { 1200: (d) => d.show('news') } });
  assert.equal(r.told.length, 1, r.told[1]);
  assert.equal(filled, 1);
});

// --- after something went wrong ---------------------------------------------------------------------------------------------
const PHOTOS = ['IMG_1', 'IMG_2', 'IMG_3', 'IMG_4'];
/** A library in which one of the new names is taken, about which a box asks. */
function library() {
  const names = [...PHOTOS];
  let at = -1;
  const lib = () => ({ title: 'Photo Library', exe: 'photos', id: 4, text: 'October', items: [...names.map((n, i) => ['row', n, { does: () => (at = i) }]), button('Rename', (d) => at >= 0 && d.show('rename'))] });
  const taken = box('Photo Library', 'There is a photo with this name already\nWhat would you like to do?', [button('Replace it', close), button('Keep both', (d) => ((names[at] = `${d.name} (2)`), d.close()))]);
  const rename = box('Rename', 'A new name for this photo', [field('New name'), button('Cancel', close), button('OK', (d) => ((d.name = d.value('New name', 'rename')), d.name === 'Bridge' ? d.show('taken') : ((names[at] = d.name), d.close())))]);
  return { names, task: { ask: 'rename the photos, and keep both where a name is taken', start: 'lib', screens: { lib, rename, taken } } };
}
const renames = (list) => list.map(([a, b]) => `press ${a}\npress Rename\nexpect A new name for this photo\nset New name: ${b}\npress OK\nexpect October`).join('\n');

test('“rest” does the lines that were not run, beginning with the one that failed', async () => {
  const { names, task } = library();
  const r = await scene(task, [`${renames([['IMG_1', 'Harbour'], ['IMG_2', 'Bridge'], ['IMG_3', 'Market'], ['IMG_4', 'Tram']])}\ndone All four are renamed.`, 'press Keep both\nrest']);
  assert.match(r.told[1], /"press IMG_3" failed: "IMG_3" is covered by .* 12 later commands were not run\. `rest` on a line of its own does them, beginning again with “press IMG_3”/s);
  assert.deepEqual(names, ['Harbour', 'Bridge (2)', 'Market', 'Tram']);
  assert.equal(r.told.length, 2);
  assert.match(r.captions.at(-1), /All four are renamed/);
});

test('“rest next” leaves the failed one out, and with nothing left it says so', async () => {
  const { names, task } = library();
  const r = await scene(task, [`press Pictures\n${renames([['IMG_1', 'Harbour']])}`, 'rest next', 'rest', 'done Renamed.']);
  assert.match(r.told[1], /"press Pictures" failed/);
  assert.equal(names[0], 'Harbour');
  assert.match(r.told[3], /nothing is left over from before/);
});

test('nothing is kept for later when a place on the picture is in it, when they said no, or when they say something new', async () => {
  const { task } = library();
  const placed = await scene(task, ['press Pictures\nclick 300,400 Photo\npress Rename\nexpect A new name for this photo\nset New name: Harbour']);
  assert.match(placed.told[1], /4 later commands were not run\./);
  assert.doesNotMatch(placed.told[1], /`rest`/);
  const no = await scene(task, ['confirm Shall I rename all of them?\npress IMG_1\npress Rename\nexpect A new name for this photo\nset New name: Harbour'], { say: false });
  assert.doesNotMatch(no.told[1], /`rest`/);
  const fresh = library(), q = await scene(fresh.task, [`press Pictures\n${renames([['IMG_1', 'Harbour']])}`, 'wait 5', 'rest', 'done I stopped.'], { at: { 3000: (_d, talk) => talk.agent.send('no, call it Lighthouse', { how: 'fix' }) } });
  assert.ok(q.told.some((t) => /Lighthouse/.test(t)), 'he has heard it');
  assert.match(q.told.join('\n'), /nothing is left over from before/);
  assert.equal(fresh.names[0], 'IMG_1');
});

test('after the first thing that went wrong what has changed is shown, and the whole picture once more goes wrong', async () => {
  const wide = (p) => p.some((u) => /^img:1280:720/.test(u));
  const { task } = library();
  const r = await scene(task, ['press IMG_1\npress Rename\nexpect A new name for this photo\nexpect Something else', 'set New name: Bridge\npress OK\nexpect Something else', 'press Keep both\ndone Renamed.']);
  assert.match(r.told[1], /failed|Expected/);
  assert.ok(r.pictures[1].length && !wide(r.pictures[1]), String(r.pictures[1]));
  assert.match(r.told[2], /Two tries in a row have not worked/);
  assert.ok(wide(r.pictures[2]), String(r.pictures[2]));
});

test('a text that he has read is not sent once more, only what is new in it', async () => {
  const menu = Array.from({ length: 12 }, (_, i) => `Home, products, offers and journal, line ${i + 1} of the menu`).join('\n');
  const article = (n, to) => () => ({ title: `Article ${n}`, url: `news.example/${n}`, text: `Article ${n}\nThis is what article ${n} says, and nobody else.\n${menu}`, items: [button('Next article', (d) => d.go(to))] });
  const r = await scene({ ask: 'sum up both articles', start: 'one', screens: { one: article('one', 'two'), two: article('two', 'one') } }, ['read', 'press Next article\nexpect Article two\nread', 'done Both say what they say.']);
  assert.match(r.told[1], /line 7 of the menu/);
  assert.match(r.told[2], /This is what article two says/);
  assert.doesNotMatch(r.told[2], /line 7 of the menu/);
  assert.match(r.told[2], /\[1\d lines, word for word as in “Article one - Google Chrome” above\]/);
});

// --- the same thing in the way ------------------------------------------------------------------------------------------------
test('after the first go and two others at the same obstacle he is told to leave it and say what is in the way', async () => {
  const stuckPage = () => page(1, { items: [field('Name'), button('Back'), button('Submit form', () => {})] });
  const again = 'press Submit form\nexpect Thank you';
  const r = await scene({ ...FORM, screens: { one: stuckPage } }, [again, 'key enter\nexpect Thank you', 'click 400,300 Submit form\nexpect Thank you', 'done I could not finish: the form does not react to “Submit form”.']);
  assert.doesNotMatch(r.told[2], /Stop trying/);
  assert.match(r.told[3], /“Thank you” is in the way and has not worked 3 times.* Stop trying: finish with done, saying what is done, what stopped you/);
  assert.equal(r.told.length, 4);
  assert.match(r.captions.at(-1), /does not react/, 'and he may say so at once');
});

test('another message each time means that he gets somewhere, and is no obstacle that stays', async () => {
  let n = 0;
  const wants = ['', 'Enter the date as DD/MM/YYYY', 'The phone number must start with the country code', 'Choose a town from the list'];
  const one = () => page(1, { text: `Step 1 of 4\nPlease fill in all the fields.\n${wants[n]}`, items: [field('Name'), field('Date'), button('Back'), button('Next', (d) => (n++, d.show('one')))] });
  const r = await scene({ ...FORM, screens: { one } }, ['set Name: Sam\npress Next\nexpect Step 2 of 4', 'set Date: 04/05/1990\npress Next\nexpect Step 2 of 4', 'set Name: Sam Reed\npress Next\nexpect Step 2 of 4', 'done It wants a town.']);
  assert.match(r.told[3], /Choose a town/);
  assert.doesNotMatch(r.told[3], /Stop trying/);
});

test('a stage that he had to leave is told as left out, not as done', async () => {
  const plans = [], one = () => page(1, { items: [field('Name'), button('Back'), button('Submit form', () => {})] });
  const again = 'press Submit form\nexpect Thank you';
  const r = await scene({ ...FORM, screens: { one } }, [`plan Send the form | Look at the list | Close it\n${again}`, `key enter\nexpect Thank you`, 'click 400,300 Submit form\nexpect Thank you', 'done The form did not react, so I left it out.', 'done The form did not react, so I left it out.'], { at: { 1: (_d, talk) => talk.on('plan', (p) => p && plans.push(p)) } });
  assert.match(r.told[3], /Stage 1 \(“Send the form”\) does not get past “Thank you”, tried 3 times.* Go on with stage 2/);
  assert.deepEqual(plans[0], { steps: ['Send the form', 'Look at the list', 'Close it'], at: 1 });
  assert.deepEqual(plans.at(-1), { steps: ['Send the form', 'Look at the list', 'Close it'], at: 2, left: [1] });
});

test('as long as he goes by names he gets the whole picture again only every ninth time', async () => {
  const names = Array.from({ length: 14 }, (_, i) => `Field ${i + 1}`), wide = (p) => p.some((u) => /^img:1280:720/.test(u));
  const one = () => page(1, { items: [...names.map((n) => field(n)), button('Back')] });
  const r = await scene({ ...FORM, screens: { one } }, names.map((n) => `set ${n}: some words for ${n}`));
  const whole = r.pictures.map((p, i) => (wide(p) ? i : -1)).filter((i) => i >= 0);
  assert.equal(whole.length, 2);
  assert.ok(whole[1] >= 9, r.pictures.map(String).join(' '));
  const byPlace = await scene({ ...FORM, screens: { one } }, names.map((n, i) => `click 600,${140 + 30 * i} ${n}\ntype words for ${n}`));
  const next = byPlace.pictures.findIndex((p, i) => i && wide(p));
  assert.ok(next > 0 && next <= 6, `and every fifth time when he points: ${next}`);
});

test('the next one of a list with the same trouble is no further try at the first', async () => {
  const orders = ['Order Ash', 'Order Birch', 'Order Cedar', 'Order Damson'], one = () => page(1, { items: [...orders.map((o) => button(o)), button('Back')] });
  const r = await scene({ ...FORM, screens: { one } }, [`items ${orders.join(' | ')}\npress Mark as paid`, ...orders.slice(0, 3).map((o) => `miss ${o}: it is locked\npress Mark as paid`), 'miss Order Damson: it is locked\ndone None of them could be marked: they are locked.']);
  assert.equal(r.told.filter((t) => /Mark as paid/.test(t)).length, 4);
  assert.doesNotMatch(r.told.join('\n'), /is in the way and has not worked/);
});

test('what an “else” has made good is not done again by “rest” when something else stops him later', async () => {
  const pressed = [], lib = () => ({ title: 'Photo Library', exe: 'photos', id: 4, text: 'October', items: ['Album', 'Sunset', 'Upload', 'Lake', 'Tower'].map((n) => button(n, () => pressed.push(n))) });
  let cut = false; // the connection breaks in the middle of the upload, so nobody knows whether it went through
  const at = { 0: (_d, { agent }) => {
    const { step } = agent;
    agent.step = async function (cmd, batch) {
      await step.call(this, cmd, batch);
      if (/Upload/.test(JSON.stringify(cmd)) && !cut) throw ((cut = true), new Error('the connection timed out'));
    };
  } };
  const r = await scene({ ask: 'put the sunset online', start: 'lib', screens: { lib } }, ['press Everything\nelse press Album\npress Sunset\npress Upload\nwait 0.1\npress Lake\nwait 0.1\npress Tower', 'rest', 'done It is online.'], { at });
  assert.match(r.told[1], /The last change may have gone through\. Do not retry it\. 4 later commands were not run\./);
  assert.doesNotMatch(r.told[1], /`rest`/);
  assert.deepEqual(pressed, ['Album', 'Sunset', 'Upload']);
});

test('when the line and its “else” have both failed, “rest” begins with the line', async () => {
  const { names, task } = library();
  const r = await scene(task, [`press Pictures\nelse press Albums\n${renames([['IMG_1', 'Harbour']])}`, 'rest next', 'done Renamed.']);
  assert.match(r.told[1], /beginning again with “press Pictures”/);
  assert.equal(names[0], 'Harbour', 'and to leave it out is to leave out its way out as well');
});
