'use strict';
// What browser-host/Relay.cs does on Windows, for the tests that run a real browser anywhere else: one process that Bob
// starts and one that the browser starts, joined by a local socket instead of a pipe that Windows checks. It passes
// whole messages on and nothing else, and ends when either end does. Who may start it is for Relay.cs, see its own test.
const net = require('node:net');
const fs = require('node:fs');
const { frame, decoder } = require('../src/main/browser-link/host-wire');

module.exports = (folder, args) => {
  const listens = args[0] === '--listen', at = (browser) => `${folder}/${browser}.sock`, out = (m) => process.stdout.write(frame(m));
  const gone = () => process.exit(0);
  const join = (socket) => {
    // Bytes would do. Whole messages show that nothing but messages goes through.
    for (const [from, to] of [[process.stdin, socket], [socket, process.stdout]]) {
      const read = decoder((m) => to.write(frame(m)));
      from.on('data', (b) => { try { read(b); } catch { gone(); } }).on('end', gone).on('error', gone);
    }
    socket.on('close', gone);
  };
  if (listens) {
    fs.rmSync(at(args[1]), { force: true });
    const server = net.createServer((socket) => {
      server.close();
      out({ event: 'attached' });
      join(socket);
    }).listen(at(args[1]), () => out({ event: 'waiting' }));
    process.stdin.once('end', gone).resume(); // Bob is gone. He says nothing before somebody has joined
  } else {
    if (args[0] !== 'chrome-extension://jijickbbihkinhfaedbphfjhelpidnhi/') process.exit(1);
    // Bob puts up a new listener when the last one was used, so there is a moment in which nobody is there. Relay.cs waits as long.
    const end = Date.now() + 1800;
    const reach = () => {
      const socket = net.connect(at('chrome'), () => { socket.removeAllListeners('error'); socket.on('error', gone); join(socket); })
        .on('error', () => (Date.now() < end ? setTimeout(reach, 60) : process.exit(1)));
    };
    reach();
  }
};
