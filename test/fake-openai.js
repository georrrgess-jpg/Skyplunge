'use strict';
// A stand-in for OpenAI on this machine, for tests that need no key. It
// follows the message shapes in OpenAI's own SDK and the transcript timing
// measured in live runs. Point the app at it with BOB_API_BASE.
const { WebSocketServer } = require('ws');
const { phone } = require('./fake-phone');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function start({ onResponse } = {}) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((r) => server.once('listening', r));
  const fake = {
    base: `ws://127.0.0.1:${server.address().port}`,
    said: [], stallAfter: Infinity, cancelled: [], sessions: [], problems: [],
    voiceDelay: 60, voiceBroken: false, transcriptOf: (t) => t,
    phone: { replies: [], heard: [], calls: [] }, // the live voice, see fake-phone.js
    ears: null, // (transcription) => the error with which OpenAI turns these settings down, or null
    heard: [], // what the next spoken turns will be transcribed as
    pieces: { delay: 300, refuse: false, hears: null, sound: [], committed: 0 }, // the thrifty way of that, see listen.js: hears(seconds) gives the words of a piece
    close: () => new Promise((r) => {
      for (const c of server.clients) c.terminate();
      server.close(r);
    }),
  };

  server.on('connection', (ws, req) => {
    const send = (e) => ws.readyState === 1 && ws.send(JSON.stringify(e));
    if (req.url.includes('intent=transcription')) return listen(ws, send);
    if (req.url === '/v1/live/sessions') return phone(ws, send, fake.phone, req);
    if (req.url.startsWith('/v1/realtime?model=')) return speak(ws, send);
    return think(ws, send);
  });

  function speak(ws, send) {
    let n = 0;
    const live = new Set();
    ws.on('message', async (d) => {
      const m = JSON.parse(d);
      if (m.type === 'session.update') return void fake.sessions.push(m.session);
      if (m.type === 'response.cancel') {
        fake.cancelled.push(m.response_id);
        return void live.delete(m.response_id);
      }
      if (m.type !== 'response.create') return void fake.problems.push(m.type);
      const id = `resp_${++n}`;
      const text = /<line>(.*)<\/line>/s.exec(m.response.input[0].content[0].text)[1];
      fake.said.push(text);
      if (fake.voiceBroken) return send({ type: 'error', error: { code: 'model_not_found', message: 'nope' } });
      live.add(id);
      send({ type: 'response.created', response: { id, metadata: m.response.metadata, status: 'in_progress' } });
      await sleep(fake.voiceDelay);
      const pieces = Math.max(2, Math.round(text.length / 4)); // about 75 ms of sound per letter pair
      let made = 0;
      for (let i = 0; i < pieces && live.has(id); i++, made++) {
        if (i >= fake.stallAfter) return;
        const pcm = Buffer.alloc(24000 * 2 * 0.2);
        for (let k = 0; k < pcm.length / 2; k++) pcm.writeInt16LE(Math.round(6000 * Math.sin((k + i * 4800) / 18)), k * 2);
        send({ type: 'response.output_audio.delta', response_id: id, delta: pcm.toString('base64') });
        await sleep(12);
      }
      const usage = { input_tokens: 120, output_tokens: 40, input_token_details: { cached_tokens: 0 }, output_token_details: { audio_tokens: 34, text_tokens: 6 } };
      // As it is billed: a token for each 50 ms of sound that was made, whether anybody heard it or not. Bob speaks about 14 letters a second.
      if (fake.realBills) Object.assign(usage.output_token_details, { audio_tokens: Math.round((text.length * 71 * made) / pieces / 50), text_tokens: Math.round(text.length / 4) });
      if (live.delete(id)) {
        send({ type: 'response.output_audio_transcript.done', response_id: id, transcript: fake.transcriptOf(text) });
        send({ type: 'response.done', response: { id, status: 'completed', usage } });
      } else send({ type: 'response.done', response: { id, status: 'cancelled', usage } });
    });
  }

  function listen(ws, send) {
    let turns = 0, bytes = 0, turn = null, thrifty = false, deaf = false;
    const delta = (id, text) => send({ type: 'conversation.item.input_audio_transcription.delta', item_id: id, delta: text });
    ws.on('message', async (d) => {
      const m = JSON.parse(d);
      if (m.type === 'session.update') {
        const { transcription } = m.session.audio.input, no = fake.ears?.(transcription);
        thrifty = transcription.model === 'gpt-transcribe';
        if (no) return void ((deaf = true), send({ type: 'error', error: { type: 'invalid_request_error', ...no } }));
        if (thrifty && fake.pieces.refuse) send({ type: 'error', error: { code: 'model_not_found', message: 'No such model for you.' } });
        else send({ type: 'session.updated', session: m.session });
        return;
      }
      if (deaf) return; // without settings nothing is written down
      if (thrifty) return piece(m);
      if (m.type === 'input_audio_buffer.append') {
        if (!bytes) turn = begin();
        bytes += Buffer.byteLength(m.audio, 'base64');
        return;
      }
      if (m.type === 'input_audio_buffer.clear') return void (bytes = 0);
      if (m.type !== 'input_audio_buffer.commit') return;
      bytes = 0;
      const t = turn || begin();
      turn = null;
      t.committed();
    });
    // Nothing is written before a piece is committed, and then all of it at once.
    async function piece(m) {
      const { pieces } = fake;
      if (m.type === 'input_audio_buffer.append') bytes += Buffer.byteLength(m.audio, 'base64');
      if (m.type === 'input_audio_buffer.clear') bytes = 0;
      if (m.type !== 'input_audio_buffer.commit' || pieces.refuse) return;
      const seconds = bytes / 48000, id = `piece_${++turns}`;
      bytes = 0;
      if (seconds < 0.1) return send({ type: 'error', error: { code: 'input_audio_buffer_commit_empty', message: 'too small' } });
      pieces.sound.push(seconds);
      pieces.committed++;
      send({ type: 'input_audio_buffer.committed', item_id: id });
      const next = pieces.hears ? pieces.hears(seconds, ws) : fake.heard.shift() ?? 'Hello.', { text, delay = pieces.delay } = typeof next === 'string' ? { text: next } : next;
      await sleep(delay);
      send({ type: 'conversation.item.input_audio_transcription.delta', item_id: id, delta: text });
      send({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: text });
    }
    // Words trail the voice; the last two arrive after the turn has ended.
    function begin() {
      const next = fake.heard.shift() ?? 'Hello.';
      const { text, final = text, pace = 190 } = typeof next === 'string' ? { text: next } : next;
      const id = `item_${++turns}`;
      const words = text.split(/(?<=\s)/);
      const tail = words.splice(Math.max(1, words.length - 2));
      let committed;
      const ended = new Promise((r) => (committed = r));
      (async () => {
        let done = false;
        ended.then(() => (done = true));
        await Promise.race([sleep(700), ended]);
        for (const w of words) {
          delta(id, w);
          if (!done) await Promise.race([sleep(pace), ended]);
        }
        await ended;
        await sleep(110);
        for (const w of tail) {
          delta(id, w);
          await sleep(70);
        }
        await sleep(310);
        send({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: final });
      })();
      return { committed };
    }
  }

  function think(ws, send) {
    let n = 0;
    ws.on('message', async (d) => {
      const m = JSON.parse(d);
      if (m.type !== 'response.create') return;
      const id = `r_${++n}`, stream_id = m.stream_id;
      const works = m.tools?.some((t) => t.type === 'custom'); // the job lane; questions get plain text
      const text = (await onResponse?.(m)) ?? (works ? 'done Okay.\n' : 'Paris is the capital of France. It has about two million people.');
      await sleep(400);
      for (const part of text.match(/[\s\S]{1,6}/g)) {
        send({ type: works ? 'response.custom_tool_call_input.delta' : 'response.output_text.delta', stream_id, delta: part });
        await sleep(6);
      }
      const output = works ? { type: 'custom_tool_call', call_id: `c_${n}`, name: 'do', input: text } : { type: 'message', content: [{ type: 'output_text', text }] };
      send({ type: 'response.completed', stream_id, response: { id, usage: { input_tokens: 2000, output_tokens: 30 }, output: [output] } });
    });
  }
  return fake;
}

module.exports = { start };
