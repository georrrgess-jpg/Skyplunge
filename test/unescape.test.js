'use strict';
// \n and \t in what the model writes, and the same letters in a Windows path.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unescapeText } = require('../src/main/unescape');
const { parseLine } = require('../src/main/parser');

test('a path keeps its backslashes, whatever letter comes after them', () => {
  for (const path of [
    String.raw`D:\neu\texte\notiz.txt`, String.raw`C:\temp`, String.raw`C:\Users\me\new folder\tax 2026.pdf`, String.raw`\\server\team\notes`, String.raw`%USERPROFILE%\tools\new.txt`,
    String.raw`"D:\news\today.txt"`, String.raw`C:\v1.0\new\tool.exe`, String.raw`E:\n`.slice(0, 3),
  ]) assert.equal(unescapeText(path), path);
  assert.equal(unescapeText(String.raw`C:\\Users\\new\\tax.pdf`), String.raw`C:\Users\new\tax.pdf`, 'written twice');
  assert.equal(unescapeText(String.raw`\\\\server\\team\\new`), String.raw`\\server\team\new`);
});

test('a new line after a path is still one', () => {
  assert.equal(unescapeText(String.raw`D:\neu\texte\notiz.txt\n`), `D:\\neu\\texte\\notiz.txt\n`);
  assert.equal(unescapeText(String.raw`D:\neu\n`), 'D:\\neu\n');
  assert.equal(unescapeText(String.raw`Saved as D:\new\tax.pdf\nSee you\tMia`), 'Saved as D:\\new\\tax.pdf\nSee you\tMia');
  assert.equal(unescapeText(String.raw`It is in C:\temp now.\nThanks`), 'It is in C:\\temp now.\nThanks');
  assert.equal(unescapeText(String.raw`cd D:\new\n`), 'cd D:\\new\n');
});

test('everywhere else they are what they were', () => {
  assert.equal(unescapeText(String.raw`Dear Mia,\n\nthe list:\tmilk\\eggs`), 'Dear Mia,\n\nthe list:\tmilk\\eggs');
  assert.equal(unescapeText(String.raw`Note:\nnext`), 'Note:\nnext');
  assert.equal(unescapeText(String.raw`A:\tone\nB:\ttwo`), 'A:\tone\nB:\ttwo');
  assert.equal(unescapeText(String.raw`Q:\nWhat is it?\nA:\nA pear.`), 'Q:\nWhat is it?\nA:\nA pear.');
  assert.equal(unescapeText(String.raw`At 9:\ntea`), 'At 9:\ntea');
});

test('so it is for what is typed, pasted, filled in and opened', () => {
  const path = String.raw`D:\neu\texte\notiz.txt`;
  for (const [line, of] of [[`type ${path}`, (c) => c.text], [`paste ${path}`, (c) => c.text], [`set File name: ${path}`, (c) => c.pairs?.[0]?.[1] ?? c.value ?? c.text], [`open ${path}`, (c) => c.target]]) {
    const c = [parseLine(line)].flat()[0];
    assert.equal(of(c), path, `${line}: ${JSON.stringify(c)}`);
  }
});
