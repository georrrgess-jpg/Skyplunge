'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const RECEIVE = new Set([
  'state', 'doing', 'pages', 'hearing', 'transcript', 'caption', 'approval', 'level', 'look', 'hover', 'mode', 'settings',
  'glide', 'click', 'working', 'draw', 'style', 'clear', 'plan', 'jobs', 'asked', 'ideas', 'call', 'capture:call', 'mic', 'duck', 'soften', 'voice',
  'home:event', 'home:go', 'account-changed',
  'wake', 'ears', 'deaf', 'ease', 'guide', 'threads', 'draft', 'carry',
]);
const PANEL = /^(?:(tasks|canvas|teach|widgets|holo|refs|text|desk|deck|video):[a-z]+|play:(?:scene|away))$/;
const SEND = /^(?:(island|overlay|capture|mic|tasks|canvas|teach|widgets|holo|refs|text|deck|video):[a-z]+|play:(?:ready|motion|shown|touch))$/;
const EASIER = /^(signs|captions|easier|translation|pen|ring):[a-z]+$/; // numbers and light on the screen, the ring at the mouse, captions, the bar from the keyboard, the controls of the live typing
const INVOKE = /^(?:settings:[a-z]+|home:call)$/i;

/** What makes him easier to see and use, as it was when this window was made: known before the first frame, see main/ease.js */
const ease = (() => {
  try {
    return JSON.parse(process.argv.find((a) => a.startsWith('--bob-ease='))?.slice(11) || 'null');
  } catch {
    return null;
  }
})();

contextBridge.exposeInMainWorld('bobApi', {
  ease,
  /** @returns stops listening: what comes and goes on a page would otherwise be told for as long as its window is there */
  on(channel, fn) {
    if (!RECEIVE.has(channel) && !PANEL.test(channel) && !EASIER.test(channel)) return () => {};
    const heard = (_e, data) => fn(data);
    ipcRenderer.on(channel, heard);
    return () => void ipcRenderer.removeListener(channel, heard);
  },
  send(channel, data) {
    if (SEND.test(channel) || EASIER.test(channel)) ipcRenderer.send(channel, data);
  },
  /** Where files lie that were dropped on the page, for his file tools. */
  paths: (files) => [...files].slice(0, 2000).map((f) => webUtils.getPathForFile(f)).filter(Boolean),
  invoke(channel, data) {
    return INVOKE.test(channel) ? ipcRenderer.invoke(channel, data) : Promise.reject(new Error('not allowed'));
  },
});
