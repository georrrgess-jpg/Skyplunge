'use strict';
// Dockerfiles, line by line. What is only advice begins with "Better:", so that nobody takes it for a mistake.
const { at, near, filesOf, tidy, there } = require('./common');

const KNOWN = 'FROM ARG RUN CMD LABEL EXPOSE ENV ADD COPY ENTRYPOINT VOLUME USER WORKDIR ONBUILD STOPSIGNAL HEALTHCHECK SHELL MAINTAINER'.split(' ');

/** @returns [{ word, rest, line, lines }] with continued lines put together */
function read(text) {
  const lines = String(text).split(/\r?\n/), out = [], problems = [];
  let esc = '\\';
  for (let i = 0; i < lines.length; i++) {
    const d = /^#\s*escape\s*=\s*(.)/i.exec(lines[i]);
    if (d && !out.length) esc = d[1];
    if (!lines[i].trim() || /^\s*#/.test(lines[i])) continue;
    const from = i;
    let s = lines[i];
    while (s.trimEnd().endsWith(esc)) {
      if (/\s$/.test(s) && i + 1 < lines.length) s = s.trimEnd(); // docker forgives a space after the sign
      s = s.slice(0, -1);
      let k = i + 1;
      while (k < lines.length && (/^\s*#/.test(lines[k]) || !lines[k].trim())) k++;
      if (k >= lines.length) { problems.push(at(i + 1, `The line ends with ${esc}, but nothing follows.`)); i = k; break; }
      const w = /^([A-Z]+)\s+\S/.exec(lines[k])?.[1];
      if (KNOWN.includes(w) && !lines[k].startsWith(' ')) { problems.push(at(i + 1, `The ${esc} at the end draws “${lines[k].trim().slice(0, 30)}” into this command. Take it out.`)); i = k - 1; break; }
      s += ` ${lines[k]}`;
      i = k;
    }
    const m = /^\s*(\S+)\s*([^]*)$/.exec(s), docs = [...m[2].matchAll(/<<-?\s*(["']?)(\w+)\1/g)].map((x) => x[2]);
    if (/^(RUN|COPY|ADD)$/i.test(m[1])) for (const word of docs) {
      let k = i + 1;
      while (k < lines.length && lines[k].trim() !== word) k++;
      if (k >= lines.length) problems.push(at(from + 1, `The text that begins with <<${word} never ends. Write ${word} alone in a line.`));
      else { s += `\n${lines.slice(i + 1, k).join('\n')}`; i = k; }
    }
    out.push({ word: m[1].toUpperCase(), raw: m[1], rest: s.replace(/^\s*\S+\s*/, '').trim(), line: from + 1 });
  }
  return { list: out, problems };
}

function check(text, { files = null } = {}) {
  const { list, problems } = read(text), out = [...problems], all = filesOf(files), tell = (x, what) => out.push(at(x.line, what));
  if (!list.length) return [at(1, 'There is no FROM.')];
  const stages = [], args = new Set();
  let cmds = [], entries = [], user = null, last = null;
  const first = list.find((x) => x.word !== 'ARG');
  if (first && first.word !== 'FROM' && KNOWN.includes(first.word)) tell(first, `${first.word} stands before FROM. The first instruction has to be FROM (only ARG may come before it).`);
  const json = (x) => {
    if (x.rest[0] !== '[') return;
    try { const a = JSON.parse(x.rest); if (!Array.isArray(a) || !a.every((s) => typeof s === 'string')) throw new Error(); } catch { if (/^\[\s*(["'\w-]|\])/.test(x.rest) && !/^\[ /.test(x.rest) && !/^\[\[/.test(x.rest)) tell(x, `${x.word} [ … ] has to be JSON: double quotes around each part, and commas between them.`); }
  };
  for (const x of list) {
    if (!KNOWN.includes(x.word)) { const m = near(x.word, KNOWN); tell(x, `There is no instruction “${x.raw}”.${m ? ` Write ${m}.` : ' If it belongs to the line above, that one needs a \\ at its end.'}`); continue; }
    if (!x.rest) { tell(x, `${x.word} says nothing.`); continue; }
    if (x.word === 'FROM') {
      for (const l of [cmds, entries]) if (l.length > 1) tell(l[0], `Only the last ${l[0].word} counts; this one does nothing. Take it out.`);
      cmds = []; entries = []; user = null; last = x;
      const m = /^((?:--platform=\S+\s+)?)(\S+)(?:\s+as\s+(\S+))?\s*$/i.exec(x.rest);
      if (!m) { tell(x, 'Write it as FROM image:version, or FROM image:version AS name.'); stages.push(''); continue; }
      const before = stages.includes(m[2].toLowerCase()), image = m[2];
      if (!before && !image.includes('$') && image !== 'scratch') { if (/:latest$/.test(image)) tell(x, `Better: name a version instead of ${image}, or the image is another one next month.`); else if (!/[:@]/.test(image.split('/').at(-1))) tell(x, `Better: name a version, as in ${image}:1.2, or the image is another one next month.`); }
      stages.push((m[3] || '').toLowerCase());
    } else if (x.word === 'ARG') args.add(x.rest.split('=')[0]);
    else if (x.word === 'COPY' || x.word === 'ADD') {
      const from = /--from=(\S+)/.exec(x.rest)?.[1], bare = x.rest.replace(/^(--\S+\s+)+/, '');
      if (from && !from.includes('$')) {
        const known = stages.slice(0, -1), n = /^\d+$/.test(from);
        if (n ? Number(from) >= known.length : !known.includes(from.toLowerCase()) && !/[/:.]/.test(from)) { const m = near(from.toLowerCase(), known.filter(Boolean)); if (n || m || known.some(Boolean) || !/^(alpine|busybox|nginx|node|golang|python|composer|debian|ubuntu)$/.test(from)) tell(x, `There is no stage “${from}” above.${m ? ` Did you mean ${m}?` : ' Name it with FROM … AS '.concat(from, '.')}`); }
      }
      if (bare[0] === '[') json({ ...x, rest: bare });
      else if (!bare.includes('<<')) {
        const parts = bare.split(/\s+/).filter(Boolean);
        if (parts.length < 2) tell(x, `${x.word} needs a source and a target: ${x.word} ${parts[0]} .`);
        else {
          if (parts.length > 2 && !/(\/|^\.{1,2}|\$\{?\w+\}?)$/.test(parts.at(-1))) tell(x, `With several files the target has to be a folder and end with /: ${parts.at(-1)}/.`);
          if (!from) for (const s of parts.slice(0, -1)) {
            if (/^\.\.(\/|$)/.test(s)) tell(x, `${s} lies outside of the folder that is built, so docker does not see it.`);
            else if (all && !/[*?$[]|^https?:|^git@/.test(s) && tidy(s) && !there(all, tidy(s)) && !/lock/.test(s)) tell(x, `${s} is not there. Write that file too, or take it out.`);
          }
        }
      }
    } else if (x.word === 'CMD') { cmds.push(x); json(x); } else if (x.word === 'ENTRYPOINT') { entries.push(x); json(x); } else if (x.word === 'RUN') {
      if (x.rest[0] === '[') json(x);
      if (/\bapt(-get)?\s+(?:-\S+\s+)*install\b/.test(x.rest)) {
        if (!/\bapt(-get)?\s+(?:-\S+\s+)*update\b/.test(x.rest)) tell(x, 'apt-get install needs a fresh list in the same line: RUN apt-get update && apt-get install -y …');
        if (!/\s(-[a-z]*y[a-z]*|--yes|--assume-yes|-qq+)(?=\s|$)/.test(x.rest)) tell(x, 'apt-get install would ask and wait for ever. Write apt-get install -y …');
      }
      if (/^cd\s+\S+\s*$/.test(x.rest)) tell(x, 'cd only lasts for its own line. Use WORKDIR.');
    } else if (x.word === 'EXPOSE') { for (const p of x.rest.split(/\s+/)) if (!/^(\d+(-\d+)?(\/(tcp|udp|sctp))?|.*\$.*)$/i.test(p)) tell(x, `“${p}” is no port. EXPOSE takes only the port in the container, as in EXPOSE 80.`); } else if (x.word === 'USER') user = x;
    else if (x.word === 'MAINTAINER') tell(x, 'Better: LABEL maintainer="…"; MAINTAINER is no longer used.');
    else if (x.word === 'ENV' && !/=/.test(x.rest) && !/^\S+\s+\S/.test(x.rest)) tell(x, 'ENV needs a value: ENV NAME=value.');
    else if (x.word === 'HEALTHCHECK' && !/^NONE$|\bCMD\b/i.test(x.rest)) tell(x, 'HEALTHCHECK needs CMD and what is to be run.');
  }
  for (const l of [cmds, entries]) if (l.length > 1) tell(l[0], `Only the last ${l[0].word} counts; this one does nothing. Take it out.`);
  if (last && !user && (cmds[0] || entries[0]) && !/nonroot|distroless|scratch/.test(last.rest)) tell(cmds.at(-1) || entries.at(-1), 'Better: add a USER line before this, or the program runs as root.');
  if (!stages.length && !out.length) out.push(at(1, 'There is no FROM.'));
  return out;
}
module.exports = { read, check };
