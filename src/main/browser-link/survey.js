'use strict';
// Which browsers are on this PC, which of them is open, and whether the person who looks after the PC has forbidden
// extensions there. It only looks: Bob never writes a policy, and never opens a browser's profile. All that he reads
// beside Windows' own rules is the name of the profile that was used last, which he needs to start a browser anyway.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { BROWSERS, lastProfile } = require('../browsers');
const { CHROMIUM, FIREFOX, NAME } = require('./host-setup');
const { choices } = require('./intent');

const RULES = { chrome: 'Google\\Chrome', edge: 'Microsoft\\Edge', firefox: 'Mozilla\\Firefox' };

/**
 * What "reg query … /s" prints, as { '': { DeveloperToolsAvailability: 2 }, 'ExtensionInstallBlocklist': { 1: '*' } }.
 * The names of keys and values are not translated by Windows.
 */
function parse(text, top) {
  const tree = {}, start = top.toLowerCase();
  let at = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) {
      const i = line.toLowerCase().indexOf(start);
      const rest = i < 0 ? null : line.slice(i + top.length);
      at = rest === '' || rest?.startsWith('\\') ? (tree[rest.replace(/^\\/, '').trim()] ||= {}) : null;
      continue;
    }
    const m = at && /^\s{4}(.+?)\s{4}(REG_[A-Z_]+)\s{4}(.*)$/.exec(line);
    if (m) at[m[1]] = m[2] === 'REG_DWORD' ? parseInt(m[3], 16) : m[3].trim();
  }
  return tree;
}

/** The rules of one browser. Those for the whole PC come before those for one person. */
function readRules(browser, run = execFile) {
  const top = 'SOFTWARE\\Policies\\' + RULES[browser];
  const read = (root) => new Promise((resolve) => {
    run('reg.exe', ['query', root + '\\' + top, '/s'], { windowsHide: true, timeout: 4000, maxBuffer: 1 << 20 }, (_e, out) => resolve(parse(out, top)));
  });
  return Promise.all([read('HKCU'), read('HKLM')]).then(([person, machine]) => {
    const all = { ...person };
    for (const [key, values] of Object.entries(machine)) all[key] = key ? values : { ...person[''], ...values };
    return all;
  });
}

const listed = (tree, name) => Object.entries(tree).filter(([k]) => k.toLowerCase() === name.toLowerCase()).flatMap(([, v]) => Object.values(v)).map(String);

/** What is said of single extensions, which comes as one JSON text or as a key for each. */
function settingsFor(tree, id) {
  let all = {};
  try { all = JSON.parse(String(tree['']?.ExtensionSettings || '{}').replaceAll('\\0', '')) || {}; } catch {} // Windows prints the end of a line as \0
  for (const [key, values] of Object.entries(tree)) {
    const name = /^ExtensionSettings\\([^\\]+)$/i.exec(key)?.[1];
    if (name) all = { ...all, [name]: { ...all[name], ...values } };
  }
  return { own: all[id] || null, others: all['*'] || null };
}

/**
 * Whether these rules keep Bob's extension or its link out.
 * @returns '' or 'extensions', 'developer' (its own page may not load one from a folder) or 'link'
 */
function blockedBy(browser, tree) {
  const top = tree[''] || {}, firefox = browser === 'firefox', id = firefox ? FIREFOX : CHROMIUM;
  const { own, others } = settingsFor(tree, id), shut = (s) => /^(?:blocked|removed)$/i.test(s?.installation_mode || '');
  if (shut(own)) return 'extensions';
  if (firefox) return !own && shut(others) ? 'extensions' : top.DisableDeveloperTools === 1 ? 'developer' : '';
  const allowed = !!own?.installation_mode || listed(tree, 'ExtensionInstallAllowlist').includes(id);
  const barred = listed(tree, 'ExtensionInstallBlocklist');
  if (!allowed && (shut(others) || barred.includes('*') || barred.includes(id))) return 'extensions';
  const types = listed(tree, 'ExtensionAllowedTypes');
  if (types.length && !types.includes('extension')) return 'extensions';
  // 1 forbids it. Without that rule the one about developer tools decides, where 2 means never.
  const mode = top.ExtensionDeveloperModeSettings;
  if (mode === 1 || (mode === undefined && top.DeveloperToolsAvailability === 2)) return 'developer';
  const hosts = listed(tree, 'NativeMessagingBlocklist');
  if (!listed(tree, 'NativeMessagingAllowlist').includes(NAME) &&
      (hosts.includes('*') || hosts.includes(NAME) || top.NativeMessagingUserLevelHosts === 0)) return 'link';
  return '';
}

/** The profile that is used, by the name its owner gave it, and how many there are. */
function profileOf(dataDir, read = (f) => fs.readFileSync(f, 'utf8')) {
  try {
    const folder = lastProfile(dataDir), known = JSON.parse(read(path.join(dataDir, 'Local State'))).profile?.info_cache || {};
    const name = String(known[folder]?.name || '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 40);
    return { profile: name, profiles: Object.keys(known).length };
  } catch { return { profile: '', profiles: 0 }; }
}

/** The relay takes calls only from where the browsers' own installers put them. See Installed() in browser-host/Relay.cs. */
function usualPlace(id, file, env = process.env) {
  const local = env.LOCALAPPDATA, at = BROWSERS[id].at.toLowerCase();
  return [env.ProgramFiles, env['ProgramFiles(x86)'], local, local && local + '\\Programs'].filter(Boolean)
    .some((root) => file.toLowerCase() === (root + '\\' + at).toLowerCase());
}

/** @returns one entry for each browser that Bob can link with, and the names of open ones that he cannot */
async function survey({ agent, input }, { rules = readRules, isWin = process.platform === 'win32' } = {}) {
  const { browsers } = agent, open = input.listWindows?.() || [];
  const list = await Promise.all(Object.keys(choices).map(async (id) => {
    const { exe, data } = BROWSERS[id], found = browsers?.find?.(id) || null, windows = open.filter((w) => w.exe === exe);
    const at = data && process.env.LOCALAPPDATA ? profileOf(path.join(process.env.LOCALAPPDATA, data)) : { profile: '', profiles: 0 };
    const tree = found && isWin ? await rules(id).catch(() => ({})) : {};
    return { id, name: choices[id], installed: !!found, usual: !found?.file || !isWin || usualPlace(id, found.file),
      running: windows.length > 0, front: windows.some((w) => w.front), ...at, blocked: blockedBy(id, tree) };
  }));
  return list;
}

module.exports = { survey, blockedBy, parse, readRules, profileOf, usualPlace };
