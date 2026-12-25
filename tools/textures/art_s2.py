"""
電車・新幹線・家の 窓の 外と、上から 見た 近所の 地面の 仮の絵。画像生成の 絵が できるまで これで 動く。

使い方:  python3 tools/textures/art_s2.py [名前 …]
出力: public/img/tex/art/<名前>.webp（同じ 名前・同じ 割り付けで 上書き すれば 差しかわる）
空・富士山・町の 一部は、この アプリの 今 ある 絵（public/img/jiko・ui）から 切りぬいて 使う。
"""

import math
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
IMG = os.path.join(ROOT, "public", "img")
OUT = os.path.join(IMG, "tex", "art")


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def mix(a, b, k):
    a, b = (rgb(c) if isinstance(c, str) else c for c in (a, b))
    return tuple(int(round(x + (y - x) * k)) for x, y in zip(a, b))


def grad(w, h, stops):
    """たての 色の うつりかわり。stops = [(0〜1, 色), …]"""
    ys = np.linspace(0, 1, h)
    out = np.stack([np.interp(ys, [s[0] for s in stops], [rgb(s[1])[k] for s in stops]) for k in range(3)], -1)
    return Image.fromarray(np.repeat(out[:, None, :], w, 1).astype(np.uint8))


def noise(seed, w, h, size, wrap=False):
    """やわらかい むら（−1〜1 くらい）。size は 1つの むらの 大きさ（px）。"""
    r = np.random.default_rng(seed)
    gw, gh = max(2, int(w / size)), max(2, int(h / size))
    g = r.random((gh, gw)).astype(np.float32)
    if wrap:
        g = np.concatenate([g[:, -2:], g, g[:, :2]], 1)
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((int(w * (gw + 4) / gw), h), Image.BICUBIC)
        x = int(2 * w / gw)
        im = im.crop((x, 0, x + w, h))
    else:
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, np.float32) / 127.5 - 1


def tint(im, field, k):
    """むらを 明るさに かける。"""
    a = np.asarray(im.convert("RGB"), np.float32)
    return Image.fromarray(np.clip(a * (1 + field[..., None] * k), 0, 255).astype(np.uint8))


def save(im, name, size, q=80, limit=60):
    im = im.resize(size, Image.LANCZOS)
    path = os.path.join(OUT, name + ".webp")
    while True:
        im.save(path, quality=q, method=6)
        kb = os.path.getsize(path) / 1024
        if kb <= limit or q < 40:
            break
        q -= 4
    print(f"{name}: {size[0]}x{size[1]} {kb:.0f}KB q{q}")


class Pen:
    """横に つながる 絵を 描く（右の はしから はみ出た 分は 左に 出る）。"""

    def __init__(self, im, wrap=True):
        self.im, self.d, self.w, self.wrap = im, ImageDraw.Draw(im, "RGBA"), im.width, wrap

    def shifts(self):
        return (-self.w, 0, self.w) if self.wrap else (0,)

    def oval(self, x, y, rx, ry, c):
        for s in self.shifts():
            if x + s + rx < 0 or x + s - rx > self.w:
                continue
            self.d.ellipse((x + s - rx, y - ry, x + s + rx, y + ry), fill=c)

    def poly(self, pts, c):
        for s in self.shifts():
            self.d.polygon([(x + s, y) for x, y in pts], fill=c)

    def line(self, pts, c, w):
        for s in self.shifts():
            self.d.line([(x + s, y) for x, y in pts], fill=c, width=int(w), joint="curve")


def cloud(p, r, x, y, s):
    """もこもこの 雲（下が 少し 青い）。"""
    lumps = [(-1.7, 0.1, 0.55), (-0.9, -0.25, 0.8), (0, -0.55, 1.0), (0.95, -0.2, 0.8), (1.75, 0.12, 0.5)]
    for dx, dy, k in lumps:
        p.oval(x + dx * s, y + dy * s + s * 0.16, k * s, k * s * 0.7, rgb("#dcecf8") + (255,))
    p.oval(x, y + s * 0.42, s * 2.3, s * 0.26, rgb("#dcecf8") + (255,))
    for dx, dy, k in lumps:
        p.oval(x + dx * s, y + dy * s, k * s, k * s * 0.68, (255, 255, 255, 255))


def tree(p, r, x, y, s, tones, trunk="#8a6a4c"):
    """もこもこの 木（3だんの こさ。y は 根もと）。"""
    p.poly([(x - s * 0.07, y), (x + s * 0.07, y), (x + s * 0.045, y - s * 0.7), (x - s * 0.045, y - s * 0.7)], rgb(trunk) + (255,))
    for layer, (c, k, up) in enumerate(zip(tones, (1.0, 0.86, 0.6), (0, 0.1, 0.24))):
        for i in range(11 if layer < 2 else 8):
            a = i / 11 * math.tau + r.random() * 0.5
            rad = s * (0.3 if layer < 2 else 0.22) * k
            cx = x + math.cos(a) * rad * 1.15 - layer * s * 0.05
            cy = y - s * (0.92 + up) + math.sin(a) * rad * 0.8
            q = s * (0.24 - layer * 0.045) * (0.8 + r.random() * 0.4)
            p.oval(cx, cy, q, q * 0.88, rgb(c) + (255,))
        if layer < 2:
            p.oval(x - layer * s * 0.05, y - s * (0.92 + up), s * 0.34 * k, s * 0.26 * k, rgb(c) + (255,))
    # 葉の つぶ
    for i in range(int(16 + s * 0.12)):
        a, q = r.random() * math.tau, r.random() ** 0.5
        cx, cy = x + math.cos(a) * s * 0.46 * q, y - s * 1.02 + math.sin(a) * s * 0.34 * q
        k = s * (0.02 + r.random() * 0.022)
        p.oval(cx, cy, k, k * 0.8, rgb(tones[2] if i % 3 else tones[0]) + (170,))


SAKURA = ("#f0a9c1", "#f9c6d6", "#ffe3ec")
GREEN = ("#6fae6a", "#8fc77a", "#b7dd92")
DEEP = ("#4f9470", "#6bad7c", "#92c890")


