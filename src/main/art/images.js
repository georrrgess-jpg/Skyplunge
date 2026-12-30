'use strict';
// The line to OpenAI's image generation: sends a commission, shows the picture
// while it forms, and says what it cost. Only what the caller hands over is
// sent; nothing here looks at the screen.
const http = require('http');
const https = require('https');
const { ApiError, friendly } = require('../openai');

// The cheapest first; the second when this account may not use the first.
const MODELS = ['gpt-image-2.5-flare', 'gpt-image-2.6-flare'];
// USD per 1M tokens, the same for all, and what one picture comes to (1024x1024) for asking beforehand:
// estimates, since the second model spends more tokens on a picture. What is counted is what the reply says.
const TOKENS = { text: 5, image: 8, out: 30 };
const EACH = {
  'gpt-image-2.5-flare': { low: 0.006, medium: 0.013, high: 0.053 },
  'gpt-image-2.6-flare': { low: 0.025, medium: 0.043, high: 0.17 },
};
const PARTIAL_USD = 0.003; // each look at the unfinished picture
const GLANCES = { low: 0, medium: 0, high: 1 }; // so often one may look: only the best quality takes so long that it is worth a fifth of the price of a picture
const LONGEST_MS = 180e3, SILENT_MS = 100e3, LARGEST = 48e6;

/** What a request will come to, near enough to ask before spending. */
function priceOf({ quality = 'medium', n = 1, inputs = 0, size = [1024, 1024] }, model = MODELS[0]) {
  const area = Math.max(1, (size[0] * size[1]) / 1572864); // up to 1536x1024 they cost about the same
  return n * (EACH[model][quality] * area + (GLANCES[quality] || 0) * PARTIAL_USD * (n > 1 ? 0 : 1) + 0.0015 + inputs * 0.008);
}
function costOf(usage) {
  const d = usage?.input_tokens_details || {}, all = usage?.input_tokens || 0;
  const image = d.image_tokens || 0, text = d.text_tokens ?? all - image;
  return (text * TOKENS.text + image * TOKENS.image + (usage?.output_tokens || 0) * TOKENS.out) / 1e6;
}

function agent() {
  const url = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (!url) return undefined;
  const { HttpsProxyAgent } = require('https-proxy-agent');
  return new HttpsProxyAgent(url);
}

/** Why a picture could not be made, in words for the user. */
function explain(status, error = {}) {
  const code = error.code || error.type || '', text = String(error.message || '');
  if (code === 'moderation_blocked' || /safety system|content policy|moderation/i.test(text)) return new ApiError('OpenAI does not allow that picture. Try describing it differently.', 'blocked');
  if (status === 404 || code === 'model_not_found' || (status === 403 && code !== 'unsupported_country_region_territory') || /must be verified|does not have access/i.test(text)) return new ApiError('This OpenAI account cannot make pictures yet.', 'noaccess');
  return friendly(status, code, text);
}

/** Sends one request and reads its events. @returns the finished event */
function post(path, body, key, { signal, onEvent, timeout = LONGEST_MS }) {
  return new Promise((resolve, reject) => {
    const base = process.env.BOB_API_BASE; // a stand-in server on this machine, in tests
    const url = new URL(path, base ? base.replace(/^ws/, 'http') : 'https://api.openai.com');
    const data = Buffer.from(JSON.stringify(body));
    let over = false, last = null;
    const end = (fn, v) => {
      if (over) return;
      over = true;
      clearTimeout(limit);
      signal?.removeEventListener('abort', stop);
      fn(v);
      req.destroy();
    };
    const fail = (e) => end(reject, e);
    const stop = () => fail(Object.assign(new Error('stopped'), { name: 'AbortError', code: 'stopped' }));
    const limit = setTimeout(() => fail(new ApiError('The picture took too long. Please try again.', 'timeout')), timeout);
    const req = (url.protocol === 'http:' ? http : https).request(url, {
      method: 'POST', agent: base ? undefined : agent(), headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'text/event-stream', 'Content-Length': data.length },
    }, (res) => {
      let text = '', size = 0;
      res.setEncoding('utf8');
      const stream = /event-stream/.test(res.headers['content-type'] || '');
      const read = (block) => {
        const line = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!line || line === '[DONE]') return;
        let e;
        try { e = JSON.parse(line); } catch { return; }
        if (e.type === 'error' || e.error) return fail(explain(res.statusCode === 200 ? 500 : res.statusCode, e.error || e));
        if (/\.completed$/.test(e.type)) last = e;
        onEvent?.(e);
        if (last) end(resolve, last);
      };
      res.on('data', (chunk) => {
        if ((size += chunk.length) > LARGEST) return fail(new ApiError('The picture was too large.', 'large'));
        text += chunk;
        if (!stream) return;
        for (let i; (i = text.search(/\r?\n\r?\n/)) >= 0; ) {
          const block = text.slice(0, i);
          text = text.slice(i).replace(/^\r?\n\r?\n/, '');
          read(block.replace(/\r/g, ''));
          if (over) return;
        }
      });
      res.on('end', () => {
        if (over) return;
        if (stream && text.trim()) read(text.replace(/\r/g, ''));
        if (over) return;
        let json = {};
        try { json = JSON.parse(text); } catch {}
        if (res.statusCode !== 200) return fail(explain(res.statusCode, json.error));
        if (json.data?.[0]?.b64_json) return end(resolve, { b64_json: json.data[0].b64_json, usage: json.usage });
        fail(new ApiError('The picture did not arrive completely. Please try again.', 'broken'));
      });
      res.on('error', () => fail(new ApiError('The connection broke while the picture was being made.', 'network')));
    });
    req.setTimeout(SILENT_MS, () => fail(new ApiError('The picture took too long. Please try again.', 'timeout')));
    req.on('error', () => fail(new ApiError("Can't reach OpenAI. Check your internet connection.", 'network')));
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop);
    req.end(data);
  });
}

