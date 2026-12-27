'use strict';
// Keep the site's origin and the scope of a read, never its path, title,
// form values or words. This is a separate, account-bound daily record.
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const { record } = require('../daily/common');
const { forget } = require('../safe-file');
const { dayKey } = require('../tasks/when');

const ownerOf = (ctx) => createHash('sha256').update(ctx.settings.key?.() || '').digest('hex');
function activity(ctx, now = () => new Date()) {
  const owner = ownerOf(ctx), file = path.join(ctx.app.getPath('userData'), 'site-activity-private.json');
  const db = record(ctx, 'site-activity');
  const today = () => dayKey(now());
  function store(all) {
    if (Object.keys(all).length) db.put(all);
    else db.list().forEach((v) => db.drop(v.id));
    forget(file);
  }
  function read() {
    if (owner !== ownerOf(ctx)) throw Error('The account changed. Open Browser link again.');
    const all = db.read(), day = today();
    const expired = Object.keys(all).filter((k) => all[k]?.day !== day);
    for (const k of expired) delete all[k];
    if (expired.length) store(all);
    return all;
  }
  function clear(id) {
    const all = read();
    if (id && id !== all[owner]?.id) return;
    delete all[owner];
    store(all);
  }
  const ledger = () => read()[owner];
  // Expire yesterday even on a day when the browser isn't used.
  read();
  return {
    add(browser, { origin, text, elements, tables }) {
      const all = read();
      const log = all[owner] ||= { id: randomUUID(), day: today(), sites: [] };
      const previous = log.sites.find((v) => v.origin === origin && v.browser === browser);
      log.at = now().getTime();
      log.sites = [{ browser, origin, at: log.at, reads: (previous?.reads || 0) + 1,
        characters: (previous?.characters || 0) + text.length,
        controls: (previous?.controls || 0) + elements.length,
        tables: (previous?.tables || 0) + tables.length },
      ...log.sites.filter((v) => v !== previous)].slice(0, 500);
      store(all);
    },
    sites: () => ledger()?.sites || [],
    list() {
      const log = ledger();
      return log ? [{ id: log.id, at: log.at, name: 'Browser activity today' }] : [];
    },
    clear,
  };
}
module.exports = { activity, ownerOf };