def house(p, r, x, y, s, wall, roof):
    """小さい 日本の 家（y は 下の はし）。"""
    w, h = s * 1.5, s * 0.78
    p.poly([(x - w / 2, y), (x + w / 2, y), (x + w / 2, y - h), (x - w / 2, y - h)], rgb(wall) + (255,))
    p.poly([(x + w * 0.2, y), (x + w / 2, y), (x + w / 2, y - h), (x + w * 0.2, y - h)], mix(wall, "#b59a86", 0.22) + (255,))
    for dx in (-0.3, -0.02):
        p.poly([(x + w * dx, y - h * 0.32), (x + w * (dx + 0.17), y - h * 0.32), (x + w * (dx + 0.17), y - h * 0.72), (x + w * dx, y - h * 0.72)], rgb("#8fbcd2") + (255,))
    p.poly([(x + w * 0.27, y), (x + w * 0.41, y), (x + w * 0.41, y - h * 0.6), (x + w * 0.27, y - h * 0.6)], rgb("#a8775a") + (255,))
    e = w * 0.62
    p.poly([(x - e, y - h * 0.94), (x + e, y - h * 0.94), (x + e * 0.72, y - h * 1.62), (x - e * 0.72, y - h * 1.62)], rgb(roof) + (255,))
    for i in range(1, 4):
        k = i / 4
        p.line([(x - e * (1 - 0.28 * k), y - h * (0.94 + 0.68 * k)), (x + e * (1 - 0.28 * k), y - h * (0.94 + 0.68 * k))], mix(roof, "#ffffff", 0.25) + (255,), max(1, s * 0.03))
    p.line([(x - e * 0.74, y - h * 1.64), (x + e * 0.74, y - h * 1.64)], mix(roof, "#2f3a52", 0.25) + (255,), max(2, s * 0.08))


def ridge(p, w, h, y, amp, c, seed, step=8, fill_to=None):
    """なだらかな 山なみ（横に つながる）。"""
    r = np.random.default_rng(seed)
    ks = [(k, r.random() * math.tau, r.random() * 0.7 + 0.3) for k in (2, 3, 5, 8, 13)]
    tot = sum(a / k**0.5 for k, _, a in ks)
    pts = []
    for x in range(-step, w + step * 2, step):
        v = sum(a / k**0.5 * math.sin(x / w * math.tau * k + f) for k, f, a in ks) / tot
        pts.append((x, y - amp * (0.5 + 0.62 * v)))
    p.d.polygon(pts + [(w + step, fill_to or h), (-step, fill_to or h)], fill=c)
    return pts


def fields(p, r, w, h, top, base=("#cfe39a", "#8dbf68", "#6fa755")):
    """手前の 茶畑（丸い うねが ならぶ）。"""
    p.d.rectangle((0, top, w, h), fill=rgb(base[0]) + (255,))
    y, i = top + h * 0.012, 0
    while y < h + 40:
        t = (h * 0.012 + (y - top) * 0.19) + h * 0.018
        n = 10 + (i * 3) % 5
        amp = t * 0.1
        up = [(x, y + math.sin(x / w * math.tau * n + i) * amp) for x in range(0, w + 24, 24)]
        dn = [(x, yy + t * 0.82) for x, yy in reversed(up)]
        p.d.polygon(up + dn, fill=rgb(base[2]) + (255,))
        mid = [(x, yy + t * 0.55) for x, yy in reversed(up)]
        p.d.polygon(up + mid, fill=rgb(base[1]) + (255,))
        p.d.line([(x, yy + t * 0.1) for x, yy in up], fill=rgb("#c1e191") + (255,), width=max(2, int(t * 0.13)))
        for _ in range(int(w / max(8, t * 0.8))):
            x = r.random() * w
            q = t * (0.05 + r.random() * 0.05)
            p.oval(x, y + t * (0.12 + r.random() * 0.4), q, q * 0.7, rgb("#a9d17c" if r.random() < 0.6 else "#79b25e") + (200,))
        y += t
        i += 1


