#!/usr/bin/env python3
"""Encode the sound library from Blanket's OGGs and Freesound previews.

Sources are pinned to Blanket revision 2eaca9ba5a1b624adf90b6ccee1008efc46f0273.
Put the high-quality previews of Freesound 322883 and 474977 at
train-interior.mp3 and train-joints.mp3. Train mixing uses NumPy and SciPy.
Put the high-quality preview of Freesound 690078 at ear-cleaning.mp3.
Individual recording credits and licenses are listed in web/sounds.js.
"""
import argparse
from math import pi
from pathlib import Path
import subprocess

MEDIA = Path(__file__).resolve().parent / "web/media"

# Start, duration, source basename, and processing specific to each recording.
TRACKS = {
    "rain": (18, 52, "rain", "highpass=f=63", 44100, "128k"),
    "waves": (18, 55, "waves", "highpass=f=48", 44100, "128k"),
    "stream": (14, 50, "stream", "highpass=f=58,volume=6dB", 44100, "128k"),
    "wind": (0, 14, "wind", "highpass=f=62", 44100, "128k"),
    "fire": (0, 25, "fireplace",
             "highpass=f=60,acompressor=threshold=0.075:ratio=2:attack=1:release=155:knee=2.8,"
             "volume=5dB,alimiter=limit=0.25:attack=2:release=65:level=false",
             44100, "128k"),
    "crickets": (2, 45, "summer-night", "highpass=f=85", 44100, "128k"),
    "birds": (23, 50, "birds",
              "highpass=f=70,acompressor=threshold=0.095:ratio=1.7:attack=4:release=180:knee=2.8",
              44100, "128k"),
    "thunder": (2, 19, "storm",
                "highpass=f=32,lowpass=f=520,afade=t=in:d=1.6,afade=t=out:st=14:d=5",
                44100, "96k"),
    "ear": (0.1, 22, "ear-cleaning.mp3",
            "highpass=f=105,lowpass=f=7800,acompressor=threshold=0.065:ratio=2.5:attack=1:release=100:knee=2.8,"
            "volume=6dB,alimiter=limit=0.27:attack=4:release=105:level=false", 32000, "96k"),
}

def encode_train(sources: Path, output: Path) -> None:
    import numpy as np
    from scipy.signal import butter, sosfiltfilt

    rate = 32000

    def decode(name, low, high, *trim):
        raw = subprocess.check_output([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(sources / name), *trim,
            "-ac", "2", "-ar", str(rate), "-f", "f32le", "pipe:1",
        ])
        samples = np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(np.float64)
        filter_sections = butter(2, [low, high], btype="bandpass", fs=rate, output="sos")
        return sosfiltfilt(filter_sections, samples, axis=0)

    def loop(samples, seconds):
        overlap = round(seconds * rate)
        phase = (np.arange(overlap) + 1)[:, None] / overlap * (pi / 2)
        seam = samples[-overlap:] * np.cos(phase) + samples[:overlap] * np.sin(phase)
        return np.concatenate((samples[overlap:-overlap], seam))

    def rms(samples):
        return np.sqrt(np.mean(samples ** 2))

    joints = loop(decode("train-joints.mp3", 120, 7200), 0.036)
    joints = np.tile(joints, (2, 1))
    cabin_length = len(joints) + round(1.1 * rate)
    cabin = decode("train-interior.mp3", 47, 2600, "-ss", "1.4", "-t", str(cabin_length / rate + 0.2))
    if len(cabin) < cabin_length:
        raise ValueError("Train interior recording is too short for the loop")
    cabin = loop(cabin[:cabin_length], 1.1)

    # Keep the recorded double hits above the carriage rumble.
    mix = joints * (0.061 / rms(joints)) + cabin * (0.025 / rms(cabin))
    mix *= min(0.72 / np.max(np.abs(mix)), 0.082 / rms(mix))
    # Put the exported boundary between wheel hits so the loop starts quietly.
    mix = np.roll(mix, -round(0.45 * rate), axis=0)
    subprocess.run([
        "ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate),
        "-ac", "2", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "112k", str(output),
    ], input=mix.astype("<f4").tobytes(), check=True)


def encode(sources: Path, output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    for name, (start, duration, basename, filters, rate, bitrate) in TRACKS.items():
        source = sources / (basename if basename.endswith(".mp3") else basename + ".ogg")
        subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-y",
            "-ss", str(start), "-i", str(source),
            "-t", str(duration), "-af", filters, "-map_metadata", "-1",
            "-ar", str(rate), "-c:a", "libmp3lame", "-b:a", bitrate,
            str(output / f"{name}.mp3"),
        ], check=True)
    encode_train(sources, output / "train.mp3")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Blanket data/resources/sounds directory")
    parser.add_argument("--output", type=Path, default=MEDIA)
    args = parser.parse_args()
    encode(args.sources, args.output)
