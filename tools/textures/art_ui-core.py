#!/usr/bin/env python3
"""画面の 絵の 仮の 物を 作る（docs/design/29_見た目と操作の手本.md §3）。
- public/img/ui/emoji/emoji-1.webp・emoji-2.webp … 絵文字の 代わりの 絵の 表（横8 × たて5 ます。1ます 96px）。ますの 順は src/ui/EmojiPic.tsx と 同じ。
- public/img/ui/loading/<名前>.webp … 読みこみ中の 景色（960×540）。
使い方: python3 tools/textures/art_ui-core.py [emoji|loading]（SVG は node_modules の sharp で 絵に する）
"""
import io, math, os, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
IMG = os.path.join(ROOT, "public/img")
UI = os.path.join(IMG, "ui")
LINE = "#85634f"


def svg_to_image(body: str, size: int) -> Image.Image:
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="{size}" height="{size}">'
        f'<g fill="none" stroke="{LINE}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">{body}</g></svg>'
    )
    js = "const s=require('sharp');let b=[];process.stdin.on('data',d=>b.push(d)).on('end',()=>s(Buffer.concat(b)).png().toBuffer().then(o=>process.stdout.write(o)))"
    out = subprocess.run(["node", "-e", js], input=svg.encode(), capture_output=True, cwd=ROOT, check=True).stdout
    return Image.open(io.BytesIO(out)).convert("RGBA")


