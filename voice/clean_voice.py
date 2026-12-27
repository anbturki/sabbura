"""Tighten pauses, cut retakes and master a voice-over recording to -14 LUFS.

Usage:
  python voice/clean_voice.py IN.wav OUT_DIR [--name voice] [--cut START:END ...]

Writes OUT_DIR/<name>.wav (48 kHz, 24-bit) and OUT_DIR/<name>-edits.json, the kept
ranges in source time, so word timings from the raw take can be remapped.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

FRAME_S = 0.01
PAUSE_SLOPE = 0.1
CROSSFADE_S = 0.008
SILENCE_ABOVE_FLOOR_DB = 15
CLICK_BRIDGE_S = 0.12
# Speech sits ~25 dB above the silence line; a click or lip smack stays within this of it.
CLICK_MAX_ABOVE_DB = 15

TARGET_LUFS = -14.0
TARGET_TP = -1.5
TARGET_LRA = 11.0
COMP_THRESHOLD_DB = -24.0
LIMIT_DB = -2.0
DUCK_RAMP_S = 0.02
MUD_HZ = 220
MUD_OCTAVES = 1.5
GAIN_PASSES = 4
OVERSAMPLED_RATE = 192000


def frame_db(x: np.ndarray, sr: int) -> np.ndarray:
    hop = int(FRAME_S * sr)
    n = len(x) // hop
    rms = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-20)
    return 20 * np.log10(rms)


def is_click(db: np.ndarray, start: float, end: float, threshold: float, bridge: float) -> bool:
    if end - start > bridge:
        return False
    blip = db[int(start / FRAME_S) : int(end / FRAME_S)]
    return blip.size == 0 or float(blip.max()) < threshold + CLICK_MAX_ABOVE_DB


def silent_runs(db: np.ndarray, threshold: float, bridge: float = 0) -> list[tuple[float, float]]:
    quiet = np.concatenate([[False], db < threshold, [False]])
    edges = np.flatnonzero(np.diff(quiet.astype(int)))
    runs = [(s * FRAME_S, e * FRAME_S) for s, e in zip(edges[::2], edges[1::2])]
    # A mouth click or lip smack inside a pause would split it into pieces too short to tighten.
    merged: list[tuple[float, float]] = []
    for start, end in runs:
        if merged and is_click(db, merged[-1][1], start, threshold, bridge):
            merged[-1] = (merged[-1][0], end)
        else:
            merged.append((start, end))
    return merged


def shortened_length(length: float, keep: float, cap: float) -> float:
    if length <= keep:
        return length
    return min(keep + PAUSE_SLOPE * (length - keep), cap)


def duck_quiet(x: np.ndarray, sr: int, runs: list[tuple[float, float]], cut_db: float) -> np.ndarray:
    gain = np.ones(len(x))
    ramp_len = int(DUCK_RAMP_S * sr)
    floor = db_to_linear(-cut_db)
    for start, end in runs:
        a, b = int(start * sr), int(end * sr)
        if b - a < 2 * ramp_len:
            continue
        ramp = np.linspace(1, floor, ramp_len)
        gain[a : a + ramp_len] = ramp
        gain[a + ramp_len : b - ramp_len] = floor
        gain[b - ramp_len : b] = ramp[::-1]
    return x * gain


def removals(
    runs: list[tuple[float, float]], cuts: list[tuple[float, float]], keep_s: float, max_s: float
) -> list[tuple[float, float]]:
    out = list(cuts)
    for start, end in runs:
        keep = shortened_length(end - start, keep_s, max_s)
        if keep < end - start:
            half = keep / 2
            out.append((start + half, end - half))
    out.sort()
    merged: list[tuple[float, float]] = []
    for start, end in out:
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged


def splice(x: np.ndarray, sr: int, removed: list[tuple[float, float]]) -> tuple[np.ndarray, list[tuple[float, float]]]:
    fade = int(CROSSFADE_S * sr)
    ramp = np.linspace(0, 1, fade)
    kept, cursor = [], 0.0
    for start, end in removed:
        kept.append((cursor, start))
        cursor = end
    kept.append((cursor, len(x) / sr))

    out = x[: int(kept[0][1] * sr)].copy()
    for start, end in kept[1:]:
        piece = x[int(start * sr) - fade : int(end * sr)]
        head = out[-fade:] * (1 - ramp) + piece[:fade] * ramp
        out = np.concatenate([out[:-fade], head, piece[fade:]])
    return out, kept


def ffmpeg(args: list[str]) -> str:
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True, text=True)
    if result.returncode != 0:
        sys.exit(result.stderr)
    return result.stderr


def loudnorm_stats(stderr: str) -> dict[str, str]:
    return json.loads(stderr[stderr.rindex("{") : stderr.rindex("}") + 1])


def db_to_linear(db: float) -> float:
    return 10 ** (db / 20)


def master(src: Path, dst: Path, mud_cut_db: float) -> dict[str, str]:
    target = f"I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}"
    mud_eq = f"equalizer=f={MUD_HZ}:t=o:w={MUD_OCTAVES}:g={-mud_cut_db}," if mud_cut_db else ""
    clean = (
        f"highpass=f=70:p=2,{mud_eq}"
        "afftdn=nr=10:nf=-62,"
        f"acompressor=threshold={db_to_linear(COMP_THRESHOLD_DB):.4f}:ratio=3:attack=5:release=120:knee=4"
    )
    cleaned = loudnorm_stats(ffmpeg(["-i", str(src), "-af", f"{clean},loudnorm={target}:print_format=json", "-f", "null", "-"]))
    # Raw speech peaks sit ~20 dB above its loudness; linear loudnorm only holds the
    # true-peak ceiling if a limiter has already brought that down to ~12 dB.
    gain = TARGET_LUFS - float(cleaned["input_i"])
    for _ in range(GAIN_PASSES):
        pre = (
            f"{clean},volume={gain:.2f}dB,aresample={OVERSAMPLED_RATE},"
            f"alimiter=limit={db_to_linear(LIMIT_DB):.4f}:attack=3:release=60:level=false:latency=true"
        )
        measured = loudnorm_stats(ffmpeg(["-i", str(src), "-af", f"{pre},loudnorm={target}:print_format=json", "-f", "null", "-"]))
        miss = TARGET_LUFS - float(measured["input_i"])
        if abs(miss) < 0.1:
            break
        gain += miss
    second = (
        f"{pre},loudnorm={target}:linear=true:print_format=json"
        f":measured_I={measured['input_i']}:measured_TP={measured['input_tp']}"
        f":measured_LRA={measured['input_lra']}:measured_thresh={measured['input_thresh']}"
        f":offset={measured['target_offset']}"
    )
    stats = loudnorm_stats(
        ffmpeg(["-y", "-i", str(src), "-af", second, "-ar", "48000", "-c:a", "pcm_s24le", str(dst)])
    )
    return stats


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("out_dir", type=Path)
    parser.add_argument("--pause-keep", type=float, default=0.3, help="pauses up to this many seconds stay untouched")
    parser.add_argument("--pause-max", type=float, default=0.45, help="longest pause after shortening, seconds")
    parser.add_argument("--name", default="voice", help="output file stem: OUT_DIR/<name>.wav and <name>-edits.json")
    parser.add_argument(
        "--click-bridge", type=float, default=CLICK_BRIDGE_S, help="seconds of quiet click inside a pause still counted as pause, 0 to disable"
    )
    parser.add_argument("--mud-cut", type=float, default=0, help="dB cut of the boomy 220 Hz band, 0 to disable")
    parser.add_argument(
        "--breath-cut", type=float, default=24, help="max dB taken off breaths and room tone below the silence line"
    )
    parser.add_argument("--cut", action="append", default=[], help="START:END seconds in source time, e.g. a retake")
    args = parser.parse_args()

    x, sr = sf.read(args.input, always_2d=True)
    x = x.mean(1)
    db = frame_db(x, sr)
    threshold = float(np.percentile(db, 5)) + SILENCE_ABOVE_FLOOR_DB
    cuts = [tuple(float(v) for v in c.split(":")) for c in args.cut]
    runs = silent_runs(db, threshold, args.click_bridge)
    removed = removals(runs, cuts, args.pause_keep, args.pause_max)
    edited, kept = splice(duck_quiet(x, sr, runs, args.breath_cut), sr, removed)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    spliced = args.out_dir / "voice-spliced.wav"
    sf.write(spliced, edited, sr, subtype="FLOAT")
    stats = master(spliced, args.out_dir / f"{args.name}.wav", args.mud_cut)
    spliced.unlink()

    report = {
        "source": str(args.input),
        "silenceThresholdDb": round(threshold, 1),
        "sourceSeconds": round(len(x) / sr, 3),
        "outputSeconds": round(len(edited) / sr, 3),
        "retakeCuts": cuts,
        "pauseKeepSeconds": args.pause_keep,
        "pauseMaxSeconds": args.pause_max,
        "breathCutDb": args.breath_cut,
        "clickBridgeSeconds": args.click_bridge,
        "mudCutDb": args.mud_cut,
        "kept": [[round(s, 3), round(e, 3)] for s, e in kept],
        "loudnorm": stats,
    }
    (args.out_dir / f"{args.name}-edits.json").write_text(json.dumps(report, indent=1))
    print(json.dumps({k: v for k, v in report.items() if k != "kept"}, indent=1))


if __name__ == "__main__":
    main()
