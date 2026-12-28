/**
 * Tab audio → 16 kHz mono linear16 PCM chunks, using an AudioWorklet.
 *
 * The worklet source is exported as a string so each surface can load it the way its
 * Content-Security-Policy allows: the web app uses a Blob URL (`createPcmWorkletUrl`),
 * the extension ships it as a packaged file (`chrome.runtime.getURL("pcm-worklet.js")`).
 *
 * The same worklet can also play the audio back late, so swear words can be silenced before
 * they reach the speakers. Doing both in one place keeps one clock: the times Deepgram reports
 * are exactly the times being muted. Late audio is only audible once it has been cleared.
 */

export const PCM_TARGET_SAMPLE_RATE = 16000;
export const PCM_WORKLET_NAME = "heard-pcm";

export const PCM_WORKLET_SOURCE = /* js */ `
class HeardPcmProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.ratio = sampleRate / (o.targetSampleRate || 16000);
    this.pos = 0;
    this.prev = 0;
    this.size = o.chunkSamples || 1600;
    this.chunk = new Int16Array(this.size);
    this.idx = 0;

    this.written = 0;
    this.held = false;
    this.heardWhileHeld = 0;
    this.ring = null;
    this.delay = 0;
    this.playFrom = 0;
    this.clearedUntil = 0;
    this.mutes = [];
    this.gain = 0;
    this.port.onmessage = (e) => this.command(e.data);
  }
  command(m) {
    const at = (seconds) => Math.round(seconds * sampleRate);
    switch (m.type) {
      case "delay":
        this.delay = at(m.seconds);
        this.ring = this.delay > 0 ? [0, 1].map(() => new Float32Array(this.delay + 128)) : null;
        this.playFrom = this.written;
        this.mutes = [];
        this.gain = 0;
        if (!this.ring) this.held = false;
        break;
      case "held":
        this.held = m.held && this.ring !== null;
        this.heardWhileHeld = 0;
        break;
      case "flush":
        this.playFrom = this.written;
        break;
      case "clear":
        this.clearedUntil = Math.max(this.clearedUntil, at(m.until));
        break;
      case "mute":
        this.mutes.push([at(m.start), at(m.end)]);
        break;
    }
  }
  playLate(input, output) {
    const ramp = 1 / (sampleRate * 0.008);
    const size = this.ring[0].length;
    const n = input[0].length;
    const first = this.written - this.delay;
    this.mutes = this.mutes.filter((m) => m[1] > first);
    for (let i = 0; i < n; i++) {
      const w = this.written + i;
      const t = w - this.delay;
      this.ring[0][w % size] = input[0][i];
      this.ring[1][w % size] = (input[1] || input[0])[i];
      const audible = t >= this.playFrom && t < this.clearedUntil && !this.mutes.some((m) => t >= m[0] && t < m[1]);
      this.gain = audible ? Math.min(1, this.gain + ramp) : Math.max(0, this.gain - ramp);
      const g = t >= this.playFrom ? this.gain : 0;
      for (let c = 0; c < output.length; c++) output[c][i] = g === 0 ? 0 : this.ring[c % 2][t % size] * g;
    }
  }
  // The paused video isn't what's playing if the tab keeps making sound (an X Space, a feed).
  // Half a second rules out a player's fade-out or a click.
  releaseIfSoundContinues(channel) {
    if (channel.some((v) => Math.abs(v) > 0.002)) this.heardWhileHeld += channel.length;
    if (this.heardWhileHeld > sampleRate / 2) this.held = false;
  }
  process(inputs, outputs) {
    const input = inputs[0];
    if (this.held && input && input[0]) this.releaseIfSoundContinues(input[0]);
    if (!input || input.length === 0 || !input[0] || this.held) return true;
    if (this.ring) this.playLate(input, outputs[0]);
    this.written += input[0].length;
    const n = input[0].length;
    const channels = input.length;
    const mono = new Float32Array(n);
    for (let c = 0; c < channels; c++) {
      const data = input[c];
      for (let i = 0; i < n; i++) mono[i] += data[i] / channels;
    }
    // Linear-interpolation resampler; position carries across render quanta.
    while (this.pos < n - 1) {
      const i0 = Math.floor(this.pos);
      const f = this.pos - i0;
      const a = i0 < 0 ? this.prev : mono[i0];
      const b = mono[i0 + 1];
      let v = a + (b - a) * f;
      v = v < -1 ? -1 : v > 1 ? 1 : v;
      this.chunk[this.idx++] = v < 0 ? v * 0x8000 : v * 0x7fff;
      if (this.idx === this.size) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new Int16Array(this.size);
        this.idx = 0;
      }
      this.pos += this.ratio;
    }
    this.pos -= n;
    this.prev = mono[n - 1];
    return true;
  }
}
registerProcessor("${PCM_WORKLET_NAME}", HeardPcmProcessor);
`;

