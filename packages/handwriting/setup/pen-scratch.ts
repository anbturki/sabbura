import { wav } from "./wav";

const RATE = 24_000;
const SECONDS = 8;
const FADE_SECONDS = 0.05;
const PEAK = 0.7;

const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
};

const lowpass = (cutoff: number) => {
  const amount = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  let level = 0;
  return (sample: number) => {
    level += amount * (sample - level);
    return level;
  };
};

const highpass = (cutoff: number) => {
  const low = lowpass(cutoff);
  return (sample: number) => sample - low(sample);
};

const tremolo = (hertz: number, depth: number, i: number) => 1 - depth * (0.5 - 0.5 * Math.cos((2 * Math.PI * hertz * i) / RATE));

/** The scratch of a marker on a board, made from seeded noise: no recording is involved. It loops without a click. */
export const penScratch = (): Uint8Array => {
  const noise = seeded(7);
  const body = seeded(11);
  const [cut, edge, soften] = [highpass(900), highpass(900), lowpass(5200)];
  const [deep, rumble] = [lowpass(900), highpass(180)];
  const count = RATE * SECONDS;
  const samples = Float32Array.from({ length: count }, (_, i) => {
    const grain = soften(edge(cut(noise()))) * tremolo(31, 0.45, i) * tremolo(7.25, 0.3, i);
    return grain + 0.35 * rumble(deep(body()));
  });
  const fade = Math.round(RATE * FADE_SECONDS);
  for (let i = 0; i < fade; i++) {
    const gain = i / fade;
    samples[i] = (samples[i] ?? 0) * gain;
    samples[count - 1 - i] = (samples[count - 1 - i] ?? 0) * gain;
  }
  const loudest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  return wav(samples.map((sample) => (sample * PEAK) / loudest), RATE);
};
