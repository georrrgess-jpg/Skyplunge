'use strict';
// The small wishes at the keyboard: their own details, the date or a sign typed where the cursor is, the clipboard, the
// address of a page, which windows are open, a program that hangs, the meeting that begins now. No model is asked.
// What he types goes through the same careful hand as dictation: never into a password box or into his own bar.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { understand } = require('../handy/phrases');
const { Scribe } = require('../dictation/scribe');
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const { isBrowser } = require('../apps');
const { pageTitle } = require('../guides');
const { shut } = require('../closing');

const MEETING = /https:\/\/(?:[\w-]+\.)*(?:zoom\.us\/(?:j|my|w|s)\/|teams\.microsoft\.com\/(?:l\/meetup-join|meet)\/|teams\.live\.com\/meet\/|meet\.google\.com\/|webex\.com\/|whereby\.com\/|gotomeeting\.com\/|chime\.aws\/)[^\s<>"')]*/i;
const MAILBOX = { google: 'https://mail.google.com/', microsoft: 'https://outlook.live.com/mail/' };
const MAILS = /\b(?:gmail|outlook|inbox|thunderbird|proton ?mail|yahoo mail|posteingang|bo[iî]te de r[eé]ception)\b/i;
const NO_SAVE = ['Don’t save', "Don't save", 'Don’t Save', "Don't Save", 'Nicht speichern', 'Ne pas enregistrer', 'No guardar', 'Non salvare', 'Não salvar', 'Niet opslaan'];
const SOON_MS = 20 * 60e3, SHOWN = 280;
const NEVER = new Set(['explorer', 'csrss', 'winlogon', 'dwm', 'system', 'services', 'lsass', 'svchost', 'bob', 'electron']); // without these there is no Windows, or no Bob
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

/** A value out of what they have told him: "My address is 5 Main St". @param names what it may be called */
function told(items, names) {
  for (const f of [...items].reverse()) for (const n of names) {
    const m = new RegExp(`^my (?:home |own |private )?${n} is (.{2,120})$`, 'i').exec(f.text);
    if (m) return m[1].trim();
  }
  return '';
}
const dateText = (days = 0, now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

module.exports = (ctx) => {
  const { talk, agent, input, uia, clipboard } = ctx;
  const front = () => (input.listWindows?.() || []).find((w) => w.front) || null;
  const say = (answer, more = {}) => ({ answer, ...more });
  const press = (...combos) => combos.reduce((p, keys) => p.then(() => input.combo(keys)), Promise.resolve());

  /** Types it as it stands, where the cursor is. @returns false when there is no place for it */
  async function type(text) {
    const one = new Scribe({ input, uia, agent, own: () => !!agent.composer?.focused?.(), stopMs: 1e9, ...ctx.dictationTimes });
    one.begin();
    try {
      if (await one.where()) return false;
      await one.turn(() => one.put(text));
      ctx.parts?.last?.typed();
      return true;
    } finally {
      await one.end();
    }
  }

  // --- what he knows of them -----------------------------------------------------------
  function own({ key, facts }) {
    let card = {};
    try {
      card = ctx.parts?.paperwork?.known?.() || {};
    } catch {} // locked: then only what they have told him
    if (key === 'address' && card.street) return [[card.street, card.unit].filter(Boolean).join(', '), [card.city, card.region, card.postalCode].filter(Boolean).join(' '), card.country].filter(Boolean).join(', ');
    const said = card[key] || (key === 'phone' && card.mobile) || told(ctx.parts?.memory?.memory?.items || [], facts);
    if (said) return said;
    const boxes = key === 'email' ? [...new Set((ctx.parts?.connections?.mailboxes?.() || []).map((a) => a.address).filter((a) => /@/.test(a)))] : [];
    return boxes.length === 1 ? boxes[0] : '';
  }

  const DO = {
    async own(r) {
      const value = own(r);
      // The dialog of ../dictation says where it can write; here the model would only guess at what it does not know either.
      if (!value) return say(`I don’t know your ${r.said} yet. Say “my ${r.said} is …” once and I’ll remember it, or fill in “My details”.`);
      return (await type(value)) ? say('Typed it.', { voice: '', known: `Typed their ${r.said}` }) : say('Click in the box where it belongs, then say it again.');
    },
    async write({ what, day, name }) {
      const text = what === 'date' ? dateText(day) : what === 'time' ? new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : what;
      return (await type(text)) ? say('Typed it.', { voice: '', known: `Typed ${name || what}` }) : say('Click where it belongs, then say it again.');
    },

    // --- the clipboard ---------------------------------------------------------------------
    async clipIs() {
      if (await agent.clip?.isSecret?.()) return say('Something private: a password program put it there, so I don’t look at it.');
      const [item] = (await clipboard.read().catch(() => null)) || [], text = String((await clipboard.readText().catch(() => '')) || '').trim();
      if (text) return say(text.length > SHOWN ? `${text.slice(0, SHOWN).trimEnd()}… (${text.length.toLocaleString('en-US')} letters in all)` : `“${text}”`, { voice: text.length > 80 ? 'It’s a longer text. Here is the beginning.' : text, known: 'Showed them what is on their clipboard' });
      if (item?.types?.some((t) => /^image\//.test(t))) return say('A picture. Ctrl and V puts it where you need it.');
      return say(item?.types?.length ? 'Files, or something else that isn’t text.' : 'Nothing is on your clipboard.');
    },
    async clipClear() {
      await clipboard.clear();
      agent.clip?.keep?.();
      return say('Your clipboard is empty now.');
    },
    async clipOld() {
      if (!ctx.isWin) return null;
      await press(['win', 'v']);
      return say('Here is what you copied last. Click the one you want.');
    },

    // --- the browser ------------------------------------------------------------------------
    async pageUrl() {
      const w = front();
      if (!w || !agent.clip?.take) return null;
      const url = (await agent.clip.take(async () => press(['ctrl', 'l'], ['ctrl', 'c']), { patience: 900 })).trim();
      await press(['esc'], ['f6']).catch(() => {});
      if (!/^[a-z][\w+.-]*:\/\/\S+$|^[\w-]+(?:\.[\w-]+)+\S*$/i.test(url)) return void (await agent.clip.giveBack()) || null;
      await agent.clip.leave(url);
      return say(`Copied: ${url.length > 90 ? `${url.slice(0, 90)}…` : url}`, { voice: 'Copied.', known: 'Copied the address of the page' });
    },
    async tabCount() {
      const w = front(), tabs = w && (await uia.tabs?.(w.id, input.windowInfo?.(w.id)).catch(() => null));
      return tabs?.length ? say(`${tabs.length === 1 ? 'Only this one' : `${tabs.length} tabs`} in this window.`) : null;
    },
    async stopPage() {
      await press(['esc']);
      return say('Stopped.', { voice: '' });
    },
    async history() {
      await press(['ctrl', 'shift', 'delete']);
      return say('Choose how far back in the window that opens, then press the delete button. That last step is yours.');
    },
    async closeTabs() {
      const w = front(), tabs = w && (await uia.tabs?.(w.id, input.windowInfo?.(w.id)).catch(() => null)), n = tabs?.length || 0;
      if (!w || !(await sure(`Close ${n > 1 ? `all ${n} tabs` : 'all the tabs'} of this window?`))) return w ? say('Okay, they stay.') : null;
      const { gone } = await shut(agent, w.id);
      return gone ? say(`Closed. Ctrl, Shift and T brings ${n > 1 ? `the ${n} tabs` : 'them'} back.`, { voice: 'Closed.' }) : null;
    },

    // --- windows and programs --------------------------------------------------------------
    windows() {
      const all = (input.listWindows?.() || []).filter((w) => w.title && !/^(?:program manager|settings host|windows input experience)$/i.test(w.title)), names = all.map((w) => pageTitle(w.title).slice(0, 44).trim());
      if (!names.length) return say('No windows are open.');
      return say(`${names.length === 1 ? 'One window' : `${names.length} windows`}: ${list(names.slice(0, 9).map((n) => `“${n}”`))}${names.length > 9 ? ` and ${names.length - 9} more` : ''}.`, { voice: names.length > 4 ? `${names.length} windows are open. They’re on your screen.` : undefined });
    },
    /** A program that hangs is ended by Windows, after a yes: what is not saved in it is lost. */
    async kill({ who }) {
      const all = input.listWindows?.() || [], w = who ? all.find((x) => x.exe && fits(x, who)) : front();
      // "Kill the sound" sounds a little like a program, and is none.
      if (!w) return who && known(who)?.toLowerCase().replace(/^microsoft /, '') === who.toLowerCase() && !hidden(all) ? say(`${known(who)} isn’t open.`) : null;
      const exe = String(w.exe || '').replace(/\.exe$/i, '').toLowerCase(), name = known(who) || pageTitle(w.title).split(/\s[-–—|]\s/).at(-1) || exe;
      if (!/^[\w .+()&-]{1,60}$/.test(exe) || NEVER.has(exe) || exe === 'applicationframehost') return null;
      if (!(await sure(`Force ${name} to close, all of its windows? What isn’t saved in it is lost.`))) return say('Okay, it stays open.');
      if (!(await (ctx.endTask || endTask)(exe))) return say(`Windows didn’t let me end ${name}.`);
      for (let i = 0; i < 20 && (input.listWindows?.() || []).some((x) => x.id === w.id); i++) await nap(100);
      return (input.listWindows?.() || []).some((x) => x.id === w.id) ? say(`${name} is still there. Try it in the Task Manager: Ctrl, Shift and Esc.`) : say(`${name} is closed.`);
    },
    /** Whoever closes windows was asked before this and found none. */
    notOpen({ who }) {
      const all = input.listWindows?.() || [];
      return all.length && !hidden(all) && !all.some((w) => fits(w, who)) ? say(`${known(who) || who.charAt(0).toUpperCase() + who.slice(1)} isn’t open.`) : null;
    },
    /** "Is Spotify still open?" Only of what is a program here or stands on the screen: whether the library is open is another question. */
    isOpen({ who }) {
      const mine = (input.listWindows?.() || []).filter((w) => w.title && fits(w, who)), name = known(who) || who.charAt(0).toUpperCase() + who.slice(1);
      if (!mine.length) return say(`No, I see no window of ${name}.`);
      return say(mine.length === 1 ? `Yes, ${name} is open.` : `Yes, with ${mine.length} windows: ${list(mine.slice(0, 5).map((w) => `“${pageTitle(w.title).replace(/\s[-–—|]\s[^-–—|]+$/, '').slice(0, 44).trim()}”`))}${mine.length > 5 ? ` and ${mine.length - 5} more` : ''}.`, mine.length > 2 ? { voice: `Yes, with ${mine.length} windows.` } : {});
    },
    async mail() {
      const w = (input.listWindows?.() || []).find((x) => MAILS.test(x.title));
      if (w) {
        await input.focusWindow?.(w.id);
        return say('Here’s your mail.', { voice: '' });
      }
      const [box, ...more] = ctx.parts?.connections?.mailboxes?.() || [], url = box && !more.length && (MAILBOX[box.kind] || (/@g(?:oogle)?mail\.com$/i.test(box.address) ? MAILBOX.google : ''));
      if (!url) return null;
      await (ctx.openLink || agent.openUrl)(url);
      return say('Opening your mail.', { voice: '' });
    },
    async saveAs() {
      const { exe = '' } = front() || {};
      await press(/^(?:winword|excel|powerpnt)/i.test(exe) ? ['f12'] : isBrowser(front() || {}) ? ['ctrl', 's'] : ['ctrl', 'shift', 's']);
      return say('Give it a name and choose where it goes.', { voice: '' });
    },
    async saveClose() {
      const w = front();
      if (!w || isBrowser(w)) return null;
      await press(['ctrl', 's']);
      await nap(ctx.saveMs ?? 700);
      // Something new in front asks where to: a file that was never saved. Then the closing waits.
      const now = front();
      if (now && (now.id !== w.id || input.popupsOver?.(w.id)?.length)) return say('It has no name yet. Save it there, then say “close it”.');
      const { gone, asks } = await shut(agent, w.id);
      return gone ? say('Saved and closed.') : say(asks ? 'It has a question before it closes. Please choose.' : 'I saved it, but it didn’t close.');
    },

    /** "Close this without saving": the question of the program is answered the way they have just said. */
    async discard() {
      const w = front();
      if (!w || isBrowser(w)) return null;
      const { gone, asks } = await shut(agent, w.id);
      if (gone) return say('Closed.');
      const box = asks && [...(input.popupsOver?.(w.id) || []), w.id].filter(Boolean);
      for (const id of box || []) {
        const no = await uia.find?.(id, NO_SAVE, { exact: true }).catch(() => null);
        if (!no) continue;
        await uia.pressIn(id, no);
        for (let i = 0; i < 25; i++, await nap(100)) if (!(input.listWindows?.() || []).some((x) => x.id === w.id)) return say('Closed without saving.');
      }
      return say(asks ? 'It asks something before it closes. Please choose.' : 'It didn’t close.');
    },
    async selectAll() {
      await press(['ctrl', 'a']);
      return say('All selected.', { voice: '' });
    },
    /** Its windows go to the desktop beside it. */
    async closeDesktop() {
      if (!ctx.isWin) return null;
      await press(['win', 'ctrl', 'f4']);
      return say('Closed that desktop. Its windows are on the one beside it.', { voice: 'Closed.' });
    },
    async shotTo({ to }) {
      const undo = ctx.parts?.undo?.inside, dir = undo?.where?.known?.()[to];
      if (!dir || !agent.saveScreenshot) return null;
      const file = await agent.saveScreenshot(), at = path.join(dir, path.basename(file));
      for (let i = 0; i < 30 && !fs.existsSync(file); i++) await nap(100); // it is on the clipboard first, and then saved
      try {
        await fs.promises.copyFile(file, at, fs.constants.COPYFILE_EXCL);
      } catch {
        return say(`I took it, but couldn’t put it in ${undo.where.name(dir)}. It’s in your Pictures, in “Bob”.`);
      }
      undo.done?.({ op: 'made', how: 'copy', from: file, to: at, time: Date.now() });
      return say(`It’s in ${undo.where.name(dir)}, and on your clipboard.`, { voice: 'Done.' });
    },

    // --- the meeting that begins ----------------------------------------------------------
    async join() {
      const remote = ctx.parts?.connections?.has?.('calendar'), calendars = ctx.parts?.calendar?.whole?.() || ctx.parts?.connections?.calendars;
      if (!remote && !ctx.parts?.calendar?.any?.()) return null;
      const now = Date.now(), { events } = await calendars.list(now - 3 * 36e5, now + 12 * 36e5), next = events.filter((e) => !e.allDay && e.end > now), at = (e) => new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const here = next.filter((e) => e.start < now + SOON_MS), linked = here.map((e) => ({ e, url: MEETING.exec(`${e.link || ''} ${e.place || ''} ${e.text || ''}`)?.[0] })).filter((x) => x.url);
      if (!here.length) return say(next.length ? `Nothing is on right now. “${next[0].title}” begins at ${at(next[0])}.` : 'You have no meeting today any more.');
      if (!linked.length) return say(`“${here[0].title}” has no link in your calendar.`);
      if (linked.length > 1) return say(`There are ${linked.length} at once: ${list(linked.map((x) => `“${x.e.title}”`))}. Which one?`);
      await (ctx.openLink || agent.openUrl)(linked[0].url);
      return say(`Opening “${linked[0].e.title}”. Your microphone and camera are as you left them.`, { voice: 'Opening your meeting.' });
    },
    async lastShot() {
      const { errands, open } = ctx.parts?.toolkit?.inside || {}, all = (await errands?.shots())?.all || [];
      if (!all.length || !open) return null;
      await open(all[0].file);
      return say('Here’s your last screenshot.', { voice: '' });
    },
  };

  const plain = (s) => String(s || '').toLowerCase().replace(/^(?:the|my) /, '').replace(/ (?:app|program|window)$/, '');
  const known = (who) => (who && ctx.apps?.find?.(plain(who), 0.9)?.name) || '';
  const fits = (w, who) => {
    const s = plain(who), exe = String(w.exe).toLowerCase().replace(/\.exe$/, '');
    return exe === s.replace(/ /g, '') || pageTitle(w.title).toLowerCase().split(/\s[-–—|]\s/).includes(s) || w.title.toLowerCase().split(/\s[-–—|]\s/).some((p) => p === s || p.endsWith(` ${s}`)) || { word: 'winword', excel: 'excel', powerpoint: 'powerpnt', edge: 'msedge', teams: 'ms-teams', 'vs code': 'code' }[s] === exe;
  };
  const hidden = (all) => all.some((w) => /^applicationframehost$/i.test(w.exe || '')); // its title is in the language of Windows, so it may be the one
  const endTask = (exe) => new Promise((resolve) => (ctx.isWin ? execFile('taskkill.exe', ['/IM', `${exe}.exe`, '/T', '/F'], { windowsHide: true, timeout: 8000 }, (e) => resolve(!e)) : resolve(false)));
  async function sure(question) {
    agent.halted = false; // an earlier stop is over
    return (await agent.askApproval(question)).yes;
  }

  talk.use({
    order: 12.5, brief: true, spot: true, // after the windows and the PC, before the tools for files
    match(text, { running, wasAsked } = {}) {
      if (wasAsked || agent.approval) return null;
      const r = understand(unwrapped(straight(text)).replace(/[.!?\s]+$/, ''), { browser: isBrowser(front() || {}), folder: /^explorer$/i.test(front()?.exe || '') });
      // What presses keys waits until his own hands are free; what only looks does not.
      if (!r || (running && !['clipIs', 'windows', 'tabCount', 'isOpen'].includes(r.act))) return null;
      if (r.act === 'isOpen') {
        const all = input.listWindows?.() || [], name = known(r.who).toLowerCase().replace(/^(?:microsoft|google) /, ''), said = plain(r.who).replace(/^(?:microsoft|google) /, '');
        if (!all.length || (!all.some((w) => fits(w, r.who)) && (name !== said || hidden(all)))) return null;
      }
      // With their mail connected, to "check" it is to hear what is new. Without, it is to look at it.
      if (r.act === 'mail' && /\bcheck\b/i.test(text) && ctx.parts?.connections?.has?.('mail')) return null;
      return { care: ['kill', 'closeTabs', 'own', 'write', 'discard', 'closeDesktop'].includes(r.act) ? 'certain' : 'soon', run: () => DO[r.act](r) };
    },
  });
  return { understand, type };
};
module.exports.told = told;
