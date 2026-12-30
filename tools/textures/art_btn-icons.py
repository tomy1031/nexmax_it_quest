#!/usr/bin/env python3
"""ボタンの アイコンの 表（public/img/ui/emoji/btn-icons.webp。横8 × たて12 ます。1ます 80px）。
付けるのは「主人公が 物語の 中で する 動き」だけ（話す・聞く・たのむ…。docs/design/34_画面の部品の一覧.md §5）。
たて3段ずつ、ボタンの 色ごとに 同じ 絵の 色ちがい（緑・からし・赤・クリーム）。ふちの 線は 引かない。使う 色は 4つだけ:
  L=明るい 面（クリーム）  M=ボタンに 近い 明るい 色  D=ボタンより こい 色  A=小さな さし色  （B=ボタンの 色。ぬけた 所）
ますの 順は src/ui/BtnIcon.tsx の BTN_ICONS と 同じ（tests/ui-parts.test.ts が 見る）。
使い方: python3 tools/textures/art_btn-icons.py
"""
import importlib.util, os, sys
from PIL import Image

_s = importlib.util.spec_from_file_location("art_ui_core", os.path.join(os.path.dirname(__file__), "art_ui-core.py"))
core = importlib.util.module_from_spec(_s)
_s.loader.exec_module(core)
rect, circ, path = core.rect, core.circ, core.path

CELL = 80
L, M, D, A, B = "{L}", "{M}", "{D}", "{A}", "{B}"
TONES = [
    {"L": "#fff6e4", "M": "#a9dcc0", "D": "#0b4a32", "A": "#ffcf66", "B": "#17845a"},  # 緑
    {"L": "#fff6e4", "M": "#f2cd86", "D": "#5c3a0e", "A": "#cdeaee", "B": "#a57a25"},  # からし
    {"L": "#fff6e4", "M": "#ffc3ba", "D": "#7a1526", "A": "#ffd98a", "B": "#cf3347"},  # 赤
    {"L": "#6b4f3f", "M": "#c9ad92", "D": "#fffaf0", "A": "#cf5a4a", "B": "#fffaf0"},  # クリームの 札
]


def line(d, color, w):
    return path(d, "none", f'stroke="{color}" stroke-width="{w}"')


def spin(a, g, k=1.0):
    return f'<g transform="rotate({a} 80 80) translate(80 80) scale({k}) translate(-80 -80)">{g}</g>'


def oval(x, y, rx, ry, fill):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}"/>'


