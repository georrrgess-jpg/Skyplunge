'use strict';
// The model's part of a taught job, played by somebody who knows nothing of Bob: what he would send lies as a letter in a
// folder, with a picture of the pretend desk, and the answer that is put beside it goes through the real code. No key, no network.
//
//   node test/master-bench.js --set blind --letters FOLDER [--run xyzm] [--only NAME]     asks, and waits for the answers
//   node test/blind/master/next.js FOLDER [PART/PARTS]                                    hands the next letter to whoever answers
//
// Runs x, y and z are the three sentences of a demonstration (`asks` in ./demos.js), m is the job with his own ways shut, so
// that the model has to do it. What a letter says is the whole talk so far, so that anybody can answer it.
const fs = require('node:fs');
const path = require('node:path');

const HOURS = 3 * 3600e3;
const at = process.argv.indexOf('--answers'), KEPT = at > 0 ? JSON.parse(fs.readFileSync(process.argv[at + 1], 'utf8')) : null;
const LOOKS = { 50004: 'box', 50030: 'box', 50003: 'choice', 50000: 'button', 50002: 'tick', 50013: 'tick' };
const safe = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/** The desk as a picture: windows with their titles, and every control where it is. */
function draw(desk) {
  const [w, h] = [1920, 1080], out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Segoe UI, sans-serif" font-size="14"><rect width="${w}" height="${h}" fill="#46607c"/>`];
  const f = desk.front;
  if (f) out.push(`<rect x="${f.area.x}" y="${f.area.y}" width="${f.area.w}" height="${f.area.h}" fill="#fff" stroke="#222"/><rect x="${f.area.x}" y="${f.area.y}" width="${f.area.w}" height="26" fill="#dde3ea"/><text x="${f.area.x + 10}" y="${f.area.y + 18}" font-weight="600">${safe(f.app.title(f))}</text>`);
  for (const d of desk.things()) {
    const kind = LOOKS[d.type], text = kind === 'box' || kind === 'choice' ? (d.password ? '•••' : d.value ?? '') : d.name, { w: dw = 80, h: dh = 20 } = d, x = d.x - dw / 2, y = d.y - dh / 2; // the desk goes by the middle of things
    if (d.front) out.push(`<rect x="${x}" y="${y}" width="${dw}" height="${dh}" fill="#fffbe8"/>`);
    if (kind === 'button') out.push(`<rect x="${x}" y="${y}" width="${dw}" height="${dh}" rx="4" fill="${d.on ? '#0a62c4' : '#eceff3'}" stroke="#8a94a0"/>`);
    else if (kind === 'box' || kind === 'choice') out.push(`<rect x="${x}" y="${y}" width="${dw}" height="${dh}" fill="#fff" stroke="#56606b"/>`, kind === 'choice' ? `<text x="${x + dw - 18}" y="${y + 18}">▾</text>` : '');
    else if (kind === 'tick') out.push(`<rect x="${x}" y="${y + dh / 2 - 7}" width="14" height="14" fill="${d.on ? '#0a62c4' : '#fff'}" stroke="#222"/>`);
    String(text).split('\n').forEach((l, i) => out.push(`<text x="${x + (kind === 'tick' ? 20 : 6)}" y="${y + (dh > 60 ? 18 : dh / 2 + 5) + i * 18}" fill="${kind === 'button' && d.on ? '#fff' : '#111'}">${safe(l.slice(0, 140))}</text>`));
  }
  return `${out.join('')}</svg>`;
}

let chrome = null;
async function picture(desk, file) {
  chrome ||= require('../../access-checks').playwright().chromium.launch();
  const p = await (await chrome).newPage({ viewport: { width: 1920, height: 1080 } });
  await p.setContent(`<body style="margin:0">${draw(desk)}`);
  await p.screenshot({ path: file, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
  await p.close();
}

/** Puts the letters in the place of the network. @param name of the run, for the names of the files */
function post(b, dir, name) {
  const { socket } = b.agent, { create } = socket, talk = [];
  let n = 0;
  fs.mkdirSync(dir, { recursive: true });
  b.letters = [];
  socket.create = async (body, how) => {
    if (how.aside) return create.call(socket, body, how);
    if (!body.previous_response_id) talk.length = 0;
    const id = `${name.replace(/\W+/g, '-')}.${++n}`, at = path.join(dir, id), pics = [];
    const text = (c) => (typeof c === 'string' ? c : (c || []).map((x) => {
      if (x.type !== 'input_image') return x.text || '';
      pics.push(`${at}.png`);
      return `[picture of the screen: ${at}.png]`;
    }).join('\n'));
    for (const i of body.input) {
      if (i.role === 'developer') { const f = path.join(dir, 'brief.md'); if (!fs.existsSync(f)) fs.writeFileSync(f, text(i.content)); continue; }
      const t = text(i.content || i.output);
      if (t) talk.push({ who: i.type === 'custom_tool_call_output' ? 'result of your last `do`' : i.role || 'user', t });
    }
    if (KEPT) { // what was answered once, for the tests: no picture, and nobody to wait for
      const said = KEPT[id];
      if (!said) throw new Error('nobody answered');
      b.letters.push({ asked: talk.at(-1)?.t.slice(-1500), said });
      return answered(said, body, how);
    }
    if (pics.length) await picture(b.desk, pics.at(-1));
    fs.writeFileSync(`${at}.tmp`, talk.map((x) => `## ${x.who}\n\n${x.t}`).join('\n\n'));
    fs.renameSync(`${at}.tmp`, `${at}.ask.md`);
    const file = `${at}.answer.md`;
    for (const end = Date.now() + HOURS; !fs.existsSync(file); await new Promise((r) => { setTimeout(r, 150); })) {
      if (how.signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      if (Date.now() > end) throw new Error('nobody answered');
    }
    await new Promise((r) => { setTimeout(r, 120); });
    const said = fs.readFileSync(file, 'utf8').replace(/^\s*```\w*\n|\n```\s*$/g, '').trim();
    talk.push({ who: 'you wrote into `do`', t: said });
    b.letters.push({ asked: talk.at(-2)?.t.slice(-1500), said });
    return answered(said, body, how);
  };
  // Into the same path as the scripted answers.
  async function answered(said, body, how) {
    const script = b.script.shift;
    b.script.shift = () => ({ text: `${said}\n`, ms: 5 });
    try { return await create.call(socket, body, how); } finally { b.script.shift = script; }
  }
}

/** The values of a run by one of the sentences: everywhere the shown one stood, the new one stands. */
function valued(shown, values) {
  // In one go, as a new value may look like another of the old ones.
  const keys = Object.keys(values).sort((a, b) => b.length - a.length), re = new RegExp(keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'), into = (s) => String(s).replace(re, (k) => values[k]);
  return Object.fromEntries(Object.entries(shown).map(([k, v]) => [k, typeof v === 'string' ? into(v) : v]));
}

/** Shuts his own ways, so that each stage goes to the model with what he knows of it. */
function shut(b) {
  const { play } = b.part.master;
  play.besides = async () => ({ ok: false, why: 'I couldn’t get at the file.' });
  play.short = async () => false;
  play.shown = async function (stage, item, batch, n) { return this.toModel(stage, item, batch, 'the way he knows did not work here', 0, n); };
}

module.exports = { post, valued, shut };
