#!/usr/bin/env python3
"""仕事と 生活の 画面の 絵の 仮の 物（docs/design/29_見た目と操作の手本.md §3）。
- public/img/ui/madori.webp … 間取り図の 家具（真上から。横4 × たて2 ます。1ます 144px）。順は src/ui/hud/SeikatsuPanel.tsx と 同じ
- public/img/ui/inkan-set.webp … 朱肉の 入れもの・印鑑（横2 ます。1ます 240px）
- public/img/ui/site-aoba.webp … Aoba の サイトの 上の 絵（960×300）。今 ある 絵の 切りぬき
- public/img/ui/taki-wide.webp … 滝の ゲームの 後ろの 谷（ドット絵。768×432）
使い方: python3 tools/textures/art_u2-gamen.py [madori|inkan|sites|taki]
"""
import importlib.util, os, random, sys
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("core", os.path.join(HERE, "art_ui-core.py"))
core = importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)
rect, circ, path, NO, UI, IMG = core.rect, core.circ, core.path, core.NO, core.UI, core.IMG


def save(im, name, q):
    p = os.path.join(UI, name + ".webp")
    im.save(p, quality=q, method=6)
    print(os.path.relpath(p, core.ROOT), im.size, os.path.getsize(p))


def cell(body, size, k=3):
    """1ます。3倍で かいて ちぢめる。下に うすい かげ。"""
    im = core.soften(core.svg_to_image(body, size * k)).resize((size, size), Image.LANCZOS)
    a = im.getchannel("A")
    sh = Image.new("RGBA", im.size, (84, 66, 110, 0))
    sh.putalpha(ImageChops.offset(a, 0, max(2, size // 40)).filter(ImageFilter.GaussianBlur(size / 48)).point(lambda v: v * 34 // 100))
    return Image.alpha_composite(sh, im)


def wood(x, y, w, h, r=6, c="#dba46c", line="#c48b52"):
    g = rect(x, y, w, h, r, c)
    for i in range(1, 4):
        yy = y + h * i / 4
        g += path(f"M{x+8} {yy:.0f}h{w-16}", "none", f'stroke="{line}" stroke-width="2.5"')
    return g


def madori():
    bed = wood(30, 8, 100, 16, 6) + rect(34, 20, 92, 132, 12, "#fffaf0") + rect(44, 28, 72, 32, 12, "#ffffff")
    bed += path("M34 72h92v68a12 12 0 0 1-12 12H46a12 12 0 0 1-12-12z", "#8ecbd0") + path("M34 72h92v18H34z", "#d9f0ee")
    bed += path("M56 106v30M80 106v30M104 106v30", "none", 'stroke="#74b7bd" stroke-width="3"')
    desk = rect(18, 88, 124, 60, 10, "#f6d9b0", NO) + wood(14, 20, 132, 56, 7)
    desk += rect(56, 28, 48, 32, 5, "#5d7480") + rect(61, 33, 38, 22, 3, "#bfe3ea", NO)
    desk += circ(124, 40, 9, "#fffaf0") + circ(124, 40, 5, "#a86f45", NO) + rect(24, 30, 20, 28, 3, "#ffe07a")
    desk += rect(56, 82, 48, 46, 14, "#e88f73") + rect(60, 118, 40, 14, 7, "#d2745a")
    kitchen = rect(18, 10, 124, 140, 10, "#e7ecec") + rect(28, 20, 104, 58, 8, "#59676d")
    kitchen += circ(54, 49, 19, "#8d9ca2") + circ(54, 49, 10, "#ff9c6b", NO) + circ(106, 49, 19, "#8d9ca2")
    kitchen += circ(106, 47, 22, "#f7c85c") + circ(106, 47, 14, "#ffe9a8", NO) + rect(100, 68, 12, 26, 5, "#a86f45")
    kitchen += rect(30, 92, 100, 48, 12, "#bdd0d5") + rect(38, 100, 84, 32, 9, "#dcebee") + circ(80, 116, 5, "#8d9ca2", NO)
    kitchen += path("M80 86v16", "none", 'stroke="#8d9ca2" stroke-width="8"')
    bath = rect(16, 14, 128, 132, 16, "#ffffff") + rect(28, 26, 104, 108, 30, "#9fdcea")
    bath += path("M44 60c10-8 20 8 30 0s20 8 30 0M52 92c10-8 20 8 30 0s16 6 24 0", "none", 'stroke="#ffffff" stroke-width="5"')
    bath += circ(104, 106, 12, "#ffd75e") + circ(111, 98, 7, "#ffd75e") + path("M117 97l8 2-7 4z", "#f0894f", 'stroke-width="2.5"') + circ(112, 97, 1.8, "#5b4035", NO)
    bath += rect(70, 8, 20, 14, 5, "#b7c7cc")
    toilet = rect(44, 12, 72, 34, 10, "#ffffff") + rect(74, 20, 12, 7, 3, "#b7c7cc", 'stroke-width="3"')
    toilet += '<ellipse cx="80" cy="94" rx="38" ry="50" fill="#ffffff"/><ellipse cx="80" cy="98" rx="23" ry="33" fill="#c9ecf3"/>'
    toilet += rect(122, 62, 20, 26, 6, "#fffaf0") + circ(132, 75, 5, "#e3d3b8", NO)
    genkan = rect(14, 16, 132, 128, 10, "#c9b79c", NO) + rect(26, 28, 108, 92, 10, "#7fb98f") + rect(36, 38, 88, 72, 7, "none", 'stroke="#d7efd4" stroke-width="4"')
    for x, c in ((52, "#5a6f9c"), (84, "#5a6f9c")):
        genkan += path(f"M{x} 62c0-12 24-12 24 0v34c0 14-24 14-24 0z", c) + path(f"M{x+4} 66c2-6 14-6 16 0v10h-16z", "#f7eddc", 'stroke-width="3"')
    sofa = rect(12, 96, 136, 54, 16, "#8fc6a4") + rect(26, 92, 52, 42, 10, "#b4ddc0") + rect(82, 92, 52, 42, 10, "#b4ddc0")
    sofa += rect(30, 96, 24, 24, 7, "#ffd46b", 'transform="rotate(-12 42 108)"')
    sofa += rect(20, 10, 120, 74, 14, "#fbe3c2", NO) + wood(40, 18, 80, 52, 14) + circ(66, 42, 11, "#fffaf0") + circ(66, 42, 6, "#8fbf6a", NO) + circ(98, 46, 8, "#f08c78")
    table = rect(8, 8, 144, 144, 26, "#fbe3c2", NO)
    for x, y in ((62, 8), (62, 118), (8, 62), (118, 62)):
        table += rect(x, y, 36, 34, 11, "#e88f73")
    table += wood(32, 32, 96, 96, 18) + circ(58, 60, 15, "#ffffff") + circ(58, 60, 8, "#ffd46b", NO) + circ(102, 102, 15, "#ffffff") + circ(102, 102, 8, "#a5d38c", NO) + circ(100, 58, 8, "#9fdcea")
    s = Image.new("RGBA", (4 * 144, 2 * 144))
    for i, b in enumerate((bed, desk, kitchen, bath, toilet, genkan, sofa, table)):
        # ますの はしに 絵が 付かない ように、少し 小さく 置く
        s.paste(cell(b, 132), (i % 4 * 144 + 6, i // 4 * 144 + 6))
    save(s, "madori", 82)


def inkan():
    e = lambda cx, cy, rx, ry, f, x="": f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{f}" {x}/>'
    dots = random.Random(4)
    pad = "".join(e(74 + dots.uniform(-42, 42), 104 + dots.uniform(-13, 13), 3, 1.6, "#f0806a", 'stroke="none" opacity=".55"') for _ in range(46))
    lid = path("M66 46c0-22 78-30 80-6v14c-2 26-80 26-80 4z", "#33333b") + e(106, 42, 40, 17, "#4a4a55", 'transform="rotate(-6 106 42)"') + e(106, 41, 31, 11, "#6a6a78", 'transform="rotate(-6 106 41)" stroke="none"')
    lid += path("M84 36c10-6 26-8 38-5", "none", 'stroke="#ffffff" stroke-width="4" opacity=".7"')
    case = path("M12 102v22c0 32 124 32 124 0v-22z", "#33333b") + e(74, 102, 62, 27, "#4d4d58") + e(74, 103, 52, 20, "#c93226", 'stroke="#8f2018" stroke-width="3"') + e(74, 101, 44, 15, "#e0503f", NO) + pad
    case += e(58, 95, 15, 4, "#ffffff", 'stroke="none" opacity=".45"') + path("M20 122c4 12 30 19 54 19", "none", 'stroke="#8a8a98" stroke-width="4"')
    shuniku = lid + case
    # 印鑑は ななめに 立つ（先は 朱肉の 赤）
    hanko = '<g transform="rotate(24 80 84)">' + rect(56, 12, 48, 128, 20, "#d9a263") + path("M56 118h48v10a24 12 0 0 1-48 0z", "#d8402f")
    hanko += path("M68 30v78M80 24v88", "none", 'stroke="#c0884b" stroke-width="3" opacity=".8"') + path("M66 26c-3 6-3 20-3 34", "none", 'stroke="#fff1d6" stroke-width="7"')
    hanko += path("M56 104h48", "none", 'stroke="#b57c40" stroke-width="4"') + "</g>"
    s = Image.new("RGBA", (480, 240))
    s.paste(cell(shuniku, 240), (0, 0))
    s.paste(cell(hanko, 240), (240, 0))
    save(s, "inkan-set", 84)


def crop(name, box, size):
    im = Image.open(os.path.join(IMG, name + ".webp")).convert("RGB")
    w, h = im.size
    return im.crop([round(v * (w if i % 2 == 0 else h)) for i, v in enumerate(box)]).resize(size, Image.LANCZOS)


def wave_join(a, b, x, amp=16):
    """左右 2まいを、白い なみ線で つなぐ。"""
    import math
    W, H = a.size
    k = 3
    m = Image.new("L", (W * k, H * k))
    d = ImageDraw.Draw(m)
    pts = [((x + amp * math.sin(y / H * math.tau * 1.25)) * k, y * k) for y in range(0, H + 1, 2)]
    d.polygon(pts + [(W * k, H * k), (W * k, 0)], fill=255)
    out = Image.composite(b, a, m.resize((W, H), Image.LANCZOS))
    ln = Image.new("L", (W * k, H * k))
    ImageDraw.Draw(ln).line(pts, fill=255, width=9 * k, joint="curve")
    return Image.composite(Image.new("RGB", (W, H), "#fffdf5"), out, ln.resize((W, H), Image.LANCZOS))


def sites():
    W, H = 960, 300
    a = Image.new("RGB", (W, H))
    a.paste(crop("ui/bg-area-aoba", (0.04, 0.16, 0.555, 0.52), (660, 260 * 300 // 260)), (0, 0))
    b = Image.new("RGB", (W, H))
    b.paste(crop("words/matcha", (0.03, 0.14, 0.97, 0.80), (430, 300)), (W - 430, 0))
    save(wave_join(a, b, W - 400), "site-aoba", 74)


def taki():
    """滝の 絵（96×144）の 左右の 岩と 森を、うら返しながら 横に つなぐ。まん中は 元の 絵。"""
    src = Image.open(os.path.join(core.ROOT, "public/library/quest/waterfall.png")).convert("RGB")
    W, H = 256, 144
    s = Image.new("RGB", (W, H))
    left, right = src.crop((0, 0, 40, H)), src.crop((56, 0, 96, H))
    x = 80
    s.paste(src, (x, 0))
    flip = lambda im: im.transpose(Image.FLIP_LEFT_RIGHT)
    s.paste(flip(left), (x - 40, 0)); s.paste(left, (x - 80, 0))
    s.paste(flip(right), (x + 96, 0)); s.paste(right, (x + 136, 0))
    s = s.resize((W * 3, H * 3), Image.NEAREST)
    p = os.path.join(UI, "taki-wide.webp")
    s.save(p, lossless=True, method=6)
    print("taki-wide", s.size, os.path.getsize(p))


if __name__ == "__main__":
    for name in sys.argv[1:] or ["madori", "inkan", "sites", "taki"]:
        globals()[name]()
