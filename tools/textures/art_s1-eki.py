"""
駅の 場面に はる 絵の 仮の 物を 作る（画像生成の 絵が できるまで これで 動く。同じ 名前で 上書きすれば 替わる）。

使い方:  python3 tools/textures/art_s1-eki.py [名前 …]
出力: public/img/tex/art/<名前>.webp
3倍の 大きさで 描いて 縮める。もう ある 絵本風の 絵（public/img の 中）の 切りぬきも 使う。
"""

import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
IMG = os.path.join(ROOT, "public", "img")
OUT = os.path.join(IMG, "tex", "art")
S = 3
INK = "#7a5a48"


def rgb(c):
    c = c.lstrip("#")
    return tuple(int(c[i : i + 2], 16) for i in (0, 2, 4))


def mix(a, b, k):
    a, b = rgb(a), rgb(b)
    return "#%02x%02x%02x" % tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))


class Art:
    """絵の 紙。座標は できあがりの 大きさ（px）。"""

    def __init__(self, w, h, top="#ffffff", bottom=None):
        self.w, self.h = w, h
        self.im = Image.new("RGB", (w * S, h * S), top)
        self.d = ImageDraw.Draw(self.im)
        self.rnd = np.random.default_rng(w * 7 + h)
        if bottom:
            self.grad(0, 0, w, h, [top, bottom])

    def _p(self, pts):
        return [(x * S, y * S) for x, y in pts]

    def grad(self, x0, y0, x1, y1, stops, side=False, clip=None):
        """四角の 中の 色の うつりかわり。clip に 形（点の ならび）を 渡すと その中だけ。"""
        w, h = max(1, round((x1 - x0) * S)), max(1, round((y1 - y0) * S))
        t = np.linspace(0, 1, w if side else h)
        cs = np.array([rgb(c) for c in stops], float)
        xs = np.linspace(0, 1, len(stops))
        line = np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)
        a = np.broadcast_to(line[None] if side else line[:, None], (h, w, 3)).astype(np.uint8)
        mask = None
        if clip:
            mask = Image.new("L", (w, h), 0)
            ImageDraw.Draw(mask).polygon(
                [((x - x0) * S, (y - y0) * S) for x, y in clip], fill=255
            )
        self.im.paste(Image.fromarray(a), (round(x0 * S), round(y0 * S)), mask)

    def poly(self, pts, c, ink=None, lw=1.0):
        self.d.polygon(self._p(pts), fill=c)
        if ink:
            self.line([*pts, pts[0]], ink, lw)

    def line(self, pts, c, lw=1.0):
        self.d.line(self._p(pts), fill=c, width=max(1, round(lw * S)), joint="curve")

    def box(self, x0, y0, x1, y1, c, r=0.0, ink=None, lw=1.0):
        self.d.rounded_rectangle(
            [x0 * S, y0 * S, x1 * S, y1 * S],
            r * S,
            fill=c,
            outline=ink,
            width=round(lw * S) if ink else 0,
        )

    def ell(self, cx, cy, rx, ry, c, ink=None, lw=1.0):
        self.d.ellipse(
            [(cx - rx) * S, (cy - ry) * S, (cx + rx) * S, (cy + ry) * S],
            fill=c,
            outline=ink,
            width=round(lw * S) if ink else 0,
        )

    def layer(self, draw, blur=0.0, alpha=1.0, mode="over"):
        """別の 紙に 白で 描いて、ぼかして 重ねる。draw(Art) は 色つきで 描く。mode: over・add。"""
        a = Art.__new__(Art)
        a.w, a.h, a.rnd = self.w, self.h, self.rnd
        a.im = Image.new("RGBA", self.im.size, (0, 0, 0, 0))
        a.d = ImageDraw.Draw(a.im)
        draw(a)
        im = a.im.filter(ImageFilter.GaussianBlur(blur * S)) if blur else a.im
        arr = np.asarray(im, float)
        al = arr[..., 3:] / 255
        # ぼかすと 黒が まざるので、こさで 割って もとの 色に もどす
        col = np.where(al > 0.004, arr[..., :3] / (np.maximum(al, 0.004) if blur else 1), 0)
        col = np.clip(col, 0, 255)
        base = np.asarray(self.im, float)
        k = al * alpha
        out = 255 - (255 - base) * (1 - col / 255 * k) if mode == "add" else base * (1 - k) + col * k
        self.im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
        self.d = ImageDraw.Draw(self.im)

    def tree(self, cx, cy, r, cols, seed=1, n=26, ink=None):
        """まるい 葉の かたまり（こい 色から うすい 色へ 重ねる）。"""
        g = np.random.default_rng(seed)
        for k, c in enumerate(cols):
            f = 1 - k * 0.2
            for i in range(n):
                a, d = g.random() * 6.283, g.random() ** 0.5 * r * 0.72 * f
                q = r * (0.3 + g.random() * 0.16) * (1 - k * 0.14)
                x, y = cx + np.cos(a) * d, cy + np.sin(a) * d * 0.8 - k * r * 0.13
                self.ell(x, y, q, q * 0.92, c)

    def hills(self, y, amp, c, seed, n=3.0, base=None):
        g = np.random.default_rng(seed)
        ph = g.random(5) * 6.283
        xs = np.linspace(0, self.w, 120)
        ys = y - amp * sum(
            np.sin(xs / self.w * 6.283 * n * (0.4 + 0.45 * k) + ph[k]) / (k + 1.4) for k in range(4)
        )
        self.poly([(0, base or self.h), *zip(xs, ys), (self.w, base or self.h)], c)

    def cloud(self, cx, cy, r, c="#ffffff", seed=3):
        g = np.random.default_rng(seed)
        for i in range(9):
            t = i / 8 * 2 - 1
            q = r * (0.42 + 0.4 * (1 - t * t)) * (0.85 + 0.3 * g.random())
            self.ell(cx + t * r * 1.5, cy - q * 0.45, q, q * 0.72, c)
        self.box(cx - r * 1.75, cy - r * 0.16, cx + r * 1.75, cy + r * 0.24, c, r * 0.2)

    def finish(self, grain=2.2, wash=0.035):
        """縮めて、水彩の むらと 紙の ざらざらを うすく のせる。"""
        im = self.im.resize((self.w, self.h), Image.LANCZOS)
        a = np.asarray(im, float)
        g = np.random.default_rng(11)
        low = Image.fromarray((g.random((7, 9)) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)
        a = a * (1 + (np.asarray(low, float)[..., None] / 255 - 0.5) * 2 * wash)
        a = a + g.normal(0, grain, a.shape[:2])[..., None]
        return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def crop(path, box, size):
    im = Image.open(os.path.join(IMG, path)).convert("RGB")
    w, h = im.size
    return im.crop([round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)]).resize(
        size, Image.LANCZOS
    )


