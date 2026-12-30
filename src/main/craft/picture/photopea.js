'use strict';
// Photopea, the free picture editor in the browser: opens it with an empty picture of a size, or with pictures from public
// web addresses, and with a few first steps done. Photopea takes such a wish as JSON behind the # of its address:
//
//   https://www.photopea.com#{"files":["https://…/a.png"],"script":"…"}      (photopea.com/api; the script runs once a file is open)
//
// What stands behind # is never sent to a server. The script is one fixed text for each step, in the Photoshop language that
// photopea.com/learn/scripts describes; what the steps say goes in as JSON, never as code.
//
// The user's own files: an address can only be some 2,000 letters long on Windows, far too short for a photo. So Bob never
// puts one in; the user (or Bob on the screen, after a yes) opens it in Photopea's own dialog with ctrl+o. By its privacy
// page (photopea.com/privacy.html) opened files never leave the device. That does not hold for a cloud storage that they
// connect, and its AI tools are not spoken of there.
const zlib = require('zlib');
const ops = require('./ops');
const { sizeOf } = require('./sizes');

const HOME = 'https://www.photopea.com';
const LONGEST = 2000; // letters; Windows refuses to open an address that is a little longer
const MOST = 4; // pictures

/** What is done with d, the open picture. L gives a length in pixels, a is what the step says. */
const DO = {
  resize: 'var w=L(a.width,d.width),h=L(a.height,d.height),k=a.long?a.long/Math.max(d.width,d.height):(a.percent||100)/100;if(w||h){w=w||d.width*h/d.height;h=h||d.height*w/d.width}else{w=d.width*k;h=d.height*k}d.resizeImage(Math.round(w),Math.round(h))',
  crop: 'var W=d.width,H=d.height,r=a.ratio,w=L(a.width,W)||W,h=L(a.height,H)||H;if(r){w=Math.min(W,H*r[0]/r[1]);h=w*r[1]/r[0]}var x=a.x?L(a.x,W):(W-w)/2,y=a.y?L(a.y,H):(H-h)/2;d.crop([Math.round(x),Math.round(y),Math.round(x+w),Math.round(y+h)])',
  canvas: 'd.resizeCanvas(Math.round(L(a.width,d.width)),Math.round(L(a.height,d.height)),AnchorPosition.MIDDLECENTER)',
  rotate: 'd.rotateCanvas(+a.angle)',
  flip: 'd.flipCanvas(a.way=="vertical"?Direction.VERTICAL:Direction.HORIZONTAL)',
  text: 'var l=d.artLayers.add();l.kind=LayerKind.TEXT;var t=l.textItem,s=a.size||Math.round(d.height*.08),p=a.at||"center",c=new SolidColor();t.contents=a.text;t.size=s;c.rgb.hexValue=(a.color||"#000000").slice(1);t.color=c;t.justification=Justification.CENTER;t.position=[a.x?L(a.x,d.width):d.width/2,a.y?L(a.y,d.height):p=="top"?s*1.6:p=="bottom"?d.height-s:d.height/2+s*.35];if(a.layer)l.name=a.layer',
};
const TAKES = { resize: ['width', 'height', 'long', 'percent'], crop: ['ratio', 'width', 'height', 'x', 'y'], canvas: ['width', 'height'], rotate: ['angle'], flip: ['way'], text: ['text', 'size', 'color', 'at', 'x', 'y', 'layer'] };

/** Steps of ./ops.js as a script. */
function script(steps) {
  if (!steps.length) return '';
  for (const { op, args } of steps) {
    if (!Object.hasOwn(DO, op)) throw new Error(`“${op}” can’t be given to Photopea beforehand; only ${Object.keys(DO).join(', ')}. The rest is done in its window`);
    const extra = Object.keys(args).find((k) => !TAKES[op].includes(k)) || (op === 'text' && args.at && !['center', 'top', 'bottom'].includes(args.at) && 'at');
    if (extra) throw new Error(`${op} takes ${TAKES[op].join(', ')} for Photopea${extra === 'at' ? '; at is center, top or bottom' : `, not ${extra}`}`);
  }
  const used = [...new Set(steps.map((s) => s.op))];
  return `var S=${JSON.stringify(steps.map((s) => [s.op, s.args]))},d=app.activeDocument,L=function(v,n){return v?v.part?v.part*n:v.px:0},F={${used.map((op) => `${op}:function(a){${DO[op]}}`).join(',')}};for(var i=0;i<S.length;i++)F[S[i][0]](S[i][1])`;
}

