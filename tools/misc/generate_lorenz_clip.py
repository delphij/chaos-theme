#!/usr/bin/env python3
"""
Render exampleSite's specimen video: two Lorenz trajectories that start
1/10000 apart, run together for two thirds of the clip, then part -- the
sensitive dependence on initial conditions that gives chaos its name, in the
same Kinari-iro / Suo / Ai-iro palette and attractor motif as the default
social card (generate_default_card.py).

The clip is small on purpose (about 60 KB, 480x270, 10 s of H.264): it lets
the specimen and tools/test_browser.mjs exercise the real video path -- render
hook, lightbox, filmstrip and print placeholder -- without a large binary or
a third-party file in the repository.

Requires: Pillow and ffmpeg (with libx264).

Usage:
  python3 themes/chaos/tools/misc/generate_lorenz_clip.py [--output FILE]
"""

import argparse
import os
import subprocess

from PIL import Image, ImageDraw

from generate_default_card import rk4_step

WIDTH, HEIGHT, FPS, SECONDS = 480, 270, 24, 10
KINARI, SUO, AI = (251, 250, 245), (158, 61, 63), (22, 94, 131)
SIGMA, RHO, BETA = 10.0, 28.0, 8.0 / 3.0
DT = 0.005
STEPS_PER_FRAME = 15  # 0.075 time units a frame
TRAIL = 1200  # points of history drawn behind each head (6 time units)
SETTLE = 4000  # steps onto the attractor; with EPSILON, the pair parts ~2/3 in
EPSILON = 1e-4


def step(p):
    return rk4_step(*p, DT, SIGMA, RHO, BETA)


def project(p):
    """(x, z) onto the frame, the butterfly centred."""
    x, _, z = p
    return (WIDTH / 2 + x * 8.0, HEIGHT / 2 - (z - 25.0) * 5.6)


def trajectories():
    """Yield, per frame, the recent history of both trajectories."""
    a = (0.1, 0.0, 0.0)
    for _ in range(SETTLE):
        a = step(a)
    history = []
    for _ in range(TRAIL):  # a full trail before the first frame
        a = step(a)
        history.append(project(a))
    trail_a, trail_b = list(history), list(history)
    b = (a[0] + EPSILON, a[1], a[2])
    for _ in range(FPS * SECONDS):
        for _ in range(STEPS_PER_FRAME):
            a, b = step(a), step(b)
            trail_a.append(project(a))
            trail_b.append(project(b))
        del trail_a[:-TRAIL], trail_b[:-TRAIL]
        yield trail_a, trail_b


def draw(trail_a, trail_b):
    img = Image.new("RGB", (WIDTH, HEIGHT), KINARI)
    d = ImageDraw.Draw(img)
    # Suo underneath and wider, so while the two coincide it shows as a rim
    # along the Ai-iro line, and then as a line of its own once they part.
    for trail, colour, width in ((trail_a, SUO, 3), (trail_b, AI, 1)):
        d.line(trail, fill=colour, width=width, joint="curve")
        hx, hy = trail[-1]
        d.ellipse((hx - 3, hy - 3, hx + 3, hy + 3), fill=colour)
    return img.tobytes()


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    theme_root = os.path.dirname(os.path.dirname(script_dir))
    default = os.path.join(theme_root, "exampleSite", "content", "posts", "specimen", "lorenz.mp4")
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0].strip())
    parser.add_argument("--output", default=default, help="MP4 file to write (default: %(default)s)")
    args = parser.parse_args()

    ffmpeg = subprocess.Popen(
        [
            "ffmpeg", "-loglevel", "error", "-y",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
            "-c:v", "libx264", "-preset", "veryslow", "-tune", "animation", "-crf", "30",
            "-pix_fmt", "yuv420p", "-threads", "1",
            "-movflags", "+faststart", "-map_metadata", "-1", "-fflags", "+bitexact",
            args.output,
        ],
        stdin=subprocess.PIPE,
    )
    for trail_a, trail_b in trajectories():
        ffmpeg.stdin.write(draw(trail_a, trail_b))
    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")
    print(f"{args.output}: {os.path.getsize(args.output) / 1024:.1f} KB")


if __name__ == "__main__":
    main()
