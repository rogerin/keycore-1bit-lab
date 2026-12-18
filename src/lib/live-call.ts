import { LiveClock, Transcript, roundTrip, type Line } from './live-metrics.ts';
import { exampleAnswer, exchange, localSdp, runExample, type Gateway } from './live-transport.ts';

export type Source = 'camera' | 'screen';
export type CallState = {
  phase: 'idle' | 'connecting' | 'active' | 'closing' | 'ended';
  message: string; error: string;
  mic: boolean; source: Source | null; videoAccepted: boolean;
  pending: boolean; blockedAudio: boolean; confirmed: boolean; previewOnly: boolean;
  seconds: number; videoSeconds: number; cost: number; rtt: number | null;
  lines: Line[];
};
export const initialCall: CallState = {
  phase: 'idle', message: '', error: '', mic: false, source: null,
  videoAccepted: false, pending: false, blockedAudio: false, confirmed: false, previewOnly: false,
  seconds: 0, videoSeconds: 0, cost: 0, rtt: null, lines: [],
};

function mediaMessage(device: string, error: unknown) {
  if (error instanceof DOMException && error.name === 'NotAllowedError')
    return 'Acesso a ' + device + ' recusado ou cancelado. Confira as permissões do navegador.';
  return 'Não foi possível iniciar ' + device + '. Confira se o dispositivo está disponível.';
}

export class LiveCall {
  private abort = new AbortController();
  private peer?: RTCPeerConnection;
  private example?: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private closePreview?: () => void;
  private exampleSignal = new AbortController();
  private mic?: MediaStreamTrack;
  private sender?: RTCRtpTransceiver;
  private visual?: MediaStreamTrack;
  private voice?: RTCRtpTransceiver;
  private context?: AudioContext;
  private meters: AnalyserNode[] = [];
  private samples = new Uint8Array(256);
  private clock = new LiveClock();
  private transcript = new Transcript();
  private state = initialCall;
  private tick = 0;
  private deadline = 0;
  private disconnected = 0;
  private refreshText = false;

  private preview: HTMLVideoElement;
  private audio: HTMLAudioElement;
  private render: (s: CallState) => void;

  constructor(preview: HTMLVideoElement, audio: HTMLAudioElement, render: (s: CallState) => void) {
    this.preview = preview;
    this.audio = audio;
    this.render = render;
  }

  private patch(change: Partial<CallState>) {
    if (this.abort.signal.aborted) return;
    this.state = { ...this.state, ...change };
    this.render(this.state);
  }
  private expired = () => this.abort.signal.aborted || this.state.phase !== 'active';

