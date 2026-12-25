"""
今の 動画に、動く 絵と 切りかえの 形を 重ねて 見る（800×450）。開発サーバーを 立てて から:
  python3 scripts/film/preview.py <はじめの 秒> <おわりの 秒> <出力（.mp4 も .jpg も この 名前に なる）> [--group 1] [--safe]
    --group 1     組1の 動く 絵を 書き出して 重ねる（1,2,3 と 書くと 3つ）。書かないと 切りかえだけ
    --safe        字幕と「とばす」の 場所を 薄い 四角で しめし、そこに 重なる 動く 絵の 秒を 知らせる
    --every 2     一覧の 絵に ならべる コマの 間（何も 書かないと 24まいに おさまる ように 決める）
    --cut '{"kind":"spin","secs":0.5}@41'  時間割を 変えずに、41秒の 切りかえを 試す（いくつでも）
    --base <mp4>  下に しく 動画（何も 書かないと public/video/opening.mp4）
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import layers

w, h = 800, 450
#: 下に しく 動画に もう 入って いる 切りかえの 長さ（秒）。はじめは 黒からの 入り
BAKED = {0: 0.42, 6.25: 0.25, 14: 0.35, 18.25: 0.3, 23.5: 0.4, 35.25: 0.5, 40.75: 0.25, 50.25: 0.4, 53.5: 0.3, 74: 0.4, 81: 0.4, 85.75: 0.4}

p = argparse.ArgumentParser()
p.add_argument("start", type=float)
p.add_argument("end", type=float)
p.add_argument("out")
p.add_argument("--group", default="")
p.add_argument("--safe", action="store_true")
p.add_argument("--every", type=int)
p.add_argument("--cut", action="append", default=[])
p.add_argument("--base", default="public/video/opening.mp4")
p.add_argument("--port", default="5174")
o = p.parse_args()
began = time.time()
FPS, SEGS, _ = layers.timeline()
END = SEGS[-1]["_at"] + SEGS[-1]["_len"]
for text in o.cut:
    spec, at = text.rsplit("@", 1)
    seg = min(SEGS, key=lambda s: abs(s["_at"] / FPS - float(at)))
    cut = json.loads(spec)
    lead = cut.get("lead", cut["secs"] / 2 if cut["kind"] == "band" else 0)
    seg["_cut"] = {**cut, "_from": -round(lead * FPS), "_n": max(1, round(cut["secs"] * FPS))}

f0, f1 = round(o.start * FPS), min(END, round(o.end * FPS))
# 切りかえの 相手の コマも 要るので、前後 1秒を 足して 読む
g0, g1 = max(0, f0 - FPS), min(END, f1 + FPS)
raw = subprocess.check_output(
    ["ffmpeg", "-v", "error", "-ss", str(g0 / FPS), "-i", o.base, "-frames:v", str(g1 - g0), "-vf", f"scale={w}:{h}",
     "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
)
BASE = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)

tmp = tempfile.mkdtemp(prefix="film-preview-")
groups = [g for g in o.group.split(",") if g]
draw = [
    subprocess.Popen(["node", "scripts/film/render-graphics.mjs", tmp, g, str(f0 / FPS), str(f1 / FPS), "--scale", "0.5", "--port", o.port])
    for g in groups
]
if any([d.wait() for d in draw]):
    sys.exit("動く 絵を 書き出せなかった")
DIRS = [f"{tmp}/graphics-{g}" for g in groups]
LINES = json.load(open("content/movies/opening.json"))["lines"]


def base(k, i):
    """場面 k の i コマ目。もう 入って いる 切りかえの 間の コマは 使わず、いちばん 近い きれいな コマで 代わりに する。"""
    seg = SEGS[k]
    lo = seg["_at"] + round(BAKED.get(seg["_at"] / FPS, 0) * FPS)
    f = min(max(seg["_at"] + i, lo), seg["_at"] + seg["_len"] - 1)
    a = BASE[min(max(f - g0, 0), len(BASE) - 1)].astype(np.float32)
    return layers.split(a, seg["split"]) if seg.get("split") else a


def hits(f):
    """字幕・「とばす」の 場所に、動く 絵が どれだけ 重なるか（0〜1）。"""
    zero = np.zeros((h, w, 3), np.float32)
    ink = np.abs(layers.graphics(zero, DIRS, f) - layers.graphics(zero + 255, DIRS, f) + 255).max(axis=2) > 60
    out = {}
    t = f / FPS
    for name, (x0, y0, x1, y1), on in (
        ("字幕", layers.CAPTION, any(q["start"] <= t < q["end"] for q in LINES)),
        ("とばす", layers.SKIP, True),
    ):
        part = ink[y0 // 2 : y1 // 2, x0 // 2 : x1 // 2].mean() if on else 0
        if part > 0.004:
            out[name] = part
    return out


def make(f):
    live, u, cut = layers.on_air(SEGS, f)
    shots = [base(*q) for q in live]
    if u is None:
        a = shots[0]
    elif cut["kind"] == "fade" and f >= SEGS[live[-1][0]]["_at"] and live[-1][0] in KEEP:
        a = BASE[f - g0].astype(np.float32)  # もう 入って いる 重ねは そのまま
    else:
        a = layers.join(shots[0] if len(shots) == 2 else None, shots[-1], u, cut)
    a = layers.graphics(a, DIRS, f)
    bad = hits(f) if o.safe and DIRS else {}
    if o.safe:
        a = layers.mark(a, f, FPS, LINES)
    return np.clip(a, 0, 255).astype(np.uint8), bad


KEEP = {k for k, s in enumerate(SEGS) if s.get("_cut", {}).get("secs") == BAKED.get(s["_at"] / FPS)}
name = o.out.removesuffix(".mp4").removesuffix(".jpg")
os.makedirs(os.path.dirname(os.path.abspath(name)), exist_ok=True)
frames = list(range(f0, f1))
enc = subprocess.Popen(
    ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
     "-ss", str(f0 / FPS), "-t", str(len(frames) / FPS), "-i", o.base, "-map", "0:v", "-map", "1:a",
     "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", f"{name}.mp4"],
    stdin=subprocess.PIPE,
)
every = o.every or max(1, -(-len(frames) // 24))
cells, over = [], {}
with ThreadPoolExecutor(3) as pool:
    for f, (a, bad) in zip(frames, pool.map(make, frames)):
        enc.stdin.write(a.tobytes())
        for key in bad:
            over.setdefault(key, []).append(f / FPS)
        if (f - f0) % every == 0:
            im = Image.fromarray(a).resize((480, 270), Image.LANCZOS)
            ImageDraw.Draw(im).text((6, 254), f"{f / FPS:.2f}", fill="white", stroke_width=2, stroke_fill="black")
            cells.append(im)
enc.stdin.close()
enc.wait()
cols = 5 if len(cells) > 12 else 4
sheet = Image.new("RGB", (cols * 480, -(-len(cells) // cols) * 270))
for i, im in enumerate(cells):
    sheet.paste(im, (i % cols * 480, i // cols * 270))
sheet.save(f"{name}.jpg", quality=84)
shutil.rmtree(tmp)
for key, ts in over.items():
    print(f"{key}の 場所に 動く 絵が 重なる: {ts[0]:.2f}〜{ts[-1]:.2f}秒（{len(ts)}コマ）")
print(f"{name}.mp4 {name}.jpg {len(frames)}コマ {time.time() - began:.1f}s")
