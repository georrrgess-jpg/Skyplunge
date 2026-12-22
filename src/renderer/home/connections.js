// The page for what Bob is connected to: mail, calendars and other apps. Passwords typed here go
// straight to the main process and never come back.
import { ICONS as SIGNS } from '../icons.js';

const ICONS = {
  mail: ['M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4.5 7.5l7.5 5.5 7.5-5.5'],
  calendar: SIGNS.calendar,
  cloud: SIGNS.cloud, shield: SIGNS.shield, key: SIGNS.key, globe: SIGNS.globe, prompt: SIGNS.prompt, plus: SIGNS.plus,
  app: ['M9 3v5', 'M15 3v5', 'M6 8h12v3a6 6 0 0 1-12 0z', 'M12 17v4'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4.5 20a7.5 7.5 0 0 1 15 0'],
  lock: SIGNS.lock,
};

export async function mount(el, { call, on, ui }) {
  const { h, icon, head, group, row, button, toggle, toast } = ui;
  let state = await call('state');
  const unfolded = new Set(); // apps whose tools are shown
  const cards = { mail: h('div'), calendar: h('div'), apps: h('div') };
  const forms = { mail: [], calendar: [], apps: [] }; // the rows below what is connected: a button, or the steps for one more
  const busy = { mail: false, calendar: false, apps: false }; // somebody is in the middle of the steps

  // --- pieces ---------------------------------------------------------------
  /** Where it says what went wrong, once something did. */
  const trouble = () => {
    const el = h('div', { role: 'alert' });
    return { el, say: (text) => el.replaceChildren(...(text ? [h('div', { class: 'row' }, h('span', { class: 'tag bad' }, 'Not yet'), h('p', { class: 'note grow' }, text))] : [])) };
  };
  /** A row with a small tag in the middle of its height. */
  const tagged = (tag, about) => {
    const r = row(about);
    r.lastElementChild.before(tag);
    return r;
  };
  const field = (label, props = {}) => {
    const input = h('input', { class: 'input', type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': label, ...props });
    return { input, el: ui.labelled(label, input) };
  };
  const step = (n, text, acts = []) => row({ mark: String(n), title: text, acts });
  /** A button that is busy while its work goes on, and puts what went wrong into words below. */
  const worker = (label, busy, note, fn) => {
    const b = button(label, async () => {
      if (b.disabled) return;
      b.disabled = true;
      b.textContent = busy;
      note.say('');
      try {
        await fn();
      } catch (e) {
        note.say(e.message);
      } finally {
        b.disabled = false;
        b.textContent = label;
      }
    }, 'main');
    return b;
  };
  const onEnter = (inputs, b) => inputs.forEach((i) => i.addEventListener('keydown', (e) => e.key === 'Enter' && b.click()));
  const ago = (ms) => {
    const m = Math.round((Date.now() - ms) / 60e3);
    return m < 1 ? 'just now' : m < 60 ? `${m} minute${m > 1 ? 's' : ''} ago` : m < 1440 ? `${Math.round(m / 60)} hour${m >= 90 ? 's' : ''} ago` : 'more than a day ago';
  };
  const settle = (next, message) => {
    state = next;
    for (const k of Object.keys(busy)) busy[k] = false;
    render();
    toast(message);
  };

  // --- what is connected ------------------------------------------------------
  function account(a, mark, extra = []) {
    const status = h('span', { class: `tag ${a.trouble ? 'bad' : 'good'}` }, a.trouble ? 'Needs attention' : 'Connected');
    const test = button('Test', async () => {
      test.disabled = true;
      test.textContent = 'Testing…';
      try {
        state = await call('test', { id: a.id });
        toast(`${a.name} works.`);
      } catch (e) {
        toast(e.message);
        state = await call('state');
      }
      render();
    }, 'quiet');
    // Asked on the button itself: a second press within a few seconds means it.
    let sure;
    const off = button('Disconnect', async () => {
      if (!sure) {
        off.textContent = a.kind === 'google' || a.kind === 'microsoft' ? 'Mail and calendar?' : 'Really?';
        off.classList.replace('quiet', 'danger');
        sure = setTimeout(() => ((off.textContent = 'Disconnect'), off.classList.replace('danger', 'quiet'), (sure = null)), 4000);
        return;
      }
      clearTimeout(sure);
      off.disabled = true;
      try {
        const { view, left } = await call('disconnect', { id: a.id });
        state = view;
        toast(left || `${a.name} is disconnected.`);
      } catch (e) {
        toast(e.message);
      }
      render();
    }, 'quiet');
    const facts = [a.name !== a.address && a.address, a.readOnly && 'I can read it, not change it', a.checked && !a.trouble && `Worked ${ago(a.checked)}`].filter(Boolean).join(' · ');
    return tagged(status, { mark: icon(...ICONS[mark]), title: a.name, sub: a.trouble || facts, acts: [...extra, test, off] });
  }

  function tools(a) {
    const asking = a.tools.filter((t) => t.asks), reading = a.tools.length - asking.length;
    return [
      h('div', { class: 'row' }, h('p', { class: 'note' }, `${reading ? `${reading} of its tools only read, and run without asking. ` : ''}${asking.length ? 'I ask before each of these, unless you switch it on here. If the app changes what one does, I ask again.' : ''}` || 'It offers no tools.')),
      ...asking.map((t) => tagged(h('span', { class: 'note' }, 'Always allow'), { title: t.title, sub: t.about, acts: [toggle(t.always, `Always allow ${t.title}`, async (yes) => (state = await call('always', { id: a.id, tool: t.name, on: yes })))] })),
    ];
  }

  function draw(kind) {
    const rows = kind === 'apps' ? state.apps.flatMap((a) => {
      const shown = unfolded.has(a.id);
      const more = button(shown ? 'Hide tools' : `${a.tools.length} tool${a.tools.length === 1 ? '' : 's'}`, () => (shown ? unfolded.delete(a.id) : unfolded.add(a.id), draw('apps')));
      return [account(a, 'app', [more]), ...(shown ? tools(a) : [])];
    }) : state[kind].map((a) => account(a, kind));
    const typing = document.activeElement;
    cards[kind].replaceChildren(...rows, ...(busy[kind] ? forms[kind] : [invite[kind]()]));
    if (typing?.isConnected && typing !== document.activeElement) typing.focus();
  }
  const render = () => Object.keys(cards).forEach(draw);

  // --- choosing what to add ------------------------------------------------------
  const show = (kind, ...children) => {
    busy[kind] = true;
    forms[kind] = children.filter(Boolean);
    draw(kind);
  };
  const back = (kind) => button('Back', () => ((busy[kind] = false), draw(kind)), 'quiet');
  const choices = (all, title, sub) => [row({ title, sub }), h('div', { class: 'choices' }, ...all)];
  const invite = {
    mail: () => row({ mark: icon(...ICONS[state.mail.length ? 'plus' : 'mail']), title: state.mail.length ? 'Add another mail account' : 'Add your mail', sub: `Gmail, iCloud, Yahoo, Fastmail${state.signIn.microsoft.ready ? ', Outlook' : ''} and others`, acts: [button('Connect', () => pickMail(), state.mail.length ? '' : 'main')] }),
    calendar: () => row({ mark: icon(...ICONS[state.calendar.length ? 'plus' : 'calendar']), title: state.calendar.length ? 'Add another calendar' : 'Add your calendar', sub: 'Google, Outlook, iCloud and others', acts: [button('Connect', () => pickCalendar(), state.calendar.length ? '' : 'main')] }),
    apps: () => row({ mark: icon(...ICONS[state.apps.length ? 'plus' : 'app']), title: 'Add an app', sub: 'Notion, Linear, Jira and everything else that speaks MCP', acts: [button('Connect', () => pickApp())] }),
  };

  /** Mail and calendar in one go, where Google or Microsoft have been told of Bob. */
  const signInRows = (kind, problem) => {
    const note = trouble();
    note.say(problem);
    return [note.el, ...Object.entries(state.signIn).map(([who, s]) => {
      const b = button(s.ready ? `Sign in with ${s.title}` : 'What it takes', s.ready ? () => signIn(kind, who) : () => advanced(kind, who), s.ready ? 'main' : '');
      const change = s.own && button('Advanced', () => advanced(kind, who));
      return row({ mark: icon(...ICONS.person), title: `Sign in with ${s.title}`, sub: s.ready ? 'Mail and calendar together, and I can add and change events. You sign in on their page; I never see your password.' : `Not available yet. ${s.title} first has to know me by a client ID, and I don’t have one so far.`, acts: [change, b].filter(Boolean) });
    })];
  };

  async function signIn(kind, who) {
    const { title } = state.signIn[who];
    const stop = button('Cancel', () => call('cancel'));
    show(kind, row({ mark: icon(...ICONS.person), title: 'Go on in your browser', sub: `The page of ${title} is open there. Sign in, and come back when it says that it worked.`, acts: [stop] }));
    try {
      settle(await call('connectAccount', { who }), `${title} is connected.`);
    } catch (e) {
      kind === 'mail' ? pickMail(e.message) : pickCalendar(e.message);
    }
  }

  function advanced(kind, who) {
    const { title, own } = state.signIn[who], google = who === 'google', note = trouble();
    const id = field('Client ID', { placeholder: google ? '1234-abc.apps.googleusercontent.com' : '1a2b3c4d-1111-2222-3333-1a2b3c4d5e6f' }), secret = google && field('Client secret', { type: 'password' });
    const again = () => (kind === 'mail' ? pickMail() : pickCalendar());
    const save = worker('Save', 'Saving…', note, async () => {
      if (!id.input.value.trim()) throw new Error('Enter the client ID.');
      state = await call('setClient', { who, id: id.input.value, secret: secret ? secret.input.value : '' });
      again();
    });
    onEnter([id.input, secret && secret.input].filter(Boolean), save);
    show(kind,
      row({ title: `Your own client ID for ${title}`, sub: `This is for people who know their way around ${title}’s developer pages. Everybody else is better off with ${kind === 'mail' ? 'an app password' : 'the private calendar address'}, which works today.` }),
      step(1, google ? 'Make a project, switch on the Gmail API and the Google Calendar API, and add yourself as a test user. Until Google has checked the project, it asks you to sign in anew every seven days.' : 'Register an app for accounts in any organization and personal Microsoft accounts.', [button('Open page', () => call('open', `client:${who}`))]),
      step(2, google ? 'Create an OAuth client of the type “Desktop app”.' : 'Under Authentication add the platform “Mobile and desktop applications” with http://localhost.'),
      id.el, secret && secret.el, note.el,
      h('div', { class: 'row' }, save, own && button('Remove mine', async () => ((state = await call('setClient', { who })), again()), 'danger'), button('Back', again, 'quiet')));
  }

  function pickMail(problem = '') {
    show('mail', ...choices([...state.providers.mail.map((p) => button(p.title, () => mailForm(p))), back('mail')], 'Where is your mail?', 'This way works today, with an app password that you can take back at any time.'), ...signInRows('mail', problem));
  }

  function mailForm(p) {
    const note = trouble(), other = p.key === 'other';
    const address = field('Your mail address', { type: 'email', placeholder: 'dana@example.com' }), pass = field('App password', { type: 'password' });
    const imap = other && field('IMAP server', { placeholder: 'imap.example.com' }), smtp = other && field('SMTP server', { placeholder: 'smtp.example.com' });
    const sender = field('Your name, as others see it (optional)', {});
    const go = worker('Connect', 'Connecting…', note, async () => settle(await call('connectMail', { provider: p.key, address: address.input.value, pass: pass.input.value, sender: sender.input.value, ...(other ? { imap: imap.input.value, smtp: smtp.input.value } : {}) }), 'Your mail is connected.'));
    onEnter([address, pass, sender, imap, smtp].filter(Boolean).map((f) => f.input), go);
    show('mail', ...p.steps.map((s, i) => step(i + 1, s, !i && p.page ? [button('Open page', () => call('open', `mail:${p.key}`))] : [])), address.el, imap && imap.el, smtp && smtp.el, pass.el, sender.el, note.el, h('div', { class: 'row' }, go, button('Back', () => pickMail(), 'quiet')));
    address.input.focus();
  }

  function pickCalendar(problem = '') {
    show('calendar', ...choices([...state.providers.calendar.map((p) => button(p.title, () => calendarForm(p))), back('calendar')], 'Where is your calendar?', 'This way works today, with the private address of your calendar. I can read it, not change it.'), ...signInRows('calendar', problem));
  }

  function calendarForm(p) {
    const note = trouble(), url = field('Address of the calendar', { type: 'password', placeholder: 'https://…' });
    const go = worker('Connect', 'Connecting…', note, async () => settle(await call('connectCalendar', { url: url.input.value }), 'Your calendar is connected.'));
    onEnter([url.input], go);
    show('calendar', ...p.steps.map((s, i) => step(i + 1, s, !i && p.page ? [button('Open page', () => call('open', `calendar:${p.key}`))] : [])), url.el, note.el, h('div', { class: 'row' }, go, button('Back', () => pickCalendar(), 'quiet')));
    url.input.focus();
  }

  const joinApp = async (data) => {
    const stop = button('Cancel', () => call('cancel'));
    show('apps', row({ mark: icon(...ICONS.app), title: 'Connecting…', sub: 'If a page opens in your browser, sign in there and come back.', acts: [stop] }));
    settle(await call('connectApp', data), 'The app is connected.');
  };

  function pickApp(problem = '') {
    const note = trouble();
    note.say(problem);
    const listed = state.suggested.map((s) => tagged(h('span', { class: `tag ${s.checked ? 'good' : ''}` }, s.checked ? 'Address from its maker' : 'Not verified'), {
      mark: s.name[0],
      title: s.name, sub: `${s.about}. ${s.where}`,
      acts: [button('Connect', () => joinApp({ known: s.name }).catch((e) => pickApp(e.message)))],
    }));
    show('apps', note.el, ...listed,
      row({ mark: icon(...ICONS.globe), title: 'Another one on the web', sub: 'The address of its MCP server', acts: [button('Enter address', () => appForm(false))] }),
      row({ mark: icon(...ICONS.prompt), title: 'A program on this PC', sub: 'The command that starts its MCP server', acts: [button('Enter command', () => appForm(true))] }),
      h('div', { class: 'row' }, h('p', { class: 'note grow' }, 'Only connect apps whose makers you trust. What you ask me to do there goes to them.'), back('apps')));
  }

  function appForm(local) {
    const note = trouble(), name = field('Name', { placeholder: 'What you call it' });
    const what = local ? field('Command', { placeholder: 'npx -y some-mcp-server' }) : field('Address', { placeholder: 'https://example.com/mcp' });
    const token = !local && field('Access token (optional)', { type: 'password' }), client = !local && field('Client ID (optional)');
    const extra = !local && h('div', { hidden: true }, token.el, client.el);
    const fields = [name, what, token, client].filter(Boolean);
    const go = button('Connect', async () => {
      const data = { name: name.input.value, ...(local ? { command: what.input.value } : { url: what.input.value, token: token.input.value, client: client.input.value }) };
      try {
        await joinApp(data);
      } catch (e) {
        show('apps', ...all); // with what they had typed
        note.say(e.message);
      }
    }, 'main');
    onEnter(fields.map((f) => f.input), go);
    const all = [
      local && h('div', { class: 'row' }, h('p', { class: 'note' }, 'I start this program whenever it is needed. It can do on this PC what you can, so only enter a command that you trust.')),
      what.el, name.el, extra, note.el,
      h('div', { class: 'row' }, go, !local && button('Advanced', () => (extra.hidden = !extra.hidden)), button('Back', () => pickApp(), 'quiet')),
    ].filter(Boolean);
    show('apps', ...all);
    what.input.focus();
  }

  // --- the page ---------------------------------------------------------------------
  render();
  el.replaceChildren(
    head('Connections', 'Here I read and write directly, without your screen or mouse. That is faster and costs less.'),
    group('Mail', cards.mail),
    group('Calendar', cards.calendar),
    group('More apps', cards.apps),
    group('Good to know',
      row({ mark: icon(...ICONS.lock), title: 'Kept on this PC', sub: 'App passwords, sign-ins and private addresses are encrypted with your Windows account. Your mails and events are not stored; I fetch them when you ask.' }),
      row({ mark: icon(...ICONS.cloud), title: 'What goes to OpenAI', sub: 'Only what a request is about: the mails or events it needs, and what I read aloud in my natural voice. “What’s on today” and “any new mail” are answered on this PC.' }),
      row({ mark: icon(...ICONS.shield), title: 'I ask first', sub: 'Before I send a mail, invite somebody, delete an event, or let an app change something. I name the recipient and the subject.' })),
  );
  on((next) => {
    state = next;
    render();
  });
}