class View:
    """おく行きの ある 部屋を 描く ための 計算（x 右・y 上・z おく。m）。"""

    def __init__(self, cx, cy, f, eye=1.5):
        self.cx, self.cy, self.f, self.eye = cx, cy, f, eye

    def __call__(self, x, y, z):
        return self.cx + self.f * x / z, self.cy - self.f * (y - self.eye) / z


# ---------- 電車の 窓（外から 見た 中） ----------


def train_window():
    a = Art(800, 320, "#fff0cd", "#ffe2ad")
    # 反対がわの かべと 窓（夜の トンネルでも 朝の ホームでも 合う 色）
    a.box(0, 0, 800, 46, "#fff9e6")
    for x in range(-60, 860, 230):
        a.layer(lambda b, x=x: b.box(x, 14, x + 170, 34, "#ffffff", 8), 9, 1, "add")
        a.box(x, 17, x + 170, 31, "#ffffff", 7)
    a.box(0, 46, 800, 52, "#e2c391")
    for x in (28, 412):
        a.box(x, 74, x + 360, 226, "#d8b583", 20)
        a.grad(x + 10, 84, x + 350, 216, ["#a9d8e6", "#d8efe6", "#f6f3d8"])
        # 窓の 向こうの まち（やわらかい 色）
        for i in range(9):
            w = 26 + (i * 17) % 22
            q = 28 + (i * 37) % 50
            px = x + 14 + i * 37
            a.box(px, 216 - q, px + w, 216, ["#b9cfd8", "#d9c9bd", "#c5d8c8"][i % 3], 3)
        a.box(x + 173, 80, x + 183, 220, "#d8b583")
        a.poly([(x + 60, 84), (x + 110, 84), (x + 50, 216), (x + 10, 216)], "#d6eff2")
        a.box(x, 74, x + 360, 226, None, 20, "#b98f5f", 2.4)
    # あみ棚と 荷物
    a.box(0, 60, 800, 65, "#c9ab7f")
    for x, c in ((120, "#6fa9b8"), (690, "#e08d6b")):
        a.box(x, 38, x + 58, 60, c, 8, INK, 1.6)
        a.line([(x + 18, 38), (x + 22, 30), (x + 36, 30), (x + 40, 38)], INK, 1.8)
    # 座席の 背（やわらかい みどり）と 仕切り
    a.box(-10, 236, 810, 340, "#54a08e", 16)
    for x in range(-14, 800, 91):
        a.box(x + 5, 232, x + 88, 340, "#6bb7a3", 18, "#4b917f", 2)
        a.box(x + 14, 240, x + 80, 262, "#8accb9", 10)
    for x in (6, 394, 786):
        a.box(x - 5, 58, x + 5, 330, "#f4ead6", 5, "#c9ab7f", 1.6)
    # つり革
    a.box(0, 70, 800, 76, "#f7efdd", 3, "#c9ab7f", 1.2)
    for x in range(34, 800, 73):
        a.box(x - 3, 74, x + 3, 104, "#efe0c0")
        a.ell(x, 116, 14, 14, None, "#8f6b45", 7)
        a.ell(x, 116, 13, 13, None, "#fff7e4", 4.4)
    # 上から あたたかい 光
    a.layer(lambda b: b.box(-20, -40, 820, 60, "#ffe7a8"), 42, 0.6, "add")
    # ガラスの ななめの 光
    def shine(b):
        for x, w in ((150, 70), (250, 22), (560, 90), (680, 20)):
            b.poly([(x + 150, 0), (x + 150 + w, 0), (x + w, 320), (x, 320)], "#ffffff")

    a.layer(shine, 1, 0.2)
    return a.finish(1.6, 0.02)


# ---------- 地下の 通路 ----------


