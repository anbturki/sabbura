import React from "react";

type Rgb = [number, number, number];

/**
 * Seeded fractal noise painted as a single colour whose alpha follows the noise:
 * alpha = noise * gain + bias, so `bias` below zero leaves most of the area clear.
 */
export const Noise: React.FC<{
  id: string;
  width: number;
  height: number;
  frequency: string;
  octaves: number;
  seed: number;
  rgb: Rgb;
  gain: number;
  bias: number;
}> = ({ id, width, height, frequency, octaves, seed, rgb, gain, bias }) => {
  const [r, g, b] = rgb.map((c) => (c / 255).toFixed(3));
  return (
    <>
      <filter id={id} filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
        <feTurbulence type="fractalNoise" baseFrequency={frequency} numOctaves={octaves} seed={seed} />
        <feColorMatrix type="matrix" values={`0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${gain} 0 0 0 ${bias}`} />
      </filter>
      <rect width={width} height={height} filter={`url(#${id})`} />
    </>
  );
};

/** Darkens the corners, the way a board or a sheet is lit unevenly. */
export const Vignette: React.FC<{ id: string; width: number; height: number; color: string; strength: number }> = ({
  id,
  width,
  height,
  color,
  strength,
}) => (
  <>
    <radialGradient id={id} cx="50%" cy="50%" r="75%">
      <stop offset="55%" stopColor={color} stopOpacity={0} />
      <stop offset="100%" stopColor={color} stopOpacity={strength} />
    </radialGradient>
    <rect width={width} height={height} fill={`url(#${id})`} />
  </>
);
