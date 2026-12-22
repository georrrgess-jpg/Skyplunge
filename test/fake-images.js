'use strict';
// A stand-in for OpenAI's image generation on this machine. It speaks the
// documented event stream: partial pictures, the finished one, and errors.
const http = require('http');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The smallest PNG there is, for tests that do not look at the picture.
const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** @param options picture(body, stage) gives base64; delay in ms between events */
async function start({ picture = () => DOT, delay = 5 } = {}) {
  const fake = { asked: [], next: [], delay, open: 0, dropped: 0 }; // next: answers other than a picture, one per request
  const server = http.createServer(async (req, res) => {
    let text = '';
    for await (const c of req) text += c;
    const body = JSON.parse(text || '{}'), edit = req.url === '/v1/images/edits';
    fake.asked.push({ url: req.url, auth: req.headers.authorization, ...body });
    fake.open++;
    let gone = false;
    res.on('close', () => { fake.open--; if (!res.writableEnded) (gone = true), fake.dropped++; });
    const answer = fake.next.shift() || fake.always?.(body);
    if (answer?.drop) return req.socket.destroy();
    if (answer?.status) {
      res.writeHead(answer.status, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: answer.error }));
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const kind = edit ? 'image_edit' : 'image_generation';
    const send = (e) => gone || res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    for (let i = 0; i < (body.partial_images || 0); i++) {
      await sleep(fake.delay);
      send({ type: `${kind}.partial_image`, partial_image_index: i, b64_json: await picture(body, i) });
    }
    await sleep(fake.delay);
    if (answer?.error) return send({ type: 'error', error: answer.error }), res.end();
    if (answer?.hang) return;
    const out = { low: 196, medium: 400, high: 1700 }[body.quality] + 100 * (body.partial_images || 0);
    send({ type: `${kind}.completed`, b64_json: await picture(body, 'done'), usage: { input_tokens: 150 + (edit ? 1000 : 0), output_tokens: out, total_tokens: 0, input_tokens_details: { text_tokens: 150, image_tokens: edit ? 1000 : 0 } } });
    res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  fake.base = `ws://127.0.0.1:${server.address().port}`;
  fake.close = () => (server.closeAllConnections(), new Promise((r) => server.close(r)));
  return fake;
}

module.exports = { start, DOT };