const chunk = (type, body) => { const b = Buffer.concat([Buffer.from(type, 'latin1'), body]), out = Buffer.alloc(8); out.writeUInt32BE(body.length); out.writeUInt32BE(zlib.crc32(b) >>> 0, 4); return Buffer.concat([out.subarray(0, 4), b, out.subarray(4)]); };
/** An empty picture of one colour, a few hundred letters small even when it is large: one bit for each point. */
function empty(w, h, color = '#ffffff') {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 1; head[9] = 3;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(color.slice(1), 'hex')), chunk('IDAT', zlib.deflateSync(Buffer.alloc((Math.ceil(w / 8) + 1) * h), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** A picture on the open internet, or an error that says why not. */
function open(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error(`“${String(url).slice(0, 60)}” is no web address`); }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.') || /^[\d.]+$|^\[|\.(?:local|internal|lan|home|test|localhost)$/i.test(u.hostname)) throw new Error('Photopea can only fetch pictures from a public https address');
  if (/[?&#](?:[\w-]*(?:token|sig|signature|key|auth|password|secret))=/i.test(u.href)) throw new Error('that address has a private key in it, so I don’t pass it on');
  return u.href;
}

/**
 * The address that opens Photopea. @param o { size: [w, h] or a name such as "instagram", color, files: [https], steps: from ops.read }
 * Without a size and files it is Photopea alone.
 */
function address({ size = null, color, files = [], steps = [] } = {}) {
  if (files.length > MOST) throw new Error(`at most ${MOST} pictures at once`);
  const it = Array.isArray(size) ? { w: size[0], h: size[1] } : size ? sizeOf(size) : null;
  if (size && !it) throw new Error(`I don’t know the size “${size}”`);
  if (it && (it.w > 12000 || it.h > 12000)) throw new Error('that is too large for Photopea');
  const all = [...(it ? [empty(Math.round(it.w), Math.round(it.h), color)] : []), ...files.map(open)];
  if (!all.length) { if (steps.length) throw new Error('steps need a size or a picture first'); return HOME; }
  const code = script(steps), url = `${HOME}#${encodeURI(JSON.stringify({ files: all, ...(code ? { script: code } : {}) })).replace(/#/g, '%23')}`;
  if (url.length > LONGEST) throw new Error('that is too much for one address; open the picture with fewer steps and do the rest in the window');
  return url;
}

/** "new size=1080x1350 color=#fff" or "open https://…", then steps, each in a line of its own. */
function read(source) {
  const lines = String(source).split(/\r?\n/).map((l) => l.trim()).filter(Boolean), files = [];
  let size = null, color, first = /^new\b\s*(.*)$/i.exec(lines[0] || '');
  if (first) {
    lines.shift();
    const named = /^(?:size=)?"?([a-z][a-z0-9 -]*?)"?$/i.exec(first[1]);
    if (named) size = named[1];
    else ({ size, color } = ops.readLine(`new ${first[1].replace(/^(?=\d+\s*[x×])/, 'size=')}`).args);
  }
  while ((first = /^open\s+"?(\S+?)"?$/i.exec(lines[0] || ''))) { files.push(first[1]); lines.shift(); }
  const { steps, wrong } = lines.length ? ops.read(lines.join('\n')) : { steps: [], wrong: [] };
  if (wrong.length) throw new Error(wrong[0].replace(/^line \d+: /, ''));
  return { size, color, files, steps };
}

module.exports = { HOME, home: () => HOME, LONGEST, address, read, script, empty };
