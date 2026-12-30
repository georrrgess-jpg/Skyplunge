'use strict';
// The guides for AI programs: the right window gets the right one, the user always sends himself, and each wish brings its line.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appOf, mentioned, advice, recipes } = require('../src/main/guides');
const { assess } = require('../src/main/risk');
const { handOf } = require('../src/main/pen/layout');
const { programs } = require('../src/main/know/ai');

const KEYS = ['chatgpt', 'claude', 'notebooklm', 'gemini', 'perplexity', 'copilot', 'midjourney', 'suno', 'runway', 'elevenlabs', 'cursor', 'v0', 'huggingface', 'ideogram', 'flow'];
const chrome = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' });
const edge = (title) => ({ title: `${title} - Personal - Microsoft\u200b Edge`, exe: 'msedge' });

test('the windows and pages of AI programs are known', () => {
  assert.deepEqual(programs.map((p) => p.key).sort(), [...KEYS].sort());
  const pages = {
    ChatGPT: 'chatgpt', 'ChatGPT - Travel planner': 'chatgpt', 'Trip ideas - ChatGPT': 'chatgpt', Claude: 'claude', 'Letter to the landlord - Claude': 'claude', 'Google Gemini': 'gemini', 'Trip ideas - Google Gemini': 'gemini',
    NotebookLM: 'notebooklm', 'Biology notes - NotebookLM': 'notebooklm', 'Gemini Notebook': 'notebooklm', 'Biology notes - Gemini Notebook': 'notebooklm', Perplexity: 'perplexity', 'Microsoft Copilot': 'copilot', 'Microsoft Copilot: Your AI companion': 'copilot',
    'Explore - Midjourney': 'midjourney', Midjourney: 'midjourney', Suno: 'suno', 'Rain on Sunday | Suno': 'suno', Runway: 'runway', 'Dashboard | Runway': 'runway', 'Text to Speech | ElevenLabs': 'elevenlabs', v0: 'v0', 'Shop page - v0': 'v0', 'v0 by Vercel': 'v0',
    'someone/small-model · Hugging Face': 'huggingface', HuggingChat: 'huggingface', Ideogram: 'ideogram', 'Google Flow': 'flow',
  };
  for (const [title, key] of Object.entries(pages)) assert.equal(appOf(chrome(title)), key, title);
  for (const title of ['ChatGPT', 'Letter to the landlord - Claude', 'Google Gemini']) assert.notEqual(appOf(edge(title)), 'web', title);
  for (const exe of ['chatgpt', 'claude', 'perplexity', 'copilot', 'm365copilot', 'elevenlabs']) assert.equal(appOf({ title: 'Something', exe }), exe.replace('m365', ''), exe);
});

test('a page about something of that name is not that program', () => {
  const not = [
    'Claude Monet - Wikipedia', 'Claude Debussy | Biography', 'Claude Shannon and the birth of information', 'Jean-Claude Van Damme - IMDb', 'Gemini - Horoscope', 'Daily horoscope - Gemini', 'Gemini (constellation) - Wikipedia', 'Gemini and Virgo: do they fit?', 'Project Gemini - NASA',
    'How to use ChatGPT - YouTube', 'ChatGPT raises its limits - Reuters', 'ChatGPT vs Claude: which is better?', 'chatgpt login - Google Search', 'Cursor', 'cursor - CSS | MDN', 'Copilot', 'The copilot who landed the plane - BBC News', 'GitHub Copilot documentation', 'Paris runway looks for spring', 'Runway 27L closed at Heathrow - BBC News',
    'Perplexity in language models explained', 'Suno sued by record labels - Reuters', 'v0.1 release notes', 'Hugging face emoji meaning', 'Ideograms of ancient China', 'Flow - the psychology of doing', 'Midjourney pictures win a prize | The Guardian', 'Cash Flow - Google Sheets',
  ];
  assert.ok(not.length >= 25);
  for (const title of not) for (const w of [chrome(title), { title, exe: 'firefox' }]) assert.ok(!KEYS.includes(appOf(w)), `${title} is ${appOf(w)}`);
});

test('they are known by what people say, and other things of that name are not', () => {
  const said = {
    'ask chatgpt for a recipe': ['chatgpt'], 'open claude': ['claude'], 'put this into gemini': ['gemini'], 'make a notebook in NotebookLM': ['notebooklm'], 'add it to gemini notebook': ['notebooklm'], 'look it up on perplexity': ['perplexity'], 'ask copilot about this': ['copilot'], 'ask microsoft copilot': ['copilot'],
    'a picture prompt for midjourney': ['midjourney'], 'make a video in runway': ['runway'], 'open runway': ['runway'], 'a song with suno': ['suno'], 'read it with eleven labs': ['elevenlabs'], 'open cursor': ['cursor'], 'use the cursor editor': ['cursor'], 'build it in v0': ['v0'], 'find it on hugging face': ['huggingface'], 'a logo with ideogram': ['ideogram'], 'make a clip in google flow': ['flow'],
    'who was Claude Monet': [], 'play Claude Debussy': [], 'a film with Jean-Claude Van Damme': [], 'my star sign is gemini': [], 'she is a gemini': [], 'the copilot landed the plane': [], 'my copilot was asleep': [], 'the plane is on the runway': [], 'what was on the runway in Milan': [], 'runway shows in Paris': [], 'move the cursor to the end': [], 'put the cursor in the box': [], 'the cursor is stuck': [], 'send the hugging face emoji': [], 'go to v0.2': [], 'check my cash flow': [],
  };
  for (const [text, keys] of Object.entries(said)) assert.deepEqual(mentioned(text).filter((k) => KEYS.includes(k)), keys, text);
  assert.ok(!mentioned('turn on github copilot').includes('copilot'));
});

