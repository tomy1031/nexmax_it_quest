"""
会社の 場面（s3-kaisha）の 仮の 絵を 作る。画像生成の 絵が できたら、同じ 名前・同じ 割り付けで 上書きする。

使い方:  python3 tools/textures/art_s3-kaisha.py [名前 …]
出力: public/img/tex/art/<名前>.webp
"""

import os
import random
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
IMG = os.path.join(ROOT, "public", "img")
OUT = os.path.join(IMG, "tex", "art")


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def save(im, name, quality=80, limit=60):
    path = os.path.join(OUT, f"{name}.webp")
    while True:
        im.save(path, quality=quality, method=6, alpha_quality=80)
        kb = os.path.getsize(path) / 1024
        if kb <= limit or quality < 40:
            break
        quality -= 6
    print(f"{name}: {im.size} {kb:.0f}KB q{quality}")


def cloth(shape, seed, scale):
    """水彩の むら（0 を まん中に した ゆるい ゆらぎ）。"""
    r = np.random.default_rng(seed)
    h, w = shape
    small = r.normal(size=(max(2, h // scale), max(2, w // scale)))
    im = Image.fromarray((np.clip(small * 40 + 128, 0, 255)).astype("uint8"))
    return np.asarray(im.resize((w, h), Image.BICUBIC), dtype=float) / 128 - 1


def watercolor(im, seed=5, k=0.05):
    """面に 水彩の むらと 紙の ざらつきを 足す（すける 所は そのまま）。"""
    a = np.asarray(im.convert("RGBA"), dtype=float)
    h, w = a.shape[:2]
    n = cloth((h, w), seed, 90) * k + cloth((h, w), seed + 1, 22) * k * 0.55
    n += cloth((h, w), seed + 2, 3) * k * 0.35
    a[..., :3] = np.clip(a[..., :3] * (1 + n[..., None]), 0, 255)
    return Image.fromarray(a.astype("uint8"), "RGBA")


# ── 7階の 窓から 見た 町 ──────────────────────────


def city_7f():
    W, H = 2048 * 2, 512 * 2
    HZ = int(H * 0.47)  # 地平線（目の 高さ）
    rnd = random.Random(20)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    haze = rgb("#e3eef0")

    # 遠くの 山（2つの こさ）
    for amp, base, col, sd in [(120, 0, "#b9d3d2", 1), (72, 14, "#9cc3b2", 9)]:
        r = random.Random(sd)
        ph = [r.random() * 6.28 for _ in range(5)]
        pts = []
        for x in range(0, W + 8, 8):
            u = x / W * 6.283
            y = sum(np.sin(u * f + ph[i]) / (i + 1.4) for i, f in enumerate([1, 2, 3, 5, 9]))
            pts.append((x, HZ - 26 + base - max(6, (y * 0.42 + 0.62) * amp)))
        d.polygon(pts + [(W, H), (0, H)], fill=rgb(col))
        # 山の 明るい すじ
        for x in range(0, W, 46):
            y = pts[min(len(pts) - 1, x // 8)][1]
            d.line([(x, y + 6), (x + 34, y + 40)], fill=mix(rgb(col), (255, 255, 255), 0.18), width=7)

    d.rectangle([0, HZ - 14, W, H], fill=rgb("#c8dcb4"))

    walls = ["#fff6e4", "#fbe9d2", "#f6efe6", "#f3dccb", "#e9eef0", "#f9f1dc", "#efe3d3", "#dfe9ea", "#f7d9c4"]
    roofs = ["#d9c3a5", "#cdd6d3", "#c98a6b", "#7fa6a8", "#bfcbb0", "#d8a487", "#8fb0b8"]
    glass = [rgb("#a9cfe0"), rgb("#9cc3d6"), rgb("#bcdde8")]
    trees = [rgb(c) for c in ("#7fb069", "#93c078", "#6da263", "#a7cd86", "#8fbf7f", "#b7d58d")]

    def clump(x, y, s, far):
        """まるい 木の かたまり（下が こく、左上が 明るい）。"""
        c = trees[rnd.choice([0, 0, 1, 1, 2, 3, 4, 5])]
        for dx, dy, k in [(0, 0, 1), (-0.75, 0.2, 0.75), (0.78, 0.22, 0.72), (0.1, -0.52, 0.72)]:
            r = s * k
            cx, cy = x + dx * s, y + dy * s
            d.ellipse([cx - r, cy - r * 0.9, cx + r, cy + r * 0.9], fill=mix(mix(c, (70, 104, 92), 0.2), haze, far))
            d.ellipse([cx - r * 0.86, cy - r * 0.86, cx + r * 0.66, cy + r * 0.5], fill=mix(c, haze, far))
            d.ellipse([cx - r * 0.6, cy - r * 0.68, cx + r * 0.12, cy - r * 0.02], fill=mix(mix(c, (255, 255, 225), 0.32), haze, far))

    def tower(x, ground, w, h, far, side):
        """1つの ビル（正面・よこ・屋上）。屋上は 目の 高さより 下の ときだけ 見える。"""
        c = rgb(rnd.choice(walls))
        rf = rgb(rnd.choice(roofs))
        top = ground - h
        sw = w * rnd.uniform(0.2, 0.34)
        lift = lambda y: y + (HZ - y) * 0.17
        front = mix(c, haze, far)
        shade = mix(mix(c, (150, 132, 152), 0.3), haze, far)
        x1 = x + w
        xs = x1 + sw if side > 0 else x - sw
        xe = x1 if side > 0 else x
        d.polygon([(xe, top), (xs, lift(top)), (xs, lift(ground)), (xe, ground)], fill=shade)
        for i in range(int(h)):  # 正面は 上が 明るい
            t = i / max(1, h)
            d.line([(x, top + i), (x1, top + i)], fill=mix(front, mix(shade, front, 0.55), t * 0.75))
        # 窓
        fh = max(9, (0.12 + 0.9 * (1 - far)) * 27)
        kind = rnd.randrange(3)
        n = max(2, int((h - fh * 0.6) / fh))
        g = mix(rnd.choice(glass), haze, far * 0.9)
        g2 = mix(mix(g, (120, 140, 168), 0.24), haze, far * 0.6)
        lit = mix(rgb("#ffe7ae"), haze, far * 0.8)
        cols = max(2, int(w / (fh * (1.05 if kind else 1.5))))
        for r in range(n):
            y0 = top + fh * 0.55 + r * fh
            y1 = y0 + fh * 0.52
            if y1 > ground - 2:
                break
            if kind == 0:
                d.rectangle([x + w * 0.07, y0, x1 - w * 0.07, y1], fill=g)
                d.rectangle([x + w * 0.07, y0, x1 - w * 0.07, y0 + fh * 0.1], fill=g2)
                for q in range(1, cols):
                    qx = x + w * 0.07 + w * 0.86 * q / cols
                    d.line([(qx, y0), (qx, y1)], fill=front, width=max(1, int(fh * 0.07)))
            else:
                for q in range(cols):
                    qx = x + w * 0.07 + w * 0.86 * (q + 0.16) / cols
                    qw = w * 0.86 / cols * 0.68
                    d.rectangle([qx, y0, qx + qw, y1], fill=lit if rnd.random() < 0.08 else g)
                    d.rectangle([qx, y0, qx + qw, y0 + fh * 0.09], fill=g2)
                if kind == 2:  # ベランダの 線
                    d.rectangle([x, y1 + fh * 0.07, x1, y1 + fh * 0.17], fill=mix(front, (255, 255, 255), 0.4))
            a, b = (x1, xs) if side > 0 else (xs, x)
            t0, t1 = 0.22, 0.78
            p = lambda t, y: (a + (b - a) * t, y + (lift(y) - y) * (t if side > 0 else 1 - t))
            d.polygon([p(t0, y0), p(t1, y0), p(t1, y1), p(t0, y1)], fill=mix(g, shade, 0.35))
        # 屋上
        if top > HZ + 4:
            back = lift(top)
            off = sw if side > 0 else -sw
            d.polygon([(x, top), (x1, top), (x1 + off, back), (x + off, back)], fill=mix(rf, haze, far))
            e = max(2, int(fh * 0.1))
            d.line([(x, top), (x1, top), (xs if side > 0 else x1 + off, back)], fill=mix((255, 253, 244), haze, far), width=e, joint="curve")
            if side < 0:
                d.line([(x, top), (xs, back)], fill=mix((255, 253, 244), haze, far), width=e)
            room = top - back
            if w > 70 and room > 10:
                k = rnd.randrange(4)
                bx = x + off * 0.45 + w * 0.2
                by = top - room * 0.32
                if k == 0:  # 屋上の 庭
                    for q in range(5):
                        clump(bx + q * w * 0.13, by - room * 0.1, room * 0.26 + 4, far)
                elif k == 1:  # 階段の 小屋
                    ww, hh = w * 0.3, fh * 1.1
                    d.rectangle([bx, by - hh, bx + ww, by], fill=front)
                    d.rectangle([bx + ww, by - hh, bx + ww * 1.28, by], fill=shade)
                    d.rectangle([bx + ww * 0.36, by - hh * 0.66, bx + ww * 0.64, by], fill=g2)
                else:  # 空調の 箱
                    for q in range(3):
                        ax = bx + q * w * 0.19
                        aw = w * 0.13
                        d.rectangle([ax, by - aw * 0.55, ax + aw, by], fill=mix((246, 246, 240), haze, far))
                        d.rectangle([ax + aw, by - aw * 0.55, ax + aw * 1.25, by], fill=mix((190, 192, 200), haze, far))
                        d.ellipse([ax + aw * 0.22, by - aw * 0.46, ax + aw * 0.72, by - aw * 0.08], fill=mix((160, 176, 186), haze, far))

    def castle(cx, by, s):
        """遠くの 城の 天守（白い かべと 青緑の 屋根）。"""
        far = 0.24
        roof, wall, dark = (mix(rgb(c), haze, far) for c in ("#4f8f86", "#fffaf0", "#7d6a5c"))
        d.polygon([(cx - s * 1.0, by), (cx - s * 0.78, by - s * 0.42), (cx + s * 0.78, by - s * 0.42), (cx + s * 1.0, by)], fill=mix(rgb("#b9ada0"), haze, far))
        y = by - s * 0.42
        for i, w in enumerate([0.72, 0.58, 0.45, 0.32]):
            hh = s * 0.24
            d.rectangle([cx - s * w, y - hh, cx + s * w, y], fill=wall)
            for q in range(-3, 4):
                qx = cx + q * s * w * 0.27
                d.rectangle([qx - s * 0.03, y - hh * 0.62, qx + s * 0.03, y - hh * 0.2], fill=dark)
            e = w + 0.17
            d.polygon([(cx - s * e, y - hh * 0.8), (cx - s * e * 1.03, y - hh * 0.94), (cx - s * w * 0.72, y - hh * 1.42), (cx + s * w * 0.72, y - hh * 1.42), (cx + s * e * 1.03, y - hh * 0.94), (cx + s * e, y - hh * 0.8)], fill=roof)
            d.line([(cx - s * e, y - hh * 0.8), (cx + s * e, y - hh * 0.8)], fill=mix(rgb("#e8c77a"), haze, far), width=3)
            if i in (0, 2):
                d.polygon([(cx - s * 0.2, y - hh * 0.86), (cx, y - hh * 1.36), (cx + s * 0.2, y - hh * 0.86)], fill=wall)
            y -= hh * 1.28
        d.polygon([(cx - s * 0.3, y), (cx, y - s * 0.26), (cx + s * 0.3, y)], fill=roof)

    # おくから 手前へ
    rows = [
        # 地面の y・はば・高さ・かすみ・間・木の 大きさ
        (HZ + 14, (22, 52), (18, 66), 0.66, 0.55, 9),
        (HZ + 34, (32, 66), (26, 92), 0.52, 0.72, 13),
        (HZ + 66, (48, 92), (38, 128), 0.38, 0.9, 18),
        (HZ + 122, (78, 140), (56, 176), 0.24, 1.1, 27),
        (HZ + 214, (124, 214), (90, 236), 0.11, 1.28, 40),
        (HZ + 372, (200, 330), (150, 262), 0.0, 1.42, 58),
    ]
    for ri, (gy, ws, hs, far, gap, ts) in enumerate(rows):
        d.rectangle([0, gy - 3, W, H], fill=mix(rgb("#bcd6a2"), haze, far))
        if ri == 2:  # 川と 橋
            d.polygon([(int(W * 0.2), gy + 34), (int(W * 0.44), gy - 6), (int(W * 0.47), gy - 2), (int(W * 0.36), gy + 60), (int(W * 0.2), gy + 76)], fill=mix(rgb("#8cc9dc"), haze, 0.25))
        x = -rnd.uniform(0, 60)
        while x < W:
            w = rnd.uniform(*ws)
            h = rnd.uniform(*hs) * (1.35 if rnd.random() < 0.12 and ri < 5 else 1)
            river = 0.24 < (x + w / 2) / W < 0.43 and ri in (2, 3)
            hill = abs((x + w / 2) / W - 0.665) < 0.042 + ri * 0.004 and 2 <= ri <= 4
            if not river and not hill:
                tower(x, gy + rnd.uniform(-6, 6), w, h, far, 1 if x < W * 0.5 else -1)
            x += w * gap + rnd.uniform(4, 26)
        if ri == 2:
            for k in range(-9, 10):
                clump(W * 0.665 + k * 25, gy + 12 - (81 - k * k) * 0.42, 24, 0.25)
            castle(W * 0.665, gy - 30, 104)
            for k in range(-9, 10):
                clump(W * 0.665 + k * 27, gy + 26 - (81 - k * k) * 0.16, 22, 0.2)
        x = 0
        while x < W:
            if rnd.random() < 0.8:
                clump(x, gy + ts * 0.25, ts * rnd.uniform(0.75, 1.15), far)
            x += ts * rnd.uniform(1.2, 3.4)
        if ri == 5:  # いちばん 手前の 並木
            x = -20
            while x < W:
                clump(x, H - rnd.uniform(6, 34), rnd.uniform(44, 74), 0)
                x += rnd.uniform(60, 130)
        if ri == 3:  # 橋（川の 手前を わたる）
            y0 = gy + 4
            bx0, bx1 = W * 0.225, W * 0.435
            col = mix(rgb("#fff3dc"), haze, 0.15)
            d.rectangle([bx0 - 20, y0 - 2, bx1 + 20, y0 + 74], fill=mix(rgb("#86c5da"), haze, 0.1))
            for q in range(26):
                yy = y0 + 14 + q * 2.4
                xx = bx0 + rnd.uniform(0, bx1 - bx0 - 80)
                d.line([(xx, yy), (xx + rnd.uniform(24, 80), yy)], fill=(214, 240, 246), width=2)
            d.rectangle([bx0 - 26, y0 - 8, bx1 + 26, y0 + 5], fill=col)
            for q in range(5):
                a = bx0 + (bx1 - bx0) * q / 5
                b = bx0 + (bx1 - bx0) * (q + 1) / 5
                d.arc([a, y0 - 58, b, y0 + 46], 180, 360, fill=mix(rgb("#5fa39b"), haze, 0.1), width=6)
                d.rectangle([a - 6, y0, a + 6, y0 + 34], fill=mix(col, (150, 150, 160), 0.25))
                for z in range(1, 8):
                    t = z / 8
                    yy = y0 - 6 - np.sin(np.pi * t) * 46
                    d.line([(a + (b - a) * t, yy), (a + (b - a) * t, y0 - 6)], fill=mix(rgb("#7fb5ae"), haze, 0.1), width=2)
    im = watercolor(im, 5, 0.045)
    im = im.resize((2048, 512), Image.LANCZOS)
    save(im, "city-7f", 84, 120)


# ── 30階の 窓から 見た 町 ──────────────────────────


def horizon_highrise():
    """今 ある 水彩の 遠い 町（osaka-horizon）を 2倍に のばし、りんかくを 立て、紙の ざらつきを 足す。"""
    src = Image.open(os.path.join(IMG, "tex", "osaka-horizon.webp")).convert("RGBA")
    a = src.getchannel("A").resize((2048, 512), Image.BICUBIC)
    im = src.convert("RGB").resize((2048, 512), Image.LANCZOS)
    im = im.filter(ImageFilter.MedianFilter(3))
    im = im.filter(ImageFilter.UnsharpMask(2.2, 170, 1)).filter(ImageFilter.UnsharpMask(1.0, 90, 2))
    # 少し あざやかに・あたたかく
    p = np.asarray(im, dtype=float)
    g = p.mean(axis=2, keepdims=True)
    p = np.clip(g + (p - g) * 1.28 + np.array([3, 2, 0]), 0, 255)
    im = Image.fromarray(p.astype("uint8")).convert("RGBA")
    im = watercolor(im, 31, 0.02)
    # 上は 空へ とけこむ
    fade = np.clip(np.linspace(-0.02, 5, 512), 0, 1)[:, None] * 255
    im.putalpha(ImageChops.darker(a, Image.fromarray(np.repeat(fade, 2048, 1).astype("uint8"))))
    save(im, "horizon-highrise", 82, 120)


# ── かべの 絵 ──────────────────────────


def cut(path, x, y, w, aspect, size):
    """今 ある 絵の 一部（左・上・はばは 0〜1）を 切りぬく。"""
    im = Image.open(os.path.join(IMG, path)).convert("RGB")
    pw = im.width * w
    ph = pw / aspect
    box = (im.width * x, im.height * y, im.width * x + pw, im.height * y + ph)
    return im.resize(size, Image.LANCZOS, box)


def lobby_art():
    im = cut("ui/bg-area-ido.webp", 0.0, 0.0, 1.0, 2.0, (1024, 512))
    save(im.filter(ImageFilter.UnsharpMask(1.2, 40, 2)), "lobby-art", 80, 60)


def office_art():
    """たての 絵 4まい（桜の 橋・城・港の 夕方・秋の 山）。"""
    s = Image.new("RGB", (1024, 340))
    cells = [
        ("ui/bg-area-aoba.webp", 0.63, 0.0, 0.33),
        ("ui/bg-area-team.webp", 0.43, 0.07, 0.36),
        ("ui/bg-area-deliver.webp", 0.12, 0.13, 0.34),
        ("ui/bg-area-town3.webp", 0.66, 0.0, 0.33),
    ]
    for i, (f, x, y, w) in enumerate(cells):
        s.paste(cut(f, x, y, w, 256 / 340, (256, 340)), (i * 256, 0))
    save(s, "office-art", 82, 60)


def teishoku():
    """食堂の 料理の 絵 3まい（からあげ・うどん・カレー）。"""
    s = Image.new("RGB", (960, 320), rgb("#fff3dc"))
    for i, (f, bg) in enumerate(
        [("karaage", "#ffe9c9"), ("tempura-udon", "#dff1ea"), ("curry", "#ffe1d2")]
    ):
        im = Image.open(os.path.join(IMG, "foods", f"{f}.webp")).convert("RGBA").resize((320, 320), Image.LANCZOS)
        base = Image.new("RGBA", (320, 320), rgb(bg) + (255,))
        base.alpha_composite(im)
        s.paste(base.convert("RGB"), (i * 320, 0))
    save(s, "teishoku", 82, 60)


def health_posters():
    """健康の ポスター 3まい（体そう・野菜と くだもの・水と ねむり）。字は 無い。"""
    k = 3
    w, h = 340, 450
    s = Image.new("RGB", (w * 3 * k, h * k))

    def scene(top, bottom):
        im = Image.new("RGB", (w * k, h * k))
        dd = ImageDraw.Draw(im)
        for y in range(h * k):
            dd.line([(0, y), (w * k, y)], fill=mix(rgb(top), rgb(bottom), y / (h * k)))
        return im, dd

    def oval(dd, cx, cy, rx, ry, c):
        dd.ellipse([(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k], fill=rgb(c))

    def limb(dd, pts, r, c):
        pts = [(x * k, y * k) for x, y in pts]
        dd.line(pts, fill=rgb(c), width=int(r * 2 * k), joint="curve")
        for x, y in pts:
            dd.ellipse([x - r * k, y - r * k, x + r * k, y + r * k], fill=rgb(c))

    # 1 体そう
    im, dd = scene("#cdeefa", "#fff6dc")
    oval(dd, 262, 78, 34, 34, "#ffd36b")
    for cx, cy, r in [(60, 92, 26), (88, 84, 32), (118, 94, 24)]:
        oval(dd, cx, cy, r, r * 0.72, "#ffffff")
    oval(dd, 60, 442, 190, 96, "#a8d58a")
    oval(dd, 292, 452, 190, 108, "#8fc877")
    for cx, cy, r in [(40, 318, 34), (300, 312, 38), (322, 340, 28)]:
        oval(dd, cx, cy, r, r, "#6fb06a")
        oval(dd, cx - r * 0.25, cy - r * 0.3, r * 0.6, r * 0.55, "#8cc67d")
    limb(dd, [(152, 292), (128, 340), (118, 390)], 14, "#3f6f8f")
    limb(dd, [(186, 292), (212, 340), (222, 390)], 14, "#3f6f8f")
    oval(dd, 110, 396, 22, 11, "#ffffff")
    oval(dd, 230, 396, 22, 11, "#ffffff")
    limb(dd, [(144, 214), (100, 176), (82, 124)], 11, "#f6c9a4")
    limb(dd, [(194, 214), (238, 176), (256, 124)], 11, "#f6c9a4")
    limb(dd, [(160, 222), (160, 284)], 26, "#ff9f87")
    limb(dd, [(178, 222), (178, 284)], 26, "#ff9f87")
    oval(dd, 169, 142, 52, 50, "#f8d2b0")
    dd.pieslice([(114) * k, (84) * k, (224) * k, (196) * k], 178, 362, fill=rgb("#5b3b2a"))
    oval(dd, 150, 154, 5, 7, "#3b2c23")
    oval(dd, 188, 154, 5, 7, "#3b2c23")
    oval(dd, 138, 168, 8, 5, "#ffb3a0")
    oval(dd, 200, 168, 8, 5, "#ffb3a0")
    dd.arc([156 * k, 156 * k, 182 * k, 178 * k], 20, 160, fill=rgb("#b2533f"), width=3 * k)
    s.paste(im, (0, 0))

    # 2 野菜と くだもの
    im, dd = scene("#fff3cf", "#ffe2c4")
    for y in range(30, 300, 44):
        for x in range(24 + (y // 44 % 2) * 26, 340, 52):
            oval(dd, x, y, 5, 5, "#fffdf2")
    oval(dd, 170, 398, 160, 30, "#eec99b")
    for cx, cy, r, c, c2 in [
        (110, 228, 46, "#5da35a", "#7cbf6c"),
        (152, 200, 48, "#66ad5f", "#8bcb78"),
        (196, 224, 44, "#5da35a", "#7cbf6c"),
    ]:
        oval(dd, cx, cy, r, r, c)
        oval(dd, cx - r * 0.2, cy - r * 0.25, r * 0.6, r * 0.55, c2)
    dd.polygon([(226 * k, 160 * k), (262 * k, 176 * k), (216 * k, 330 * k)], fill=rgb("#f39a4a"))
    for a in range(3):
        limb(dd, [(244, 168), (236 + a * 16, 118 + abs(a - 1) * 10)], 7, "#6fb45f")
    oval(dd, 90, 292, 42, 40, "#e9584a")
    oval(dd, 76, 276, 12, 10, "#f98b78")
    limb(dd, [(90, 254), (94, 242)], 4, "#5d8a45")
    oval(dd, 168, 296, 38, 36, "#ffb13d")
    oval(dd, 156, 282, 11, 9, "#ffd07c")
    limb(dd, [(222, 318), (252, 292), (262, 254)], 16, "#ffe06a")
    dd.pieslice([42 * k, 214 * k, 298 * k, 420 * k], 0, 180, fill=rgb("#4f9d96"))
    dd.rounded_rectangle([34 * k, 306 * k, 306 * k, 328 * k], 11 * k, fill=rgb("#6fbab2"))
    for x in range(70, 290, 40):
        oval(dd, x, 354, 7, 7, "#fff6dc")
    s.paste(im, (w * k, 0))

    # 3 水と ねむり
    im, dd = scene("#8fa8e6", "#f6d9ea")
    oval(dd, 248, 92, 44, 44, "#fff0b5")
    oval(dd, 230, 80, 40, 40, "#93abe6")
    for x, y, r in [(60, 60, 4), (112, 104, 3), (156, 48, 4), (296, 168, 4), (40, 160, 3), (190, 128, 3)]:
        oval(dd, x, y, r, r, "#fffbe0")
    for cx, cy, r in [(74, 334, 60), (150, 312, 74), (236, 322, 66), (292, 350, 48)]:
        oval(dd, cx, cy, r, r * 0.72, "#ffffff")
    dd.rounded_rectangle([50 * k, 300 * k, 306 * k, 380 * k], 38 * k, fill=rgb("#fffaf2"))
    oval(dd, 112, 282, 40, 36, "#f8d2b0")
    dd.pieslice([68 * k, 238 * k, 156 * k, 324 * k], 150, 345, fill=rgb("#4a3328"))
    for x in (98, 126):
        dd.arc([(x - 9) * k, 280 * k, (x + 9) * k, 294 * k], 10, 170, fill=rgb("#3b2c23"), width=3 * k)
    oval(dd, 90, 298, 7, 4, "#ffb3a0")
    oval(dd, 134, 298, 7, 4, "#ffb3a0")
    dd.rounded_rectangle([64 * k, 306 * k, 300 * k, 392 * k], 34 * k, fill=rgb("#6fb7c9"))
    dd.rounded_rectangle([64 * k, 306 * k, 300 * k, 328 * k], 11 * k, fill=rgb("#fffdf4"))
    dd.rounded_rectangle([262 * k, 214 * k, 304 * k, 288 * k], 9 * k, fill=rgb("#ffffff"))
    dd.rounded_rectangle([266 * k, 238 * k, 300 * k, 284 * k], 7 * k, fill=rgb("#8fd3ee"))
    dd.rounded_rectangle([238 * k, 286 * k, 326 * k, 296 * k], 5 * k, fill=rgb("#d9a66c"))
    s.paste(im, (w * 2 * k, 0))

    s = watercolor(s.convert("RGBA"), 12, 0.035).convert("RGB").resize((w * 3, h), Image.LANCZOS)
    save(s, "health-posters", 82, 60)


def tower_glass():
    """高い ビルの ガラスに うつる 空と 雲（横・たてに つながる）。"""
    n = 512
    v, u = np.mgrid[0:n, 0:n] / n
    r = np.random.default_rng(8)

    def tile(fu, fv, seed):
        rr = np.random.default_rng(seed)
        f = np.fft.fft2(rr.normal(size=(n, n)))
        ku = np.fft.fftfreq(n)[None, :] * n
        kv = np.fft.fftfreq(n)[:, None] * n
        f *= np.exp(-((ku / fu) ** 2 + (kv / fv) ** 2) * 0.5)
        f[0, 0] = 0
        a = np.fft.ifft2(f).real
        return a / a.std()

    base = np.array(rgb("#8ecbec"), dtype=float)
    pale = np.array(rgb("#c9ebf7"), dtype=float)
    white = np.array(rgb("#fffdf6"), dtype=float)
    t = 0.5 + 0.5 * np.sin(2 * np.pi * v)
    a = base[None, None] * (1 - t[..., None]) + pale[None, None] * t[..., None]
    cloud = np.clip((tile(2.4, 5, 3) + tile(7, 12, 4) * 0.45 - 0.55) / 0.5, 0, 1)[..., None]
    a = a * (1 - cloud * 0.8) + white * cloud * 0.8
    # ガラス 1まいごとの 明るさの ちがい・ななめの 光
    cu, cv = 4, 4
    pane = r.random((cv, cu))[(v * cv).astype(int), (u * cu).astype(int)]
    a *= 0.965 + pane[..., None] * 0.07
    fu, fv = (u * cu) % 1, (v * cv) % 1
    shine = np.clip(1 - np.abs(((fu + fv * 0.6) % 1.6) - 0.7) / 0.1, 0, 1) * 0.16
    a = a + (255 - a) * shine[..., None]
    line = np.minimum.reduce([fu, 1 - fu]) < 0.012
    a = np.where(line[..., None], a * 0.4 + 255 * 0.6, a)
    save(Image.fromarray(np.clip(a, 0, 255).astype("uint8")), "tower-glass", 82, 60)


ALL = {
    "city-7f": city_7f,
    "horizon-highrise": horizon_highrise,
    "lobby-art": lobby_art,
    "office-art": office_art,
    "teishoku": teishoku,
    "health-posters": health_posters,
    "tower-glass": tower_glass,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        ALL[name]()
