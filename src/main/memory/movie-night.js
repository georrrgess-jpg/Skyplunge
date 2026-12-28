'use strict';
// The encrypted household is separate from Bob's general memories. Only a
// positive answer commits a night. A guest's choices never change the record.
const { record } = require('../daily/common');
const { createHash, randomUUID } = require('node:crypto');
const { forget } = require('../safe-file');
const path = require('node:path');
const key = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const distinct = (titles) => [...new Map(titles.map((s) => [key(s),s])).values()];

function household(ctx) {
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const vault = record({...ctx,electron},'movies');
  // Keep the account index encrypted too. The file name, Saved list and
  // page receive neither the key nor anything derived from it.
  const account = () => createHash('sha256').update(ctx.settings?.key?.() || '').digest('hex');
  let owner = account(), current;
  function change() {
    owner = account();
    current = null;
  }
  const book = () => current ||= vault.read()[owner] || {};
  const enabled = () => ctx.settings?.get?.('memory') !== false;
  const read = () => enabled() ? structuredClone(book()) : {};
  const save = (state) => {
    if (!enabled()) throw Error('My memory is off, so this is just for tonight.');
    const data = structuredClone({ ...state,id:book().id || randomUUID(),at:Date.now() });
    vault.put({ ...vault.read(), [owner]:data });
    current = data;
  };
  function drop(id) {
    if (!id || book().id !== id) return;
    const books = vault.read();
    delete books[owner];
    if (Object.keys(books).length) vault.put(books);
    else vault.list().forEach((x) => vault.drop(x.id));
    current = null;
    forget(path.join(ctx.app.getPath('userData'),'movies-private.json'));
  }
  function remember({ people, services, country, seen }) {
    const old = read();
    const known = new Map((old.people || []).map((p) => [key(p.name),p]));
    for (const {name,age} of people) known.set(key(name),{name,age});
    save({ ...old, people:[...known.values()], last:people.map(({name,age}) => ({name,age})), services, country, seen });
  }
  function mark(title) {
    const old = read();
    save({ ...old, seen:distinct([...(old.seen || []),title]) });
  }
  function react(item, word, score) {
    const old = read();
    if (old.pending?.at !== item.at) throw Error('This rating is no longer open.');
    const {title,year,kind,minutes} = item;
    const feedback = [...(old.feedback || []),{title,year,kind,minutes,word,score}].slice(-24);
    save({ ...old, feedback, seen:distinct([...(old.seen || []),title]), pending:null });
  }
  return {
    enabled, read, remember, mark, react,
    pending: (item) => save({ ...read(), pending:item }),
    list: () => book().id ? [{ id:book().id, at:book().at, name:'Movie night' }] : [],
    change, drop, changed: () => owner !== account(),
  };
}

// Use the local calendar so a late night or a daylight saving change does
// not turn a single check-in into a daily reminder.
function nextMorning(at) {
  const date = new Date(at);
  if (date.getHours() >= 5) date.setDate(date.getDate() + 1);
  date.setHours(6,0,0,0);
  return date.getTime();
}

module.exports = { household, key, distinct, nextMorning };
