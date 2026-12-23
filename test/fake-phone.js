'use strict';
// A stand-in for a full-duplex voice session over a WebSocket, after OpenAI's reference for
// /v1/live/sessions: it wants session.start first, goes by the sound it gets, stops talking when
// it is spoken over, asks for work without saying what, takes context in three ways, counts its
// seconds and says goodbye. It is as strict as the real one is described to be. What it cannot
// show is how well a real voice follows its instructions.
//
// line (fake.phone):
//   replies  for each time they have spoken: { say, delegate, first, after, deafTo } or a string to say;
//            nothing in the list and it stays quiet. `first` says it before delegating, `deafTo` talks on through the next voice
//   heard    what it writes down of each of those times
//   refuse   { code, message, param } or an HTTP status is not possible here: the start is refused
//   silent   it never answers the start   slow  ms until it is open   mute  it does not say what it is given
//   perSecond  how fast its seconds go by, for the bill
//   calls    every session: { start, told, heardMs, loudMs, spoken, bill, events, closed }
const VOICES = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'];
const FRAME_MS = 100, LEAD_MS = 200, LETTER_MS = 62; // it is a little ahead of what is heard
const ENDS_MS = 250, YIELDS_MS = 180, BYTES = 48;
const CLIENT = /^session\.(?:start|update|close|input_audio\.(?:append|mute|unmute)|(?:instructions|thinking|commentary)\.append|output_audio\.fixture\.play)$/;

function tone(ms, i) {
  const pcm = Buffer.alloc(Math.round(ms * BYTES) & ~1);
  for (let k = 0; k < pcm.length / 2; k++) pcm.writeInt16LE(Math.round(5000 * Math.sin((k + i * 2400) / 15)), k * 2);
  return pcm;
}
const loud = (pcm) => {
  for (let i = 0; i + 1 < pcm.length; i += 20) if (Math.abs(pcm.readInt16LE(i)) > 800) return true;
  return false;
};

