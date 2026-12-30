'use strict';
// How a private window of a browser is known, in the languages that browsers come in, and what is none though it sounds like one.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ownMark, signMark, saysPrivate } = require('../src/main/private-window');
const { isPrivate } = require('../src/main/hearing');
const { forbidden } = require('../src/main/spaces/safe');

const PRIVATE = [
  'Cats - Google Chrome (Incognito)', 'Katzen - Google Chrome (Inkognito)', 'Chats - Google Chrome (Navigation privée)', 'Gatos - Google Chrome (Incógnito)', 'Gatos - Google Chrome (Navegação anônima)',
  '猫 - Google Chrome (シークレット)', '고양이 - Google Chrome (시크릿 모드)', '猫 - Google Chrome (无痕模式)', 'Кошки - Google Chrome (Инкогнито)', 'Kediler - Google Chrome (Gizli)', 'Koty - Brave (Private)',
  'Gifts - [InPrivate] - Microsoft Edge', 'Geschenke - InPrivate - Microsoft\u200b Edge', 'Gifts and 2 more pages - InPrivate - Microsoft Edge', 'Gifts - Google Chrome - Inkognito',
  'Cats — Mozilla Firefox Private Browsing', 'Katzen — Mozilla Firefox Privater Modus', 'Mozilla Firefox Privates Fenster', 'Chats — Navigation privée de Mozilla Firefox', 'Gatos — Mozilla Firefox (Navegación privada)',
  'Gatti — Mozilla Firefox (Navigazione anonima)', 'Katten — Mozilla Firefox Privénavigatie', 'Koty — Mozilla Firefox Tryb prywatny', 'Кошки — Приватный просмотр Mozilla Firefox', '猫 — Mozilla Firefox プライベートブラウジング',
  'New Incognito tab - Google Chrome', 'Neuer Inkognito-Tab - Google Chrome', 'Nouvel onglet en navigation privée - Google Chrome', 'Nueva pestaña de Incógnito - Google Chrome', 'Neuer InPrivate-Tab - Microsoft Edge', '新しいシークレット タブ - Google Chrome',
  'Duck — Tor Browser',
];
const OPEN = [
  'Inkognito - Google Chrome', 'Inkognito – Der Film - Google Chrome', 'Inkognito - Google Suche - Google Chrome', 'Navigation privée : le guide - Google Chrome', 'Modo privado - Google Chrome', 'Private Browsing - Wikipedia — Mozilla Firefox', 'Privater Modus — Mozilla Firefox',
  'Cats - Google Chrome', 'Cats - Work - Microsoft Edge', 'Cats and 3 more pages - Personal - Microsoft\u200b Edge', 'Private banking for you - Google Chrome', 'Anonyma - Google Chrome', 'Neuer Tab - Google Chrome', 'New Tab - Google Chrome', 'Firefox privates Surfen erklärt.docx - Word',
  'Notes - Notepad', 'Privat - Notepad', 'privat – Editor', 'Tor 1:0 - Google Chrome', '', 'Privé.txt - Kladblok',
];

test('a private window is known by what the browser says beside its own name, in many languages', () => {
  for (const title of PRIVATE) assert.ok(ownMark(title), title);
  for (const title of PRIVATE) assert.ok(isPrivate(title) && forbidden({ title, exe: 'chrome' }), title);
});

test('a page that is only called “Inkognito” is a page like any other', () => {
  for (const title of OPEN) assert.ok(!ownMark(title), title);
  assert.ok(!forbidden({ title: 'Inkognito – Der Film - Google Chrome', exe: 'chrome' }));
  assert.ok(!ownMark(undefined) && !ownMark(null));
});

test('the sign of the browser counts, and the name of a tab or a bookmark does not', () => {
  const button = 50000, tab = 50019, window = 50032;
  for (const name of ['Incognito', 'Inkognito', 'Inkognito (2)', 'Navigation privée', 'Incógnito', 'Navegação anônima', 'InPrivate', 'Private', 'Privado', 'Gizli', 'シークレット', '无痕模式', 'ẩn danh', 'التصفح المتخفي', '2 open Incognito windows']) assert.ok(saysPrivate({ type: button, name }), name);
  for (const name of ['Thomas', 'You', 'Reload', 'Privacy settings', 'Privatkunden', 'Private bank', 'Extensions', 'Datenschutz', 'Tor schießen', 'Bookmark this tab', 'Site information', '']) assert.ok(!signMark(name), name);
  assert.ok(!saysPrivate({ type: tab, name: 'Inkognito' }) && saysPrivate({ type: tab, name: 'Neuer Inkognito-Tab' }));
  assert.ok(!saysPrivate({ type: button, name: 'Inkognito – der Film', cls: 'BookmarkButton' }));
  assert.ok(!saysPrivate({ type: button, name: 'Inkognito', above: false }), 'a page may have a button of that name');
  assert.ok(!saysPrivate({ type: window, name: 'Inkognito - Google Chrome' }) && saysPrivate({ type: window, name: 'Katzen - Google Chrome (Inkognito)' }));
  assert.ok(saysPrivate({ type: 50026, name: '', id: 'private-browsing-indicator-with-label' }));
});
