import { addPauses } from "./pauses";

// Playback copies only. Keep the original recording for replay and voice changes.
export type Clip = { blob: Blob; lead: number; tail: number; duration: number };
export type Rhythm = "quick" | "normal" | "hold";

export function rhythm(part?: {
  reading?: string;
  text: string;
  say?: string;
  direction?: { pace: string };
  play?: boolean;
}): Rhythm {
  // An actor's own pauses in a play are part of the acting.
  if (part?.play) return "hold";
  if (!part || /…|\.{3}/.test(part.say ?? part.text) || ["hushed", "hurt", "uncertain"].includes(part.reading ?? ""))
    return "hold";
  if (part.reading === "urgent" || part.reading === "frustrated" || part.direction?.pace === "quick") return "quick";
  return part.direction?.pace === "slow" ? "hold" : "normal";
}

export function shorten(samples: Float32Array, rate: number, mode: Rhythm) {
  const step = Math.round(rate / 200); // 5 ms
  const margin = step * 5;
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i < samples.length; i += step) {
    let energy = 0,
      peak = 0;
    const end = Math.min(i + step, samples.length);
    for (let j = i; j < end; j++) {
      energy += samples[j] ** 2;
      peak = Math.max(peak, Math.abs(samples[j]));
    }
    if (peak < 0.012 && energy < (end - i) * 0.00135 ** 2) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      runs.push([start, i]);
      start = -1;
    }
  }
  if (start >= 0) runs.push([start, samples.length]);
  if (start === 0) return;
  const first = runs[0]?.[0] === 0 ? runs[0][1] : 0;
  const last = start < 0 ? samples.length : start;
  const left = Math.max(0, first - margin),
    right = Math.min(samples.length, last + margin);
  const pcm = new Float32Array(right - left);
  let cursor = left,
    written = 0;
  for (const [a, b] of runs) {
    if (!a || b === samples.length || mode === "hold") continue;
    if (b - a < step * (mode === "quick" ? 50 : 90)) continue;
    const keep = step * (mode === "quick" ? 13 : 28);
    pcm.set(samples.subarray(cursor, a + keep), written);
    written += a + keep - cursor;
    cursor = b - keep;
    // Crossfade only inside the quiet span to prevent clicks.
    for (let j = 0; j < step; j++) {
      pcm[written - step + j] = pcm[written - step + j] * (1 - j / step) + (samples[cursor++] * j) / step;
    }
  }
  pcm.set(samples.subarray(cursor, right), written);
  return {
    pcm: pcm.subarray(0, written + right - cursor),
    lead: ((first - left) * 1000) / rate,
    tail: ((right - last) * 1000) / rate,
  };
}

/** How loud a line should feel next to the others. A whisper stays softer, and nobody jumps out of the speakers. */
export function level(part?: { reading?: string }) {
  return { hushed: 0.75, hurt: 0.88, urgent: 1.12, frustrated: 1.1, delighted: 1.05 }[part?.reading ?? ""] ?? 1;
}

/** Brings every voice to the same strength, measured on the speech only. Changes the samples in place. */
export function even(samples: Float32Array, rate: number, target = 1) {
  const size = Math.round(rate / 50);
  const energy: number[] = [];
  let peak = 0;
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) {
      sum += samples[j] ** 2;
      peak = Math.max(peak, Math.abs(samples[j]));
    }
    energy.push(sum / size);
  }
  const loudest = Math.max(0, ...energy);
  const speech = energy.filter((e) => e > loudest * 0.02);
  if (!speech.length || !peak) return;
  const strength = Math.sqrt(speech.reduce((a, b) => a + b, 0) / speech.length);
  const gain = Math.min((0.1 * target) / strength, 4, 0.95 / peak);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}