def view_sato(name="shin-view-sato", fuji=False):
    """新幹線の 左の 窓: 里の 山と 茶畑（fuji は 富士山が 見える ところ。横の 64%）。"""
    W, H = 4096, 512
    r = np.random.default_rng(5)
    src = Image.open(os.path.join(IMG, "jiko", "place-fuji.webp")).convert("RGB")
    if fuji:
        im = grad(W, H, [(0, "#8fc4ee"), (0.3, "#b4d6f0"), (0.52, "#f3dfd8"), (0.66, "#fbe6cf"), (1, "#fbe6cf")])
    else:
        im = grad(W, H, [(0, "#62b8f0"), (0.35, "#a5daf7"), (0.62, "#eef7f6"), (1, "#eef7f6")])
    p = Pen(im)
    for x, y, s in [(300, 96, 46), (980, 60, 34), (1640, 120, 40), (3300, 70, 44), (3860, 130, 30)]:
        cloud(p, r, x, y, s)
    base = int(H * 0.62)
    if fuji:
        # 富士山を 切りぬいて 置く。上の 桜の 枝は 使わない
        k = 1.36
        cut = src.crop((0, 150, 512, 318)).resize((int(512 * k), int(168 * k)), Image.LANCZOS)
        a = np.asarray(cut, np.float32)
        # 空を ぬく: 山の りんかく（左右の すそ → 頂上）
        hh, ww = a.shape[:2]
        outline = [(0, 106), (40, 100), (90, 86), (140, 62), (188, 30), (222, 8), (240, 5), (262, 4), (290, 9), (318, 30), (356, 54), (400, 76), (450, 94), (512, 104)]
        xs = np.arange(ww) / k
        top = np.interp(xs, [q[0] for q in outline], [q[1] for q in outline]) * k
        m = np.clip((np.arange(hh)[:, None] - top[None, :]) / 2.5, 0, 1)
        side = np.clip(np.minimum(xs, 512 - xs) / 60, 0, 1)
        m *= side[None, :] ** 1.2
        mask = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
        cx = int(W * 0.638)
        im.paste(cut, (cx - ww // 2 - 6, base - hh + 26), mask)
    p = Pen(im)
    far = ("#a9c3df", "#8fb8c4", "#7fb39c") if fuji else ("#a7cbe0", "#8cc0bd", "#7cb98c")
    if not fuji:
        ridge(p, W, H, base, 150, rgb(far[0]) + (255,), 2)
    ridge(p, W, H, base + 6, 46 if fuji else 92, rgb(far[1]) + (255,), 3)
    ridge(p, W, H, base + 16, 26 if fuji else 52, rgb(far[2]) + (255,), 9)
    # かすみ
    haze = Image.new("L", (W, H), 0)
    ImageDraw.Draw(haze).rectangle((0, base - 34, W, base + 6), fill=120)
    im.paste(Image.new("RGB", (W, H), rgb("#fdf3e6")), (0, 0), haze.filter(ImageFilter.GaussianBlur(20)))
    p = Pen(im)
    # 林の 列・家・桜
    for i in range(120):
        x = i / 120 * W + r.random() * 20
        tree(p, r, x, base + 34, 26 + r.random() * 16, DEEP if i % 3 else GREEN)
    p.d.rectangle((0, base + 30, W, base + 52), fill=rgb("#b7d98c") + (255,))
    walls = ["#fff4e0", "#f7e6cf", "#fdf0e4", "#eef1ea"]
    roofs = ["#5f7f9e", "#6f8aa0", "#b5705a", "#7a8c94"]
    for i in range(24):
        x = (i + 0.2 + r.random() * 0.6) / 24 * W
        house(p, r, x, base + 50 + r.random() * 8, 24 + r.random() * 12, walls[i % 4], roofs[(i * 3) % 4])
    for i in range(20):
        x = (i + r.random()) / 20 * W
        tree(p, r, x, base + 60 + r.random() * 6, 40 + r.random() * 20, SAKURA if i % 3 else GREEN)
    # 川（まん中 あたりで ひかる 帯）
    p.d.rectangle((0, base + 56, W, base + 70), fill=rgb("#8fd0ea") + (255,))
    for i in range(90):
        x = r.random() * W
        p.line([(x, base + 59 + r.random() * 8), (x + 26 + r.random() * 40, base + 59 + r.random() * 8)], (255, 255, 255, 120), 2)
    fields(p, r, W, H, base + 70)
    im = tint(im, noise(3, W, H, 90, True), 0.012)
    im = im.filter(ImageFilter.GaussianBlur(0.6))
    save(im, name, (2560, 320), 84, 100)


def view_coast():
    """新幹線の 右の 窓: 海・島・船・松の 浜。"""
    W, H = 4096, 512
    r = np.random.default_rng(15)
    im = grad(W, H, [(0, "#58b4f0"), (0.3, "#9fd8f7"), (0.5, "#e9f6fa"), (1, "#e9f6fa")])
    p = Pen(im)
    for x, y, s in [(240, 120, 44), (900, 70, 36), (1560, 130, 52), (2300, 80, 40), (2960, 132, 46), (3700, 74, 40)]:
        cloud(p, r, x, y, s)
    hor = int(H * 0.47)
    sea = grad(W, H - hor, [(0, "#4fa9dc"), (0.18, "#53bcdc"), (0.45, "#6fd3dc"), (0.72, "#a7e6dc"), (1, "#c9efe0")])
    im.paste(sea, (0, hor))
    p = Pen(im)
    p.d.line((0, hor, W, hor), fill=(255, 255, 255, 120), width=3)
    # 島（森と 岩）
    for x, w2, h2 in [(620, 210, 46), (1900, 150, 60), (2080, 96, 34), (3240, 260, 40)]:
        pts = [(x + math.cos(a) * w2, hor + 4 - max(0, math.sin(a)) ** 0.8 * h2 * (0.85 + 0.15 * math.sin(a * 9))) for a in np.linspace(math.pi, 0, 40)]
        p.poly(pts, rgb("#7fb59a") + (255,))
        p.poly([(a, b + h2 * 0.35 if b < hor else b) for a, b in pts], rgb("#69a588") + (255,))
        p.poly([(x - w2, hor + 3), (x + w2, hor + 3), (x + w2 * 0.93, hor + 10), (x - w2 * 0.95, hor + 10)], rgb("#e8d9bd") + (255,))
    # 波の きらめき
    for i in range(700):
        t = r.random() ** 0.7
        y = hor + 8 + t * (H * 0.36)
        x, ln = r.random() * W, 8 + t * 60 * r.random()
        p.line([(x, y), (x + ln, y)], (255, 255, 255, int(60 + 110 * r.random())), 1 + t * 3)
    # 船
    for x, y, s, c in [(1180, hor + 26, 34, "#ffffff"), (2640, hor + 44, 46, "#ffffff"), (3760, hor + 22, 26, "#f6b8a8")]:
        p.poly([(x - s, y - s * 0.24), (x + s * 1.15, y - s * 0.24), (x + s * 0.8, y + s * 0.14), (x - s * 0.85, y + s * 0.14)], rgb(c) + (255,))
        p.poly([(x - s * 0.7, y - s * 0.24), (x + s * 0.4, y - s * 0.24), (x + s * 0.3, y - s * 0.62), (x - s * 0.6, y - s * 0.62)], rgb("#e4eef4") + (255,))
        p.line([(x - s * 0.55, y - s * 0.42), (x + s * 0.22, y - s * 0.42)], rgb("#5f93b8") + (255,), s * 0.13)
        p.line([(x - s * 1.9, y + s * 0.24), (x + s * 1.1, y + s * 0.24)], (255, 255, 255, 190), s * 0.09)
    # 浜と 波うちぎわ
    shore = int(H * 0.79)
    wave = [(x, shore + 9 * math.sin(x / W * math.tau * 5) + 4 * math.sin(x / W * math.tau * 13)) for x in range(0, W + 16, 16)]
    p.d.polygon([(x, y - 15) for x, y in wave] + [(W, H), (0, H)], fill=(255, 255, 255, 235))
    p.d.polygon(wave + [(W, H), (0, H)], fill=rgb("#f0dcb4") + (255,))
    p.d.polygon([(x, y + 13) for x, y in wave] + [(W, H), (0, H)], fill=rgb("#f8e9c8") + (255,))
    for i in range(1200):
        x, y = r.random() * W, shore + 26 + r.random() * (H - shore)
        p.oval(x, y, 2, 1.4, rgb("#e3cb9c") + (160,))
    # 松（横に ひろがる 葉）
    for i in range(20):
        x, s = (i + 0.2 + r.random() * 0.6) / 20 * W, 74 + r.random() * 34
        y = H * 0.94 + r.random() * 20
        lean = (r.random() - 0.5) * s * 0.5
        p.line([(x, y), (x + lean * 0.4, y - s * 0.6), (x + lean, y - s * 1.1)], rgb("#8a6348") + (255,), s * 0.09)
        for dx, dy, k in [(0.0, 1.32, 0.62), (-0.42, 1.06, 0.5), (0.46, 0.98, 0.52), (-0.1, 0.8, 0.44)]:
            cx, cy = x + lean + dx * s, y - dy * s
            for c, o, kk in ((DEEP[0], 0.1, 1), (DEEP[1], 0, 0.92), (DEEP[2], -0.08, 0.6)):
                for j in range(-2, 3):
                    p.oval(cx + j * k * s * 0.3 * kk, cy + o * s + abs(j) * s * 0.025, k * s * 0.24 * kk + 2, k * s * 0.19 * kk + 1, rgb(c) + (255,))
    im = tint(im, noise(4, W, H, 100, True), 0.012).filter(ImageFilter.GaussianBlur(0.6))
    save(im, "shin-view-coast", (2560, 320), 84, 80)


def tunnel(night=False):
    """地下鉄の 窓の 外（横に つながる）。流れる 灯りと、ガラスに うっすら うつる 車内。"""
    W, H = 3072, 768
    if night:
        im = grad(W, H, [(0, "#232a52"), (0.45, "#33406f"), (0.75, "#2b3560"), (1, "#20284c")])
    else:
        im = grad(W, H, [(0, "#3b4a74"), (0.45, "#52668f"), (0.75, "#445782"), (1, "#34426a")])
    p = Pen(im)
    lift = 1 if night else 1.25
    line = lambda c: tuple(min(255, int(v * lift)) for v in rgb(c)) + (255,)
    # かべの 板・はしら・管
    for i in range(12):
        x = i / 12 * W
        p.poly([(x + 10, 120), (x + W / 12 - 10, 120), (x + W / 12 - 10, 560), (x + 10, 560)], (255, 255, 255, 9))
        p.poly([(x - 12, 60), (x + 12, 60), (x + 12, 640), (x - 12, 640)], line("#3a4877"))
        p.poly([(x - 12, 60), (x - 5, 60), (x - 5, 640), (x - 12, 640)], line("#53659a"))
    for y, t, c in [(150, 18, "#5a6ca0"), (182, 10, "#6f7fae"), (590, 24, "#4b5b8e"), (628, 12, "#6b7bab")]:
        p.d.rectangle((0, y, W, y + t), fill=line(c))
        p.d.rectangle((0, y, W, y + max(2, t // 5)), fill=line("#93a5d0"))
        p.d.rectangle((0, y + t, W, y + t + 7), fill=(20, 26, 58, 70))
    # 流れる 灯り（6つ。横に のびる）
    glow = Image.new("RGB", (W * 3, H), 0)
    g = ImageDraw.Draw(glow)
    for k in range(3):
        for i in range(6):
            x, y = (i + 0.5) / 6 * W + k * W, 285 if i % 2 else 260
            warm = i % 3 != 2
            for rx, ry, c in [(250, 92, "#4a3520" if warm else "#1f3b4c"), (170, 46, "#97683a" if warm else "#39708a"), (118, 20, "#ffd48c" if warm else "#a9e6f4"), (92, 10, "#fff6dc")]:
                g.rounded_rectangle((x - rx, y - ry, x + rx, y + ry), ry, fill=rgb(c))
    glow = glow.filter(ImageFilter.GaussianBlur(16)).crop((W, 0, W * 2, H))
    im = ImageChops.screen(im, glow)
    # ガラスに うつる 車内（天井の 灯りの 帯・荷だな・シートの 色）
    ref = Image.new("RGB", (W, H), 0)
    d = ImageDraw.Draw(ref)
    k = 1.0 if night else 0.6
    dim = lambda c, m: tuple(int(v * m * k) for v in rgb(c))
    d.rectangle((0, 34, W, 74), fill=dim("#fff0cf", 0.62))
    d.rectangle((0, 92, W, 100), fill=dim("#dfe8f4", 0.3))
    d.rectangle((0, 470, W, 720), fill=dim("#c4bcd8", 0.12))
    ref = ref.filter(ImageFilter.GaussianBlur(12))
    im = ImageChops.screen(im, ref)
    save(im, "train-tunnel-night" if night else "train-tunnel", (1024, 256), 84, 40)


def window(kind):
    """3階の 部屋の 窓から 見た 町（川・橋・家・山）。昼・夜・雨。"""
    src = Image.open(os.path.join(IMG, "ui", "bg-area-request.webp")).convert("RGB")
    W, H = 1536, 1056
    crop = src.crop((0, 18, 404, 228)).resize((W, int(210 * W / 404)), Image.LANCZOS)
    crop = crop.filter(ImageFilter.UnsharpMask(3, 90, 2))
    im = grad(W, H, [(0, "#6cc3f5"), (0.3, "#b9e4f8"), (1, "#d6eff8")])
    p = Pen(im, False)
    r = np.random.default_rng(3)
    for x, y, s in [(330, 150, 74), (1180, 120, 88), (800, 70, 40)]:
        cloud(p, r, x, y, s)
    top = H - crop.height
    m = np.clip(np.arange(crop.height) / 70, 0, 1)
    mask = Image.fromarray((np.repeat(m[:, None], W, 1) * 255).astype(np.uint8))
    im.paste(crop, (0, top), mask)
    if kind == "night":
        a = np.asarray(im, np.float32) / 255
        lum = a.mean(-1, keepdims=True)
        navy = np.array([0.36, 0.42, 0.68])
        b = (a * 0.62 + lum * 0.38) * navy + np.array([0.02, 0.03, 0.07])
        im = Image.fromarray((np.clip(b, 0, 1) * 255).astype(np.uint8))
        sky = grad(W, H, [(0, "#1f2b62"), (0.35, "#3d4a8c"), (0.5, "#6d6aa8"), (1, "#6d6aa8")])
        # 空の 所（上の 明るい 青）を 夜の 空に
        y = np.arange(H)[:, None]
        sm = np.clip((a[..., 2] - 0.72) * 6, 0, 1) * np.clip((top + 150 - y) / 90, 0, 1)
        im.paste(sky, (0, 0), Image.fromarray((sm * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)))
        p = Pen(im, False)
        for _ in range(70):
            x, yy, q = r.random() * W, r.random() * H * 0.3, 1.2 + r.random() * 2.2
            p.oval(x, yy, q, q, (255, 250, 225, 230))
        p.oval(1240, 150, 62, 62, rgb("#fff3cf") + (255,))
        p.oval(1262, 138, 52, 52, mix("#1f2b62", "#3d4a8c", 0.35) + (255,))
        lit = Image.new("RGB", (W, H), 0)
        g = ImageDraw.Draw(lit)
        sx = W / 404
        # 家の 窓の 場所（元の 絵の px）
        boxes = [(146, 135, 158, 153), (190, 140, 203, 157), (207, 140, 219, 157), (224, 139, 235, 155), (238, 138, 248, 154), (278, 146, 288, 160), (300, 146, 312, 160), (318, 146, 330, 160), (196, 182, 250, 208), (290, 178, 330, 196), (46, 165, 62, 184), (68, 166, 82, 184), (56, 206, 82, 228)]
        for x0, y0, x1, y1 in boxes:
            g.rounded_rectangle((x0 * sx, (y0 - 18) * sx + top, x1 * sx, (y1 - 18) * sx + top), 5, fill=rgb("#ffcf7a"))
        for x0 in range(82, 126, 8):
            for y0 in (84, 92, 100):
                if (x0 + y0) % 3:
                    g.rectangle((x0 * sx, (y0 - 18) * sx + top, (x0 + 5) * sx, (y0 - 14.5) * sx + top), fill=rgb("#e9b765"))
        for x, yy in [(393, 205), (100, 218), (352, 122), (300, 108), (376, 104), (404, 98), (24, 104), (180, 92)]:
            g.ellipse((x * sx - 13, (yy - 18) * sx + top - 13, x * sx + 13, (yy - 18) * sx + top + 13), fill=rgb("#ffe0a0"))
                # 明かりの 中にも、元の 絵の わくや 棚の かげを 残す
        day = np.asarray(crop.resize((W, crop.height)).convert("L"), np.float32) / 255
        warm = np.asarray(lit, np.float32)
        on = warm.max(-1) > 0
        shade = np.ones((H, W), np.float32)
        shade[top:] = np.clip(0.62 + day * 0.55, 0.7, 1.05)
        px = np.asarray(im, np.float32).copy()
        px[on] = np.clip(warm * shade[..., None], 0, 255)[on]
        im = Image.fromarray(px.astype(np.uint8))
        im = ImageChops.screen(im, ImageEnhance.Brightness(lit.filter(ImageFilter.GaussianBlur(30))).enhance(0.6))
    if kind == "rain":
        g = im.convert("L").convert("RGB")
        im = Image.blend(im, g, 0.42)
        a = np.asarray(im, np.float32) * np.array([0.82, 0.88, 0.94]) + np.array([14, 18, 24])
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        sky = grad(W, H, [(0, "#9fb2c6"), (0.45, "#d3dee7"), (1, "#d3dee7")])
        m = np.clip((top + 260 - np.arange(H)) / 260, 0, 1) ** 0.8 * 0.92
        im.paste(sky, (0, 0), Image.fromarray((np.repeat(m[:, None], W, 1) * 255).astype(np.uint8)))
        sharp = im
        im = im.filter(ImageFilter.GaussianBlur(5))
        # ガラスの 水の つぶ（むこうが さかさに うつる ので、中は 明るく ふちは 暗い）と 流れた すじ
        p = Pen(im, False)
        for _ in range(16):
            x, y0, ln = r.random() * W, r.random() * H * 0.6, 160 + r.random() * 380
            pts = [(x + math.sin(k * 0.9) * 5, y0 + ln * k / 9) for k in range(10)]
            p.line(pts, (255, 255, 255, 66), 9)
            p.line([(a + 3, b) for a, b in pts], (120, 145, 170, 50), 3)
            q = 11
            p.oval(pts[-1][0], pts[-1][1], q, q * 1.35, (232, 242, 250, 210))
        for _ in range(230):
            x, y0, q = r.random() * W, r.random() * H, 3 + r.random() ** 3 * 13
            p.oval(x, y0 + q * 0.2, q, q * 1.15, (104, 130, 156, 120))
            p.oval(x, y0, q * 0.9, q * 1.02, (226, 238, 247, 205))
            p.oval(x - q * 0.3, y0 - q * 0.35, q * 0.28, q * 0.28, (255, 255, 255, 240))
        im = Image.blend(im, sharp, 0.12)
    save(im, "home-window-" + kind, (1024, 704), 82, 60)


def ground():
    """真上から 見た 近所の 地面（72m 四方。x=13 と z=12 に 道）。家・木・車は 3D で 置く。"""
    M, N = 72, 3072
    k = N / M
    r = np.random.default_rng(8)
    base = Image.new("RGB", (N, N), rgb("#b9d793"))
    base = tint(base, noise(1, N, N, 260), 0.05)
    base = tint(base, noise(2, N, N, 60), 0.035)
    base = tint(base, noise(6, N, N, 12), 0.045)
    p = Pen(base, False)
    X = lambda x: (x + M / 2) * k
    rect = lambda x0, z0, x1, z1, c, rad=0: p.d.rounded_rectangle((X(x0), X(z0), X(x1), X(z1)), rad * k, fill=rgb(c) + (255,) if isinstance(c, str) else c)

    def hedge(x0, z0, x1, z1):
        n = int(math.hypot(x1 - x0, z1 - z0) / 0.34)
        for c, o, q in (("#7d9c74", 0.16, 0.4), ("#74ab62", 0, 0.38), ("#97c878", -0.09, 0.24)):
            for i in range(n + 1):
                t = i / max(1, n)
                p.oval(X(x0 + (x1 - x0) * t + o * 0.8 + (r.random() - 0.5) * 0.1), X(z0 + (z1 - z0) * t + o), q * k * (0.85 + r.random() * 0.3), q * k * 0.9, rgb(c) + (255,))

    def garden(x0, z0, x1, z1, kind):
        """1けん 分の 庭。"""
        w, d = x1 - x0, z1 - z0
        rect(x0, z0, x1, z1, ["#c5df9c", "#b3d48c", "#cfe3a8", "#bfdc94"][kind % 4], 0.3)
        if kind % 3 == 0:
            # 駐車場（コンクリートに 白い 線）
            rect(x0 + 0.5, z1 - d * 0.55, x0 + w * 0.5, z1, "#dcd6ca")
            for i in range(3):
                x = x0 + 0.7 + i * (w * 0.5 - 0.9) / 2
                rect(x, z1 - d * 0.5, x + 0.1, z1 - 0.2, "#fbfaf4")
        elif kind % 3 == 1:
            # 小さい 畑
            for i in range(int(w * 0.5 / 0.75)):
                x = x0 + 0.7 + i * 0.75
                rect(x, z0 + 0.8, x + 0.46, z0 + d * 0.55, "#cbab84", 0.18)
                for j in range(int(d * 0.5 / 0.42)):
                    p.oval(X(x + 0.23), X(z0 + 1.05 + j * 0.42), 0.17 * k, 0.15 * k, rgb("#6fae58" if (i * 5 + j * 3) % 11 else "#f6a07c") + (255,))
        else:
            rect(x0 + w * 0.55, z0 + 0.6, x1 - 0.6, z0 + d * 0.45, "#e9d3b0", 0.2)
            for i in range(4):
                p.d.line((X(x0 + w * 0.55), X(z0 + 0.6 + i * d * 0.11), X(x1 - 0.6), X(z0 + 0.6 + i * d * 0.11)), fill=rgb("#cfb084") + (255,), width=3)
        # 飛び石
        for i in range(int(d / 0.8)):
            p.oval(X(x0 + w * 0.7 + math.sin(i * 0.9) * 0.35), X(z0 + d * 0.5 + i * 0.52), 0.27 * k, 0.21 * k, rgb("#b9b3a6") + (255,))
            p.oval(X(x0 + w * 0.7 + math.sin(i * 0.9) * 0.35), X(z0 + d * 0.5 + i * 0.52) - 3, 0.25 * k, 0.18 * k, rgb("#e6e0d3") + (255,))
        # 花だん
        cs = ["#f7a9bd", "#ffd873", "#fff6f0", "#f28f7d", "#c9b1ea"]
        for i in range(26):
            p.oval(X(x0 + 0.7 + r.random() * w * 0.35), X(z0 + 0.35 + r.random() * 0.7), 0.1 * k, 0.1 * k, rgb(cs[i % 5]) + (255,))
        hedge(x0, z0, x0, z1)
        hedge(x0, z0, x1, z0)

    # 区画（道の 間に、少しずつ ちがう 大きさの 庭）
    n = 0
    for z0, z1 in [(-35, -27), (-26, -18), (-17, -9.5), (-8.5, -1), (0, 8), (16.2, 24), (25, 35)]:
        x = -35.5
        while x < 35:
            w = 7 + r.random() * 3
            x1 = min(x + w, 35.6)
            if x < 9.2 < x1 or 9.2 <= x < 17:
                x1 = 9.2 if x < 9 else x1
            if x1 - x > 3 and not (9.2 < (x + x1) / 2 < 17):
                garden(x, z0, x1 - 0.7, z1, n)
            n += 1
            x = 16.9 if x1 >= 9.2 and x < 16 else x1
    # 自分の アパートの 前（砂利と 芝の 広場）
    rect(-5, -6, 8.6, 7.6, "#e6dcc8", 1.2)
    rect(-4.4, -5.4, 8.0, 7.0, "#efe6d3", 1)
    for i in range(2600):
        x, z = -4.6 + r.random() * 12.8, -5.6 + r.random() * 12.8
        p.oval(X(x), X(z), 2.4 + r.random() * 2, 2 + r.random() * 2, rgb("#e4d9c4" if i % 2 else "#f7f0e1") + (255,))
    # 道と 歩道（歩道は 石だたみ）
    for along in ("z", "x"):
        c = 13 if along == "z" else 12
        a = lambda u0, v0, u1, v1, col, rad=0: rect(u0, v0, u1, v1, col, rad) if along == "z" else rect(v0, u0, v1, u1, col, rad)
        a(c - 3.3, -36, c + 3.3, 36, "#e9dfcc")
        for i in range(int(M / 0.62)):
            v = -36 + i * 0.62
            a(c - 3.3, v, c + 3.3, v + 0.045, "#d2c6b0")
        for s in (-1, 1):
            a(c + s * 2.86 - 0.02, -36, c + s * 2.86 + 0.02, 36, "#d2c6b0")
            a(c + s * 2.38 - 0.09, -36, c + s * 2.38 + 0.09, 36, "#faf6ea")
    for along in ("z", "x"):
        c = 13 if along == "z" else 12
        a = lambda u0, v0, u1, v1, col, rad=0: rect(u0, v0, u1, v1, col, rad) if along == "z" else rect(v0, u0, v1, u1, col, rad)
        a(c - 2.3, -36, c + 2.3, 36, "#b3b4b9")
        a(c - 2.3, -36, c - 2.1, 36, "#a6a7af")
        for i in range(-14, 15):
            v = i * 3
            if abs(v - (12 if along == "z" else 13)) > 4:
                a(c - 0.09, v - 0.8, c + 0.09, v + 0.8, "#fdfbf3")
        for s in (-1, 1):
            a(c + s * 1.98 - 0.05, -36, c + s * 1.98 + 0.05, 36, "#f1efe8")
    rect(10.7, 9.7, 15.3, 14.3, "#b3b4b9")
    for i in range(6):
        x = 11.0 + i * 0.76
        rect(x, 6.8, x + 0.44, 9.0, "#fdfbf3")
        rect(6.9, 9.98 + i * 0.7, 9.1, 10.4 + i * 0.7, "#fdfbf3")
    # 道の 粒・補修の あと・マンホール
    mask = Image.new("L", (N, N), 0)
    md = ImageDraw.Draw(mask)
    md.rectangle((X(10.7), 0, X(15.3), N), fill=255)
    md.rectangle((0, X(9.7), N, X(14.3)), fill=255)
    rough = tint(tint(base, noise(21, N, N, 5), 0.07), noise(22, N, N, 130), 0.05)
    base.paste(rough, (0, 0), mask)
    p = Pen(base, False)
    for x, z in [(12, -10), (14.2, 3.4), (-9, 12.8), (3.4, 11.2), (14, 22), (24, 12.9)]:
        p.oval(X(x), X(z), 0.4 * k, 0.4 * k, rgb("#8f929c") + (255,))
        p.oval(X(x), X(z), 0.33 * k, 0.33 * k, rgb("#a5a8b1") + (255,))
        for i in range(-2, 3):
            p.d.line((X(x - 0.24), X(z + i * 0.1), X(x + 0.24), X(z + i * 0.1)), fill=rgb("#8f929c") + (255,), width=2)
    # 芝の 上の 小さい 花と 草の かげ
    for i in range(1500):
        x, z = -36 + r.random() * 72, -36 + r.random() * 72
        if abs(x - 13) < 3.6 or abs(z - 12) < 3.6 or (-5.2 < x < 8.8 and -6.2 < z < 7.8):
            continue
        c = ["#ffffff", "#ffe48a", "#9cc777", "#8fbd6c", "#d7eab0"][i % 5]
        p.oval(X(x), X(z), 0.055 * k, 0.05 * k, rgb(c) + (255,))
    save(base.filter(ImageFilter.GaussianBlur(0.7)), "town-ground", (1536, 1536), 78, 120)


def deck():
    """新幹線の 開いた ドアの 中（デッキ）。"""
    W, H = 768, 1536
    im = grad(W, H, [(0, "#fffdf4"), (0.12, "#fbf0da"), (0.75, "#f4e4c8"), (1, "#eddab9")])
    p = Pen(im, False)
    P = lambda *a: p.poly(list(a[:-1]), rgb(a[-1]) + (255,))
    # 天井の 灯り・おくの かべ・床
    P((0, 0), (W, 0), (570, 190), (198, 190), "#fffdf6")
    P((250, 40), (520, 40), (470, 150), (300, 150), "#ffffff")
    P((0, H), (W, H), (570, 1210), (198, 1210), "#b8a79a")
    P((0, H), (90, H), (246, 1210), (198, 1210), "#cbbcae")
    P((198, 190), (570, 190), (570, 1210), (198, 1210), "#fff6e2")
    P((0, 0), (198, 190), (198, 1210), (0, H), "#ecd8b6")
    P((W, 0), (570, 190), (570, 1210), (W, H), "#f6e6cb")
    # かべの こしの 木の 板
    P((0, 1100), (198, 900), (198, 1210), (0, H), "#cda06e")
    P((W, 1100), (570, 900), (570, 1210), (W, H), "#d9ae7c")
    # おくの 客室の 戸（窓から 席が 見える）
    p.d.rounded_rectangle((262, 300, 506, 1206), 16, fill=rgb("#c49a6a") + (255,))
    p.d.rounded_rectangle((276, 314, 492, 1206), 12, fill=rgb("#e9f1f4") + (255,))
    p.d.rounded_rectangle((306, 372, 462, 860), 26, fill=rgb("#9ccbe4") + (255,))
    p.d.rounded_rectangle((306, 372, 462, 560), 26, fill=rgb("#fff3d2") + (255,))
    for i, x in enumerate((318, 392)):
        p.d.rounded_rectangle((x, 640, x + 58, 858), 14, fill=rgb("#5b83c4") + (255,))
        p.d.rounded_rectangle((x + 9, 652, x + 49, 712), 8, fill=rgb("#fbfaf5") + (255,))
    P((330, 372), (372, 372), (322, 760), (306, 760), "#e6f4fa")
    p.d.rounded_rectangle((290, 900, 306, 1040), 8, fill=rgb("#aab4bd") + (255,))
    p.d.rectangle((276, 1150, 492, 1206), fill=rgb("#c3ccd3") + (255,))
    # 手すりと 小さい 荷物の たな・ごみ箱の 口
    for x, y0, y1, w in [(96, 420, 1190, 26), (676, 420, 1190, 26)]:
        p.d.rounded_rectangle((x, y0, x + w, y1), 13, fill=rgb("#b7c1c9") + (255,))
        p.d.rounded_rectangle((x + 5, y0 + 6, x + 11, y1 - 6), 4, fill=rgb("#f2f6f8") + (255,))
    im = tint(im, noise(9, W, H, 200), 0.02)
    # やわらかい 光
    glow = Image.new("RGB", (W, H), 0)
    ImageDraw.Draw(glow).ellipse((120, -160, 648, 420), fill=(70, 62, 40))
    im = ImageChops.screen(im, glow.filter(ImageFilter.GaussianBlur(90)))
    save(im, "shin-deck", (256, 512), 84, 20)


def noriba():
    """改札の 中から 見上げた、ホームへ 上る 明るい 階段（空と 白い 列車が 少し 見える）。"""
    W, H = 1536, 1296
    im = grad(W, H, [(0, "#7cc6f4"), (0.3, "#c9eaf9"), (0.5, "#fdf6e6"), (1, "#fdf6e6")])
    r = np.random.default_rng(2)
    p = Pen(im, False)
    P = lambda pts, c: p.poly(pts, rgb(c) + (255,))
    cloud(p, r, 640, 250, 62)
    cloud(p, r, 960, 190, 46)
    # 列車（白い 車体と 青い 線）と ホームの 屋根
    P([(430, 330), (900, 372), (900, 600), (430, 600)], "#fdfdfc")
    P([(430, 500), (900, 512), (900, 536), (430, 530)], "#2d62b0")
    for i in range(6):
        x = 460 + i * 72
        P([(x, 400 + i * 4), (x + 44, 404 + i * 4), (x + 44, 456 + i * 3), (x, 454 + i * 3)], "#5a7fa3")
    P([(350, 0), (1186, 0), (1080, 250), (456, 250)], "#f3e2c6")
    for i in range(9):
        x = 372 + i * 102
        P([(x, 0), (x + 16, 0), (468 + i * 76 + 10, 250), (468 + i * 76, 250)], "#dfc49b")
    P([(456, 236), (1080, 236), (1080, 262), (456, 262)], "#ffffff")
    for x in (500, 1010):
        P([(x, 262), (x + 26, 262), (x + 26, 600), (x, 600)], "#fbfaf6")
        P([(x + 18, 262), (x + 26, 262), (x + 26, 600), (x + 18, 600)], "#d9e0e6")
    # 左右の かべ（あたたかい 白の 石）と こしの 木
    P([(0, 0), (350, 0), (456, 262), (456, 596), (0, H)], "#f8efdf")
    P([(W, 0), (1186, 0), (1080, 262), (1080, 596), (W, H)], "#fffaf0")
    for t in (0.33, 0.66):
        p.line([(0, H * t * 0.86), (456, 262 + 334 * t)], rgb("#e2d4bc") + (255,), 4)
        p.line([(W, H * t * 0.86), (1080, 262 + 334 * t)], rgb("#ebdfca") + (255,), 4)
    # 階段（下ほど 高く・広い。ふちに 黄色の すべり止め）
    n = 13
    y, h0 = 596.0, 24.0
    for i in range(n):
        tread, rise = h0 * 0.62, h0
        t0, t1 = (y - 596) / (H - 596), (y + tread + rise - 596) / (H - 596)
        x0, x1 = 456 * (1 - t0) - 10, 456 * (1 - t1) - 10
        P([(x0, y), (W - x0, y), (W - x1, y + tread), (x1, y + tread)], "#fff9ec" if i % 2 else "#f9f0df")
        P([(x1, y + tread), (W - x1, y + tread), (W - x1, y + tread + rise), (x1, y + tread + rise)], "#dccfba" if i % 2 else "#e5d9c5")
        P([(x1, y + tread), (W - x1, y + tread), (W - x1, y + tread + rise * 0.2), (x1, y + tread + rise * 0.2)], "#f4c95e")
        y += tread + rise
        h0 *= 1.125
    P([(0, y), (W, y), (W, H), (0, H)], "#f3eadb")
    # 手すり（左右と まん中）
    for a, b in [((444, 470), (-30, 830)), ((1092, 470), (W + 30, 830))]:
        p.line([a, b], rgb("#a9b5bf") + (255,), 22)
        p.line([(a[0], a[1] - 5), (b[0], b[1] - 5)], rgb("#f4f8fa") + (255,), 6)
    p.line([(768, 500), (768, 1190)], rgb("#a9b5bf") + (255,), 24)
    p.line([(762, 500), (762, 1190)], rgb("#f4f8fa") + (255,), 7)
    # 上から さす 光
    glow = Image.new("RGB", (W, H), 0)
    ImageDraw.Draw(glow).polygon([(430, 200), (1100, 200), (1350, 1200), (200, 1200)], fill=(48, 42, 24))
    im = ImageChops.screen(im, glow.filter(ImageFilter.GaussianBlur(80)))
    im = tint(im, noise(9, W, H, 160), 0.02)
    save(im, "shin-noriba", (768, 648), 84, 40)


def mirror():
    """鏡に うつる 明るい 部屋（ぼんやり）。"""
    W, H = 512, 1024
    im = grad(W, H, [(0, "#fdf4e2"), (0.55, "#f6e4c6"), (0.66, "#e6bd84"), (1, "#d9a765")])
    p = Pen(im, False)
    P = lambda pts, c: p.poly(pts, rgb(c) + (255,))
    P([(0, 560), (0, 0), (150, 80), (150, 600)], "#e9d6b8")
    P([(210, 120), (440, 120), (440, 420), (210, 420)], "#ffffff")
    P([(224, 134), (318, 134), (318, 406), (224, 406)], "#aee0f7")
    P([(332, 134), (426, 134), (426, 406), (332, 406)], "#c4eafa")
    P([(224, 330), (426, 330), (426, 406), (224, 406)], "#b5dba0")
    P([(176, 100), (222, 100), (212, 452), (170, 452)], "#8fb07a")
    P([(430, 100), (476, 100), (482, 452), (440, 452)], "#8fb07a")
    P([(150, 640), (410, 620), (512, 760), (512, 900), (120, 900)], "#f7efe0")
    P([(150, 700), (400, 690), (470, 860), (110, 870)], "#a9c08c")
    im = im.filter(ImageFilter.GaussianBlur(13))
    sh = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(sh)
    d.polygon([(0, 420), (0, 250), (420, -60), (560, -60)], fill=120)
    d.polygon([(0, 520), (0, 470), (600, 20), (600, 60)], fill=90)
    im.paste(Image.new("RGB", (W, H), (255, 255, 255)), (0, 0), sh.filter(ImageFilter.GaussianBlur(3)))
    save(im, "home-mirror", (256, 512), 84, 12)


ALL = {
    "shin-view-sato": view_sato,
    "shin-view-fuji": lambda: view_sato("shin-view-fuji", True),
    "shin-view-coast": view_coast,
    "train-tunnel": tunnel,
    "train-tunnel-night": lambda: tunnel(True),
    "home-window-day": lambda: window("day"),
    "home-window-night": lambda: window("night"),
    "home-window-rain": lambda: window("rain"),
    "town-ground": ground,
    "shin-deck": deck,
    "shin-noriba": noriba,
    "home-mirror": mirror,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        ALL[name]()
