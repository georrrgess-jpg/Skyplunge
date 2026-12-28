'use strict';
// The user's connected mail, calendars and apps: what is connected, how it is opened, its page in
// Bob's window, and the ways in for the model (../packs) and for what is answered without it.
const path = require('path');
const { net, safeStorage } = require('electron');
const { Vault } = require('../connect/vault');
const { Trouble, safeUrl } = require('../connect/net');
const { MAIL, CALENDARS, APPS, NO_PASSWORDS } = require('../connect/providers');
const { Mail, PasswordMail } = require('../connect/mail');
const { Calendars, IcalCalendar, icalUrl } = require('../connect/calendar');
const { PROVIDERS, signIn, Pass } = require('../connect/oauth');
const { Gmail, GoogleCalendar } = require('../connect/google');
const { Outlook, OutlookCalendar } = require('../connect/graph');
const { Mcp, HttpLink, StdioLink, readCommand } = require('../connect/mcp');
const { discover } = require('../connect/mcp-auth');
const { Tools, print } = require('../connect/tools');
const { Skill } = require('../connect/skill');
const { isAddress } = require('../connect/mime');
const { span } = require('../connect/days');
const CLIENTS = require('../connect/clients.json');
const { appOf } = require('../guides');

const CHATS = new Set(['slack', 'teams', 'whatsapp', 'discord']);

const RECENT_MS = 5 * 60e3; // after a mail was read out, "reply that I'll come" is about mail

/**
 * @param more for tests: { fetch, safe, extra, wait }
 */
