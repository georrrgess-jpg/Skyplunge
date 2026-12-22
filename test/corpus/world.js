'use strict';
// A pretend PC for the sentences in this folder, and what Bob would do with
// each of them. The same test runs on an older version of him for comparison.
//
// Every line of tuned.json and held.json is [what they say, what should happen, { in, after }].
//   in     the program in front (Chrome on Gmail otherwise)
//   after  what they said just before
// What should happen: "open Word > win+left" is done on this machine, step by
// step. " + model" at the end means the model finishes it, "model" alone that
// nothing may run here, and " | " parts equally good readings.
// held.json was written before the first line of language.js and kept shut while that was tuned. At the first
// look, with the answers as written, 236 of 248 commands were recognised (95.2%) and 2 of 188 look-alikes ran
// something. Then the misses were put right, and two answers that were wrong themselves (Skyscanner is a site he
// knows, Halloween had passed), so by now this set only guards what works: for a new rate, write new sentences.
// fresh.json takes its place: written before the code it was first tried on, and never tuned on. Read the numbers,
// not the sentences. Should it ever show a false alarm, put new sentences of that kind in traps.json.
// traps.json: more look-alikes, which must do nothing whatever is in front.
// everyday.json: 131 commands whose answers were taken from Bob and read through, so they count in no rate.

const NOW = new Date(2026, 11, 22, 10, 30); // a Tuesday

const INSTALLED = [
  'Google Chrome', 'Microsoft Edge', 'Firefox', 'Word', 'Excel', 'PowerPoint', 'Outlook', 'OneNote', 'Microsoft Teams', 'Slack', 'Spotify', 'Discord', 'Zoom Workplace', 'Notepad', 'Notepad++',
  'Visual Studio Code', 'Visual Studio 2022', 'Paint', 'Photos', 'Camera', 'Clock', 'Calculator', 'Calendar', 'Maps', 'Xbox', 'Steam', 'Snipping Tool', 'Sticky Notes', 'Sound Recorder', 'Phone Link', 'Terminal',
  'Windows PowerShell', 'Command Prompt', 'Control Panel', 'Task Manager', 'File Explorer', 'Settings', 'Microsoft Store', 'OBS Studio', 'VLC media player', 'Adobe Photoshop 2026', 'Adobe Acrobat', 'Audacity', 'GIMP 3.0.6',
  'Figma', 'Postman', 'Docker Desktop', 'WhatsApp', 'Telegram Desktop', 'Blender 5.0', 'PyCharm Community Edition', 'Git Bash', 'Git GUI', 'Minecraft Launcher', 'Epic Games Launcher', 'Windows Security', '7-Zip File Manager',
  'NVIDIA Control Panel', 'Cursor', 'Dropbox', 'OneDrive', 'Microsoft To Do', 'Media Player', 'Remote Desktop Connection', 'Character Map', 'Magnifier', 'On-Screen Keyboard', 'Narrator', 'Registry Editor', 'Event Viewer',
  'Disk Cleanup', 'System Information', 'Unity Hub', 'Roblox Player', 'Canva', 'ChatGPT', 'Grammarly', 'Zotero', 'RStudio', 'Arduino IDE', 'Logitech G HUB', 'Samsung Notes', 'Intel Graphics Command Center',
  'Realtek Audio Console', 'Weather', 'News', 'Solitaire & Casual Games', 'Clipchamp', 'Copilot', 'Power Automate', 'Quick Assist', 'Feedback Hub', 'Signal', 'Notion',
  'Downloads', 'Documents', 'Pictures', 'Recycle Bin',
];

const TABS = {
  Gmail: 'Inbox (4) - dana@example.com - Gmail', YouTube: 'Lofi beats to study to - YouTube', Planning: 'Q3 planning - Google Docs', 'Stack Overflow': 'Stack Overflow - Where developers learn, share, & build careers',
  Flights: 'Cheap flights to Lisbon - Skyscanner', News: 'BBC News - Home', Recipe: 'Lemon chicken recipe - Allrecipes', GitHub: 'Pull requests · skyline/web · GitHub',
};

const WINDOWS = [
  ['Chrome', `${TABS.Gmail} - Google Chrome`, 'chrome'], ['Excel', 'Q3 budget.xlsx - Excel', 'excel'], ['Word', 'Quarterly report.docx - Word', 'winword'], ['Slack', '#general - Acme - Slack', 'slack'], ['Spotify', 'Spotify Premium', 'spotify'],
  ['Files', 'Downloads - File Explorer', 'explorer'], ['VS Code', 'main.js - skyline - Visual Studio Code', 'code'], ['Notepad', 'notes.txt - Notepad', 'notepad'], ['Notepad 2', 'todo.txt - Notepad', 'notepad'],
];
const SCENES = {
  word: ['Word'], excel: ['Excel'], vscode: ['VS Code'], explorer: ['Files'], slack: ['Slack'], notepad: ['Notepad'], spotify: ['Spotify'],
  youtube: ['Chrome', `${TABS.YouTube} - Google Chrome`], docs: ['Chrome', `${TABS.Planning} - Google Chrome`], teams: ['Teams', 'Weekly sync | Microsoft Teams', 'ms-teams'],
};

