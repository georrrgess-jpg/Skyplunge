'use strict';
// Handing a finished mail to the provider (SMTP), always encrypted.
const os = require('os');
const { Wire, Trouble } = require('./net');

const SENDING_MS = 60000; // checking a mail for spam can take them a while

/** @param about { host, port, user, pass, who, extra }  @param mail { from, to: [addresses], raw }, or null to only try the password */
async function send(about, mail) {
  const { who } = about, direct = about.port === 465;
  const wire = await new Wire({ ...about, secure: direct }).open();
  const answer = async (wait) => {
    const lines = [];
    for (;;) {
      const line = (await wire.line(wait)).toString('utf8');
      lines.push(line.slice(4));
      if (/^\d{3}(?: |$)/.test(line)) return { code: Number(line.slice(0, 3)), lines };
      if (!/^\d{3}-/.test(line)) throw new Trouble(`${who} answered in a way I do not understand.`);
    }
  };
  const say = async (line, wait) => {
    wire.send(`${line}\r\n`);
    return answer(wait);
  };
  const expect = async (got, ok, problem) => {
    const a = await got;
    if (!ok.includes(a.code)) throw new Trouble(`${problem} ${who} said: ${a.lines.join(' ').replace(/^[\d.]+ /, '').slice(0, 200)}`, 'refused');
    return a;
  };
  try {
    const busy = `${who} is not taking mail right now.`;
    await expect(answer(), [220], busy);
    const hello = () => expect(say(`EHLO ${os.hostname().replace(/[^\w.-]/g, '') || 'localhost'}`), [250], busy);
    let { lines } = await hello();
    if (!direct) {
      if (!lines.some((l) => /^STARTTLS$/i.test(l.trim()))) throw new Trouble(`${who} does not offer an encrypted connection, so I sent nothing.`, 'refused');
      await expect(say('STARTTLS'), [220], busy);
      await wire.lock();
      ({ lines } = await hello());
    }
    const ways = lines.find((l) => /^AUTH[ =]/i.test(l)) || '';
    const secret = (s) => Buffer.from(s).toString('base64');
    let login;
    if (/\bPLAIN\b/i.test(ways) || !/\bLOGIN\b/i.test(ways)) login = await say(`AUTH PLAIN ${secret(`\0${about.user}\0${about.pass}`)}`);
    else {
      await expect(say('AUTH LOGIN'), [334], busy);
      await expect(say(secret(about.user)), [334], busy);
      login = await say(secret(about.pass));
    }
    if (login.code !== 235) throw new Trouble(`${who} did not accept the address and the app password.`, 'auth');
    if (!mail) return void wire.send('QUIT\r\n');
    await expect(say(`MAIL FROM:<${mail.from}>`), [250], 'The mail was not sent.');
    // All or nobody: a mail that reaches only some of them is worse than one that did not go out.
    for (const to of mail.to) await expect(say(`RCPT TO:<${to}>`), [250, 251], `The mail was not sent, because ${to} was refused.`);
    await expect(say('DATA'), [354], 'The mail was not sent.');
    let done;
    try {
      done = await say(`${mail.raw.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..').replace(/(?:\r\n)?$/, '\r\n')}.`, SENDING_MS);
    } catch {
      throw Object.assign(new Trouble(`The connection to ${who} broke while the mail was going out, so it may or may not have been sent. Look in your sent mail before sending it again.`, 'unsure'), { unsure: true });
    }
    await expect(done, [250], 'The mail was not sent.');
    wire.send('QUIT\r\n');
  } finally {
    setTimeout(() => wire.close(), 200).unref?.(); // time to say goodbye
  }
}

module.exports = { send };