test('every guide leaves the sending to the user, and no line sends or fills in by address', () => {
  for (const p of programs) {
    assert.match(p.guide, /never [^.:]*\bpress\b/i, p.key);
    assert.match(p.guide, /the user (?:pastes with ctrl\+v, )?reads and sends/, p.key);
    const all = [p.guide, ...(p.more || []), ...(p.jobs || [])].map((l) => (Array.isArray(l) ? l[1] : l));
    for (const line of all) {
      assert.doesNotMatch(line, /[?&](?:q|prompt|query|text)=/, line);
      assert.doesNotMatch(line, /\u2014|[$€£]\s?\d/, line);
    }
    if (p.key !== 'flow') assert.match(p.guide, new RegExp(`\`aide ${p.key}: WISH\``), p.key);
  }
  for (const key of ['midjourney', 'suno']) assert.match(programs.find((p) => p.key === key).guide, /never paste/, key);
});

test('they are short', () => {
  for (const p of programs) {
    assert.ok(p.guide.length <= 420, `${p.key} is ${p.guide.length} long`);
    for (const [when, line] of p.jobs) assert.ok(when instanceof RegExp && line.length < 260, `${line.length}: ${line}`);
    assert.equal(p.ideas.length, 3, p.key);
  }
});

test('a wish brings the line that it needs', () => {
  const wishes = [
    ['chatgpt', 'do deep research on heat pumps', /^Deep research/], ['chatgpt', 'stop it from training on my chats', /Improve the model for everyone/], ['chatgpt', 'send me this every morning', /chatgpt\.com\/schedules/], ['chatgpt', 'make a project for my thesis', /^Projects/],
    ['claude', 'connect my gmail', /^Connectors/], ['claude', 'how large can a PDF be to upload', /1000 pages/], ['claude', 'make a dashboard', /^Artifacts/], ['claude', 'clean up my folder with cowork', /^Cowork/],
    ['gemini', 'make a gem for my newsletters', /^Gems/], ['gemini', 'use it in google docs', /side panel/], ['notebooklm', 'how many sources can I add', /500,000 words/], ['notebooklm', 'make a podcast of it', /Studio/],
    ['perplexity', 'verify the answer', /numbered links/], ['copilot', 'start the researcher', /licence/], ['midjourney', 'hide my pictures so they are private', /Stealth/], ['suno', 'can I sell the song', /trial downloads/], ['runway', 'animate this photo', /only says what moves/],
    ['elevenlabs', 'make her whisper', /\[whispers\]/], ['elevenlabs', 'can I use it for my business', /not for business/], ['cursor', 'set up rules for the project', /Cursor Settings, Rules/], ['v0', 'publish the page', /confirm/], ['huggingface', 'which model is good for translation', /filter by task/], ['ideogram', 'the text is misspelled', /letter by letter/], ['flow', 'how many credits do I have', /do not add up/],
  ];
  for (const [key, wish, way] of wishes) assert.match(recipes(key, wish).map((r) => r.text).join('\n'), way, `${key}: ${wish}`);
  for (const p of programs) for (const wish of ['what does this say', 'open it', 'thank you']) assert.deepEqual(recipes(p.key, wish), [], `${p.key}: ${wish}`);
  const told = advice({ front: chrome('ChatGPT'), texts: 'ask it for a recipe with leeks', wish: 'ask it for a recipe with leeks' }).map((l) => l.text).join('\n');
  assert.match(told, /never press enter or send: the user reads and sends/);
});

test('“copy the answer” is for the user’s own hand, and he says with which button', () => {
  const chats = programs.filter((p) => p.ideas.includes('Copy the answer'));
  assert.ok(chats.length >= 4);
  for (const p of chats) assert.match(recipes(p.key, 'copy the answer').map((r) => r.text).join('\n'), /never read or copy it off the page yourself.*copy button under it/, p.key);
});

test('a line break in a chat is typed so that it does not send', () => {
  for (const key of KEYS.filter((k) => !['elevenlabs', 'ideogram', 'flow'].includes(k))) assert.equal(handOf(key).soft, true, key);
});

test('a dangerous command in the terminal of Cursor is still asked about', () => {
  const app = appOf({ title: 'main.py - tool - Cursor', exe: 'cursor' });
  assert.ok(assess({ op: 'type', text: 'rm -rf ~/project\n' }, { windowTitle: 'main.py - tool - Cursor', app, typed: '', wish: 'tidy up' }));
});