/** The open windows, front to back, as Windows would list them. */
function world(scene = '') {
  const [name, title, exe] = SCENES[scene] || ['Chrome'];
  let list = WINDOWS.map(([label, t, e]) => ({ id: label, title: label === name && title ? title : t, exe: e }));
  if (exe) list.unshift({ id: name, title, exe });
  list = [...list.filter((w) => w.id === name), ...list.filter((w) => w.id !== name)];
  return list.map((w, i) => ({ ...w, front: i === 0, minimized: false }));
}

/** What the windows look like once these steps have run, as far as the next sentence cares. */
function happened(list, steps) {
  const front = (w) => [{ ...w, front: true }, ...list.filter((x) => x.id !== w.id).map((x) => ({ ...x, front: false }))];
  for (const s of steps) {
    if (s.kind === 'focus') list = front(list.find((w) => w.id === s.window));
    else if (s.kind === 'open' && s.target?.startsWith('http')) list = front({ id: 'Chrome', exe: 'chrome', title: `${new URL(s.target).hostname.replace(/^(?:www|open)\./, '').split('.')[0].replace('mail', 'Gmail').replace(/^./, (c) => c.toUpperCase())} - Google Chrome` });
    else if (s.kind === 'open' && s.app) list = front(list.find((w) => s.app.name.endsWith(w.id)) || { id: s.app.name, title: s.app.name, exe: s.app.name.toLowerCase() });
    else if (s.kind === 'tab') list = front({ id: 'Chrome', exe: 'chrome', title: `${TABS[tabOf(s)] || (s.orOpen ? s.title : TABS.Gmail)} - Google Chrome` });
  }
  return list;
}

const { pickTab } = require('../../src/main/apps');
function tabOf(step) {
  try {
    const { name } = pickTab(Object.values(TABS).map((n) => ({ name: n })), step.name, step.act === 'close' || step.guess, !!step.orOpen);
    return Object.keys(TABS).find((k) => TABS[k] === name);
  } catch {
    return '';
  }
}

