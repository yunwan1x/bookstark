#!/usr/bin/env python3
"""Build silent MP4 loops and matching covers from the credited scene clips."""
import argparse
from pathlib import Path
import subprocess
import tempfile

MEDIA = Path(__file__).resolve().parent / "web/media"
FPS = 18
WIDTH = 512
HEIGHT = 288
OVERLAP = 1
SCENES = (
    ("rain", 1, 7, "eq=brightness=-0.018:saturation=0.88"),
    ("waves", 2, 8, "eq=brightness=-0.115:gamma=0.78:saturation=0.72"),
    ("stream", 5, 8, "eq=brightness=-0.03:saturation=0.84"),
    ("fire", 9, 8, "eq=brightness=-0.025:saturation=0.9"),
    ("asmr", 2, 6, "eq=brightness=-0.085:gamma=0.82:saturation=0.72"),
)


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *args], check=True)


def build(source: Path, output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="miansheng-motion-") as cache:
        covers = []
        for name, start, seconds, grade in SCENES:
            path = source / f"{name}.mp4"
            process = (
                f"fps={FPS},scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=increase,"
                f"crop={WIDTH}:{HEIGHT},setsar=1,{grade},format=yuv444p"
            )
            if name == "asmr":
                cover = str(output / "asmr.webp")
                cover_time = start
            else:
                cover = str(Path(cache) / f"{name}.png")
                covers.extend(["-i", cover])
                cover_time = start + OVERLAP
            ffmpeg("-ss", str(cover_time), "-i", str(path), "-vf", process,
                   "-frames:v", "1", cover)
            loop = (
                f"[0:v]{process},split=3[m][t][h];"
                f"[m]trim=start={OVERLAP}:end={seconds},setpts=PTS-STARTPTS[main];"
                f"[t]trim=start={seconds}:end={seconds + OVERLAP},setpts=PTS-STARTPTS[tail];"
                f"[h]trim=end={OVERLAP},setpts=PTS-STARTPTS[head];"
                f"[tail][head]blend=all_expr='A*(1-T/{OVERLAP})+B*T/{OVERLAP}':shortest=1[seam];"
                f"[main][seam]concat=n=2:v=1:a=0,fps={FPS},format=yuv420p[out]"
            )
            output_rate = []
            if name == "asmr":
                # The feather colors drift gently in both directions. Drop the
                # duplicate turn frames so the loop steps to a neighboring frame.
                frame_count = seconds * FPS
                loop = (
                    f"[0:v]{process},trim=end_frame={frame_count},split=2[f][r];"
                    "[f]setpts=PTS-STARTPTS[forward];"
                    f"[r]reverse,trim=start_frame=1:end_frame={frame_count - 1},"
                    "setpts=PTS-STARTPTS[backward];"
                    "[forward][backward]concat=n=2:v=1:a=0,"
                    f"settb=1/{FPS},setpts=N,format=yuv420p[out]"
                )
                output_rate = ["-r", str(FPS)]
            ffmpeg("-ss", str(start), "-i", str(path), "-filter_complex_threads", "1",
                   "-filter_complex", loop, "-map", "[out]", "-an", "-c:v", "libx264",
                   "-preset", "slow", "-crf", "26", *output_rate, "-profile:v", "baseline",
                   "-movflags", "+faststart", str(output / f"{name}.mp4"))
        ffmpeg(*covers, "-filter_complex",
               "[0:v][1:v][2:v][3:v]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0[out]",
               "-map", "[out]", "-frames:v", "1", "-c:v", "libwebp", "-quality", "85",
               str(output / "scenes.webp"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Directory with rain, waves, stream, fire and asmr MP4 files")
    parser.add_argument("--output", type=Path, default=MEDIA)
    args = parser.parse_args()
    build(args.sources, args.output)