def passage_view():
    W, H = 640, 480
    a = Art(W, H, "#fff8e8")
    v = View(320, 236, 330, 1.55)
    L, R, T, far, near = -3, 3, 3.1, 26, 1.4
    q = lambda x0, y0, z0, x1, y1, z1: None  # noqa: E731,F841
    wall = lambda s: [v(s, 0, near), v(s, T, near), v(s, T, far), v(s, 0, far)]  # noqa: E731
    a.poly([v(L, T, near), v(R, T, near), v(R, T, far), v(L, T, far)], "#fdf6e6")
    a.poly([v(L, 0, near), v(R, 0, near), v(R, 0, far), v(L, 0, far)], "#ead9c1")
    a.grad(0, 0, 320, H, ["#e9dfcd", "#fffaf0"], True, wall(L))
    a.grad(320, 0, W, H, ["#fffaf0", "#e9dfcd"], True, wall(R))
    # 床の 石と、まん中の 点字ブロック
    z = near
    while z < far:
        a.line([v(L, 0, z), v(R, 0, z)], "#dbc6aa", max(0.4, 2.6 / z))
        z += 0.9
    for x in np.arange(L, R + 0.1, 1):
        a.line([v(x, 0, near), v(x, 0, far)], "#dbc6aa", 0.8)
    a.poly([v(-0.2, 0, near), v(0.2, 0, near), v(0.2, 0, far), v(-0.2, 0, far)], "#ffd24a")
    # かべの タイルの 目地
    for s in (L, R):
        for y in np.arange(0.35, T, 0.35):
            a.line([v(s, y, near), v(s, y, far)], "#dfd3bd", 0.7)
        z = near
        while z < far:
            a.line([v(s, 0, z), v(s, T, z)], "#dfd3bd", max(0.3, 1.6 / z))
            z += 0.7
        a.poly([v(s, 1.02, near), v(s, 1.22, near), v(s, 1.22, far), v(s, 1.02, far)], "#3aa58c")
        a.poly([v(s, 0, near), v(s, 0.16, near), v(s, 0.16, far), v(s, 0, far)], "#b59a7d")
    # 店先と ポスター
    def front(s, z0, z1, c, awning, kind):
        a.poly([v(s, 0.05, z0), v(s, 2.45, z0), v(s, 2.45, z1), v(s, 0.05, z1)], "#a9764b")
        a.poly([v(s, 0.75, z0 + 0.12), v(s, 2.0, z0 + 0.12), v(s, 2.0, z1 - 0.15), v(s, 0.75, z1 - 0.15)], c)
        n = 5
        x = s * 0.8
        for i in range(n):
            t0, t1 = z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n
            a.poly([v(s, 2.42, t0), v(s, 2.42, t1), v(x, 1.98, t1), v(x, 1.98, t0)], awning if i % 2 else "#fffaf0", INK, 0.5)
        g = np.random.default_rng(int(z0 * 10))
        # 店の 中の 棚に ならぶ 物（窓の 中だけ）
        for row, y in enumerate((1.42, 0.86)):
            a.poly([v(s, y - 0.09, z0 + 0.12), v(s, y - 0.04, z0 + 0.12), v(s, y - 0.04, z1 - 0.15), v(s, y - 0.09, z1 - 0.15)], "#c99562")
            zz = z1 - 0.4
            while zz > z0 + 0.34:
                px, py = v(s, y + 0.07 + g.random() * 0.05, zz)
                r = 34 / zz
                a.ell(px, py, r * 0.8, r, kind[(row * 3 + int(zz * 10)) % len(kind)], "#a9764b", 0.4)
                zz -= 0.3

    flowers = ["#f58ca5", "#ffd27a", "#7fb868", "#ffffff", "#c79be0", "#7fb868", "#ff9d7a"]
    bread = ["#d99a55", "#e8b878", "#c27f3f", "#f0cf95"]
    front(R, 4.6, 8, "#ffe9b5", "#ec8f8f", flowers)
    front(L, 6.4, 10.5, "#ffe2a0", "#e0a04f", bread)
    front(R, 11, 15, "#ffe9b5", "#7bbf9a", bread)
    for s, z0, c in ((L, 2.5, "#f7b7c3"), (L, 4.4, "#a7d7e8"), (R, 2.6, "#ffd98a")):
        a.poly([v(s, 0.95, z0), v(s, 2.15, z0), v(s, 2.15, z0 + 0.9), v(s, 0.95, z0 + 0.9)], "#fffdf6", INK, 1)
        a.poly([v(s, 1.1, z0 + 0.1), v(s, 2.05, z0 + 0.1), v(s, 2.05, z0 + 0.8), v(s, 1.1, z0 + 0.8)], c)
        a.poly([v(s, 1.1, z0 + 0.1), v(s, 1.45, z0 + 0.1), v(s, 1.6, z0 + 0.5), v(s, 1.1, z0 + 0.8)], "#8fc39a")
    # つきあたり（明るい 広場）
    a.poly([v(L, 0, far), v(L, T, far), v(R, T, far), v(R, 0, far)], "#fff3c9")
    # 丸い 柱
    for zz in (17, 12.5, 8.8, 3.2):
        for s in (-1, 1):
            x = s * 2.15
            if zz == 3.2 and s > 0:
                continue
            x0, y0 = v(x - 0.2, 0, zz)
            x1, y1 = v(x + 0.2, T, zz)
            a.grad(x0, y1, x1, y0, ["#e4d5bd", "#fffdf6", "#efe3cf"], True)
            a.line([(x0, y1), (x0, y0)], "#cdb79a", 0.8)
            a.line([(x1, y1), (x1, y0)], "#cdb79a", 0.8)
            _, b0 = v(0, 1.02, zz)
            _, b1 = v(0, 1.22, zz)
            a.box(x0, b1, x1, b0, "#3aa58c")
    # 天井の 明かり
    def lamps(b):
        zz = near
        while zz < far:
            b.poly([v(-0.75, T - 0.02, zz), v(0.75, T - 0.02, zz), v(0.75, T - 0.02, zz + 0.9), v(-0.75, T - 0.02, zz + 0.9)], "#fff3cf")
            zz += 1.8

    a.layer(lamps, 7, 0.9, "add")
    a.layer(lamps, 0)
    a.layer(lambda b: b.ell(320, 232, 90, 60, "#ffe9a8"), 30, 0.75, "add")
    return a.finish()


# ---------- 階段の 上の 出口・ホーム ----------


def city(a, y, seed, cols, h=(40, 120), w=(26, 60), x0=0, x1=None):
    g = np.random.default_rng(seed)
    x = x0
    while x < (x1 or a.w):
        ww = w[0] + g.random() * (w[1] - w[0])
        hh = h[0] + g.random() * (h[1] - h[0])
        c = cols[int(g.random() * len(cols))]
        a.box(x, y - hh, x + ww, y + 4, c, 3)
        for yy in np.arange(y - hh + 9, y - 8, 13):
            for xx in np.arange(x + 6, x + ww - 7, 11):
                a.box(xx, yy, xx + 6, yy + 7, mix(c, "#ffffff", 0.45 if g.random() < 0.75 else 0.85), 1)
        x += ww + g.random() * 6


def exit_daylight():
    W, H = 540, 360
    a = Art(W, H)
    a.grad(0, 0, W, 250, ["#7cc8f2", "#bfe6f8", "#fdf6df"])
    a.cloud(120, 110, 34)
    a.cloud(400, 80, 42, seed=5)
    a.cloud(300, 150, 22, "#fffdf4", 8)
    city(a, 262, 4, ["#cfe0e8", "#e6d8c8", "#d6e2d2"], (60, 130), (34, 70))
    city(a, 276, 9, ["#f3cfae", "#f7e2bd", "#e9b9a2", "#cfe3e8"], (44, 96), (44, 80))
    a.box(0, 268, W, 300, "#f3e6cd")
    for x, s, k in ((52, 62, 1), (200, 34, 3), (356, 36, 2), (492, 66, 4)):
        a.box(x - s * 0.09, 250, x + s * 0.09, 302, "#a9764b", 2)
        a.tree(x, 246 - s * 0.55, s, ["#6fae62", "#8fc873", "#b9e08f"], k)
    a.box(0, 292, W, 312, "#dfcdb0")
    # 段の 上の はしと 手すり
    for i in range(4):
        a.box(0, 306 + i * 14, W, 322 + i * 14, mix("#efe3cd", "#cdb99c", i / 4))
        a.box(0, 306 + i * 14, W, 309 + i * 14, "#ffd24a")
    # ガラスの 屋根
    a.layer(lambda b: b.poly([(0, 0), (W, 0), (W - 70, 58), (70, 58)], "#dff4f5"), 0, 0.55)
    for x in range(0, W + 1, 90):
        a.line([(x, 0), (70 + (x / W) * (W - 140), 58)], "#8a6a50", 3)
    a.box(60, 54, W - 60, 64, "#8a6a50", 3)
    for x in (60, W - 70):
        a.box(x, 54, x + 10, H, "#8a6a50", 3)
    for x0, x1 in ((66, 0), (W - 66, W)):
        a.line([(x0, 250), (x1, 300)], "#f2f5f3", 7)
    a.layer(lambda b: b.ell(W * 0.62, 40, 130, 110, "#fff0b8"), 46, 0.75, "add")
    return a.finish()


