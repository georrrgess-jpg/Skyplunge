'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const install = require('../src/main/parts/access-frame');
const settle = () => new Promise((resolve) => setImmediate(resolve));

function fixture(t, drawn = true) {
  const talk = new EventEmitter(), acks = [], losses = [];
  let win, top, visible = false, closed = false, rect;
  const emit = (r = {x:-900,y:40,w:500,h:360}) => talk.emit('accessibility-frame',r,(yes) => acks.push(yes));
  talk.on('accessibility-frame-lost',() => losses.push(true));
  install({ talk,isWin:true,toDip:({x,y}) => ({x:x/2,y:y/2}),onQuit:(fn) => t.after(fn),
    screen:{ getAllDisplays:() => [{bounds:{x:-500,y:0,width:500,height:800}}] },
    makeWindow(name,{ x,y,width,height }) {
      assert.equal(name,'access-frame');
      rect = {x,y,width,height};
      win = Object.assign(new EventEmitter(),{
        webContents:Object.assign(new EventEmitter(), {executeJavaScript:async () => drawn}),
        setIgnoreMouseEvents:(yes) => assert.equal(yes,true),setAlwaysOnTop:(v) => { top = v; },
        getBounds:() => rect,setBounds:(b) => {rect = b;},isVisible:() => visible,
        isAlwaysOnTop:() => top, showInactive:() => {visible = true;},isDestroyed:() => closed,
        destroy:() => {closed = true; win.emit('closed');},
      });
      return win;
    } });
  return { emit,acks,losses,get win() { return win; },get closed() { return closed; } };
}
test('Administrative frame needs a painted border, scales negative coordinates and revokes when covered',async (t) => {
  const f = fixture(t);
  f.emit();
  assert.deepEqual(f.acks,[]);
  f.win.emit('ready-to-show');
  await settle();
  assert.deepEqual(f.acks,[true]);
  assert.deepEqual(f.win.getBounds(),{x:-450,y:20,width:250,height:180});
  f.win.setAlwaysOnTop(false);
  f.emit();
  assert.equal(f.closed,true);
  assert.deepEqual(f.acks,[true]);
  assert.deepEqual(f.losses,[true]);
});
test('No grant for a clipped, unpainted or independently lost frame',async (t) => {
  for (const what of ['clipped','empty','renderer','position','end']) {
    const f = fixture(t,what !== 'empty');
    if (what === 'clipped') f.emit({x:-1200,y:0,w:300,h:100});
    else {
      f.emit();
      if (what === 'end') f.emit(null);
      f.win.emit('ready-to-show');
      await settle();
      if (what === 'renderer') f.win.webContents.emit('render-process-gone');
      if (what === 'position') { f.win.setBounds({x:0,y:0,width:250,height:180}); f.win.emit('move'); }
    }
    assert.equal(f.losses.length,what === 'end' ? 0 : 1,what);
    assert.equal(f.acks.length,['renderer','position'].includes(what) ? 1 : 0,what);
  }
});
