'use strict';
// No real desktop or process reads.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { sample, answer } = require('../src/main/pc/footprint');
const metrics = [1,2,3,4,1].map(pid => ({ pid, type:'Tab', memory:{privateBytes:pid*1024} }));
test('memory is read at the question, with each process counted once and three ranked charges', () => {
  let skill, multiple = 1;
  require('../src/main/parts/footprint')({
    talk:{use(s){skill=s;}}, app:{getAppMetrics:()=>metrics.map(m=>({...m,pid:-m.pid,memory:{privateBytes:m.memory.privateBytes*multiple}}))},
    electron:{BrowserWindow:{getAllWindows:()=>[]}},
  });
  const report = sample(metrics,new Map([[3,'Home'],[4,'the bar']]),p=>p*1e6);
  assert.equal(report.bytes,1e7);
  assert.equal(report.largest.length,3);
  assert.match(answer(report),/10 MB.*the bar \(4 MB\).*Home \(3 MB\)/);
  const asked = skill.match('How much memory are you using?');
  assert.match(asked.run().answer,/10 MB.*committed/);
  multiple = 2;
  assert.match(asked.run().answer,/21 MB/);
  assert.equal(skill.match('How much memory is my PC using?'),undefined);
  assert.equal(skill.match('What is in your memory?'),undefined);
});
test('a missing resident reading falls back for the whole sum, never just one row',()=>{
  assert.equal(sample(metrics,new Map(),pid=>pid===3?null:1e9).bytes,10485760);
  assert.equal(sample([],new Map()),null);
});