def platform_light():
    W, H = 500, 400
    a = Art(W, H)
    a.grad(0, 0, W, 230, ["#8fd2f4", "#fdf7e2"])
    v = View(236, 214, 260, 1.6)
    a.cloud(330, 150, 24)
    a.hills(212, 16, "#b4d9c0", 3, 1.4, 260)
    city(a, 224, 5, ["#f3d9bd", "#d6e6ea", "#f1c9ad"], (16, 44), (20, 38), 250)
    for x, s in ((330, 22), (392, 30), (462, 38)):
        a.tree(x, 206, s, ["#79b56b", "#9ccf7e", "#c2e59a"], x)
    # 線路の むこうの 草の 土手と、線路と ホーム
    a.grad(236, 224, W, H, ["#a9d48c", "#8cc274"])
    for i in range(46):
        x, y = 330 + (i * 61) % 170, 236 + (i * 37) % 60
        a.ell(x, y, 1.6, 1.4, ["#fff3b8", "#ffffff", "#f7b7c3"][i % 3])
    a.poly([v(1.6, -0.9, 1.2), v(6, -0.9, 1.2), v(6, -0.9, 40), v(1.6, -0.9, 40)], "#c9b49a")
    for x in (2.6, 3.7):
        a.line([v(x, -0.8, 1.2), v(x, -0.8, 40)], "#f1ece2", 2)
    a.poly([v(-5, 0, 1), v(1.6, 0, 1), v(1.6, 0, 40), v(-5, 0, 40)], "#efe0c8")
    a.poly([v(1.6, 0, 1), v(1.6, -0.9, 1), v(1.6, -0.9, 40), v(1.6, 0, 40)], "#c4ab8e")
    a.poly([v(1.05, 0, 1), v(1.32, 0, 1), v(1.32, 0, 40), v(1.05, 0, 40)], "#ffd24a")
    a.poly([v(1.5, 0, 1), v(1.6, 0, 1), v(1.6, 0, 40), v(1.5, 0, 40)], "#fffaf0")
    z = 1.4
    while z < 30:
        a.line([v(-5, 0, z), v(1, 0, z)], "#e0cbad", max(0.4, 2 / z))
        z += 1.1
    # 左に 止まって いる 電車
    a.poly([v(-2.1, 0.05, 1), v(-2.1, 3.0, 1), v(-2.1, 3.0, 26), v(-2.1, 0.05, 26)], "#fbf4e6")
    a.poly([v(-2.1, 3.0, 1), v(-3.4, 3.3, 1), v(-3.4, 3.3, 26), v(-2.1, 3.0, 26)], "#d8cdbb")
    a.poly([v(-2.1, 0.75, 1), v(-2.1, 1.05, 1), v(-2.1, 1.05, 26), v(-2.1, 0.75, 26)], "#d9665a")
    z = 1.5
    while z < 24:
        for z0, z1, y0 in ((z, z + 1.5, 1.35), (z + 1.75, z + 2.55, 0.1)):
            y1 = 2.3 if y0 > 1 else 2.45
            a.poly([v(-2.1, y0, z0), v(-2.1, y1, z0), v(-2.1, y1, z1), v(-2.1, y0, z1)], "#ffe6ad" if y0 > 1 else "#e9dfcd", "#a08468", max(0.5, 3 / z0))
            if y0 < 1:
                a.poly([v(-2.1, 1.3, z0 + 0.12), v(-2.1, 2.2, z0 + 0.12), v(-2.1, 2.2, z1 - 0.12), v(-2.1, 1.3, z1 - 0.12)], "#ffe6ad")
        z += 2.9
    # 屋根と 柱
    a.poly([v(-5, 3.6, 1), v(1.9, 3.9, 1), v(1.9, 3.9, 30), v(-5, 3.6, 30)], "#d8b78c")
    z = 1.2
    while z < 26:
        a.line([v(-5, 3.55, z), v(1.9, 3.85, z)], "#a9764b", max(0.8, 9 / z))
        z += 1.6
    a.poly([v(1.8, 3.6, 1), v(1.95, 3.95, 1), v(1.95, 3.95, 30), v(1.8, 3.6, 30)], "#fff6e2")
    for zz in (18, 11.5, 7.2, 4.4):
        x0, y0 = v(0.28, 0, zz)
        x1, y1 = v(0.46, 3.75, zz)
        a.box(x0, y1, x1, y0, "#a9764b", 1)
        a.line([v(0.37, 3.1, zz), v(1.3, 3.75, zz)], "#a9764b", 14 / zz)
        a.line([v(0.37, 3.1, zz), v(-0.6, 3.7, zz)], "#a9764b", 14 / zz)
        px, py = v(0.37, 2.85, zz)
        a.layer(lambda b, p=px, y=py, r=60 / zz: b.ell(p, y, r, r, "#fff0b8"), 4, 0.9, "add")
    # 花の はちと ベンチ
    for zz in (9, 5.4):
        x0, y0 = v(-0.5, 0, zz)
        r = 90 / zz
        a.box(x0 - r * 0.6, y0 - r * 0.7, x0 + r * 0.6, y0, "#c97f5a", 2)
        a.tree(x0, y0 - r * 0.95, r * 0.8, ["#6fae62", "#f58ca5", "#ffd9e2"], int(zz), 12)
    a.layer(lambda b: b.ell(360, 120, 170, 120, "#fff0b8"), 50, 0.7, "add")
    return a.finish()


# ---------- 大きい 駅の 入口の 中 ----------


