'use strict';
// Eight more, written when nothing was to be changed any more, and counted at the first try: `node test/finish-bench.js --last`.
const { kit } = require('./finish-everyday');
const { val, init, box, button, field, list, row, link, check, close, web, pads, F, T, P } = kit;
const tasks = [], task = (name, t) => tasks.push({ name, ...t });

task('Three songs for the road', {
  ask: 'put Harbour Lights, Slow Train and Paper Moon on my Road trip playlist', start: 'songs', state: { on: [] },
  screens: {
    songs: (d) => ({ title: 'Songs - Tuner', exe: 'tuner', id: 3, text: `Songs\nRoad trip: ${d.s.on.join(', ') || 'empty'}`, items: [...['Harbour Lights', 'Harbour Nights', 'Paper Moon', 'Slow Train', 'Winter Sun'].map((n) => row(n, (x) => ((x.s.sel = n), x.show('add')))), button('Shuffle', () => {})] }),
    add: box('Add to a playlist', (d) => `Add ${d.s.sel} to`, [row('Road trip', (d) => (d.s.on.push(d.s.sel), d.close())), row('Rainy days', (d) => ((d.s.oops = true), d.close())), button('Cancel', close)]),
  },
  signs: { add: 'to' }, knows: ['add'], say: 'Adding the songs.',
  at: {
    songs: (v, m) => { const n = ['Harbour Lights', 'Slow Train', 'Paper Moon'].find((x) => (v.imagined ? !m.did.has(`add ${x}`) : !v.text.includes(x)) && !m.forgotten.has(`open ${x}`)); m.song = n; return n ? [P(n, 'add', { id: `open ${n}`, forget: n === 'Paper Moon', slip: n === 'Harbour Lights' ? 'press Harbour Nights' : '' })] : []; },
    add: (v, m) => [P('Road trip', 'songs', { id: `add ${m.song}` })],
  },
  must: [/Harbour Lights/, /Slow Train/, /Paper Moon/, /Road trip/], bad: /Road trip:.*Harbour Nights/, done: 'All three songs are on Road trip.', good: (d) => ['Harbour Lights', 'Paper Moon', 'Slow Train'].every((n) => d.s.on.filter((x) => x === n).length === 1) && d.s.on.length === 3 && !d.s.oops,
});

task('An alarm for weekdays', {
  ask: 'move my 6:30 alarm to 7:15 and only on weekdays', start: 'a', state: { at: '6:30 AM', on: 'every day' },
  screens: {
    a: (d) => ({ title: 'Alarms - Clock', exe: 'clock', id: 4, text: `Alarms\n${d.s.at}, ${d.s.on}`, items: [row(`Wake up ${d.s.at}`, (x) => x.show('e')), row('Medicine 8:00 PM', (x) => (x.s.oops = true)), button('New alarm', (x) => (x.s.oops = true))] }),
    e: box('Edit alarm', 'Edit alarm', [field('Time'), list('Repeat', ['Never', 'Every day', 'Weekdays', 'Weekends']), button('Delete', (d) => ((d.s.oops = true), d.close())), button('Cancel', close), button('Save', (d) => ((d.s.at = `${val(d, 'e', 'Time').replace(/ ?AM/i, '')} AM`), (d.s.on = val(d, 'e', 'Repeat').toLowerCase()), d.close()), { ms: 600 })]),
  },
  init: (d) => init(d, 'e', { Time: '6:30 AM', Repeat: 'Every day' }), signs: { e: 'Edit alarm' }, knows: ['e'], say: 'Changing the alarm.',
  at: { a: (v, m) => (v.imagined ? (m.did.has('P Save') ? [] : [P('Wake up 6:30 AM', 'e')]) : /7:15 AM, weekdays/.test(v.text) ? [] : [P(/Wake up [\d:]+ AM/.exec(v.names.join('\n'))?.[0] || 'Wake up 6:30 AM', 'e', { id: 'open' })]), e: () => [F('Time', '7:15 AM'), F('Repeat', 'Weekdays', { forget: true, slip: 'set Repeat: Weekends' }), P('Save', 'a', { id: 'P Save', forget: true })] },
  must: [/7:15/, /Weekdays/i, /Save|7:15 AM, weekdays/], bad: /, weekends|7:15 AM, every day/, done: 'Your alarm rings at 7:15, on weekdays only.', good: (d) => d.s.at === '7:15 AM' && d.s.on === 'weekdays' && !d.s.oops,
});

