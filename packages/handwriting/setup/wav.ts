const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

/** Mono 16-bit WAV from samples between -1 and 1. */
export const wav = (samples: ArrayLike<number>, rate: number): Uint8Array => {
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  const file = Buffer.alloc(HEADER_BYTES + dataBytes);
  file.write("RIFF", 0, "latin1");
  file.writeUInt32LE(HEADER_BYTES - 8 + dataBytes, 4);
  file.write("WAVEfmt ", 8, "latin1");
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * BYTES_PER_SAMPLE, 28);
  file.writeUInt16LE(BYTES_PER_SAMPLE, 32);
  file.writeUInt16LE(8 * BYTES_PER_SAMPLE, 34);
  file.write("data", 36, "latin1");
  file.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const level = Math.max(-1, Math.min(1, samples[i] ?? 0));
    file.writeInt16LE(Math.round(level * 32767), HEADER_BYTES + i * BYTES_PER_SAMPLE);
  }
  return file;
};

export const silence = (seconds: number, rate = 16_000) => wav(new Float32Array(Math.round(seconds * rate)), rate);
