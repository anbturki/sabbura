#!/usr/bin/env bash
# Generates public/pen-scratch.wav: seeded pink noise, band-passed to the marker-on-board range,
# with a fast irregular tremolo for paper grain. No samples involved, so no licence to track.
set -euo pipefail
cd "$(dirname "$0")/.."
SECONDS_LONG="${1:-60}"
mkdir -p public
ffmpeg -loglevel error -y \
  -f lavfi -i "anoisesrc=d=${SECONDS_LONG}:c=pink:r=48000:a=0.9:seed=7" \
  -f lavfi -i "anoisesrc=d=${SECONDS_LONG}:c=brown:r=48000:a=0.6:seed=11" \
  -filter_complex "[0:a]highpass=f=900,lowpass=f=5200,tremolo=f=31:d=0.45,tremolo=f=7.3:d=0.3[hi];[1:a]highpass=f=180,lowpass=f=900[lo];[hi][lo]amix=inputs=2:weights=1 0.5,loudnorm=I=-18:TP=-3,aresample=48000,aformat=sample_fmts=s16:channel_layouts=mono" \
  public/pen-scratch.wav
echo "public/pen-scratch.wav (${SECONDS_LONG}s)"
