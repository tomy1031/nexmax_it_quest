"""
外の 場面の 絵（花と 葉の 枝・遠くの 景色・店の 中 など）の 仮の絵を 作る。
使い方:  python3 tools/textures/art_s5_soto.py [名前 …]
出力: public/img/tex/art/<名前>.webp。画像生成の 絵が できたら 同じ 名前・同じ ます目で 上書きする。
"""

import math
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "img", "tex", "art")


def save(im, name, q=80, aq=70):
    path = os.path.join(OUT, f"{name}.webp")
    im.save(path, quality=q, alpha_quality=aq, method=6, exact=True)
    print(f"{name} {im.size} {os.path.getsize(path) // 1024}KB")


def bleed(im, base):
    """すける 所の 色を、まわりに 近い 色で うめる（ふちに 黒い 線が 出ない ように）。"""
    r, g, b, a = im.split()
    bg = Image.new("RGB", im.size, base)
    bg.paste(Image.merge("RGB", (r, g, b)), mask=a)
    out = bg.convert("RGBA")
    out.putalpha(a)
    return out


def tint(sprite, k):
    r, g, b, a = sprite.split()
    f = lambda c: c.point(lambda v: min(255, int(v * k)))  # noqa: E731
    return Image.merge("RGBA", (f(r), f(g), f(b), a))


