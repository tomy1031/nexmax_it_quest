"""
書き出した コマを 時間割（timeline.mjs）どおりに つないで、ffmpeg に わたす。
  python3 scripts/film/compose.py <CGの フォルダ> <プレイ映像の フォルダ> <音.wav> <出力.mp4>
"""

import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

cg, play, sound, out = sys.argv[1:5]
W, H = 1600, 900
tl = json.loads(
    subprocess.check_output(
        ["node", "-e", "import('./scripts/film/timeline.mjs').then(m=>console.log(JSON.stringify([m.FPS,m.TIMELINE])))"]
    )
)
FPS, SEGS = tl


def load(path, box=(W, H)):
    im = Image.open(path).convert("RGB")
    return im if im.size == box else im.resize(box, Image.LANCZOS)


def frame(seg, i):
    """場面の i コマ目。コマが 足りなければ 最後の コマを 使う。"""
    if "play" in seg:
        n = seg["_n"]
        im = load(f"{play}/{seg['play']}/{min(i, n - 1):04d}.jpg")
        # 少しずつ 寄る（止まって 見えない ように）
        z = 1 + 0.045 * i / (seg["secs"] * FPS)
        w, h = W / z, H / z
        im = im.resize((W, H), Image.BICUBIC, box=((W - w) / 2, (H - h) / 2, (W + w) / 2, (H + h) / 2))
        a = np.asarray(im, dtype=np.float32)
        if seg.get("gray"):
            g = a @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
            a = (g[..., None] * 0.86 + a * 0.14) * np.array([0.86, 0.9, 1.02], dtype=np.float32) * VIG
        return a
    parts = [np.asarray(load(f"{cg}/{s}/{i:04d}.jpg", (W // len(seg["cg"]), H)), dtype=np.float32) for s in seg["cg"]]
    if len(parts) == 1:
        return parts[0]
    a = np.concatenate(parts, axis=1)
    a[:, W // 2 - 3 : W // 2 + 3] = 255
    return a


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = (1 - 0.55 * np.clip(np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) - 0.55, 0, 1))[..., None]

jobs = []
for k, seg in enumerate(SEGS):
    if "play" in seg:
        import glob

        seg["_n"] = len(glob.glob(f"{play}/{seg['play']}/*.jpg"))
    for i in range(round(seg["secs"] * FPS)):
        jobs.append((k, i))


def make(job):
    k, i = job
    seg = SEGS[k]
    a = frame(seg, i)
    f = round(seg.get("fade", 0) * FPS)
    if k and i < f:
        prev = SEGS[k - 1]
        b = frame(prev, round(prev["secs"] * FPS) + i)
        u = (i + 1) / (f + 1)
        a = a * u + b * (1 - u)
    # 最後は 朝の 白い 光へ
    n = round(seg["secs"] * FPS)
    if k == len(SEGS) - 1 and i > n - 16:
        u = (i - n + 16) / 16
        a = a * (1 - u) + 255 * u
    if k == 0 and i < 10:
        a = a * (i / 10)
    return np.clip(a, 0, 255).astype(np.uint8).tobytes()


enc = subprocess.Popen(
    ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
     "-i", sound, "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
     "-movflags", "+faststart", "-shortest", out],
    stdin=subprocess.PIPE,
)
with ThreadPoolExecutor(4) as pool:
    for start in range(0, len(jobs), 48):
        for data in pool.map(make, jobs[start : start + 48]):
            enc.stdin.write(data)
enc.stdin.close()
if enc.wait():
    sys.exit("ffmpeg に 失敗した")

# H.264 が 流せない ブラウザ（Chromium の 素の 版 など）の ための webm と、読みこむ 間の 絵
webm = out.replace(".mp4", ".webm")
subprocess.check_call(
    ["ffmpeg", "-v", "error", "-y", "-i", out, "-vf", "scale=1280:-2", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "42",
     "-row-mt", "1", "-tile-columns", "2", "-threads", "4", "-cpu-used", "4", "-g", "96", "-c:a", "libopus", "-b:a", "96k", webm]
)
Image.fromarray(frame(SEGS[0], 24).astype(np.uint8)).save(out.replace(".mp4", "-poster.webp"), quality=80)
print(out, len(jobs) / FPS, "秒")