def station_inside():
    W, H = 576, 480
    a = Art(W, H, "#fff6e0")
    v = View(288, 250, 330, 1.6)
    X, T, far = 6, 5.4, 22
    a.poly([v(-X, 0, 1), v(X, 0, 1), v(X, 0, far), v(-X, 0, far)], "#efdfc6")
    a.poly([v(-X, T, 1), v(X, T, 1), v(X, T, far), v(-X, T, far)], "#fffaf0")
    for s, cs in ((-X, ["#ecdcc2", "#fff9ea"]), (X, ["#fff9ea", "#ecdcc2"])):
        a.grad(0 if s < 0 else W / 2, 0, W / 2 if s < 0 else W, H, cs, True, [v(s, 0, 1.2), v(s, T, 1.2), v(s, T, far), v(s, 0, far)])
    a.poly([v(-X, 0, far), v(-X, T, far), v(X, T, far), v(X, 0, far)], "#ffeec2")
    z = 1.6
    while z < far:
        a.line([v(-X, 0, z), v(X, 0, z)], "#dfc9a8", max(0.4, 3 / z))
        z += 1.2
    for x in range(-6, 7, 1):
        a.line([v(x, 0, 1.4), v(x, 0, far)], "#dfc9a8", 0.8)
    # 天井の はりと 丸い 明かり
    z = 2.4
    while z < far:
        a.poly([v(-X, T, z), v(X, T, z), v(X, T - 0.3, z), v(-X, T - 0.3, z)], "#c99a66")
        z += 3
    def lamps(b):
        zz = 3.6
        while zz < far:
            for x in (-3, 0, 3):
                px, py = v(x, T - 0.7, zz)
                b.ell(px, py, 105 / zz, 105 / zz, "#fff2c4")
            zz += 3
    a.layer(lamps, 10, 0.8, "add")
    a.layer(lamps, 0.4)
    # かべの 大きい 窓（右）と 店（左）
    z = 3
    while z < 20:
        a.poly([v(X, 0.9, z), v(X, 4.2, z), v(X, 4.2, z + 2), v(X, 0.9, z + 2)], "#bfe6f3", "#c99a66", max(1, 12 / z))
        px, py = v(X, 1.6, z + 1)
        a.tree(px, py, 150 / z, ["#8fc873", "#b9e08f"], int(z), 12)
        z += 2.8
    for z0, c, aw in ((3.4, "#ffe6a8", "#ec8f8f"), (7.4, "#fff0c8", "#7bbf9a"), (12, "#ffe6a8", "#e0a04f")):
        a.poly([v(-X, 0, z0), v(-X, 3.2, z0), v(-X, 3.2, z0 + 3), v(-X, 0, z0 + 3)], "#a9764b")
        a.poly([v(-X, 0.8, z0 + 0.2), v(-X, 2.5, z0 + 0.2), v(-X, 2.5, z0 + 2.8), v(-X, 0.8, z0 + 2.8)], c)
        a.poly([v(-X, 3.1, z0), v(-X, 3.1, z0 + 3), v(-5.2, 2.6, z0 + 3), v(-5.2, 2.6, z0)], aw, INK, 0.8)
    # 案内所と 改札の 列
    for k, x in enumerate(np.arange(-3.6, 3.7, 0.9)):
        x0, y0 = v(x - 0.13, 0, 12)
        x1, y1 = v(x + 0.13, 1.0, 12)
        a.box(x0, y1, x1, y0, "#f4f6f2", 2, "#a08468", 0.8)
        a.box(x0, y1, x1, y1 + 3, "#4bbf9e", 1)
        x0, y0 = v(x - 0.16, 0, 8.6)
        x1, y1 = v(x + 0.16, 1.02, 8.6)
        a.box(x0, y1, x1, y0, "#fdfcf6", 3, "#a08468", 1)
        a.box(x0 + 1, y1 + 1, x1 - 1, y1 + 6, "#4bbf9e", 1)
    # はち植え
    for x, zz in ((-4.6, 5), (4.6, 5), (4.6, 10), (-4.6, 10.6)):
        px, py = v(x, 0, zz)
        r = 170 / zz
        a.box(px - r * 0.42, py - r * 0.7, px + r * 0.42, py, "#fffdf6", 4, "#c9ab7f", 1)
        a.tree(px, py - r * 1.4, r * 0.95, ["#5f9f5b", "#86c070", "#b4dc8c"], int(zz) + int(x), 16)
    a.poly([v(-0.22, 0, 1.4), v(0.22, 0, 1.4), v(0.22, 0, 8.3), v(-0.22, 0, 8.3)], "#ffd24a")
    a.layer(lambda b: b.ell(288, 215, 210, 90, "#ffe7a0"), 46, 0.5, "add")
    a.layer(lambda b: b.poly([(150, 480), (420, 480), (330, 270), (250, 270)], "#ffffff"), 24, 0.22)
    return a.finish()


# ---------- 奈良（鹿と 五重塔） ----------


def deer(a, x, y, k, flip=1, baby=False, ink="#7a4c33"):
    """鹿（横むき）。y は 足もと。k は 大きさ（肩まで の 高さ px）。"""
    X = lambda u: x + u * k * flip  # noqa: E731
    Y = lambda t: y - t * k  # noqa: E731
    body, light, dark = "#c98a55", "#fff1d8", "#a86c40"
    for u, c in ((-0.42, dark), (0.3, dark), (-0.33, body), (0.4, body)):
        a.poly([(X(u - 0.055), Y(0.62)), (X(u + 0.055), Y(0.62)), (X(u + 0.035), Y(0)), (X(u - 0.035), Y(0))], c)
        a.poly([(X(u - 0.038), Y(0.07)), (X(u + 0.038), Y(0.07)), (X(u + 0.04), Y(0)), (X(u - 0.04), Y(0))], ink)
    a.ell(X(-0.02), Y(0.74), 0.55 * k, 0.25 * k, body)
    a.ell(X(0.0), Y(0.62), 0.42 * k, 0.12 * k, light)
    a.ell(X(-0.56), Y(0.84), 0.07 * k, 0.1 * k, light)
    a.poly([(X(0.3), Y(0.62)), (X(0.52), Y(0.72)), (X(0.68), Y(1.2)), (X(0.48), Y(1.24)), (X(0.22), Y(0.92))], body)
    a.ell(X(0.66), Y(1.27), 0.17 * k, 0.135 * k, body)
    a.ell(X(0.8), Y(1.21), 0.1 * k, 0.075 * k, light)
    a.ell(X(0.885), Y(1.235), 0.03 * k, 0.026 * k, ink)
    a.ell(X(0.69), Y(1.3), 0.022 * k, 0.028 * k, "#4a2f22")
    a.ell(X(0.74), Y(1.22), 0.035 * k, 0.022 * k, "#f3a58c")
    for u, r in ((0.5, 1), (0.6, 0.8)):
        a.poly([(X(u), Y(1.34)), (X(u - 0.13 * r), Y(1.5)), (X(u + 0.05), Y(1.42))], body)
    for i, (u, t) in enumerate(((-0.3, 0.84), (-0.16, 0.9), (0.0, 0.85), (0.13, 0.91), (-0.4, 0.74), (0.22, 0.8), (-0.08, 0.78))):
        a.ell(X(u), Y(t), 0.028 * k, 0.024 * k, light)
    if not baby:
        for u in (0.58, 0.66):
            a.line([(X(u), Y(1.38)), (X(u - 0.05), Y(1.62)), (X(u + 0.05), Y(1.8))], "#8a6242", k * 0.035)
            a.line([(X(u - 0.05), Y(1.6)), (X(u - 0.16), Y(1.72))], "#8a6242", k * 0.03)


