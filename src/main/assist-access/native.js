'use strict';
// Windows x64 boundary. Bob creates a non-inheritable, local, single-client
// pipe before starting the independently signed companion. Never use PATH,
// environment-supplied install paths, a shell command or the runas verb.
const fs = require('node:fs');
const path = require('node:path').win32;
const { createHash, randomBytes } = require('node:crypto');
const koffi = require('koffi');
const publisher = require('./publisher');

const kernel = koffi.load('kernel32.dll');
const auth = koffi.load('advapi32.dll');
const shell = koffi.load('shell32.dll');
const trust = koffi.load('wintrust.dll');
const user = koffi.load('user32.dll');
const WindowProc = koffi.proto('int __stdcall BobAccessWindow(intptr hwnd, intptr data)');
const enumerate = user.func('EnumWindows', 'int', [koffi.pointer(WindowProc), 'intptr']);
const visible = user.func('int IsWindowVisible(intptr hwnd)');
const handle = (h) => !!h && Number(h) !== -1;
const check = (ok) => { if (!ok) throw Error('The signed accessibility connection was refused.'); };
const close = kernel.func('int CloseHandle(intptr h)');
const free = kernel.func('intptr LocalFree(intptr address)');
const ticks = kernel.func('uint64 GetTickCount64()');
const now = () => Number(ticks());
const wait = kernel.func('uint32 WaitForSingleObject(intptr h, uint32 time)');
const image = kernel.func('int QueryFullProcessImageNameW(intptr h, uint32 flags, void *name, _Inout_ uint32 *size)');
const system = kernel.func('uint32 GetSystemDirectoryW(void *name, uint32 size)');
const folder = shell.func('int SHGetFolderPathW(intptr hwnd, int csidl, intptr token, uint32 flags, void *name)');
const open = kernel.func('intptr OpenProcess(uint32 access, int inherit, uint32 pid)');
const times = kernel.func('int GetProcessTimes(intptr h, void *created, void *exit, void *kernel, void *user)');
const processId = kernel.func('uint32 GetProcessId(intptr h)');
const token = auth.func('int OpenProcessToken(intptr h, uint32 access, _Out_ intptr *out)');
const info = auth.func('int GetTokenInformation(intptr token, int field, void *data, uint32 size, _Out_ uint32 *written)');
const stringify = auth.func('int ConvertSidToStringSidW(void *sid, _Out_ intptr *text)');
const security = auth.func('int ConvertStringSecurityDescriptorToSecurityDescriptorW(str16 text, uint32 revision, _Out_ intptr *descriptor, void *size)');
const file = kernel.func('intptr CreateFileW(str16 path, uint32 access, uint32 share, void *sa, uint32 disposition, uint32 flags, intptr template)');
const create = kernel.func('intptr CreateNamedPipeW(str16 name, uint32 mode, uint32 pipe, uint32 instances, uint32 outSize, uint32 inSize, uint32 timeout, void *security)');
const connect = kernel.func('int ConnectNamedPipe(intptr pipe, void *overlapped)');
const client = kernel.func('int GetNamedPipeClientProcessId(intptr pipe, _Out_ uint32 *pid)');
const peek = kernel.func('int PeekNamedPipe(intptr pipe, void *buffer, uint32 size, void *read, _Out_ uint32 *available, void *left)');
const read = kernel.func('int ReadFile(intptr h, void *data, uint32 size, _Out_ uint32 *count, void *overlapped)');
const write = kernel.func('int WriteFile(intptr h, void *data, uint32 size, _Out_ uint32 *count, void *overlapped)');

const FileInfo = koffi.struct({ size: 'uint32', path: 'str16', handle: 'intptr', subject: 'intptr' });
const TrustData = koffi.struct({
  size: 'uint32', policy: 'intptr', sip: 'intptr', ui: 'uint32', revocation: 'uint32', kind: 'uint32',
  file: koffi.pointer(FileInfo), action: 'uint32', state: 'void *', url: 'intptr', flags: 'uint32', context: 'uint32', settings: 'intptr',
});
const verify = trust.func('WinVerifyTrust', 'int32', ['intptr', 'void *', koffi.inout(koffi.pointer(TrustData))]);
const provider = trust.func('void *WTHelperProvDataFromStateData(void *state)');
const signer = trust.func('void *WTHelperGetProvSignerFromChain(void *provider, uint32 index, int counter, uint32 which)');
const certificate = trust.func('void *WTHelperGetProvCertFromChain(void *signer, uint32 index)');
const ExecuteInfo = koffi.struct({
  size: 'uint32', mask: 'uint32', hwnd: 'intptr', verb: 'str16', path: 'str16', params: 'str16', cwd: 'str16',
  show: 'int32', instance: 'intptr', idList: 'intptr', className: 'intptr', classKey: 'intptr',
  hotkey: 'uint32', icon: 'intptr', process: 'intptr',
});
const launch = shell.func('ShellExecuteExW', 'int32', [koffi.inout(koffi.pointer(ExecuteInfo))]);

