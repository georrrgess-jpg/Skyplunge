'use strict';
const {home} = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const {EventEmitter} = require('node:events');
const dinner = require('../src/main/parts/dinner');

// The real protected page, with a synthetic window, vault and mail account.
function kitchen(t) {
  const dir = fs.mkdtempSync(path.join(home,'dinner-test-'));
  const win = Object.assign(new EventEmitter(),{isVisible:()=>true,isFocused:()=>true});
  const writes = [], sent = [], messages = [];
  let actions;
  const part = dinner({
    home:{page:(_,api)=>{actions = api;},window:()=>win,tell:(...args)=>messages.push(args)},
    app:{getPath:()=>dir},onQuit:(fn)=>t.after(fn),talk:{use(){}},
    electron:{safeStorage:{isEncryptionAvailable:()=>true,encryptString:(s)=>{writes.push(s);return Buffer.from(s);},decryptString:(b)=>b.toString()}},
    parts:{connections:{mail:{accounts:()=>[{id:'self',address:'self@example.invalid'}],send:(mail)=>sent.push(mail)}}},
  });
  const id = actions.enter();
  const ask = (name,data) => actions[name]({id,data});
  return {id,ask,writes,sent,part,messages,win,leave:()=>actions.leave(id)};
}
const card = {who:'Private household',fridge:'spinach, carrots, avocado'};
module.exports = {kitchen,card};