def drop(cell, sprite, x, y, dark=70, off=(0, 6), blur=5):
    """下に うすい かげを しいて 重ねる。すける 所へは かげを 出さない。"""
    px, py = int(x - sprite.width / 2), int(y - sprite.height / 2)
    if dark:
        a = Image.new("L", cell.size, 0)
        a.paste(sprite.getchannel("A").point(lambda v: v * dark // 255), (px + off[0], py + off[1]))
        a = ImageChops.multiply(a.filter(ImageFilter.GaussianBlur(blur)), cell.getchannel("A"))
        shade = Image.new("RGBA", cell.size, (96, 88, 96, 255))
        shade.putalpha(a)
        cell.alpha_composite(shade)
    layer = Image.new("RGBA", cell.size, (0, 0, 0, 0))
    layer.paste(sprite, (px, py))
    cell.alpha_composite(layer)


# ---------------------------------------------------------------- 花と 葉の 枝
C = 768  # 1ます（3倍。縮めて 256）


def flower(size, squash, turn, tone=1.0):
    """桜の 花 1つ（花びら 5まい・先に 切れこみ）。"""
    S = size * 2
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    c = S / 2
    for i in range(5):
        a = turn + i * math.tau / 5
        pet = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        d = ImageDraw.Draw(pet)
        pts = []
        for t in np.linspace(0, 1, 26):
            th = t * math.tau
            r = 0.5 + 0.5 * math.cos(th)
            y = 0.06 + 0.92 * r
            w = 0.47 * math.sin(th) * (0.3 + 0.7 * r)
            if r > 0.985:
                y -= 0.13
            pts.append((w, y))
        k = size * 0.98
        ca, sa = math.cos(a), math.sin(a)
        poly = [(c + (px * ca - py * sa) * k, c + (px * sa + py * ca) * k) for px, py in pts]
        v = int(248 - 12 * (i % 2))
        d.polygon(poly, fill=(v, v - 4, v - 1, 255))
        # 花びらの まん中の すじと、つけねの こい 色
        d.line([(c - sa * k * 0.2, c + ca * k * 0.2), (c - sa * k * 0.72, c + ca * k * 0.72)], fill=(228, 214, 220, 255), width=max(2, size // 22))
        edge = pet.getchannel("A").filter(ImageFilter.MinFilter(5))
        rim = ImageChops.subtract(pet.getchannel("A"), edge)
        line = Image.new("RGBA", (S, S), (222, 206, 213, 255))
        line.putalpha(rim)
        im.alpha_composite(pet)
        im.alpha_composite(line)
    d = ImageDraw.Draw(im)
    for r, col in ((0.2, (226, 196, 206)), (0.11, (206, 150, 168))):
        d.ellipse([c - size * r, c - size * r, c + size * r, c + size * r], fill=col + (255,))
    for i in range(7):
        a = turn + 0.4 + i * math.tau / 7
        x, y = c + math.cos(a) * size * 0.27, c + math.sin(a) * size * 0.27
        d.ellipse([x - size * 0.035, y - size * 0.035, x + size * 0.035, y + size * 0.035], fill=(250, 226, 170, 255))
    im = im.resize((S, max(4, int(S * squash))), Image.LANCZOS).rotate(turn * 40, expand=True, resample=Image.BICUBIC)
    return tint(im, tone)


def blob(rnd, n, rx, ry, wob):
    """ふちが 不ぞろいな 丸い 形の 中の 点。外がわから 中へ 並べる。"""
    ph = rnd.random(3) * math.tau
    pts = []
    for i in range(n):
        r = math.sqrt((i + 0.4) / n)
        a = i * 2.39996 + rnd.random() * 0.25
        k = r * (1 + wob * math.sin(a * 3 + ph[0]) + wob * 0.6 * math.sin(a * 5 + ph[1]))
        pts.append((r, C / 2 + math.cos(a) * k * rx, C / 2 + math.sin(a) * k * ry))
    return sorted(pts, key=lambda p: -p[0])


def sakura_cell(seed):
    rnd = np.random.default_rng(seed)
    cell = Image.new("RGBA", (C, C), (0, 0, 0, 0))
    rx, ry = 270 + rnd.random() * 26, 226 + rnd.random() * 50
    sprites = [flower(int(56 + rnd.random() * 16), 0.72 + rnd.random() * 0.28, rnd.random() * math.tau) for _ in range(9)]
    for r, x, y in blob(rnd, 56, rx, ry, 0.09):
        up = 1 - (y - (C / 2 - ry)) / (2 * ry)
        k = 0.8 + 0.2 * np.clip(up * 0.75 + (1 - r) * 0.4, 0, 1)
        drop(cell, tint(sprites[int(rnd.random() * 9)], k), x + rnd.normal() * 6, y + rnd.normal() * 6, 80)
    return cell


def leaf_sprite(size, turn, tone):
    S = size * 2
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = S / 2
    L, W = size * 0.86, size * 0.58
    left, right = [], []
    for t in np.linspace(0, 1, 18):
        w = W * math.sin(math.pi * t ** 0.8) ** 0.8
        y = c + L - 2 * L * t
        left.append((c - w, y))
        right.append((c + w, y))
    d.polygon(left + right[::-1], fill=(232, 236, 230, 255))
    d.polygon(right + [(c, c - L), (c, c + L)], fill=(210, 216, 208, 255))
    d.line([(c, c + L), (c, c - L * 0.86)], fill=(246, 250, 244, 255), width=max(2, size // 13))
    for t in (0.3, 0.48, 0.66):
        y = c + L - 2 * L * t
        for s in (-1, 1):
            d.line([(c, y), (c + s * W * 0.72, y - W * 0.5)], fill=(244, 248, 242, 170), width=max(1, size // 26))
    return tint(im.rotate(turn, resample=Image.BICUBIC), tone)


def leaf_cell(seed):
    rnd = np.random.default_rng(seed)
    cell = Image.new("RGBA", (C, C), (0, 0, 0, 0))
    rx, ry = 262 + rnd.random() * 24, 232 + rnd.random() * 40
    for r, x, y in blob(rnd, 78, rx, ry, 0.1):
        up = 1 - (y - (C / 2 - ry)) / (2 * ry)
        k = 0.7 + 0.32 * np.clip(up * 0.7 + (1 - r) * 0.42, 0, 1) + rnd.normal() * 0.03
        # 葉の 先は 外と 上を 向く
        out = math.degrees(math.atan2(-(x - C / 2), -(y - C / 2))) if r > 0.3 else rnd.random() * 360
        s = int(54 + rnd.random() * 20)
        drop(cell, leaf_sprite(s, out * 0.8 + rnd.normal() * 26, min(1.05, k)), x, y, 96)
    return cell


def cedar_cell(seed):
    """杉の 枝（下へ ひろがる、細い 葉の 束）。"""
    rnd = np.random.default_rng(seed)
    cell = Image.new("RGBA", (C, C), (0, 0, 0, 0))
    lean = (rnd.random() - 0.5) * 60
    sprigs = []
    for row in range(9):
        t = row / 8
        y = 110 + t * 480
        half = 60 + 262 * t ** 0.85
        m = 2 + row
        for i in range(m):
            u = (i + 0.5) / m * 2 - 1
            sprigs.append((y + abs(u) * 34 + rnd.normal() * 10, C / 2 + lean * (1 - t) + u * half + rnd.normal() * 8, u))
    for y, x, u in sorted(sprigs, key=lambda s: -s[0]):
        S = 230
        sp = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        d = ImageDraw.Draw(sp)
        for j in range(12):
            f = j / 11
            a = (f - 0.5) * 1.5
            l = 112 * (0.72 + 0.28 * math.cos(a * 1.3)) * (0.86 + 0.14 * rnd.random())
            v = int(196 + 48 * math.cos(a) + rnd.normal() * 8 - (12 if j % 2 else 0))
            x0, y0 = S / 2, S / 2 - 50
            x1, y1 = x0 + math.sin(a) * l, y0 + math.cos(a) * l
            nx, ny = math.cos(a) * 12, -math.sin(a) * 12
            xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
            d.polygon([(x0, y0), (xm + nx, ym + ny), (x1, y1), (xm - nx, ym - ny)], fill=(v, min(255, v + 4), v, 255))
        up = 1 - (y - 110) / 500
        k = 0.74 + 0.26 * up + rnd.normal() * 0.03
        drop(cell, tint(sp.rotate(u * 38, resample=Image.BICUBIC), k), x, y, 90, (0, 9))
    return cell


def boughs():
    sheet = Image.new("RGBA", (C * 4, C * 4), (0, 0, 0, 0))
    for i in range(16):
        cell = sakura_cell(100 + i) if i < 6 else leaf_cell(200 + i) if i < 12 else cedar_cell(300 + i)
        # ますの 間を あける
        clip = Image.new("L", (C, C), 0)
        ImageDraw.Draw(clip).rectangle([20, 20, C - 21, C - 21], fill=255)
        cell.putalpha(ImageChops.multiply(cell.getchannel("A"), clip))
        sheet.paste(cell, ((i % 4) * C, (i // 4) * C))
    sheet = bleed(sheet, (214, 208, 210)).resize((1024, 1024), Image.LANCZOS)
    a = sheet.getchannel("A").point(lambda v: 255 if v > 127 else 0)
    sheet.putalpha(a)
    save(sheet, "boughs", 14)


# ---------------------------------------------------------------- 遠くの 景色（2048x512・横に つながる・空は すける）
HW, HH = 4096, 1024  # 2倍で 描く
SKY = 470  # これより 上は 空（すける）


def hexc(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], float)


def lerp(a, b, k):
    return a + (b - a) * k


def wave(seed, parts):
    """横に つながる なみ（parts = [(回数, 高さ), …]）。"""
    r = np.random.default_rng(seed)
    x = np.arange(HW) / HW * math.tau
    y = np.zeros(HW)
    for n, a in parts:
        y += a * np.sin(x * n + r.random() * math.tau)
    return y


def cloudy(seed, fx, fy):
    """水彩の むら（横に つながる）。"""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.normal(size=(HH // 4, HW // 4)))
    kx = np.fft.fftfreq(HW // 4)[None, :] * HW / 4
    ky = np.fft.fftfreq(HH // 4)[:, None] * HH / 4
    f *= np.exp(-((kx / fx) ** 2 + (ky / fy) ** 2) / 2)
    a = np.fft.ifft2(f).real
    a /= a.std()
    return np.asarray(Image.fromarray(a.astype(np.float32)).resize((HW, HH), Image.BICUBIC))


class Sheet:
    def __init__(self, edge):
        self.rgb = np.zeros((HH, HW, 3)) + hexc(edge)  # ふちに 黒が まざらない ように
        self.a = np.zeros((HH, HW))
        self.yy = np.arange(HH)[:, None]

    def land(self, top, c0, c1, depth, seed, rough=0.05):
        """上の 線から 下を、c0（上）→ c1（下）の 色で ぬる。"""
        m = np.clip(self.yy - top[None, :] + 0.5, 0, 1)
        k = np.clip((self.yy - top[None, :]) / depth, 0, 1)[..., None]
        col = lerp(hexc(c0), hexc(c1), k) * (1 + cloudy(seed, 60, 40)[..., None] * rough)
        self.rgb = lerp(self.rgb, col, m[..., None])
        self.a = np.maximum(self.a, m)

    def image(self):
        a = np.dstack([np.clip(self.rgb, 0, 255), self.a * 255]).astype(np.uint8)
        return Image.fromarray(a, "RGBA")


def around(d, fn, x, w):
    """右の はしを またぐ 物は、左にも かく。"""
    fn(x)
    if x + w > HW:
        fn(x - HW)


def grove(im, seed, base, n, size, colors, squash=0.85):
    """木の かたまり（丸を 重ねて、上を 明るく）。"""
    r = np.random.default_rng(seed)
    d = ImageDraw.Draw(im)
    for i in range(n):
        x = (i + r.random()) / n * HW
        s = size * (0.6 + r.random() * 0.8)
        y = base[int(x) % HW] - s * 0.3
        c = hexc(colors[int(r.random() * len(colors))])
        for k, (ox, oy, q) in enumerate(((0, 0, 1), (-0.55, 0.22, 0.72), (0.58, 0.2, 0.74), (0.05, -0.34, 0.66), (-0.22, -0.3, 0.4))):
            col = tuple(int(v) for v in np.clip(c * (0.9 + 0.055 * k), 0, 255)) + (255,)

            def go(px, ox=ox, oy=oy, q=q, col=col):
                cx, cy, rr = px + ox * s, y + oy * s, q * s
                d.ellipse([cx - rr, cy - rr * squash, cx + rr, cy + rr * squash], fill=col)
                if cx < size * 3:
                    d.ellipse([cx + HW - rr, cy - rr * squash, cx + HW + rr, cy + rr * squash], fill=col)

            around(d, go, x, s * 2)


def city(im, seed, base, n, wide, tall, colors, glass, haze, k, lights=None, houses=0.0):
    """ビルの 列。k は かすみの こさ。lights が あれば 夜の 窓。"""
    r = np.random.default_rng(seed)
    d = ImageDraw.Draw(im)
    mix = lambda c, q=1.0: tuple(int(v) for v in np.clip(lerp(hexc(c) * q, hexc(haze), k), 0, 255)) + (255,)  # noqa: E731
    xs = sorted(r.random(n) * HW)
    order = sorted(range(n), key=lambda i: -r.random())
    for i in order:
        x, w = xs[i], wide * (0.6 + r.random() * 0.9)
        peak = 0.6 + 0.4 * math.sin(x / HW * math.tau * 2 + seed)
        h = tall * (0.35 + r.random() * 0.65 * peak)
        c = colors[int(r.random() * len(colors))]
        home = r.random() < houses
        style, roof, lit = r.random(), r.random(), r.random(400)
        if home:
            h, w = tall * 0.24 * (0.9 + r.random() * 0.3), wide * 1.1

        def go(px, x=x, w=w, h=h, c=c, home=home, style=style, roof=roof, lit=lit):
            y1 = base + 60
            y0 = base - h
            d.rounded_rectangle([px, y0, px + w, y1], 3, fill=mix(c))
            d.rectangle([px + w * 0.72, y0 + 2, px + w, y1], fill=mix(c, 0.92))
            if home:
                rc = ("#b06a58", "#5d7e9c", "#7f8d99", "#8d6a5a")[int(roof * 4)]
                d.polygon([(px - 7, y0 + 2), (px + w * 0.2, y0 - h * 0.5), (px + w * 0.8, y0 - h * 0.5), (px + w + 7, y0 + 2)], fill=mix(rc, 0.62 if lights else 1.0))
            elif roof < 0.5:
                d.rectangle([px + w * 0.2, y0 - 12, px + w * 0.55, y0 + 1], fill=mix(c, 0.94))
            elif roof < 0.62:
                d.rectangle([px + w * 0.48, y0 - 40, px + w * 0.48 + 3, y0], fill=mix("#b9c2c8"))
            st = 15 if style < 0.5 else 18
            q = 0
            for wy in np.arange(y0 + 10, base + 6, st):
                if style < 0.45 and not home:
                    d.rectangle([px + w * 0.1, wy, px + w * 0.9, wy + st * 0.48], fill=mix(glass))
                    if lights is not None:
                        for wx in np.arange(px + w * 0.1, px + w * 0.86, 11):
                            q += 1
                            if lit[q % 400] < 0.42:
                                d.rectangle([wx, wy, wx + 8, wy + st * 0.48], fill=mix(lights[q % len(lights)], 1.0) if k < 0.3 else mix(lights[q % len(lights)]))
                else:
                    for wx in np.arange(px + w * 0.1, px + w * 0.86, 14):
                        q += 1
                        on = lights is not None and lit[q % 400] < 0.42
                        d.rectangle([wx, wy, wx + 8, wy + st * 0.5], fill=mix(lights[q % len(lights)]) if on else mix(glass))

        around(d, go, x, w + 8)


def over(sheet, im):
    b = np.asarray(im).astype(float)
    a = b[..., 3:] / 255
    sheet.rgb = lerp(sheet.rgb, b[..., :3], a)
    sheet.a = np.maximum(sheet.a, a[..., 0])


def finish(sheet, name, q, base):
    im = sheet.image().filter(ImageFilter.GaussianBlur(0.8))
    a = im.getchannel("A")
    im = bleed(im, base).resize((2048, 512), Image.LANCZOS)
    im.putalpha(a.resize((2048, 512), Image.LANCZOS).point(lambda v: 255 if v > 127 else 0))
    save(im, name, q)


def town_view(night):
    s = Sheet("#8fa3d6" if night else "#cfe6ee")
    P = (
        dict(m0="#8fa3d6", m1="#7f94cb", far="#6377b4", b0="#5a6cab", b1="#8393cc", g="#4b5fa0", haze="#7f93cf", t=["#3f6a86", "#4a7a8c", "#386078"], ground=("#4a7186", "#5d7f98"),
             w=["#54659f", "#4b5c98", "#6272aa", "#5c6aa2", "#6d7ab0"], glass="#7384bd", lights=["#ffe3a0", "#ffd27a", "#fff0c4", "#ffc98a"])
        if night
        else dict(m0="#b9dbe6", m1="#d9edf0", far="#c9e2ec", g="#8fc6dd", haze="#e3f3fa", t=["#86c47c", "#9ad184", "#74b783", "#a8d98a"], ground=("#a5d48a", "#c0e09c"),
                  w=["#fff3df", "#f6e2cc", "#e3edf3", "#fbe0d6", "#eef0e4", "#d8e7f1"], glass="#94c7e0", lights=None)
    )
    s.land(560 + wave(5, [(2, 26), (3, 20), (7, 13), (13, 6), (29, 2)]), P["m0"], P["m1"], 180, 1, 0.012)
    s.land(622 + wave(9, [(1, 16), (4, 18), (9, 9), (17, 4), (41, 1.6)]), "#7d93cc" if night else "#a5d2d0", "#8ea2d6" if night else "#d3ebe6", 160, 2, 0.016)
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    city(im, 3, 800, 120, 48, 300, P["w"], P["glass"], P["haze"], 0.52 if not night else 0.35, P["lights"])
    over(s, im)
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    grove(im, 21, np.full(HW, 806.0), 90, 26, P["t"])
    city(im, 8, 868, 96, 62, 250, P["w"], P["glass"], P["haze"], 0.24 if not night else 0.12, P["lights"], 0.45)
    grove(im, 22, np.full(HW, 884.0), 120, 30, P["t"])
    over(s, im)
    s.land(900 + wave(12, [(3, 6), (8, 5), (21, 3)]), P["ground"][0], P["ground"][1], 120, 6, 0.03)
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    grove(im, 23, np.full(HW, 934.0), 64, 36, P["t"])
    over(s, im)
    finish(s, "horizon-night" if night else "horizon-day", 74, (150, 180, 200) if not night else (90, 110, 170))


def cedars(im, seed, line, n, size, colors):
    """杉の 森の 線（細い 三角の ならび）。"""
    r = np.random.default_rng(seed)
    d = ImageDraw.Draw(im)
    for i in range(n):
        x = (i + r.random()) / n * HW
        h = size * (0.7 + r.random() * 0.7)
        y = line[int(x) % HW] + size * 0.5
        c = hexc(colors[int(r.random() * len(colors))]) * (0.95 + r.random() * 0.1)
        for px in (x, x - HW) if x + h > HW else (x, x + HW) if x < h else (x,):
            for j in range(4):
                q = j / 4
                w = h * 0.3 * (0.34 + q * 0.8)
                yy = y - h * (1 - q * 0.72)
                d.polygon([(px, yy), (px - w, yy + h * 0.4), (px + w, yy + h * 0.4)], fill=tuple(int(v) for v in np.clip(c * (1.08 - q * 0.12), 0, 255)) + (255,))


def satoyama():
    s = Sheet("#bcdcea")
    s.land(540 + wave(31, [(2, 40), (3, 30), (5, 18), (11, 7), (23, 3)]), "#bcdcea", "#dcf0f3", 200, 1, 0.012)
    s.land(610 + wave(32, [(1, 26), (4, 32), (7, 14), (17, 6), (37, 2)]), "#a3d0cf", "#cfeae2", 190, 2, 0.018)
    line = 688 + wave(33, [(2, 34), (5, 22), (9, 10), (21, 4)])
    s.land(line, "#86bfa6", "#b4dcc2", 170, 3, 0.03)
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    cedars(im, 41, line, 300, 44, ["#86bfa6", "#93c9ab", "#7fb8a4"])
    over(s, im)
    line = 776 + wave(34, [(3, 30), (4, 18), (11, 9), (25, 4)])
    s.land(line, "#74b488", "#a0d199", 150, 4, 0.04)
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    cedars(im, 42, line, 190, 74, ["#6fae86", "#7dba8a", "#63a383"])
    # お寺の 大きい 屋根（森の 間に 小さく）
    d = ImageDraw.Draw(im)
    for tx in (1180,):
        by = line[tx] + 22
        d.rectangle([tx - 58, by - 26, tx + 58, by + 40], fill=(214, 186, 160, 255))
        for k in range(-4, 5):
            d.rectangle([tx + k * 13 - 2, by - 26, tx + k * 13 + 2, by + 40], fill=(168, 122, 98, 255))
        d.polygon([(tx - 92, by - 20), (tx - 70, by - 36), (tx - 40, by - 66), (tx + 40, by - 66), (tx + 70, by - 36), (tx + 92, by - 20)], fill=(116, 138, 152, 255))
        d.rectangle([tx - 42, by - 71, tx + 42, by - 64], fill=(142, 162, 174, 255))
    grove(im, 43, line + 70, 110, 34, ["#8cc987", "#7bbd80", "#a0d58f"])
    over(s, im)
    s.land(886 + wave(35, [(2, 9), (5, 6), (13, 3)]), "#a9d88c", "#c2e39d", 120, 5, 0.03)
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    grove(im, 44, np.full(HW, 916.0), 74, 34, ["#83c37a", "#96cf86", "#74b67c"])
    over(s, im)
    finish(s, "horizon-satoyama", 74, (150, 190, 190))


# ---------------------------------------------------------------- 石垣（くり返す 模様・灰色）
def ishigaki():
    """大きさの ちがう 石を 組んだ 石垣。上下左右が つながる。"""
    N, R = 1024, np.random.default_rng(7)
    pts = []
    rows = 7
    for r in range(rows):
        x, n = R.random() * 0.1, 0
        while x < 1:
            w = 0.11 + R.random() * 0.12
            pts.append(((x + w / 2) % 1, (r + 0.5 + (R.random() - 0.5) * 0.34) / rows, 0.8 + R.random() * 0.4))
            x += w
            n += 1
    V, U = np.mgrid[0:N, 0:N] / N
    wob = lambda k: 0.007 * np.sin(math.tau * (U * k + V * 2)) + 0.005 * np.sin(math.tau * (V * k - U * 3))  # noqa: E731
    U2, V2 = U + wob(5), V + wob(7)
    d1 = np.full((N, N), 9.0)
    d2 = np.full((N, N), 9.0)
    idx = np.zeros((N, N), int)
    for k, (px, py, _) in enumerate(pts):
        du = np.abs((U2 - px + 0.5) % 1 - 0.5)
        dv = np.abs((V2 - py + 0.5) % 1 - 0.5) * 1.35
        d = (du**2.6 + dv**2.6) ** (1 / 2.6)
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        idx = np.where(near, k, idx)
        d1 = np.where(near, d, d1)
    e = d2 - d1
    t = np.array([p[2] for p in pts])[idx]
    h = np.clip(e / 0.03, 0, 1) ** 0.6
    gx = np.roll(h, 3, 1) - np.roll(h, -3, 1)
    gy = np.roll(h, 3, 0) - np.roll(h, -3, 0)
    f = np.fft.fft2(R.normal(size=(N, N)))
    q = np.hypot(np.fft.fftfreq(N)[None, :], np.fft.fftfreq(N)[:, None]) * N
    grain = np.fft.ifft2(f * np.exp(-((q / 60) ** 2))).real
    grain /= grain.std()
    a = 0.86 * (0.72 + 0.28 * t) + (gx * 0.5 + gy) * -0.16 + grain * 0.018
    a = a * (0.42 + 0.58 * np.clip(e / 0.012, 0, 1))
    a = np.clip(a * 255, 0, 255).astype(np.uint8)
    save(Image.fromarray(np.dstack([a, a, a])).resize((512, 512), Image.LANCZOS), "ishigaki", 62)


# ---------------------------------------------------------------- 港の むこう岸（2048x512・横に つながる・下の はしが 海の 面）
def port():
    s = Sheet("#cfe6ee")
    s.land(600 + wave(51, [(2, 34), (3, 26), (7, 14), (15, 6), (31, 2)]), "#a9d2d4", "#d5ebea", 210, 1, 0.012)
    s.land(690 + wave(52, [(1, 20), (4, 26), (9, 10), (19, 5), (43, 2)]), "#8fc7ae", "#c5e5cf", 190, 2, 0.022)
    walls = ["#fff3df", "#f6e2cc", "#e3edf3", "#fbe0d6", "#eef0e4", "#d8e7f1"]
    im = Image.new("RGBA", (HW, HH), (0, 0, 0, 0))
    city(im, 13, 930, 120, 50, 250, walls, "#94c7e0", "#e3f3fa", 0.42)
    grove(im, 61, np.full(HW, 936.0), 90, 22, ["#86c47c", "#9ad184", "#74b783"])
    city(im, 18, 966, 70, 66, 190, walls, "#8fc6dd", "#e3f3fa", 0.14, None, 0.25)
    d = ImageDraw.Draw(im)
    # 赤い 塔（まん中が 細い 骨組み）
    tx, y0, y1 = 1230, 560, 968
    prof = lambda t: 17 + 30 * abs(t - 0.42) ** 1.35 * 1.7  # noqa: E731
    pts = [(tx - prof(t), y0 + (y1 - y0) * t) for t in np.linspace(0, 1, 30)]
    pts += [(tx + prof(t), y0 + (y1 - y0) * t) for t in np.linspace(1, 0, 30)]
    d.polygon(pts, fill=(244, 128, 104, 255))
    for k in range(-7, 8):
        for q in (-1, 1):
            d.line([(tx + k / 7 * prof(t) * (1 - 0.0 * q), y0 + (y1 - y0) * t) for t in np.linspace(0, 1, 30)], fill=(216, 72, 56, 255), width=3)
    for t in np.linspace(0.04, 0.96, 13):
        w = prof(t)
        d.line([(tx - w, y0 + (y1 - y0) * t), (tx + w, y0 + (y1 - y0) * t)], fill=(255, 236, 226, 255), width=4)
    d.rounded_rectangle([tx - 34, y0 - 26, tx + 34, y0 + 8], 6, fill=(255, 250, 244, 255))
    d.rectangle([tx - 34, y0 - 14, tx + 34, y0 - 4], fill=(134, 190, 214, 255))
    d.rectangle([tx - 2, y0 - 70, tx + 2, y0 - 24], fill=(226, 96, 78, 255))
    # 大きい 輪の 乗り物
    cx, cy, r = 1720, 850, 108
    for a in np.linspace(0, math.tau, 16, endpoint=False):
        d.line([(cx, cy), (cx + math.cos(a) * r, cy + math.sin(a) * r)], fill=(232, 240, 244, 255), width=3)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 255), width=8)
    d.line([(cx, cy), (cx - 58, 972)], fill=(214, 226, 232, 255), width=8)
    d.line([(cx, cy), (cx + 58, 972)], fill=(214, 226, 232, 255), width=8)
    for i, a in enumerate(np.linspace(0, math.tau, 16, endpoint=False)):
        x, y = cx + math.cos(a) * r, cy + math.sin(a) * r
        d.ellipse([x - 11, y - 7, x + 11, y + 15], fill=[(255, 150, 130, 255), (255, 208, 110, 255), (134, 204, 228, 255), (160, 214, 140, 255)][i % 4])
    # 荷物を つる クレーン（赤と 白）
    for x, k in ((2560, 1.0), (2740, 0.92), (2900, 1.08), (3560, 0.95), (3700, 1.0)):
        c = (232, 116, 92, 255) if k != 1.0 else (240, 246, 248, 255)
        b = 974
        for ox in (-34, 34):
            d.rectangle([x + ox * k - 6, b - 190 * k, x + ox * k + 6, b], fill=c)
        d.rectangle([x - 150 * k, b - 196 * k, x + 74 * k, b - 182 * k], fill=c)
        d.polygon([(x - 8, b - 280 * k), (x + 8, b - 280 * k), (x + 34 * k, b - 190 * k), (x - 34 * k, b - 190 * k)], outline=c, width=6)
        d.line([(x, b - 278 * k), (x - 146 * k, b - 192 * k)], fill=c, width=5)
        for q in range(6):
            col = [(236, 126, 96, 255), (108, 170, 206, 255), (246, 206, 120, 255), (140, 196, 160, 255)][(q + int(x)) % 4]
            d.rectangle([x + 90 + (q % 3) * 46, b - 26 - (q // 3) * 26, x + 132 + (q % 3) * 46, b - 2 - (q // 3) * 26], fill=col)
    # 岸の かべと 白い 船
    d.rectangle([0, 972, HW, 1000], fill=(226, 222, 212, 255))
    d.rectangle([0, 998, HW, HH], fill=(176, 186, 188, 255))
    for x in range(0, HW, 64):
        d.rectangle([x, 1000, x + 3, HH], fill=(158, 170, 174, 255))
    for x, k in ((560, 1.0), (3180, 0.8)):
        d.polygon([(x - 210 * k, 944), (x + 200 * k, 944), (x + 240 * k, 916), (x + 236 * k, HH), (x - 200 * k, HH)], fill=(255, 255, 255, 255))
        d.rectangle([x - 206 * k, 986, x + 236 * k, HH], fill=(74, 128, 176, 255))
        for j in range(3):
            d.rounded_rectangle([x - (170 - j * 26) * k, 944 - (j + 1) * 24 * k, x + (150 - j * 40) * k, 946 - j * 24 * k], 4, fill=(250, 252, 252, 255))
            for q in range(int(24 - j * 5)):
                wx = x - (158 - j * 26) * k + q * 12 * k
                d.rectangle([wx, 928 - j * 24 * k - 2, wx + 7 * k, 937 - j * 24 * k], fill=(120, 176, 204, 255))
        d.polygon([(x - 90 * k, 872 - 30 * k), (x - 44 * k, 872 - 30 * k), (x - 36 * k, 880), (x - 96 * k, 880)], fill=(240, 130, 104, 255))
    over(s, im)
    finish(s, "horizon-port", 74, (180, 205, 210))


# ---------------------------------------------------------------- 祭りの 絵（1024x512・4×2ます・すける）
def outline(cell, w, color=(255, 252, 244)):
    """まわりに 白い ふちを つける（布に そめた 絵の ように）。"""
    a = cell.getchannel("A").filter(ImageFilter.MaxFilter(w * 2 + 1)).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 90 else 0)
    base = Image.new("RGBA", cell.size, color + (255,))
    base.putalpha(a)
    base.alpha_composite(cell)
    return base


def matsuri_art():
    ink = (74, 48, 46, 255)
    cells = []

    def new():
        im = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        return im, ImageDraw.Draw(im)

    # 0 たこ
    im, d = new()
    red, hi = (238, 92, 72, 255), (252, 140, 112, 255)
    for i, (x, bend) in enumerate(((180, -80), (270, -40), (384, 0), (498, 40), (588, 80))):
        pts = [(384 + (x - 384) * 0.5 + (x - 384) * 0.75 * t + bend * math.sin(t * 3.0), 430 + 210 * t - 50 * math.sin(t * math.pi) * abs(bend) / 60) for t in np.linspace(0, 1, 14)]
        for j, (px, py) in enumerate(pts):
            r = 50 - j * 2.0
            d.ellipse([px - r, py - r, px + r, py + r], fill=red)
        d.ellipse([pts[-1][0] - 13, pts[-1][1] - 4, pts[-1][0] + 13, pts[-1][1] + 22], fill=(255, 214, 196, 255))
    d.ellipse([190, 110, 578, 500], fill=red)
    d.ellipse([240, 140, 420, 280], fill=hi)
    d.rounded_rectangle([196, 190, 572, 250], 26, fill=(255, 250, 240, 255))
    for x in range(214, 560, 46):
        d.ellipse([x, 206, x + 26, 232], fill=(88, 140, 206, 255))
    d.polygon([(560, 206), (664, 168), (640, 226), (672, 276), (560, 240)], fill=(255, 250, 240, 255))
    for x in (306, 462):
        d.ellipse([x - 40, 300, x + 40, 392], fill=(255, 255, 255, 255))
        d.ellipse([x - 20, 324, x + 22, 376], fill=ink)
        d.ellipse([x - 8, 330, x + 8, 346], fill=(255, 255, 255, 255))
    d.ellipse([352, 390, 416, 452], fill=(206, 62, 50, 255))
    d.ellipse([368, 406, 400, 438], fill=ink)
    cells.append(outline(im, 16))
    # 1 かき氷
    im, d = new()
    for x, y, r in ((384, 230, 130), (290, 330, 110), (478, 330, 110), (384, 340, 130)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(246, 252, 255, 255))
    d.pieslice([230, 84, 538, 400], 180, 360, fill=(240, 78, 96, 255))
    for x, y, r in ((276, 244, 46), (354, 262, 52), (440, 256, 50), (506, 240, 36)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(240, 78, 96, 255))
    d.arc([270, 116, 420, 300], 180, 260, fill=(255, 168, 176, 255), width=18)
    d.polygon([(190, 410), (578, 410), (500, 660), (268, 660)], fill=(120, 196, 232, 255))
    d.polygon([(190, 410), (300, 410), (330, 660), (268, 660)], fill=(172, 224, 244, 255))
    d.rounded_rectangle([172, 384, 596, 430], 20, fill=(255, 255, 255, 255))
    for i in range(3):
        d.arc([240 + i * 84, 500, 324 + i * 84, 570], 180, 360, fill=(255, 255, 255, 255), width=14)
    d.line([(500, 250), (600, 90)], fill=(255, 206, 92, 255), width=24)
    d.ellipse([456, 60, 516, 120], fill=(240, 78, 96, 255))
    cells.append(outline(im, 16))
    # 2 水ヨーヨー
    im, d = new()
    for cx, cy, r, c in ((290, 470, 170, (92, 150, 222, 255)), (500, 420, 160, (240, 104, 136, 255))):
        d.line([(cx, cy - r), (cx + 30, cy - r - 150)], fill=(255, 236, 190, 255), width=12)
        d.ellipse([cx - 10, cy - r - 210, cx + 70, cy - r - 130], outline=(255, 236, 190, 255), width=14)
        ball = Image.new("L", (C, C), 0)
        ImageDraw.Draw(ball).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
        art = Image.new("RGBA", (C, C), c)
        q = ImageDraw.Draw(art)
        for k, col in ((-0.45, (255, 255, 255, 255)), (0.05, (255, 222, 120, 255)), (0.5, (255, 255, 255, 255))):
            q.arc([cx - r * 1.5, cy + k * r - 60, cx + r * 1.5, cy + k * r + 60], 0, 180, fill=col, width=18)
        for a in range(6):
            q.ellipse([cx - r + a * r * 0.4, cy - 10 + (a % 2) * 30, cx - r + a * r * 0.4 + 26, cy + 16 + (a % 2) * 30], fill=(255, 255, 255, 255))
        art.putalpha(ball)
        im.alpha_composite(art)
        d.ellipse([cx - r * 0.62, cy - r * 0.72, cx - r * 0.2, cy - r * 0.42], fill=(255, 255, 255, 230))
    cells.append(outline(im, 16))
    # 3 鉄板の 焼きそば
    im, d = new()
    r = np.random.default_rng(4)
    d.rounded_rectangle([90, 470, 678, 570], 40, fill=(84, 88, 98, 255))
    d.rounded_rectangle([90, 470, 678, 500], 14, fill=(126, 132, 144, 255))
    for i in range(3):
        d.polygon([(210 + i * 150, 670), (180 + i * 150, 610), (214 + i * 150, 574), (250 + i * 150, 616)], fill=(255, 150, 70, 255))
    d.ellipse([170, 270, 598, 520], fill=(196, 124, 62, 255))
    for i in range(70):
        x, y = 190 + r.random() * 330, 300 + r.random() * 150
        a = r.random() * 200
        d.arc([x, y, x + 90, y + 60], a, a + 170, fill=[(232, 172, 96, 255), (176, 104, 50, 255), (244, 194, 120, 255)][i % 3], width=13)
    for i in range(9):
        x, y = 220 + r.random() * 290, 300 + r.random() * 130
        d.rounded_rectangle([x, y, x + 52, y + 24], 10, fill=[(150, 206, 110, 255), (240, 96, 84, 255), (255, 170, 160, 255)][i % 3])
    for x in (300, 384, 468):
        d.line([(x + 22 * math.sin(t * 6), 240 - t * 130) for t in np.linspace(0, 1, 16)], fill=(255, 255, 255, 255), width=20)
    cells.append(outline(im, 14))
    # 4 りんごあめ
    im, d = new()
    for cx, cy, rr, a in ((276, 280, 128, -0.22), (492, 250, 128, 0.2)):
        ex, ey = cx - math.sin(a) * 440, cy + math.cos(a) * 440
        d.line([(cx, cy), (ex, ey)], fill=(240, 208, 150, 255), width=26)
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(224, 44, 52, 255))
        d.ellipse([cx - rr * 0.94, cy - rr * 0.2, cx + rr * 0.94, cy + rr * 0.96], fill=(196, 28, 44, 255))
        d.ellipse([cx - rr * 0.8, cy - rr * 0.8, cx + rr * 0.8, cy + rr * 0.72], fill=(236, 58, 62, 255))
        d.ellipse([cx - rr * 0.6, cy - rr * 0.66, cx - rr * 0.1, cy - rr * 0.24], fill=(255, 206, 200, 255))
        d.polygon([(cx + 6, cy - rr + 8), (cx + 74, cy - rr - 60), (cx + 92, cy - rr - 6)], fill=(110, 178, 88, 255))
    cells.append(outline(im, 16))
    # 5 わたあめ
    im, d = new()
    d.line([(384, 400), (384, 700)], fill=(244, 222, 170, 255), width=28)
    for x, y, q, c in ((384, 330, 200, (255, 190, 214, 255)), (250, 300, 120, (255, 206, 226, 255)), (520, 310, 120, (252, 178, 208, 255)), (384, 190, 130, (255, 216, 232, 255)), (290, 200, 92, (206, 228, 255, 255)), (480, 208, 92, (255, 228, 240, 255)), (330, 400, 100, (206, 228, 255, 255)), (450, 410, 96, (255, 200, 222, 255))):
        d.ellipse([x - q, y - q, x + q, y + q], fill=c)
    for x, y, q in ((300, 260, 50), (430, 180, 60), (480, 320, 56), (330, 380, 44)):
        d.arc([x - q, y - q, x + q, y + q], 150, 400, fill=(255, 244, 250, 255), width=14)
    cells.append(outline(im, 16))
    # 6 湯気
    v, u = np.mgrid[0:C, 0:C] / C
    a = np.zeros((C, C))
    for x0, ph, k, w in ((0.34, 0.2, 5.4, 0.052), (0.52, 1.9, 4.6, 0.062), (0.68, 3.4, 5.9, 0.046)):
        t = 1 - v
        cx = x0 + 0.075 * np.sin(t * k + ph) * (0.4 + t)
        ww = w * (0.5 + t * 1.3)
        a = np.maximum(a, np.exp(-((u - cx) / ww) ** 2) * np.clip(t / 0.18, 0, 1) * np.clip((1 - t) / 0.55, 0, 1) ** 1.2)
    st = np.zeros((C, C, 4))
    st[..., :3] = 255
    st[..., 3] = a * 215
    cells.append(Image.fromarray(st.astype(np.uint8), "RGBA"))
    # 7 丸い 明かり
    q = np.clip(1 - np.hypot(u - 0.5, v - 0.5) / 0.47, 0, 1)
    gl = np.zeros((C, C, 4))
    gl[..., :3] = (255, 214, 140)
    gl[..., 3] = q**2.1 * 235
    cells.append(Image.fromarray(gl.astype(np.uint8), "RGBA"))
    sheet = Image.new("RGBA", (C * 4, C * 2), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        sheet.paste(c, ((i % 4) * C, (i // 4) * C))
    a = sheet.getchannel("A")
    sheet = bleed(sheet, (255, 246, 230))
    sheet.putalpha(a)
    save(sheet.resize((1024, 512), Image.LANCZOS), "matsuri-art", 72, 100)


# ---------------------------------------------------------------- 店の 中・部屋の 中
def room_base(w, h, wall0, wall1, floor0, floor1, line, light):
    """かべと 床の 色の 変化に、電気の 明かりを 足す。light = [(x, y, 半径), …]（0〜1）。"""
    v, u = np.mgrid[0:h, 0:w].astype(float)
    v /= h
    u /= w
    k = np.clip(v / line, 0, 1)[..., None]
    a = lerp(hexc(wall0), hexc(wall1), k)
    q = np.clip((v - line) / (1 - line), 0, 1)[..., None]
    a = np.where((v > line)[..., None], lerp(hexc(floor0), hexc(floor1), q), a)
    for x, y, r in light:
        g = np.exp(-(((u - x) * w / h) ** 2 + (v - y) ** 2) / r**2)[..., None]
        a = a + (np.array([255, 236, 190]) - a) * g * 0.75
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert("RGBA")


def lantern(d, x, y, r, c=(226, 64, 52)):
    d.line([(x, y - r * 2.4), (x, y - r)], fill=(120, 74, 50, 255), width=max(2, int(r * 0.08)))
    d.ellipse([x - r * 1.15, y - r, x + r * 1.15, y + r], fill=c + (255,))
    for k in (-0.75, -0.38, 0, 0.38, 0.75):
        w = r * 1.15 * abs(k)
        d.arc([x - w, y - r, x + w, y + r], 90, 270) if k < 0 else None
        d.ellipse([x - w, y - r, x + w, y + r], outline=(248, 126, 88, 255), width=max(1, int(r * 0.05)))
    for s in (-1, 1):
        d.rounded_rectangle([x - r * 0.5, y + s * r - r * 0.14, x + r * 0.5, y + s * r + r * 0.14], r * 0.08, fill=(246, 200, 96, 255))
    d.line([(x, y + r * 1.1), (x, y + r * 1.9)], fill=(246, 200, 96, 255), width=max(3, int(r * 0.22)))


def steamers(d, x, y, r, n):
    """せいろの 山（y は 下の はし）。"""
    h = r * 0.52
    for i in range(n):
        yy = y - i * h
        d.rounded_rectangle([x - r, yy - h, x + r, yy], r * 0.08, fill=(222, 178, 112, 255))
        d.rectangle([x - r, yy - h * 0.62, x + r, yy - h * 0.46], fill=(178, 128, 72, 255))
        d.rectangle([x - r * 0.96, yy - h * 0.96, x + r * 0.96, yy - h * 0.86], fill=(244, 212, 154, 255))
    d.ellipse([x - r * 0.98, y - n * h - r * 0.16, x + r * 0.98, y - n * h + r * 0.16], fill=(240, 208, 150, 255))
    d.ellipse([x - r * 0.2, y - n * h - r * 0.24, x + r * 0.2, y - n * h - r * 0.04], fill=(190, 140, 84, 255))


def shops():
    W, H = 1024, 768
    out = Image.new("RGBA", (W * 2, H * 2))
    r = np.random.default_rng(11)
    # 0 まんじゅうの 店（せいろの 山）
    a = room_base(W, H, "#e8935a", "#ffd79a", "#a8623e", "#c87a4c", 0.72, [(0.3, 0.18, 0.4), (0.72, 0.18, 0.4)])
    d = ImageDraw.Draw(a)
    for y in (0.3, 0.5):
        d.rectangle([60, y * H, W - 60, y * H + 16], fill=(142, 78, 48, 255))
        for x in range(90, W - 90, 74):
            if r.random() < 0.85:
                c = [(250, 236, 206), (232, 108, 84), (120, 172, 158), (246, 196, 96)][int(r.random() * 4)]
                h = 50 + r.random() * 50
                d.rounded_rectangle([x, y * H - h, x + 50, y * H], 10, fill=c + (255,))
                d.rectangle([x + 6, y * H - h * 0.6, x + 44, y * H - h * 0.4], fill=(255, 250, 236, 255))
    for x, n in ((200, 4), (420, 3), (640, 5), (850, 3)):
        steamers(d, x, 690, 96, n)
    d.rectangle([0, 684, W, H], fill=(176, 70, 52, 255))
    d.rectangle([0, 684, W, 704], fill=(246, 204, 118, 255))
    for x in range(60, W, 130):
        d.ellipse([x, 612, x + 92, 690], fill=(255, 252, 244, 255))
        d.arc([x + 26, 616, x + 66, 650], 0, 180, fill=(226, 214, 196, 255), width=5)
    for x in (150, 512, 874):
        lantern(d, x, 120, 62)
    out.paste(a, (0, 0))
    # 1 お茶の 店（缶の たな）
    a = room_base(W, H, "#b9784c", "#f0bd80", "#8a5236", "#a86642", 0.86, [(0.5, 0.12, 0.6)])
    d = ImageDraw.Draw(a)
    tins = [(222, 74, 60), (62, 132, 118), (240, 188, 84), (246, 232, 204), (52, 90, 128), (176, 88, 60)]
    for j in range(4):
        y = 180 + j * 138
        d.rectangle([40, y - 118, W - 40, y], fill=(150, 88, 54, 120))
        for x in range(62, W - 90, 66):
            c = tins[int(r.random() * 6)]
            h = 76 + int(r.random() * 3) * 10
            d.rounded_rectangle([x, y - h, x + 54, y], 8, fill=c + (255,))
            d.rounded_rectangle([x + 4, y - h, x + 14, y], 4, fill=tuple(min(255, int(v * 1.2)) for v in c) + (255,))
            d.rounded_rectangle([x + 2, y - h - 10, x + 52, y - h + 8], 6, fill=(250, 218, 132, 255))
            d.ellipse([x + 14, y - h * 0.62, x + 42, y - h * 0.62 + 28], fill=(255, 250, 236, 255))
        d.rectangle([30, y, W - 30, y + 18], fill=(122, 68, 42, 255))
    d.rectangle([0, 640, W, H], fill=(128, 66, 42, 255))
    d.rectangle([0, 628, W, 650], fill=(224, 166, 100, 255))
    for x, c in ((180, (246, 246, 238)), (300, (110, 170, 150)), (560, (246, 246, 238)), (760, (222, 90, 72))):
        d.ellipse([x - 50, 560, x + 50, 634], fill=c + (255,))
        d.ellipse([x - 12, 542, x + 12, 566], fill=c + (255,))
        d.arc([x + 34, 574, x + 82, 620], 250, 110, fill=c + (255,), width=12)
    for x in (120, W - 120):
        lantern(d, x, 96, 54)
    out.paste(a, (W, 0))
    # 2 食事の 店（丸い テーブル）
    a = room_base(W, H, "#d2553f", "#f2a06a", "#b86c44", "#d6925c", 0.62, [(0.26, 0.24, 0.36), (0.76, 0.24, 0.36)])
    d = ImageDraw.Draw(a)
    for x in range(80, W, 216):
        d.rounded_rectangle([x, 110, x + 150, 430], 12, fill=(246, 206, 128, 255))
        d.rounded_rectangle([x + 12, 122, x + 138, 418], 8, fill=(255, 240, 204, 255))
        for k in range(1, 4):
            d.line([(x + 12 + k * 31, 122), (x + 12 + k * 31, 418)], fill=(196, 84, 56, 255), width=7)
            d.line([(x + 12, 122 + k * 74), (x + 138, 122 + k * 74)], fill=(196, 84, 56, 255), width=7)
    d.rectangle([0, 440, W, 476], fill=(150, 62, 44, 255))
    for cx, cy, k in ((270, 640, 1.0), (770, 620, 0.9)):
        for sx in (-1, 1):
            d.rounded_rectangle([cx + sx * 216 * k - 40, cy - 110, cx + sx * 216 * k + 40, cy + 130], 14, fill=(140, 58, 42, 255))
        d.rectangle([cx - 16, cy, cx + 16, cy + 140], fill=(120, 54, 40, 255))
        d.ellipse([cx - 210 * k, cy - 56, cx + 210 * k, cy + 56], fill=(172, 60, 48, 255))
        d.ellipse([cx - 200 * k, cy - 60, cx + 200 * k, cy + 40], fill=(255, 248, 234, 255))
        d.ellipse([cx - 104 * k, cy - 40, cx + 104 * k, cy + 14], fill=(226, 190, 138, 255))
        for i in range(7):
            an = i / 7 * math.tau
            x, y = cx + math.cos(an) * 146 * k, cy - 10 + math.sin(an) * 34
            d.ellipse([x - 30, y - 13, x + 30, y + 13], fill=(255, 255, 255, 255))
            d.ellipse([x - 20, y - 10, x + 20, y + 7], fill=[(240, 128, 76, 255), (150, 196, 108, 255), (246, 204, 98, 255)][i % 3])
        steamers(d, cx, cy, 44, 2)
    for x in (270, 520, 770):
        lantern(d, x, 90, 66)
    out.paste(a, (0, H))
    # 3 おみやげの 店（おうぎ・かざり・つぼ）
    a = room_base(W, H, "#c9874e", "#ffdc9c", "#a56a42", "#c08450", 0.8, [(0.2, 0.2, 0.36), (0.55, 0.2, 0.36), (0.88, 0.2, 0.3)])
    d = ImageDraw.Draw(a)
    for x, c in ((190, (226, 70, 58)), (500, (44, 134, 126)), (820, (240, 178, 66))):
        for k in range(12):
            t0 = math.pi + k / 12 * math.pi
            t1 = math.pi + (k + 1) / 12 * math.pi
            q = 1.0 if k % 2 else 0.86
            d.polygon([(x, 300), (x + math.cos(t0) * 128, 300 + math.sin(t0) * 128), (x + math.cos(t1) * 128, 300 + math.sin(t1) * 128)], fill=tuple(int(v * q) for v in c) + (255,))
        d.pieslice([x - 48, 252, x + 48, 348], 180, 360, fill=(250, 224, 160, 255))
    for j, y in enumerate((452, 612)):
        d.rectangle([40, y, W - 40, y + 18], fill=(128, 70, 44, 255))
        for i, x in enumerate(range(100, W - 60, 118)):
            c = [(74, 128, 186), (250, 246, 236), (226, 88, 70), (92, 164, 132), (246, 198, 96)][(i * 3 + j) % 5]
            if (i + j) % 3 == 0:
                d.ellipse([x - 40, y - 96, x + 40, y], fill=c + (255,))
                d.rounded_rectangle([x - 17, y - 122, x + 17, y - 84], 6, fill=c + (255,))
                d.ellipse([x - 20, y - 66, x + 20, y - 30], fill=(255, 250, 240, 255))
            elif (i + j) % 3 == 1:
                d.rounded_rectangle([x - 40, y - 74, x + 40, y], 8, fill=c + (255,))
                d.rectangle([x - 8, y - 74, x + 8, y], fill=(250, 216, 126, 255))
            else:
                lantern(d, x, y - 48, 34, c if c[0] > 200 else (226, 88, 70))
    d.rectangle([0, 700, W, H], fill=(162, 66, 50, 255))
    out.paste(a, (W, H))
    save(out.convert("RGB").resize((1024, 768), Image.LANCZOS), "chinatown-shops", 62)


def rooms():
    W, H = 1024, 1024
    out = Image.new("RGBA", (W * 2, H))
    # 0 アパートの 玄関ホール
    a = room_base(W, H, "#f3dfbf", "#fff0d2", "#c9a27c", "#e0c09a", 0.74, [(0.5, 0.1, 0.34)])
    d = ImageDraw.Draw(a)
    vx, vy = 512, 520
    bx0, by0, bx1, by1 = 250, 190, 774, 760
    d.polygon([(0, 0), (W, 0), (bx1, by0), (bx0, by0)], fill=(255, 250, 238, 255))
    d.polygon([(0, 0), (bx0, by0), (bx0, by1), (0, H)], fill=(238, 212, 176, 255))
    d.polygon([(W, 0), (bx1, by0), (bx1, by1), (W, H)], fill=(230, 202, 166, 255))
    d.rectangle([bx0, by0, bx1, by1], fill=(250, 232, 200, 255))
    d.polygon([(0, H), (W, H), (bx1, by1), (bx0, by1)], fill=(214, 184, 150, 255))
    for k in range(-9, 10):
        d.line([(vx + k * 58, by1), (vx + k * 118, H)], fill=(190, 156, 122, 255), width=3)
    for t in (0.1, 0.24, 0.44, 0.7):
        y = by1 + (H - by1) * t
        d.line([(bx0 * (1 - t), y), (W - (W - bx1) * (1 - t), y)], fill=(190, 156, 122, 255), width=3)
    for x0, x1, s in ((0, bx0, 1), (bx1, W, -1)):  # 横の かべの 板
        d.polygon([(x0, H if s == 1 else by1), (x1, by1 if s == 1 else H), (x1, 560 if s == 1 else 640), (x0, 640 if s == 1 else 560)], fill=(178, 124, 84, 255))
    d.ellipse([400, 60, 624, 120], fill=(255, 255, 246, 255))
    # 階段と 戸
    d.rounded_rectangle([530, 330, 720, by1], 8, fill=(150, 104, 74, 255))
    d.rounded_rectangle([546, 346, 704, by1], 6, fill=(188, 134, 94, 255))
    d.rounded_rectangle([570, 380, 680, 560], 6, fill=(226, 240, 244, 255))
    d.ellipse([674, 580, 694, 600], fill=(246, 214, 130, 255))
    for i in range(12):
        x, y = 290 + (i % 3) * 70, 350 + (i // 3) * 58
        d.rounded_rectangle([x, y, x + 62, y + 50], 5, fill=(196, 208, 214, 255), outline=(140, 156, 166, 255), width=3)
        d.rectangle([x + 10, y + 10, x + 52, y + 15], fill=(96, 110, 120, 255))
        d.ellipse([x + 42, y + 28, x + 53, y + 39], fill=(240, 200, 110, 255))
    d.rounded_rectangle([302, 640, 382, by1 + 20], 10, fill=(250, 248, 240, 255))
    for i in range(13):
        an = -math.pi / 2 + (i - 6) * 0.2
        d.line([(342, 646), (342 + math.cos(an) * 104, 640 + math.sin(an) * 120)], fill=[(98, 168, 100, 255), (126, 192, 114, 255)][i % 2], width=22)
    d.rounded_rectangle([430, 800, 830, 930], 16, fill=(168, 88, 70, 255))
    d.rounded_rectangle([450, 814, 810, 916], 10, outline=(232, 196, 150, 255), width=5)
    out.paste(a, (0, 0))
    # 1 自分の 部屋（夕方の あたたかい 電気）
    a = room_base(W, H, "#f7d6a2", "#ffe9c4", "#c08a5c", "#d8a878", 0.78, [(0.62, 0.16, 0.42)])
    d = ImageDraw.Draw(a)
    d.rectangle([0, 780, W, 800], fill=(166, 112, 76, 255))
    # 本だな
    d.rounded_rectangle([70, 230, 330, 800], 10, fill=(164, 108, 70, 255))
    r = np.random.default_rng(5)
    for j in range(4):
        y = 250 + j * 136
        d.rectangle([88, y, 312, y + 118], fill=(214, 158, 108, 255))
        x = 94
        while x < 292:
            w = 14 + r.random() * 16
            h = 74 + r.random() * 36
            d.rectangle([x, y + 118 - h, x + w, y + 118], fill=[(226, 98, 82, 255), (84, 146, 188, 255), (246, 202, 104, 255), (118, 178, 132, 255), (250, 244, 230, 255)][int(r.random() * 5)])
            x += w + 2
            if r.random() < 0.12:
                x += 34
    # 机・パソコン・電気
    d.rounded_rectangle([390, 590, 700, 616], 6, fill=(178, 118, 76, 255))
    for x in (404, 676):
        d.rectangle([x, 616, x + 14, 800], fill=(150, 98, 64, 255))
    d.rounded_rectangle([470, 440, 640, 556], 10, fill=(70, 80, 94, 255))
    d.rounded_rectangle([480, 450, 630, 546], 5, fill=(150, 214, 238, 255))
    d.polygon([(480, 546), (540, 486), (576, 520), (600, 498), (630, 546)], fill=(120, 190, 150, 255))
    d.rectangle([545, 556, 565, 592], fill=(70, 80, 94, 255))
    d.line([(420, 590), (420, 500), (452, 462)], fill=(96, 106, 118, 255), width=8)
    d.polygon([(436, 440), (484, 470), (450, 500)], fill=(240, 110, 86, 255))
    d.rounded_rectangle([500, 650, 600, 760], 16, fill=(92, 140, 176, 255))
    d.rectangle([544, 756, 556, 812], fill=(80, 90, 104, 255))
    # かべの 時計と、山の 絵
    d.ellipse([400, 200, 510, 310], fill=(255, 255, 250, 255), outline=(186, 124, 82, 255), width=10)
    d.line([(455, 255), (455, 222)], fill=(74, 60, 56, 255), width=6)
    d.line([(455, 255), (480, 268)], fill=(74, 60, 56, 255), width=6)
    d.rounded_rectangle([600, 190, 850, 370], 6, fill=(255, 252, 244, 255))
    d.rectangle([614, 204, 836, 356], fill=(168, 218, 240, 255))
    d.polygon([(630, 356), (720, 238), (820, 356)], fill=(104, 146, 196, 255))
    d.polygon([(695, 270), (720, 238), (748, 272), (734, 282), (720, 270), (708, 284)], fill=(255, 255, 255, 255))
    d.rectangle([614, 330, 836, 356], fill=(140, 200, 130, 255))
    # ベッド
    d.rounded_rectangle([720, 560, 760, 850], 10, fill=(158, 104, 68, 255))
    d.rounded_rectangle([740, 690, W + 20, 860], 14, fill=(250, 246, 236, 255))
    d.rounded_rectangle([760, 640, 900, 716], 26, fill=(255, 255, 255, 255))
    d.rounded_rectangle([850, 676, W + 30, 850], 20, fill=(104, 168, 178, 255))
    for x in range(880, W + 30, 56):
        d.line([(x, 680), (x - 20, 850)], fill=(140, 198, 204, 255), width=10)
    d.ellipse([400, 850, 700, 930], fill=(232, 150, 120, 255))
    d.ellipse([430, 862, 670, 918], outline=(255, 214, 180, 255), width=6)
    out.paste(a, (W, 0))
    save(out.convert("RGB").resize((1024, 512), Image.LANCZOS), "doorway-rooms", 68)


def paifang():
    """中華街の 門の はりの もよう（左右対称・横長）。"""
    W, H = 3072, 384
    a = Image.new("RGBA", (W, H), (24, 138, 132, 255))
    d = ImageDraw.Draw(a)
    gold, deep, pale = (250, 200, 92, 255), (16, 104, 108, 255), (134, 214, 200, 255)

    def swirl(x, y, s, c):
        for k, (ox, oy, q) in enumerate(((0, 0, 1), (-0.9, 0.35, 0.72), (0.95, 0.35, 0.72), (0.05, 0.6, 0.9))):
            cx, cy, rr = x + ox * s, y + oy * s, q * s
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=c, outline=gold, width=7)
            d.arc([cx - rr * 0.55, cy - rr * 0.55, cx + rr * 0.55, cy + rr * 0.55], 20, 320, fill=gold, width=7)

    def flower_at(x, y, s, c, c2):
        for ring, (n, q, col) in enumerate(((9, 1.0, c), (7, 0.66, c2), (5, 0.36, (255, 236, 220, 255)))):
            for i in range(n):
                an = i / n * math.tau + ring
                px, py, rr = x + math.cos(an) * s * q * 0.62, y + math.sin(an) * s * q * 0.62, s * q * 0.44
                d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=col, outline=(196, 52, 60, 255), width=4)
        d.ellipse([x - s * 0.16, y - s * 0.16, x + s * 0.16, y + s * 0.16], fill=gold)

    for x in range(60, W // 2, 190):
        swirl(x, 262 if (x // 190) % 2 else 130, 44, deep if (x // 190) % 2 else pale)
    for x in (270, 820, 1370):
        for s, y in ((-1, 236), (1, 150)):
            d.ellipse([x + s * 130 - 60, y - 24, x + s * 130 + 60, y + 24], fill=(104, 184, 104, 255), outline=gold, width=5)
        flower_at(x, 192, 104, (238, 92, 92, 255), (252, 148, 136, 255))
    half = a.crop((0, 0, W // 2, H))
    a.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (W // 2, 0))
    d = ImageDraw.Draw(a)
    flower_at(W // 2, 192, 128, (240, 80, 84, 255), (255, 190, 90, 255))
    for y0, y1, c in ((0, 20, gold), (20, 40, (206, 58, 44, 255)), (40, 48, gold)):
        d.rectangle([0, y0, W, y1], fill=c)
        d.rectangle([0, H - y1, W, H - y0], fill=c)
    for x in range(16, W, 48):
        for y in (30, H - 30):
            d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=gold)
    save(a.convert("RGB").resize((1024, 128), Image.LANCZOS), "paifang-paint", 74)


KINDS = {
    "horizon-port": port,
    "matsuri-art": matsuri_art,
    "chinatown-shops": shops,
    "doorway-rooms": rooms,
    "paifang-paint": paifang,
    "ishigaki": ishigaki,
    "boughs": boughs,
    "horizon-day": lambda: town_view(False),
    "horizon-night": lambda: town_view(True),
    "horizon-satoyama": satoyama,
}


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[1:] or KINDS:
        KINDS[n]()
