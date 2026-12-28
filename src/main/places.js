'use strict';
// Settings pages that have an address of their own: those of Windows, such as
// ms-settings:display, and those of a browser, such as chrome://settings/privacy.
// Only plain pages to look at are let through. Other addresses of this kind can
// start programs or make the browser quit, and the address may come from a web page.

const { ready } = require('./meant-field');

const WINDOWS = /^ms-settings:[a-z0-9-]{0,48}$/i;
const PAGE = /^(chrome|edge|brave|vivaldi):\/\/((?:settings|downloads|history|extensions|bookmarks|favorites|password-manager|version)(?:\/[a-z0-9/_-]*)?)\/?$/i;
const EXE = { chrome: 'chrome', edge: 'msedge', brave: 'brave', vivaldi: 'vivaldi' };
const EDIT = 50004;

const isPlace = (target) => WINDOWS.test(target) || PAGE.test(target);

/** The browser a page is for. "chrome://" is also said for whatever browser of that family is in use. */
function browserFor(kind, windows, preferred) {
  const own = windows.find((w) => w.exe === EXE[kind]);
  if (own || kind !== 'chrome') return { name: kind, window: own };
  const other = windows.find((w) => Object.values(EXE).includes(w.exe));
  if (other) return { name: Object.keys(EXE).find((k) => EXE[k] === other.exe), window: other };
  return { name: EXE[preferred] ? preferred : 'chrome' };
}

/** Opens such a page. Browsers ignore these addresses from outside, so it is typed into a new tab. */
async function openPlace(agent, target, signal) {
  if (WINDOWS.test(target)) return agent.openUrl(target.toLowerCase());
  const [, kind, page] = PAGE.exec(target);
  const { input, uia, browsers } = agent;
  const { name, window } = browserFor(kind.toLowerCase(), input.listWindows(), browsers?.preferred);
  if (window) await agent.bring(window.id);
  else {
    const by = await browsers?.launch(name).catch(() => null);
    if (!by) throw new Error(`${name} is not on this PC; press Settings in the browser's own menu instead`);
    await agent.raise(by, signal);
  }
  const steady = agent.steady(signal), home = String(input.foreground());
  if (input.foregroundExe() !== EXE[name]) throw new Error('the browser did not come to the front, so nothing was typed');
  await input.combo(['ctrl', 't'], signal);
  await agent.cursor((f) => f.type === EDIT, 700);
  // The bar of the page that was open before has the same name, but an address in it. Typing there would lose that page.
  const box = await ready(agent, target, { signal, expect: { kind: 'address', keys: 'ctrl+t', fresh: true } }).catch((e) => {
    throw e.missing ? new Error('the address bar did not take the cursor, so nothing was typed; press ctrl+l and type the address') : e;
  });
  steady();
  if (String(input.foreground()) !== home || (box && box.type !== EDIT)) throw new Error('the address bar did not take the cursor, so nothing was typed; press ctrl+l and type the address');
  await input.type(`${name === 'edge' ? 'edge' : 'chrome'}://${page}`, signal);
  await input.combo(['delete'], signal); // what the browser added to complete the address
  await input.combo(['enter'], signal);
}

module.exports = { isPlace, openPlace };
