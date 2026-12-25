"""
店の 場面（s4-mise）の 仮の 絵を 作る。画像生成の 絵が できたら、同じ 名前・同じ 割り付けで 上書きする。

使い方:  python3 tools/textures/art_s4-mise.py [名前 …]
出力: public/img/tex/art/<名前>.webp（大きさと ます目は 下の 表 = src/factory/art-parts.tsx の SHEETS と 同じ）
包みの 地の 色は src/factory/art-parts.tsx の GOODS_COLOR などと そろえる（箱の 横の 色に なる）。
"""

import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
IMG = os.path.join(ROOT, "public", "img")
OUT = os.path.join(IMG, "tex", "art")
K = 4  # 4倍で 描いて 縮める


def rgb(h):
    if isinstance(h, tuple):
        return h
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    a = rgb(a) if isinstance(a, str) else a
    b = rgb(b) if isinstance(b, str) else b
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def save(im, name, quality=82, limit=60):
    path = os.path.join(OUT, f"{name}.webp")
    while True:
        im.save(path, quality=quality, method=6, alpha_quality=80)
        kb = os.path.getsize(path) / 1024
        if kb <= limit or quality < 40:
            break
        quality -= 5
    print(f"{name}: {im.size} {kb:.0f}KB q{quality}")


def grad(w, h, top, bottom):
    t = np.linspace(0, 1, h)[:, None, None]
    a = np.array(mix(top, top, 0))[None, None] * (1 - t) + np.array(mix(bottom, bottom, 0))[None, None] * t
    return Image.fromarray(np.repeat(a, w, axis=1).astype("uint8"), "RGB")


