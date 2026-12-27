'use strict';
// Ten navigation tasks on five invented specialist profiles. This is an
// executable simulation, not evidence of real-world app speed or model quality.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { build, best, detail, route } = require('../src/main/programs/guide');
const profiles = [
  ['Wavebench','Audio',['Spectrum','Ctrl+F'],['Normalize','']],
  ['Vectorloom','Geometry',['Measure distance','Ctrl+M'],['Snap to grid','Ctrl+G']],
  ['Starplotter','Plot',['Histogram',''],['Fit selection','F8']],
  ['Chromalab','Image',['Rotate left','Ctrl+L'],['Resize','']],
  ['Meshcraft','Model',['Fit all','F6'],['Object properties','Ctrl+P']],
];
const row = (name,keys) => ({ type:50011,parent:50009,name,keys,enabled:true,visible:true,password:false });
function profile([exe,scope,first,second]) {
  const sections = [
    ['File',[['New'],['Open'],['Print preview']]],
    ['Edit',[['Undo'],['Redo'],['Copy']]],
    [scope,[first,['Properties'],['Settings']]],
    ['View',[['Zoom in'],['Zoom out'],['Preview']]],
    ['Tools',[second,['Preferences'],['Options']]],
  ];
  const pages = sections.map(([name,items]) => ({ window:'Main window',via:[name],items:items.map(([n,k]) => row(n,k)) }));
  const guide = build({ key:exe,exe,version:'1.0.0' },pages);
  return { pages,guide,goals:[first[0],second[0]] };
}
const BUDGET = 8; // identical navigation action limit for both strategies
function run(app,goal,warm) {
  const { guide,pages } = app;
  let steps = 0, bytes = 0;
  const take = () => steps < BUDGET && !!++steps;
  function cold() {
    // Read the actual simulated screen after each menu reveal. Opening
    // another menu requires dismissing the previous one.
    for (const page of pages) {
      if (!take()) return false;
      bytes += Buffer.byteLength(page.items.map((r) => r.name).join(' | '));
      if (page.items.some((r) => r.name === goal)) return take();
      if (!take()) return false;
    }
    return false;
  }
  function learned() {
    const [hit] = best(guide,goal), note = detail(guide,goal);
    bytes = Buffer.byteLength(note);
    if (!hit || !note.includes(route(hit))) return false;
    if (hit.keys) {
      const keys = pages.flatMap((p) => p.items).filter((r) => r.keys === hit.keys);
      return take() && keys.length === 1 && keys[0].name === goal;
    }
    const page = pages.find((p) => p.via[0] === hit.via[0]);
    return take() && !!page?.items.some((r) => r.name === goal && r.name === hit.name) && take();
  }
  const ok = warm ? learned() : cold();
  return { steps,ok,bytes,usd:0 };
}
function measure(app,goal,warm) {
  const times = [];
  let result;
  for (let trial = 0; trial < 31; trial++) {
    const t = performance.now();
    result = run(app,goal,warm);
    times.push(performance.now()-t);
  }
  return { ...result,localMs:times.sort((a,b) => a-b)[15] };
}
function benchmark() {
  const cases = profiles.map(profile).flatMap((app) => app.goals.map((goal) => ({
    program:app.guide.exe,goal,before:measure(app,goal,false),after:measure(app,goal,true),
  })));
  function total(phase) {
    const sum = (key) => cases.reduce((a,c) => a + Number(c[phase][key]),0);
    return { successes:sum('ok'),jobs:cases.length,steps:sum('steps'),localMs:+sum('localMs').toFixed(3),
      simulatedMs:sum('steps')*150,usd:sum('usd'),contextBytes:sum('bytes') };
  }
  return { cases,before:total('before'),after:total('after') };
}
test('Ten synthetic jobs across five specialist programs · inspect menus vs use guide', (t) => {
  const { cases,before,after } = benchmark();
  assert.equal(new Set(cases.map((c) => c.program)).size,5);
  assert.equal(cases.length,10);
  assert.equal(after.successes,10);
  assert.ok(after.steps < before.steps);
  assert.equal(before.usd + after.usd,0);
  t.diagnostic('Invented profiles. Cold linear menu search, warm lookup after setup. Eight actions maximum. Local time is the sum of per-job medians (31 trials). Simulated time assumes 150 ms per UI action. No API calls or model spend. Context size is bytes, not billed tokens.');
  t.diagnostic(JSON.stringify({before,after}));
  if (process.env.BOB_PROGRAM_DETAIL) for (const c of cases) t.diagnostic(JSON.stringify(c));
});
module.exports = { benchmark };