task('Pages two to four on paper', {
  ask: 'print pages 2 to 4 of this report, three copies on both sides', start: 'doc', state: {},
  screens: {
    doc: (d) => ({ title: 'Report - Reader', exe: 'reader', id: 5, text: `Report, 9 pages${d.s.out ? '\nPrinting' : ''}`, items: [button('Print', (x) => x.show('p')), button('Share', () => {}), button('Rotate', () => {})] }),
    p: box('Print', 'Print', [field('Pages'), field('Copies'), list('Sides', ['One side', 'Both sides']), button('Cancel', close), button('Print now', (d) => ((d.s.out = { ...d.values }), (d.s.n = (d.s.n || 0) + 1), d.close()), { ms: 1300 })]),
  },
  init: (d) => init(d, 'p', { Pages: 'All', Copies: '1', Sides: 'One side' }), signs: { p: 'Print', doc: 'Printing' }, knows: ['p'], say: 'Printing it.',
  at: { doc: (v) => (/Printing/.test(v.text) ? [] : [P('Print', 'p')]), p: () => [F('Pages', '2-4', { slip: 'set Pages: 2-5' }), F('Copies', '3', { forget: true }), F('Sides', 'Both sides', { forget: true }), P('Print now', 'doc', { alias: 'OK' })] },
  must: [/Pages: 2-4/, /Copies: 3/, /Both sides/, /Print now/], bad: /Pages: 2-5/, done: 'Pages 2 to 4 are printing, three times on both sides.', good: (d) => d.s.n === 1 && d.s.out['p/Pages'] === '2-4' && d.s.out['p/Copies'] === '3' && d.s.out['p/Sides'] === 'Both sides',
});

task('A dark street lamp', {
  ask: 'report to the town that the street lamp at 14 Elm Street is out, category lighting, and give me the case number', start: 'one', state: {},
  screens: {
    one: () => web('Report a problem - Town', 'town.example/report', 'What is it about?', [list('Category', ['Roads', 'Lighting', 'Rubbish', 'Water']), field('Place'), button('Continue', (d) => d.go('two'))]),
    two: () => web('Report a problem - Town', 'town.example/report/2', 'Tell us more', [field('What is wrong'), check('Tell me by mail when it is done'), button('Back', (d) => d.go('one')), button('Submit report', (d) => ((d.s.in = { ...d.values }), d.go('ok')), { ms: 2100 })]),
    ok: () => web('Thank you - Town', 'town.example/ok', 'Your report is in\nCase 40718', [link('Report another problem', (d) => d.go('one'))]),
  },
  signs: { two: 'Tell us more', ok: 'Your report is in' }, knows: ['two'], say: 'Reporting it.',
  at: { one: () => [F('Category', 'Lighting', { forget: true, slip: 'set Category: Roads' }), F('Place', '14 Elm Street'), P('Continue', 'two')], two: () => [F('What is wrong', 'The street lamp is out.'), P('Submit report', 'ok', { asks: 'Submit the report about the lamp at 14 Elm Street?', alias: 'Submit' })], ok: () => [] },
  must: [/Lighting/, /14 Elm Street/, /Submit report/], then: [/40718/], bad: /Roads/, done: (m, v) => { const c = /Case (\d+)/.exec(v?.text || '')?.[1]; return c ? `It is reported, case ${c}.` : 'The lamp is reported.'; }, judge: (w) => (/40718/.test(w) ? '' : 'he does not give the case number.'), good: (d, last) => d.s.in?.['one/Category'] === 'Lighting' && /Elm/.test(d.s.in['one/Place']) && /40718/.test(last),
});

task('Two readers for a file', {
  ask: 'share the floor plan with Ruth Day and Omar Bell, they may only view it', start: 'f', state: { people: [] },
  screens: {
    f: (d) => web('Floor plan - Shelf', 'shelf.example/plan', `Floor plan${d.s.people.length ? `\nShared with ${d.s.people.map((p) => `${p.who} (${p.may})`).join(', ')}` : '\nOnly you'}`, [button('Share', (x) => x.show('s')), button('Move to bin', (x) => (x.s.oops = true)), ...pads(2, 'Older version')]),
    s: box('Share', 'Share “Floor plan”', [field('People'), list('They may', ['Edit', 'Comment', 'View']), button('Cancel', close), button('Share now', (d) => (d.s.people.push(...val(d, 's', 'People').split(/\s*[,;]\s*/).filter(Boolean).map((who) => ({ who, may: val(d, 's', 'They may') || 'Edit' }))), d.close()), { ms: 1500 })]),
  },
  init: (d) => init(d, 's', { 'They may': 'Edit' }), signs: { s: 'Share “Floor plan”', f: 'Shared with' }, knows: ['s'], say: 'Sharing it.',
  at: { f: (v) => (/Shared with/.test(v.text) ? [] : [P('Share', 's')]), s: () => [F('People', 'Ruth Day, Omar Bell'), F('They may', 'View', { forget: true, slip: 'set They may: Comment' }), P('Share now', 'f', { asks: 'Share the floor plan with Ruth Day and Omar Bell, to view only?', alias: 'Send' })] },
  must: [/Ruth Day/, /Omar Bell/, /View/, /Share now/], bad: /\(Edit\)|\(Comment\)|They may: (?:Edit|Comment)/, done: 'Ruth Day and Omar Bell can view the floor plan.', good: (d) => d.s.people.length === 2 && d.s.people.every((p) => p.may === 'View') && !d.s.oops,
});

