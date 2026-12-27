// Assemble two unpacked WebExtensions from our local sources, without a package
// manager, transpiler or network access. The public key fixes the unpacked ID.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const key = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEApS5i9QOq0VGyInuv1XD4Gj5jvvXYDdti/qR6GtQpT7/ippRiGxSTU4lIPoT6h2Gbk02n6jE5CC3hDosblcmXq0Z4btbc9DvEe63z5A+vai5M597NKgpG1ZiILoV3g9LyGD6/Ka9qHXmp/Ls/blZmt8uY2Gu00RlHEGia04sK2jOZo5VylckSoVWZVvij1Oq4ypab/DFCtWxIXwboENJa0VjC5uo9bW4DDPpaonppja45KrwzivtKzH/K2jfvpHHZkkVmcbplkIbKhJE2TcnDrXLvCbbG895JLUSuS5aRASEE8UjR1o1klZvpDPqTNOdxuhZvfNR29bZqNowvA/DX7wIDAQAB';

function manifest(target) {
  if (!['chromium', 'firefox'].includes(target)) throw new Error('Unknown extension target.');
  const common = {
    manifest_version: 3,
    name: 'Bob for Browser',
    version: '6.3.0',
    description: 'Let Bob on this PC work in the tabs you choose. Approve each site and stop from the blue frame.',
    incognito: 'not_allowed',
    permissions: ['nativeMessaging', 'tabs', 'storage', 'scripting'],
    optional_host_permissions: ['https://*/*'],
    action: { default_title: 'Bob for Browser', default_popup: 'access.html' },
    content_security_policy: {
      extension_pages: "default-src 'none'; script-src 'self'; style-src 'self'; object-src 'none'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  };
  if (target === 'firefox') return {
    ...common,
    background: { scripts: ['session.js', 'page.js', 'background.js'] },
    browser_specific_settings: {
      gecko: {
        id: 'bob-browser@skyplunge.com', strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
    },
  };
  return { ...common, minimum_chrome_version: '120', key, background: { service_worker: 'background.js' } };
}

function build(out = path.resolve('dist/browser-63')) {
  for (const target of ['chromium', 'firefox']) {
    const folder = path.join(out, target);
    fs.mkdirSync(folder, { recursive: true });
    for (const name of ['session.js', 'page.js', 'background.js', 'access.html', 'access.css', 'access.js', 'LICENSE']) {
      fs.copyFileSync(path.join(__dirname, name), path.join(folder, name));
    }
    fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest(target), null, 2) + '\n');
  }
}

if (require.main === module) build();
module.exports = { build, manifest };