const PNG = 'data:image/png;base64,', JPEG = 'data:image/jpeg;base64,';

class ImageMaker {
  constructor({ getKey, onCost = () => {}, session }) {
    this.getKey = getKey;
    this.session = session;
    this.onCost = onCost;
    this.denied = new Set(); // models this account may not use, until the key changes
    this.key = null;
  }

  get model() {
    if (this.getKey() !== this.key) {
      this.key = this.getKey();
      this.denied.clear();
    }
    return this.key ? MODELS.find((m) => !this.denied.has(m)) || null : null;
  }

  price(job) {
    return priceOf(job, this.model || MODELS[0]);
  }

  /**
   * Makes one picture.
   * @param job prompt, size [w, h], quality, background, images (data URLs to work from), glances
   * @param agree(model) asks whether to go on with a dearer model, once this account turns out not to have the cheap one
   * @returns { image: data URL, model, usd }
   */
  async make({ prompt, size = [1024, 1024], quality = 'medium', background = 'opaque', images = [], glances = GLANCES[quality] || 0 }, { signal, onPartial, agree, onCost = () => {} } = {}) {
    let tries = 0, bare = false;
    const session = this.session?.(), paid = (usd) => (onCost(usd), this.onCost(usd, session));
    for (;;) {
      const model = this.model;
      if (!model) throw new ApiError(this.key ? 'This OpenAI account cannot make pictures yet.' : 'There is no OpenAI key yet.', this.key ? 'noaccess' : 'nokey');
      const clear = background === 'transparent' && !bare, format = clear || quality === 'high' ? 'png' : 'jpeg';
      const body = {
        model, prompt: `${prompt}${bare && background === 'transparent' ? '\nPlain pure white background.' : ''}`.slice(0, 31000), size: size.join('x'), quality, n: 1,
        background: clear ? 'transparent' : 'opaque', output_format: format, ...(format === 'jpeg' ? { output_compression: 92 } : {}), stream: true, partial_images: glances,
        ...(images.length ? { images: images.slice(0, 4).map((image_url) => ({ image_url })) } : {}),
      };
      let seen = 0;
      try {
        const done = await post(images.length ? '/v1/images/edits' : '/v1/images/generations', body, this.key, {
          signal,
          onEvent: (e) => {
            if (!/partial_image$/.test(e.type) || !e.b64_json) return;
            seen++;
            onPartial?.((format === 'png' ? PNG : JPEG) + e.b64_json, seen);
          },
        });
        const usd = done.usage ? costOf(done.usage) : priceOf({ quality, size, inputs: images.length }, model);
        paid(usd);
        return { image: (format === 'png' ? PNG : JPEG) + done.b64_json, model, usd };
      } catch (e) {
        // What was begun is paid for, also when nobody waits for it any more.
        if (seen || e.code === 'stopped' || e.code === 'timeout') paid(priceOf({ quality, size, inputs: images.length }, model));
        if (e.code === 'noaccess') {
          this.denied.add(model);
          if (this.model && agree && !(await agree(this.model))) throw new ApiError('Okay, I won’t.', 'refused');
        }
        else if (/background/i.test(e.message) && background === 'transparent' && !bare) bare = true;
        else if (!seen && !tries++ && (e.code === 'network' || /^5\d\d$|server_error/.test(e.code))) await pause(600, signal);
        else throw e;
      }
    }
  }
}
const pause = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => (clearTimeout(t), reject(Object.assign(new Error('stopped'), { name: 'AbortError', code: 'stopped' }))), { once: true });
});

module.exports = { ImageMaker, MODELS, priceOf, costOf, explain, GLANCES };
