'use strict';
// Exercise the real two-process relay with a private executable and parent
// stand-ins. No registry, browser, installed app, clipboard or live desktop.
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { spawn, spawnSync } = require('node:child_process');
const { build } = require('../browser-host/build');
const { frame, decoder } = require('../src/main/browser-link/host-wire');
const { controller } = require('../src/main/browser-link/host');
const { createSetup } = require('../src/main/browser-link/host-setup');
const { exchange } = require('./browser-exchange');

// The production build has no fixture entry point. The test is compiled
// separately and the pipe name is scoped to its own executable path.
const code = String.raw`
using System;
using System.Diagnostics;
using System.IO;
class Fixture {
  static int Main(string[] args) {
    try {
      var parent = Relay.Parent(Process.GetCurrentProcess());
      if (parent.Id.ToString() != args[0]) return 2;
      var here = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
      if (!Relay.IsBob(Path.Combine(here.Parent.Parent.FullName, "Bob.exe")) ||
          Relay.IsBob(parent.MainModule.FileName)) return 7;
      string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
      string chrome = Path.Combine(pf, @"Google\Chrome\Application\chrome.exe");
      string edge = Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe");
      string firefox = Path.Combine(pf, @"Mozilla Firefox\firefox.exe");
      var chromium = new [] { "chrome-extension://jijickbbihkinhfaedbphfjhelpidnhi/", "--parent-window=0" };
      var mozilla = new [] { Path.Combine(pf, "com.skyplunge.bob.json"), "bob-browser@skyplunge.com" };
      if (Relay.Browser(chrome, chromium) != "chrome" || Relay.Browser(edge, chromium) != "edge" ||
          Relay.Browser(firefox, mozilla) != "firefox" || Relay.Browser(firefox, chromium) != null ||
          Relay.Browser(chrome, mozilla) != null || Relay.Browser(parent.MainModule.FileName, chromium) != null) return 3;
      chromium[0] += "other";
      mozilla[1] += ".other";
      if (Relay.Browser(chrome, chromium) != null || Relay.Browser(firefox, mozilla) != null) return 4;
      if (args[1] == "name") { Console.Write(Relay.Name(args[2])); return 0; }
      if (args[1] == "server") Relay.Listen(args[2]);
      else Relay.Connect(args[2]);
      return 0;
    } catch (InvalidOperationException) { return 6; }
      catch (Exception e) { Console.Error.WriteLine(e); return 5; }
  }
}`;

function pipe(t, exe, role, browser) {
  const child = spawn(exe, [String(process.pid), role, browser], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  return child;
}

if (process.platform === 'win32') test('Windows native messaging, no browser or registry required', { timeout: 25000 }, async (t) => {
  const folder = fs.mkdtempSync(path.join(home, 'relay-'));
  // Resolve the native function signatures without making any registry call.
  assert.ok(createSetup({ app: { getPath: () => folder } }, folder).exe.startsWith(folder));
  const actual = build(path.join(folder, 'release'));
  for (const args of [['--listen', 'chrome'], ['chrome-extension://jijickbbihkinhfaedbphfjhelpidnhi/', '--parent-window=0']]) {
    const result = spawnSync(actual, args, { windowsHide: true, timeout: 3000 });
    assert.equal(result.status, 1);
    assert.equal(result.stdout.length, 0);
  }
  const source = path.join(folder, 'Fixture.cs');
  fs.writeFileSync(source, code);
  const exe = build(path.join(folder, 'resources', 'browser-host-63'), source);

  await t.test('a different local executable cannot become an extension', async (t) => {
    const name = spawnSync(exe, [String(process.pid), 'name', 'edge'], { windowsHide: true, timeout: 3000 });
    assert.equal(name.status, 0);
    const server = pipe(t, exe, 'server', 'edge'), exited = once(server, 'exit');
    const waiting = Promise.withResolvers();
    server.stdout.on('data', decoder((m) => waiting.resolve(m)));
    assert.deepEqual(await waiting.promise, { event: 'waiting' });
    const wrong = require('node:net').connect('\\\\.\\pipe\\' + name.stdout.toString());
    t.after(() => wrong.destroy());
    wrong.on('error', () => {});
    assert.equal((await exited)[0], 6);
  });

  await t.test('Bob and the extension exchange permission, action and Stop messages over the compiled relay', (t) => exchange(t, {
    exe, server: (browser) => pipe(t, exe, 'server', browser), client: (browser) => pipe(t, exe, 'client', browser),
  }));

  await t.test('bidirectional native frames, simultaneous traffic, invalidated session', async (t) => {
    let installed = false;
    const setup = {
      exe, check: (name) => ({ configured: installed && name === 'chrome', ready: installed }),
      install() { installed = true; }, repair: () => null, inspect: () => ({}), place: () => ({ name: 'Google Chrome', page: 'chrome://extensions/', path: '' }),
    };
    const bob = controller(setup, {}, (_, browser) => pipe(t, exe, 'server', browser));
    t.after(bob.close);
    assert.equal((await bob.setup('chrome')).ok, true, 'relay binds its own Windows pipe');
    const ext = pipe(t, exe, 'client', 'chrome');
    const ready = Promise.withResolvers(), requests = [];
    ext.stdout.on('data', decoder((m) => {
      if (m.event === 'ready') return ready.resolve(m);
      requests.push(m);
      if (m.op === 'read') {
        const answer = frame({ id: m.id, ok: true, result: { text: '🌏\n'.repeat(65000) } });
        for (const part of [answer.subarray(0, 2), answer.subarray(2, 14), answer.subarray(14)]) ext.stdin.write(part);
      }
    }));
    ext.stdin.write(frame({ event: 'hello', version: 1, browser: 'chrome' }));
    assert.deepEqual(await ready.promise, { event: 'ready', version: 1 });
    const pending = bob.request('chrome', { op: 'tabs' });
    const lost = assert.rejects(pending, { code: 'offline' });
    const page = await bob.request('chrome', { op: 'read', origin: 'https://site.test', tabId: 1 });
    assert.equal(page.text, '🌏\n'.repeat(65000));
    assert.deepEqual(requests.map((m) => m.op), ['tabs', 'read']);
    assert.notEqual(requests[0].id, requests[1].id);
    const ended = once(ext, 'exit');
    ext.stdin.write(Buffer.from([1, 0, 8, 0])); // too large, even before a body arrives
    await Promise.all([ended, lost]);
    assert.deepEqual(bob.status().connected, []);
  });
});
