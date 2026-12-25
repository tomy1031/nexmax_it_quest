"""
できあがった 動画の 中で、いくつかの CGの 場面だけを 新しい コマに 差しかえる。ほかの 場面は 元の データの まま 残す（画質が 落ちない）。
  python3 scripts/film/replace.py <CGの フォルダ> <元の.mp4> <出力.mp4> <場面>...
前後の 場面と 重なる 所は、元の 動画の 重なって いない コマを 止めて 使う。webm も 作り直す。
"""

import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

cg, src, out, *shots = sys.argv[1:]
W, H = 1600, 900
FPS, SEGS = json.loads(
    subprocess.check_output(
        ["node", "-e", "import('./scripts/film/timeline.mjs').then(m=>console.log(JSON.stringify([m.FPS,m.TIMELINE])))"]
    )
)
TMP = tempfile.mkdtemp()
FF = ["ffmpeg", "-v", "error", "-y"]

starts, n = [], 0
for seg in SEGS:
    starts.append(n)
    n += round(seg["secs"] * FPS)
starts.append(n)
new = [k for k, seg in enumerate(SEGS) if seg.get("cg") in [[s] for s in shots]]
if len(new) != len(shots):
    sys.exit(f"1画面の CGの 場面だけ 差しかえられる: {shots}")
fade = [round(seg.get("fade", 0) * FPS) for seg in SEGS] + [0]


def old(i):
    """元の 動画の i コマ目。"""
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-ss", f"{(i + 0.25) / FPS:.4f}", "-i", src, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    )
    return np.frombuffer(raw, np.uint8).reshape(H, W, 3).astype(np.float32)


cache = {}


def part(k, i):
    """場面 k の i コマ目。新しい 場面は 書き出した コマ、ほかは 重なりの 外で 止めた 元の コマ。"""
    if k in new:
        im = Image.open(f"{cg}/{SEGS[k]['cg'][0]}/{i:04d}.jpg").convert("RGB")
        return np.asarray(im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS), dtype=np.float32)
    at = starts[k] + min(max(i, fade[k]), starts[k + 1] - starts[k] - 1)
    if at not in cache:
        cache[at] = old(at)
    return cache[at]


changed = {}
for k in new:
    for i in range(starts[k], starts[k + 1] + fade[k + 1]):
        changed[i] = True


def make(i):
    k = max(j for j in range(len(SEGS)) if starts[j] <= i)
    a, j = part(k, i - starts[k]), i - starts[k]
    if k and j < fade[k]:
        u = (j + 1) / (fade[k] + 1)
        a = a * u + part(k - 1, starts[k] - starts[k - 1] + j) * (1 - u)
    return np.clip(a, 0, 255).astype(np.uint8).tobytes()


# 元の 動画の 区切り（そこからなら 単独で 読める コマ）ごとに、変わる 所だけ 作り直す
info = json.loads(
    subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "packet=pts_time,flags", "-of", "json", src])
)["packets"]
keys = sorted(round(float(p["pts_time"]) * FPS) for p in info if "K" in p["flags"]) + [n]
spans = []
for a, b in zip(keys, keys[1:]):
    kind = any(i in changed for i in range(a, b))
    if spans and spans[-1][2] == kind:
        spans[-1][1] = b
    else:
        spans.append([a, b, kind])

files = []
for m, (a, b, kind) in enumerate(spans):
    f = f"{TMP}/{m}.ts"
    files.append(f)
    print("新しく 作る" if kind else "そのまま", f"{a / FPS:.2f}〜{b / FPS:.2f}秒", flush=True)
    if not kind:
        subprocess.check_call(
            [*FF, "-ss", f"{(a + 0.25) / FPS:.4f}", "-i", src, "-an", "-c", "copy", "-frames:v", str(b - a), "-f", "mpegts", f]
        )
        continue
    enc = subprocess.Popen(
        [*FF, "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "slow",
         "-crf", "28", "-pix_fmt", "yuv420p", "-f", "mpegts", f],
        stdin=subprocess.PIPE,
    )
    dec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-ss", f"{(a + 0.25) / FPS:.4f}", "-i", src, "-frames:v", str(b - a), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE,
    )
    for i in range(a, b):
        keep = dec.stdout.read(W * H * 3)
        enc.stdin.write(make(i) if i in changed else keep)
    enc.stdin.close()
    if enc.wait():
        sys.exit("ffmpeg に 失敗した")

# 1つずつ 正しい 時刻に ならべて つなぐ（時刻を 付け直すので、コマは 欠けない）
with open(f"{TMP}/list.txt", "w") as f:
    for name, (a, b, _) in zip(files, spans):
        f.write(f"file '{name}'\nduration {(b - a) / FPS:.6f}\n")
done = f"{TMP}/done.mp4"
subprocess.check_call(
    [*FF, "-f", "concat", "-safe", "0", "-i", f"{TMP}/list.txt", "-i", src, "-map", "0:v", "-map", "1:a", "-c", "copy",
     "-video_track_timescale", "12288", "-movflags", "+faststart", done]
)
count = len(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "frame=pts", "-of", "csv=p=0", done]).split())
if count != n:
    sys.exit(f"コマの 数が 合わない: {count} / {n}")
os.replace(done, out)
subprocess.check_call(
    [*FF, "-i", out, "-vf", "scale=1280:-2", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "42", "-row-mt", "1", "-tile-columns", "2",
     "-threads", "4", "-cpu-used", "4", "-g", "96", "-c:a", "libopus", "-b:a", "96k", out.replace(".mp4", ".webm")]
)
print(out, n / FPS, "秒")
