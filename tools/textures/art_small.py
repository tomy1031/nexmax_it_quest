"""ヘンディさんの 顔の 絵（public/img/people/hendy.webp）を、丸の 中に 頭の 先まで 入る 形に する。

もとの 絵は 頭の 上が 切れて いるので、同じ 絵の 髪を 上へ のばして 足す（顔・服・描き方は 変えない）。
地の 色は、山本社長・松井社長の 顔の 絵と 同じ クリーム。
作り直す とき: python3 tools/textures/art_small.py public/library/img/characters/hendy/portrait.webp public/img/people/hendy.webp
"""

import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

K = 4  # 4倍で 描いて 縮める
UP = 46  # 上に 足す 高さ（もとの 絵の px）
SIDE = 262  # 切りぬく 四角（もとの 絵の px）。頭の まん中 x=119
BG = (253, 246, 235)

src = Image.open(sys.argv[1]).convert("RGB")
W, H = src.size
big = src.resize((W * K, H * K), Image.LANCZOS)
can = Image.new("RGB", (W * K, (H + UP) * K), (255, 255, 255))
can.paste(big, (0, UP * K))


def pt(x, y):
    return (x * K, (y + UP) * K)


# ── 髪: はえぎわの 上の 毛（y 2〜40）を 上下に 返して つなぐ。上へ 行くほど 横を せまく ──
A = np.asarray(can).copy()
for y in range(UP * K):
    d = (UP * K - y) / K  # 境目からの 高さ
    row = big.crop((0, int((1 + d * 0.62) * K), W * K, int((1 + d * 0.62) * K) + 1))
    s = 1 - 0.55 * (d / UP) ** 2.2
    w = int(W * K * s)
    r = np.asarray(row.resize((w, 1), Image.BILINEAR))[0]
    x0 = int((119 - 119 * s) * K)
    A[y, x0 : x0 + w] = r[: W * K - x0]
hair = Image.fromarray(A)

# 頭の 形（とがった 毛先を 少し つける）
dome = [
    (50, 6), (49, -3), (56, -9), (53, -13), (63, -17), (66, -22), (76, -25), (75, -28), (88, -30), (96, -33),
    (99, -36), (111, -35), (124, -36), (135, -35), (139, -37), (146, -32), (157, -29), (166, -24), (170, -25),
    (173, -18), (180, -13), (187, -10), (184, -5), (188, 3), (188, 6),
]
mask = Image.new("L", can.size, 0)
ImageDraw.Draw(mask).polygon([pt(*p) for p in dome], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(K * 0.35))
# 白が まざった 所は 髪の 色に
h = np.asarray(hair).astype(float)
lum = h.mean(axis=2, keepdims=True)
ink = np.array([27, 25, 26.0])
h = np.where(lum > 110, ink, h)
top = Image.fromarray(h.clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(K * 2.2))
clip = Image.new("L", can.size, 0)
clip.paste(255, (0, 0, W * K, (UP + 2) * K))
clip = clip.filter(ImageFilter.GaussianBlur(K * 0.8))
m = Image.fromarray((np.asarray(mask).astype(float) * np.asarray(clip) / 255).astype("uint8"))
can.paste(top, (0, 0), m)

# 毛の 流れ（つむじから 前へ。まわりと 同じ 太さの 線）
line = Image.new("RGBA", can.size, (0, 0, 0, 0))
d = ImageDraw.Draw(line)
for (x0, y0), (x1, y1), (x2, y2), c in [
    ((112, -35), (92, -26), (74, 2), (8, 7, 9, 235)),
    ((116, -36), (106, -18), (100, 6), (8, 7, 9, 235)),
    ((122, -35), (134, -18), (136, 6), (8, 7, 9, 235)),
    ((128, -36), (150, -26), (166, 4), (8, 7, 9, 235)),
    ((106, -33), (80, -22), (58, 0), (8, 7, 9, 200)),
    ((136, -33), (164, -20), (182, 4), (8, 7, 9, 200)),
    ((98, -30), (88, -20), (84, -8), (92, 86, 82, 190)),
    ((104, -30), (97, -18), (94, -8), (92, 86, 82, 150)),
    ((140, -29), (150, -20), (154, -9), (92, 86, 82, 170)),
    ((134, -30), (141, -18), (143, -8), (92, 86, 82, 130)),
]:
    pts = []
    for k in range(25):
        t = k / 24
        pts.append(pt((1 - t) ** 2 * x0 + 2 * t * (1 - t) * x1 + t * t * x2, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t * t * y2))
    for k in range(24):
        w = max(1, int(K * (0.5 + 1.1 * np.sin(np.pi * (k + 1) / 25))))
        d.line([pts[k], pts[k + 1]], fill=c, width=w)
line = line.filter(ImageFilter.GaussianBlur(K * 0.3))
can.paste(line, (0, 0), line)

# ── 地の 色: 外がわの 白だけ クリームに（髪と 服の 線で 止まる） ──
g = np.asarray(can.convert("L")).astype(float)
flood = Image.fromarray(((g > 226) * 255).astype("uint8")).copy()
for seed in [(2, 2), (W * K - 3, 2), (2, (UP + 150) * K), (W * K - 3, (UP + 150) * K)]:
    if flood.getpixel(seed) == 255:
        ImageDraw.floodfill(flood, seed, 128)
out = (np.asarray(flood) == 128).astype("uint8") * 255
soft = Image.fromarray(out).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(K * 0.3))
a = np.asarray(soft).astype(float)[..., None] / 255
rgb = np.asarray(can).astype(float)
rgb = rgb * (1 - a) + (rgb * np.array(BG) / 255) * a
can = Image.fromarray(rgb.clip(0, 255).astype("uint8"))

# ── 頭が まん中に 来る 四角 ──
x0 = 119 - SIDE // 2
sq = Image.new("RGB", (SIDE * K, SIDE * K), BG)
sq.paste(can, (-x0 * K, 0))
for i in range(-x0 * K):  # 左の 肩の つづき（同じ かたむきで 下げる）
    sq.paste(can.crop((1, 0, 2, SIDE * K)), (-x0 * K - 1 - i, round(i * 0.36)))
sq = sq.resize((320, 320), Image.LANCZOS)
for f in sys.argv[2:]:
    sq.save(f, quality=90, method=6)
