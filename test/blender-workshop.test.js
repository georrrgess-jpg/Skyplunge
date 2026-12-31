'use strict';
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { tool, wish } = require('./programs/blender-rig');
const { models } = require('../src/main/craft/blender/workshop');
const { read } = require('../src/main/craft/source');

test('simple assemblies have complete guarded drafts, added constraints stay with the designer', () => {
  for (const [phrase, model] of models) {
    const request = 'make a 3D model of a blue ' + phrase + ' in Blender';
    assert.ok(tool.wants(request), request);
    const { source } = read(tool.starter(request));
    assert.ok(source.includes('bob.' + model + '(color="#235eb2")'), request);
    assert.deepEqual(tool.check(source), []);
  }
  for (const phrase of ['add a telescope to my scene', 'change the camera', 'make a grand piano and a stool', 'make a submarine for 3D printing', 'make a birdhouse from mine.blend', 'make a submarine with a red sail', 'make a submarine in Blender then export as GLB'])
    assert.equal(tool.starter(phrase), '');
});

test('a new assembly reaches a scene and a render without asking for a source', { skip: !process.env.BOB_BLENDER_EXE }, async () => {
  const dir = fs.mkdtempSync(path.join(home, 'workshop-'));
  const result = await wish({ file: process.env.BOB_BLENDER_EXE, request: 'make a teal film camera in Blender', dir, replies: [] });
  assert.equal(result.asked.length, 0);
  for (const ext of ['.blend','.png']) assert.ok(result.files.some(f => f.path.endsWith(ext) && fs.statSync(f.path).size > 1000));
  assert.ok(result.facts.all.objects >= 20);
});