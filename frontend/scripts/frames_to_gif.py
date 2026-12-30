"""Assemble timed frames from demo-gif.mjs into an animated GIF or, with ffmpeg, an MP4.  Usage: python frames_to_gif.py <framesDir> <out.gif|out.mp4> [width]"""
import subprocess
import sys
from pathlib import Path

from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
width = int(sys.argv[3]) if len(sys.argv) > 3 else 960
files = sorted(src.glob("*.jpg"))
stamps = [int(f.stem.split("_")[1]) for f in files]
durations = [max(b - a, 40) for a, b in zip(stamps, stamps[1:])] + [2500]  # hold the last frame
if out.suffix == ".mp4":
    listing = src / "frames.txt"
    listing.write_text("".join(f"file '{f.name}'\nduration {d / 1000}\n" for f, d in zip(files, durations)) + f"file '{files[-1].name}'\n")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-i", listing, "-r", "30", "-c:v", "libx264", "-crf", "20", "-preset", "slow",
                    "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-movflags", "+faststart", out], check=True)
    print(f"{out}: {out.stat().st_size / 1e6:.1f} MB")
    sys.exit()
images = []
for f in files:
    im = Image.open(f).convert("RGB")
    images.append(im.resize((width, round(im.height * width / im.width)), Image.LANCZOS))
# One palette for the whole recording: with one per frame, the pale backgrounds change tint.
sample = images[:: max(1, len(images) // 8)]
sheet = Image.new("RGB", (width, images[0].height * len(sample)))
for i, im in enumerate(sample):
    sheet.paste(im, (0, i * im.height))
palette = sheet.quantize(colors=256, method=Image.Quantize.MEDIANCUT, kmeans=3)
frames = [im.quantize(palette=palette, dither=Image.Dither.NONE) for im in images]
frames[0].save(out, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True, disposal=1)
print(f"{out}: {len(frames)} frames, {sum(durations) / 1000:.1f} s, {out.stat().st_size / 1e6:.1f} MB")
