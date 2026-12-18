// Live WebRTC, automatic start, no standby or additional backend models.
// https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live
export function liveCost(seconds: number, videoSeconds: number, created: boolean) {
  if (!created) return 0;
  const centSeconds = Math.max(15, seconds) * 5 + Math.max(0, videoSeconds) * 2;
  return centSeconds / 6000;
}

export function timeLabel(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map(n => String(n).padStart(2, '0')).join(':');
}

export class LiveClock {
  created = false;
  private started: number | null = null;
  private sampleAt = 0;
  private reported = 0;
  private videoSince: number | null = null;
  private videoMs = 0;

  start(now: number) {
    if (this.started !== null) return;
    this.created = true;
    this.started = this.sampleAt = now;
  }

  usage(value: unknown, now: number) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false;
    this.reported = value;
    this.sampleAt = now;
    return true;
  }

  video(on: boolean, now: number) {
    if (on) this.videoSince ??= now;
    else if (this.videoSince !== null) {
      this.videoMs += now - this.videoSince;
      this.videoSince = null;
    }
  }

  read(now: number) {
    const seconds = this.started === null ? 0 : this.reported + (now - this.sampleAt) / 1000;
    const videoSeconds = (this.videoMs + (this.videoSince === null ? 0 : now - this.videoSince)) / 1000;
    return { seconds, videoSeconds, cost: liveCost(seconds, videoSeconds, this.created) };
  }
}

export type Line = { who: 'Você' | 'GPT-Live'; start: number; end: number; text: string };
type Fragment = { type?: unknown; event_id?: unknown; delta?: unknown; start_ms?: unknown; end_ms?: unknown };

// Live has no turn-completed event. Keep simultaneous speakers independent,
// merge adjacent fragments by media time and preserve whitespace verbatim.
export class Transcript {
  private ids = new Set<string>();
  private fragments: Line[] = [];

  add(event: Fragment) {
    const { type, event_id, delta, start_ms: start, end_ms: end } = event;
    if (type !== 'session.input_transcript.delta' && type !== 'session.output_transcript.delta') return;
    if (typeof delta !== 'string' || !delta || typeof start !== 'number' || typeof end !== 'number' ||
        !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return;
    if (typeof event_id === 'string') {
      if (this.ids.has(event_id)) return;
      this.ids.add(event_id);
    }
    const who = type === 'session.input_transcript.delta' ? 'Você' : 'GPT-Live';
    const list = this.fragments;
    let i = list.length;
    while (i && list[i - 1].start > start) i--;
    list.splice(i, 0, { who, start, end, text: delta });
    return true;
  }

  lines() {
    const rows: Line[] = [];
    const last: Partial<Record<Line['who'], Line>> = {};
    for (const part of this.fragments) {
      const previous = last[part.who];
      if (previous && part.start - previous.end < 1250) {
        previous.text += part.text;
        previous.end = Math.max(previous.end, part.end);
      } else {
        last[part.who] = { ...part };
        rows.push(last[part.who]!);
      }
    }
    return rows;
  }
}

// Difference between transcript intervals, not browser playback latency.
export function replyGap(previous: Line | undefined, current: Line) {
  if (previous?.who !== 'Você' || current.who !== 'GPT-Live' || current.start < previous.end) return null;
  return Math.round(current.start - previous.end);
}

// Prefer the transport's selected pair. An unused candidate is not a sample.
export function roundTrip(stats: RTCStatsReport): number | null {
  let active: string | undefined;
  let nominated: number | null = null;
  stats.forEach(s => { if (s.type === 'transport' && s.selectedCandidatePairId) active = s.selectedCandidatePairId; });
  stats.forEach(s => {
    if (s.type !== 'candidate-pair' || s.state !== 'succeeded' || !(active ? s.id === active : s.nominated)) return;
    if (Number.isFinite(s.currentRoundTripTime) && s.currentRoundTripTime >= 0) {
      nominated = Math.round(s.currentRoundTripTime * 1000);
    }
  });
  return nominated;
}

export function gatewayConfig(origin: string, token: string) {
  let url: URL;
  try { url = new URL(origin); } catch { throw new Error('Informe o endereço do servidor de sessão.'); }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Use apenas a origem HTTPS do seu servidor ou HTTP em localhost, sem caminho ou parâmetros.');
  }
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token) || /^sk-/i.test(token)) {
    throw new Error('Use o token temporário exibido pelo servidor. A chave da OpenAI é exclusiva do terminal.');
  }
  return { url: url.origin + '/session', token, local };
}