// The caller holds the file open without delete or write sharing until the
// process is identified. Resolve the leaf from the successful trust state.
function signed(name, h) {
  const action = Buffer.from('6bc5aa0044cdd0118cc200c04fc295ee', 'hex');
  const subject = { size: koffi.sizeof(FileInfo), path: name, handle: h };
  const data = { size: koffi.sizeof(TrustData), ui: 2, revocation: 1, kind: 1, file: subject, action: 1, flags: 0x3080 };
  try {
    check(verify(-1, action, data) === 0 && data.state);
    const source = provider(data.state);
    const author = source && signer(source, 0, 0, 0);
    const cert = author && certificate(author, 0);
    // CRYPT_PROVIDER_CERT.pCert and CERT_CONTEXT.pbCertEncoded on x64.
    const ctx = cert && koffi.decode(cert, 8, 'void *');
    const bytes = ctx && koffi.decode(ctx, 8, 'void *');
    const length = ctx && koffi.decode(ctx, 16, 'uint32');
    check(bytes && length > 0 && length < 65536);
    const leaf = Buffer.from(koffi.decode(bytes, 'uint8', length));
    check(createHash('sha256').update(leaf).digest('hex').toUpperCase() === publisher);
  } finally {
    if (data.state) verify(-1, action, { ...data, action: 2, file: subject });
  }
}

function trusted(name, use) {
  const h = file(name, 0x80000000, 1, null, 3, 0x00200000, 0);
  check(handle(h));
  try { signed(name, h); return use(); }
  finally { close(h); }
}

function tokenInfo(h, kind, fn) {
  const access = [0], size = [0], data = Buffer.alloc(1024);
  check(token(h, 8, access));
  try {
    check(info(access[0], kind, data, data.length, size) && size[0] >= 4);
    return fn(data);
  } finally { close(access[0]); }
}

function localPipe(name) {
  const sid = tokenInfo(-1, 1, (data) => {
    const out = [0];
    check(stringify(koffi.decode(data, 'void *'), out));
    try { return koffi.decode.string16(BigInt(out[0])); }
    finally { free(out[0]); }
  });
  check(/^S-1-5-[0-9-]+$/.test(sid));
  const descriptor = [0];
  // Deny network users. Only the caller SID can read/write pipe data.
  // OWNER RIGHTS suppresses implicit WRITE_DAC. No FILE_CREATE_PIPE_INSTANCE.
  check(security('D:P(D;;GA;;;NU)(A;;RC;;;OW)(A;;0x00100003;;;' + sid + ')', 1, descriptor, null));
  try {
    const sa = Buffer.alloc(24);
    sa.writeUInt32LE(sa.length);
    sa.writeBigUInt64LE(BigInt(descriptor[0]), 8);
    // DUPLEX | FIRST_PIPE_INSTANCE, NOWAIT | REJECT_REMOTE_CLIENTS.
    const h = create(name, 0x80003, 9, 1, 1024, 1024, 0, sa);
    check(handle(h));
    connect(h, null);
    return h;
  } finally { free(descriptor[0]); }
}

const string = (buf) => buf.toString('utf16le').split('\0')[0];
function same(a, b) { return a.toLowerCase() === b.toLowerCase(); }
function processPath(h) {
  const out = Buffer.alloc(2048), n = [1024];
  check(image(h, 0, out, n) && n[0] > 0 && n[0] < 1024);
  return string(out);
}

