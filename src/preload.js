'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const RECEIVE = new Set([
  'state', 'doing', 'pages', 'hearing', 'transcript', 'caption', 'approval', 'level', 'look', 'cost', 'spent', 'hover', 'mode', 'settings',
  'glide', 'click', 'working', 'draw', 'style', 'clear', 'plan', 'jobs', 'asked', 'ideas', 'call', 'capture:call', 'mic', 'duck', 'soften', 'voice',
  'home:event', 'home:go',
  'wake', 'ears', 'deaf',
]);
const PANEL = /^(tasks|canvas|teach|widgets|holo|text|desk):[a-z]+$/;
const SEND = /^(island|overlay|capture|mic|tasks|canvas|teach|widgets|holo|text):[a-z]+$/;
const INVOKE = /^(?:settings:[a-z]+|home:call)$/i;

contextBridge.exposeInMainWorld('bobApi', {
  on(channel, fn) {
    if (RECEIVE.has(channel) || PANEL.test(channel)) ipcRenderer.on(channel, (_e, data) => fn(data));
  },
  send(channel, data) {
    if (SEND.test(channel)) ipcRenderer.send(channel, data);
  },
  /** Where files lie that were dropped on the page, for his file tools. */
  paths: (files) => [...files].slice(0, 200).map((f) => webUtils.getPathForFile(f)).filter(Boolean),
  invoke(channel, data) {
    return INVOKE.test(channel) ? ipcRenderer.invoke(channel, data) : Promise.reject(new Error('not allowed'));
  },
});
