'use strict';
// Bind a guide to one local executable build. Paths and titles never leave
// this module. Reject inaccessible tokens instead of trying to elevate.
const fs = require('node:fs');
const path = require('node:path').win32;
const { appOf } = require('../guides');
const { isBrowser } = require('../apps');
const { forbidden, openTitle } = require('../spaces/safe');
const { isProtected } = require('../private-view');
const { signature } = require('./guide');
const EXCLUDED = /(?:browser|chrome|firefox|edgewebview|torbrowser|chromium|waterfox|librewolf|opera|vivaldi|brave|seamonkey|safari|electron|applicationframehost|webview|security|credential|wallet|bank|health|medical|password|passkey|authenticat|payroll|payment|messenger|discord|chat|signal|telegram|slack|whatsapp|teams|outlook|mail|thunderbird|installer|setup|consent|admin|regedit|msiexec|taskmgr|policy|mstsc|remote.?desktop|vnc|teamviewer|anydesk|powershell|terminal|shellexperience|explorer|searchhost|screenclip|snippingtool|lockapp|systemsettings|logonui|gamebar|textinputhost|^bob$|^cmd$|^mmc$|^javaw?$|^pythonw?$|^node$|^rundll32$)/i;
const SENSITIVE = /\b(?:private|incognito|secure|secret|password|pin|passkey|bank|billing|card number|patient|medical|health|pay|payment|delete|discard|replace|overwrite|send|save changes|sign[ -]?in|log[ -]?in|permissions?|credentials?|setup|installer|administrator|users and groups|group policy|windows security|account control|verification|confirm|unlock)\b/i;
function eligible(w, skip = '', passive = false) {
  if (!w?.id || typeof w.title !== 'string' || !w.title || typeof w.exe !== 'string' || w.bubble || w.minimized || !/^[\p{L}\d][\p{L}\d() _+.-]{0,55}$/u.test(w.exe)) return false;
  const exe = w.exe.toLowerCase().replace(/\.exe$/,'');
  if (isProtected(w.id) || isBrowser({ ...w,exe }) || EXCLUDED.test(exe) || forbidden(w) || !openTitle(w.title) || SENSITIVE.test(w.title)) return false;
  if (String(skip || '').toLowerCase().split(/[,;\n]/).some((s) => s.trim().replace(/\.exe$/,'') === exe)) return false;
  const known = appOf({ exe,title:w.title });
  return known !== 'web' && !(passive && known);
}

let api;
function native() {
  if (api) return api;
  const k = require('koffi'), kernel = k.load('kernel32.dll'), adv = k.load('advapi32.dll'), version = k.load('version.dll');
  const drive = kernel.func('uint32 __stdcall GetDriveTypeW(str16 path)');
  const processOf = kernel.func('intptr __stdcall OpenProcess(uint32 access, int inherit, uint32 pid)');
  const close = kernel.func('int __stdcall CloseHandle(intptr handle)');
  const token = adv.func('int __stdcall OpenProcessToken(intptr process, uint32 access, _Out_ intptr *handle)');
  const info = adv.func('int __stdcall GetTokenInformation(intptr token, uint32 type, void *data, uint32 size, _Out_ uint32 *length)');
  const size = version.func('uint32 __stdcall GetFileVersionInfoSizeW(str16 file, _Out_ uint32 *handle)');
  const read = version.func('int __stdcall GetFileVersionInfoW(str16 file, uint32 handle, uint32 size, void *data)');
  const query = version.func('int __stdcall VerQueryValueW(void *data, str16 key, _Out_ void **value, _Out_ uint32 *length)');
  api = {
    regular(pid, file) {
      if (drive(file.slice(0,3)) !== 3) return false; // fixed local drive
      const h = processOf(0x1000,0,pid), t = [0];
      if (!h) return false;
      try {
        if (!token(h,8,t)) return false;
        const data = Buffer.alloc(4), n = [0];
        return !!info(t[0],20,data,4,n) && n[0] === 4 && data.readUInt32LE() === 0;
      } finally { if (t[0]) close(t[0]); close(h); }
    },
    version(file) {
      const count = size(file,[0]);
      if (!count || count > 1048576) return '';
      const data = Buffer.alloc(count), out = [null], length = [0];
      if (!read(file,0,count,data) || !query(data,'\\',out,length) || length[0] < 52 || !out[0]) return '';
      const parts = k.decode(out[0],k.array('uint32',4,'Array'));
      return parts[0] === 0xfeef04bd ? [parts[2]>>>16,parts[2]&65535,parts[3]>>>16,parts[3]&65535].join('.') : '';
    },
  };
  return api;
}
const versions = new Map();
function identify(raw, w) {
  if (process.platform !== 'win32' || !eligible(w) || raw.ownWindow(w.id) || raw.outOfReach(w.id)) return;
  const { pid,path:file } = raw.programOf(w.id);
  if (!pid || !/^[a-z]:\\/i.test(file) || path.basename(file).toLowerCase() !== w.exe.toLowerCase() + '.exe' || !native().regular(pid,file)) return;
  const stat = fs.statSync(file);
  const key = signature([file.toLowerCase(),stat.size,stat.mtimeMs,stat.ino].join('\n'));
  const version = versions.get(key) || native().version(file) || 'Build ' + key.slice(0,8);
  if (versions.size >= 48) versions.clear();
  versions.set(key,version);
  return { exe:w.exe.toLowerCase(), hwnd:Number(w.id), pid, key, version };
}
module.exports = { identify, eligible };
