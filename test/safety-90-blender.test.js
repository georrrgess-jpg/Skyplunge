'use strict';
// What a hostile source may not do by way of Blender: flood Bob with what it prints, or have him clear away what the user has
// changed in the window that he works in. Blender itself is not needed: what is asked of it is played by a few plain objects.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tool = require('../src/main/craft/tools/blender');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-safe-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const facts = { objects: 1, faces: 6, size: [1, 1, 1], unit: 1, frames: 1 };

test('a source that prints without end does not fill the talk with the model', async (t) => {
  const dir = folder(t), into = path.join(dir, 'v1');
  fs.mkdirSync(into);
  const run = async (file, args, { onLine }) => {
    for (let i = 0; i < 5000; i++) onLine(`@@note ${'x'.repeat(3000)}`, 'out');
    fs.writeFileSync(path.join(into, 'result.json'), JSON.stringify({ files: [], pictures: [], notes: ['one of its own'], facts }));
    return { code: 0, out: '', err: '' };
  };
  const made = await tool.make({ source: 'import bob', title: 'A', options: {}, dir: into, request: 'a box', finishes: true, program: { file: 'blender' }, run, step() {} });
  assert.ok(made.notes.join(' ').length < 50000, `${made.notes.join(' ').length} letters`);
  assert.equal(made.notes.at(-1), 'one of its own');
});

const PY = [process.env.BOB_TEST_PYTHON, 'python3', 'python'].find((f) => f && spawnSync(f, ['-c', 'print(1)'], { encoding: 'utf8', timeout: 20000 }).stdout?.trim() === '1');
// live.py as it is, with a scene of plain objects in place of Blender's.
const PLAY = `
import sys, types
from types import SimpleNamespace as N
kit, root = sys.argv[1], sys.argv[2]
class Points(list):
  def foreach_get(self, what, into):
    for i, x in enumerate(x for p in self for x in p.co): into[i] = x
def scene():
  mesh = N(vertices=Points([N(co=[0.0, 0.0, 0.0]), N(co=[1.0, 0.0, 0.0])]))
  paint = N(name='Red', node_tree=N(nodes=[N(inputs=[N(default_value=[1.0, 0.0, 0.0, 1.0]), N(default_value=0.5), N()])]))
  one = lambda name, kind, data: N(name=name, type=kind, data=data, matrix_world=[[1.0, 0.0]], modifiers=[], material_slots=[N(material=paint)] if kind == 'MESH' else [])
  return N(objects=[one('Box', 'MESH', mesh), one('Lamp', 'LIGHT', N(type='AREA', energy=10.0, color=[1.0, 1.0, 1.0])), one('Eye', 'CAMERA', N(type='PERSP', lens=50.0)), one('Rig', 'EMPTY', None)], materials=[paint], scenes=[1], filepath='')
bpy = types.ModuleType('bpy'); bpy.data = scene()
for name in ('runner', 'bob', 'bob.materials', 'bob.stage'): sys.modules[name] = types.ModuleType(name)
sys.modules['bob'].materials, sys.modules['bob'].stage = sys.modules['bob.materials'], sys.modules['bob.stage']
sys.modules['bpy'] = bpy
sys.argv = ['x', '--', root]
sys.path.insert(0, kit)
import live
def after(change):
  bpy.data = scene()
  live.S['mine'] = live.print_of()
  assert live.untouched()
  change(bpy.data)
  return live.untouched()
def point(d): d.objects[0].data.vertices[1].co[2] = 0.3
def colour(d): d.materials[0].node_tree.nodes[0].inputs[0].default_value[1] = 0.7
def value(d): d.materials[0].node_tree.nodes[0].inputs[1].default_value = 0.1
def lamp(d): d.objects[1].data.energy = 99.0
def eye(d): d.objects[2].data.lens = 35.0
def moved(d): d.objects[0].matrix_world[0][1] = 4.0
print(' '.join(f.__name__ for f in (point, colour, value, lamp, eye, moved) if after(f)) or 'all seen', after(lambda d: None))
`;
test('whatever the user changes in the live window is seen, so that nothing of it is cleared away', { skip: PY ? false : 'no Python here' }, (t) => {
  const root = folder(t);
  fs.mkdirSync(path.join(root, 'jobs'));
  fs.writeFileSync(path.join(root, 'word'), 'w');
  const r = spawnSync(PY, ['-B', '-c', PLAY, path.join(__dirname, '..', 'src', 'main', 'craft', 'blender'), root], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.stdout.trim(), 'all seen True', r.stderr.slice(-800));
});
