'use strict';
// One short-lived observer per eligible launch. No polling at rest. A tiny
// top-level task window may grow on its own display, without claiming focus.
const path = require('node:path').win32;
const { sleep } = require('./mover');
const ROOT = (process.env.SystemRoot || 'C:\\Windows').toLowerCase();
const rect = (r) => r && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(r[k])) && r.w > 0 && r.h > 0;
const same = (a, b) => rect(a) && rect(b) && ['x', 'y', 'w', 'h'].every((k) => a[k] === b[k]);
const close = (a, b) => Math.abs(a - b) <= 4;
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const label = (s) => String(s || '').trim().replace(/\s+/g, ' ').replace(/\s*&\s*/g, ' and ').replace(/[-‑]/g, ' ').toLowerCase();
const trusted = (file, suffix) => file.toLowerCase() === path.join(ROOT, suffix).toLowerCase();
const profiles = {
  // Minimum usable dimensions and comfortable dimensions, in logical pixels.
  settings: [730, 460, 1020, 720], explorer: [640, 380, 960, 680],
  spreadsheet: [830, 480, 1160, 760], editor: [610, 420, 980, 700],
  manager: [620, 420, 940, 700],
};
const apps = {
  'file explorer': ['explorer', 'explorer', /^(?:Cabinet|Explore)WClass$/i],
  'task manager': ['manager', 'taskmgr', /^TaskManagerWindow$/i],
  notepad: ['editor', 'notepad', /^Notepad$/i],
  excel: ['spreadsheet', 'excel', /^XLMAIN$/i],
  word: ['editor', 'winword', /^OpusApp$/i],
  powerpoint: ['spreadsheet', 'powerpnt', /^PPTFrameClass$/i],
  'visual studio code': ['editor', 'code', /^Chrome_WidgetWin_1$/],
};
function target(name) {
  const key = label(name).replace(/^microsoft /, '');
  if (!Object.hasOwn(apps, key)) return;
  const [kind, exe, type] = apps[key];
  return { kind, exe, type, name: String(name), fresh: true };
}

// No shrink, unfolding or movement onto a neighbouring screen. Reject a frame
// spanning monitors, and also likely half/quarter layouts from third-party tilers.
function goal(now, kind) {
  const work = now?.monitor?.work, scale = now?.monitor?.scale, sizes = profiles[kind];
  if (!sizes || !rect(now) || !rect(work) || now.state !== 'normal' || !(scale >= 0.75 && scale <= 5)) return null;
  const [minW, minH, bestW, bestH] = sizes.map((n) => Math.round(n * scale));
  if ((now.w >= minW && now.h >= minH) || now.w < 180 * scale || now.h < 125 * scale) return null;
  const right = work.x + work.w, bottom = work.y + work.h;
  if (now.x < work.x - 4 || now.y < work.y - 4 || now.x + now.w > right + 4 || now.y + now.h > bottom + 4) return null;
  const edgeX = close(now.x, work.x) || close(now.x + now.w, right);
  const edgeY = close(now.y, work.y) || close(now.y + now.h, bottom);
  if ((edgeX && edgeY && (close(work.h, now.h) || close(work.w, now.w) || close(work.w / 2, now.w) || close(work.h / 2, now.h)))) return null;
  const pad = Math.round(12 * scale);
  const w = Math.max(now.w, Math.min(bestW, work.w - 2 * pad)), h = Math.max(now.h, Math.min(bestH, work.h - 2 * pad));
  if (w > work.w || h > work.h || Math.max(w - now.w, h - now.h) < Math.round(52 * scale)) return null;
  const x = clamp(Math.round(now.x - (w - now.w) / 2), work.x, right - w);
  const y = clamp(Math.round(now.y - (h - now.h) / 2), work.y, bottom - h);
  return { state: 'normal', x, y, w, h };
}

function belongs(w, native, to, before) {
  if (!native?.pid || !native.path || !native.title || !w.front || w.minimized ||
      !w.id || label(native.title) !== label(w.title) || (to.fresh && before.has(w.id))) return false;
  const exe = String(w.exe).toLowerCase(), cls = native.className;
  if (path.basename(native.path).toLowerCase() !== exe + '.exe') return false;
  if (to.fresh && (exe !== to.exe || !to.type.test(cls))) return false;
  if (to.kind === 'explorer') {
    if (exe !== 'explorer' || !trusted(native.path, 'explorer.exe') || !/^(?:Cabinet|Explore)WClass$/i.test(cls)) return false;
    const place = w.title.replace(/ - (?:File |Windows )?Explorer$/i, '');
    return to.fresh || to.words.some((n) => label(n) === label(path.basename(place)));
  }
  if (to.kind === 'settings') {
    if (exe === 'systemsettings') return trusted(native.path, 'ImmersiveControlPanel\\SystemSettings.exe') &&
      /^(?:ApplicationFrameWindow|Windows\.UI\.Core\.CoreWindow|WinUIDesktopWin32WindowClass)$/i.test(cls);
    return exe === 'applicationframehost' && trusted(native.path, 'System32\\ApplicationFrameHost.exe') &&
      cls === 'ApplicationFrameWindow' && /^Settings$/i.test(w.title);
  }
  if (to.kind === 'manager') return trusted(native.path, 'System32\\Taskmgr.exe');
  return !!to.fresh;
}