def pagoda(a, x, y, k, c="#8c5a41", roof="#5f6f78"):
    """五重塔。y は 土台。k は 1つの 屋根の はばの 半分。"""
    a.box(x - k * 0.7, y - k * 0.2, x + k * 0.7, y, "#d9c9b0")
    yy = y - k * 0.2
    for i in range(5):
        w, h = k * (0.52 - i * 0.05), k * 0.42
        a.box(x - w, yy - h, x + w, yy, "#fff3dc")
        for j in range(4):
            px = x - w + (2 * w) * j / 3
            a.box(px - k * 0.025, yy - h, px + k * 0.025, yy, c)
        a.box(x - w, yy - h, x + w, yy - h + k * 0.07, c)
        r, t = k * (1 - i * 0.1), yy - h
        a.poly([(x - r, t + k * 0.03), (x - r * 0.93, t - k * 0.03), (x - w * 0.86, t - k * 0.26), (x + w * 0.86, t - k * 0.26), (x + r * 0.93, t - k * 0.03), (x + r, t + k * 0.03), (x + r * 0.5, t + k * 0.09), (x - r * 0.5, t + k * 0.09)], roof)
        a.line([(x - r * 0.95, t + k * 0.03), (x + r * 0.95, t + k * 0.03)], mix(roof, "#ffffff", 0.35), k * 0.03)
        yy = t - k * 0.24
    a.line([(x, yy + k * 0.05), (x, yy - k * 0.72)], "#b98a45", k * 0.05)
    for i in range(5):
        a.line([(x - k * 0.08, yy - k * (0.12 + i * 0.1)), (x + k * 0.08, yy - k * (0.12 + i * 0.1))], "#b98a45", k * 0.035)


def grass(a, y, seed, n=240, cols=("#8fc06a", "#b9dd88", "#79ab58")):
    g = np.random.default_rng(seed)
    for i in range(n):
        yy = y + g.random() ** 0.7 * (a.h - y)
        s = 1.5 + (yy - y) / (a.h - y) * 5
        x = g.random() * a.w
        c = cols[int(g.random() * len(cols))]
        a.line([(x, yy), (x - s * 0.3, yy - s)], c, 1)
        a.line([(x, yy), (x + s * 0.4, yy - s * 0.9)], c, 1)


def nara_wall():
    W, H = 736, 320
    a = Art(W, H)
    a.grad(0, 0, W, 210, ["#a5dcf5", "#e2f3f0", "#fff1cf"])
    a.cloud(520, 66, 26)
    a.cloud(130, 54, 20, seed=6)
    a.hills(150, 26, "#bcdccb", 2, 0.9)
    a.hills(170, 20, "#a4cfa6", 7, 1.1)
    a.poly([(300, 176), (430, 112), (520, 108), (650, 178)], "#b9da94")
    pagoda(a, 214, 196, 38)
    for x, s, k in ((40, 50, 2), (110, 34, 4), (292, 30, 6), (690, 52, 8), (610, 32, 5), (168, 24, 3)):
        a.box(x - 3, 178, x + 3, 206, "#8c6142")
        a.tree(x, 176 - s * 0.35, s, ["#6da760", "#8fc474", "#b9df93"], k)
    a.tree(728, 60, 60, ["#f3b3c3", "#fbd0da", "#fff0f3"], 9)
    a.grad(0, 196, W, H, ["#bfe08e", "#9ccb72"])
    grass(a, 200, 5, 420)
    for x, y, r in ((214, 230, 46), (470, 262, 60), (590, 258, 34), (356, 236, 28)):
        a.layer(lambda b, x=x, y=y, r=r: b.ell(x, y, r, 6, "#5f8f4c"), 3, 0.45)
    deer(a, 470, 262, 74, 1)
    deer(a, 590, 258, 46, -1, True)
    deer(a, 356, 236, 36, -1)
    a.layer(lambda b: b.ell(90, 40, 170, 90, "#fff0b8"), 40, 0.6, "add")
    return a.finish()


# ---------- 夜の ショッピングモール ----------


def neon_mall_night():
    W, H = 768, 398
    a = Art(W, H)
    a.grad(0, 0, W, 300, ["#1d2358", "#3a3a86", "#7a5aa6", "#e58fae"])
    g = np.random.default_rng(4)
    for i in range(80):
        r = 0.6 + g.random() * 1.1
        a.ell(g.random() * W, g.random() ** 1.6 * 190, r, r, "#fff3d0")
    a.layer(lambda b: b.ell(676, 62, 26, 26, "#fff2c8"), 10, 0.8, "add")
    a.ell(676, 62, 19, 19, "#fff6da")
    city(a, 290, 3, ["#4a4590", "#57509c", "#403c80"], (30, 96), (24, 50))
    gy = 306
    # 本体
    a.grad(170, 138, 690, gy, ["#fff0d2", "#ffdcae"])
    for x in range(184, 690, 36):
        a.box(x, 150, x + 3, gy, "#f0cfa0")
    # 店の 窓（あたたかい 明かり）
    for i, x in enumerate((184, 262, 340, 516, 594)):
        a.box(x, 232, x + 66, gy - 4, "#c98a55", 5)
        a.grad(x + 4, 236, x + 62, gy - 6, ["#fff6cf", "#ffce7a"])
        a.box(x - 3, 222, x + 69, 236, ["#ec6f8f", "#54b8b0", "#f0a04b", "#7f8fe0", "#e06fb0"][i], 5)
        for k in range(3):
            a.ell(x + 16 + k * 17, gy - 14, 6, 8, ["#f58ca5", "#8accb9", "#fff3dc"][(i + k) % 3])
    # 左の 丸い ガラスの 塔
    a.grad(112, 98, 214, gy, ["#ffcf86", "#fff4cc", "#ffcf86"], True)
    for y in range(120, gy, 30):
        a.box(112, y, 214, y + 4, "#c98a55")
    for x in (130, 154, 178, 200):
        a.box(x, 98, x + 2.4, gy, "#d99f63")
    a.box(106, 88, 220, 104, "#fff6e4", 6)
    a.box(106, 100, 220, 104, "#ff5fb8", 2)
    # 中央の 入口
    a.box(414, 176, 508, gy, "#fff6e4", 10)
    a.grad(424, 188, 498, gy, ["#fffbe0", "#ffc868"])
    for x in (442, 460, 478):
        a.box(x, 188, x + 3, gy, "#c98a55")
    a.box(400, 206, 522, 216, "#ffffff", 5)
    # 上の ふちの 光の 帯は、3D の 光る 帯と 同じ 高さ
    def neon(b):
        b.box(168, 132, 692, 143, "#ff4fb0", 4)
        b.box(168, 126, 692, 129, "#6fe9ff", 1)
    a.layer(neon, 9, 1, "add")
    a.layer(neon, 0)
    # ヤシの 木
    for x, s in ((58, 1.15), (386, 0.8), (538, 0.8), (728, 1.1)):
        a.line([(x, gy + 6), (x + 5 * s, gy - 60 * s), (x + 2 * s, gy - 108 * s)], "#8a5f45", 7 * s)
        tx, ty = x + 2 * s, gy - 108 * s
        for k in range(9):
            t = -0.35 + k * 0.48
            ex, ey = tx + np.cos(t) * 46 * s, ty - np.sin(t) * 22 * s + 16 * s
            mx, my = tx + np.cos(t) * 24 * s, ty - np.sin(t) * 26 * s - 5 * s
            a.line([(tx, ty), (mx, my), (ex, ey)], ["#3f8f72", "#5fb487", "#2f7a66"][k % 3], 7 * s)
    # ぬれた 地面に 映る 光
    a.grad(0, gy, W, H, ["#6a5596", "#3d3a78"])
    ref = a.im.crop((0, (gy - 150) * S, W * S, gy * S)).transpose(Image.FLIP_TOP_BOTTOM).resize((W * S, (H - gy) * S))
    ref = ref.filter(ImageFilter.GaussianBlur(5 * S))
    base = a.im.crop((0, gy * S, W * S, H * S))
    a.im.paste(Image.blend(base, ref, 0.55), (0, gy * S))
    a.d = ImageDraw.Draw(a.im)
    for x in range(60, W, 96):
        a.line([(x, gy + 40), (x - 26, H)], "#d9c9ee", 2.4)
    a.layer(lambda b: b.ell(460, gy + 12, 120, 22, "#ffd68a"), 16, 0.7, "add")
    return a.finish(1.5, 0.02)


