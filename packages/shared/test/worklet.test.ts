import { describe, expect, it } from "vitest";
import { PCM_WORKLET_NAME, PCM_WORKLET_SOURCE } from "../src/core/audio";

/** Run the worklet source in a fake AudioWorkletGlobalScope. */
function loadProcessor(sampleRate: number, chunkSamples: number) {
  let Ctor: any;
  const out: Int16Array[] = [];
  class AudioWorkletProcessor {
    port = { onmessage: null, postMessage: (buf: ArrayBuffer) => out.push(new Int16Array(buf)) };
  }
  const registerProcessor = (name: string, c: any) => {
    expect(name).toBe(PCM_WORKLET_NAME);
    Ctor = c;
  };
  new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", PCM_WORKLET_SOURCE)(AudioWorkletProcessor, registerProcessor, sampleRate);
  const proc = new Ctor({ processorOptions: { targetSampleRate: 16000, chunkSamples } });
  return { proc, out };
}

describe("PCM worklet", () => {
  it("downsamples 48 kHz stereo to 16 kHz mono int16 chunks", () => {
    const { proc, out } = loadProcessor(48000, 1600);
    const quanta = 48000 / 128; // one second of audio
    let t = 0;
    for (let q = 0; q < quanta; q++) {
      const l = new Float32Array(128);
      const r = new Float32Array(128);
      for (let i = 0; i < 128; i++, t++) {
        const v = 0.5 * Math.sin((2 * Math.PI * 440 * t) / 48000);
        l[i] = v;
        r[i] = v;
      }
      expect(proc.process([[l, r]])).toBe(true);
    }
    const samples = out.reduce((n, c) => n + c.length, 0);
    expect(out.length).toBe(10); // one second → ten 100 ms chunks
    expect(samples).toBe(16000);
    const peak = Math.max(...out.flatMap((c) => Array.from(c)).map(Math.abs));
    expect(peak).toBeGreaterThan(16000 * 0.95);
    expect(peak).toBeLessThan(16500);
  });

  it("handles 44.1 kHz input", () => {
    const { proc, out } = loadProcessor(44100, 160);
    for (let q = 0; q < 44100 / 128; q++) proc.process([[new Float32Array(128).fill(0.1)]]);
    const samples = out.reduce((n, c) => n + c.length, 0);
    expect(Math.abs(samples - 16000)).toBeLessThanOrEqual(160);
  });
});

describe("late playback", () => {
  const RATE = 16000;
  /** Feeds `seconds` of a constant 0.5 signal and returns what came out, one value per sample. */
  function player(delay = 1) {
    const { proc, out } = loadProcessor(RATE, 1600);
    const command = (data: object) => proc.port.onmessage({ data });
    command({ type: "delay", seconds: delay });
    const heard: number[] = [];
    const feed = (seconds: number, level = 0.5) => {
      for (let q = 0; q < Math.round((seconds * RATE) / 128); q++) {
        const output = [new Float32Array(128), new Float32Array(128)];
        const input = new Float32Array(128).fill(level);
        proc.process([[input, input]], [output]);
        heard.push(...output[0]!);
      }
    };
    /** Output level at a time in the original audio. */
    const at = (seconds: number) => heard[Math.round((seconds + delay) * RATE)];
    return { command, feed, heard, at, out };
  }

  it("plays the audio late, and only once it has been cleared", () => {
    const p = player();
    p.command({ type: "clear", until: 1 });
    p.feed(3);
    expect(p.heard[Math.round(0.9 * RATE)]).toBe(0);
    expect(p.at(0.5)).toBeCloseTo(0.5);
    expect(p.at(1.5)).toBe(0);
  });

  it("silences a muted word and nothing around it", () => {
    const p = player();
    p.command({ type: "clear", until: 10 });
    p.command({ type: "mute", start: 0.5, end: 0.8 });
    p.feed(3);
    expect(p.at(0.49)).toBeCloseTo(0.5);
    expect(p.at(0.52)).toBe(0);
    expect(p.at(0.79)).toBe(0);
    expect(p.at(0.82)).toBeCloseTo(0.5);
  });

  it("keeps its place while held: no output, no chunks", () => {
    const p = player();
    p.command({ type: "clear", until: 10 });
    p.command({ type: "mute", start: 0.5, end: 0.8 });
    p.feed(1);
    const chunks = p.out.length;
    p.command({ type: "held", held: true });
    p.feed(2, 0); // A paused player is silent.
    expect(p.out.length).toBe(chunks);
    expect(p.heard.slice(RATE).every((v) => v === 0)).toBe(true);
    p.heard.length = RATE;
    p.command({ type: "held", held: false });
    p.feed(2);
    expect(p.at(0.4)).toBeCloseTo(0.5);
    expect(p.at(0.6)).toBe(0);
  });

  it("lets go of a paused video when the tab's sound carries on without it", () => {
    const p = player();
    p.command({ type: "clear", until: 10 });
    p.feed(1);
    const chunks = p.out.length;
    p.command({ type: "held", held: true });
    p.feed(0.4);
    expect(p.out.length).toBe(chunks);
    p.feed(3);
    expect(p.out.length).toBeGreaterThan(chunks);
    expect(p.heard.at(-1)).toBeCloseTo(0.5);
  });

  it("drops unheard audio on flush", () => {
    const p = player();
    p.command({ type: "clear", until: 10 });
    p.feed(1);
    p.command({ type: "flush" });
    p.feed(2);
    expect(p.at(0.5)).toBe(0);
    expect(p.at(1.5)).toBeCloseTo(0.5);
  });
});