/** Blob URL for the worklet (works where CSP allows blob: scripts, e.g. the web app). */
export function createPcmWorkletUrl(): string {
  return URL.createObjectURL(new Blob([PCM_WORKLET_SOURCE], { type: "application/javascript" }));
}

export interface PcmCaptureOptions {
  stream: MediaStream;
  workletUrl: string;
  /** Route captured audio back to the speakers (needed for chrome.tabCapture, which mutes the tab). */
  preservePlayback?: boolean;
  /** Chunk length in ms. Deepgram recommends 20–250 ms. */
  chunkMs?: number;
  onChunk: (pcm: ArrayBuffer) => void;
  /** Called when the captured track ends (user clicked "Stop sharing", tab closed, ...). */
  onEnded?: () => void;
}

export interface PcmCapture {
  readonly sampleRate: number;
  /**
   * Level of the audio routed back to the speakers (preservePlayback), 0..1. Only the
   * speakers change: the transcription tap always gets the full-level signal.
   */
  setPlaybackVolume(volume: number): void;
  /**
   * Play the audio this many seconds late (0 = straight through). Late audio stays silent
   * until `clear` covers it. All times are stream seconds, the clock of the PCM chunks.
   */
  setDelay(seconds: number): void;
  /** Everything before `until` has been checked and may be heard. */
  clear(until: number): void;
  /** Silence this part of the late audio. */
  mute(start: number, end: number): void;
  /** Freeze the late audio (and the PCM chunks) while the video is paused. */
  setHeld(held: boolean): void;
  /** Drop late audio that hasn't been heard yet (the video jumped). */
  flush(): void;
  /** Seconds between leaving this page and reaching the ears (large for Bluetooth). */
  readonly outputLatency: number;
  stop(): Promise<void>;
}

export async function startPcmCapture(opts: PcmCaptureOptions): Promise<PcmCapture> {
  const track = opts.stream.getAudioTracks()[0];
  if (!track) throw new Error("The captured stream has no audio track. Make sure “Share tab audio” is enabled.");

  const ctx = new AudioContext({ latencyHint: "interactive" });
  try {
    await ctx.audioWorklet.addModule(opts.workletUrl);
  } catch (err) {
    await ctx.close();
    throw new Error(`Could not load the audio processor: ${(err as Error).message}`);
  }
  const source = ctx.createMediaStreamSource(opts.stream);
  const chunkSamples = Math.round((PCM_TARGET_SAMPLE_RATE * (opts.chunkMs ?? 100)) / 1000);
  const node = new AudioWorkletNode(ctx, PCM_WORKLET_NAME, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    channelCountMode: "max",
    processorOptions: { targetSampleRate: PCM_TARGET_SAMPLE_RATE, chunkSamples },
  });
  node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => opts.onChunk(e.data);

  // Keep the worklet pulled by the graph without making it audible.
  const sink = ctx.createGain();
  sink.gain.value = 0;
  source.connect(node);
  node.connect(sink);
  sink.connect(ctx.destination);
  // Speakers get their own gain node so the user can turn the original down (e.g. while
  // dubbing) without the worklet hearing any less.
  const playback = opts.preservePlayback ? ctx.createGain() : null;
  const direct = ctx.createGain();
  const late = ctx.createGain();
  late.gain.value = 0;
  if (playback) {
    source.connect(direct).connect(playback);
    node.connect(late).connect(playback);
    playback.connect(ctx.destination);
  }
  const command = (message: object) => node.port.postMessage(message);

  const onEnded = () => opts.onEnded?.();
  track.addEventListener("ended", onEnded);
  if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);

  let stopped = false;
  return {
    sampleRate: PCM_TARGET_SAMPLE_RATE,
    setPlaybackVolume(volume: number) {
      if (!playback) return;
      const v = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
      // A short ramp avoids clicks when ducking.
      playback.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
    },
    setDelay(seconds: number) {
      command({ type: "delay", seconds });
      direct.gain.value = seconds > 0 ? 0 : 1;
      late.gain.value = seconds > 0 ? 1 : 0;
    },
    clear: (until) => command({ type: "clear", until }),
    mute: (start, end) => command({ type: "mute", start, end }),
    setHeld: (held) => command({ type: "held", held }),
    flush: () => command({ type: "flush" }),
    get outputLatency() {
      return ctx.outputLatency || 0;
    },
    async stop() {
      if (stopped) return;
      stopped = true;
      track.removeEventListener("ended", onEnded);
      node.port.onmessage = null;
      try {
        source.disconnect();
        node.disconnect();
        sink.disconnect();
        direct.disconnect();
        late.disconnect();
        playback?.disconnect();
      } catch {
        /* already disconnected */
      }
      await ctx.close().catch(() => undefined);
    },
  };
}

/** Stop every track of a stream (releases the "sharing this tab" indicator). */
export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}