# ---------- ごみ箱の 札（切りぬき） ----------


def recycle_label():
    W, H = 256, 384
    im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    a = Art.__new__(Art)
    a.w, a.h, a.im, a.d, a.rnd = W, H, im, ImageDraw.Draw(im), None
    a.box(8, 8, W - 8, H - 8, "#fffaf0", 34)
    a.ell(W / 2, 104, 78, 78, "#2f7fc2")
    a.ell(W / 2, 280, 78, 78, "#2fa877")
    # びんと かん
    a.box(78, 82, 108, 152, "#fff6dd", 8)
    a.box(86, 54, 100, 92, "#fff6dd", 5)
    a.box(84, 48, 102, 60, "#ffd24a", 3)
    a.box(80, 104, 106, 130, "#f08a6a", 2)
    a.box(130, 72, 176, 150, "#fff6dd", 9)
    a.box(130, 88, 176, 130, "#ffd24a")
    a.ell(153, 74, 21, 6, "#e6d6b8")
    # ペットボトル
    a.box(104, 252, 152, 338, "#e6fbff", 13)
    a.poly([(104, 262), (117, 234), (139, 234), (152, 262)], "#e6fbff")
    a.box(116, 218, 140, 236, "#ffffff", 4)
    a.box(114, 210, 142, 224, "#ffd24a", 4)
    a.box(104, 272, 152, 302, "#54b8b0")
    a.box(112, 258, 117, 330, "#ffffff", 2)
    return a.im.resize((W, H), Image.LANCZOS)


# ---------- 日本の 景色の ポスター（4×2） ----------


def fuji():
    W, H = 300, 400
    a = Art(W, H)
    a.grad(0, 0, W, 300, ["#7cc4ee", "#bfe5f5", "#ffe9d6"])
    a.cloud(60, 92, 20)
    a.cloud(236, 60, 17, seed=6)
    top, half = 112, 200
    m = lambda s: [(150 + s * t, top + (abs(t) / half) ** 1.25 * 150) for t in range(16, half + 1, 6)]  # noqa: E731
    a.poly([*reversed(m(-1)), (138, 110), (150, 114), (163, 109), *m(1), (350, 280), (-50, 280)], "#7fa6cf")
    a.grad(-50, 180, 350, 280, ["#7fa6cf", "#a9c9dc"], False, [*reversed([p for p in m(-1) if p[1] > 178]), *[p for p in m(1) if p[1] > 178], (350, 280), (-50, 280)])
    # 雪
    snow = [p for p in m(-1) if p[1] < 176]
    snr = [p for p in m(1) if p[1] < 176]
    zig = [(200, 190), (186, 168), (176, 192), (162, 170), (150, 200), (138, 170), (124, 190), (112, 168), (100, 188)]
    a.poly([*reversed(snow), (138, 110), (150, 114), (163, 109), *snr, *zig], "#ffffff")
    a.poly([(163, 109), *snr, (200, 190), (186, 168), (176, 192), (166, 172)], "#e3edf8")
    a.hills(256, 12, "#8dbb9a", 4, 1.2)
    a.hills(268, 8, "#6fa67d", 8, 1.6)
    a.grad(0, 272, W, H, ["#a8dcee", "#6fbbe0"])
    # 湖に 映る 山
    a.layer(lambda b: b.poly([(60, 274), (240, 274), (168, 372), (132, 372)], "#d8ebf6"), 5, 0.65)
    g = np.random.default_rng(2)
    for i in range(40):
        y = 280 + g.random() * 110
        x = g.random() * W
        a.line([(x, y), (x + 14 + g.random() * 26, y)], "#c9ecf6", 1.2)
    # 小さい 船と 鳥居
    for x in (70, 104):
        a.box(x - 2.6, 270, x + 2.6, 306, "#e0533d")
    a.box(60, 278, 114, 282, "#e0533d")
    a.poly([(54, 262), (120, 262), (116, 271), (58, 271)], "#d2452f")
    # 桜の 枝
    a.line([(306, 300), (262, 330), (214, 338)], "#8a5f45", 6)
    a.line([(300, 70), (262, 40), (208, 26)], "#8a5f45", 6)
    for i in range(130):
        t = g.random()
        if i % 2:
            x, y = 306 - t * 104 + g.normal() * 13, 306 + t * 34 + g.normal() * 15
        else:
            x, y = 304 - t * 108 + g.normal() * 14, 62 - t * 40 + g.normal() * 14
        r = 3.5 + g.random() * 5
        a.ell(x, y, r, r * 0.9, ["#f7a9bd", "#fbc6d3", "#ffe6ec", "#fbc6d3"][i % 4])
    return a.finish()


