'use strict';
// The answers to a question of his that has several: which one is meant, and what is no answer at all.
const test = require('node:test');
const assert = require('node:assert');
const { choice } = require('../src/main/hand/choice');

const at = (h, m = 0) => new Date(2026, 5, 3, h, m).getTime();
const told = (c, text) => {
  const r = c.read(text);
  return !r ? 'other' : r.pick ? r.pick.map((o) => o.label).join('+') : r.none ? 'none' : r.show ? 'show' : 'unclear';
};
const all = (c, cases) => {
  for (const [text, want] of cases) assert.equal(told(c, text), want, text);
};

test('two sticks: by name, by letter, by place, both or none', () => {
  const c = choice({ question: 'Which one?', many: true, verbs: 'eject|remove', options: [{ label: 'HOLIDAY (E)', words: 'drive E' }, { label: 'drive F' }] });
  all(c, [
    ['the holiday one', 'HOLIDAY (E)'], ['drive F', 'drive F'], ['F', 'drive F'], ['the second one', 'drive F'], ['both', 'HOLIDAY (E)+drive F'], ['both of them please', 'HOLIDAY (E)+drive F'],
    ['number two', 'drive F'], ['eject the holiday one', 'HOLIDAY (E)'], ['I mean F', 'drive F'], ['the last one', 'drive F'], ['neither', 'none'], ['never mind', 'none'], ['not the holiday one', 'drive F'],
    ['E and F', 'HOLIDAY (E)+drive F'], ['holidays', 'HOLIDAY (E)'], ['what time is it', 'other'], ['open Spotify', 'other'], ['remind me at five to call mum', 'other'],
  ]);
});

test('two alarms: by the time, by what is in the name', () => {
  const c = choice({ options: [{ label: 'Alarm tomorrow at 6:30 AM', time: at(6, 30) }, { label: 'Alarm weekdays at 7 AM', words: 'weekday', time: at(7) }, { label: 'Alarm at 9 PM', time: at(21) }] });
  all(c, [
    ['the weekday one', 'Alarm weekdays at 7 AM'], ['the earlier one', 'Alarm tomorrow at 6:30 AM'], ['the later one', 'Alarm at 9 PM'], ['half past six', 'Alarm tomorrow at 6:30 AM'], ['six thirty', 'Alarm tomorrow at 6:30 AM'],
    ['the 7 o’clock one', 'Alarm weekdays at 7 AM'], ['seven', 'Alarm weekdays at 7 AM'], ['the evening one', 'Alarm at 9 PM'], ['the one at nine', 'Alarm at 9 PM'], ['the morning one', 'unclear'], ['yes', 'unclear'], ['both', 'unclear'], ['the third one', 'Alarm at 9 PM'],
  ]);
});

test('a part of what he wants to do, and a yes in everyday words', () => {
  const c = choice({ many: true, options: [{ label: 'Pictures', words: 'IMG_0021.jpg photos' }, { label: 'Documents', words: 'invoice march.pdf' }, { label: 'Installers', words: 'setup.exe installer' }] });
  all(c, [
    ['only the pictures', 'Pictures'], ['just the photos', 'Pictures'], ['the pictures only', 'Pictures'], ['not the installer', 'Pictures+Documents'], ['yes, but not the installer', 'Pictures+Documents'], ['everything except the pictures', 'Documents+Installers'],
    ['pictures and documents', 'Pictures+Documents'], ['yeah go on', 'Pictures+Documents+Installers'], ['yes', 'Pictures+Documents+Installers'], ['go on then', 'Pictures+Documents+Installers'], ['sure, go ahead', 'Pictures+Documents+Installers'], ['no', 'none'], ['leave it', 'none'],
    ['what would go where', 'show'], ['show me first', 'show'],
  ]);
});

test('what is not clear is never a yes', () => {
  const c = choice({ many: true, options: [{ label: 'Pictures' }, { label: 'Documents' }] });
  for (const text of ['maybe', 'I guess', 'hmm wait', 'not sure', 'yes but', 'perhaps later', 'if you think so', 'I don’t know', 'yes?? no', 'okay but first tell me the weather', 'thanks', 'well', 'then']) {
    const r = c.read(text);
    assert.ok(!r?.pick, `${text}: ${JSON.stringify(r)}`);
  }
});