function landmark(outline, to, frame) {
  if (to.kind !== 'settings') return true;
  const names = new Set(to.words?.map(label));
  // Text or a header on the page, not a similarly named navigation link.
  return !!outline?.items?.some((item) => [50020, 50034, 50035].includes(item.type) &&
    names.has(label(item.name)) && item.x >= frame.x && item.x < frame.x + frame.w &&
    item.y >= frame.y && item.y < frame.y + frame.h);
}

function prepare(ctx, mover, to, before, current, signal) {
  const { input, talk, settings, agent, parts, eyes } = ctx;
  const generation = settings.keyGeneration, epoch = talk.epoch, request = talk.request;
  const undo = parts?.undo?.inside;
  if (!ctx.isWin || !profiles[to?.kind] || !undo?.done || !input.raw?.inputStamp || !input.taskWindow ||
      settings.get('approval') === 'always' || (to.kind === 'settings' && !ctx.uia?.outline)) return;
  const stamp = input.raw.inputStamp(), previous = input.raw.foreground();
  if (stamp == null) return;
  const account = () => settings.keyGeneration === generation && !talk.fromPreviousAccount?.();
  const calm = () => current() && !signal?.aborted && talk.active !== false && talk.request === request && talk.epoch === epoch && account() &&
    settings.get('approval') !== 'always' && !agent.running && !agent.approval &&
    !agent.assistPrivate?.() && !input.share?.work?.() && !eyes?.locked && !eyes?.asleep && !mover.holding.size &&
    !input.raw.buttonDown?.() && input.raw.inputStamp() === stamp;
  if (!calm()) return;
  return async function fit() {
    const start = Date.now();
    let reads = 0;
    for (let retry = 0; retry < 20 && Date.now() - start < 1600; retry++) {
      await sleep(retry ? 75 : 40);
      if (!calm()) return;
      const id = input.raw.foreground();
      if (!id) continue;
      const w = input.front();
      const first = w?.id === id && input.taskWindow(id);
      if (!w || !belongs(w, first, to, before)) {
        if (id !== previous && w && !/^(?:systemsettings|applicationframehost|explorer)$/i.test(w.exe)) return;
        continue;
      }
      if (parts.sidekick?.isGame?.(w) || input.blocked?.(id) || input.popupsOver?.(id)?.length) return;
      const original = mover.where(id), next = goal(original, to.kind);
      if (!next) return;
      if (first.scale !== original.monitor.scale || !same(first.work, original.monitor.work)) return;
      const onPage = async () => landmark(await ctx.uia.outline(id, { max: 85, words: true, patience: 180 }), to, original);
      if (to.kind === 'settings') {
        if (++reads > 4) return;
        if (!await onPage()) continue;
      }
      // Wait out opening animations and last-minute positioning. A change
      // in input, handle, identity, display, layout or title cancels the fit.
      await sleep(85);
      const still = () => {
        if (!calm() || id !== input.raw.foreground() || Date.now() - start >= 1800 || input.popupsOver?.(id)?.length) return false;
        const check = input.taskWindow(id), now = mover.where(id);
        return belongs(w, check, to, before) && first.pid === check.pid && first.path === check.path &&
          first.scale === check.scale && same(first.work, check.work) && same(now, original) &&
          now.state === 'normal' && now.monitor.id === original.monitor.id && now.monitor.scale === original.monitor.scale &&
          same(now.monitor.work, original.monitor.work) && same(check.work, now.monitor.work) && !parts.sidekick?.isGame?.(w);
      };
      // Settings can replace the page without changing the window title.
      if (to.kind === 'settings' && (!still() || !await onPage())) return;
      if (!await mover.fitTask(id, next, still)) return;
      // A subsequent manual move must not be recorded as Bob's work.
      const after = mover.where(id);
      if (!account() || !after || after.state !== 'normal' || !['x', 'y', 'w', 'h'].every((k) => close(after[k], next[k])) ||
          input.programOf(id).pid !== first.pid) return;
      const name = to.kind === 'settings' ? 'Windows Settings' : to.kind === 'explorer' ? 'File Explorer' : to.name;
      const frame = ({ state, x, y, w: width, h }) => ({ id, exe: w.exe, name, state, x, y, w: width, h });
      const text = 'Make room in ' + name, said = 'I made ' + name + ' larger. Say “Undo” to restore its size.';
      undo.done({ op: 'windows', was: [frame(original)], after: [frame(after)] }, { text, said });
      if (calm()) talk.emit('local-caption', { kind: 'say', text: said });
      return true;
    }
  };
}

module.exports = { prepare, target, goal, belongs, landmark };
