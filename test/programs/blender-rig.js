'use strict';
// Runs Bob's Blender tool with a real Blender: the program itself, or a Python with the bpy module that is dressed up as one.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Craft } = require('../../src/main/craft');
const { make } = require('../../src/main/craft/maker');
const tool = require('../../src/main/craft/tools/blender');
const critic = require('../../src/main/critic');

const SOURCES = path.join(__dirname, 'blender');
const source = (name) => fs.readFileSync(path.join(SOURCES, `${name}.py`), 'utf8');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bob-blender-test-'));

/** A command that takes Blender's arguments and gives the script to a Python with bpy. Only for tests, and not on Windows. */
function dressed(python, dir) {
  const file = path.join(dir, 'blender');
  fs.writeFileSync(file, `#!/bin/bash\nwhile [ $# -gt 0 ]; do if [ "$1" = "--python" ]; then s="$2"; shift 2; exec "${python}" "$s" "$@"; fi; shift; done\n`, { mode: 0o755 });
  return file;
}

/** The whole way of one wish, with replies that are written down instead of a model. */
async function wish({ file, request, replies, rounds = 0, project = null, dir = temp(), given = [] }) {
  const craft = new Craft({ tools: new Map([['blender', tool]]) }), asked = given, steps = [];
  const made = await make({ tool, request, dir, rounds, critic, craft, project, program: { file }, step: (s) => steps.push(s), think: async (input) => { asked.push(input); return replies.shift() || 'done It is ready.'; } });
  return { ...made, asked, steps, dir };
}

/** The runner alone, for what the tool never does so small. */
async function direct(file, job, dir = temp()) {
  const { run } = require('../../src/main/craft/run'), kit = await tool.kitTo(dir), at = path.join(dir, 'job.json');
  fs.writeFileSync(at, JSON.stringify({ out: dir, name: 'it', size: [320, 240], film_size: [160, 120], samples: 4, seconds: 60, ...job }));
  const r = await run(file, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', path.join(kit, 'runner.py'), '--', at], { ms: 5 * 60e3 }).catch((e) => ({ code: e.message, out: e.out, err: e.err }));
  const answer = path.join(dir, 'result.json');
  return { dir, ...(fs.existsSync(answer) ? JSON.parse(fs.readFileSync(answer, 'utf8')) : { crashed: `${r.code} ${(r.out + r.err).slice(-1200)}` }) };
}

module.exports = { source, temp, dressed, wish, direct, tool, SOURCES };
