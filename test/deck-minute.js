'use strict';
// A lively minute, made up: one large job in seven stages, five questions asked meanwhile, jobs beside it of which one
// waits for another, one needs a yes and one fails. For the tests, the bench and the pictures of the deck, which draw
// from nothing else. `minute(12.5)` is how things stand after twelve and a half seconds.
// It also runs in a page: everything that `minute` needs is inside it.

function minute(s, { at0 = 0 } = {}) {
  const at = (sec) => at0 + sec * 1000, done = (end) => s >= end, clip = (v) => Math.max(0, Math.min(1, v));
  const STAGES = [[0, 'Read the last three mails'], [8, 'Find the open offers'], [17, 'Compare the numbers'], [25, 'Fill in the sheet'], [35, 'Write the summary'], [45, 'Make the slides'], [54, 'Check everything']];
  const END = 60, stage = STAGES.filter(([t]) => t <= s).length, threads = [], jobs = [];
  const card = (id, title, kind, more) => jobs.push({ id, title, ask: title, kind, state: 'working', step: '', steps: [], after: [], sharedWith: '', again: false, question: 0, group: 0, usd: 0, at: at(0), spot: null, place: '', program: '', written: '', needs: '', can: { pause: true, tell: true }, ...more });
  const thread = (id, title, start, more) => threads.push({ id, kind: id[0] === 'a' ? 'answer' : 'job', title, state: 'thinking', text: '', note: '', progress: null, started: at(start), ended: 0, cost: 0, free: false, sources: [], parent: null, said: false, actions: ['open', 'copy', 'more', 'pin'], ...more });

  // The large one
  const over = done(END);
  thread('job-1', 'Get everything ready for the client meeting', 0, { state: over ? 'done' : 'working', note: over ? 'All seven steps are done' : STAGES[stage - 1][1], progress: clip(s / END), ended: over ? at(END) : 0, text: over ? 'The sheet, the summary and eight slides are in the folder “Client meeting”.' : '', cost: 0.021 * clip(s / END), actions: over ? ['open', 'copy', 'more', 'pin'] : ['open', 'stop'] });
  if (!over) card('job-1', 'Get everything ready for the client meeting', 'hands', { step: STAGES[stage - 1][1], steps: STAGES.slice(0, stage).map((x) => x[1]), place: 'Offers.xlsx', program: 'excel', usd: 0.021 * clip(s / END), spot: { x: 0.42, y: 0.38, act: 'type', text: '12,400', at: at(Math.floor(s / 3) * 3) } });

  // The questions
  const ask = (id, title, start, end, state, notes, text, more = {}) => {
    if (s < start) return;
    const u = (s - start) / (end - start), writes = u > 0.72;
    const shown = done(end) ? text : writes ? text.slice(0, Math.max(1, Math.round(text.length * clip((u - 0.72) / 0.28)))) : '';
    thread(id, title, start, { state: done(end) ? 'done' : writes ? 'thinking' : state, note: done(end) ? '' : writes ? 'Writing it down' : notes[Math.min(notes.length - 1, Math.floor((u / 0.72) * notes.length))], text: shown, ended: done(end) ? at(end) : 0, said: s >= end + 2.5, ...more, ...(done(end) ? {} : { actions: ['stop'], sources: [], cost: 0 }) });
  };
  ask('a1', 'What time is it in Tokyo?', 4, 5.2, 'thinking', ['Looking at the clock'], 'It is 4:12 in the morning in Tokyo, eight hours ahead of you.', { free: true });
  ask('a2', 'Who won the cup final last night?', 10, 17, 'searching', ['Searching the web', 'Reading three pages'], 'Rovers won 2 to 1 after extra time. Both of their goals came in the last twenty minutes, the second from a corner in the 118th minute. City had been ahead since the first half and hit the post twice.', { cost: 0.011, sources: [{ title: 'Cup final report', url: 'https://example.com/final' }, { title: 'Match facts', url: 'https://example.org/facts' }] });
  ask('a3', 'What is on my calendar this afternoon?', 13, 19, 'looking', ['Looking at your calendar'], 'Two things: the budget call at 2:30 and the dentist at 5. Nothing overlaps.', { free: true });
  ask('a4', 'How do I say “we look forward to it” in Italian?', 15, 18, 'thinking', ['Thinking'], '“Non vediamo l’ora.” In a formal letter: “Restiamo in attesa.”', { cost: 0.0004 });
  ask('a5', 'Is the 6:40 flight to Rome on time?', 38, 46, 'searching', ['Searching the web', 'Reading the airport’s page'], 'Yes. It leaves at 6:40 from gate B14, and boarding begins at 6:05.', { cost: 0.0104, sources: [{ title: 'Departures', url: 'https://example.net/departures' }] });

  // Two jobs beside it, the second of which waits for the first
  if (s >= 6) {
    const end = 34, fin = done(end), n = Math.min(3, Math.floor((s - 6) / 9));
    thread('side-2', 'Three hotels in Rome under 150', 6, { state: fin ? 'done' : 'working', note: fin ? '' : ['Searching the web', 'Comparing prices', 'Reading the reviews', 'Reading the reviews'][n], progress: fin ? 1 : clip((s - 6) / 28), text: fin ? 'Hotel Aurelia, 128 a night, the best rated of the three. Casa Fiori is 112 and Villa Rosa 141.' : '', ended: fin ? at(end) : 0, cost: fin ? 0.014 : 0.004, said: s >= end + 6, sources: fin ? [{ title: 'Hotel Aurelia', url: 'https://example.com/aurelia' }] : [], actions: fin ? ['open', 'copy', 'more', 'pin'] : ['open', 'stop'] });
    if (!fin) card('side-2', 'Three hotels in Rome under 150', 'web', { step: ['Searching the web', 'Comparing prices', 'Reading the reviews', 'Reading the reviews'][n], steps: ['Searched for hotels in Rome', 'Compared twelve prices', 'Read the reviews'].slice(0, n + 1), place: 'example.com', usd: 0.004, at: at(6), spot: { x: 0.6, y: 0.5, act: 'press', text: '', at: at(Math.floor(s / 4) * 4) } });
    if (s >= 7) {
      const go = 34, stop = 52, last = done(stop), on = done(go);
      thread('side-3', 'Put the hotels in a sheet', 7, { state: last ? 'done' : on ? 'working' : 'waiting', note: last ? '' : on ? 'Filling in the sheet' : 'Waits for the hotels', progress: last ? 1 : on ? clip((s - go) / (stop - go)) : null, text: last ? 'The sheet “Rome” has the three hotels with price, rating and link.' : '', ended: last ? at(stop) : 0, cost: last ? 0.003 : 0, said: s >= stop + 5, parent: 'side-2', actions: last ? ['open', 'copy', 'pin'] : ['stop'] });
      if (!last) card('side-3', 'Put the hotels in a sheet', 'pc', { state: on ? 'working' : 'after', step: on ? 'Filling in the sheet' : 'Waits for “Three hotels in Rome under 150”', after: on ? [] : ['side-2'], place: on ? 'Rome.xlsx' : '', program: 'excel', at: at(7), can: on ? { pause: true, tell: true } : { pause: true, tell: true, first: true } });
    }
  }
  // One that needs a yes
  if (s >= 12) {
    const q = s >= 26 && s < 33, end = 41, fin = done(end);
    thread('side-4', 'Tidy the downloads folder', 12, { state: fin ? 'done' : q ? 'asking' : 'working', note: fin ? '' : q ? 'Needs your yes' : 'Sorting 214 files', progress: fin ? 1 : clip((s - 12) / 29), text: fin ? '214 files are sorted into six folders. The 14 old installers are in the Recycle Bin.' : q ? 'May I move 14 old installers to the Recycle Bin?' : '', ended: fin ? at(end) : 0, cost: 0.002, said: s >= end + 5, actions: fin ? ['open', 'copy', 'pin'] : ['open', 'stop'] });
    if (!fin) card('side-4', 'Tidy the downloads folder', 'pc', { state: q ? 'asking' : 'working', question: q ? 4 : 0, step: q ? 'May I move 14 old installers to the Recycle Bin?' : 'Sorting 214 files', steps: ['Looked at 214 files', 'Made six folders'], place: 'Downloads', program: 'files', usd: 0.002, at: at(12) });
  }
  // One that fails
  if (s >= 20) {
    const end = 30, bad = done(end);
    thread('side-5', 'Book the small meeting room', 20, { state: bad ? 'failed' : 'working', note: bad ? '' : 'Opening the booking page', progress: null, text: bad ? 'The booking page wants you to sign in first. Sign in, then I can try again.' : '', ended: bad ? at(end) : 0, cost: 0.003, said: s >= end + 5, actions: bad ? ['retry', 'copy'] : ['open', 'stop'] });
    if (!bad) card('side-5', 'Book the small meeting room', 'web', { step: 'Opening the booking page', steps: ['Opened the booking page'], place: 'rooms.example.com', usd: 0.003, at: at(20) });
  }
  // One that has not begun and can be moved about
  if (s >= 22 && s < 57) card('side-6', 'Rename the scans by date', 'pc', { state: 'waiting', step: 'Waiting for a turn', place: '', program: 'files', at: at(22), can: { pause: true, tell: true, first: true } });
  if (s >= 22 && s < 57) thread('side-6', 'Rename the scans by date', 22, { state: 'waiting', note: 'Waits for a turn', actions: ['stop'] });
  if (s >= 23 && s < 58) card('side-7', 'Write the thank-you letter', 'think', { state: 'waiting', step: 'Waiting for a turn', at: at(23), can: { pause: true, tell: true, first: true } });
  if (s >= 23 && s < 58) thread('side-7', 'Write the thank-you letter', 23, { state: 'waiting', note: 'Waits for a turn', actions: ['stop'] });

  threads.sort((a, b) => b.started - a.started || (a.id < b.id ? 1 : -1));
  const plan = over ? null : { steps: STAGES.map((x) => x[1]), at: stage };
  return { threads: threads.slice(0, 24), jobs, plan, ask: null, now: at(s), stages: STAGES.map(([t, name]) => ({ at: at(t), name })) };
}

if (typeof module !== 'undefined') module.exports = { minute };