def noise(im, k=0.03, seed=1, scales=(60, 14, 3)):
    """紙の ような、うすい むら。"""
    r = np.random.default_rng(seed)
    a = np.asarray(im.convert("RGB"), dtype=float)
    h, w = a.shape[:2]
    n = np.zeros((h, w))
    for i, s in enumerate(scales):
        sm = Image.fromarray(np.clip(r.normal(size=(max(2, h // s), max(2, w // s))) * 40 + 128, 0, 255).astype("uint8"))
        n += (np.asarray(sm.resize((w, h), Image.BICUBIC), dtype=float) / 128 - 1) * [1, 0.6, 0.45][i]
    return Image.fromarray(np.clip(a * (1 + n[..., None] * k), 0, 255).astype("uint8"))


def food(name, cx, cy, r, size):
    """料理の 絵から 丸く 切りぬく（cx・cy・r は 0〜1）。"""
    d = "words" if os.path.exists(os.path.join(IMG, "words", f"{name}.webp")) and not os.path.exists(os.path.join(IMG, "foods", f"{name}.webp")) else "foods"
    im = Image.open(os.path.join(IMG, d, f"{name}.webp")).convert("RGB")
    w = im.width
    box = [round((cx - r) * w), round((cy - r) * w), round((cx + r) * w), round((cy + r) * w)]
    return im.crop(box).resize((size, size), Image.LANCZOS)


def disc(size):
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).ellipse([1, 1, size - 2, size - 2], fill=255)
    return m


def rrect_mask(w, h, r):
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], r, fill=255)
    return m


def star(d, x, y, r, c, n=5, inner=0.45, rot=-90):
    pts = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        q = r if i % 2 == 0 else r * inner
        pts.append((x + math.cos(a) * q, y + math.sin(a) * q))
    d.polygon(pts, fill=c)


def leaf(im, x, y, L, W, ang, c, vein=None):
    """葉 1まい（はしが とがった 形）。"""
    s = int(L * 2.4)
    t = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    pts = []
    for i in range(25):
        u = i / 24
        pts.append((s / 2 - L / 2 + L * u, s / 2 - W / 2 * math.sin(math.pi * u) ** 0.8))
    for i in range(25):
        u = 1 - i / 24
        pts.append((s / 2 - L / 2 + L * u, s / 2 + W / 2 * math.sin(math.pi * u) ** 0.8))
    d.polygon(pts, fill=c)
    if vein:
        d.line([s / 2 - L * 0.42, s / 2, s / 2 + L * 0.4, s / 2], fill=vein, width=max(2, int(W * 0.07)))
    t = t.rotate(-ang, Image.BICUBIC)
    im.paste(t, (round(x - s / 2), round(y - s / 2)), t)


def ball(d, x, y, r, c, hi=True):
    d.ellipse([x - r, y - r, x + r, y + r], fill=mix(c, "#6b3a2a", 0.14))
    d.ellipse([x - r, y - r, x + r * 0.9, y + r * 0.88], fill=c if isinstance(c, tuple) else rgb(c))
    if hi:
        d.ellipse([x - r * 0.55, y - r * 0.6, x - r * 0.05, y - r * 0.2], fill=mix(c, "#ffffff", 0.55))


# ── 包みの 絵の しるし（まん中 x・y、大きさ r） ──


def m_photo(name, cx, cy, r0, ring="#ffffff"):
    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        q = round(r * 1.08)
        d.ellipse([x - q, y - q, x + q, y + q], fill=rgb(ring))
        s = round(r * 2)
        im.paste(food(name, cx, cy, r0, s), (round(x - r), round(y - r)), disc(s))

    return f


def m_chips(c="#ffd873"):
    def f(im, x, y, r):
        for i, (dx, dy, a) in enumerate([(-0.45, 0.3, 20), (0.5, 0.35, -25), (0.05, -0.35, 5), (0.0, 0.45, -8)]):
            leaf(im, x + dx * r, y + dy * r, r * 1.25, r * 0.95, a, mix(c, "#c98325", 0.28))
            leaf(im, x + dx * r, y + dy * r - r * 0.05, r * 1.15, r * 0.82, a, rgb(c))
            leaf(im, x + dx * r - r * 0.1, y + dy * r - r * 0.12, r * 0.6, r * 0.3, a, mix(c, "#ffffff", 0.45))

    return f


def m_cookie(c="#d9a05b", chip="#6b3d25"):
    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        for dx, dy, q in [(-0.38, 0.18, 0.66), (0.4, -0.2, 0.68)]:
            a, b = x + dx * r, y + dy * r
            ball(d, a, b, q * r, c, False)
            for i in range(7):
                t = i * 2.4
                k = q * r * (0.2 + 0.11 * i) * 0.85
                e = r * 0.085
                d.ellipse([a + math.cos(t) * k - e, b + math.sin(t) * k - e, a + math.cos(t) * k + e, b + math.sin(t) * k + e], fill=rgb(chip))

    return f


def m_choco(im, x, y, r):
    d = ImageDraw.Draw(im)
    for i in range(2):
        for j in range(3):
            a, b = x - r * 0.72 + i * r * 0.74, y - r * 0.95 + j * r * 0.66
            d.rounded_rectangle([a, b, a + r * 0.7, b + r * 0.62], r * 0.08, fill=rgb("#6d3d28"))
            d.rounded_rectangle([a + r * 0.09, b + r * 0.08, a + r * 0.61, b + r * 0.52], r * 0.06, fill=rgb("#8a5237"))
            d.line([a + r * 0.13, b + r * 0.13, a + r * 0.5, b + r * 0.13], fill=rgb("#b57a58"), width=max(2, int(r * 0.05)))


def m_berry(im, x, y, r):
    d = ImageDraw.Draw(im)
    for dx, dy, q in [(-0.42, 0.12, 0.62), (0.4, 0.2, 0.56)]:
        a, b, s = x + dx * r, y + dy * r, q * r
        pts = [(a + math.cos(t) * s * (1 if math.sin(t) < 0 else 1 - 0.35 * math.sin(t)), b + math.sin(t) * s * 1.25) for t in np.linspace(0, 6.283, 40)]
        d.polygon(pts, fill=rgb("#ee5468"))
        for i in range(9):
            t = i * 2.4
            k = s * 0.24 * math.sqrt(i)
            d.ellipse([a + math.cos(t) * k - 3, b + math.sin(t) * k - 4, a + math.cos(t) * k + 3, b + math.sin(t) * k + 4], fill=rgb("#ffd98a"))
        for i in range(5):
            leaf(im, a + (i - 2) * s * 0.26, b - s * 0.98, s * 0.6, s * 0.28, 90 + (i - 2) * 32, rgb("#5fae57"))


def m_fruit(c, seg=None, leafc="#5fae57"):
    """丸い くだもの（オレンジ・レモン・ゆず・りんご）。seg を 渡すと 切り口も。"""

    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        ball(d, x - r * 0.25, y - r * 0.02, r * 0.72, c)
        leaf(im, x - r * 0.05, y - r * 0.8, r * 0.62, r * 0.3, -30, rgb(leafc), mix(leafc, "#ffffff", 0.4))
        if seg:
            a, b, q = x + r * 0.42, y + r * 0.34, r * 0.56
            d.ellipse([a - q, b - q, a + q, b + q], fill=mix(c, "#ffffff", 0.08))
            d.ellipse([a - q * 0.88, b - q * 0.88, a + q * 0.88, b + q * 0.88], fill=rgb("#fff8e4"))
            for i in range(8):
                t0 = i * 45 + 5
                d.pieslice([a - q * 0.8, b - q * 0.8, a + q * 0.8, b + q * 0.8], t0, t0 + 36, fill=rgb(seg))

    return f


def m_grape(c="#8f63c4"):
    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        leaf(im, x + r * 0.2, y - r * 0.82, r * 0.8, r * 0.45, -20, rgb("#6ab35c"), rgb("#a8d88e"))
        for row, n in enumerate([3, 4, 3, 2, 1]):
            for i in range(n):
                ball(d, x + (i - (n - 1) / 2) * r * 0.46, y - r * 0.45 + row * r * 0.37, r * 0.27, c)

    return f


def m_leaf(c="#5aa657", v="#b9e0a0"):
    def f(im, x, y, r):
        leaf(im, x - r * 0.28, y + r * 0.1, r * 1.5, r * 0.7, -128, rgb(c), rgb(v))
        leaf(im, x + r * 0.32, y + r * 0.16, r * 1.35, r * 0.62, -52, mix(c, "#ffffff", 0.18), rgb(v))
        leaf(im, x + r * 0.02, y - r * 0.32, r * 1.15, r * 0.5, -90, mix(c, "#ffffff", 0.32), rgb(v))

    return f


def m_drop(c="#58b6e8", small=True):
    def one(im, x, y, r, c):
        d = ImageDraw.Draw(im)
        pts = []
        for t in np.linspace(0, 6.283, 60):
            k = 1 if math.sin(t) > -0.15 else 1 + (abs(math.sin(t)) - 0.15) ** 1.4 * 0.95
            pts.append((x + math.cos(t) * r * (1 if math.sin(t) > -0.15 else (1 - (abs(math.sin(t)) - 0.15) * 0.45)), y + math.sin(t) * r * k))
        d.polygon(pts, fill=rgb(c) if isinstance(c, str) else c)
        d.pieslice([x - r * 0.7, y - r * 0.6, x + r * 0.7, y + r * 0.72], 100, 170, fill=mix(c, "#ffffff", 0.45))
        d.ellipse([x - r * 0.5, y - r * 0.44, x + r * 0.62, y + r * 0.62], fill=rgb(c) if isinstance(c, str) else c)

    def f(im, x, y, r):
        one(im, x - (r * 0.15 if small else 0), y + r * 0.1, r * 0.66, c)
        if small:
            one(im, x + r * 0.62, y + r * 0.45, r * 0.32, mix(c, "#ffffff", 0.25))

    return f


def m_bubbles(cs=("#8fd3f2", "#c5e9fa", "#f7b7d2")):
    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        for i, (dx, dy, q) in enumerate([(-0.4, 0.25, 0.55), (0.42, 0.05, 0.46), (-0.05, -0.5, 0.36), (0.2, 0.62, 0.3), (0.72, -0.5, 0.2), (-0.75, -0.42, 0.22)]):
            a, b, s = x + dx * r, y + dy * r, q * r
            c = cs[i % len(cs)]
            d.ellipse([a - s, b - s, a + s, b + s], fill=rgb(c), outline=mix(c, "#ffffff", 0.7), width=max(2, int(r * 0.05)))
            d.ellipse([a - s * 0.55, b - s * 0.62, a - s * 0.08, b - s * 0.2], fill=(255, 255, 255))

    return f


def m_flower(c="#f7a3bd", mid="#ffd56b", n=5):
    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        for i in range(n):
            t = math.radians(-90 + i * 360 / n)
            a, b, s = x + math.cos(t) * r * 0.52, y + math.sin(t) * r * 0.52, r * 0.46
            d.ellipse([a - s, b - s, a + s, b + s], fill=rgb(c))
        for i in range(n):
            t = math.radians(-90 + i * 360 / n)
            a, b, s = x + math.cos(t) * r * 0.5, y + math.sin(t) * r * 0.5, r * 0.26
            d.ellipse([a - s, b - s, a + s, b + s], fill=mix(c, "#ffffff", 0.4))
        s = r * 0.26
        d.ellipse([x - s, y - s, x + s, y + s], fill=rgb(mid))

    return f


def m_cat(c="#f0a95c"):
    def f(im, x, y, r):
        d = ImageDraw.Draw(im)
        for s in (-1, 1):
            d.polygon([(x + s * r * 0.78, y - r * 0.9), (x + s * r * 0.82, y - r * 0.05), (x + s * r * 0.15, y - r * 0.5)], fill=rgb(c))
            d.polygon([(x + s * r * 0.68, y - r * 0.68), (x + s * r * 0.7, y - r * 0.25), (x + s * r * 0.35, y - r * 0.48)], fill=rgb("#ffc9c0"))
        d.ellipse([x - r * 0.88, y - r * 0.62, x + r * 0.88, y + r * 0.82], fill=rgb(c))
        d.ellipse([x - r * 0.42, y + r * 0.08, x + r * 0.42, y + r * 0.7], fill=rgb("#fff6e8"))
        for s in (-1, 1):
            d.ellipse([x + s * r * 0.42 - r * 0.11, y - r * 0.12, x + s * r * 0.42 + r * 0.11, y + r * 0.14], fill=rgb("#4a342c"))
            d.arc([x - r * 0.14 + s * r * 0.14, y + r * 0.2, x + r * 0.14 + s * r * 0.14, y + r * 0.44], 10, 170, fill=rgb("#4a342c"), width=max(2, int(r * 0.06)))
        d.ellipse([x - r * 0.09, y + r * 0.16, x + r * 0.09, y + r * 0.29], fill=rgb("#e98a86"))

    return f


def m_tooth(im, x, y, r):
    d = ImageDraw.Draw(im)
    c = (255, 255, 255)
    e = rgb("#bfe0f2")
    for col, o in ((e, r * 0.07), (c, 0)):
        d.rounded_rectangle([x - r * 0.72 - o, y - r * 0.75 - o, x + r * 0.72 + o, y + r * 0.2 + o], r * 0.42, fill=col)
        for s in (-1, 1):
            d.ellipse([x + s * r * 0.36 - r * 0.33 - o, y - r * 0.3, x + s * r * 0.36 + r * 0.33 + o, y + r * 0.82 + o], fill=col)
    star(d, x + r * 0.66, y - r * 0.68, r * 0.36, rgb("#ffe07a"), 4, 0.3)


def m_tissue(im, x, y, r):
    d = ImageDraw.Draw(im)
    d.polygon([(x - r * 0.55, y + r * 0.1), (x - r * 0.75, y - r * 0.75), (x - r * 0.15, y - r * 0.5), (x + r * 0.2, y - r * 0.95), (x + r * 0.72, y - r * 0.55), (x + r * 0.55, y + r * 0.1)], fill=(255, 255, 255))
    d.line([x - r * 0.1, y - r * 0.45, x - r * 0.18, y + r * 0.05], fill=rgb("#d9e3ec"), width=max(2, int(r * 0.06)))
    d.ellipse([x - r * 0.72, y - r * 0.05, x + r * 0.72, y + r * 0.35], fill=rgb("#e78fae"))
    m_flower("#fff3f7", "#ffd56b")(im, x - r * 0.45, y + r * 0.72, r * 0.26)
    m_flower("#fff3f7", "#ffd56b")(im, x + r * 0.4, y + r * 0.76, r * 0.3)


def m_corn(im, x, y, r):
    leaf(im, x - r * 0.4, y + r * 0.3, r * 1.6, r * 0.55, -110, rgb("#73b85d"))
    leaf(im, x, y - r * 0.02, r * 1.9, r * 0.82, -82, rgb("#ffd34d"))
    d = ImageDraw.Draw(im)
    for i in range(6):
        for j in range(3):
            a, b = x - r * 0.24 + j * r * 0.23 + i * r * 0.03, y + r * 0.5 - i * r * 0.24
            d.ellipse([a - r * 0.1, b - r * 0.1, a + r * 0.1, b + r * 0.1], fill=rgb("#ffe48c"))
    leaf(im, x + r * 0.38, y + r * 0.42, r * 1.4, r * 0.5, -62, rgb("#5fa851"))


def m_candy(im, x, y, r):
    d = ImageDraw.Draw(im)
    for dx, dy, q, c in [(-0.35, -0.3, 0.46, "#f58fb0"), (0.4, 0.02, 0.46, "#7ec8ea"), (-0.2, 0.5, 0.46, "#ffcf5a")]:
        a, b, s = x + dx * r, y + dy * r, q * r
        for k in (-1, 1):
            d.polygon([(a + k * s * 0.7, b), (a + k * s * 1.55, b - s * 0.55), (a + k * s * 1.55, b + s * 0.55)], fill=mix(c, "#ffffff", 0.35))
        ball(d, a, b, s * 0.85, c)


def m_beans(im, x, y, r):
    for dx, dy, a in [(-0.45, 0.15, 30), (0.35, -0.3, -30), (0.3, 0.55, 15), (-0.35, -0.6, -12)]:
        leaf(im, x + dx * r, y + dy * r, r * 0.92, r * 0.72, a, rgb("#7a4a30"))
        leaf(im, x + dx * r, y + dy * r, r * 0.8, r * 0.1, a, rgb("#c99a70"))


def m_wave(im, x, y, r):
    d = ImageDraw.Draw(im)
    for i, c in enumerate(["#3f94dc", "#7cc3f0", "#ffffff"]):
        pts = [(x - r * 1.05 + t * r * 2.1, y - r * 0.35 + i * r * 0.42 + math.sin(t * 6.3 + i) * r * 0.17) for t in np.linspace(0, 1, 40)]
        d.line(pts, fill=rgb(c), width=int(r * 0.25), joint="curve")


def m_mountain(im, x, y, r):
    d = ImageDraw.Draw(im)
    d.polygon([(x - r, y + r * 0.45), (x - r * 0.22, y - r * 0.72), (x + r * 0.22, y - r * 0.72), (x + r, y + r * 0.45)], fill=rgb("#4d93cf"))
    d.polygon([(x - r * 0.48, y - r * 0.32), (x - r * 0.22, y - r * 0.72), (x + r * 0.22, y - r * 0.72), (x + r * 0.48, y - r * 0.32), (x + r * 0.2, y - r * 0.18), (x, y - r * 0.36), (x - r * 0.22, y - r * 0.16)], fill=(255, 255, 255))
    for i in range(3):
        d.line([x - r * 0.85, y + r * (0.55 + i * 0.16), x + r * 0.85, y + r * (0.55 + i * 0.16)], fill=mix("#7cc3f0", "#ffffff", i * 0.25), width=int(r * 0.08))


def m_milk(im, x, y, r):
    d = ImageDraw.Draw(im)
    pts = []
    for i in range(16):
        a = i / 16 * 6.283
        q = r * (0.92 if i % 2 else 0.68)
        pts.append((x + math.cos(a) * q, y + math.sin(a) * q))
    d.polygon(pts, fill=(255, 255, 255))
    d.ellipse([x - r * 0.68, y - r * 0.68, x + r * 0.68, y + r * 0.68], fill=(255, 255, 255))
    # うしの 顔
    d.ellipse([x - r * 0.42, y - r * 0.46, x + r * 0.42, y + r * 0.34], fill=rgb("#fff6ea"), outline=rgb("#5b4640"), width=max(2, int(r * 0.04)))
    d.pieslice([x - r * 0.42, y - r * 0.46, x + r * 0.42, y + r * 0.34], 180, 265, fill=rgb("#5b4640"))
    d.ellipse([x - r * 0.34, y + r * 0.02, x + r * 0.34, y + r * 0.44], fill=rgb("#f6b2b2"))
    for s in (-1, 1):
        d.ellipse([x + s * r * 0.17 - r * 0.05, y - r * 0.14, x + s * r * 0.17 + r * 0.05, y - r * 0.02], fill=rgb("#ffffff" if s < 0 else "#4a342c"))
        d.ellipse([x + s * r * 0.13 - r * 0.04, y + r * 0.18, x + s * r * 0.13 + r * 0.04, y + r * 0.27], fill=rgb("#b8696c"))


# ── 1つの 包み ──


def pack(size, kind, c, c2, mark, my=0.52, mr=0.34):
    """kind: bag（ふくろ）・box（箱）・cup（カップの 帯）・pouch（つめかえ）。"""
    w, h = size[0] * K, size[1] * K
    im = grad(w, h, mix(c, "#ffffff", 0.16), mix(c, "#5a2a2a", 0.05))
    d = ImageDraw.Draw(im)
    if kind == "bag":
        # 光の 放射と、上下の とじた 所
        for i in range(0, 24, 2):
            t = i / 24 * 6.283
            d.polygon([(w / 2, h * my), (w / 2 + math.cos(t) * h, h * my + math.sin(t) * h), (w / 2 + math.cos(t + 0.26) * h, h * my + math.sin(t + 0.26) * h)], fill=mix(c, "#ffffff", 0.2))
        for y0 in (0, h * 0.945):
            d.rectangle([0, y0, w, y0 + h * 0.055], fill=mix(c, "#ffffff", 0.42))
            for x in range(0, w, 14):
                d.line([x, y0, x, y0 + h * 0.055], fill=mix(c, "#ffffff", 0.1), width=5)
    elif kind == "box":
        d.rectangle([0, 0, w, h * 0.16], fill=rgb(c2))
        d.pieslice([-w * 0.35, h * 0.66, w * 1.35, h * 1.6], 180, 360, fill=rgb(c2))
        d.pieslice([-w * 0.35, h * 0.7, w * 1.35, h * 1.64], 180, 360, fill=mix(c2, "#ffffff", 0.25))
        d.rectangle([0, 0, w - 1, h - 1], outline=mix(c, "#5a3a3a", 0.2), width=5)
    elif kind == "cup":
        d.rectangle([0, 0, w, h * 0.12], fill=rgb(c2))
        d.rectangle([0, h * 0.88, w, h], fill=rgb(c2))
        n = 9
        for i in range(n):
            q = w / n / 2
            d.ellipse([i * 2 * q, h * 0.845, (i + 1) * 2 * q, h * 0.915], fill=rgb(c2))
    elif kind == "pouch":
        d.rounded_rectangle([w * 0.06, h * 0.1, w * 0.94, h * 0.94], w * 0.2, fill=mix(c, "#ffffff", 0.45))
        d.rectangle([0, 0, w, h * 0.07], fill=rgb(c2))
        d.pieslice([-w * 0.3, h * 0.72, w * 1.3, h * 1.5], 180, 360, fill=rgb(c2))
    mark(im, w / 2, h * my, w * mr)
    # 字の かわりの リボンと 点（読めない しるし）
    d = ImageDraw.Draw(im)
    if kind in ("bag", "pouch"):
        d.rounded_rectangle([w * 0.16, h * 0.115, w * 0.84, h * 0.225], h * 0.05, fill=rgb(c2))
        for i in range(3):
            star(d, w * (0.36 + i * 0.14), h * 0.17, h * 0.03, (255, 255, 255))
    if kind == "box":
        for i in range(3):
            q = h * 0.024
            d.ellipse([w * (0.38 + i * 0.12) - q, h * 0.08 - q, w * (0.38 + i * 0.12) + q, h * 0.08 + q], fill=(255, 255, 255))
    if kind == "bag":
        # ふくろの つや
        g = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        gd = ImageDraw.Draw(g)
        gd.polygon([(w * 0.06, h * 0.07), (w * 0.16, h * 0.07), (w * 0.1, h * 0.93), (w * 0.04, h * 0.93)], fill=(255, 255, 255, 110))
        gd.polygon([(w * 0.93, h * 0.2), (w * 0.96, h * 0.2), (w * 0.95, h * 0.8), (w * 0.92, h * 0.8)], fill=(255, 255, 255, 90))
        g = g.filter(ImageFilter.GaussianBlur(5))
        im.paste(g, (0, 0), g)
    return im.resize(size, Image.LANCZOS)


def sheet(cells, cols, cw, ch):
    rows = -(-len(cells) // cols)
    s = Image.new("RGB", (cols * cw, rows * ch))
    for i, c in enumerate(cells):
        s.paste(c, ((i % cols) * cw, (i // cols) * ch))
    return s


def goods():
    P = m_photo
    a = [
        # おかしの ふくろ
        ("bag", "#ffc83d", "#d9552f", P("izakaya-karaage", 0.42, 0.42, 0.26)),
        ("bag", "#f58a3c", "#b8462a", m_corn),
        ("bag", "#f7a5b4", "#d2506e", P("umeboshi", 0.5, 0.5, 0.3)),
        ("bag", "#7cc268", "#3b8152", m_chips("#fff0b0")),
        ("bag", "#b9a0e6", "#7a5bbd", m_candy),
        ("bag", "#8fd0ee", "#3d86bd", m_cookie("#e6b878")),
        ("bag", "#a8704d", "#6d3d28", m_choco),
        ("bag", "#f3dfb4", "#b7793e", P("edamame", 0.5, 0.42, 0.3)),
        # おかし・朝ごはんの 箱
        ("box", "#6fb1e6", "#2f73b4", m_cookie()),
        ("box", "#e65a4f", "#a93434", m_choco),
        ("box", "#f9bccb", "#e0708f", m_berry),
        ("box", "#a9d487", "#4f9650", P("matcha", 0.42, 0.42, 0.34)),
        ("box", "#9adbe3", "#3a9aa8", m_corn),
        ("box", "#f6b14a", "#c0522e", P("curry", 0.5, 0.52, 0.4)),
        ("box", "#f4877a", "#b83a3a", P("napolitan", 0.47, 0.56, 0.34)),
        ("box", "#ffe08c", "#e39a34", P("purin", 0.5, 0.46, 0.32)),
        # カップめん・汁物・お茶
        ("cup", "#fff3dc", "#d8453c", P("ramen", 0.5, 0.55, 0.34)),
        ("cup", "#fff3dc", "#3f86c6", P("tempura-udon", 0.5, 0.56, 0.4)),
        ("cup", "#fff3dc", "#3f8a5a", P("tsukimi-udon", 0.5, 0.52, 0.34)),
        ("cup", "#fff3dc", "#c98a2e", P("zarusoba", 0.45, 0.54, 0.32)),
        ("box", "#ffffff", "#e8a33c", P("tamago-kake", 0.5, 0.42, 0.32)),
        ("box", "#e9d3ae", "#8a5a38", P("natto", 0.52, 0.5, 0.28)),
        ("box", "#cfe5a6", "#5b9a4c", m_leaf()),
        ("box", "#c9a27c", "#6f4630", m_beans),
        # 日用品
        ("pouch", "#6cb8ec", "#2f7dc0", m_bubbles()),
        ("pouch", "#bfe07a", "#5fa648", m_fruit("#ffd94a", "#ffe98a")),
        ("box", "#fbc9d8", "#e78fae", m_tissue),
        ("pouch", "#a7e0dc", "#3fa5a0", m_drop("#4fb4d8")),
        ("box", "#cfe9f7", "#4a95cf", m_tooth),
        ("pouch", "#cdb8ea", "#8a68c0", m_flower("#f3e6ff", "#ffd56b")),
        ("bag", "#ffd59a", "#d9803c", m_cat()),
        ("box", "#ffd98f", "#e3962f", m_fruit("#ffc33d", "#ffe08a")),
    ]
    save(sheet([pack((128, 172), *x) for x in a], 8, 128, 172), "mise-goods")


def label(c, c2, mark, mr=0.4):
    w = h = 128 * K
    im = grad(w, h, mix(c, "#ffffff", 0.12), rgb(c))
    d = ImageDraw.Draw(im)
    for y0, y1 in ((0, 0.11), (0.89, 1)):
        d.rectangle([0, h * y0, w, h * y1], fill=rgb(c2))
    for y in (0.135, 0.85):
        d.rectangle([0, h * y, w, h * (y + 0.018)], fill=mix(c2, "#ffffff", 0.35))
    mark(im, w / 2, h * 0.5, w * mr * 0.84)
    return im.resize((128, 128), Image.LANCZOS)


def drinks():
    a = [
        ("#e4f2c8", "#3f8a4a", m_leaf()),
        ("#f6d9a6", "#a8652c", m_leaf("#c9862f", "#f3d08a")),
        ("#e9cfae", "#5f3a28", m_beans),
        ("#dff3fd", "#2f86c8", m_mountain),
        ("#fff0c4", "#ef8a2c", m_fruit("#ff9d2e", "#ffbf5c")),
        ("#eadcf7", "#7d52b3", m_grape()),
        ("#fff8bf", "#e3b51f", m_fruit("#ffdc3d", "#ffed8a")),
        ("#ffd9dd", "#d84a58", m_bubbles(("#f58a96", "#ffc2c8", "#ffffff"))),
        ("#ffe0ea", "#ea7a9c", m_berry),
        ("#d8ecfb", "#3f8fd8", m_milk),
        ("#eadff6", "#7464bd", m_grape("#5f6fc4")),
        ("#d3f4dc", "#2fa56a", m_bubbles(("#7fdca0", "#c4f2d2", "#ffffff"))),
        ("#ffffff", "#2f78c8", m_wave),
        ("#ffe3d2", "#d8452f", m_fruit("#ee5a42")),
        ("#fff2c0", "#e0982c", m_corn),
        ("#f9dcc0", "#a8452f", m_fruit("#e2574a", None)),
    ]
    save(sheet([label(*x) for x in a], 8, 128, 128), "mise-drinks")


def medicine():
    cw = 128

    def capsule(c1, c2):
        def f(im, x, y, r):
            t = Image.new("RGBA", (int(r * 2.4), int(r * 2.4)), (0, 0, 0, 0))
            d = ImageDraw.Draw(t)
            m = r * 1.2
            for k, (dy, a, b) in enumerate([(-0.42, c1, c2), (0.42, c2, c1)]):
                y0 = m + dy * r
                d.rounded_rectangle([m - r * 0.85, y0 - r * 0.3, m + r * 0.85, y0 + r * 0.3], r * 0.3, fill=rgb(a))
                d.rounded_rectangle([m, y0 - r * 0.3, m + r * 0.85, y0 + r * 0.3], r * 0.3, fill=rgb(b))
                d.rectangle([m, y0 - r * 0.3, m + r * 0.3, y0 + r * 0.3], fill=rgb(b))
                d.line([m - r * 0.6, y0 - r * 0.15, m + r * 0.55, y0 - r * 0.15], fill=(255, 255, 255), width=int(r * 0.08))
            t = t.rotate(28, Image.BICUBIC)
            im.paste(t, (int(x - m), int(y - m)), t)

        return f

    def tablets(cs):
        def f(im, x, y, r):
            d = ImageDraw.Draw(im)
            for i, (dx, dy) in enumerate([(-0.5, -0.32), (0.45, -0.4), (0, 0.2), (-0.62, 0.5), (0.65, 0.42)]):
                a, b, s = x + dx * r, y + dy * r, r * 0.34
                c = cs[i % len(cs)]
                d.ellipse([a - s, b - s * 0.7, a + s, b + s], fill=mix(c, "#6a5a7a", 0.25))
                d.ellipse([a - s, b - s, a + s, b + s * 0.7], fill=rgb(c))
                d.line([a - s * 0.6, b - s * 0.15, a + s * 0.6, b - s * 0.15], fill=mix(c, "#6a5a7a", 0.2), width=max(3, int(r * 0.05)))

        return f

    def face(skin="#ffd9b8", hot=True):
        def f(im, x, y, r):
            d = ImageDraw.Draw(im)
            d.ellipse([x - r * 0.8, y - r * 0.95, x + r * 0.8, y + r * 0.7], fill=rgb("#6b4633"))
            d.ellipse([x - r * 0.72, y - r * 0.62, x + r * 0.72, y + r * 0.82], fill=rgb(skin))
            d.pieslice([x - r * 0.74, y - r * 0.8, x + r * 0.74, y + r * 0.3], 180, 360, fill=rgb("#6b4633"))
            for s in (-1, 1):
                d.arc([x + s * r * 0.32 - r * 0.14, y + r * 0.02, x + s * r * 0.32 + r * 0.14, y + r * 0.26], 200, 340, fill=rgb("#4a342c"), width=int(r * 0.07))
                d.ellipse([x + s * r * 0.46 - r * 0.13, y + r * 0.28, x + s * r * 0.46 + r * 0.13, y + r * 0.46], fill=rgb("#ffab9c"))
            d.arc([x - r * 0.18, y + r * 0.26, x + r * 0.18, y + r * 0.54], 20, 160, fill=rgb("#4a342c"), width=int(r * 0.07))

        return f

    def mask(im, x, y, r):
        d = ImageDraw.Draw(im)
        for s in (-1, 1):
            d.arc([x + s * r * 0.75 - r * 0.38, y - r * 0.4, x + s * r * 0.75 + r * 0.38, y + r * 0.4], 0, 360, fill=rgb("#a9cfe6"), width=int(r * 0.08))
        d.rounded_rectangle([x - r * 0.78, y - r * 0.52, x + r * 0.78, y + r * 0.55], r * 0.2, fill=(255, 255, 255), outline=rgb("#a9cfe6"), width=int(r * 0.06))
        for i in range(3):
            d.line([x - r * 0.6, y - r * 0.22 + i * r * 0.24, x + r * 0.6, y - r * 0.22 + i * r * 0.24], fill=rgb("#cfe4f1"), width=int(r * 0.07))

    def plaster(im, x, y, r):
        for a in (35, -35):
            leafless = Image.new("RGBA", (int(r * 2.6), int(r * 2.6)), (0, 0, 0, 0))
            d = ImageDraw.Draw(leafless)
            m = r * 1.3
            d.rounded_rectangle([m - r, m - r * 0.3, m + r, m + r * 0.3], r * 0.3, fill=rgb("#f0b98c"))
            d.rectangle([m - r * 0.32, m - r * 0.3, m + r * 0.32, m + r * 0.3], fill=rgb("#fbe0c4"))
            for i in range(3):
                for j in range(2):
                    q = r * 0.05
                    d.ellipse([m - r * 0.18 + i * r * 0.18 - q, m - r * 0.1 + j * r * 0.2 - q, m - r * 0.18 + i * r * 0.18 + q, m - r * 0.1 + j * r * 0.2 + q], fill=rgb("#d99a6c"))
            leafless = leafless.rotate(a, Image.BICUBIC)
            im.paste(leafless, (int(x - m), int(y - m)), leafless)

    def eye(im, x, y, r):
        leaf(im, x, y + r * 0.1, r * 2, r * 1.2, 0, (255, 255, 255))
        d = ImageDraw.Draw(im)
        d.ellipse([x - r * 0.42, y - r * 0.32, x + r * 0.42, y + r * 0.52], fill=rgb("#58a8dc"))
        d.ellipse([x - r * 0.2, y - r * 0.1, x + r * 0.2, y + r * 0.3], fill=rgb("#3a4a66"))
        d.ellipse([x - r * 0.24, y - r * 0.18, x - r * 0.02, y + r * 0.04], fill=(255, 255, 255))

    W = "#ffffff"
    a = [
        (W, "#4a95dc", capsule("#4a95dc", "#ffd45c")),
        (W, "#e8687c", tablets(["#ffb3bf", "#ffffff"])),
        (W, "#3da36a", m_leaf()),
        (W, "#f0a436", face()),
        (W, "#7f66c9", tablets(["#cdbcf2", "#fff3c4"])),
        (W, "#3fb0b8", m_drop("#58c3d8")),
        ("#eaf5fd", "#3d84c9", m_tooth),
        ("#fdeef1", "#e27896", m_flower()),
        ("#eef8ea", "#5aa657", m_fruit("#ffd94a", "#ffe98a")),
        ("#fff6de", "#e59a2f", plaster),
        ("#eef0fb", "#6b78c8", eye),
        ("#e9f6fb", "#58b2d8", mask),
        (W, "#e2574a", capsule("#e2574a", "#ffffff")),
        (W, "#58b36a", tablets(["#bfe6b8", "#ffffff"])),
        ("#fff3e8", "#ee8a4a", m_fruit("#ff9d2e", "#ffbf5c")),
        ("#edf7ff", "#4aa3dc", m_bubbles()),
        ("#fdf0f6", "#d86a9c", m_drop("#f08fb4")),
        ("#f3f9ec", "#7ab04e", m_leaf("#7ab04e", "#e0f2c0")),
        (W, "#2f78c8", face("#ffd9b8")),
        ("#f2ecfb", "#8a68c0", m_flower("#c9b0ee", "#ffe07a")),
        (W, "#f0b32f", capsule("#ffc93d", "#58b36a")),
        ("#e8f7f4", "#2f9a8a", m_wave),
        ("#fff0ee", "#e26a5a", mask),
        (W, "#48a8a0", tablets(["#ffe08a", "#ffffff"])),
    ]
    out = []
    for i, (c, c2, mark) in enumerate(a):
        w = h = cw * K
        im = grad(w, h, rgb(c), mix(c, c2, 0.07))
        d = ImageDraw.Draw(im)
        if i % 3 == 0:
            d.rectangle([0, 0, w, h * 0.2], fill=rgb(c2))
            d.rectangle([0, h * 0.22, w, h * 0.245], fill=mix(c2, "#ffffff", 0.45))
            cx, cy, r = w / 2, h * 0.62, w * 0.27
        elif i % 3 == 1:
            d.pieslice([-w * 0.3, h * 0.72, w * 1.3, h * 1.7], 180, 360, fill=rgb(c2))
            d.pieslice([-w * 0.3, h * 0.78, w * 1.3, h * 1.76], 180, 360, fill=mix(c2, "#ffffff", 0.3))
            cx, cy, r = w / 2, h * 0.4, w * 0.28
        else:
            d.rectangle([0, 0, w * 0.2, h], fill=rgb(c2))
            d.rectangle([w * 0.22, 0, w * 0.245, h], fill=mix(c2, "#ffffff", 0.45))
            cx, cy, r = w * 0.61, h * 0.48, w * 0.28
        mark(im, cx, cy, r)
        ImageDraw.Draw(im).rectangle([0, 0, w - 1, h - 1], outline=rgb("#d9dfe6"), width=6)
        out.append(im.resize((cw, cw), Image.LANCZOS))
    save(sheet(out, 6, cw, cw), "mise-medicine")


def src(path):
    return Image.open(os.path.join(IMG, path)).convert("RGB")


def crop_to(im, box, size):
    """box は 0〜1 の 左・上・右・下。size の 形に 合わせて まん中を 切る。"""
    w, h = im.size
    x0, y0, x1, y1 = box[0] * w, box[1] * h, box[2] * w, box[3] * h
    want = size[0] / size[1]
    bw, bh = x1 - x0, y1 - y0
    if bw / bh > want:
        d = (bw - bh * want) / 2
        x0, x1 = x0 + d, x1 - d
    else:
        d = (bh - bw / want) / 2
        y0, y1 = y0 + d, y1 - d
    return im.crop((round(x0), round(y0), round(x1), round(y1))).resize(size, Image.LANCZOS)


def veg_pic(W, H):
    """野菜の 山の 絵（キャベツ・トマト・にんじん・玉ねぎ・とうもろこし）。"""
    k = 2
    im = grad(W * k, H * k, "#fff3cf", "#ffdf9e").convert("RGB")
    d = ImageDraw.Draw(im)
    for i in range(9):
        a = i * 40 + 12
        d.pieslice([W * k * 0.5 - 2000, H * k * 0.95 - 2000, W * k * 0.5 + 2000, H * k * 0.95 + 2000], a, a + 18, fill=rgb("#ffeab8"))

    def orb(cx, cy, r, c, sy=1.0):
        x, y, r = cx * W * k, cy * H * k, r * H * k
        d.ellipse([x - r, y - r * sy, x + r, y + r * sy], fill=rgb(mix(c, "#7a3a20", 0.18)))
        d.ellipse([x - r * 0.97, y - r * sy, x + r * 0.9, y + r * sy * 0.88], fill=rgb(c))
        d.ellipse([x - r * 0.62, y - r * sy * 0.72, x - r * 0.1, y - r * sy * 0.3], fill=rgb(mix(c, "#ffffff", 0.5)))

    def poly(pts, c):
        d.polygon([(x * W * k, y * H * k) for x, y in pts], fill=rgb(c))

    # うしろ: とうもろこし 2本
    for x0, t in ((0.4, -0.05), (0.58, 0.05)):
        for r in range(11):
            for q in range(-2, 3):
                orb(x0 + t * (1 - r / 11) * 1.4 + q * 0.021, 0.12 + r * 0.05, 0.034 - abs(q) * 0.004, "#ffcf48")
        poly([(x0 - 0.07, 0.75), (x0 - 0.085, 0.35), (x0 + 0.005, 0.75)], "#7fbf55")
        poly([(x0 + 0.07, 0.75), (x0 + 0.085, 0.35), (x0 - 0.005, 0.75)], "#69ab46")
    # キャベツ
    orb(0.2, 0.55, 0.37, "#8ccb5e")
    orb(0.215, 0.52, 0.3, "#b5df80")
    orb(0.225, 0.5, 0.2, "#d6efa6")
    for a, b in (((0.215, 0.24), (0.215, 0.82)), ((0.12, 0.34), (0.215, 0.6)), ((0.31, 0.34), (0.215, 0.6))):
        d.line([(a[0] * W * k, a[1] * H * k), (b[0] * W * k, b[1] * H * k)], fill=rgb("#eef8d2"), width=int(H * k * 0.012))
    # 玉ねぎ
    poly([(0.76, 0.42), (0.795, 0.16), (0.83, 0.42)], "#d99a45")
    orb(0.795, 0.55, 0.26, "#eeb35e")
    for q in (-0.055, 0.0, 0.055):
        d.arc([(0.795 - abs(q) - 0.004) * W * k, 0.3 * H * k, (0.795 + abs(q) + 0.004) * W * k, 0.8 * H * k], 90 if q < 0 else -90, 270 if q < 0 else 90, fill=rgb("#d99a45"), width=int(H * k * 0.01))
    # トマト
    for x, y, r in ((0.4, 0.72, 0.23), (0.555, 0.76, 0.2)):
        orb(x, y, r, "#ee5140", 0.92)
        for q in range(5):
            a = q * 1.257 - 1.57
            cx, cy = x, y - r * 0.72
            poly([(cx - 0.012, cy), (cx + math.cos(a) * 0.05, cy + math.sin(a) * 0.075), (cx + 0.012, cy + 0.015)], "#4f9a45")
    # にんじん（手前。よこ向き）
    for dy, c in ((0.0, "#ff8f3c"), (0.0, None)):
        if c:
            for q in range(5):
                a = -0.7 + q * 0.35
                poly([(0.86, 0.8), (0.86 + math.cos(a) * 0.1, 0.8 + math.sin(a) * 0.2), (0.865, 0.87)], "#63b04f" if q % 2 else "#4f9a45")
            poly([(0.56, 0.93), (0.84, 0.75), (0.88, 0.82), (0.86, 0.92), (0.6, 0.955)], c)
            orb(0.85, 0.835, 0.085, c)
            for q in range(4):
                xx = 0.64 + q * 0.055
                d.line([(xx * W * k, (0.9 - q * 0.03) * H * k), ((xx + 0.018) * W * k, (0.93 - q * 0.028) * H * k)], fill=rgb("#e8742a"), width=int(H * k * 0.012))
    return im.resize((W, H), Image.LANCZOS)


def rooms():
    """明るい 部屋の 絵 3まい（ソファの 部屋・ベッドの 部屋・台所）。不動産屋の かべ。"""
    k = 3
    W, H = 340 * k, 256 * k
    out = []
    looks = [("#fff0d4", "#e2b57c", "#8fc7e8"), ("#e6f2ea", "#d9ab74", "#a7d8ef"), ("#ffe7dc", "#e6bd88", "#9fd3ec")]
    for n, (wall, floor, sky) in enumerate(looks):
        im = grad(W, H, mix(wall, "#ffffff", 0.35), rgb(wall))
        d = ImageDraw.Draw(im)
        u = lambda x, y, w, h, c, r=0.0: d.rounded_rectangle([x * W, y * H, (x + w) * W, (y + h) * H], r * H, fill=rgb(c))
        u(0, 0.72, 1, 0.28, floor)
        for i in range(9):
            d.line([((i - 1) * 0.16 * W, H), ((0.5 + (i - 4) * 0.08) * W, 0.72 * H)], fill=mix(floor, "#8a5a30", 0.22), width=4)
        u(0, 0.7, 1, 0.025, "#fffaf0")
        # 窓（空・木・カーテン・光）
        wx = [0.08, 0.5, 0.06][n]
        u(wx - 0.015, 0.11, 0.43, 0.46, "#ffffff", 0.02)
        im.paste(grad(int(0.4 * W), int(0.41 * H), sky, "#eef9ff"), (int(wx * W), int(0.135 * H)))
        for i, (tx, ty, r) in enumerate([(0.06, 0.52, 0.1), (0.15, 0.5, 0.08), (0.33, 0.52, 0.11), (0.25, 0.54, 0.07)]):
            m = Image.new("L", (W, H), 0)
            ImageDraw.Draw(m).ellipse([(wx + tx) * W - r * H, (ty) * H - r * H, (wx + tx) * W + r * H, ty * H + r * H], fill=255)
            clip = Image.new("L", (W, H), 0)
            ImageDraw.Draw(clip).rectangle([wx * W, 0.135 * H, (wx + 0.4) * W, 0.545 * H], fill=255)
            im.paste(Image.new("RGB", (W, H), rgb(["#8ccb74", "#a4d888", "#7fc06a", "#b6e29a"][i])), (0, 0), ImageChops.multiply(m, clip))
        u(wx + 0.193, 0.12, 0.014, 0.44, "#ffffff")
        for cx in (wx - 0.05, wx + 0.36):
            u(cx, 0.08, 0.09, 0.56, ["#f7b9a4", "#fbe3a6", "#bfe0c8"][n], 0.02)
            for q in range(3):
                d.line([((cx + 0.02 + q * 0.025) * W, 0.1 * H), ((cx + 0.02 + q * 0.025) * W, 0.62 * H)], fill=mix(["#f7b9a4", "#fbe3a6", "#bfe0c8"][n], "#a0603a", 0.2), width=4)
        d.polygon([(wx * W, 0.8 * H), ((wx + 0.34) * W, 0.8 * H), ((wx + 0.46) * W, 0.97 * H), ((wx + 0.1) * W, 0.97 * H)], fill=mix(floor, "#fff6d8", 0.55))
        if n == 0:
            u(0.52, 0.5, 0.42, 0.28, "#5fa7a0", 0.05)
            u(0.55, 0.6, 0.36, 0.16, "#86c5bd", 0.04)
            for c, x in (("#ffd66b", 0.57), ("#f58f7c", 0.79)):
                u(x, 0.53, 0.09, 0.13, c, 0.03)
            u(0.5, 0.84, 0.3, 0.035, "#b9793f", 0.015)
            u(0.54, 0.87, 0.02, 0.08, "#a0673a"), u(0.74, 0.87, 0.02, 0.08, "#a0673a")
            u(0.62, 0.77, 0.045, 0.075, "#ffffff", 0.015)
        elif n == 1:
            u(0.06, 0.38, 0.03, 0.44, "#b9793f", 0.01)
            u(0.07, 0.62, 0.52, 0.2, "#ffffff", 0.03)
            u(0.24, 0.6, 0.36, 0.24, "#86b6e0", 0.04)
            u(0.24, 0.6, 0.36, 0.05, "#d5e8f7", 0.02)
            u(0.09, 0.54, 0.14, 0.1, "#fff4d8", 0.03)
            u(0.68, 0.66, 0.22, 0.03, "#b9793f", 0.01), u(0.7, 0.69, 0.02, 0.16, "#a0673a"), u(0.86, 0.69, 0.02, 0.16, "#a0673a")
            u(0.74, 0.56, 0.1, 0.1, "#6b7f96", 0.012)
        else:
            u(0.52, 0.5, 0.46, 0.05, "#fffaf0", 0.01)
            u(0.53, 0.55, 0.44, 0.27, "#d99a5c", 0.01)
            for q in range(3):
                u(0.545 + q * 0.142, 0.58, 0.125, 0.21, "#e9b579", 0.012)
            u(0.52, 0.1, 0.44, 0.17, "#e9b579", 0.012)
            u(0.735, 0.1, 0.008, 0.17, "#c98a4c")
            u(0.6, 0.41, 0.12, 0.09, "#e2574a", 0.03), u(0.63, 0.385, 0.06, 0.03, "#f0a59a", 0.012)
            u(0.82, 0.38, 0.05, 0.12, "#7cc3e8", 0.02), u(0.89, 0.42, 0.05, 0.08, "#ffd66b", 0.02)
        # 植木と つり下げの 明かり
        px = [0.955, 0.945, 0.47][n]
        for a in (-60, -100, -135, -20, -80):
            leaf(im, px * W + math.cos(math.radians(a)) * 0.1 * H, 0.64 * H + math.sin(math.radians(a)) * 0.13 * H, 0.2 * H, 0.08 * H, a, rgb("#5fae62"))
        u(px - 0.03, 0.68, 0.06, 0.13, "#fffaf0", 0.02)
        lx = [0.72, 0.26, 0.5][n]
        d.line([(lx * W, 0), (lx * W, 0.1 * H)], fill=rgb("#8a6a50"), width=5)
        if n < 2:
            d.pieslice([(lx - 0.05) * W, 0.08 * H, (lx + 0.05) * W, 0.24 * H], 180, 360, fill=rgb("#ffb35c"))
            d.ellipse([(lx - 0.015) * W, 0.15 * H, (lx + 0.015) * W, 0.185 * H], fill=rgb("#fff3c4"))
        out.append(noise(im, 0.03, n + 3).resize((340, 256), Image.LANCZOS))
    save(sheet(out, 3, 340, 256), "mise-rooms", 82, 40)


def posters():
    """売り場の 横長の 絵（2×4）。"""
    cw, ch = 384, 192
    a = [
        ("foods/onigiri.webp", (0.05, 0.2, 0.95, 0.72), "#2f86c8"),
        ("foods/izakaya-karaage.webp", (0.08, 0.2, 0.95, 0.72), "#e2703a"),
        ("foods/tamago-sando.webp", (0.1, 0.24, 0.9, 0.78), "#e5a52f"),
        ("posters/cafe.webp", (0.02, 0.42, 1.0, 0.92), "#7a4a30"),
        ("foods/purin.webp", (0.05, 0.18, 0.95, 0.75), "#ec7f98"),
        (None, None, "#4f9a4f"),
        ("words/tamago.webp", (0.02, 0.05, 1.0, 0.75), "#d9893a"),
        ("foods/unaju.webp", (0.05, 0.3, 0.95, 0.85), "#b8463c"),
    ]
    out = []
    for path, box, c in a:
        W, H = cw * 2, ch * 2
        im = grad(W, H, mix(c, "#ffffff", 0.12), rgb(c))
        pw, ph = W - 44, H - 44
        im.paste(Image.new("RGB", (pw + 12, ph + 12), rgb("#fffaf0")), (16, 16), rrect_mask(pw + 12, ph + 12, 34))
        pic = crop_to(src(path), box, (pw, ph)) if path else veg_pic(pw, ph)
        im.paste(pic, (22, 22), rrect_mask(pw, ph, 28))
        out.append(im.resize((cw, ch), Image.LANCZOS))
    save(sheet(out, 2, cw, ch), "mise-posters", 78, 60)


def civic():
    """役所・銀行の かべの たて長の 絵（4×2）。"""
    cw, ch = 240, 320
    a = [
        ("words/chokin.webp", (0.42, 0.12, 1.0, 0.95), "#f6c9cf", "#e0788e"),
        ("words/tatemono.webp", (0.18, 0.15, 0.82, 0.95), "#cfe6f4", "#4a8fc4"),
        ("posters/ginkgo.webp", (0.0, 0.0, 1.0, 0.76), "#f8e3b0", "#d99a34"),
        ("words/kasa.webp", (0.05, 0.05, 0.98, 0.98), "#e4e2f6", "#7d76c0"),
        ("words/shiro.webp", (0.1, 0.02, 0.95, 0.98), "#fbdfe6", "#d9748f"),
        ("words/chizu.webp", (0.1, 0.05, 0.95, 0.98), "#dcefd6", "#5a9a58"),
        ("words/hinan.webp", (0.02, 0.02, 0.98, 0.98), "#d9f0e2", "#3f9a6a"),
        ("words/gomi.webp", (0.42, 0.02, 1.0, 1.0), "#fbe2c8", "#db8240"),
    ]
    out = []
    for path, box, c, c2 in a:
        W, H = cw * 2, ch * 2
        im = grad(W, H, mix(c, "#ffffff", 0.35), rgb(c))
        d = ImageDraw.Draw(im)
        d.pieslice([-W * 0.3, H * 0.78, W * 1.3, H * 1.5], 180, 360, fill=rgb(c2))
        pw, ph = W - 56, int(H * 0.72)
        im.paste(Image.new("RGB", (pw + 12, ph + 12), (255, 255, 255)), (22, 22), rrect_mask(pw + 12, ph + 12, 40))
        im.paste(crop_to(src(path), box, (pw, ph)), (28, 28), rrect_mask(pw, ph, 34))
        # 下: 字の かわりの まるい しるし
        for i in range(3):
            q = W * 0.035
            x = W * (0.38 + i * 0.12)
            d.ellipse([x - q, H * 0.9 - q, x + q, H * 0.9 + q], fill=mix(c2, "#ffffff", 0.75))
        out.append(im.resize((cw, ch), Image.LANCZOS))
    save(sheet(out, 4, cw, ch), "mise-civic", 78, 60)


def aged(im, k=0.2):
    a = np.asarray(im, dtype=float)
    return Image.fromarray(np.clip(a * (1 - k) + a * np.array([1.02, 0.93, 0.78]) * k, 0, 255).astype("uint8"))


def izakaya_posters():
    cw, ch = 240, 320

    def daruma(im):
        W, H = im.size
        d = ImageDraw.Draw(im)
        x, y, r = W / 2, H * 0.55, W * 0.32
        for i in range(24):
            t = i / 24 * 6.283
            if i % 2:
                d.polygon([(x, y), (x + math.cos(t) * H, y + math.sin(t) * H), (x + math.cos(t + 0.26) * H, y + math.sin(t + 0.26) * H)], fill=rgb("#fbe3b2"))
        d.ellipse([x - r * 1.02, y - r * 1.05, x + r * 1.02, y + r * 1.12], fill=rgb("#a82f2a"))
        d.ellipse([x - r, y - r * 1.08, x + r, y + r * 1.02], fill=rgb("#d8453a"))
        d.ellipse([x - r * 0.68, y - r * 0.68, x + r * 0.68, y + r * 0.34], fill=rgb("#fff1da"))
        for s in (-1, 1):
            d.ellipse([x + s * r * 0.3 - r * 0.17, y - r * 0.32, x + s * r * 0.3 + r * 0.17, y + r * 0.02], fill=(255, 255, 255), outline=rgb("#3a2a26"), width=5)
            d.ellipse([x + s * r * 0.3 - r * 0.08, y - r * 0.23, x + s * r * 0.3 + r * 0.08, y - r * 0.07], fill=rgb("#3a2a26"))
            d.arc([x + s * r * 0.3 - r * 0.26, y - r * 0.6, x + s * r * 0.3 + r * 0.26, y - r * 0.12], 200, 340, fill=rgb("#3a2a26"), width=12)
            d.arc([x + s * r * 0.5 - r * 0.3, y - r * 0.02, x + s * r * 0.5 + r * 0.3, y + r * 0.6], 20 if s > 0 else 60, 120 if s > 0 else 160, fill=rgb("#3a2a26"), width=9)
        d.arc([x - r * 0.2, y - r * 0.1, x + r * 0.2, y + r * 0.2], 20, 160, fill=rgb("#c23a34"), width=8)
        for i in (-1, 0, 1):
            d.arc([x - r * 0.3 + i * r * 0.42, y + r * 0.46, x + r * 0.3 + i * r * 0.42, y + r * 1.1], 190, 350, fill=rgb("#f3bf55"), width=9)

    def wave(im):
        W, H = im.size
        d = ImageDraw.Draw(im)
        d.ellipse([W * 0.28, H * 0.12, W * 0.78, H * 0.12 + W * 0.5], fill=rgb("#d8453a"))
        cs = ["#6fa3c9", "#3f77a8", "#274f7d", "#1d3a60"]
        for k in range(4):
            y0 = H * (0.5 + k * 0.13)
            pts = [(0, H)]
            for t in np.linspace(0, 1, 60):
                pts.append((W * t, y0 + math.sin(t * 9 + k * 1.7) * H * 0.035))
            pts.append((W, H))
            d.polygon(pts, fill=rgb(cs[k]))
            d.line(pts[1:-1], fill=rgb("#fff6e0"), width=9, joint="curve")
            for t in np.linspace(0.05, 0.95, 9):
                yy = y0 + math.sin(t * 9 + k * 1.7) * H * 0.035
                q = W * 0.022
                d.ellipse([W * t - q, yy - q * 1.5, W * t + q, yy + q * 0.5], fill=rgb("#fff6e0"))

    def goldfish(im):
        W, H = im.size
        d = ImageDraw.Draw(im)
        for i in range(5):
            d.arc([W * (0.1 + i * 0.13), H * (0.62 - i * 0.08), W * (0.7 + i * 0.1), H * (0.98 - i * 0.08)], 0, 360, fill=mix("#bfe0e6", "#ffffff", 0.4), width=6)
        for x, y, s, a, c in [(0.42, 0.36, 1.0, -30, "#e2533c"), (0.6, 0.66, 0.85, 150, "#e8743c")]:
            r = W * 0.2 * s
            t = Image.new("RGBA", (int(r * 5), int(r * 5)), (0, 0, 0, 0))
            m = r * 2.5
            for da in (-28, 0, 28):
                leaf(t, m + r * 1.35 * math.cos(math.radians(da)), m + r * 1.35 * math.sin(math.radians(da)), r * 1.7, r * 0.7, da, mix(c, "#ffe3c8", 0.35))
            leaf(t, m - r * 0.25, m, r * 2.1, r * 1.15, 0, rgb(c))
            td = ImageDraw.Draw(t)
            td.ellipse([m - r * 0.95, m - r * 0.22, m - r * 0.75, m - r * 0.02], fill=rgb("#3a2a26"))
            leaf(t, m, m + r * 0.05, r * 0.8, r * 0.3, 30, mix(c, "#ffffff", 0.35))
            t = t.rotate(a, Image.BICUBIC)
            im.paste(t, (int(W * x - m), int(H * y - m)), t)
        leaf(im, W * 0.82, H * 0.2, W * 0.4, W * 0.16, 60, rgb("#5f9a5a"), rgb("#a9d08a"))
        leaf(im, W * 0.72, H * 0.16, W * 0.36, W * 0.14, 100, rgb("#77ad63"), rgb("#bfe09a"))

    def moon(im):
        W, H = im.size
        d = ImageDraw.Draw(im)
        d.ellipse([W * 0.2, H * 0.1, W * 0.8, H * 0.1 + W * 0.6], fill=rgb("#ffe6a0"))
        r = random.Random(4)
        for i in range(22):
            x, y = W * r.random(), H * (0.02 + r.random() ** 1.4 * 0.62)
            c = r.choice(["#e2533c", "#ee8a3c", "#c23a34", "#f0b040"])
            star(d, x, y, W * r.uniform(0.04, 0.075), rgb(c), 5, 0.42, r.random() * 90)
        for k, c in enumerate(["#4f5f8f", "#3a4873", "#2a3558"]):
            pts = [(0, H)] + [(W * t, H * (0.72 + k * 0.09) + math.sin(t * 5 + k * 2) * H * 0.04) for t in np.linspace(0, 1, 40)] + [(W, H)]
            d.polygon(pts, fill=rgb(c))

    def photo(path, box):
        def f(im):
            W, H = im.size
            pw, ph = int(W * 0.86), int(H * 0.7)
            im.paste(crop_to(src(path), box, (pw, ph)), (int(W * 0.07), int(H * 0.06)), rrect_mask(pw, ph, 26))
            d = ImageDraw.Draw(im)
            for i in range(5):
                x = W * (0.18 + i * 0.16)
                star(d, x, H * 0.875, W * 0.045, rgb("#ffe6a8"), 8, 0.7)

        return f

    a = [
        ("#b8352e", photo("words/kanpai.webp", (0.1, 0.18, 0.92, 0.98))),
        ("#2f4a78", photo("foods/yakitori.webp", (0.08, 0.1, 0.92, 0.95))),
        ("#f6d79a", daruma),
        ("#f3e2be", wave),
        ("#3f6b4a", photo("foods/edamame.webp", (0.08, 0.08, 0.95, 0.98))),
        ("#7c96c6", moon),
        ("#d8ecea", goldfish),
        ("#a8452c", photo("foods/izakaya-karaage.webp", (0.08, 0.1, 0.95, 0.9))),
    ]
    out = []
    for c, f in a:
        W, H = cw * 3, ch * 3
        im = grad(W, H, mix(c, "#ffffff", 0.1), rgb(c))
        f(im)
        d = ImageDraw.Draw(im)
        d.rectangle([10, 10, W - 11, H - 11], outline=rgb("#fff1d0"), width=10)
        im = noise(aged(im, 0.75), 0.035, 7)
        out.append(im.resize((cw, ch), Image.LANCZOS))
    save(sheet(out, 4, cw, ch), "izakaya-posters", 78, 60)


def night():
    """居酒屋の 窓から 見る 夜の 町（川と 橋）。"""
    W, H = 1280 * 2, 480 * 2
    im = grad(W, H, "#1c2458", "#7a6bb0")
    sky = grad(W, int(H * 0.62), "#1b2255", "#8a77b8")
    im.paste(sky, (0, 0))
    d = ImageDraw.Draw(im)
    r = random.Random(12)
    for _ in range(70):
        x, y, q = r.random() * W, r.random() ** 1.3 * H * 0.4, r.choice([2, 2, 3, 4])
        d.ellipse([x - q, y - q, x + q, y + q], fill=mix("#1b2255", "#fff6d8", r.uniform(0.5, 0.95)))
    d.ellipse([W * 0.8, H * 0.08, W * 0.8 + 110, H * 0.08 + 110], fill=rgb("#fff0c0"))
    ground = int(H * 0.68)
    glow = Image.new("RGB", (W, H), 0)
    gd = ImageDraw.Draw(glow)

    def tower(x, w, h, c, lit, cols, rows, cap=True):
        y0 = ground - h
        d.rounded_rectangle([x, y0, x + w, ground + 8], 10 if cap else 0, fill=rgb(c))
        d.rectangle([x + w * 0.86, y0 + 8, x + w, ground], fill=mix(c, "#10143a", 0.25))
        mx, my = w * 0.1, 22
        cw, rh = (w * 0.76) / cols, (h - my * 1.5) / rows
        for i in range(cols):
            for j in range(rows):
                if r.random() < lit:
                    k = r.choice(["#ffd98a", "#ffe9b8", "#ffc46a", "#fff3d6"])
                    b = [x + mx + i * cw, y0 + my + j * rh, x + mx + i * cw + cw * 0.62, y0 + my + j * rh + rh * 0.52]
                    d.rounded_rectangle(b, 4, fill=rgb(k))
                    gd.rectangle(b, fill=mix(k, "#000000", 0.35))

    # 遠くの ビル・近くの ビル
    x = -40
    while x < W:
        w = r.randint(90, 170)
        tower(x, w, r.randint(150, 330), mix("#4a4a8a", "#6a62a4", r.random()), 0.42, 3, r.randint(5, 9))
        x += w + r.randint(-8, 14)
    # 遠くの 塔（見はらし台の かげ）
    tx = int(W * 0.33)
    d.polygon([(tx - 46, ground), (tx - 9, ground - 470), (tx + 9, ground - 470), (tx + 46, ground)], fill=rgb("#5a55a0"))
    d.rounded_rectangle([tx - 34, ground - 400, tx + 34, ground - 352], 12, fill=rgb("#ffb56a"))
    gd.rounded_rectangle([tx - 34, ground - 400, tx + 34, ground - 352], 12, fill=rgb("#a86a30"))
    x = -60
    while x < W:
        w = r.randint(150, 270)
        tower(x, w, r.randint(110, 300), mix("#2b3068", "#3d3f7c", r.random()), 0.6, r.randint(3, 5), r.randint(3, 7))
        x += w + r.randint(4, 40)
    # 川ぞいの 店（あたたかい 明かり）
    for x in range(0, W, 150):
        c = r.choice(["#e8705a", "#f0a04a", "#5aa0a0", "#d86a8a"])
        d.rounded_rectangle([x + 6, ground - 74, x + 138, ground + 6], 10, fill=rgb("#3a2f55"))
        d.rounded_rectangle([x + 16, ground - 46, x + 128, ground + 2], 6, fill=rgb("#ffd58a"))
        gd.rectangle([x + 16, ground - 46, x + 128, ground + 2], fill=rgb("#c08a40"))
        for k in range(6):
            d.pieslice([x + 6 + k * 22, ground - 78, x + 28 + k * 22, ground - 46], 0, 180, fill=rgb(c) if k % 2 else rgb("#fff0d8"))
        d.rectangle([x + 6, ground - 78, x + 138, ground - 62], fill=rgb(c))
    # ちょうちん
    for x in range(40, W, 92):
        y = ground + 26 + math.sin(x / 140) * 7
        d.ellipse([x - 13, y - 16, x + 13, y + 16], fill=rgb("#ff7a50"))
        d.ellipse([x - 7, y - 10, x + 5, y + 8], fill=rgb("#ffc07a"))
        gd.ellipse([x - 13, y - 16, x + 13, y + 16], fill=rgb("#d06030"))
    im = ImageChops.add(im, glow.filter(ImageFilter.GaussianBlur(26)))
    # 川（上の 景色を さかさに うつす）
    ry = ground + 54
    ref = im.crop((0, ry - (H - ry), W, ry)).transpose(Image.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(5))
    a = np.asarray(ref, dtype=float)
    for y in range(a.shape[0]):
        a[y] = np.roll(a[y], int(math.sin(y * 0.32) * 5 + math.sin(y * 0.11) * 8), axis=0)
    ref = Image.blend(Image.fromarray(a.astype("uint8")), Image.new("RGB", ref.size, rgb("#243072")), 0.42)
    im.paste(ref, (0, ry))
    d = ImageDraw.Draw(im)
    d.rectangle([0, ry - 12, W, ry + 4], fill=rgb("#4c4374"))
    for i in range(60):
        x, y = r.random() * W, ry + 14 + r.random() * (H - ry - 20)
        d.line([x, y, x + r.randint(30, 110), y], fill=mix("#5a62a8", "#ffd9a0", r.random()), width=3)
    # 橋
    bx, bw = W * 0.55, W * 0.36
    d.pieslice([bx, ry - 74, bx + bw, ry + 120], 180, 360, fill=rgb("#6a4f86"))
    d.pieslice([bx + 60, ry - 30, bx + bw - 60, ry + 140], 180, 360, fill=mix("#243072", "#8a77b8", 0.2))
    for i in range(9):
        t = math.pi * (0.12 + 0.76 * i / 8)
        a0, b0 = bx + bw / 2 - math.cos(t) * bw / 2, ry + 23 - math.sin(t) * 97
        d.line([a0, b0, a0, b0 - 44], fill=rgb("#8a6aa0"), width=7)
        d.ellipse([a0 - 11, b0 - 60, a0 + 11, b0 - 38], fill=rgb("#ffe2a0"))
    save(im.resize((1280, 480), Image.LANCZOS), "izakaya-night", 80, 70)


def zakka():
    """100円の 店の つるした 小物（パステルの 台紙。上下左右 すき間なし。8×4）。"""
    cw, ch = 128, 128
    r = random.Random(5)
    back = ["#fbd3dc", "#cfe8f7", "#fdebb8", "#d3efd6", "#e3d9f6", "#ffdcc2"]

    def sponge(im, x, y, q):
        d = ImageDraw.Draw(im)
        for i, c in enumerate(["#ffd95e", "#f79ab0", "#8fd0ee"]):
            b = y - q * 0.75 + i * q * 0.55
            d.rounded_rectangle([x - q * 0.8, b, x + q * 0.8, b + q * 0.5], q * 0.1, fill=rgb(c))
            d.rectangle([x - q * 0.8, b + q * 0.32, x + q * 0.8, b + q * 0.44], fill=mix(c, "#3f7a4a", 0.6))

    def tapes(im, x, y, q):
        d = ImageDraw.Draw(im)
        for dx, dy, c in [(-0.42, -0.4, "#f58fa8"), (0.42, -0.4, "#6fbce0"), (-0.42, 0.42, "#ffc83d"), (0.42, 0.42, "#7cc268")]:
            a, b, s = x + dx * q, y + dy * q, q * 0.38
            d.ellipse([a - s, b - s, a + s, b + s], fill=rgb(c))
            d.ellipse([a - s * 0.55, b - s * 0.55, a + s * 0.55, b + s * 0.55], fill=(255, 250, 240))

    def pegs(im, x, y, q):
        d = ImageDraw.Draw(im)
        for i, c in enumerate(["#f58fa8", "#6fbce0", "#ffc83d", "#7cc268", "#b59ae0"]):
            a = x + (i - 2) * q * 0.36
            d.rounded_rectangle([a - q * 0.13, y - q * 0.75, a + q * 0.13, y + q * 0.75], q * 0.1, fill=rgb(c))
            d.rectangle([a - q * 0.13, y - q * 0.12, a + q * 0.13, y + q * 0.02], fill=rgb("#d8dee6"))

    def brush(im, x, y, q):
        d = ImageDraw.Draw(im)
        for s, c in ((-1, "#6fc3b8"), (1, "#f5a05c")):
            a = x + s * q * 0.36
            d.rounded_rectangle([a - q * 0.09, y - q * 0.85, a + q * 0.09, y + q * 0.3], q * 0.09, fill=rgb(c))
            d.rounded_rectangle([a - q * 0.26, y + q * 0.2, a + q * 0.26, y + q * 0.8], q * 0.1, fill=rgb("#fffaf0"))
            d.rectangle([a - q * 0.26, y + q * 0.2, a + q * 0.26, y + q * 0.34], fill=rgb(c))

    def cups(im, x, y, q):
        d = ImageDraw.Draw(im)
        for i, c in enumerate(["#f58fa8", "#8fd0ee"]):
            a, b = x - q * 0.1, y - q * 0.42 + i * q * 0.72
            d.arc([a + q * 0.3, b - q * 0.2, a + q * 0.85, b + q * 0.25], 0, 360, fill=rgb(c), width=int(q * 0.11))
            d.rounded_rectangle([a - q * 0.55, b - q * 0.32, a + q * 0.55, b + q * 0.32], q * 0.14, fill=rgb(c))
            d.ellipse([a - q * 0.55, b - q * 0.42, a + q * 0.55, b - q * 0.2], fill=mix(c, "#ffffff", 0.55))

    def notes(im, x, y, q):
        d = ImageDraw.Draw(im)
        for dx, dy, c in [(-0.2, -0.18, "#7cc3e8"), (0.02, 0.0, "#ffd66b"), (0.22, 0.18, "#f58fa8")]:
            a, b = x + dx * q, y + dy * q
            d.rounded_rectangle([a - q * 0.48, b - q * 0.6, a + q * 0.48, b + q * 0.6], q * 0.07, fill=rgb(c))
            d.rectangle([a - q * 0.48, b - q * 0.6, a - q * 0.36, b + q * 0.6], fill=mix(c, "#5a4a5a", 0.25))
        m_flower("#ffffff", "#ffd56b")(im, x + q * 0.28, y + q * 0.18, q * 0.24)

    def ribbon(im, x, y, q):
        for dy, c in [(-0.42, "#e8687c"), (0.42, "#5a9ad8")]:
            b = y + dy * q
            for s in (-1, 1):
                leaf(im, x + s * q * 0.4, b, q * 0.85, q * 0.55, s * 16, rgb(c))
                leaf(im, x + s * q * 0.42, b, q * 0.45, q * 0.2, s * 16, mix(c, "#ffffff", 0.35))
            ball(ImageDraw.Draw(im), x, b, q * 0.16, c)

    def bottle(im, x, y, q):
        d = ImageDraw.Draw(im)
        for s, c in ((-1, "#9adbe3"), (1, "#c9b8ee")):
            a = x + s * q * 0.38
            d.rounded_rectangle([a - q * 0.3, y - q * 0.3, a + q * 0.3, y + q * 0.8], q * 0.12, fill=rgb(c))
            d.rectangle([a - q * 0.1, y - q * 0.55, a + q * 0.1, y - q * 0.28], fill=rgb("#fffaf0"))
            d.rounded_rectangle([a - q * 0.22, y - q * 0.78, a + q * 0.12, y - q * 0.55], q * 0.05, fill=rgb("#fffaf0"))
            d.rounded_rectangle([a - q * 0.2, y + q * 0.05, a + q * 0.2, y + q * 0.5], q * 0.06, fill=(255, 255, 255))

    def origami(im, x, y, q):
        d = ImageDraw.Draw(im)
        cs = ["#f58fa8", "#ffd66b", "#8fd0ee", "#9ad48a", "#c9b0ee", "#ffb07a", "#fffaf0", "#7cc3e8", "#f7c0cf"]
        for i in range(9):
            a, b = x + (i % 3 - 1) * q * 0.52, y + (i // 3 - 1) * q * 0.52
            d.rectangle([a - q * 0.24, b - q * 0.24, a + q * 0.24, b + q * 0.24], fill=rgb(cs[i]))
            d.polygon([(a - q * 0.24, b + q * 0.24), (a + q * 0.24, b + q * 0.24), (a + q * 0.24, b - q * 0.24)], fill=mix(cs[i], "#ffffff", 0.35))

    def ladle(im, x, y, q):
        d = ImageDraw.Draw(im)
        for i, c in enumerate(["#e8687c", "#5fb0a0", "#f0a24a"]):
            a = x + (i - 1) * q * 0.56
            d.rounded_rectangle([a - q * 0.06, y - q * 0.85, a + q * 0.06, y + q * 0.3], q * 0.06, fill=rgb("#c9a06c"))
            if i == 1:
                d.rounded_rectangle([a - q * 0.22, y + q * 0.1, a + q * 0.22, y + q * 0.8], q * 0.1, fill=rgb(c))
            else:
                d.ellipse([a - q * 0.24, y + q * 0.1, a + q * 0.24, y + q * 0.75], fill=rgb(c))

    makers = [sponge, tapes, pegs, brush, cups, notes, ribbon, bottle, origami, ladle, lambda im, x, y, q: m_cat("#f0a95c")(im, x, y, q * 0.72), lambda im, x, y, q: m_flower("#f7a3bd")(im, x, y, q * 0.8)]
    out = []
    for i in range(32):
        w = h = cw * K
        c = back[(i * 5 + i // 8 * 2) % 6]
        im = Image.new("RGB", (w, h), mix(c, "#ffffff", 0.45))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([14, 10, w - 14, h - 14], 40, fill=mix(c, "#7a5a7a", 0.18))
        d.rounded_rectangle([14, 6, w - 14, h - 22], 40, fill=rgb(c))
        d.rounded_rectangle([34, 78, w - 34, h - 44], 30, fill=mix(c, "#ffffff", 0.62))
        d.rounded_rectangle([w * 0.36, 26, w * 0.64, 50], 12, fill=mix(c, "#7a5a7a", 0.3))
        makers[(i * 7 + i // 8) % len(makers)](im, w / 2, h * 0.54, w * 0.33)
        g = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(g).polygon([(60, 90), (120, 90), (70, h - 60), (44, h - 60)], fill=(255, 255, 255, 120))
        g = g.filter(ImageFilter.GaussianBlur(5))
        im.paste(g, (0, 0), g)
        out.append(im.resize((cw, ch), Image.LANCZOS))
    save(sheet(out, 8, cw, ch), "mise-zakka", 78, 60)


def hanko():
    """はんこ屋の 木の しきりの たな（はんこが びっしり）。"""
    W, H = 1024 * 3, 512 * 3
    im = grad(W, H, "#e7bd84", "#d8a869")
    d = ImageDraw.Draw(im)
    r = random.Random(8)
    cols, rows = 6, 3
    cw, ch = W / cols, H / rows
    for j in range(rows):
        for i in range(cols):
            x0, y0 = i * cw + 20, j * ch + 20
            x1, y1 = (i + 1) * cw - 20, (j + 1) * ch - 20
            d.rounded_rectangle([x0, y0, x1, y1], 18, fill=rgb("#a8713f"))
            d.rounded_rectangle([x0, y0 + 26, x1, y1], 18, fill=rgb("#bd8650"))
            d.rectangle([x0, y1 - 34, x1, y1 - 6], fill=rgb("#e9c492"))
            kind = r.choice(["#f7ebd0", "#3a3438", "#b9733f", "#e6cfa0", "#a83a34"]) if (i + j) % 2 else r.choice(["#f7ebd0", "#b9733f", "#d9a86a"])
            faces = (i * 2 + j * 3) % 5 == 0
            n = 6
            q = (x1 - x0 - 24) / n / 2
            for back in (1, 0):
                for k in range(n - back):
                    a = x0 + 12 + q * (2 * k + 1 + back)
                    top = y0 + (110 if back else 160) + r.randint(-8, 8)
                    bot = y1 - (50 if back else 18)
                    c = mix(kind, "#5a3a2a", 0.22) if back else rgb(kind)
                    if faces and not back:
                        # 赤い 丸い 面が 前を 向く
                        b = (y0 + y1) / 2 + 60
                        s = q * 0.94
                        for dy in (-1, 0.95):
                            e = b + dy * s * 1.02 - 10
                            d.ellipse([a - s, e - s, a + s, e + s], fill=mix(kind, "#5a3a2a", 0.2))
                            d.ellipse([a - s * 0.9, e - s * 0.9, a + s * 0.9, e + s * 0.9], fill=rgb("#d8453a"))
                            for t in range(5):
                                u = t * 1.257 - 1.57
                                z = s * 0.24
                                d.ellipse([a + math.cos(u) * s * 0.45 - z, e + math.sin(u) * s * 0.45 - z, a + math.cos(u) * s * 0.45 + z, e + math.sin(u) * s * 0.45 + z], fill=rgb("#ffd9c8"))
                        continue
                    d.rounded_rectangle([a - q * 0.86, top, a + q * 0.86, bot], q * 0.5, fill=mix(c, "#4a2a1a", 0.12))
                    d.rounded_rectangle([a - q * 0.86, top, a + q * 0.62, bot], q * 0.5, fill=c)
                    d.rounded_rectangle([a - q * 0.55, top + 22, a - q * 0.3, bot - 30], q * 0.12, fill=mix(c, "#ffffff", 0.4))
                    if not back:
                        d.rectangle([a - q * 0.86, bot - 52, a + q * 0.86, bot - 40], fill=rgb("#d9a83c"))
    for i in range(cols + 1):
        d.line([i * cw - 14, 0, i * cw - 14, H], fill=rgb("#f3d3a2"), width=8)
    for j in range(rows + 1):
        d.line([0, j * ch - 14, W, j * ch - 14], fill=rgb("#f3d3a2"), width=8)
    save(noise(im, 0.02, 3).resize((1024, 512), Image.LANCZOS), "hanko-shelf", 80, 60)


def cafe_window():
    """となりの 店の 窓の 中（きっさ店・花屋）。上下 2だん（1×2）。"""
    W, H = 1024 * 2, 512 * 2
    im = grad(W, H, "#f7dcae", "#e8b87c")
    d = ImageDraw.Draw(im)
    # かべの 板・たなの カップと びん
    d.rectangle([0, H * 0.62, W, H], fill=rgb("#b9794e"))
    for x in range(0, W, 86):
        d.line([x, H * 0.62, x, H], fill=rgb("#a86a42"), width=6)
    d.rectangle([0, H * 0.6, W, H * 0.63], fill=rgb("#e6b27c"))
    for y in (0.3, 0.5):
        d.rounded_rectangle([W * 0.05, H * y, W * 0.44, H * y + 16], 6, fill=rgb("#a86a42"))
        for i in range(11):
            x = W * 0.07 + i * W * 0.034
            c = ["#fff6e4", "#e2705a", "#6fae9a", "#f0c45c", "#fff6e4", "#8a5a44"][(i * 5 + int(y * 10)) % 6]
            hh = [60, 74, 52, 92][(i * 3) % 4]
            d.rounded_rectangle([x, H * y - hh, x + 46, H * y], 12, fill=rgb(c))
            d.rectangle([x + 8, H * y - hh + 12, x + 14, H * y - 12], fill=mix(c, "#ffffff", 0.5))
    # 絵と 植物
    pic = crop_to(src("posters/cafe.webp"), (0, 0.1, 1, 0.95), (210, 260))
    d.rounded_rectangle([W * 0.5 - 14, H * 0.18 - 14, W * 0.5 + 224, H * 0.18 + 274], 14, fill=rgb("#8a5a3f"))
    im.paste(pic, (int(W * 0.5), int(H * 0.18)))
    d = ImageDraw.Draw(im)
    # ケーキの ケース
    x0, y0, x1, y1 = W * 0.63, H * 0.42, W * 0.97, H * 0.95
    d.rounded_rectangle([x0, y0, x1, y1], 34, fill=rgb("#8a5a3f"))
    d.rounded_rectangle([x0 + 20, y0 + 20, x1 - 20, y1 - 110], 24, fill=rgb("#fff3d8"))
    for j in range(2):
        yy = y0 + 170 + j * 150
        d.rectangle([x0 + 20, yy, x1 - 20, yy + 12], fill=rgb("#e6c79a"))
        for i in range(5):
            a = x0 + 50 + i * 124
            c = ["#fff8ee", "#7a4a34", "#ffd98a", "#f7b2c0", "#b9d68a"][(i + j * 2) % 5]
            d.polygon([(a, yy), (a, yy - 66), (a + 92, yy - 66), (a + 92, yy)], fill=mix(c, "#d9a05b", 0.25))
            d.rounded_rectangle([a - 2, yy - 84, a + 94, yy - 54], 12, fill=rgb(c))
            d.rectangle([a, yy - 38, a + 92, yy - 28], fill=rgb("#fff8ee"))
            ball(d, a + 46, yy - 92, 15, "#e2483f")
    # テーブルと いす
    for x in (0.14, 0.42):
        d.ellipse([W * x - 190, H * 0.72, W * x + 190, H * 0.79], fill=rgb("#8a5a3f"))
        d.ellipse([W * x - 190, H * 0.705, W * x + 190, H * 0.775], fill=rgb("#e0a468"))
        d.rectangle([W * x - 14, H * 0.77, W * x + 14, H], fill=rgb("#7a4c34"))
        d.rounded_rectangle([W * x - 60, H * 0.66, W * x - 4, H * 0.735], 12, fill=(255, 250, 240))
        d.ellipse([W * x - 60, H * 0.65, W * x - 4, H * 0.675], fill=rgb("#8a5237"))
        for k in range(3):
            leaf(im, W * x + 66 + (k - 1) * 22, H * 0.64, 100, 34, -90 + (k - 1) * 28, rgb("#5fa35a"), rgb("#a9d890"))
        d.rounded_rectangle([W * x + 44, H * 0.68, W * x + 90, H * 0.735], 8, fill=rgb("#d8744f"))
    # つり下げの 明かり
    g = Image.new("RGB", (W, H), 0)
    gd = ImageDraw.Draw(g)
    for x in (0.14, 0.42, 0.8):
        a = W * x
        d.line([a, 0, a, H * 0.1], fill=rgb("#6b4a3a"), width=6)
        d.pieslice([a - 74, H * 0.08, a + 74, H * 0.08 + 148], 180, 360, fill=rgb("#d8574a"))
        d.ellipse([a - 34, H * 0.135, a + 34, H * 0.135 + 50], fill=rgb("#fff3c4"))
        gd.ellipse([a - 190, H * 0.08, a + 190, H * 0.08 + 330], fill=rgb("#4a3010"))
    im = ImageChops.add(im, g.filter(ImageFilter.GaussianBlur(70)))
    cafe = im.filter(ImageFilter.GaussianBlur(1.6))

    # 花屋
    im = grad(W, H, "#eaf6e2", "#cfe6c4")
    d = ImageDraw.Draw(im)
    r = random.Random(3)
    cs = ["#f58ca5", "#ffd27a", "#fff8f2", "#b58ce0", "#ff9d6f", "#8fb8ee"]
    for j, y in enumerate((0.42, 0.72, 1.0)):
        for i in range(9):
            x = W * (0.055 + i * 0.111)
            c = cs[(i * 2 + j) % 6]
            b = H * y
            for k in range(9):
                leaf(im, x + r.uniform(-70, 70), b - 150 + r.uniform(-50, 30), 130, 44, -90 + r.uniform(-50, 50), rgb(r.choice(["#6fae5c", "#8cc474", "#5a9a54"])))
            for k in range(12):
                a = r.uniform(0, 6.28)
                q = r.uniform(0, 74)
                m_flower(c, "#ffe9a8")(im, x + math.cos(a) * q, b - 190 + math.sin(a) * q * 0.8, r.uniform(26, 36))
            d = ImageDraw.Draw(im)
            bc = ["#dfe9ec", "#f3dcb4", "#cfe0ee"][(i + j) % 3]
            d.polygon([(x - 64, b - 118), (x + 64, b - 118), (x + 48, b - 12), (x - 48, b - 12)], fill=rgb(bc))
            d.rounded_rectangle([x - 70, b - 128, x + 70, b - 106], 10, fill=mix(bc, "#ffffff", 0.4))
        d.rectangle([0, H * y - 14, W, H * y + 6], fill=rgb("#b98a5e"))
    florist = im.filter(ImageFilter.GaussianBlur(1.4))
    out = Image.new("RGB", (W, H * 2))
    for k, p in enumerate((cafe, florist)):
        # 上の ほうに 空の うすい うつりこみ・ななめの 光
        m = Image.new("L", (W, H), 0)
        md = ImageDraw.Draw(m)
        for x in (0.12, 0.2, 0.66):
            w0 = W * (0.05 if x != 0.2 else 0.018)
            md.polygon([(W * x + 300, 0), (W * x + 300 + w0, 0), (W * x - 200 + w0, H), (W * x - 200, H)], fill=44)
        m = ImageChops.lighter(m, Image.fromarray((np.linspace(70, 0, H)[:, None] * np.ones((1, W))).astype("uint8")))
        out.paste(Image.composite(Image.new("RGB", (W, H), rgb("#f2fbff")), p, m), (0, k * H))
    save(out.resize((768, 768), Image.LANCZOS), "shop-window", 78, 60)


def flowers():
    """花の たば（すける。4×1）: チューリップ・ひまわり・あじさい・バラ。"""
    c = 256 * 3
    out = Image.new("RGBA", (c * 4, c), (0, 0, 0, 0))
    r = random.Random(6)
    for n in range(4):
        im = Image.new("RGBA", (c, c), (0, 0, 0, 0))
        for i in range(16):
            x = c * (0.5 + r.uniform(-0.3, 0.3))
            leaf(im, x, c * (0.66 + r.uniform(-0.12, 0.12)), c * 0.42, c * 0.12, -90 + (x / c - 0.5) * 110, rgb(r.choice(["#5f9f55", "#79b765", "#4f8d52"])) + (255,))
        d = ImageDraw.Draw(im)
        spots = [(0.24, 0.42), (0.76, 0.42), (0.5, 0.24), (0.36, 0.55), (0.64, 0.56), (0.5, 0.42), (0.3, 0.27), (0.72, 0.26)]
        for i, (x, y) in enumerate(spots):
            d.line([c * x, c * y, c * (0.5 + (x - 0.5) * 0.35), c], fill=rgb("#5a9450") + (255,), width=16)
        for i, (x, y) in enumerate(spots):
            a, b, q = c * x, c * y, c * 0.125
            if n == 0:
                k = ["#f26b80", "#ffc94d", "#f7a3bd", "#fff3ea"][i % 4]
                for ang, m in ((-118, 0.12), (-62, 0.12), (-90, 0)):
                    leaf(im, a + math.cos(math.radians(ang)) * q * 0.25, b - q * 0.1, q * 2.1, q * 1.15, ang, mix(k, "#a83a4a", m) + (255,))
            elif n == 1:
                for t in range(14):
                    u = math.radians(t * 360 / 14)
                    leaf(im, a + math.cos(u) * q * 0.72, b + math.sin(u) * q * 0.72, q * 0.95, q * 0.4, math.degrees(u), rgb("#ffc62e" if t % 2 else "#ffd75c") + (255,))
                ImageDraw.Draw(im).ellipse([a - q * 0.48, b - q * 0.48, a + q * 0.48, b + q * 0.48], fill=rgb("#8a5534") + (255,))
                ImageDraw.Draw(im).ellipse([a - q * 0.28, b - q * 0.3, a + q * 0.24, b + q * 0.2], fill=rgb("#a86c42") + (255,))
            elif n == 2:
                base = ["#8fa6ee", "#b79bea", "#8cc4ee"][i % 3]
                for t in range(18):
                    u, k = t * 2.4, q * 0.26 * math.sqrt(t)
                    m_flower(mix_hex(base, "#ffffff", r.uniform(0, 0.4)), "#fff6d8", 4)(im, a + math.cos(u) * k, b + math.sin(u) * k, q * 0.4)
            else:
                k = ["#ea5a74", "#ffd0da", "#ffb27d"][i % 3]
                dd = ImageDraw.Draw(im)
                for s, m in ((1.0, 0.12), (0.8, 0.0), (0.58, 0.16), (0.38, 0.05), (0.2, 0.25)):
                    o = q * (1 - s) * 0.25
                    dd.ellipse([a - q * s - o, b - q * s, a + q * s - o, b + q * s], fill=mix(k, "#8a2a44", m) + (255,))
                    dd.arc([a - q * s - o, b - q * s, a + q * s - o, b + q * s], 180, 320, fill=mix(k, "#ffffff", 0.35) + (255,), width=6)
        out.paste(im, (n * c, 0))
    save(out.resize((1024, 256), Image.LANCZOS), "flower-bunch", 80, 50)


def mix_hex(a, b, t):
    return "#%02x%02x%02x" % mix(a, b, t)


def notice():
    """マンションの 掲示板。"""
    W, H = 768 * 2, 592 * 2
    im = grad(W, H, "#e0b27c", "#d3a068")
    d = ImageDraw.Draw(im)
    r = random.Random(2)
    for _ in range(5200):
        x, y, q = r.random() * W, r.random() * H, r.uniform(1.5, 4)
        d.ellipse([x - q, y - q, x + q, y + q], fill=mix("#d9a870", r.choice(["#b98350", "#f0cb98"]), r.random() * 0.7))
    items = [
        (0.05, 0.07, 0.26, 0.56, "words/haru.webp", (0.5, 0.05, 0.98, 0.7), -2, "#fff8ea"),
        (0.36, 0.05, 0.29, 0.44, "words/gomi.webp", (0.42, 0.05, 1, 0.98), 1.5, "#eaf6ea"),
        (0.7, 0.08, 0.25, 0.54, "words/shiro.webp", (0.05, 0, 0.95, 1), 2, "#fdeef2"),
        (0.36, 0.55, 0.3, 0.38, "words/chizu.webp", (0.12, 0.3, 0.92, 0.75), -1.5, "#eef4fb"),
        (0.06, 0.68, 0.24, 0.26, "foods/yakizakana.webp", (0.45, 0, 1, 0.2), 1, "#fff6da"),
        (0.71, 0.68, 0.22, 0.25, "words/kasa.webp", (0, 0.05, 1, 0.95), -2, "#f0ecfb"),
    ]
    for x, y, w, h, path, box, ang, paper in items:
        pw, ph = int(W * w), int(H * h)
        t = Image.new("RGBA", (pw + 40, ph + 40), (0, 0, 0, 0))
        td = ImageDraw.Draw(t)
        td.rounded_rectangle([26, 30, pw + 26, ph + 30], 8, fill=(120, 74, 60, 90))
        td.rounded_rectangle([20, 20, pw + 20, ph + 20], 6, fill=rgb(paper) + (255,))
        ih = int(ph * 0.7)
        t.paste(crop_to(src(path), box, (pw - 40, ih - 20)), (40, 40), rrect_mask(pw - 40, ih - 20, 14))
        for i in range(3):
            yy = 20 + ih + 26 + i * (ph - ih - 40) / 3
            td.rounded_rectangle([44, yy, 20 + pw * (0.86 if i < 2 else 0.55), yy + 9], 4, fill=rgb("#cfc8c2") + (255,))
        c = r.choice(["#e2574a", "#3f8fd0", "#f0b32f", "#4fa860"])
        td.ellipse([pw / 2 + 6, 14, pw / 2 + 36, 44], fill=rgb(c) + (255,))
        td.ellipse([pw / 2 + 12, 18, pw / 2 + 22, 28], fill=(255, 255, 255, 255))
        t = t.rotate(ang, Image.BICUBIC, expand=True)
        im.paste(t, (int(W * x) - 20, int(H * y) - 20), t)
    save(im.resize((768, 592), Image.LANCZOS), "notice-board", 78, 60)


def atm():
    W, H = 512 * 3, 384 * 3
    im = grad(W, H, "#8fd2f6", "#4aa6e4")
    d = ImageDraw.Draw(im)
    for i in range(6):
        d.ellipse([W * (0.1 + i * 0.17), H * 0.86 - i % 2 * 60, W * (0.1 + i * 0.17) + 330, H * 1.3], fill=mix("#6abaee", "#ffffff", 0.12))
    d.rounded_rectangle([40, 34, W - 40, 160], 60, fill=rgb("#2f7fc4"))
    m_leaf("#a8e08a", "#e6f8d4")(im, 130, 100, 44)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([210, 78, 820, 114], 18, fill=rgb("#cfe9fb"))
    d.ellipse([W - 150, 58, W - 76, 132], fill=rgb("#ffd45c"))
    cells = [("#ffffff", "#f0a136"), ("#ffffff", "#3fa56a"), ("#ffffff", "#e2708a"), ("#ffffff", "#7a68c8")]
    for i, (c, c2) in enumerate(cells):
        x0 = 60 + (i % 2) * (W / 2 - 30)
        y0 = 205 + (i // 2) * 440
        x1, y1 = x0 + W / 2 - 90, y0 + 390
        d.rounded_rectangle([x0, y0 + 16, x1, y1 + 16], 70, fill=rgb("#2f7fc4"))
        d.rounded_rectangle([x0, y0, x1, y1], 70, fill=rgb(c))
        cx, cy = (x0 + x1) / 2, y0 + 160
        if i == 0:
            for k in range(3):
                d.rounded_rectangle([cx - 150 + k * 22, cy - 88 + k * 30, cx + 110 + k * 22, cy + 40 + k * 30], 16, fill=mix(c2, "#ffffff", 0.5 - k * 0.2))
            d.ellipse([cx - 18, cy - 2, cx + 78, cy + 88], fill=rgb("#fff3d4"))
        elif i == 1:
            d.rounded_rectangle([cx - 150, cy - 90, cx + 150, cy + 100], 20, fill=rgb(c2))
            d.rounded_rectangle([cx - 130, cy - 70, cx + 130, cy + 84], 10, fill=rgb("#f3fbf0"))
            for k in range(4):
                d.rounded_rectangle([cx - 104, cy - 44 + k * 32, cx + (90 if k % 2 else 40), cy - 32 + k * 32], 6, fill=mix(c2, "#ffffff", 0.45))
        elif i == 2:
            d.polygon([(cx - 150, cy - 26), (cx + 30, cy - 26), (cx + 30, cy - 90), (cx + 160, cy + 6), (cx + 30, cy + 100), (cx + 30, cy + 38), (cx - 150, cy + 38)], fill=rgb(c2))
        else:
            d.rounded_rectangle([cx - 150, cy - 84, cx + 150, cy + 96], 26, fill=rgb(c2))
            d.rectangle([cx - 150, cy - 44, cx + 150, cy - 6], fill=mix(c2, "#2a2a50", 0.4))
            d.rounded_rectangle([cx - 110, cy + 26, cx - 40, cy + 66], 10, fill=rgb("#ffd45c"))
        d.rounded_rectangle([cx - 120, y1 - 86, cx + 120, y1 - 50], 18, fill=mix(c2, "#ffffff", 0.55))
    save(im.resize((512, 384), Image.LANCZOS), "atm-screen", 82, 40)


def stamps():
    """記念切手の シート（5×3）。"""
    W, H = 1024 * 2, 640 * 2
    im = Image.new("RGB", (W, H), rgb("#f7efe0"))
    d = ImageDraw.Draw(im)
    pj = Image.open(os.path.join(OUT, "posters-japan.webp")).convert("RGB") if os.path.exists(os.path.join(OUT, "posters-japan.webp")) else None
    pw, ph = (pj.width // 4, pj.height // 2) if pj else (0, 0)
    pics = []
    for i in (0, 1, 2, 3, 4, 7):
        if pj:
            pics.append(pj.crop(((i % 4) * pw, (i // 4) * ph, (i % 4 + 1) * pw, (i // 4 + 1) * ph)))
    for p in ("words/densha.webp", "words/matcha.webp", "words/kasa.webp", "words/tatemono.webp", "posters/ginkgo.webp", "words/onigiri.webp"):
        pics.append(src(p))

    def flower_pic(c, bg, mid):
        t = grad(300, 380, mix(bg, "#ffffff", 0.4), rgb(bg))
        for x, y, q in ((150, 150, 92), (80, 290, 58), (230, 290, 64)):
            m_flower(c, mid)(t, x, y, q)
        return t

    pics += [flower_pic("#f7a3bd", "#cfe8f7", "#ffd56b"), flower_pic("#8fa6ee", "#fdebc4", "#fff3c4"), flower_pic("#ff9d6f", "#d9efd2", "#fff3c4")]
    order = [12, 1, 6, 2, 13, 7, 0, 8, 4, 14, 3, 11, 9, 5, 10]
    cw, ch = W / 5, H / 3
    for n in range(15):
        p = pics[order[n] % len(pics)]
        x0, y0 = (n % 5) * cw + 14, (n // 5) * ch + 14
        x1, y1 = x0 + cw - 28, y0 + ch - 28
        d.rectangle([x0 + 8, y0 + 10, x1 + 8, y1 + 10], fill=rgb("#e0d3bd"))
        d.rectangle([x0, y0, x1, y1], fill=(255, 255, 255))
        q = 11
        for k in range(int((x1 - x0) // 34) + 1):
            for y in (y0, y1):
                a = x0 + 12 + k * 34
                d.ellipse([a - q, y - q, a + q, y + q], fill=rgb("#f7efe0"))
        for k in range(int((y1 - y0) // 34) + 1):
            for x in (x0, x1):
                b = y0 + 12 + k * 34
                d.ellipse([x - q, b - q, x + q, b + q], fill=rgb("#f7efe0"))
        im.paste(crop_to(p, (0.03, 0.03, 0.97, 0.97), (int(x1 - x0 - 60), int(y1 - y0 - 60))), (int(x0 + 30), int(y0 + 30)))
        d = ImageDraw.Draw(im)
    save(im.resize((1024, 640), Image.LANCZOS), "stamp-sheet", 76, 60)


def binders():
    """書類の ファイルの 背表紙（2だん。上は 高さが そろった 事務の ファイル、下は 箱と 本が まざる）。"""
    W, H = 1024 * 2, 384 * 2
    im = Image.new("RGB", (W, H), rgb("#a99a88"))
    d = ImageDraw.Draw(im)
    cs = ["#4a8fc4", "#f3ead6", "#5fa878", "#e6b04e", "#7fb6cf", "#e8efe6", "#d9826a", "#8a9ed0", "#f6f1e4", "#6fae9c"]
    r = random.Random(9)
    for row in range(2):
        y0, y1 = row * H // 2, (row + 1) * H // 2
        d.rectangle([0, y0, W, y1], fill=rgb("#8f8274"))
        x, last = 0, None
        while x < W:
            w = min(r.choice([44, 52, 60, 60, 72]), W - x)
            if W - x - w < 40:
                w = W - x
            top = y0 + r.choice([14, 22, 22, 34, 52] if row else [16, 16, 22, 28])
            c = r.choice([k for k in cs if k != last])
            last = c
            d.rounded_rectangle([x + 1, top, x + w - 2, y1 + 8], 8, fill=mix(c, "#4a3a3a", 0.18))
            d.rounded_rectangle([x + 1, top, x + w - 9, y1 + 8], 8, fill=rgb(c))
            d.rectangle([x + 7, top + 12, x + 12, y1], fill=mix(c, "#ffffff", 0.4))
            m = x + w / 2 - 3
            if row == 0 or r.random() < 0.6:
                d.rounded_rectangle([m - w * 0.28, top + 40, m + w * 0.28, top + 190], 6, fill=rgb("#fffaf0"))
                for k in range(3):
                    d.line([m, top + 62 + k * 40, m, top + 84 + k * 40], fill=rgb("#c9c0b4"), width=7)
                d.ellipse([m - 13, y1 - 82, m + 13, y1 - 56], fill=rgb("#fffaf0"))
                d.ellipse([m - 8, y1 - 77, m + 8, y1 - 61], fill=rgb("#8f8274"))
            else:
                for k in (60, 90, 240):
                    d.rectangle([x + 8, top + k, x + w - 14, top + k + 9], fill=mix(c, "#fff3d0", 0.6))
            x += w
        g = Image.fromarray((np.clip(np.linspace(1, -2.4, y1 - y0), 0, 1)[:, None] * 90 * np.ones((1, W))).astype("uint8"))
        im.paste(Image.new("RGB", (W, y1 - y0), rgb("#5a4a52")), (0, y0), g)
        d = ImageDraw.Draw(im)
    save(im.resize((1024, 384), Image.LANCZOS), "binder-spines", 80, 55)


def cardboard():
    """段ボールの 面（2×2）: 前（白い 紙）・上（テープ）・横（持つ 穴）・ひも。"""
    c = 256 * 3
    base = "#dbb27f"
    out = Image.new("RGB", (c * 2, c * 2))
    for n in range(4):
        im = Image.new("RGB", (c, c), rgb(base))
        d = ImageDraw.Draw(im)
        for x in range(0, c, 14):
            d.line([x, 0, x, c], fill=mix(base, "#b98a58", 0.16 if x % 28 else 0.06), width=5)
        d.rectangle([0, 0, c - 1, c - 1], outline=mix(base, "#8a5a34", 0.35), width=9)
        tape = mix(base, "#fff3d6", 0.62)
        if n == 0:
            d.rectangle([c * 0.42, 0, c * 0.58, c * 0.24], fill=tape)
            d.rounded_rectangle([c * 0.16, c * 0.34, c * 0.72, c * 0.76], 14, fill=(255, 253, 246))
            d.rectangle([c * 0.16, c * 0.34, c * 0.72, c * 0.41], fill=rgb("#d9705c"))
            for i, w in enumerate((0.42, 0.34, 0.46, 0.24)):
                y = c * (0.46 + i * 0.07)
                d.rounded_rectangle([c * 0.2, y, c * (0.2 + w), y + 16], 8, fill=rgb("#d3ccc2"))
        elif n == 1:
            d.rectangle([0, c * 0.485, c, c * 0.495], fill=mix(base, "#7a4a2a", 0.5))
            d.rectangle([0, c * 0.41, c, c * 0.57], fill=tape)
            d.rectangle([0, c * 0.43, c, c * 0.45], fill=mix(base, "#ffffff", 0.8))
        elif n == 2:
            d.rounded_rectangle([c * 0.32, c * 0.24, c * 0.68, c * 0.36], c * 0.06, fill=rgb("#8a5f3c"))
            d.rounded_rectangle([c * 0.32, c * 0.255, c * 0.68, c * 0.36], c * 0.05, fill=rgb("#6f4a30"))
            m_leaf("#a87c4c", "#c99e6a")(im, c * 0.5, c * 0.68, c * 0.12)
        else:
            d.rectangle([c * 0.46, 0, c * 0.54, c], fill=rgb("#e2574a"))
            d.rectangle([0, c * 0.46, c, c * 0.54], fill=rgb("#e2574a"))
            for s in (-1, 1):
                leaf(im, c * (0.5 + s * 0.13), c * 0.5, c * 0.28, c * 0.18, s * 20, rgb("#ee7a68"))
            ball(ImageDraw.Draw(im), c * 0.5, c * 0.5, c * 0.05, "#c8443a")
        out.paste(noise(im, 0.025, n), ((n % 2) * c, (n // 2) * c))
    save(out.resize((512, 512), Image.LANCZOS), "cardboard", 80, 45)


def seigaiha():
    """青海波（こん色に 生成りの 線。横に つながる 帯）。"""
    W, H = 1024 * 3, 256 * 3
    im = Image.new("RGB", (W, H), rgb("#2a4a7c"))
    d = ImageDraw.Draw(im)
    p = W / 12
    r = p / 2
    rows = int(H / (r / 2)) + 3
    for j in range(rows):
        y = j * r / 2
        for i in range(-1, 14):
            x = i * p + (r if j % 2 else 0)
            for q, c in ((1.0, "#f3e6c8"), (0.92, "#2a4a7c"), (0.74, "#f3e6c8"), (0.67, "#35598f"), (0.48, "#f3e6c8"), (0.41, "#2a4a7c"), (0.22, "#f3e6c8")):
                s = r * q
                d.ellipse([x - s, y - s, x + s, y + s], fill=rgb(c))
    save(noise(im, 0.03, 4).crop((0, 0, W // 2, H // 2)).resize((512, 128), Image.LANCZOS), "seigaiha", 80, 30)


ALL = {
    "mise-goods": goods,
    "mise-drinks": drinks,
    "mise-medicine": medicine,
    "mise-posters": posters,
    "mise-rooms": rooms,
    "mise-civic": civic,
    "izakaya-posters": izakaya_posters,
    "izakaya-night": night,
    "mise-zakka": zakka,
    "hanko-shelf": hanko,
    "shop-window": cafe_window,
    "flower-bunch": flowers,
    "notice-board": notice,
    "atm-screen": atm,
    "stamp-sheet": stamps,
    "binder-spines": binders,
    "cardboard": cardboard,
    "seigaiha": seigaiha,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        ALL[name]()
