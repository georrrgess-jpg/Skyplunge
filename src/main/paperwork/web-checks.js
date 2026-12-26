'use strict';
// Shared by the reviewer and the UI Automation worker. No address is opened,
// resolved, logged or saved. Only a hostname and opaque comparisons leave UIA.
const { win32 } = require('node:path');
const { createHash } = require('node:crypto');
const { problem } = require('../web/address');
const { openTitle, cleanUrl, forbiddenHost } = require('../spaces/safe');
const { isProtected } = require('../private-view');
const { labelRisk } = require('../risk');
const { blockedReason, HIDDEN } = require('./security');
const { labels, checked, safeLabel, maximum } = require('./labels');
const { local } = require('./match');

const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const SENSITIVE = /\b(?:sign[ -]?in|log[ -]?in|pass(?:word|code|key)|check[ -]?out|payment|credit card|banking|two[ -]factor|verification code|signature|declaration|attestation|signing|docusign|adobesign|e[ -]?sign|sign (?:this |your |the )?document)\b/i;
const OTHER_CONTROL = /\b(?:search|query|upload|file|chat|message|comment|reply|captcha|redeem|voucher|coupon)\b/i;
const OTHER = 'Check this box yourself.';
const MANUAL = 'Only you can sign, make a declaration or send a form.';
const stamp = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

// listWindows excludes Bob and is in front-to-back order. Never go on to a
// second browser if this one is private, busy or otherwise unsuitable.
function browser(input) {
  input = input.raw || input; // ignore virtual focus assigned to a background job
  const browsers = input.listWindows().filter((w) => !w.minimized && BROWSER.test(w.exe));
  const w = browsers.find((w) => w.front) || browsers[0];
  if (!w?.id || isProtected(w.id) || !w.title || !openTitle(w.title) || SENSITIVE.test(w.title) || input.popupsOver(w.id).length) return null;
  const program = input.programOf(w.id);
  if (!Number.isSafeInteger(program?.pid) || program.pid <= 0 ||
      win32.basename(program.path || '').toLowerCase() !== w.exe + '.exe') return null;
  return { hwnd: w.id, pid: program.pid, exe: w.exe };
}

function sameBrowser(a, b) {
  return !!a && !!b && String(a.hwnd) === String(b.hwnd) && a.pid === b.pid && a.exe === b.exe;
}

// Chrome sometimes elides the scheme, www. and a final slash in the bar.
// Require the document's full HTTPS URL to corroborate those omissions. In
// particular, a search entered into a focused bar is never a page identity.
function website(url, bar) {
  if (![url, bar].every((s) => typeof s === 'string' && s && s.length <= 2000 &&
      !HIDDEN.test(s) && !/[\s\\]/.test(s) && !/%(?![0-9a-f]{2})/i.test(s))) return '';
  if (!/^https:\/\/[a-z0-9.-]+(?:[/?#]|$)/i.test(url) || problem(url, { frame: true })) return '';
  const page = new URL(url), host = page.hostname;
  if (host.length > 253 || host.split('.').some((part) => part.startsWith('xn--') || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) ||
      !/\.[a-z]{2,}$/i.test(host) || forbiddenHost(host.replace(/^www\./, '')) ||
      cleanUrl(url) !== page.href || SENSITIVE.test(host)) return '';
  try {
    const path = decodeURIComponent(page.pathname);
    if (SENSITIVE.test(path) || HIDDEN.test(path) || HIDDEN.test(decodeURIComponent(page.search + page.hash))) return '';
  } catch { return ''; }
  const short = url.slice(8);
  const matches = [url, short, short.replace(/^www\./i, '')].some((s) =>
    bar === s || (page.pathname === '/' && !page.search && !page.hash && bar === s.replace(/\/$/, '')));
  return matches ? host : '';
}

// A web page may call a field "Name" while its identifier or hint says
// "signHere". A name is useful only when it is an ordinary contact label.
function caption(name, own, help) {
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || HIDDEN.test(name)) return { label: 'Unlabelled box', blocked: OTHER };
  const label = name.trim().replace(/ +/g, ' ');
  const known = local(label) || safeLabel(label, []);
  const reason = [label, own, help].map((s) => blockedReason(s) || (labelRisk(s) && !/^post code[:*]?$/i.test(s) ? MANUAL : '')).find(Boolean);
  if (!known) return { label: reason ? 'Private or reserved box' : 'Unclear label', blocked: reason || OTHER };
  const byId = own && local(own);
  const otherControl = OTHER_CONTROL.test((own + ' ' + help).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '));
  if (reason || otherControl || (byId && known.key && byId.key !== known.key)) return { label, blocked: reason || OTHER };
  return { label, ...(known.guess ? { guess: true } : {}) };
}

// Reject ambiguous captions even when a browser has assigned distinct IDs.
// Repeated geometry is also unsafe (a hidden control over a visible one).
function disambiguate(fields) {
  const seen = new Map();
  for (const f of fields) {
    const name = f.label.toLowerCase().replace(/\b(?:required|optional)\b/g, '').replace(/[^a-z0-9]/g, '');
    for (const key of ['name ' + name, 'runtime ' + f.runtime]) {
      const old = seen.get(key);
      if (old) {
        old.blocked ||= 'More than one box matches.';
        f.blocked ||= 'More than one box matches.';
      } else seen.set(key, f);
    }
  }
  for (const a of fields) {
    if (a.blocked) continue;
    if (fields.some((b) => b !== a && a.x < b.x + b.w && b.x < a.x + a.w &&
        a.y < b.y + b.h && b.y < a.y + a.h)) a.blocked = 'These boxes overlap.';
  }
}

// A caption can sit above, below, or to either side of a box. A nearby
// signature prompt overrides even an exact "Full name" match. Include ties
// and boxes inside a named group, but don't apply one warning to every row.
function notice(fields, r, readLabel) {
  const near = [];
  for (const f of fields) {
    const dx = Math.max(0, r.x - f.x - f.w, f.x - r.x - r.w);
    const dy = Math.max(0, r.y - f.y - f.h, f.y - r.y - r.h);
    const unit = Math.max(14, Math.min(f.h, 60));
    if (dy > unit * 4 || dx > unit * (dy <= unit / 2 ? 7 : 1.5)) continue;
    near.push({ f, gap: dy + dx * 0.6, unit });
  }
  if (!near.length) return;
  const label = readLabel() || '';
  // Some providers repeat the text of an ordinary button as a separate
  // caption. Its position below a normal contact field means nothing.
  if (/^(?:submit|send|continue|next|register|apply|reset|finish)(?: form)?[.!]?$/i.test(label.trim())) return;
  const reason = blockedReason(label);
  if (!reason) return;
  const closest = Math.min(...near.map((p) => p.gap));
  for (const { f, gap, unit } of near) if (gap <= closest + unit / 2) f.blocked ||= reason;
}

// Check again at the boundary that can actually write. For an unfamiliar
// contact label the reviewer can choose only an ordinary card entry.
function allowed(label, value) {
  if (typeof value !== 'string' || !value || value.length > maximum || caption(label, '', '').blocked) return false;
  const match = local(label);
  return (match ? [match.key] : Object.keys(labels)).some((key) => {
    try { return checked(key, value) === value; } catch { return false; }
  });
}

module.exports = { browser, sameBrowser, website, stamp, caption, disambiguate, notice, allowed, blockedReason };
