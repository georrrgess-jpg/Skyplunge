'use strict';
// "Ask Bob" in the right-click menu of files and folders, "Bob" under "Send to" and in the share window, and "Send to Bob"
// in the browser. What stands in the menu is in ../right-click/menu.js, what is done with the files in ../right-click/deeds.js.
const fs = require('fs');
const path = require('path');
const { ask } = require('../daily/common');
const { Deeds } = require('../right-click/deeds');
const { Verbs } = require('../right-click/verbs');
const { Inbox } = require('../right-click/inbox');
const { Modern } = require('../right-click/modern');
const { About } = require('../right-click/about');

const AFTER_START_MS = 9000; // the menu can wait until he is up

module.exports = (ctx) => {
  const { app, talk, agent, settings, isWin } = ctx, own = ctx.rightClick || {};
  const electron = () => ctx.electron || require('electron');
  const packaged = own.packaged ?? !!(isWin && app.isPackaged);
  const resources = own.resources || process.resourcesPath || '';

  // --- pictures ----------------------------------------------------------------------------------
  const picture = own.picture || (async (file, side = 768) => {
    const { nativeImage } = electron(), first = isWin && (await nativeImage.createThumbnailFromPath(file, { width: side, height: side }).catch(() => null));
    const img = first && !first.isEmpty() ? first : nativeImage.createFromPath(file);
    if (img.isEmpty()) return null;
    const { width: w, height: h } = img.getSize(), k = Math.min(1, side / Math.max(w, h)), small = k < 1 ? img.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), quality: 'good' }) : img;
    return { url: `data:image/jpeg;base64,${small.toJPEG(86).toString('base64')}`, size: [w, h] };
  });
  const plain = own.plain || (async (file) => {
    const { nativeImage } = electron(), img = nativeImage.createFromPath(file);
    if (img.isEmpty()) return null;
    const { width: w, height: h } = img.getSize(), dots = await require('../right-click/plain').clearAside(img.toBitmap(), w, h);
    return dots && nativeImage.createFromBitmap(dots, { width: w, height: h }).toPNG();
  });

  // --- what is done ---------------------------------------------------------------------------------
  /** Dollars for a request of this size, at the prices of the model that is chosen. */
  const cost = (tokensIn, tokensOut) => {
    const { model, tier } = agent.thrift.pick({ asked: '', stuck: 0 });
    return agent.thrift.cost(model, { usage: { input_tokens: Math.round(tokensIn), output_tokens: Math.round(tokensOut) }, service_tier: tier }, tier);
  };
  const deeds = new Deeds({ ctx, cost, shrink: picture, plain, ask: own.ask || ((...args) => ask(ctx, ...args)) });
  talk.use(deeds);
  const about = new About(talk);
  talk.use(about);

  const awake = async () => {
    if (!settings.key()) return ctx.write?.(''), false; // it opens Settings, where the key goes
    if (!talk.active) await ctx.wake?.({ quiet: true });
    return true;
  };
  /** Opens his line about something, for "Ask" and "Something else…". */
  async function askAbout({ files = [], text = '', what = '', from = '', draft = '' }) {
    if (!(await awake())) return;
    const { skill } = ctx.parts.toolkit?.inside || {};
    if (files.length) await skill?.given(files);
    if (text) {
      about.set(text, what || 'some text', from);
      const short = text.replace(/\s+/g, ' ').trim();
      talk.emit('local-caption', { kind: 'say', text: `What about “${short.slice(0, 160)}${short.length > 160 ? '…' : ''}”?` });
    }
    await ctx.write?.(draft);
  }
  async function take({ id, files, text }) {
    if (!(await awake())) return;
    if (id === 'else') return askAbout({ files, text, what: 'what they shared' });
    return deeds.run(id, files);
  }
  const trouble = (e) => (console.error('From Windows:', e.message), talk.emit('caption', { kind: 'error', text: e.said ? `${e.message}.` : 'Something went wrong with those files, and nothing was changed.' }));
  const inbox = new Inbox(path.join(app.getPath('userData'), 'from-windows'), (order) => take(order).catch(trouble));

  // --- in the menu -----------------------------------------------------------------------------------
  const helper = path.join(resources, 'windows-menu', 'BobFiles.exe');
  const modern = own.modern || new Modern({ folder: path.join(resources, 'windows-menu'), install: path.dirname(app.getPath('exe') || '') });
  const paths = () => ({ helper, program: app.getPath('exe'), inbox: inbox.dir });
  const link = () => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'SendTo', 'Bob.lnk');
  let over = false, verbs = null, last = { on: false, where: '' }, working = Promise.resolve();
  const registry = () => (verbs ||= new Verbs(own.registry ? { registry: own.registry } : { registry: require('../right-click/registry').windowsRegistry(), changed: require('../right-click/registry').tell }));
  const sendTo = (on) => {
    if (!on) return fs.rmSync(link(), { force: true });
    const write = own.shortcut || ((at, o) => ctx.shell.writeShortcutLink(at, fs.existsSync(at) ? 'replace' : 'create', o));
    write(link(), { target: helper, icon: app.getPath('exe'), iconIndex: 0, description: 'Give these files to Bob' });
  };

  /** Puts the line where it belongs, or takes it away. @returns status() */
  async function apply() {
    const on = settings.get('askMenu') !== false;
    if (!packaged) return (last = { on, where: 'none' });
    if (!on) {
      if (registry().there) registry().remove();
      sendTo(false);
      await modern.remove();
      inbox.close();
      return (last = { on, where: '' });
    }
    if (!fs.existsSync(helper)) return (last = { on, where: 'missing' });
    inbox.open();
    // The package shows its line in both menus. Together with the one from the registry there would be two.
    const newer = (await modern.there()) || (await modern.add());
    if (over) return last;
    registry().add(paths(), { sign: !!deeds.sign, short: newer });
    sendTo(true);
    return (last = { on, where: newer ? 'new' : modern.eleven ? 'more' : 'menu' });
  }
  const settle = () => (working = working.then(apply).catch((e) => {
    console.error('The right-click menu:', e.message);
    return (last = { on: settings.get('askMenu') !== false, where: 'failed' });
  }));

  /** Where the line is on this PC, and why there. */
  const SAID = {
    '': 'It’s off. Nothing of mine is in your menus.',
    none: 'It comes with the installed Bob. This one runs from its source, so it leaves your menus alone.',
    missing: 'A file of mine is missing, so the line isn’t there. Installing me again puts it back.',
    failed: 'Windows didn’t let me put the line there. Turn it off and on again.',
    menu: 'It’s in the menu you get with a right-click, and “Bob” is under “Send to”.',
    more: 'On this PC it’s under “Show more options”, or Shift+F10, and “Bob” is under “Send to” there. The short menu of Windows 11 and its share window only take programs with a signed installer, and mine isn’t signed.',
    new: 'It’s in the short menu of Windows 11, “Bob” is in the share window, and it’s under “Send to” in “Show more options”.',
  };
  const status = () => ({ ...last, says: SAID[last.where] });

  let wanted = settings.get('askMenu') !== false;
  ctx.onSettings?.(() => (settings.get('askMenu') !== false) !== wanted && ((wanted = !wanted), settle()));
  if (packaged) {
    setImmediate(() => !over && settings.get('askMenu') !== false && inbox.open()); // once all parts are there; whoever started him by the menu is waiting
    setTimeout(settle, own.after ?? AFTER_START_MS).unref?.();
  }
  ctx.onQuit?.(() => ((over = true), inbox.close()));

  return { deeds, about, askAbout, cost, picture, plain, inbox, status, settle, settled: () => working, take, look: () => inbox.look(), awake };
};