def soften(im: Image.Image) -> Image.Image:
    """上を 明るく・下を すこし こく（手で ぬった ような やわらかさ）。"""
    w, h = im.size
    r, g, b, a = im.split()
    light = Image.radial_gradient("L").resize((int(w * 2.0), int(h * 2.0)))
    light = light.crop((int(w * 0.68), int(h * 0.72), int(w * 0.68) + w, int(h * 0.72) + h))
    # 0=明るい まん中（左上）→ 255=外
    out = []
    for c in (r, g, b):
        up = ImageChops.screen(c, light.point(lambda v: max(0, 46 - v // 3)))
        out.append(ImageChops.multiply(up, light.point(lambda v: 255 - max(0, v - 120) // 5)))
    return Image.merge("RGBA", (*out, a))


# --- 形の 部品 ---
def rect(x, y, w, h, r, fill, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" {extra}/>'


def circ(x, y, r, fill, extra=""):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" {extra}/>'


def path(d, fill="none", extra=""):
    return f'<path d="{d}" fill="{fill}" {extra}/>'


NO = 'stroke="none"'
WHITE = 'stroke="#ffffff"'


def shine(x, y, r=7):
    return circ(x, y, r, "#ffffff", 'stroke="none" opacity="0.75"')


def bust(x, y, k, hair, cloth, face=True):
    """かたから 上の 人（だれでも ない、目が 点の 人）。"""
    g = path("M-46 62 C-46 26 -24 18 0 18 C24 18 46 26 46 62 Z", cloth)
    g += circ(0, -12, 32, "#ffe0c4")
    g += path("M-34 -12 C-36 -44 -16 -52 2 -50 C26 -50 38 -34 34 -10 C26 -16 20 -24 14 -32 C2 -22 -18 -20 -34 -12 Z", hair)
    if face:
        g += circ(-11, -4, 3.6, "#5b4035", NO) + circ(12, -4, 3.6, "#5b4035", NO)
        g += path("M-7 7 Q0 13 8 7", "none", 'stroke-width="4"')
        g += circ(-19, 5, 5, "#ffb3a7", 'stroke="none" opacity="0.7"') + circ(20, 5, 5, "#ffb3a7", 'stroke="none" opacity="0.7"')
    return f'<g transform="translate({x} {y}) scale({k})">{g}</g>'


def petals(n, r1, r2, fill, cx=80, cy=80, notch=True):
    out = ""
    for i in range(n):
        d = f"M0 -{r1} C-{r2*0.62:.1f} -{r1+r2*0.4:.1f} -{r2*0.5:.1f} -{r1+r2*1.15:.1f} -{r2*0.14:.1f} -{r1+r2*1.2:.1f} L0 -{r1+r2*(1.0 if notch else 1.24):.1f} L{r2*0.14:.1f} -{r1+r2*1.2:.1f} C{r2*0.5:.1f} -{r1+r2*1.15:.1f} {r2*0.62:.1f} -{r1+r2*0.4:.1f} 0 -{r1} Z"
        out += f'<g transform="translate({cx} {cy}) rotate({360/n*i:.1f})">{path(d, fill)}</g>'
    return out


def star4(x, y, r, fill="#ffd56b"):
    return path(f"M{x} {y-r} Q{x+r*0.16} {y-r*0.16} {x+r} {y} Q{x+r*0.16} {y+r*0.16} {x} {y+r} Q{x-r*0.16} {y+r*0.16} {x-r} {y} Q{x-r*0.16} {y-r*0.16} {x} {y-r} Z", fill)


def gear():
    pts = []
    for i in range(8):
        a = math.radians(45 * i)
        for da, r in ((-14, 47), (-9, 64), (9, 64), (14, 47)):
            t = a + math.radians(da)
            pts.append(f"{80+r*math.cos(t):.1f} {80+r*math.sin(t):.1f}")
    return path("M" + " L".join(pts) + " Z", "#a9c7e4") + circ(80, 80, 21, "#fff8ea")


DRAW = {
    "calendar": rect(20, 30, 120, 110, 18, "#fffaf0")
    + path("M20 62 V48 Q20 30 38 30 H122 Q140 30 140 48 V62 Z", "#f28b82")
    + path("M50 18 V42 M110 18 V42", "none", 'stroke-width="8"')
    + "".join(rect(36 + 24 * i, 74 + 21 * j, 15, 13, 4, "#cfe3f2" if (i, j) != (2, 1) else "#ffc24d", NO) for i in range(4) for j in range(3)),
    "cross": circ(80, 80, 62, "#e8706c") + circ(80, 80, 50, "none", 'stroke="#ffffff" stroke-width="3" opacity="0.35"')
    + path("M57 57 L103 103 M103 57 L57 103", "none", 'stroke="#ffffff" stroke-width="15"'),
    "document": path("M34 18 H94 L128 52 V142 H34 Z", "#fffdf6") + path("M94 18 V52 H128 Z", "#d9e8f3")
    + path("M52 72 H110 M52 92 H110 M52 112 H88", "none", 'stroke="#9fc0d8" stroke-width="7"'),
    "clipboard": rect(26, 28, 108, 118, 16, "#d8a670") + rect(38, 44, 84, 90, 8, "#fffdf6") + rect(56, 16, 48, 26, 10, "#b9c6d3")
    + "".join(path(f"M48 {y} l6 7 l11 -13", "none", 'stroke="#43b581" stroke-width="7"') + path(f"M78 {y+2} H110", "none", 'stroke="#c9b9a4" stroke-width="7"') for y in (68, 92, 116)),
    "eyes": "".join(f'<ellipse cx="{x}" cy="80" rx="31" ry="42" fill="#ffffff"/>' + f'<ellipse cx="{x+9}" cy="86" rx="16" ry="22" fill="#6b4a3a" stroke="none"/>' + shine(x + 14, 77) for x in (45, 115)),
    "tea": path("M58 34 Q50 24 58 14 M82 32 Q74 22 82 10 M106 34 Q98 24 106 14", "none", 'stroke="#cfc3b4" stroke-width="6"')
    + path("M28 58 H132 Q132 128 96 134 H64 Q28 128 28 58 Z", "#8fc6b0") + '<ellipse cx="80" cy="58" rx="52" ry="15" fill="#f4fbf3"/>' + '<ellipse cx="80" cy="60" rx="42" ry="9" fill="#a9cf6e" stroke="none"/>'
    + rect(60, 132, 40, 12, 5, "#7bb49d") + path("M42 84 Q46 108 58 118", "none", 'stroke="#ffffff" stroke-width="6" opacity="0.6"'),
    "people": bust(108, 78, 0.94, "#7a5844", "#f2b56b", False) + bust(56, 86, 1.0, "#5d4437", "#7fb6e0"),
    "person": bust(80, 84, 1.24, "#6b4c3c", "#7cc3a4"),
    "pin": path("M80 148 C54 108 34 90 34 62 A46 46 0 0 1 126 62 C126 90 106 108 80 148 Z", "#ee7d74") + circ(80, 62, 19, "#fffaf0") + shine(58, 40, 8),
    "raise": path("M112 92 L122 30", "none", 'stroke-width="32"') + path("M112 92 L122 34", "none", 'stroke="#8fb9e2" stroke-width="22"') + circ(123, 28, 15, "#ffe0c4") + bust(68, 92, 1.12, "#6b4c3c", "#8fb9e2"),
    "flask": path("M62 20 H98 M66 22 V60 L30 124 Q24 142 44 142 H116 Q136 142 130 124 L94 60 V22", "#f2fbff") + path("M48 96 H112 L127 124 Q132 139 116 139 H44 Q28 139 33 124 Z", "#7fd6c8", NO)
    + circ(66, 118, 7, "#e4fffa", NO) + circ(92, 108, 5, "#e4fffa", NO) + path("M66 22 V60 L30 124 Q24 142 44 142 H116 Q136 142 130 124 L94 60 V22"),
    "arrow": circ(80, 80, 62, "#5ba9dd") + circ(80, 80, 50, "none", 'stroke="#ffffff" stroke-width="3" opacity="0.35"') + path("M50 80 H108 M84 54 L110 80 L84 106", "none", 'stroke="#ffffff" stroke-width="14"'),
    "ring": circ(80, 80, 50, "none", 'stroke-width="30"') + circ(80, 80, 50, "none", 'stroke="#ee7d74" stroke-width="20"') + path("M44 62 Q52 46 68 41", "none", 'stroke="#ffffff" stroke-width="6" opacity="0.7"'),
    "box": path("M80 20 L140 48 V112 L80 142 L20 112 V48 Z", "#e2b27c") + path("M20 48 L80 76 L140 48 L80 20 Z", "#f0cb9a") + path("M80 76 V142") + path("M48 34 L108 62 V84 L122 77 V55 L62 27 Z", "#fff3dc", 'stroke-width="4"'),
    "monitor": rect(16, 24, 128, 88, 14, "#8ea3b8") + rect(27, 35, 106, 66, 7, "#dff3ff") + path("M66 112 V132 H94 V112", "#b7c5d3") + path("M50 138 H110", "none", 'stroke-width="9"')
    + path("M42 54 H74 M42 70 H92 M42 86 H64", "none", 'stroke="#6fb2dc" stroke-width="7"') + path("M40 98 L74 38 H92 L58 98 Z", "#ffffff", 'stroke="none" opacity="0.35"'),
    "thumb": path("M58 74 L78 24 Q98 18 98 42 L94 62 H128 Q144 64 138 82 L126 128 Q122 140 108 140 H58 Z", "#ffdcbd") + rect(20, 70, 36, 74, 10, "#78b4e0") + path("M112 88 H134 M108 108 H130", "none", 'stroke-width="4" opacity="0.55"'),
    "palm": path("M74 146 Q86 104 80 62", "none", 'stroke-width="20"') + path("M74 144 Q86 104 80 62", "none", 'stroke="#c99462" stroke-width="11"')
    + "".join(path(d, c) for d, c in (("M80 62 Q44 28 14 62 Q46 54 80 62 Z", "#7cc47f"), ("M80 62 Q116 28 146 62 Q114 54 80 62 Z", "#7cc47f"), ("M80 62 Q52 6 26 20 Q58 28 80 62 Z", "#96d48c"), ("M80 62 Q108 6 134 20 Q102 28 80 62 Z", "#96d48c"), ("M80 62 Q44 72 34 104 Q60 78 80 62 Z", "#68b374"), ("M80 62 Q116 72 126 104 Q100 78 80 62 Z", "#68b374")))
    + circ(72, 72, 9, "#d9964f") + circ(90, 74, 9, "#d9964f"),
    "question": circ(80, 80, 62, "#6db0e4") + circ(80, 80, 50, "none", 'stroke="#ffffff" stroke-width="3" opacity="0.35"') + path("M60 62 Q62 42 82 42 Q102 44 100 62 Q98 74 84 80 Q80 84 80 94", "none", 'stroke="#ffffff" stroke-width="14"') + circ(80, 115, 9, "#ffffff", NO),
    "castle": path("M18 142 L32 108 H128 L142 142 Z", "#cfc6ba") + path("M42 120 H56 M72 128 H90 M104 118 H120", "none", 'stroke-width="4" opacity="0.5"') + rect(40, 84, 80, 24, 3, "#fffaf0") + path("M22 86 Q36 80 42 66 H118 Q124 80 138 86 Z", "#79b89c")
    + rect(54, 48, 52, 18, 3, "#fffaf0") + path("M38 50 Q52 44 58 28 H102 Q108 44 122 50 Z", "#79b89c") + path("M54 28 H106", "none", 'stroke-width="7"') + path("M56 22 l4 -8 M104 22 l-4 -8", "none", 'stroke="#e0a83c" stroke-width="7"')
    + "".join(rect(x, 91, 9, 12, 2, "#85634f", NO) for x in (54, 75, 97)) + "".join(rect(x, 53, 8, 9, 2, "#85634f", NO) for x in (66, 86)),
    "target": circ(80, 84, 58, "#ffffff") + circ(80, 84, 46, "#ee7d74", NO) + circ(80, 84, 32, "#ffffff", NO) + circ(80, 84, 18, "#ee7d74", NO) + path("M80 84 L122 38", "none", 'stroke-width="8"') + path("M116 44 L118 22 L132 12 L134 28 L150 30 L138 44 Z", "#7fc4ea"),
    "tie": path("M20 60 L52 20 H108 L140 60 V142 H20 Z", "#dcebf8") + path("M52 20 L80 52 L108 20 Z", "#ffffff") + path("M72 50 H88 L92 64 L98 120 L80 138 L62 120 L68 64 Z", "#5b86c4") + path("M70 88 L92 74 M66 112 L95 94", "none", 'stroke="#a9c6ee" stroke-width="6"'),
    "camera": path("M54 46 L64 28 H96 L106 46 Z", "#8d9db0") + rect(16, 44, 128, 92, 20, "#a9bccd") + path("M18 74 H142", "none", 'stroke="#ffffff" stroke-width="5" opacity="0.5"') + circ(80, 92, 34, "#fffaf0") + circ(80, 92, 23, "#6b93b8") + shine(72, 83, 8) + circ(124, 62, 6, "#ffd56b", 'stroke-width="3"'),
    "sparkle": star4(70, 88, 56) + star4(124, 40, 28, "#ffe59b") + star4(124, 126, 20, "#ffe59b"),
    "party": path("M20 144 L56 60 Q92 74 102 108 Z", "#ffd070") + path("M36 108 Q52 116 58 128 M46 82 Q74 94 84 114", "none", 'stroke="#f28b82" stroke-width="8"') + '<ellipse cx="79" cy="84" rx="32" ry="13" fill="#fff0c9" transform="rotate(46 79 84)"/>'
    + path("M86 62 Q84 34 100 18 M100 84 Q122 62 146 76 M94 70 Q108 40 136 30", "none", 'stroke="#6fb7e6" stroke-width="7"') + circ(66, 30, 8, "#f28b82", 'stroke-width="3"') + circ(128, 104, 8, "#8fd09a", 'stroke-width="3"') + circ(122, 54, 7, "#c9a3e8", 'stroke-width="3"') + circ(142, 50, 5, "#ffd070", 'stroke-width="3"'),
    "sprout": path("M80 142 V82", "none", 'stroke-width="16"') + path("M80 142 V82", "none", 'stroke="#6fbf73" stroke-width="7"') + path("M80 88 C76 48 48 32 16 38 C20 76 48 92 80 88 Z", "#8bd187") + path("M80 80 C82 42 108 22 144 26 C144 64 114 84 80 80 Z", "#a4dd92") + path("M36 142 Q80 118 124 142 Z", "#c79a6c"),
    "folder": path("M16 46 Q16 34 28 34 H64 L78 50 H132 Q144 50 144 62 V124 Q144 136 132 136 H28 Q16 136 16 124 Z", "#f2b95c") + rect(34, 44, 92, 60, 6, "#fffdf6") + path("M14 74 Q14 66 24 66 H136 Q146 66 146 74 L140 126 Q138 136 128 136 H32 Q22 136 20 126 Z", "#ffd487"),
    "speaker": path("M18 62 H46 L84 30 V130 L46 98 H18 Z", "#8fb9dc") + path("M104 58 Q118 80 104 102 M122 40 Q148 80 122 120", "none", 'stroke-width="9"') + path("M104 58 Q118 80 104 102 M122 40 Q148 80 122 120", "none", 'stroke="#f2a24d" stroke-width="5"'),
    "sun": "".join(f'<g transform="rotate({45*i} 80 80)">{path("M80 10 L92 34 H68 Z", "#ffb84a")}</g>' for i in range(8)) + circ(80, 80, 40, "#ffd45e") + circ(67, 76, 4, "#8a5a2c", NO) + circ(93, 76, 4, "#8a5a2c", NO) + path("M70 88 Q80 97 90 88", "none", 'stroke-width="4"'),
    "sakura": petals(5, 10, 48, "#ffc4d8", 80, 84) + circ(80, 84, 12, "#ffe08a"),
    "globe": circ(80, 80, 62, "#8ccbf0") + path("M40 34 Q66 30 72 52 Q58 62 56 80 Q34 84 20 72 Q22 48 40 34 Z", "#93d18b", 'stroke-width="4"') + path("M96 60 Q124 48 140 72 Q142 98 122 122 Q104 118 104 96 Q88 82 96 60 Z", "#93d18b", 'stroke-width="4"') + path("M56 112 Q72 104 84 118 Q80 136 72 140 Q58 132 56 112 Z", "#93d18b", 'stroke-width="4"') + shine(58, 40, 8),
    "chart": rect(16, 20, 128, 120, 16, "#fffdf6") + rect(34, 86, 22, 36, 5, "#7fc4ea", 'stroke-width="4"') + rect(68, 64, 22, 58, 5, "#ffc860", 'stroke-width="4"') + rect(102, 42, 22, 80, 5, "#7ccf9c", 'stroke-width="4"'),
    "gift": rect(24, 70, 112, 72, 10, "#f7a6b4") + rect(14, 46, 132, 30, 9, "#fbbecb") + rect(68, 46, 24, 96, 0, "#fff0c9") + path("M80 46 C60 10 30 16 36 34 Q42 46 80 46 C100 10 130 16 124 34 Q118 46 80 46 Z", "#ffd070"),
    "key": circ(52, 56, 36, "#ffce5e") + circ(46, 50, 12, "#fff8ea") + path("M76 74 L138 136 L120 146 L110 132 L102 138 L92 124 L64 90 Z", "#ffce5e") + shine(70, 38, 6),
    "megaphone": path("M22 66 L104 26 V120 L22 90 Z", "#f28b82") + path("M104 26 Q124 72 104 120 Z", "#ffd9cf") + rect(14, 62, 22, 32, 8, "#fffaf0") + path("M44 98 L54 134 H72 L64 104", "#d9a873") + path("M130 48 L146 38 M134 74 H152 M130 98 L146 108", "none", 'stroke="#f2a24d" stroke-width="7"'),
    "gear": gear(),
}

F, I = "ui/flow/", "ui/icon-"
# 表の ます（左上から 右へ）。(名前, 今 ある 絵 または None＝DRAW)
SHEETS = [
    [
        ("bulb", "ui/menu-tip"), ("chat", F + "chat"), ("calendar", None), ("cross", None), ("check", I + "check"), ("document", None), ("clipboard", None), ("office", F + "office"),
        ("yen", F + "yen"), ("memo", "ui/menu-memo"), ("eyes", None), ("tea", None), ("people", None), ("pencil", I + "quiz"), ("pin", None), ("home", I + "home"),
        ("mic", F + "mic"), ("raise", None), ("phone", F + "phone"), ("flask", None), ("bento", F + "bento"), ("arrow", None), ("ring", None), ("receipt", F + "receipt"),
        ("box", None), ("book", I + "library"), ("laptop", F + "laptop"), ("magnifier", F + "magnifier"), ("bow", F + "bow"), ("mail", F + "mail"), ("handshake", F + "handshake"), ("monitor", None),
        ("smartphone", F + "smartphone"), ("thumb", None), ("hourglass", F + "hourglass"), ("calculator", F + "pin"), ("map", "ui/menu-map"), ("idcard", F + "idcard"), ("star", I + "star"), ("palm", None),
    ],
    [
        ("shop", F + "door"), ("question", None), ("clock", F + "clock"), ("moon", F + "moon"), ("castle", None), ("point", F + "point"), ("target", None), ("lock", I + "lock"),
        ("person", None), ("warning", F + "stop"), ("tie", None), ("camera", None), ("sparkle", None), ("speak", F + "speak"), ("books", "ui/lib-bookend"), ("party", None),
        ("ticket", F + "ticket"), ("loop", F + "transfer"), ("train", F + "station"), ("sprout", None), ("folder", None), ("fire", I + "fire"), ("speaker", None), ("chair", F + "chair"),
        ("sun", None), ("sakura", None), ("onigiri", F + "onigiri"), ("chart", None), ("tool", F + "wrench"), ("tag", F + "tag"), ("globe", None), ("gift", None),
        ("key", None), ("megaphone", None), ("scroll", "ui/menu-cert"), ("ear", F + "ear"), ("umbrella", F + "umbrella"), ("bag", "ui/menu-bag"), ("trophy", I + "trophy"), ("gear", None),
    ],
]
CELL = 96


def cell(name, src):
    big = 384
    if src is None:
        im = soften(svg_to_image(DRAW[name], big))
        scale = 0.92
    else:
        im = Image.open(os.path.join(IMG, src + ".webp")).convert("RGBA")
        im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
        scale = 0.94
    k = CELL * scale / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    out = Image.new("RGBA", (CELL, CELL))
    out.alpha_composite(im, ((CELL - im.width) // 2, (CELL - im.height) // 2))
    return out


def emoji():
    os.makedirs(os.path.join(UI, "emoji"), exist_ok=True)
    for n, names in enumerate(SHEETS, 1):
        sheet = Image.new("RGBA", (CELL * 8, CELL * 5))
        for i, (name, src) in enumerate(names):
            sheet.paste(cell(name, src), (i % 8 * CELL, i // 8 * CELL))
        p = os.path.join(UI, "emoji", f"emoji-{n}.webp")
        sheet.save(p, quality=40, alpha_quality=60, method=6)
        print(p, os.path.getsize(p))


def crop169(src, x0, y0, w):
    """もとの 絵の 割合（0〜1）で 左上と 幅を 決めて、16:9 に 切りぬく。"""
    im = Image.open(os.path.join(IMG, src + ".webp")).convert("RGB")
    W = round(im.width * w)
    H = round(W * 9 / 16)
    x, y = round(im.width * x0), round(im.height * y0)
    return im.crop((x, y, x + W, y + H)).resize((960, 540), Image.LANCZOS)


def train_window():
    """電車の 窓（外は 春の 町。中は 木目の かべと 座席の 背）。3倍で かいて ちぢめる。"""
    S = 2
    view = crop169("ui/bg-area-kurashi", 0.02, 0.0, 0.9).resize((960 * S, 540 * S), Image.LANCZOS)
    wall = Image.new("RGB", (960 * S, 540 * S), "#f3e4cb")
    d = ImageDraw.Draw(wall)
    for x in range(0, 960 * S, 60 * S):
        d.line((x, 0, x, 540 * S), fill="#ecd9ba", width=3 * S)
    mask = Image.new("L", wall.size, 0)
    m = ImageDraw.Draw(mask)
    panes = [(70, 66, 470, 356), (490, 66, 890, 356)]
    for x0, y0, x1, y1 in panes:
        d.rounded_rectangle([v * S for v in (x0 - 22, y0 - 22, x1 + 22, y1 + 22)], 52 * S, fill="#d9b98c")
        d.rounded_rectangle([v * S for v in (x0 - 10, y0 - 10, x1 + 10, y1 + 10)], 42 * S, fill="#fffaf0")
        m.rounded_rectangle([v * S for v in (x0, y0, x1, y1)], 34 * S, fill=255)
    wall.paste(view, (0, 0), mask)
    glass = Image.new("L", wall.size, 0)
    g = ImageDraw.Draw(glass)
    for x in (120, 560):
        g.polygon([(x * S, 356 * S), ((x + 150) * S, 66 * S), ((x + 220) * S, 66 * S), ((x + 70) * S, 356 * S)], fill=46)
    wall.paste("#ffffff", (0, 0), ImageChops.multiply(glass, mask))
    d.rounded_rectangle((-20 * S, 392 * S, 980 * S, 600 * S), 40 * S, fill="#4f9d86")
    d.rounded_rectangle((-20 * S, 392 * S, 980 * S, 424 * S), 16 * S, fill="#6bb69e")
    for x in range(-40, 1000, 200):
        d.line((x * S, 424 * S, x * S, 540 * S), fill="#438a76", width=5 * S)
    d.rounded_rectangle((-20 * S, 14 * S, 980 * S, 26 * S), 6 * S, fill="#c9ced2")
    for x in (100, 240, 380, 580, 720, 860):
        d.line((x * S, 20 * S, x * S, 78 * S), fill="#b88f62", width=8 * S)
        d.ellipse([v * S for v in (x - 24, 74, x + 24, 122)], outline="#fffaf0", width=9 * S)
        d.ellipse([v * S for v in (x - 26, 72, x + 26, 124)], outline="#c9ab83", width=2 * S)
    return wall.resize((960, 540), Image.LANCZOS)


LOADING = {
    "sakura": lambda: crop169("tips/arukitabe", 0.05, 0.08, 0.9),
    "eki": lambda: crop169("tips/kakekomi", 0.05, 0.1, 0.9),
    "kaisha": lambda: crop169("ui/bg-area-ses", 0.12, 0.0, 0.8),
    "shiro": lambda: crop169("ido/tenshu-3", 0.0, 0.05, 1.0),
    "matsuri": lambda: crop169("tips/nijikai", 0.05, 0.06, 0.9),
    "mado": train_window,
}


def loading():
    os.makedirs(os.path.join(UI, "loading"), exist_ok=True)
    for name, make in LOADING.items():
        im = make().filter(ImageFilter.UnsharpMask(1.2, 60, 2))
        p = os.path.join(UI, "loading", f"{name}.webp")
        for q in (80, 74, 68, 62, 56, 50, 44, 38, 32):
            im.save(p, quality=q, method=6)
            if os.path.getsize(p) <= 60_000:
                break
        print(p, os.path.getsize(p), q)


if __name__ == "__main__":
    what = sys.argv[1:] or ["emoji", "loading"]
    if "emoji" in what:
        emoji()
    if "loading" in what:
        loading()