function channel(helper) {
  const nonce = randomBytes(32).toString('hex');
  const pipe = localPipe('\\\\.\\pipe\\Bob.Accessibility.' + nonce);
  let child, closed = false, bound = false, sequence = 0, busy = false;
  function stop() {
    if (closed) return;
    closed = true;
    close(pipe);
    if (handle(child)) close(child);
  }
  try {
    trusted(helper, () => {
      const request = { size: koffi.sizeof(ExecuteInfo), mask: 0x540, verb: 'open', path: helper,
        params: nonce + ' ' + process.pid, cwd: path.dirname(helper), show: 0 };
      const ok = launch(request);
      child = request.process;
      check(ok && handle(child) && same(processPath(child), helper));
    });
  } catch (e) { stop(); throw e; }
  const pid = processId(child);
  const alive = () => !closed && !!pid && wait(child, 0) === 258;
  const peer = () => {
    const id = [0];
    check(alive());
    if (!client(pipe, id) || !id[0]) return false;
    check(id[0] === pid);
    return true;
  };
  async function exchange(line, binding) {
    check(!busy && !closed && binding === !bound && /^[ -~]{1,159}$/.test(line));
    busy = true;
    try {
      const until = now() + (binding ? 12000 : 2400);
      const pause = async () => {
        check(now() < until && alive());
        await new Promise((resolve) => setTimeout(resolve, 12));
      };
      while (!peer()) await pause();
      const out = Buffer.from(line + '\n', 'ascii'), n = [0], available = [0];
      check(write(pipe, out, out.length, n, null) && n[0] === out.length);
      let reply = '';
      for (;;) {
        check(peer() && peek(pipe, null, 0, null, available, null) && available[0] <= 64);
        if (available[0]) {
          const buf = Buffer.alloc(available[0]);
          check(read(pipe, buf, buf.length, n, null) && n[0] === buf.length);
          reply += buf.toString('latin1');
          check(reply.length <= 64);
          if (reply.endsWith('\n')) {
            check(/^[ -~]+\n$/.test(reply) && now() < until && peer());
            return reply.slice(0, -1);
          }
        }
        await pause();
      }
    } catch (e) { stop(); throw e; }
    finally { busy = false; }
  }
  return {
    stop, alive,
    async bind(target, expires) {
      check(await exchange(['BOB1', target.hwnd, target.pid, target.created, target.profile, expires].join(' '), true) === 'BOUND');
      bound = true;
    },
    send: (op) => exchange(++sequence + ' ' + op, false),
  };
}

function installed(input) {
  check(process.arch === 'x64' && /^[0-9A-F]{64}$/.test(publisher));
  // Only Bob's normal main-process entry is eligible. No Chromium flags,
  // remote debugging, script arguments or alternate app command lines.
  check(process.type === 'browser' && process.argv.length === 1 && process.execArgv.length === 0);
  const pf = Buffer.alloc(520), win = Buffer.alloc(520);
  check(folder(0, 0x26, 0, 0, pf) === 0);
  const length = system(win, 260);
  check(length > 0 && length < 260);
  const root = string(pf);
  const helper = path.join(root, 'Bob Accessibility', 'BobAccessibility.exe');
  if (!same(process.execPath, path.join(root, 'Bob', 'Bob.exe')) || !fs.existsSync(helper)) return null;
  for (const name of [root, path.dirname(helper), helper, path.dirname(process.execPath), process.execPath]) {
    check(!fs.lstatSync(name).isSymbolicLink());
  }
  trusted(process.execPath, () => trusted(helper, () => true));
  const targets = { notepad: path.join(string(win), 'notepad.exe'), wordpad: path.join(root, 'Windows NT', 'Accessories', 'wordpad.exe') };
  function target(hwnd) {
    const raw = input.raw;
    check(Number.isSafeInteger(hwnd) && hwnd > 0 && hwnd <= 0xffffffff);
    const { pid, path: name } = raw.programOf(hwnd);
    check(pid && name);
    const profile = Object.keys(targets).find((key) => same(name, targets[key]));
    if (!profile || raw.offscreen(hwnd)) return null;
    const h = open(0x1000, 0, pid);
    check(handle(h));
    try {
      const created = Buffer.alloc(8);
      check(same(processPath(h), name) && times(h, created, Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8)));
      // Some elevated windows deny Bob even token-query access. Only the
      // companion may decide that such a target really is elevated.
      let elevated = false;
      try { elevated = tokenInfo(h, 20, (b) => b.readUInt32LE() === 1); }
      catch { elevated = true; }
      if (!elevated) return null;
      return { hwnd, pid, profile, created: String(created.readBigUInt64LE()), rect: raw.frame(hwnd) };
    } finally { close(h); }
  }
  const candidate = () => {
    const hwnd = Number(input.raw.foreground());
    return hwnd && input.raw.titleOf(hwnd) === 'Find' ? target(hwnd) : null;
  };
  // An owner document and an unreviewed dialog in the same elevated app
  // are protected from general capture but never eligible for a grant.
  const protectedWindow = (id) => !!target(Number(id || input.raw.foreground()));
  // The app switcher's filtered, bounded list misses tool windows. Require
  // a complete enumeration, without reading any titles or capturing pixels.
  function visibleWindows() {
    const ids = [];
    check(enumerate((hwnd) => {
      try {
        if (visible(hwnd) && !input.raw.offscreen(hwnd)) ids.push(Number(hwnd));
        return 1;
      } catch { return 0; }
    }, 0));
    check(ids.length);
    return ids;
  }
  return { candidate, protectedWindow, visibleWindows, now, start: () => channel(helper) };
}

module.exports = { installed };