function phone(ws, send, line, req) {
  const call = { start: null, told: [], heardMs: 0, loudMs: 0, spoken: [], cut: [], bill: 0, events: [], closed: '', key: req.headers.authorization, ws, tasks: [], openedAt: 0 };
  line.calls.push(call);
  let n = 0, started = false, ending = false, voice = 0, hush = 0, turn = false, speech = null, queue = [], clock = null;
  const emit = (type, more = {}) => {
    call.events.push(type);
    send({ type, event_id: `event_${++n}`, ...more });
  };
  const wrong = (code, message, param, id) => emit('error', { error: { type: 'invalid_request_error', code, message, ...(param ? { param } : {}), ...(id ? { client_event_id: id } : {}) } });
  const at = () => Math.round(call.heardMs);
  const seconds = () => Math.ceil(((Date.now() - call.openedAt) / 1000) * (line.perSecond || 1));

  /** Says it in pieces, a little faster than it is heard, until it is spoken over. */
  function say(text, { through = false } = {}) {
    if (speech) return void queue.push({ text, through });
    const words = text.split(/(?<=\s)/), mine = (speech = { text, said: '', stop: false, through });
    call.spoken.push(mine);
    const total = Math.max(300, text.length * LETTER_MS), begin = Date.now(), from = at();
    let ms = 0, i = 0;
    const step = () => {
      if (mine.stop || ending || ws.readyState !== 1) return over();
      while (ms < total && ms < Date.now() - begin + LEAD_MS) {
        const piece = Math.min(FRAME_MS, total - ms);
        while (i < words.length && (i / words.length) * total <= ms) {
          mine.said += words[i];
          emit('session.output_transcript.delta', { delta: words[i++], start_ms: from + ms, end_ms: from + ms + piece });
        }
        emit('session.output_audio.delta', { delta: tone(piece, ms / FRAME_MS).toString('base64') });
        ms += piece;
      }
      if (ms >= total) return over();
      setTimeout(step, 30);
    };
    const over = () => {
      speech = null;
      if (mine.stop) queue = [];
      const next = queue.shift();
      if (next) say(next.text, next);
    };
    step();
  }
  function delegate() {
    const id = `del_${line.calls.length}_${call.tasks.length + 1}`;
    call.tasks.push({ id, at: Date.now() });
    emit('session.delegation.created', { offset_ms: at(), delegation: { id, type: 'delegation', target: 'client' } });
  }
  function spoke() {
    const words = line.heard.shift();
    if (words) emit('session.input_transcript.delta', { delta: words, start_ms: Math.max(0, at() - 900), end_ms: at() });
    const next = line.replies.shift();
    const reply = typeof next === 'string' ? { say: next } : next;
    if (!reply) return;
    setTimeout(() => {
      if (reply.first) say(reply.first);
      if (reply.delegate) setTimeout(delegate, reply.first ? 250 : 0);
      if (reply.say) say(reply.say, { through: reply.through });
    }, reply.after ?? 150);
  }
  call.delegate = delegate;
  call.say = say;
  call.drop = () => ws.terminate();
  call.end = (reason) => finish(reason);
  function finish(reason) {
    if (ending) return;
    ending = true;
    clearInterval(clock);
    call.bill = seconds();
    call.closed = reason;
    emit('session.closed', { reason, usage: { seconds: call.bill }, session: { id: 'live_1' } });
    ws.close();
  }

  ws.on('close', () => {
    clearInterval(clock);
    ending = true;
    call.closed ||= 'dropped';
  });
  ws.on('message', (d) => {
    const m = JSON.parse(d), id = m.event_id;
    if (ending) return;
    if (!CLIENT.test(m.type)) return wrong('unknown_event', `Unknown event: ${m.type}`, 'type', id);
    if (!call.start) {
      if (m.type !== 'session.start') return wrong('session_not_started', 'Send session.start first.', undefined, id);
      const s = (call.start = m.session);
      if (line.silent) return;
      const parts = (s.input || []).flatMap((i) => i.content);
      const kind = (i) => (i.role === 'assistant' ? 'output_text' : 'input_text');
      if (line.refuse) wrong(line.refuse.code, line.refuse.message || 'No.', line.refuse.param, id);
      else if (!/^gpt-live-/.test(s.model || '')) wrong('invalid_model', 'No such model.', 'session.model', id);
      else if (!VOICES.includes(s.audio?.output?.voice) || line.noVoice === s.audio.output.voice) wrong('invalid_value', 'Unknown voice.', 'session.audio.output.voice', id);
      else if (s.audio.format.type !== 'audio/pcm' || s.audio.format.rate !== 24000) wrong('invalid_value', 'Unknown format.', 'session.audio.format', id);
      else if ((s.input || []).length > 128 || parts.length !== (s.input || []).length || s.input.some((i) => i.type !== 'message' || i.content[0].type !== kind(i) || !i.content[0].text)) wrong('invalid_value', 'Bad input.', 'session.input', id);
      else if (s.delegation?.type !== 'client' || !(s.delegation.acknowledgement_delay_ms <= 800)) wrong('invalid_value', 'Bad delegation.', 'session.delegation', id);
      else {
        return void setTimeout(() => {
          if (ending) return; // they have hung up already
          started = true;
          call.openedAt = Date.now();
          emit('session.started', { client_event_id: id, session: { id: 'live_1', status: 'active', expires_at: Math.round(Date.now() / 1000) + 3600 } });
          clock = setInterval(() => emit('session.usage.updated', { usage: { seconds: seconds() }, context_window: { usage_ratio: 0.01 } }), 1000);
        }, line.slow ?? 40);
      }
      return void ws.close();
    }
    if (!started) return wrong('session_not_started', 'Wait for session.started.', undefined, id);
    if (m.type === 'session.close') return finish('close_requested');
    if (m.type === 'session.input_audio.append') {
      const pcm = Buffer.from(m.audio || '', 'base64');
      if (!pcm.length || pcm.length % 2) return wrong('invalid_audio', 'Bad audio.', 'audio', id);
      const ms = pcm.length / BYTES;
      call.heardMs += ms;
      if (loud(pcm)) {
        call.loudMs += ms;
        voice += ms;
        hush = 0;
        turn = true;
        if (speech && !speech.through && voice >= (line.yields ?? YIELDS_MS) && !speech.stop) {
          speech.stop = true;
          call.cut.push({ text: speech.said, at: Date.now() });
        }
      } else {
        hush += ms;
        if (turn && hush >= ENDS_MS) {
          turn = false;
          voice = 0;
          spoke();
        }
      }
      return;
    }
    const how = /^session\.(instructions|thinking|commentary)\.append$/.exec(m.type)?.[1];
    if (!how) return wrong('unsupported', `Not here: ${m.type}`, 'type', id);
    if (!('delegation_id' in m)) return wrong('missing_required_parameter', 'delegation_id is required.', 'delegation_id', id);
    if (m.delegation_id !== null && !call.tasks.some((t) => t.id === m.delegation_id)) return wrong('invalid_delegation', 'Unknown delegation.', 'delegation_id', id);
    if (typeof m.content !== 'string' || m.content.length > 2000) return wrong('string_above_max_length', 'Too long.', 'content', id);
    if (line.rejects?.test(m.content)) return wrong('rejected', 'Not now.', 'content', id);
    call.told.push({ how, text: m.content, task: m.delegation_id, at: Date.now() });
    emit(`session.${how}.appended`, { client_event_id: id, start_ms: at(), end_ms: at() + 40 });
    const inside = /<content>([^]*?)<\/content>/.exec(m.content);
    if (how === 'commentary' && !line.mute) setTimeout(() => say(inside ? inside[1] : m.content), 120);
  });
}

module.exports = { phone };