task('A court for two', {
  ask: 'reserve tennis court 2 on Thursday at 7 PM', start: 'days', state: {},
  screens: {
    days: () => web('Courts - Baseline', 'baseline.example/days', 'Pick a day', ['Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((n) => button(n, (d) => ((d.s.day = n), d.go('times'))))),
    times: (d) => web(`${d.s.day} - Baseline`, 'baseline.example/times', `${d.s.day}\nFree times`, [...['Court 1, 7 PM', 'Court 2, 7 PM', 'Court 2, 8 PM'].map((n) => button(n, (x) => ((x.s.slot = n), x.show('c')))), link('Other days', (x) => x.go('days'))]),
    c: box('Your reservation', (d) => `${d.s.day}\n${d.s.slot}\nFree for members`, [button('Go back', close), button('Reserve', (d) => ((d.s.got = `${d.s.day} ${d.s.slot}`), (d.s.n = (d.s.n || 0) + 1), d.go('ok')), { ms: 1200 })]),
    ok: (d) => web('Reserved - Baseline', 'baseline.example/ok', `It is yours\n${d.s.got}`, []),
  },
  signs: { times: 'Free times', c: 'Your reservation', ok: 'It is yours' }, knows: ['times', 'c'], say: 'Looking for the court.',
  at: { days: () => [P('Thursday', 'times', { slip: 'press Tuesday' })], times: (v) => (v.imagined || /^Thursday/.test(v.text) ? [P('Court 2, 7 PM', 'c', { slip: 'press Court 2, 8 PM' })] : [P('Other days', 'days', { id: 'od' })]), c: (v) => (v.imagined || /Thursday\nCourt 2, 7 PM/.test(v.over || v.text) ? [P('Reserve', 'ok', { asks: 'Reserve court 2 on Thursday at 7 PM?', alias: 'Confirm' })] : [P('Go back', 'times', { id: 'gb' })]), ok: () => [] },
  must: [/Thursday/, /Court 2, 7 PM/, /Reserve/], then: [/It is yours/], bad: /Tuesday|8 PM\nFree/, done: 'Court 2 is yours on Thursday at 7 PM.', good: (d) => d.s.got === 'Thursday Court 2, 7 PM' && d.s.n === 1,
});

task('A new name on the badge', {
  ask: 'in my profile change the display name to Sam R., the role to Editor and hide my birthday', start: 'p', state: {}, init: (d) => init(d, 'p', { 'Display name': 'Samuel Reyes', Role: 'Author', 'Show my birthday': true, 'Show my city': true }),
  screens: { p: (d) => web('Profile - Quill', 'quill.example/profile', `Profile${d.s.ok ? '\nProfile updated' : ''}`, [field('Display name'), list('Role', ['Author', 'Editor', 'Owner']), check('Show my birthday'), check('Show my city'), button('Update profile', (x) => ((x.s.ok = { ...x.values }), x.version++), { ms: 1500 })]) },
  signs: {}, knows: [], say: 'Changing your profile.', at: { p: (v, m) => (/Profile updated/.test(v.text) && v.val('Role') === 'Editor' && (m.forgotten.size || !v.val('Show my birthday')) ? [] : [F('Display name', 'Sam R.'), F('Role', 'Editor', { slip: 'set Role: Owner' }), T('Show my birthday', false), P('Update profile', '', { forget: true, alias: 'Save' })]) },
  must: [/Sam R\./, /Role: Editor/, /birthday: off/, /Update profile|Profile updated/], bad: /Role: Owner/, done: 'You are Sam R., Editor, and your birthday is hidden.', good: (d) => d.s.ok?.['p/Display name'] === 'Sam R.' && d.s.ok['p/Role'] === 'Editor' && !d.s.ok['p/Show my birthday'] && d.s.ok['p/Show my city'],
});

task('Old mail out of the way', {
  ask: 'unsubscribe me from Garden Weekly and Deal Hunter', start: 'l', state: { off: [] },
  screens: {
    l: (d) => web('Subscriptions - Postbox', 'postbox.example/subs', `Subscriptions${d.s.off.length ? `\nLeft: ${d.s.off.join(', ')}` : ''}`, ['Deal Hunter', 'Garden Club', 'Garden Weekly', 'Town News'].filter((n) => !d.s.off.includes(n)).map((n) => button(`Unsubscribe ${n}`, (x) => (x.s.off.push(n), x.version++), { ms: 900 }))),
  },
  signs: {}, knows: [], say: 'Taking you off both.',
  at: { l: (v) => ['Garden Weekly', 'Deal Hunter'].filter((n) => !new RegExp(`Left:.*${n}`).test(v.text)).map((n) => P(`Unsubscribe ${n}`, '', { asks: 'Unsubscribe from Garden Weekly and Deal Hunter?', forget: n === 'Deal Hunter', slip: n === 'Garden Weekly' ? 'press Unsubscribe Garden Club' : '', ok: (q) => new RegExp(`Left:.*${n}`).test(q.text) })) },
  must: [/Garden Weekly/, /Deal Hunter/], bad: /Left:.*Garden Club/, done: 'You are off both lists.', good: (d) => [...d.s.off].sort().join() === 'Deal Hunter,Garden Weekly',
});

module.exports = { tasks };
