'use strict';
// A read is always the first step. Only a separate foreground Home gesture
// can authorize the reversible tour. Never restore focus to a different app.
const { programAction, programDialog } = require('../risk');
const { isProtected, version } = require('../private-view');
const { eligible, identify } = require('./identity');
const sleep = (ms) => new Promise((r) => setTimeout(r,ms));
const changed = () => { throw Error('The window changed or somebody used it, so I stopped. Have a look at the program before you go on.'); };
const unavailable = () => { throw Error('I can’t see its buttons just now. Close any open menu or box, then try its main window.'); };
function target(ctx, passive = false, probe = identify) {
  try {
    const { raw } = ctx.input, w = raw.frontWindow();
    if (!eligible(w,ctx.settings.get('rewindSkip'),passive) || Number(raw.foreground()) !== Number(w.id)) return;
    const id = probe(raw,w);
    if (id?.key && id.pid && id.hwnd === Number(w.id)) return { ...id, title:w.title, since:version() };
  } catch {}
}
function same(ctx, t) {
  const raw = ctx.input.raw;
  return !!t && !isProtected(t.hwnd,t.since) && Number(raw.foreground()) === t.hwnd &&
    raw.pidOf(t.hwnd) === t.pid && raw.titleOf(t.hwnd) === t.title && raw.exeOfWindow(t.hwnd) === t.exe &&
    !raw.ownWindow(t.hwnd) && !raw.outOfReach(t.hwnd) &&
    eligible({ id:t.hwnd,title:t.title,exe:t.exe },ctx.settings.get('rewindSkip'));
}
function cancelled() {
  const flag = new Int32Array(new SharedArrayBuffer(4));
  return { flag, stop:() => Atomics.store(flag,0,1), stopped:() => !!Atomics.load(flag,0) };
}
const full = (map) => Array.isArray(map?.items) && !map.dialog && map.items.length > 0 &&
  map.items.every((r) => r && !r.dialog && r.password === false);
const main = (items) => ({ window:'Main window',via:[],items });
const match = (a,b) => a.type === b.type && a.name === b.name && a.parent === b.parent && a.automationId === b.automationId && a.group === b.group;
async function scan(ctx, t, token, { explore = false, manual = false, active = () => true, progress = () => {}, rest = sleep } = {}) {
  const { input,uia } = ctx, { raw } = input;
  const until = Date.now() + (explore ? 32000 : 5000);
  let stamp = explore && raw.inputStamp();
  function check(at = t) {
    if (token.stopped() || !active() || !same(ctx,at) || Date.now() > until ||
      (explore && (stamp == null || stamp !== raw.inputStamp() || raw.anyKeyDown()))) changed();
  }
  async function read(at = t, parent = 0, help = false) {
    check(at);
    const map = await uia.programMap(at,{ parent,manual:help });
    check(at);
    if (!full(map)) unavailable();
    return map;
  }
  async function reveal(r, surface) {
    check();
    const how = programAction(r,surface);
    if (!how) unavailable();
    const result = await uia.programMap(t,{ step:{ target:r,surface,how,stamp,title:t.title },cancelled:token.flag });
    if (result?.acted !== how) unavailable();
    await rest(140);
    return how;
  }
  async function escape(at) {
    check(at);
    input.press('esc',true);
    input.press('esc',false);
    stamp = raw.inputStamp();
    await rest(150);
    check();
  }
  let base = await read(t,0,manual);
  if (base.menu) unavailable();
  const pages = [main(base.items)];
  if (!explore) return pages;
  const choices = base.items.filter((r) => programAction(r,'main'));
  // Ribbon tabs can be restored only when a single original tab is known
  // and it too is explicitly safe. A persistent tab is not an Esc target.
  const selected = base.items.filter((r) => r.type === 50019 && r.selected);
  const initial = selected.length === 1 && programAction({ ...selected[0],selected:false },'main') ? selected[0] : null;
  const todo = choices.filter((r) => r.type !== 50019 || (initial && r.group === initial.group))
    .sort((a,b) => Number(/^help$/i.test(b.name)) - Number(/^help$/i.test(a.name))).slice(0,12);
  for (const plan of todo) {
    const r = base.items.find((x) => match(x,plan));
    if (!r || !programAction(r,'main') || base.menu) changed();
    progress(r.name);
    const how = await reveal(r,'main');
    let next = await read();
    const open = (map,row) => map.items.some((x) => match(x,row) && (row.type === 50019 ? x.selected : x.open === 1));
    if (!open(next,r) || (how === 'select' && next.menu)) changed();
    const items = next.items.filter((x) => !base.items.some((a) => match(a,x)));
    pages.push({ window:'Main window',via:[r.name],items });
    if (how === 'select') {
      const restore = next.items.find((x) => match(x,initial));
      if (!restore || programAction(restore,'main') !== 'select') changed();
      await reveal(restore,'main');
      base = await read();
      if (!open(base,initial) || base.menu) changed();
      continue;
    }
    const info = /^Help$/i.test(r.name) && items.find((x) => programAction(x,'help'));
    if (info) {
      await reveal(info,'help');
      const hwnd = Number(raw.foreground());
      const title = raw.titleOf(hwnd);
      if (!hwnd || hwnd === t.hwnd || raw.pidOf(hwnd) !== t.pid || title.toLowerCase() !== info.name.toLowerCase()) changed();
      const box = { ...t, hwnd, title };
      const sheet = await read(box,t.hwnd);
      if (sheet.menu || !programDialog(title,sheet.items.map((x) => x.name))) changed();
      pages.push({ window:info.name,via:[r.name,info.name],items:sheet.items });
      await escape(box);
      next = await read();
    }
    if (open(next,r)) {
      if (!next.menu) changed();
      await escape(t);
    }
    base = await read();
    if (base.menu || open(base,r)) changed();
  }
  return pages;
}

module.exports = { target, same, cancelled, scan, main };
