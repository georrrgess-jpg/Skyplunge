'use strict';
// Says one sentence after another to the whole Bob of test/all-parts.js, and tells what came of each: what was done, said, kept
// and handed to a model. The model is a stand-in, so what it would have answered is not known here.
require('./own-home');
const { everyone, sleep } = require('./all-parts');
const { Apps } = require('../src/main/apps');

const APPS = ['Google Chrome', 'Microsoft Edge', 'Word', 'Excel', 'PowerPoint', 'Outlook', 'Spotify', 'Notepad', 'Paint', 'Calculator', 'Discord', 'Slack', 'Steam', 'File Explorer', 'Settings', 'Zoom', 'Photos'];
const EXES = { 'google chrome': 'chrome', 'microsoft edge': 'msedge', word: 'winword', powerpoint: 'powerpnt', 'file explorer': 'explorer' };

/** @returns { b, turn(text) → { where: 'here' | 'model' | 'chat' | 'asks' | 'nobody', log, said, handed }, kept(), tasks(), lists(), notes() } */
async function someone(t, { windows = ['Letter - Word', 'Inbox - Google Chrome'], options } = {}) {
  const b = await everyone(t, options), { talk, agent } = b, apps = new Apps({}), said = [], handed = [];
  apps.list = APPS.map((name) => ({ name, id: name }));
  Object.assign(b.apps, { list: apps.list, find: (name, least) => apps.find(name, least) });
  b.input.windows = windows.map((title, i) => { const app = title.split(' - ').at(-1).toLowerCase(); return { id: 10 + i, title, exe: EXES[app] || app.replace(/\W/g, ''), front: !i }; });
  b.input.title = windows[0] || '';
  const listen = (o, name, to) => { const was = o[name].bind(o); o[name] = (...a) => (handed.push({ to, text: String(typeof a[0] === 'string' ? a[0] : a[0]?.text || '') }), was(...a)); };
  listen(agent, 'send', 'model'); listen(talk.jobs, 'enqueue', 'line'); listen(talk.jobs, 'aside', 'beside'); listen(talk, 'answer', 'chat');
  talk.on('caption', (c) => c.text && c.kind !== 'stream' && said.push({ kind: c.kind, text: c.text }));
  const items = (kind) => b.widgets.inside.store.items.filter((w) => w.kind === kind);
  const turn = async (text, o) => {
    const at = b.log.length, heard = talk.heardAs(text).text;
    said.length = handed.length = 0;
    const how = await b.route(heard, { spoken: true, direct: heard === text ? 'spoken' : null, ...o });
    await sleep(5);
    const where = handed.some((h) => h.to !== 'chat') ? 'model' : handed.length || how.who === 'question' ? 'chat' : how.asks || said.some((c) => c.kind === 'ask') ? 'asks' : how.who === 'nobody' ? 'nobody' : 'here';
    return { where, log: b.log.slice(at), said: [how.said || '', ...said.map((c) => c.text)].filter(Boolean).join(' | '), handed: handed.map((h) => h.text) };
  };
  return {
    b, turn, tasks: () => JSON.stringify(b.list?.items || b.list?.tasks || []),
    lists: () => items('list').map((w) => [w.title, ...w.data.items.map((i) => i.text)]), notes: () => items('note').map((w) => w.data.text),
    kept: () => JSON.stringify(b.parts.memory.memory.items.map((f) => f.text)),
  };
}

module.exports = { someone, sleep };