function connections({ app, home, shell, agent, talk, onQuit, parts }, more = {}) {
  const fetch = more.fetch || ((url, options) => net.fetch(url, options)); // Electron's own goes through the proxy of the PC
  const vault = new Vault({ file: path.join(app.getPath('userData'), 'connections.json'), safe: more.safe || safeStorage });
  const live = new Map(); // what is opened for an account, made when it is first needed
  const state = new Map(); // how the last try went: { at, trouble, code }
  let signing = null;

  const changed = () => home.tell('connections', view());
  const told = (a, e) => {
    if (e?.name === 'Aborted' || (e && !(e instanceof Trouble))) return;
    // "No such mail" says nothing about the connection.
    const trouble = e && ['auth', 'offline', 'slow'].includes(e.code) ? { trouble: e.message, code: e.code } : {}, before = state.get(a.id);
    state.set(a.id, { at: Date.now(), ...trouble });
    if (before?.trouble !== trouble.trouble) changed();
  };

  // --- opening what is connected ----------------------------------------------
  const passFor = (id, about, pass) => new Pass({ fetch, about, pass, keep: (p) => vault.update(id, {}, { ...vault.secret(id), pass: p }) });
  const openers = {
    mail: (a, s) => ({ box: new PasswordMail({ ...a.server, address: a.address, title: a.name, user: a.user, pass: s.pass, extra: more.extra }) }),
    google(a, s) {
      const pass = passFor(a.id, { ...PROVIDERS.google, client: s.client }, s.pass);
      return { pass, box: new Gmail(pass), cal: new GoogleCalendar(pass) };
    },
    microsoft(a, s) {
      const pass = passFor(a.id, { ...PROVIDERS.microsoft, client: s.client }, s.pass);
      return { pass, box: new Outlook(pass), cal: new OutlookCalendar(pass) };
    },
    ical: (a, s) => ({ cal: new IcalCalendar({ fetch, url: s.url, title: a.name }) }),
    app: (a, s) => ({ mcp: new Mcp(linkOf(a, s, s.pass && passFor(a.id, s.about, s.pass))) }),
  };
  const linkOf = (a, s, pass) => (s.command ? new StdioLink({ command: s.command, who: a.name }) : new HttpLink({ fetch, url: s.url, who: a.name, pass, token: s.token }));
  const opened = (a) => {
    if (!live.has(a.id)) live.set(a.id, openers[a.kind](a, vault.secret(a.id)));
    return live.get(a.id);
  };
  const closeOne = (id, now) => {
    const l = live.get(id);
    live.delete(id);
    l?.box?.close();
    l?.mcp?.close(now);
  };
  /** Those of a kind that can be opened. What cannot is told on the page, and does not keep the others from working. */
  const each = (kinds, make) => vault.all.filter((a) => kinds.includes(a.kind)).flatMap((a) => {
    try {
      return [make(a, opened(a))];
    } catch (e) {
      told(a, e);
      return [];
    }
  });
  const kinds = { mail: ['mail', 'google', 'microsoft'], calendar: ['ical', 'google', 'microsoft'], app: ['app'] };
  const count = (what) => vault.all.filter((a) => kinds[what].includes(a.kind)).length;
  const has = (what) => count(what) > 0;

  const mail = new Mail({ accounts: () => each(kinds.mail, (a, l) => ({ id: a.id, name: a.name, address: a.address, sender: a.sender, box: l.box })), told });
  const calendars = new Calendars({ accounts: () => each(kinds.calendar, (a, l) => ({ id: a.id, name: a.name, address: a.address, provider: a.provider || a.kind, cal: l.cal })), told });
  // Their tools are known from the last time, so that nothing has to be started just to know them.
  const tools = new Tools({ apps: () => vault.list('app').map((a) => ({ id: a.id, name: a.name, tools: a.tools || [], always: a.always, mcp: () => opened(a).mcp })), told });

  // --- connecting ---------------------------------------------------------------
  const twice = (kind, address) => {
    if (vault.list(kind).some((a) => a.address?.toLowerCase() === address.toLowerCase())) throw new Trouble(`${address} is connected already.`);
  };
  const text = (v, most = 300) => String(v ?? '').trim().slice(0, most);

  async function connectMail(d = {}) {
    const p = Object.hasOwn(MAIL, d.provider) ? MAIL[d.provider] : MAIL.other, address = text(d.address);
    if (!isAddress(address)) throw new Trouble('Enter your full mail address, such as dana@example.com.');
    if (NO_PASSWORDS.test(address)) throw new Trouble('Microsoft no longer lets other programs in with a password. Signing in with Microsoft is the way for this address.');
    twice('mail', address);
    let pass = text(d.pass, 200);
    if (p.pass) {
      pass = pass.replace(/[\s-]/g, '');
      if (!p.pass.test(pass)) throw new Trouble(`That doesn’t look like an app password from ${p.title}. Those have 16 letters. Please don’t use your everyday password here.`);
    }
    if (!pass) throw new Trouble('Enter the app password.');
    const port = (v, usual) => {
      const n = Number(v || usual);
      if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Trouble('A port is a number, such as 993.');
      return n;
    };
    const host = (v) => {
      if (!/^[a-z\d](?:[a-z\d.-]*[a-z\d])?$/i.test(text(v))) throw new Trouble('Enter the names of both servers, such as imap.example.com and smtp.example.com.');
      return text(v);
    };
    const server = p.imap ? { imap: p.imap, smtp: p.smtp, keeps: !!p.keeps } : { imap: { host: host(d.imap), port: port(d.imapPort, 993) }, smtp: { host: host(d.smtp), port: port(d.smtpPort, 465) }, keeps: false };
    const name = p.imap ? p.title : address.split('@')[1];
    let user = address;
    for (const tried of p.short ? [address, address.split('@')[0]] : [address]) {
      const box = new PasswordMail({ ...server, address, title: name, user: (user = tried), pass, extra: more.extra });
      try {
        await box.test();
        break;
      } catch (e) {
        if (e.code !== 'auth' || tried !== address || !p.short) throw e;
      } finally {
        box.close();
      }
    }
    vault.add({ kind: 'mail', provider: d.provider, name, address, user, server, sender: text(d.sender, 80) }, { pass });
    return view();
  }

  async function connectCalendar(d = {}) {
    const url = icalUrl(text(d.url, 2000), { local: !!more.local });
    const provider = Object.keys(CALENDARS).find((k) => CALENDARS[k].from?.test(new URL(url).hostname)) || 'other';
    if (vault.list('ical').some((a) => vault.open(a.secret)?.url === url)) throw new Trouble('That calendar is connected already.');
    const title = CALENDARS[provider].from ? CALENDARS[provider].title : 'Calendar';
    const calendar = await new IcalCalendar({ fetch, url, title }).load(); // it is only kept when it works
    const named = text(d.name, 60) || calendar.name.slice(0, 60);
    vault.add({ kind: 'ical', provider, name: named || title, address: new URL(url).hostname }, { url });
    return view();
  }

  const client = (who) => vault.client(who) || (CLIENTS[who].id ? CLIENTS[who] : null);
  /** Only one sign-in waits at a time; a new one ends the one before. */
  async function waiting(fn) {
    signing?.abort();
    const ctl = (signing = new AbortController());
    try {
      return await fn(ctl.signal);
    } finally {
      if (signing === ctl) signing = null;
    }
  }
  const open = (url) => (more.open || ((u) => shell.openExternal(u)))(safeUrl(url, { local: !!more.local }).href);

  async function connectAccount({ who } = {}) {
    if (!Object.hasOwn(PROVIDERS, who)) throw new Trouble('That is not a sign-in that I know.');
    const about = { ...PROVIDERS[who], client: client(who), ...more.providers?.[who] };
    if (!about.client) throw new Trouble(`Signing in with ${about.title} needs a client ID first. Enter one under Advanced.`);
    const { pass } = await waiting((signal) => signIn({ fetch, open, about, signal, wait: more.wait }));
    const probe = new Pass({ fetch, about, pass, keep: () => {} });
    const address = await (who === 'google' ? new Gmail(probe) : new Outlook(probe)).address();
    const secret = { client: about.client, pass: probe.pass }, old = vault.list(who).find((a) => a.address === address);
    // Signing in again mends what is there.
    if (old) {
      closeOne(old.id);
      state.delete(old.id);
      vault.update(old.id, {}, secret);
    } else vault.add({ kind: who, provider: who, name: about.title, address }, secret);
    return view();
  }

  /** @param d { known: a name from the list, url, command, name, token, client } */
  async function connectApp(d = {}) {
    const listed = APPS.find((x) => x.name === d.known), command = !listed && text(d.command, 2000);
    let secret, name;
    if (command) {
      const { file, args } = readCommand(command);
      secret = { command };
      name = text(d.name, 40) || path.basename(args.findLast?.((x) => !x.startsWith('-')) || file).replace(/\.\w+$/, '');
    } else {
      const url = safeUrl(listed?.url || text(d.url, 1000), { local: true }); // a program on this PC may offer one without encryption
      secret = { url: url.href, token: text(d.token, 4000) };
      name = listed?.name || text(d.name, 40) || url.hostname.replace(/^(?:www|mcp|api)\./, '').split('.')[0];
    }
    name = name.charAt(0).toUpperCase() + name.slice(1);
    if (vault.list('app').some((a) => a.name.toLowerCase() === name.toLowerCase())) throw new Trouble(`An app called ${name} is connected already. Give this one another name.`);
    const attempt = async (pass) => {
      const mcp = new Mcp(linkOf({ name }, secret, pass));
      try {
        return await mcp.open();
      } finally {
        mcp.close();
      }
    };
    let got;
    try {
      got = await attempt();
    } catch (e) {
      if (!e.signIn || secret.token) throw e.signIn ? new Trouble(`${name} did not accept that access token.`, 'auth') : e;
      const { about, register } = await discover({ fetch, url: secret.url, challenge: e.challenge, who: name });
      const own = text(d.client, 300);
      if (!own && !register) throw new Trouble(`${name} only takes programs that were registered there before. Enter a client ID or an access token under Advanced.`, 'refused');
      const signed = await waiting((signal) => signIn({ fetch, open, about: own ? { ...about, client: { id: own } } : about, register: own ? null : register, signal, wait: more.wait }));
      const probe = new Pass({ fetch, about: signed.about, pass: signed.pass, keep: () => {} });
      got = await attempt(probe);
      Object.assign(secret, { about: signed.about, pass: probe.pass });
    }
    const a = vault.add({ kind: 'app', name, address: command ? 'on this PC' : new URL(secret.url).hostname, listed: listed?.name || '', tools: slim(got.tools), always: {} }, secret);
    state.set(a.id, { at: Date.now() });
    return view();
  }
  /** Of a tool only what is needed to tell when it fits and how to call it. */
  const slim = (list) => list.map((t) => ({ name: t.name, title: text(t.title || t.annotations?.title, 80), description: text(t.description, 2000), inputSchema: t.inputSchema || {}, annotations: { readOnlyHint: t.annotations?.readOnlyHint === true } }));

  // --- the page -----------------------------------------------------------------
  const one = (id) => {
    const a = typeof id === 'string' && vault.get(id);
    if (!a) throw new Trouble('That is no longer connected.');
    return a;
  };

  async function test({ id } = {}) {
    const a = one(id);
    try {
      closeOne(id); // from the beginning, as tomorrow morning
      const l = opened(a);
      if (l.mcp) {
        const got = await l.mcp.open();
        vault.update(id, { tools: slim(got.tools) });
      } else {
        if (a.kind === 'mail') await l.box.test();
        else if (l.box) await l.box.address();
        if (l.cal) await l.cal.events(Date.now(), Date.now() + 7 * 86400e3);
      }
      told(a, null);
    } catch (e) {
      told(a, e);
      throw e;
    } finally {
      changed();
    }
    return view();
  }

  async function disconnect({ id } = {}) {
    const a = one(id);
    let left = '';
    if (a.kind === 'google' || a.kind === 'microsoft' || a.kind === 'app') {
      let pass = null;
      try {
        pass = opened(a).pass || opened(a).mcp.link.pass;
      } catch {} // it cannot be opened any more, which is no reason to keep it
      const ended = pass && (await pass.revoke().catch(() => false));
      if (pass && !ended) left = `Bob has forgotten the sign-in. To end it on ${a.name}’s side as well, remove Bob in your account there${a.kind === 'microsoft' ? ', under “Apps and services you’ve given access”' : ''}.`;
    } else if (a.kind === 'mail') left = 'Bob has forgotten the app password. You can delete it on the provider’s page as well.';
    closeOne(id, false);
    state.delete(id);
    vault.remove(id);
    return { view: view(), left };
  }

  function view() {
    const show = (a) => ({ id: a.id, kind: a.kind, name: a.name, address: a.address, trouble: state.get(a.id)?.trouble || '', checked: state.get(a.id)?.at || 0, readOnly: a.kind === 'ical' });
    const steps = (all) => Object.entries(all).map(([key, p]) => ({ key, title: p.title, steps: p.steps, page: !!p.page }));
    return {
      mail: vault.all.filter((a) => kinds.mail.includes(a.kind)).map(show),
      calendar: vault.all.filter((a) => kinds.calendar.includes(a.kind)).map(show),
      apps: vault.list('app').map((a) => ({ ...show(a), tools: (a.tools || []).map((t) => ({ name: t.name, title: t.title || t.name, about: t.description.replace(/\s+/g, ' ').slice(0, 160), always: a.always?.[t.name] === print(t), asks: tools.asks({ app: { always: {} }, tool: t }) })) })),
      providers: { mail: steps(MAIL), calendar: steps(CALENDARS) },
      suggested: APPS.filter((x) => !vault.list('app').some((a) => a.listed === x.name)).map((x) => ({ name: x.name, about: x.about, where: new URL(x.url).hostname, checked: !!x.docs })),
      signIn: Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, { title: p.title, ready: !!client(k), own: !!vault.client(k) }])),
    };
  }

  const PAGES = { ...Object.fromEntries(Object.entries(MAIL).map(([k, p]) => [`mail:${k}`, p.page])), ...Object.fromEntries(Object.entries(CALENDARS).map(([k, p]) => [`calendar:${k}`, p.page])), 'client:google': 'https://console.cloud.google.com/auth/clients', 'client:microsoft': 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade' };
  home.page('connections', {
    state: view, connectMail, connectCalendar, connectAccount, connectApp, test, disconnect,
    cancel: () => signing?.abort(),
    // Only pages from the list, so that the window can never send the user anywhere else.
    open: (key) => void (Object.hasOwn(PAGES, key) && PAGES[key] && shell.openExternal(PAGES[key])),
    setClient({ who, id, secret } = {}) {
      if (!Object.hasOwn(PROVIDERS, who)) throw new Trouble('That is not a sign-in that I know.');
      const value = text(id, 300);
      if (value && !(who === 'google' ? /^[\w-]+\.apps\.googleusercontent\.com$/ : /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i).test(value)) throw new Trouble(who === 'google' ? 'A Google client ID ends in .apps.googleusercontent.com.' : 'A Microsoft client ID looks like 1a2b3c4d-1111-2222-3333-1a2b3c4d5e6f.');
      vault.setClient(who, value ? { id: value, secret: text(secret, 300) } : null);
      return view();
    },
    always({ id, tool, on } = {}) {
      const a = one(id), t = a.tools?.find((x) => x.name === tool);
      if (!t) throw new Trouble('That tool is no longer there.');
      const { [tool]: _, ...others } = a.always || {};
      vault.update(id, { always: on === true ? { ...others, [tool]: print(t) } : others });
      return view();
    },
  });

  // --- the ways in ----------------------------------------------------------------
  const skill = new Skill({
    mail, calendars, hasMail: () => has('mail'), hasCalendar: () => has('calendar'), openPage: () => home.open('connections'),
    chatting: () => CHATS.has(appOf(agent.front?.())),
    reminders: (from, to) => parts?.tasks?.inside?.skill?.during?.(from, to),
    busy: (what) => agent.running || talk.setState('thinking', what),
    many: () => {
      const { request, epoch } = talk;
      return {
        consent: async (question) => (await agent.consent(question)).yes,
        going: () => talk.active && talk.request === request && talk.epoch === epoch,
        count: (at, of) => of > 1 && !agent.running && talk.setState('thinking', `Sending ${at} of ${of}`),
      };
    },
    about: async (d) => {
      const today = Date.now() >= d.from && Date.now() < d.to, list = parts?.tasks?.inside?.list;
      const late = list?.overdue?.().map((x) => x.t) || [], due = (t) => (t.when ? list.next(t) >= d.from && list.next(t) < d.to : today);
      const tasks = (list?.open() || []).filter((t) => t.on && !late.includes(t) && !t.prompt && t.when?.type !== 'timer' && due(t)).map((t) => ({ title: t.title, at: list.next(t) || 0 })).sort((a, b) => (a.at || Infinity) - (b.at || Infinity));
      const weather = talk.weather && (today || d.from - Date.now() < 86400e3) ? await talk.weather.answer({ when: today ? 'today' : 'tomorrow', about: 'all' }).catch(() => null) : null;
      return { tasks, late: today ? late : [], weather: weather ? weather.answer.split('. ')[0].replace(/\.?$/, '.') : '' };
    },
  });
  talk.use(skill);
  const link = { mail, calendars, tools, has, count, recent: () => Date.now() - skill.last < RECENT_MS };
  require('../packs/connections').link = link;

  // The tools that fit a request go along with it, each once in a conversation. When a reply never came, the next request brings them again.
  let known = new Set(), pending = null;
  agent.lore.push(({ texts, wish, fresh }) => {
    if (fresh) known = new Set();
    else if (pending && pending.after !== agent.previousId) pending.keys.forEach((k) => known.add(k));
    const { line, keys } = tools.lore(texts.join(' ') || wish, known);
    pending = { keys, after: agent.previousId };
    return line;
  });
  onQuit(() => {
    signing?.abort();
    for (const id of [...live.keys()]) closeOne(id, true);
  });
  /** The day in a few words, for the morning. */
  const brief = ({ list = [], more = '' } = {}) => (has('calendar') || has('mail') ? skill.briefing(span('today'), { greet: true, list, more }) : null);
  /** What is meant by "the dentist", for a reminder. Without words: whether there is a calendar to ask. */
  const event = (words) => (!has('calendar') ? null : words ? skill.event(words) : true);
  /** Which mailboxes there are, by name and address only. */
  const mailboxes = () => kinds.mail.flatMap((k) => vault.list(k)).map(({ kind, name, address }) => ({ kind, name, address }));
  return { ...link, vault, view, skill, brief, event, mailboxes };
}

module.exports = connections;
