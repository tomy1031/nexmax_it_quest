"""
書き出した コマを 時間割（timeline.mjs）どおりに つないで、動く 絵を 重ね、ffmpeg に わたす。
  python3 scripts/film/compose.py <CGの フォルダ> <プレイ映像の フォルダ> <音.wav> <出力.mp4> [動く 絵の フォルダ] [はじめの 秒 おわりの 秒]
動く 絵の フォルダは render-graphics.mjs の 出力（中に graphics-1・2・3）。秒を 書くと、その 間だけの mp4 を 作る（確かめる 時）。
"""

import glob
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import layers

cg, play, sound, out, *rest = sys.argv[1:]
W, H = layers.W, layers.H
FPS, SEGS, POSTER = layers.timeline()
GRAPHICS = sorted(glob.glob(f"{rest[0]}/graphics-*")) if rest else []
PART = [float(x) for x in rest[1:3]]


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
        return layers.split(a, seg["split"]) if seg.get("split") else a
    i = min(i, seg["_n"] - 1)
    parts = [np.asarray(load(f"{cg}/{s}/{i:04d}.jpg", (W // len(seg["cg"]), H)), dtype=np.float32) for s in seg["cg"]]
    if len(parts) == 1:
        return parts[0]
    a = np.concatenate(parts, axis=1)
    a[:, W // 2 - 3 : W // 2 + 3] = 255
    return a


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = (1 - 0.55 * np.clip(np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) - 0.55, 0, 1))[..., None]

for seg in SEGS:
    seg["_n"] = len(glob.glob(f"{play}/{seg['play']}/*.jpg" if "play" in seg else f"{cg}/{seg['cg'][0]}/*.jpg"))
END = SEGS[-1]["_at"] + SEGS[-1]["_len"]


def make(f):
    """動画の f コマ目。場面 → 切りかえ → 動く 絵 → 最後の 白い 光 の 順に 重ねる。"""
    live, u, cut = layers.on_air(SEGS, f)
    shots = [frame(SEGS[k], i) for k, i in live]
    a = shots[0] if u is None else layers.join(shots[0] if len(shots) == 2 else None, shots[-1], u, cut)
    a = layers.graphics(a, GRAPHICS, f)
    # 最後は 朝の 白い 光へ
    if f > END - 16:
        u = (f - END + 16) / 16
        a = a * (1 - u) + 255 * u
    return np.clip(a, 0, 255).astype(np.uint8)


jobs = range(round(PART[0] * FPS), min(END, round(PART[1] * FPS))) if PART else range(END)
cut_sound = ["-ss", str(PART[0]), "-t", str(len(jobs) / FPS)] if PART else []
enc = subprocess.Popen(
    ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
     *cut_sound, "-i", sound, "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
     "-movflags", "+faststart", "-shortest", out],
    stdin=subprocess.PIPE,
)
with ThreadPoolExecutor(4) as pool:
    for start in range(0, len(jobs), 48):
        for data in pool.map(make, jobs[start : start + 48]):
            enc.stdin.write(data.tobytes())
enc.stdin.close()
if enc.wait():
    sys.exit("ffmpeg に 失敗した")
if PART:
    sys.exit(print(out, len(jobs) / FPS, "秒"))

# H.264 が 流せない ブラウザ（Chromium の 素の 版 など）の ための webm と、読みこむ 間の 絵
webm = out.replace(".mp4", ".webm")
subprocess.check_call(
    ["ffmpeg", "-v", "error", "-y", "-i", out, "-vf", "scale=1280:-2", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "42",
     "-row-mt", "1", "-tile-columns", "2", "-threads", "4", "-cpu-used", "4", "-g", "96", "-c:a", "libopus", "-b:a", "96k", webm]
)
Image.fromarray(make(round(POSTER * FPS))).save(out.replace(".mp4", "-poster.webp"), quality=80)
print(out, len(jobs) / FPS, "秒", *(f"{os.path.getsize(p) / 1e6:.1f}MB" for p in (out, webm)))