const SITES = {
  'www.youtube.com': 'youtube', 'mail.google.com': 'gmail', 'www.google.com': 'google', 'docs.google.com': 'google docs', 'maps.google.com': 'google maps', 'www.netflix.com': 'netflix', 'www.reddit.com': 'reddit', 'x.com': 'twitter',
  'www.facebook.com': 'facebook', 'www.amazon.com': 'amazon', 'github.com': 'github', 'www.wikipedia.org': 'wikipedia', 'www.linkedin.com': 'linkedin', 'www.ebay.com': 'ebay', 'open.spotify.com': 'spotify',
};
const SEARCHES = [
  [/youtube\.com\/results\?search_query=(.*)/, 'youtube'], [/google\.com\/search\?udm=2&q=(.*)/, 'google images'], [/google\.com\/search\?q=(.*)/, 'google'], [/amazon\.com\/s\?k=(.*)/, 'amazon'], [/reddit\.com\/search\/\?q=(.*)/, 'reddit'],
  [/wikipedia\.org\/w\/index\.php\?search=(.*)/, 'wikipedia'], [/google\.com\/maps\/search\/(.*)/, 'google maps'], [/github\.com\/search\?.*q=(.*)/, 'github'], [/mail\/u\/0\/#search\/(.*)/, 'gmail'], [/ebay\.com\/sch\/.*_nkw=(.*)/, 'ebay'],
  [/spotify\.com\/search\/(.*)/, 'spotify'],
];

function page(url, browser) {
  const inside = browser ? ` in ${browser}` : '';
  const to = /google\.com\/maps\/dir\/.*destination=(.*)/.exec(url);
  if (to) return `directions ${decodeURIComponent(to[1]).toLowerCase()}`;
  for (const [re, name] of SEARCHES) {
    const m = re.exec(url);
    if (m) return `search ${name}: ${decodeURIComponent(m[1]).toLowerCase()}${inside}`;
  }
  const site = SITES[new URL(url).hostname];
  return (site ? `site ${site}` : `go ${url}`) + inside;
}

/** One step in the words of the corpus. */
function show(s) {
  const times = s.repeat > 1 ? ` x${s.repeat}` : '';
  if (s.kind === 'key') return s.combo + times;
  if (s.kind === 'keys') return s.combos.join(' ') + times;
  if (s.kind === 'open') {
    if (/^https?:/.test(s.target)) return page(s.target, s.browser);
    const own = /^ms-settings:(.+)/.exec(s.app?.cmd?.[1] || '');
    if (own) return `settings ${own[1]}`;
    return /^(?:Downloads|Documents|Pictures)$/.test(s.app?.name) ? `folder ${s.app.name.toLowerCase()}` : `open ${s.app?.name || s.target}`;
  }
  if (s.kind === 'folder') return `folder ${s.name}`;
  if (s.kind === 'focus') return `focus ${s.window}`;
  if (s.kind === 'close') return s.windows?.length > 1 ? `close all ${s.windows[0]}` : `close ${s.window}`;
  if (s.kind === 'window') return s.how + (s.window ? ` ${s.window}` : '');
  if (s.kind === 'tab') {
    const tab = tabOf(s);
    if (!tab && s.orOpen) return page(s.orOpen);
    return `${s.act === 'close' ? 'close ' : ''}tab ${tab || `?${s.name}`}`;
  }
  if (s.kind === 'scroll') return `scroll ${s.amount}`;
  if (s.kind === 'paste') return `paste${s.into ? ` into ${s.into}` : ''}`;
  if (s.kind === 'find') return `find ${s.text}`;
  if (s.kind === 'zoom') return `zoom ${s.level}`;
  if (s.kind === 'volume') return `volume ${s.level}`;
  if (s.kind === 'brightness') return `brightness ${s.level ?? `${s.by > 0 ? '+' : ''}${s.by}`}`;
  return s.kind;
}

/**
 * Everything that happens to a sentence before the model would be asked, in the order session.js does it.
 * @param kit { local, quick, facts?, apps } one version of Bob's modules
 */
function brain({ local, quick, facts, apps }) {
  const list = Object.assign(new apps.Apps(), { list: INSTALLED.map((name) => ({ name, cmd: ['x'] })) });
  const env = (windows, last) => ({
    findApp: (n) => list.find(n, 80), findWindow: (n, exact) => apps.findWindow(windows, n, exact), browsing: () => true, hasBrowser: (k) => /^(chrome|edge|firefox)$/.test(k), inked: () => false,
    apps: () => list.list, windows: () => windows, front: () => windows.find((w) => w.front), tabs: () => Object.values(TABS), last: () => last,
  });
  function decide(said, { in: scene, after } = {}) {
    let windows = world(scene), last = null;
    if (after) {
      const { steps } = local.plan(after, env(windows, null));
      windows = happened(windows, steps);
      last = { steps, text: after, at: Date.now() };
    }
    if (local.isStop(said)) return 'stop';
    if (quick.smallTalk(said)) return 'chat';
    const sum = quick.sums(said);
    if (sum) return `= ${sum.answer}`;
    if (facts?.aboutCost?.(said)) return '= cost';
    const fact = facts?.facts(said, { now: NOW, spoken: true, recent: true });
    if (fact) return `= ${fact.about || fact.answer}`;
    const sky = quick.weatherQuestion(said);
    if (sky) return `weather ${sky.place || 'home'} ${sky.when}`;
    const { steps, complete } = local.plan(said, env(windows, last));
    return steps.map(show).join(' > ') + (complete ? '' : steps.length ? ' + model' : 'model');
  }
  return { decide, env, list };
}

/** 'yes', 'partly' (it began right and left the rest to the model), 'missed' (all left to the model) or 'wrong'. */
function judge(got, want) {
  const wants = want.split(' | ');
  // An open tab of that site will do for "go to YouTube".
  if (/^tab /.test(got) && wants.includes(`site ${got.slice(4).toLowerCase()}`)) return 'yes';
  if (wants.some((w) => got === w || (w.startsWith('= ') && got.startsWith('= ') && got.toLowerCase().includes(w.slice(2).toLowerCase())))) return 'yes';
  if (got === 'model') return 'missed';
  if (got.endsWith(' + model')) {
    const begun = got.slice(0, -8);
    if (wants.some((w) => w.replace(/ \+ model$/, '').startsWith(`${begun} > `) || w === begun)) return 'partly';
  }
  return 'wrong';
}

const rows = (file) => Object.entries(require(`./${file}.json`)).flatMap(([group, list]) => list.map(([say, want, about = {}]) => ({ group, say, want, about })));

/** Runs a file of sentences. `alike`: those that sound like a command and are not one. */
function mark(kit, file) {
  const { decide } = brain(kit);
  const out = rows(file).map((r) => {
    const got = decide(r.say, r.about);
    return { ...r, got, mark: judge(got, r.want) };
  });
  const wanted = out.filter((r) => !r.want.split(' | ').includes('model'));
  const alike = out.filter((r) => r.want.split(' | ').includes('model'));
  return {
    rows: out, wanted: wanted.length, alike: alike.length,
    recognised: wanted.filter((r) => r.mark === 'yes').length, partly: wanted.filter((r) => r.mark === 'partly').length,
    falseAlarms: alike.filter((r) => r.mark === 'wrong'), wrong: wanted.filter((r) => r.mark === 'wrong'),
  };
}

module.exports = { NOW, INSTALLED, TABS, world, brain, mark, rows, show, judge };
