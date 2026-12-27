// Playback copies only. Keep the original recording for replay and voice changes.
export type Clip = { blob: Blob; lead: number; tail: number; duration: number };
export type Rhythm = "quick" | "normal" | "hold";

export function rhythm(part?: {
  reading?: string;
  text: string;
  say?: string;
  direction?: { pace: string };
}): Rhythm {
  if (
    !part ||
    /…|\.{3}/.test(part.say ?? part.text) ||
    ["hushed", "hurt", "uncertain"].includes(part.reading ?? "")
  )
    return "hold";
  if (
    part.reading === "urgent" ||
    part.reading === "frustrated" ||
    part.direction?.pace === "quick"
  )
    return "quick";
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
      pcm[written - step + j] =
        pcm[written - step + j] * (1 - j / step) +
        (samples[cursor++] * j) / step;
    }
  }
  pcm.set(samples.subarray(cursor, right), written);
  return {
    pcm: pcm.subarray(0, written + right - cursor),
    lead: ((first - left) * 1000) / rate,
    tail: ((right - last) * 1000) / rate,
  };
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
  pcm.forEach((v, i) =>
    data.setInt16(
      44 + i * 2,
      Math.round(Math.max(-1, Math.min(1, v)) * 32767),
      true,
    ),
  );
  return new Blob([data.buffer], { type: "audio/wav" });
}

async function prepare(blob: Blob, mode: Rhythm): Promise<Clip> {
  try {
    const decoder = new OfflineAudioContext(1, 1, 24000);
    const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
    if (decoded.numberOfChannels === 1) {
      const result = shorten(
        decoded.getChannelData(0),
        decoded.sampleRate,
        mode,
      );
      if (result) {
        const { pcm, lead, tail } = result;
        return {
          blob: wave(pcm, decoded.sampleRate),
          lead,
          tail,
          duration: (pcm.length * 1000) / decoded.sampleRate,
        };
      }
    }
  } catch {
    /* The media element may support formats the decoder cannot read. */
  }
  return { blob, lead: 0, tail: 0, duration: 0 };
}

export class ClipBuffer {
  private cache = new Map<Blob, { mode: Rhythm; clip: Promise<Clip> }>();
  get(blob: Blob, mode: Rhythm) {
    const entry = this.cache.get(blob);
    if (entry?.mode === mode) return entry.clip;
    if (this.cache.size >= 6)
      this.cache.delete(this.cache.keys().next().value!);
    const clip = prepare(blob, mode);
    this.cache.set(blob, { mode, clip });
    return clip;
  }
}

export function remainingBeat(target: number, current: Clip[], next: Clip[]) {
  const end = Math.max(...current.map((c) => c.duration));
  const tail = Math.min(...current.map((c) => end - c.duration + c.tail));
  const lead = next.length ? Math.min(...next.map((c) => c.lead)) : 0;
  return Math.max(0, target - tail - lead);
}