def nara():
    W, H = 300, 400
    a = Art(W, H)
    a.grad(0, 0, W, 270, ["#ffc58f", "#ffdfb0", "#fff4d8"])
    a.layer(lambda b: b.ell(84, 96, 54, 54, "#fff2c0"), 20, 0.9, "add")
    a.ell(84, 96, 27, 27, "#fff8dd")
    a.cloud(230, 66, 18, "#fff3e0")
    a.hills(210, 20, "#d3c7a6", 3, 1.0)
    a.hills(230, 14, "#a9c48c", 6, 1.3)
    pagoda(a, 196, 262, 54)
    for x, s, k in ((30, 46, 2), (272, 44, 4), (106, 28, 7)):
        a.box(x - 3, 236, x + 3, 268, "#8c6142")
        a.tree(x, 232 - s * 0.3, s, ["#d9793f", "#f0a04b", "#ffcf7a"], k)
    a.grad(0, 258, W, H, ["#c3dc8c", "#8fbf68"])
    grass(a, 262, 5, 230)
    for x, y, r in ((112, 372, 66), (222, 350, 40)):
        a.layer(lambda b, x=x, y=y, r=r: b.ell(x, y, r, 7, "#5f8f4c"), 3, 0.45)
    deer(a, 108, 372, 84, 1)
    deer(a, 224, 350, 50, -1, True)
    return a.finish()


def kobe():
    W, H = 300, 400
    a = Art(W, H)
    a.grad(0, 0, W, 250, ["#232a63", "#4a4a9c", "#a56fae", "#ffb08f"])
    g = np.random.default_rng(3)
    for i in range(44):
        r = 0.6 + g.random()
        a.ell(g.random() * W, g.random() * 130, r, r, "#fff3d0")
    a.hills(210, 26, "#3c3f7c", 5, 0.9)
    for i in range(70):
        a.ell(g.random() * W, 200 + g.random() * 40, 1, 1, "#ffdf9a")
    city(a, 262, 6, ["#4d4f92", "#5d5aa2", "#6a63ac"], (24, 74), (18, 34))
    # 港の 赤い 塔（つづみの 形）
    cx, y0, y1 = 104, 262, 70
    for i in range(13):
        t = i / 12
        for s in (-1, 1):
            a.line([(cx + s * 19 * (1 - 2 * t), y0), (cx + s * 11 * (1 - 2 * t), y0 - 80), (cx + s * 16 * (1 - 2 * t), y1 + 30)], "#f0503f", 1.8)
    for y in range(110, 262, 14):
        w = 10 + abs(y - 180) / 90 * 8
        a.line([(cx - w, y), (cx + w, y)], "#ff8a6b", 1.6)
    a.box(cx - 22, 84, cx + 22, 104, "#ffe9b0", 4)
    a.box(cx - 24, 78, cx + 24, 86, "#f0503f", 3)
    a.line([(cx, 78), (cx, 44)], "#f0503f", 3)
    # 観覧車
    a.layer(lambda b: b.ell(222, 204, 48, 48, None, "#ff8fd0", 6), 7, 0.9, "add")
    a.ell(222, 204, 46, 46, None, "#ffd0ea", 3)
    a.ell(222, 204, 32, 32, None, "#8fe6ff", 2)
    for i in range(12):
        t = i * np.pi / 6
        a.line([(222, 204), (222 + np.cos(t) * 46, 204 + np.sin(t) * 46)], "#ffe9f6", 1.4)
        a.ell(222 + np.cos(t) * 46, 204 + np.sin(t) * 46, 5, 5, ["#ffd24a", "#7fe0d0", "#ff9d9d"][i % 3])
    a.line([(222, 204), (200, 262)], "#ffe9f6", 3)
    a.line([(222, 204), (244, 262)], "#ffe9f6", 3)
    a.box(0, 256, W, 266, "#2f3068")
    for x in range(10, W, 24):
        a.ell(x, 257, 2.6, 2.6, "#ffe9a8")
    # 海に 映る 光
    a.grad(0, 266, W, H, ["#5a55a0", "#2b3170"])
    ref = a.im.crop((0, 130 * S, W * S, 264 * S)).transpose(Image.FLIP_TOP_BOTTOM).resize((W * S, 134 * S))
    arr = np.asarray(ref)
    out = arr.copy()
    for y in range(arr.shape[0]):
        out[y] = np.roll(arr[y], round(np.sin(y / S * 0.55) * (2 + y / S * 0.05) * S), axis=0)
    ref = Image.fromarray(out).filter(ImageFilter.GaussianBlur(1.6 * S))
    a.im.paste(Image.blend(a.im.crop((0, 266 * S, W * S, 400 * S)), ref, 0.62), (0, 266 * S))
    a.d = ImageDraw.Draw(a.im)
    # 船
    a.poly([(150, 330), (262, 330), (246, 352), (166, 352)], "#fff6e4")
    a.box(176, 312, 238, 330, "#fff0cc", 4)
    for x in range(182, 236, 12):
        a.box(x, 317, x + 7, 325, "#ffc868", 2)
    a.box(160, 338, 252, 342, "#e0533d")
    return a.finish(1.6, 0.02)


def posters_japan():
    """左上から: 城と 桜・赤い 鳥居の 道・富士山・鹿と 五重塔 ／ いちょうの 公園・お茶と 和菓子・港の 夜景・夕方の まち。"""
    c = (300, 400)
    cells = [
        crop("ido/tenshu-3.webp", (0.265, 0, 0.735, 1), c),
        crop("tips/fushimi-inari.webp", (0.24, 0.07, 0.75, 0.97), c),
        fuji(),
        nara(),
        crop("posters/ginkgo.webp", (0.0, 0.0, 0.75, 0.75), c),
        crop("words/matcha.webp", (0.12, 0.04, 0.84, 1), c),
        kobe(),
        crop("words/yugata.webp", (0.2, 0.0, 0.95, 1), c),
    ]
    im = Image.new("RGB", (1200, 800))
    for i, x in enumerate(cells):
        im.paste(x, ((i % 4) * 300, (i // 4) * 400))
    return im


ART = {
    "posters-japan": (posters_japan, 66),
    "train-window": (train_window, 80),
    "passage-view": (passage_view, 80),
    "exit-daylight": (exit_daylight, 80),
    "platform-light": (platform_light, 80),
    "station-inside": (station_inside, 78),
    "nara-wall": (nara_wall, 80),
    "neon-mall-night": (neon_mall_night, 80),
    "recycle-label": (recycle_label, 86),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ART:
        make, q = ART[name]
        p = os.path.join(OUT, name + ".webp")
        im = make()
        im.save(p, quality=q, method=6)
        print(name, im.size, round(os.path.getsize(p) / 1024), "KB")
