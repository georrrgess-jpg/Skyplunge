'use strict';
// How long jobs take on this PC, by their kind: only that, in seconds, and never what a job was about. From it comes how
// far one is and how long it may still take. As long as he has not seen enough of a kind he says nothing about it, and one
// that takes longer than usual is never shown as nearly done for ever: it stands still and has no time any more.

const KINDS = ['web', 'research', 'writing', 'files', 'office', 'windows', 'hands']; // nothing else is ever kept
const KEEP = 12; // of each kind so many, the latest
const ENOUGH = 3;
const LEAST = 800, MOST = 60 * 60e3; // what is over at once, or took an hour, tells nothing about the others
const TOP = 0.95; // the rest of the way is only there when it is over
const FILES = /\b(?:downloads|desktop|folders?|files?|zip|photos|pictures|screenshots|rename|sort|tidy|clean up|back ?up)\b/i, OFFICE = /\b(?:word|excel|(?:spread)?sheet|workbook|power ?point|slides?|outlook|document|budget)\b/i;
const LOOKS = /^(?:please )?(?:research|find|look|compare|check|investigate|search|what|who|when|where|which|how|why)\b/i;

/** The kind of a job, or '' when nothing is to be learned from it. */
function kindOf(job) {
  if (job.data?.files?.length && !job.spent?.usd) return ''; // written down here without anybody's help: that is over at once
  if (job.kind === 'web') return 'web';
  if (job.kind === 'think') return job.spent?.searches || LOOKS.test(job.text || '') ? 'research' : 'writing';
  if (job.kind === 'pc') return FILES.test(job.text || '') && !OFFICE.test(job.text) ? 'files' : OFFICE.test(job.text || '') ? 'office' : 'windows';
  return job.kind === 'hands' || !job.kind ? 'hands' : '';
}

class Pace {
  /** @param kept { web: [12, 9.5], … } seconds  @param save told when something was learned */
  constructor(kept = {}, save = () => {}) {
    this.save = save;
    this.kept = {};
    for (const k of KINDS) {
      const list = (Array.isArray(kept?.[k]) ? kept[k] : []).filter((n) => Number.isFinite(n) && n > 0 && n * 1000 <= MOST).slice(-KEEP);
      if (list.length) this.kept[k] = list;
    }
  }

  learn(kind, ms) {
    if (!KINDS.includes(kind) || !(ms >= LEAST && ms <= MOST)) return;
    this.kept[kind] = [...(this.kept[kind] || []), Math.round(ms / 100) / 10].slice(-KEEP);
    this.save();
  }

  forget() {
    this.kept = {};
    this.save();
  }

  /** @returns ms that one of this kind usually takes, or null as long as that is not known */
  usual(kind) {
    const list = this.kept[kind];
    if (!list || list.length < ENOUGH) return null;
    const sorted = [...list].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.6)] * 1000; // rather a little too long than too short
  }

  /** @returns 0 to 0.95, or null */
  far(kind, ms) {
    const usual = this.usual(kind);
    return usual ? Math.min(TOP, (ms / usual) * 0.9) : null;
  }

  /** @returns ms still to go, or null when nobody can say */
  left(kind, ms) {
    const usual = this.usual(kind);
    return usual && ms < usual ? usual - ms : null;
  }
}

/** "about 20 seconds", for a voice: nobody wants it to the second. */
function about(ms) {
  const s = ms / 1000;
  if (s < 8) return 'a few seconds';
  if (s < 55) return `about ${Math.ceil(s / 10) * 10} seconds`;
  const m = Math.round(s / 60);
  return m <= 1 ? 'about a minute' : `about ${m} minutes`;
}

module.exports = { Pace, kindOf, about, KINDS };