ICONS = {
    # 1段目
    "mic": line("M32 74 V80 A48 48 0 0 0 128 80 V74 M80 128 V146 M52 148 H108", M, 12) + rect(50, 6, 60, 100, 30, L) + line("M68 32 H92 M68 52 H92", D, 9) + path("M50 70 H110 V76 A30 30 0 0 1 50 76 Z", A),
    "speaker": rect(8, 54, 44, 52, 12, M) + path("M36 56 L78 20 Q90 12 90 28 V132 Q90 148 78 140 L36 104 Z", L) + line("M110 58 Q124 80 110 102", A, 12) + line("M130 36 Q158 80 130 124", A, 12),
    "stop": rect(26, 26, 108, 108, 26, L) + rect(54, 54, 52, 52, 10, B),
    "chat": path("M34 14 H126 Q152 14 152 40 V84 Q152 110 126 110 H84 L48 144 Q40 150 40 140 V110 H34 Q8 110 8 84 V40 Q8 14 34 14 Z", L) + circ(46, 62, 10, D) + circ(80, 62, 10, D) + circ(114, 62, 10, D),
    "phone": path("M16 34 Q22 14 42 14 Q54 14 58 32 L63 54 Q65 66 54 72 L49 75 Q62 100 86 112 L91 104 Q98 94 110 98 L132 105 Q148 111 147 124 Q145 146 124 148 Q92 150 54 114 Q10 72 16 34 Z", L) + line("M92 42 Q116 46 120 70", A, 11) + line("M94 14 Q144 20 148 68", A, 11),
    "pencil": spin(45, path("M56 14 Q56 0 70 0 H90 Q104 0 104 14 V28 H56 Z", A) + rect(56, 28, 48, 12, 0, D) + rect(56, 40, 48, 74, 0, L) + rect(73, 40, 14, 74, 0, M) + path("M56 114 H104 L80 160 Z", M) + path("M70 141 H90 L80 160 Z", D), 0.98),
    "send": path("M8 74 L144 10 Q154 6 151 17 L116 136 Q112 149 101 140 L70 114 Z", L) + path("M151 12 L62 96 L62 138 Q62 150 71 141 L90 128 L74 114 Z", M) + line("M146 16 L66 100", D, 5),
    "food": line("M104 54 L130 8 M80 54 L98 6", A, 9) + path("M24 70 Q28 38 80 38 Q132 38 136 70 Z", L) + path("M6 68 H154 C154 112 130 134 108 140 V150 H52 V140 C30 134 6 112 6 68 Z", M) + line("M34 94 Q80 110 126 94", D, 9),
    # 2段目
    "cart": line("M8 22 H30 L50 108 H132", L, 13) + path("M34 38 H152 L136 92 H46 Z", L) + line("M74 52 L78 80 M112 52 L108 80", D, 8) + circ(64, 134, 14, A) + circ(120, 134, 14, A),
    "camera": path("M46 42 L56 22 Q59 16 66 16 H94 Q101 16 104 22 L114 42 Z", M) + rect(6, 36, 148, 104, 24, L) + circ(80, 88, 36, M) + circ(80, 88, 24, D) + circ(72, 79, 8, L) + circ(130, 60, 8, A),
    "stamp": path("M54 28 Q54 6 80 6 Q106 6 106 28 V74 H54 Z", L) + rect(38, 68, 84, 30, 12, M) + f'<ellipse cx="80" cy="130" rx="56" ry="18" fill="none" stroke="{A}" stroke-width="10"/>' + line("M58 130 H102", A, 8),
    "paper": rect(28, 10, 104, 140, 16, L) + path("M28 26 Q28 10 44 10 H116 Q132 10 132 26 V44 H28 Z", M) + line("M50 68 H110 M50 92 H110", D, 9) + line("M50 118 H84", A, 10),
    "laptop": rect(22, 18, 116, 92, 16, L) + rect(38, 34, 84, 60, 6, D) + line("M52 52 L66 64 L52 76", A, 9) + line("M78 78 H102", L, 9) + path("M4 114 H156 L148 134 Q145 142 136 142 H24 Q15 142 12 134 Z", M),
    "stage": line("M80 104 V126 M80 124 L46 150 M80 124 L114 150", M, 11) + rect(6, 10, 148, 96, 14, L) + rect(34, 62, 20, 28, 4, D) + rect(70, 46, 20, 44, 4, D) + rect(106, 28, 20, 62, 4, A) + "",
    "search": line("M104 104 L140 140", A, 22) + circ(66, 66, 54, L) + circ(66, 66, 36, B) + line("M46 66 Q46 46 66 46", M, 9),
    "wrench": spin(-38, path("M54 6 Q58 4 58 10 V40 L80 52 L102 40 V10 Q102 4 106 6 Q132 20 130 52 Q128 78 106 86 V138 Q106 156 80 156 Q54 156 54 138 V86 Q32 78 30 52 Q28 20 54 6 Z", L) + circ(80, 134, 10, B) + rect(54, 88, 52, 14, 0, M), 0.94),
    # 3段目
    "rocket": spin(38, path("M50 92 L14 126 L32 72 Z", M) + path("M110 92 L146 126 L128 72 Z", M) + path("M60 116 Q80 172 100 116 Z", A) + path("M80 0 C118 30 122 76 106 118 H54 C38 76 42 30 80 0 Z", L) + path("M80 0 C96 13 106 28 111 44 H49 C54 28 64 13 80 0 Z", M) + circ(80, 74, 15, D), 0.95),
    "clock": circ(80, 80, 70, M) + circ(80, 80, 54, L) + line("M80 50 V82 L102 96", D, 12),
    "bow": line("M120 92 V144", M, 28) + line("M116 82 L68 56", L, 38) + line("M74 72 L82 112", L, 13) + circ(34, 72, 27, L) + path("M8 66 Q8 42 34 42 Q62 44 61 72 Q50 66 44 56 Q28 70 8 66 Z", D) + line("M14 118 Q32 134 54 126", A, 9),
    "raise": line("M106 84 L128 22", L, 22) + circ(66, 46, 28, L) + path("M38 44 Q38 14 68 14 Q96 16 95 44 Q80 42 72 32 Q60 44 38 44 Z", D) + path("M24 150 V116 Q24 82 58 82 H84 Q116 82 116 116 V150 Z", M) + line("M136 8 L142 0 M148 22 L158 18", A, 8),
    "clap": spin(-22, rect(34, 52, 44, 92, 20, M) + "".join(rect(x, y, 13, 50, 6, M) for x, y in ((34, 22), (49, 14), (64, 22)))) + spin(20, rect(72, 54, 48, 92, 20, L) + "".join(rect(x, y, 14, 50, 7, L) for x, y in ((72, 26), (88, 16), (104, 24))) + line("M120 104 L134 86", L, 14)) + line("M80 4 V18 M44 8 L50 20 M118 8 L110 20", A, 9),
}


def make(name, tone):
    g = ICONS[name]
    for k, v in tone.items():
        g = g.replace("{" + k + "}", v)
    im = core.svg_to_image(f'<g stroke="none" transform="translate(80 80) scale(.9) translate(-80 -80)">{g}</g>', CELL * 5)
    # ますの はしに 3px の すきまを 残す（ちぢめて 出した とき、となりの 絵が にじまない）
    big = im.width
    x0, y0, x1, y1 = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    room = big - 2 * round(big * 3 / CELL)
    k = min(1, room / (x1 - x0), room / (y1 - y0))
    cut = im.crop((x0, y0, x1, y1)).resize((round((x1 - x0) * k), round((y1 - y0) * k)), Image.LANCZOS)
    out = Image.new("RGBA", (big, big))
    out.paste(cut, ((big - cut.width) // 2, (big - cut.height) // 2))
    return out.resize((CELL, CELL), Image.LANCZOS)


if __name__ == "__main__":
    assert len(ICONS) <= 24, len(ICONS)
    out = Image.new("RGBA", (CELL * 8, CELL * 12))
    for n_tone, tone in enumerate(TONES):
        for i, n in enumerate(ICONS):
            out.paste(make(n, tone), (i % 8 * CELL, (n_tone * 3 + i // 8) * CELL))
    p = os.path.join(core.UI, "emoji", "btn-icons.webp")
    out.save(p, quality=84, alpha_quality=90, method=6)
    print(len(ICONS), p, out.size, os.path.getsize(p))
    if len(sys.argv) > 1:
        out.save(sys.argv[1])