// One small room for everybody: a few hundred faint echoes that fade away. The numbers are fixed, so it never changes.
const echoes = Array.from({ length: 220 }, (_, i) => {
  const noise = Math.sin((i + 1) * 127.1) * 43758.5453;
  const at = 0.004 + (i / 220) * 0.216;
  return { at, size: ((noise - Math.floor(noise)) * 2 - 1) * Math.exp(-at * 20) };
});
const loudness = Math.sqrt(echoes.reduce((sum, e) => sum + e.size ** 2, 0));

/**
 * Puts a line in the room, so it does not start and stop as if it was cut out with scissors. Softens both ends and
 * lets the last word ring for a moment. `ring` is that moment in milliseconds.
 */
export function inRoom(samples: Float32Array, rate: number, ring = 220) {
  const out = new Float32Array(samples.length + Math.round((ring * rate) / 1000));
  const fade = Math.min(Math.round(rate * 0.012), samples.length >> 1);
  const dry = samples.slice();
  for (let i = 0; i < fade; i++) {
    dry[i] *= i / fade;
    dry[dry.length - 1 - i] *= i / fade;
  }
  out.set(dry);
  for (const { at, size } of echoes) {
    const delay = Math.round(at * rate);
    const gain = (size / loudness) * 0.09;
    const end = Math.min(dry.length, out.length - delay);
    for (let i = 0; i < end; i++) out[i + delay] += dry[i] * gain;
  }
  for (let i = 0; i < Math.min(fade, out.length); i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

function wave(pcm: Float32Array, rate: number) {
  const data = new DataView(new ArrayBuffer(44 + 2 * pcm.length));
  data.setUint32(0, 0x52494646); // RIFF
  data.setUint32(4, data.byteLength - 8, true);
  data.setUint32(8, 0x57415645); // WAVE
  data.setUint32(12, 0x666d7420); // fmt
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  data.setUint32(36, 0x64617461); // data
  data.setUint32(40, 2 * pcm.length, true);
  pcm.forEach((v, i) => data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return new Blob([data.buffer], { type: "audio/wav" });
}

async function prepare(blob: Blob, mode: Rhythm, target: number, text: string): Promise<Clip> {
  try {
    const decoder = new OfflineAudioContext(1, 1, 24000);
    const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
    if (decoded.numberOfChannels === 1) {
      const result = shorten(decoded.getChannelData(0), decoded.sampleRate, mode);
      if (result) {
        const { lead, tail } = result;
        const pcm = text ? addPauses(text, result.pcm, decoded.sampleRate) : result.pcm;
        even(pcm, decoded.sampleRate, target);
        // Someone cuts in after a quick line, so it gets less time to ring.
        const ring = mode === "quick" ? 80 : 220;
        const line = inRoom(pcm, decoded.sampleRate, ring);
        return {
          blob: wave(line, decoded.sampleRate),
          lead,
          tail: tail + ring,
          duration: (line.length * 1000) / decoded.sampleRate,
        };
      }
    }
  } catch {
    /* The media element may support formats the decoder cannot read. */
  }
  return { blob, lead: 0, tail: 0, duration: 0 };
}

export class ClipBuffer {
  private cache = new Map<Blob, { mode: Rhythm; target: number; text: string; clip: Promise<Clip> }>();
  /** `text` gives its full stops a real pause. Leave it out to keep the pauses as they were recorded. */
  get(blob: Blob, mode: Rhythm, target = 1, text = "") {
    const entry = this.cache.get(blob);
    if (entry?.mode === mode && entry.target === target && entry.text === text) return entry.clip;
    if (this.cache.size >= 6) this.cache.delete(this.cache.keys().next().value!);
    const clip = prepare(blob, mode, target, text);
    this.cache.set(blob, { mode, target, text, clip });
    return clip;
  }
}

export function remainingBeat(target: number, current: Clip[], next: Clip[]) {
  const end = Math.max(...current.map((c) => c.duration));
  const tail = Math.min(...current.map((c) => end - c.duration + c.tail));
  const lead = next.length ? Math.min(...next.map((c) => c.lead)) : 0;
  return Math.max(0, target - tail - lead);
}
