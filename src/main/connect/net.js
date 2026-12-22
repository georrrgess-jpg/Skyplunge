'use strict';
// The way out to other people's servers. Every wait has an end, every answer a
// size limit, and whatever goes wrong comes back as a sentence that a person understands.
const tcp = require('net');
const tls = require('tls');

const WAIT_MS = 15000;
const MOST_BYTES = 20 * 1024 * 1024;

/** A failure told in words fit for the user. `code`: offline, slow, auth, gone, refused, odd. */
class Trouble extends Error {
  constructor(message, code = 'odd') {
    super(message);
    this.name = 'Trouble';
    this.code = code;
  }
}

const slow = (who) => new Trouble(`${who} did not answer in time. Try again in a moment.`, 'slow');

/** What a broken connection comes down to. */
function explain(e, who) {
  if (e instanceof Trouble) return e;
  const code = String(e?.cause?.code || e?.code || ''), said = `${code} ${e?.message || ''} ${e?.cause?.message || ''}`;
  if (e?.name === 'TimeoutError' || /ETIMEDOUT|UND_ERR_\w*TIMEOUT|ERR_(?:CONNECTION_)?TIMED_OUT/.test(said)) return slow(who);
  if (/CERT|SELF_SIGNED|ERR_TLS|ERR_SSL|UNABLE_TO_(?:VERIFY|GET)|altnames/i.test(said)) return new Trouble(`I could not be sure that this is really ${who}, because its security certificate did not check out, so I sent nothing.`, 'refused');
  if (/ENOTFOUND|EAI_AGAIN|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED/.test(said)) return new Trouble(`I could not find ${who}. Check the address and your internet connection.`, 'offline');
  return new Trouble(`I could not reach ${who}. Check your internet connection and try again.`, 'offline');
}

/** Only an encrypted address, or this very computer while testing, may be spoken to or shown in the browser. */
function safeUrl(address, { local = false } = {}) {
  let url;
  try {
    url = new URL(String(address).trim());
  } catch {
    throw new Trouble('That is not a web address. It should begin with https://', 'odd');
  }
  const here = /^(?:127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname);
  if (url.protocol !== 'https:' && !(local && here && url.protocol === 'http:')) throw new Trouble('That address is not encrypted. It has to begin with https://', 'refused');
  return url;
}

/**
 * One request over the web.
 * @param who what to call the other side when it fails
 * @param enough(text so far, headers) ends the reading early, for an answer that comes as a stream left open
 * @returns { status, ok, headers, url, text, json() }
 */
async function request(fetch, url, { who = 'that server', wait = WAIT_MS, most = MOST_BYTES, signal, enough, ...options } = {}) {
  const ctl = new AbortController();
  let late = false;
  const timer = setTimeout(() => ((late = true), ctl.abort()), wait);
  const stop = () => ctl.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const r = await fetch(String(url), { ...options, signal: ctl.signal });
    const parts = [];
    let size = 0;
    if (r.body) {
      for await (const chunk of r.body) {
        size += chunk.length;
        if (size > most) throw new Trouble(`${who} sent more than I can take in at once.`, 'odd');
        parts.push(Buffer.from(chunk));
        if (enough?.(Buffer.concat(parts).toString('utf8'), r.headers)) break;
      }
    }
    const text = Buffer.concat(parts).toString('utf8');
    return {
      status: r.status, ok: r.ok, headers: r.headers, url: r.url, text,
      json() {
        try {
          return JSON.parse(text);
        } catch {
          throw new Trouble(`${who} sent an answer that I cannot read.`, 'odd');
        }
      },
    };
  } catch (e) {
    if (late) throw slow(who);
    if (signal?.aborted) throw Object.assign(new Trouble('Stopped.', 'stopped'), { name: 'Aborted' });
    throw explain(e, who);
  } finally {
    clearTimeout(timer);
    ctl.abort(); // lets go of what was left unread
    signal?.removeEventListener('abort', stop);
  }
}

/** A connection that speaks in lines, as mail servers do. */
class Wire {
  /** @param extra options for the encryption, such as a certificate to trust; only tests need them */
  constructor({ host, port, secure = true, who = host, wait = WAIT_MS, extra = {} }) {
    Object.assign(this, { host, port, secure, who, wait, extra });
    this.held = Buffer.alloc(0);
    this.waiting = null;
    this.failed = null;
  }

  async open() {
    const plain = !this.secure && tcp.connect({ host: this.host, port: this.port });
    await this.take(plain || this.encrypted({ host: this.host, port: this.port }), plain ? 'connect' : 'secureConnect');
    return this;
  }

  encrypted(options) {
    const name = tcp.isIP(this.host) ? {} : { servername: this.host };
    return tls.connect({ minVersion: 'TLSv1.2', ...name, ...options, ...this.extra });
  }

  /** From here on the same connection is encrypted. What came before that must not count any more. */
  async lock() {
    const { socket } = this;
    socket.removeAllListeners('data');
    this.held = Buffer.alloc(0);
    await this.take(this.encrypted({ socket, host: this.host }), 'secureConnect');
  }

  take(socket, ready) {
    this.socket = socket;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.break(slow(this.who)), this.wait);
      const lost = (e) => {
        clearTimeout(timer);
        this.break(e);
        reject(this.failed);
      };
      socket.once(ready, () => {
        clearTimeout(timer);
        resolve();
      });
      socket.on('data', (d) => {
        this.held = this.held.length ? Buffer.concat([this.held, d]) : d;
        this.waiting?.look();
      });
      socket.on('error', lost);
      socket.on('close', () => lost(new Trouble(`${this.who} ended the connection. Try again in a moment.`, 'offline')));
    });
  }

  break(e) {
    this.failed = this.failed || explain(e, this.who);
    this.socket?.destroy();
    this.waiting?.look();
  }

  /** Waits until `cut` finds what it needs in what has arrived. It gives [the piece, bytes used], or null. */
  until(cut, wait = this.wait) {
    return new Promise((resolve, reject) => {
      const end = (fn, v) => {
        clearTimeout(timer);
        this.waiting = null;
        fn(v);
      };
      const timer = setTimeout(() => {
        this.break(slow(this.who));
      }, wait);
      this.waiting = {
        look: () => {
          const got = cut(this.held);
          if (got) {
            this.held = this.held.subarray(got[1]);
            return end(resolve, got[0]);
          }
          if (this.failed) return end(reject, this.failed);
          if (this.held.length > MOST_BYTES) this.break(new Trouble(`${this.who} sent more than I can take in at once.`));
        },
      };
      this.waiting.look();
    });
  }

  line(wait) {
    let from = 0;
    return this.until((held) => {
      const at = held.indexOf('\r\n', from);
      if (at >= 0) return [held.subarray(0, at), at + 2];
      from = Math.max(0, held.length - 1);
      return null;
    }, wait);
  }

  bytes(n, wait) {
    if (n > MOST_BYTES) return Promise.reject(new Trouble(`${this.who} sent more than I can take in at once.`));
    return this.until((held) => (held.length >= n ? [Buffer.from(held.subarray(0, n)), n] : null), wait);
  }

  send(data) {
    if (this.failed) throw this.failed;
    this.socket.write(data);
  }

  close() {
    this.failed = this.failed || new Trouble(`The connection to ${this.who} is closed.`, 'offline');
    this.socket?.destroy();
  }
}

module.exports = { Trouble, Wire, request, explain, safeUrl, WAIT_MS };
