// Assemble two unpacked WebExtensions from our local sources, without a package
// manager, transpiler or network access. The public key fixes the unpacked ID.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { icons } = require('./icons');
const key = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEApS5i9QOq0VGyInuv1XD4Gj5jvvXYDdti/qR6GtQpT7/ippRiGxSTU4lIPoT6h2Gbk02n6jE5CC3hDosblcmXq0Z4btbc9DvEe63z5A+vai5M597NKgpG1ZiILoV3g9LyGD6/Ka9qHXmp/Ls/blZmt8uY2Gu00RlHEGia04sK2jOZo5VylckSoVWZVvij1Oq4ypab/DFCtWxIXwboENJa0VjC5uo9bW4DDPpaonppja45KrwzivtKzH/K2jfvpHHZkkVmcbplkIbKhJE2TcnDrXLvCbbG895JLUSuS5aRASEE8UjR1o1klZvpDPqTNOdxuhZvfNR29bZqNowvA/DX7wIDAQAB';

function manifest(target) {
  if (!['chromium', 'firefox'].includes(target)) throw new Error('Unknown extension target.');
  const common = {
    manifest_version: 3,
    name: 'Bob for Browser',
    version: '8.2.0',
    description: 'Let Bob on this PC work on the sites you choose. He asks before he sends, buys or deletes, and one press stops him.',
    incognito: 'not_allowed',
    permissions: ['nativeMessaging', 'tabs', 'storage', 'scripting', 'contextMenus'],
    optional_host_permissions: ['https://*/*'],
    icons: Object.fromEntries([16, 32, 48, 128].map((size) => [size, 'icon-' + size + '.png'])),
    action: {
      default_title: 'Bob for Browser', default_popup: 'access.html',
      default_icon: { 16: 'resting-16.png', 32: 'resting-32.png' }, // he wakes up once Bob on the PC answers
    },
    content_security_policy: {
      extension_pages: "default-src 'none'; script-src 'self'; style-src 'self'; object-src 'none'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  };
  if (target === 'firefox') return {
    ...common,
    background: { scripts: ['sites.js', 'session.js', 'page.js', 'video.js', 'marks.js', 'background.js'] },
    browser_specific_settings: {
      gecko: {
        id: 'bob-browser@skyplunge.com', strict_min_version: '140.0',
        // What he is asked about leaves the browser for Bob, and part of it may go on to OpenAI. See README.md.
        data_collection_permissions: { required: ['websiteContent', 'browsingActivity'] },
      },
    },
  };
  return { ...common, minimum_chrome_version: '120', key, background: { service_worker: 'background.js' } };
}

const FILES = ['sites.js', 'session.js', 'page.js', 'marks.js', 'background.js', 'access.html', 'access.css', 'access.js', 'bob.js', 'LICENSE'];

function build(out = path.resolve('dist/browser-63')) {
  // Beside this file in a copy that holds nothing but the extension.
  const picture = [path.join(__dirname, 'icon.png'), path.join(__dirname, '../assets/icon.png')].find((file) => fs.existsSync(file));
  const made = icons(fs.readFileSync(picture));
  // Bob's own browser uses the same words for videos, so they are kept where he lives.
  const video = [path.join(__dirname, 'video.js'), path.join(__dirname, '../src/main/video/in-page.js')].find((file) => fs.existsSync(file));
  for (const target of ['chromium', 'firefox']) {
    const folder = path.join(out, target);
    fs.mkdirSync(folder, { recursive: true });
    for (const name of FILES) fs.copyFileSync(path.join(__dirname, name), path.join(folder, name));
    fs.copyFileSync(video, path.join(folder, 'video.js'));
    for (const [name, bytes] of Object.entries(made)) fs.writeFileSync(path.join(folder, name), bytes);
    fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest(target), null, 2) + '\n');
  }
}

if (require.main === module) build();
module.exports = { build, manifest };
