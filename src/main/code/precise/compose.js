'use strict';
// Compose files: services that name each other, ports, and volumes that have to be declared.
const { at, near, filesOf, there } = require('./common');
const yaml = require('./yaml');
const { loops } = require('./ci');

const TOP = 'name version services networks volumes configs secrets include models'.split(' ');
const SERVICE = 'annotations attach build blkio_config cap_add cap_drop cgroup cgroup_parent command configs container_name cpu_count cpu_percent cpu_period cpu_quota cpu_rt_period cpu_rt_runtime cpu_shares cpus cpuset credential_spec depends_on deploy develop device_cgroup_rules devices dns dns_opt dns_search domainname driver_opts entrypoint env_file environment expose extends external_links extra_hosts gpus group_add healthcheck hostname image init ipc isolation label_file labels links logging mac_address mem_limit mem_reservation mem_swappiness memswap_limit models network_mode networks oom_kill_disable oom_score_adj pid pids_limit platform ports post_start pre_stop privileged profiles provider pull_policy read_only restart runtime scale secrets security_opt shm_size stdin_open stop_grace_period stop_signal storage_opt sysctls tmpfs tty ulimits use_api_socket user userns_mode uts volumes volumes_from working_dir'.split(' ');
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const many = (x) => (Array.isArray(x) ? x : x === null || x === undefined ? [] : [x]);
const PORT = /^(?:(?:(\[[\da-f:]+\]|[\d.]+):)?(\d+(?:-\d+)?)?:)?(\d+(?:-\d+)?)(?:\/(tcp|udp|sctp))?$/i;

function check(text, { name = '', files = null } = {}) {
  const read = yaml.read(text), out = [...read.problems], doc = read.docs[0], all = filesOf(files);
  if (read.unsure || read.broken) return out;
  const tell = (o, k, what) => out.push(at(read.where.get(o)?.[k] || 1, what));
  if (!obj(doc) || (!obj(doc.services) && !doc.include)) return [...out, at(1, 'There are no services. Write “services:” and below it each one with its image.')];
  for (const k of Object.keys(doc)) if (!TOP.includes(k) && !k.startsWith('x-')) { const m = near(k, TOP); tell(doc, k, `“${k}” is not known at the top of a compose file.${m ? ` Write ${m}.` : ' A service belongs below “services:”.'}`); }
  if (Object.hasOwn(doc, 'version')) tell(doc, 'version', '“version” is no longer used and only brings a warning. Take the line out.');
  const services = obj(doc.services) ? doc.services : {}, open = !!doc.include, ports = new Map(), needs = new Map(), names = new Map();
  // An override file only adds to services that are defined in another one.
  const part = /override|\.(dev|prod|test|ci|local|staging)\./i.test(name);
  for (const [id, s] of Object.entries(services)) {
    if (!obj(s)) { tell(services, id, `The service “${id}” is empty. Give it an image or a build.`); continue; }
    for (const k of Object.keys(s)) if (!SERVICE.includes(k) && !k.startsWith('x-')) { const m = near(k, SERVICE); tell(s, k, `“${k}” is not known in a service.${m ? ` Write ${m}.` : ''}`); }
    if (!s.image && !s.build && !s.extends && !s.provider && !part) tell(services, id, `“${id}” has neither an image nor a build.`);
    if (s.container_name) { if (names.has(s.container_name)) tell(s, 'container_name', `Two containers are called “${s.container_name}”.`); names.set(s.container_name, id); }
    many(s.ports).forEach((p, i) => {
      const where = Array.isArray(s.ports) ? s.ports : s, k = Array.isArray(s.ports) ? i : 'ports', t = obj(p) ? (p.target ? `${p.published ? `${p.published}:` : ''}${p.target}` : '') : String(p);
      if (/\$/.test(t)) return;
      const m = PORT.exec(t);
      if (!m) { tell(where, k, `“${t}” is no port. Write "8080:80", the PC first and the container after it.`); return; }
      for (const n of `${m[2] || ''}-${m[3]}`.split('-').filter(Boolean)) if (Number(n) < 1 || Number(n) > 65535) tell(where, k, `${n} is no port. They go from 1 to 65535.`);
      if (m[2]) { const key = `${m[1] || ''}:${m[2]}/${m[4] || 'tcp'}`; if (ports.has(key) && !s.profiles && !services[ports.get(key)]?.profiles) tell(where, k, `Port ${m[2]} of the PC is taken by “${ports.get(key)}” already. Choose another one before the colon.`); else ports.set(key, id); }
    });
    const deps = obj(s.depends_on) ? Object.keys(s.depends_on) : many(s.depends_on).map(String);
    needs.set(id, deps);
    for (const d of deps) if (!Object.hasOwn(services, d) && !open && !part) { const m = near(d, Object.keys(services)); tell(s, 'depends_on', `“${id}” depends on “${d}”, which does not exist.${m ? ` Did you mean ${m}?` : ''}`); }
    if (obj(s.depends_on)) for (const [d, c] of Object.entries(s.depends_on)) {
      if (obj(c) && c.condition && !/^service_(started|healthy|completed_successfully)$/.test(c.condition)) tell(c, 'condition', `“${c.condition}” is no condition. There are service_started, service_healthy and service_completed_successfully.`);
      else if (c?.condition === 'service_healthy' && services[d]?.build === undefined && services[d]?.image && !services[d]?.healthcheck && /^(postgres|mysql|mariadb|redis|mongo|rabbitmq|nginx|node|python)(:|$)/.test(services[d].image)) tell(c, 'condition', `“${id}” waits until “${d}” is healthy, but “${d}” has no healthcheck, so it waits for ever.`);
    }
    many(s.volumes).forEach((v, i) => {
      const src = obj(v) ? (v.type === 'volume' || !v.type ? v.source : '') : String(v).split(':').length > 1 ? String(v).split(':')[0] : '';
      if (!src || /^[./~$\\]/.test(src) || /^[A-Za-z]$/.test(src) || /\$/.test(src)) return;
      if (!(obj(doc.volumes) && Object.hasOwn(doc.volumes, src)) && !open && !part) tell(s.volumes, i, `The volume “${src}” is not declared. Write “volumes:” at the end and “${src}:” below it. For a folder write ./${src}.`);
    });
    for (const n of obj(s.networks) ? Object.keys(s.networks) : many(s.networks)) if (n !== 'default' && typeof n === 'string' && !(obj(doc.networks) && Object.hasOwn(doc.networks, n)) && !open && !part) tell(s, 'networks', `The network “${n}” is not declared. Write “networks:” at the end and “${n}:” below it.`);
    for (const kind of ['secrets', 'configs']) for (const n of many(s[kind])) { const k = obj(n) ? n.source : n; if (typeof k === 'string' && !(obj(doc[kind]) && Object.hasOwn(doc[kind], k)) && !open && !part) tell(s, kind, `“${k}” is not declared under “${kind}:”.`); }
    if (s.restart !== undefined && !/^(no|always|unless-stopped|on-failure(:\d+)?|false|\$.*)$/.test(String(s.restart))) tell(s, 'restart', `restart can be "no", always, on-failure or unless-stopped, not “${s.restart}”.`);
    if (all && typeof s.build === 'string' && /^\.\/./.test(s.build) && !there(all, s.build.replace(/^\.\/|\/$/g, ''))) tell(s, 'build', `The folder ${s.build} is not there.`);
  }
  const loop = loops(needs);
  if (loop) tell(services[loop[0]], 'depends_on', `These services wait for each other: ${loop.join(' → ')}.`);
  return out;
}
module.exports = { check };