  private meter(track: MediaStreamTrack) {
    try {
      if (!this.context) return;
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 256;
      this.context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
      this.meters.push(analyser);
    } catch { /* Audio playback doesn't depend on the optional meter. */ }
  }
  level() {
    let peak = 0;
    for (const meter of this.meters) {
      meter.getByteTimeDomainData(this.samples);
      for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample - 128) / 128);
    }
    return peak;
  }

  private async microphone() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) { throw new Error(mediaMessage('microfone', error)); }
    const track = stream.getAudioTracks()[0];
    if (this.abort.signal.aborted || this.state.phase === 'closing') { track.stop(); return; }
    this.mic = track;
    track.onended = () => {
      this.patch({ mic: false, error: 'O microfone foi desconectado.' });
      this.stop();
    };
    this.meter(track);
    this.patch({ mic: true });
    return track;
  }
  async mute() {
    if (this.expired() || this.state.pending) return;
    if (this.mic) {
      this.mic.enabled = !this.mic.enabled;
      this.patch({ mic: this.mic.enabled });
      return;
    }
    // The loopback starts without requesting microphone access.
    this.patch({ pending: true, error: '' });
    let track: MediaStreamTrack | undefined;
    try {
      track = await this.microphone();
      if (track) await this.voice?.sender.replaceTrack(track);
    } catch (error) {
      track?.stop();
      this.mic = undefined;
      this.patch({ error: mediaMessage('microfone', error), mic: false });
    } finally { this.patch({ pending: false }); }
  }
  async listen() {
    try { await this.audio.play(); this.patch({ blockedAudio: false }); }
    catch { if (!this.abort.signal.aborted) this.patch({ blockedAudio: true }); }
  }

  private send(event: object) {
    if (this.channel?.readyState !== 'open') return false;
    try { this.channel.send(JSON.stringify(event)); return true; } catch { return false; }
  }
  private tellSource(source: Source | null) {
    if (this.example || this.closePreview) return;
    const content = source ? 'A fonte agora é ' + (source === 'screen' ? 'a tela.' : 'a câmera.') +
      ' Use apenas os quadros novos para descrever a visão atual.' :
      'O vídeo foi desligado. As imagens anteriores são históricas. Você não vê mais a cena ao vivo.';
    this.send({ type: 'session.instructions.append', event_id: crypto.randomUUID(), delegation_id: null, content });
  }
  private clearVideo() {
    this.clock.video(false, performance.now());
    if (this.visual) this.visual.stop();
    this.visual = undefined;
    this.preview.srcObject = null;
    this.patch({ source: null });
  }
  private async unshare() {
    this.clearVideo();
    this.tellSource(null);
    try { await this.sender?.sender.replaceTrack(null); } catch { /* Capture already stopped. */ }
  }
  async share(source: Source) {
    if (this.expired() || this.state.pending || !this.state.videoAccepted) return;
    this.patch({ pending: true, error: '' });
    let next: MediaStreamTrack | undefined;
    try {
      if (this.state.source === source) { await this.unshare(); return; }
      // Must run in the user gesture, in particular for getDisplayMedia.
      const stream = source === 'camera'
        ? await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, facingMode: 'environment' }, audio: false })
        : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      next = stream.getVideoTracks()[0];
      if (this.expired()) { next.stop(); return; }
      await this.sender?.sender.replaceTrack(next);
      if (this.expired()) { next.stop(); return; }
      this.visual?.stop();
      this.visual = next;
      next.onended = () => { if (this.visual === next && !this.expired()) void this.unshare(); };
      if (next.readyState === 'ended') { await this.unshare(); return; }
      this.preview.srcObject = stream;
      this.clock.video(true, performance.now());
      this.tellSource(source);
      this.patch({ source });
    } catch (error) {
      next?.stop();
      this.patch({ error: mediaMessage(source === 'camera' ? 'câmera' : 'compartilhamento de tela', error) });
    } finally { this.patch({ pending: false }); }
  }

  // Browsers can hide all ICE candidates before microphone consent.
  // Keep the preview useful without prompting or inventing a network sample.
  private offlinePreview() {
    if (this.abort.signal.aborted || this.state.phase !== 'connecting') return;
    this.exampleSignal.abort();
    if (this.channel) this.channel.onmessage = this.channel.onclose = null;
    if (this.peer) this.peer.onconnectionstatechange = null;
    this.peer?.close();
    this.example?.close();
    this.peer = this.voice = this.sender = this.channel = undefined;
    this.closePreview = runExample(event => this.receive(JSON.stringify(event)), this.abort.signal);
  }

  async start(gateway?: Gateway) {
    const signal = this.abort.signal;
    this.patch({ phase: 'connecting' });
    try {
      if (!window.isSecureContext || !window.RTCPeerConnection) {
        if (!gateway) { this.offlinePreview(); return; }
        throw new Error('Abra o laboratório em HTTPS ou localhost com um navegador compatível com WebRTC.');
      }
      const peer = this.peer = new RTCPeerConnection();
      if (!gateway) {
        this.example = new RTCPeerConnection();
        this.deadline = window.setTimeout(() => this.offlinePreview(), 2500);
      }
      try {
        this.context = new AudioContext();
        void this.context.resume().catch(() => {});
      } catch { /* Optional meter. */ }
      peer.ontrack = ({ track }) => {
        if (track.kind !== 'audio' || this.example || signal.aborted) return;
        this.audio.srcObject = new MediaStream([track]);
        this.meter(track);
        void this.listen();
      };
      if (gateway) {
        const track = await this.microphone();
        if (!track || signal.aborted) return;
        peer.addTrack(track, new MediaStream([track]));
      } else {
        this.voice = peer.addTransceiver('audio', { direction: 'sendrecv' });
      }
      this.sender = peer.addTransceiver('video', { direction: 'sendonly' });
      const channel = this.channel = peer.createDataChannel('oai-events');
      channel.onmessage = ({ data }) => this.receive(data);
      channel.onclose = () => this.lost();
      peer.onconnectionstatechange = () => {
        window.clearTimeout(this.disconnected);
        if (peer.connectionState === 'failed') this.lost();
        if (peer.connectionState === 'disconnected')
          this.disconnected = window.setTimeout(() => this.lost(), 8000);
      };
      const negotiation = gateway ? signal : this.exampleSignal.signal;
      const sdp = await localSdp(peer, await peer.createOffer(), negotiation);
      negotiation.throwIfAborted();
      if (!/^a=candidate:/m.test(sdp)) {
        if (!gateway) { this.offlinePreview(); return; }
        throw new Error('O navegador não encontrou uma rota de rede WebRTC. Confira as permissões e a rede.');
      }
      if (gateway) this.deadline = window.setTimeout(() => {
        this.finish('Tempo esgotado. Verifique o servidor e a rede antes de tentar novamente.');
      }, 30000);
      const answer = gateway ? await exchange(gateway, sdp, signal) : await exampleAnswer(this.example!, sdp, this.exampleSignal.signal);
      if (signal.aborted || this.closePreview) return;
      this.clock.created = !!gateway;
      this.patch(this.clock.read(performance.now()));
      await peer.setRemoteDescription({ type: 'answer', sdp: answer });
    } catch (error) {
      if (!gateway) { this.offlinePreview(); return; }
      if (!signal.aborted) this.finish(error instanceof Error && !(error instanceof DOMException)
        ? error.message : 'Falha ao negociar mídia WebRTC. Verifique o navegador e a conexão.');
    }
  }

  private receive(raw: string) {
    if (this.abort.signal.aborted) return;
    let event;
    try { event = JSON.parse(raw); } catch { return; }
    const now = performance.now();
    switch (event?.type) {
      case 'session.started': {
        if (this.state.phase !== 'connecting') return;
        window.clearTimeout(this.deadline);
        this.clock.start(now);
        const videoAccepted = !this.peer || this.sender?.currentDirection === 'sendonly';
        this.patch({ phase: 'active', videoAccepted, previewOnly: !this.peer,
          message: !this.peer ? 'Prévia local sem conexão WebRTC. RTT indisponível.' : videoAccepted ? '' : 'Vídeo indisponível nesta conexão. O áudio continua ativo.' });
        let count = 0;
        this.tick = window.setInterval(() => {
          const delta = this.refreshText ? { lines: this.transcript.lines() } : {};
          this.refreshText = false;
          this.patch({ ...this.clock.read(performance.now()), ...delta });
          if (count++ % 5 === 0) void this.peer?.getStats().then(stats => this.patch({ rtt: roundTrip(stats) })).catch(() => {});
        }, 200);
        break;
      }
      case 'session.input_transcript.delta':
      case 'session.output_transcript.delta':
        if (this.transcript.add(event)) this.refreshText = true;
        break;
      case 'session.usage.updated':
        this.clock.usage(event.usage?.seconds, now);
        break;
      case 'session.delegation.created':
        if (event.delegation?.target === 'client' && event.delegation.id)
          this.send({ type: 'session.commentary.append', event_id: crypto.randomUUID(),
            delegation_id: event.delegation.id, content: 'Esta sessão não executa ações externas nem pesquisas. Posso conversar sobre a mídia compartilhada.' });
        break;
      case 'session.closed': {
        const confirmed = this.clock.usage(event.usage?.seconds, now);
        this.finish(confirmed ? '' : 'Uso final não confirmado. Confira o consumo no painel da OpenAI.', confirmed, now);
        break;
      }
      case 'error':
      case 'session.error':
        this.finish('O serviço reportou um erro na sessão. Confira a configuração ou reinicie a chamada.');
    }
  }
  private lost() {
    if (this.example && this.state.phase === 'connecting') { this.offlinePreview(); return; }
    this.finish('Conexão interrompida. O uso final não foi confirmado.');
  }
  stop() {
    if (this.abort.signal.aborted || this.state.phase === 'closing') return;
    if (this.state.phase !== 'active') { this.dispose(); return; }
    this.clearVideo();
    if (this.mic) this.mic.enabled = false;
    this.patch({ phase: 'closing', mic: false });
    if (this.closePreview) { this.closePreview(); return; }
    if (!this.send({ type: 'session.close' })) { this.lost(); return; }
    this.deadline = window.setTimeout(() => this.lost(), 15000);
  }
  // On page exit there may be no time left to receive a final event.
  dispose() {
    if (this.state.phase !== 'closing') this.send({ type: 'session.close' });
    this.finish();
  }
  private finish(error = '', confirmed = false, now = performance.now()) {
    if (this.abort.signal.aborted) return;
    this.abort.abort();
    this.exampleSignal.abort();
    window.clearTimeout(this.deadline);
    window.clearTimeout(this.disconnected);
    window.clearInterval(this.tick);
    this.clock.video(false, now);
    this.mic?.stop();
    this.visual?.stop();
    this.audio.pause();
    this.audio.srcObject = this.preview.srcObject = null;
    this.channel?.close();
    this.peer?.close();
    this.example?.close();
    this.meters = [];
    void this.context?.close().catch(() => {});
    this.render({ ...initialCall, ...this.clock.read(now), phase: 'ended', error, confirmed,
      rtt: this.state.rtt, lines: this.transcript.lines() });
  }
}
