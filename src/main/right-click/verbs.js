'use strict';
// "Ask Bob" in the right-click menu as Windows reads it from the registry: which keys, and what is in them. Windows builds
// the menu from these words alone. Nothing of Bob's is loaded for it, and no file is looked at; the ending decides.
// It is written for the person who is signed in only, and all of it goes again with `remove`.
const { ENDINGS, KINDS, still } = require('./menu');

const CLASSES = 'Software\\Classes', MINE = 'Software\\Skyplunge\\Bob';
const CLASS = '{F1BCC1D1-75F2-482C-AD6D-84B3B43F29DD}'; // the same as in windows-menu/Files.cs
const VERB = 'AskBob', STORE = 'Bob.Menu';
const PATHS = 'Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\BobFiles.exe';
const NAMES = ['Menu', 'Inbox', 'Program', 'Signs'];
const LINE_BEFORE = 0x20; // a line above "Something else…"
const ENDED = Object.values(ENDINGS).flat();
/** Where the line hangs for each kind. */
const places = (kind) => (kind === 'folder' ? [`${CLASSES}\\Directory\\shell\\${VERB}`] : kind === 'other' ? [`${CLASSES}\\*\\shell\\${VERB}`] : ENDINGS[kind].map((e) => `${CLASSES}\\SystemFileAssociations\\.${e}\\shell\\${VERB}`));

/**
 * All that is written.
 * @param paths { helper: BobFiles.exe, program: Bob.exe, inbox: the folder for the names, icon }
 * @param can { sign: whether he can, short: the line is in the short menu of Windows 11 already, which lists it again under “Show more options” }
 * @returns [[key, name, value]], in the order of writing
 */
function layout({ helper, program, inbox, icon = program }, can = {}) {
  const rows = [];
  const put = (key, name, value) => rows.push([key, name, value]);
  put(MINE, 'Inbox', inbox);
  put(MINE, 'Program', program);
  put(MINE, 'Signs', can.sign ? 1 : 0); // for the menu of Windows 11, see windows-menu/package/Menu.cpp
  put(`${CLASSES}\\CLSID\\${CLASS}`, '', 'Ask Bob');
  put(`${CLASSES}\\CLSID\\${CLASS}\\LocalServer32`, '', `"${helper}"`);
  // "Send to" goes to a link to the helper, and this is how Windows hands over any number of files to a link.
  put(PATHS, '', helper);
  put(PATHS, 'DropTarget', CLASS);
  for (const kind of can.short ? [] : KINDS) {
    const store = `${STORE}.${kind}`;
    still(kind, can).forEach(({ id, t, single }, i) => {
      const key = `${CLASSES}\\${store}\\shell\\${i + 1}${id}`; // Windows sorts them by name
      put(key, 'MUIVerb', t);
      put(key, 'MultiSelectModel', single ? 'Single' : 'Player'); // Player: any number of files, where the others stop at 15
      if (id === 'else') put(key, 'CommandFlags', LINE_BEFORE);
      put(`${key}\\command`, 'DelegateExecute', CLASS);
    });
    for (const at of places(kind)) {
      put(at, 'MUIVerb', 'Ask Bob');
      put(at, 'Icon', `"${icon}",0`);
      put(at, 'MultiSelectModel', 'Player');
      put(at, 'ExtendedSubCommandsKey', store);
      // The kinds above have a line of their own, and there shall be only one.
      if (kind === 'other') put(at, 'AppliesTo', `NOT (${ENDED.map((e) => `System.FileExtension:=".${e}"`).join(' OR ')})`);
    }
  }
  return rows;
}
/** Every key that `layout` has made, also with an older Bob's endings. */
const roots = () => [...KINDS.flatMap(places), ...KINDS.map((k) => `${CLASSES}\\${STORE}.${k}`), `${CLASSES}\\CLSID\\${CLASS}`, PATHS];

const stamp = (rows) => require('crypto').createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 32);

class Verbs {
  /** @param registry see ./registry.js  @param changed() tells File Explorer */
  constructor({ registry, changed = () => {} }) {
    Object.assign(this, { registry, changed });
  }

  get there() {
    return !!this.registry.read(MINE, 'Menu');
  }

  /** @returns whether anything had to be written */
  add(paths, can) {
    const { registry } = this, rows = layout(paths, can), mark = stamp(rows);
    if (registry.read(MINE, 'Menu') === mark && registry.read(rows.at(-1)[0], rows.at(-1)[1]) !== null) return false;
    for (const key of roots()) registry.remove(key);
    try {
      for (const [key, name, value] of rows) registry.write(key, name, value);
      registry.write(MINE, 'Menu', mark); // last, so that a half written one is written again
    } catch (e) {
      this.remove();
      throw e;
    }
    this.changed();
    return true;
  }

  remove() {
    const { registry } = this;
    for (const key of roots()) registry.remove(key);
    for (const name of NAMES) registry.drop(MINE, name);
    this.changed();
  }
}

/** For the uninstaller, which runs after Bob has gone: the same keys as lines of NSIS. Written by windows-menu/build.js. */
const nsis = () => [...roots().map((key) => `DeleteRegKey HKCU "${key.replace(/\$/g, '$$$$')}"`), ...NAMES.map((n) => `DeleteRegValue HKCU "${MINE}" "${n}"`), `DeleteRegKey /ifempty HKCU "${MINE}"`];

module.exports = { layout, roots, Verbs, nsis, CLASS, MINE, CLASSES };
