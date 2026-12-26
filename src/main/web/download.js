'use strict';
// Chromium requires a destination synchronously. Give each approved transfer its
// own empty folder, then compare the finished file before it reaches Downloads.
const fs = require('fs');
const path = require('path');
const { publish, discard } = require('../save-once');

function safeName(name) {
  const leaf = path.win32.basename(name).replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]+/g, ' ').slice(-120).trim().replace(/[. ]+$/, '');
  return leaf.replace(/^(?:con|prn|aux|nul|com\d|lpt\d)(?= *(?:\.|$))/i, '_$&') || 'download';
}

class Downloads {
  constructor(browser) {
    this.browser = browser;
    this.pending = new Map();
  }

  receive(e, item, wc) {
    const url = item.getURL(), name = safeName(item.getFilename()), bytes = item.getTotalBytes();
    const tab = wc && this.browser.of(wc.id);
    const id = JSON.stringify([url, name, bytes]), current = this.pending.get(id);
    if (tab?.alive && this.browser.inspect?.({ url, source: tab.url, download: true })?.level === 2) {
      e.preventDefault();
      // A changed source can trigger a stop after the first prompt. Do not
      // allow an old approval or a late answer to replay the transfer.
      if (current?.tab === tab && !current.started) {
        clearTimeout(current.timer);
        this.pending.delete(id);
      }
      return tab.offered({ stopped: true });
    }
    if (current?.approved && tab && current.tab === tab && tab.alive) {
      current.approved = false;
      current.started = true;
      clearTimeout(current.timer);
      this.start(e, item, current);
      return;
    }
    e.preventDefault(); // no writes before approval, including duplicate clicks
    if (!tab?.alive) return;
    if (current) return tab.offered({ name, answer: current.answer });
    const job = { id, tab, name };
    this.pending.set(id, job);
    job.answer = this.offer(job, url, bytes);
    tab.offered({ name, answer: job.answer });
  }

  async offer(job, url, bytes) {
    const { tab, name, id } = job;
    const size = bytes > 0 ? `, ${bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`}` : '';
    const host = URL.canParse(url) ? new URL(url).host || 'the page' : 'the page';
    try {
      if (await this.browser.ask(`Save “${name.slice(0, 80)}”${size}, from ${host}, to your Downloads?`) && tab.alive && this.pending.get(id) === job) {
        job.approved = true;
        // A failed replay may never raise will-download. Never leave a standing approval.
        job.timer = setTimeout(() => this.pending.delete(id), 60000);
        job.timer.unref?.();
        tab.wc.downloadURL(url);
        return true;
      }
    } catch {
      clearTimeout(job.timer);
    }
    if (this.pending.get(id) === job) this.pending.delete(id);
    return false;
  }

  start(e, item, job) {
    const { browser } = this;
    let tmp;
    const done = async (how) => {
      let result = { ok: false };
      try {
        if (how === 'completed') {
          const dest = path.join(path.dirname(path.dirname(tmp)), job.name);
          result = { ok: true, ...await publish(dest, tmp, { download: true }) };
        } else if (tmp) {
          await fs.promises.unlink(`${tmp}.crdownload`).catch(() => {});
          await discard(tmp);
        }
      } catch {
        // Report the failure after dropping the pending entry, so a retry can work.
      } finally {
        this.pending.delete(job.id);
      }
      browser.onSaved(result);
    };
    try {
      const dir = browser.downloads();
      fs.mkdirSync(dir, { recursive: true });
      const stage = fs.mkdtempSync(path.join(dir, '.bob-'));
      tmp = path.join(stage, job.name);
      item.setSavePath(tmp);
      item.once('done', (_e, how) => done(how));
    } catch {
      e.preventDefault();
      void done('failed');
    }
  }
}

module.exports = { Downloads, safeName };
