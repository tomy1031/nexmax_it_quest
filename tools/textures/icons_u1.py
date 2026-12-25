"""絵文字の 代わりの 絵 3〜5まい目の 形（160×160。art_ui-core.py の 部品で 描く）。art_u1-gamen.py が 使う。"""
import importlib.util, math, os

_s = importlib.util.spec_from_file_location("art_ui_core", os.path.join(os.path.dirname(__file__), "art_ui-core.py"))
core = importlib.util.module_from_spec(_s)
_s.loader.exec_module(core)
rect, circ, path, bust, petals, star4, shine, NO = (getattr(core, n) for n in "rect circ path bust petals star4 shine NO".split())


def line(d, color, w):
    return path(d, "none", f'stroke="{color}" stroke-width="{w}"')


def edged(d, color, w):
    """ふちの ある 太い 線。"""
    return path(d, "none", f'stroke-width="{w + 9}"') + line(d, color, w)


def face(mouth, eyes=None, extra="", skin="#ffd98a"):
    e = eyes or circ(58, 74, 7, "#5b4035", NO) + circ(102, 74, 7, "#5b4035", NO)
    return circ(80, 80, 60, skin) + e + mouth + circ(42, 94, 9, "#ffab94", 'stroke="none" opacity="0.8"') + circ(118, 94, 9, "#ffab94", 'stroke="none" opacity="0.8"') + extra


def building(fill, roof, w=92, h=96, rows=3, cols=3):
    x = 80 - w / 2
    g = rect(x, 142 - h, w, h, 8, fill) + rect(x - 7, 132 - h, w + 14, 16, 6, roof)
    dx = w / cols
    for i in range(cols):
        for j in range(rows):
            if j == rows - 1 and i == cols // 2:
                g += rect(x + dx * i + 5, 142 - 26, dx - 10, 26, 3, "#a97a56")
            else:
                g += rect(x + dx * i + 7, 142 - h + 14 + j * 27, dx - 14, 16, 3, "#bfe3f5", 'stroke-width="3"')
    return g


def wheel(x, y, r=14):
    return circ(x, y, r, "#6d5a50") + circ(x, y, r * 0.42, "#fffaf0", NO)


WORK = {
    "smile": face(path("M52 94 Q80 128 108 94 Z", "#ffffff")),
    "think": face(line("M64 106 Q80 98 96 106", "#85634f", 5), circ(60, 72, 7, "#5b4035", NO) + circ(104, 72, 7, "#5b4035", NO) + line("M48 56 L68 52 M96 54 L116 60", "#85634f", 5),
        path("M44 146 C40 120 60 112 74 122 L92 114 C102 112 104 124 94 128 L74 138 C68 150 50 152 44 146 Z", "#ffc56b")),
    "cry": face(path("M60 110 Q80 90 100 110 Z", "#ffffff"), line("M46 70 Q58 80 70 70 M90 70 Q102 80 114 70", "#5b4035", 6), path("M46 84 C38 100 36 112 46 114 C56 112 54 100 46 84 Z", "#8ed0f5", 'stroke-width="3"') + path("M114 84 C106 100 104 112 114 114 C124 112 122 100 114 84 Z", "#8ed0f5", 'stroke-width="3"')),
    "wow": face('<ellipse cx="80" cy="108" rx="14" ry="18" fill="#c9685f"/>', circ(58, 70, 12, "#ffffff") + circ(102, 70, 12, "#ffffff") + circ(58, 71, 5, "#5b4035", NO) + circ(102, 71, 5, "#5b4035", NO)),
    "bug": line("M50 40 L36 22 M110 40 L124 22 M26 76 H8 M134 76 H152 M28 112 L12 124 M132 112 L148 124", "#85634f", 7) + circ(80, 46, 28, "#6d5a50") + circ(80, 92, 54, "#ee7d74") + path("M80 40 V146") + "".join(circ(x, y, 9, "#6d5a50", NO) for x, y in ((56, 74), (104, 74), (50, 104), (110, 104), (66, 126), (94, 126))) + circ(70, 42, 4, "#ffffff", NO) + circ(90, 42, 4, "#ffffff", NO),
    "robot": path("M80 14 V36", "none", 'stroke-width="7"') + circ(80, 14, 9, "#ffd56b") + rect(8, 66, 20, 38, 9, "#8fb9dc") + rect(132, 66, 20, 38, 9, "#8fb9dc") + rect(22, 34, 116, 100, 34, "#d6ebf8") + rect(38, 56, 84, 50, 22, "#3f6a80") + circ(62, 80, 8, "#b6f4ff", NO) + circ(98, 80, 8, "#b6f4ff", NO) + line("M72 94 Q80 100 88 94", "#b6f4ff", 5) + path("M62 118 H98", "none", 'stroke-width="5"'),
    "palette": path("M80 18 C36 18 12 48 12 82 C12 120 44 144 78 142 C96 140 90 122 86 114 C80 98 96 92 112 98 C134 104 150 92 148 72 C144 40 116 18 80 18 Z", "#f2d2a6") + circ(48, 60, 13, "#ee7d74", 'stroke-width="3"') + circ(86, 44, 13, "#ffd070", 'stroke-width="3"') + circ(120, 66, 12, "#8fd09a", 'stroke-width="3"') + circ(42, 98, 13, "#7fb6e0", 'stroke-width="3"'),
    "ruler": path("M22 138 V26 L134 138 Z", "#ffd98a") + path("M46 114 V80 L80 114 Z", "#fff8ea") + "".join(path(f"M22 {y} h{12 if i % 2 else 18}", "none", 'stroke-width="4"') for i, y in enumerate(range(54, 134, 16))),
    "ban": circ(80, 80, 60, "#ffffff") + circ(80, 80, 50, "none", 'stroke="#e8706c" stroke-width="18"') + line("M46 46 L114 114", "#e8706c", 18) + circ(80, 80, 60, "none"),
    "trash": path("M34 48 H126 L116 142 Q115 148 108 148 H52 Q45 148 44 142 Z", "#a9c6d6") + rect(22, 32, 116, 20, 9, "#8fb0c4") + rect(62, 16, 36, 18, 7, "#8fb0c4") + line("M62 68 L66 128 M80 68 V128 M98 68 L94 128", "#eef6fa", 7),
    "headphones": path("M24 96 V82 C24 40 50 18 80 18 C110 18 136 40 136 82 V96", "none", 'stroke-width="22"') + line("M24 96 V82 C24 40 50 18 80 18 C110 18 136 40 136 82 V96", "#5f8fc4", 12) + rect(10, 84, 34, 56, 15, "#8fc3ec") + rect(116, 84, 34, 56, 15, "#8fc3ec") + rect(34, 90, 16, 44, 8, "#fff3dc") + rect(110, 90, 16, 44, 8, "#fff3dc"),
    "medal": path("M44 14 H74 L92 62 L64 76 Z", "#7fb6e0") + path("M116 14 H86 L68 62 L96 76 Z", "#f28b82") + circ(80, 102, 42, "#ffd15c") + circ(80, 102, 30, "#ffe59b", 'stroke-width="3"') + path("M80 80 L87 95 L103 97 L91 108 L94 124 L80 116 L66 124 L69 108 L57 97 L73 95 Z", "#fff8ea", 'stroke-width="3"'),
    "frame": rect(14, 24, 132, 112, 14, "#d8a670") + rect(30, 40, 100, 80, 6, "#cdeaf8") + circ(106, 62, 10, "#ffd45e", 'stroke-width="3"') + path("M30 120 L66 76 L90 102 L104 90 L130 120 Z", "#8fd09a", 'stroke-width="4"'),
    "postbox": rect(66, 118, 28, 30, 4, "#c94f4a") + path("M28 122 V56 Q28 16 80 16 Q132 16 132 56 V122 Z", "#ea6a5e") + rect(20, 110, 120, 16, 7, "#d9574d") + rect(48, 54, 64, 14, 6, "#7a3a34") + rect(56, 80, 48, 22, 5, "#fff6e6", 'stroke-width="4"') + shine(48, 36, 7),
    "rocket": path("M52 104 L26 122 L36 86 Z", "#ee7d74") + path("M108 104 L134 122 L124 86 Z", "#ee7d74") + path("M80 10 C110 36 116 74 104 112 H56 C44 74 50 36 80 10 Z", "#fffaf0") + path("M80 10 C94 22 102 36 106 50 H54 C58 36 66 22 80 10 Z", "#ee7d74") + circ(80, 72, 15, "#8ed0f5") + path("M64 114 Q80 156 96 114 Z", "#ffb84a"),
    "cap": path("M36 74 V108 Q80 134 124 108 V74 Z", "#5b7fb0") + path("M80 32 L152 66 L80 100 L8 66 Z", "#6f97cc") + path("M80 66 L134 78 V112", "none", 'stroke="#f2b632" stroke-width="7"') + circ(134, 118, 9, "#ffd15c"),
    "puzzle": path("M22 46 H60 C50 22 92 14 92 34 C92 42 86 44 88 46 H126 V84 C150 72 158 112 138 114 C130 114 128 108 126 110 V142 H88 C98 118 56 112 58 130 C58 138 64 140 62 142 H22 Z", "#7ccfae") + shine(42, 64, 7),
    "link": f'<g transform="rotate(-38 80 80)">' + edged("M70 58 H42 A22 22 0 0 0 42 102 H70 M90 58 H118 A22 22 0 0 1 118 102 H90 M58 80 H102", "#8fb9dc", 14) + "</g>",
    "printer": rect(40, 16, 80, 44, 6, "#fffdf6") + rect(14, 52, 132, 62, 16, "#a9bccd") + circ(122, 74, 6, "#8fe0a8", 'stroke-width="3"') + rect(38, 92, 84, 52, 6, "#fffdf6") + line("M54 110 H106 M54 126 H88", "#9fc0d8", 7),
    "plus": circ(80, 80, 62, "#52b788") + circ(80, 80, 50, "none", 'stroke="#ffffff" stroke-width="3" opacity="0.35"') + line("M80 50 V110 M50 80 H110", "#ffffff", 16),
    "music": path("M58 36 L128 20 V108", "none", 'stroke-width="13"') + path("M58 36 L128 20 V48 L58 64 Z", "#c9a3e8") + path("M58 36 V120", "none", 'stroke-width="13"') + line("M58 40 V120 M128 26 V104", "#b98fe0", 6) + '<ellipse cx="42" cy="122" rx="23" ry="18" fill="#c9a3e8"/><ellipse cx="112" cy="108" rx="23" ry="18" fill="#c9a3e8"/>',
    "tshirt": path("M54 22 L14 46 L30 80 L46 72 V140 H114 V72 L130 80 L146 46 L106 22 Q80 44 54 22 Z", "#7fc4ea") + line("M62 96 H98", "#ffffff", 9),
    "letters": rect(12, 44, 70, 70, 14, "#ffd98a") + rect(78, 44, 70, 70, 14, "#a9d8f2") + line("M30 98 L47 58 L64 98 M37 84 H57", "#7a4f2a", 8) + line("M96 66 H130 M112 56 V98 M126 74 C118 100 94 104 96 90 C98 78 126 74 130 88 C132 98 122 102 118 102", "#2f6a8c", 6),
    "clapper": rect(16, 66, 128, 74, 12, "#5f6f86") + path("M16 62 L138 30 L144 52 L22 84 Z", "#fffaf0") + "".join(path(f"M{x} {61 - (x - 20) * 0.262:.0f} l18 {-4.7} l-2 23 l-18 4.7 Z", "#5f6f86", 'stroke="none"') for x in (34, 70, 106)) + path("M16 62 L138 30 L144 52 L22 84 Z") + path("M70 88 L100 104 L70 120 Z", "#ffd56b", 'stroke-width="4"'),
    "masks": path("M66 40 H146 V84 C146 118 126 132 106 132 C86 132 66 118 66 84 Z", "#9fc8ee") + line("M84 72 H96 M116 72 H128 M92 110 Q106 96 120 110", "#4d6f92", 6) + path("M14 22 H98 V70 C98 104 76 120 56 120 C36 120 14 104 14 70 Z", "#ffd070") + line("M32 54 Q40 46 48 54 M66 54 Q74 46 82 54", "#7a4f2a", 6) + path("M34 78 Q56 104 80 78 Z", "#ffffff"),
    "hide": path("M10 82 Q80 14 150 82 Q80 146 10 82 Z", "#ffffff") + circ(80, 80, 26, "#8fb9dc") + circ(80, 80, 11, "#5b4035", NO) + edged("M30 134 L130 28", "#ee7d74", 11),
    "bell": path("M80 18 C112 18 124 42 124 74 C124 98 132 104 140 114 H20 C28 104 36 98 36 74 C36 42 48 18 80 18 Z", "#ffcf5c") + circ(80, 16, 9, "#ffcf5c") + path("M62 116 A18 18 0 0 0 98 116 Z", "#e79a2c") + shine(58, 52, 7),
    "suitcase": path("M58 40 V20 H102 V40", "none", 'stroke-width="9"') + rect(26, 38, 108, 98, 18, "#7fb6e0") + line("M54 40 V134 M106 40 V134", "#5d93bf", 7) + rect(66, 74, 28, 22, 6, "#fff3dc", 'stroke-width="4"') + wheel(48, 142, 9) + wheel(112, 142, 9),
    "helmet": path("M22 104 C22 56 48 30 80 30 C112 30 138 56 138 104 Z", "#ffd15c") + rect(10, 100, 140, 22, 11, "#ffc13d") + path("M66 32 H94 V72 H66 Z", "#ffe59b") + path("M48 46 V84 M112 46 V84", "none", 'stroke-width="4" opacity="0.5"'),
    "bolt": path("M94 10 L34 88 H72 L60 150 L128 66 H86 Z", "#ffd045"),
    "shield": path("M80 12 L138 32 V76 C138 114 110 136 80 148 C50 136 22 114 22 76 V32 Z", "#78b4e0") + path("M80 28 L122 42 V76 C122 104 102 120 80 130 Z", "#a5d0ef", NO) + line("M54 80 L74 100 L108 58", "#ffffff", 13),
    "clip": f'<g transform="rotate(32 80 80)">' + edged("M104 46 V108 A24 24 0 0 1 56 108 V42 A17 17 0 0 1 90 42 V100 A8 8 0 0 1 74 100 V56", "#8fa9c4", 7) + "</g>",
    "scissors": path("M60 96 L118 16 L126 28 L82 104 Z", "#cfd9e2") + path("M100 96 L42 16 L34 28 L78 104 Z", "#e1e8ee") + circ(48, 120, 22, "#fffaf0") + circ(112, 120, 22, "#fffaf0") + circ(48, 120, 22, "none", 'stroke="#ee7d74" stroke-width="11"') + circ(112, 120, 22, "none", 'stroke="#ee7d74" stroke-width="11"') + circ(80, 88, 5, "#85634f", NO),
    "cabinet": rect(30, 14, 100, 130, 12, "#a9bccd") + "".join(rect(40, y, 80, 34, 6, "#cddae4") + rect(66, y + 12, 28, 9, 4, "#fffaf0", 'stroke-width="3"') for y in (24, 62, 100)),
    "card": f'<g transform="rotate(-8 80 80)">' + rect(12, 34, 136, 90, 14, "#7ccfae") + rect(12, 52, 136, 18, 0, "#4f8f78", NO) + rect(28, 82, 30, 22, 5, "#ffd98a", 'stroke-width="4"') + line("M74 104 H128", "#ffffff", 7) + rect(12, 34, 136, 90, 14, "none") + "</g>",
    "news": rect(14, 26, 118, 112, 10, "#fffdf6") + path("M132 52 H146 V126 Q146 138 134 138 H122", "#e6dccb") + rect(28, 42, 90, 16, 4, "#8fa9c4", NO) + rect(28, 68, 40, 36, 5, "#bfe3f5", 'stroke-width="4"') + line("M80 72 H116 M80 86 H116 M80 100 H116 M28 120 H116", "#c9b9a4", 6),
    "broom": path("M124 14 L78 78", "none", 'stroke-width="17"') + line("M124 14 L78 78", "#d9a26a", 8) + path("M58 66 L94 92 L70 144 Q32 142 14 106 Z", "#ffd37a") + path("M50 88 L30 112 M64 98 L46 128 M80 106 L64 136", "none", 'stroke-width="4" opacity="0.55"') + path("M54 62 L98 94", "none", 'stroke="#ee7d74" stroke-width="10"'),
    "scales": path("M80 22 V132 M48 138 H112", "none", 'stroke-width="10"') + path("M24 46 L136 34", "none", 'stroke-width="9"') + circ(80, 26, 9, "#ffd15c") + path("M24 46 L6 88 M24 46 L46 88 M136 34 L114 76 M136 34 L156 76", "none", 'stroke-width="4"') + path("M2 88 H50 Q46 110 26 110 Q6 110 2 88 Z", "#ffd070") + path("M110 76 H158 Q154 98 134 98 Q114 98 110 76 Z", "#8fd0c4"),
    "pad": path("M46 44 H114 C146 44 158 112 142 128 C128 142 112 112 104 104 H56 C48 112 32 142 18 128 C2 112 14 44 46 44 Z", "#b9a5e6") + line("M50 62 V90 M36 76 H64", "#ffffff", 9) + circ(108, 66, 8, "#ffd070", 'stroke-width="3"') + circ(122, 84, 8, "#f79a92", 'stroke-width="3"'),
    "tray": path("M14 84 H46 L58 104 H102 L114 84 H146 V124 Q146 138 132 138 H28 Q14 138 14 124 Z", "#a9c6d6") + path("M80 14 V74 M56 52 L80 76 L104 52", "none", 'stroke-width="23"') + line("M80 14 V74 M56 52 L80 76 L104 52", "#5bb38a", 13),
    "woman": path("M36 104 C22 44 50 22 80 22 C110 22 138 44 124 104 Z", "#8a5b43") + bust(80, 84, 1.2, "#8a5b43", "#f7a6b4"),
    "man": bust(80, 84, 1.24, "#4f3d35", "#5f7fae") + path("M72 108 H88 L84 124 L88 150 H72 L76 124 Z", "#ee7d74", 'stroke-width="4"'),
}

LIFE = {
    "door": rect(34, 14, 92, 130, 8, "#a97a56") + rect(46, 28, 68, 116, 4, "#d9a26a") + rect(56, 40, 48, 34, 5, "#ffe9bd", 'stroke-width="4"') + rect(56, 86, 48, 44, 5, "#c98f58", 'stroke-width="4"') + circ(104, 86, 6, "#ffd15c", 'stroke-width="3"') + path("M22 146 H138", "none", 'stroke-width="7"'),
    "walk": path("M76 96 L56 142 M80 96 L108 138", "none", 'stroke-width="25"') + line("M76 96 L56 140 M80 96 L107 136", "#5b7fb0", 15) + path("M60 60 L36 84 M92 60 L118 82", "none", 'stroke-width="21"') + line("M60 60 L36 84 M92 60 L118 82", "#7cc3a4", 12) + rect(56, 50, 44, 56, 18, "#7cc3a4") + circ(80, 32, 23, "#ffe0c4") + path("M57 32 C56 8 74 6 84 8 C100 8 106 20 103 32 C94 28 88 22 86 18 C78 26 66 30 57 32 Z", "#6b4c3c"),
    "school": rect(12, 70, 136, 72, 6, "#fff3dc") + path("M52 142 V46 L80 22 L108 46 V142 Z", "#ffe3b3") + path("M44 52 L80 20 L116 52", "none", 'stroke="#ee7d74" stroke-width="12"') + circ(80, 60, 11, "#ffffff") + path("M80 54 V61 H86", "none", 'stroke-width="3"') + "".join(rect(x, y, 18, 16, 3, "#bfe3f5", 'stroke-width="3"') for x in (22, 122 - 4) for y in (82, 110)) + rect(68, 108, 24, 34, 5, "#a97a56"),
    "bank": path("M80 16 L148 56 H12 Z", "#e9dcc4") + "".join(rect(x, 62, 16, 58, 3, "#fff8ea") for x in (24, 54, 90, 120)) + rect(12, 54, 136, 12, 4, "#d9c6a3") + rect(8, 120, 144, 22, 5, "#d9c6a3") + circ(80, 40, 9, "#ffd15c", 'stroke-width="3"'),
    "hospital": building("#ffffff", "#9fd8cc", 104, 98, 3, 3) + circ(80, 32, 24, "#ffffff") + line("M80 18 V46 M66 32 H94", "#ee7d74", 11),
    "torii": rect(34, 46, 15, 100, 4, "#e8604c") + rect(111, 46, 15, 100, 4, "#e8604c") + rect(26, 66, 108, 14, 4, "#e8604c") + path("M6 24 Q80 44 154 24 L148 48 Q80 60 12 48 Z", "#e8604c") + path("M6 24 Q80 44 154 24 L153 32 Q80 50 7 32 Z", "#5b4b48", NO) + rect(72, 46, 16, 22, 3, "#ffd98a", 'stroke-width="4"'),
    "lantern": path("M80 8 V24", "none", 'stroke-width="6"') + path("M52 30 H108 C144 56 144 104 108 130 H52 C16 104 16 56 52 30 Z", "#f0705f") + path("M36 52 Q80 62 124 52 M27 80 Q80 90 133 80 M36 108 Q80 118 124 108", "none", 'stroke-width="4" opacity="0.5"') + rect(50, 20, 60, 14, 6, "#5b4b48") + rect(50, 124, 60, 14, 6, "#5b4b48") + shine(50, 66, 9),
    "fireworks": circ(80, 80, 68, "#33467c") + "".join(line(f"M{80 + 20 * math.cos(a):.1f} {74 + 20 * math.sin(a):.1f} L{80 + 46 * math.cos(a):.1f} {74 + 46 * math.sin(a):.1f}", c, 7) for i in range(10) for a in [math.radians(36 * i)] for c in [("#ffd56b", "#ff9fb4", "#9fe0f5")[i % 3]]) + circ(80, 74, 9, "#fff3c4", NO),
    "kadomatsu": "".join(rect(x, y, 22, 110 - y, 6, "#8fcf86") + f'<ellipse cx="{x + 11}" cy="{y + 3}" rx="11" ry="6" fill="#e2f4cf"/>' for x, y in ((38, 40), (100, 40), (69, 14))) + "".join(line(d, "#4f9a62", 7) for d in ("M36 104 L14 74", "M44 106 L28 64", "M124 104 L146 74", "M116 106 L132 64")) + rect(30, 100, 100, 44, 9, "#e2b27c") + path("M30 118 H130 M30 130 H130", "none", 'stroke-width="4" opacity="0.5"') + circ(80, 104, 11, "#ff9fb4") + circ(58, 102, 8, "#ee7d74", 'stroke-width="3"') + circ(102, 102, 8, "#ee7d74", 'stroke-width="3"'),
    "cart": path("M8 24 H32 L50 104 H128", "none", 'stroke-width="9"') + path("M36 42 H146 L130 94 H48 Z", "#7fc4ea") + path("M64 44 L70 92 M92 44 V92 M120 44 L112 92 M42 66 H138", "none", 'stroke="#ffffff" stroke-width="5"') + path("M36 42 H146 L130 94 H48 Z") + wheel(62, 128) + wheel(116, 128),
    "shopping": path("M54 58 V42 A26 26 0 0 1 106 42 V58", "none", 'stroke-width="8"') + path("M26 52 H134 L144 146 H16 Z", "#ff9fb4") + path("M26 52 H134 L137 78 H23 Z", "#ffc2cf", NO) + path("M26 52 H134 L144 146 H16 Z") + circ(80, 108, 15, "#fff8ea", 'stroke-width="4"'),
    "meal": circ(76, 88, 58, "#fffdf6") + circ(76, 88, 40, "#f3ead8", 'stroke-width="3"') + path("M50 92 C50 68 72 62 92 70 C112 78 106 108 80 110 C62 112 50 106 50 92 Z", "#fffaf0") + circ(80, 90, 13, "#ffc24d", 'stroke-width="4"') + edged("M150 20 L112 146 M136 14 L104 142", "#d9654f", 5),
    "rice": "".join(circ(x, y, r, "#fffdf6") for x, y, r in ((52, 56, 24), (80, 44, 28), (108, 56, 24))) + rect(26, 52, 108, 22, 6, "#fffdf6", NO) + path("M16 72 H144 C144 112 122 134 104 138 H56 C38 134 16 112 16 72 Z", "#6fa3cf") + line("M28 88 Q80 104 132 88", "#ffffff", 6) + rect(56, 136, 48, 10, 4, "#5b8bb5"),
    "noodle": '<ellipse cx="80" cy="70" rx="66" ry="24" fill="#f2c069"/>' + line("M34 66 Q50 54 62 68 T92 66 T124 66 M42 78 Q58 68 72 80 T104 78", "#fff0c4", 7) + path("M96 58 A16 16 0 0 1 126 62 L108 74 Z", "#fffdf6", 'stroke-width="4"') + circ(112, 64, 6, "#ffb84a", NO) + path("M14 72 C14 116 40 138 58 140 H102 C120 138 146 116 146 72 Q80 104 14 72 Z", "#ee7d74") + line("M36 100 Q80 118 124 100", "#fff3dc", 6) + edged("M128 8 L84 62 M148 18 L98 66", "#c98f58", 5),
    "pot": path("M42 26 Q34 16 42 6 M80 22 Q72 12 80 2 M118 26 Q110 16 118 6", "none", 'stroke="#cfc3b4" stroke-width="6"') + "".join(circ(x, y, r, c) for x, y, r, c in ((44, 56, 17, "#fffdf6"), (74, 48, 19, "#a4dd92"), (106, 54, 18, "#ffb27a"), (128, 60, 13, "#fffdf6"))) + rect(4, 70, 26, 16, 7, "#5b4b48") + rect(130, 70, 26, 16, 7, "#5b4b48") + path("M18 62 H142 V104 Q142 138 108 138 H52 Q18 138 18 104 Z", "#8a6a58") + line("M34 84 H126", "#b3917c", 7),
    "coffee": path("M56 30 Q48 20 56 8 M86 30 Q78 20 86 8", "none", 'stroke="#cfc3b4" stroke-width="7"') + path("M114 66 H128 A20 20 0 0 1 128 106 H112", "none", 'stroke-width="12"') + path("M22 48 H118 V104 Q118 132 90 132 H50 Q22 132 22 104 Z", "#fffaf0") + '<ellipse cx="70" cy="50" rx="48" ry="12" fill="#9a6a48"/>' + rect(12, 134, 118, 12, 6, "#e2b27c"),
    "drink": edged("M86 40 L98 4 L122 8", "#ee7d74", 7) + path("M38 48 H122 L110 146 H50 Z", "#dff3ff") + path("M42 78 H118 L110 146 H50 Z", "#ffb84a", NO) + path("M38 48 H122 L110 146 H50 Z") + rect(30, 36, 100, 16, 7, "#fffaf0") + rect(62, 90, 20, 20, 5, "#ffe59b", 'stroke-width="3" transform="rotate(14 72 100)"'),
    "battery": rect(60, 10, 40, 18, 5, "#a9bccd") + rect(36, 22, 88, 124, 16, "#fffaf0") + rect(48, 62, 64, 72, 8, "#7ccf9c", NO) + path("M86 48 L58 92 H78 L72 124 L104 80 H84 Z", "#ffd045", 'stroke-width="4"'),
    "bear": circ(38, 40, 21, "#c98f58") + circ(122, 40, 21, "#c98f58") + circ(38, 40, 10, "#f2c9a0", NO) + circ(122, 40, 10, "#f2c9a0", NO) + circ(80, 82, 60, "#d9a26a") + '<ellipse cx="80" cy="104" rx="27" ry="21" fill="#fbe6cb" stroke-width="4"/>' + circ(56, 74, 6, "#5b4035", NO) + circ(104, 74, 6, "#5b4035", NO) + '<ellipse cx="80" cy="95" rx="9" ry="6" fill="#5b4035" stroke="none"/>' + line("M80 100 V108 M70 114 Q80 120 90 114", "#85634f", 4),
    "shinkansen": path("M4 118 C20 78 58 46 156 42 V118 Z", "#fffdf6") + path("M6 112 C40 100 100 98 156 98 V84 C100 84 48 88 18 98 Z", "#5b8fd0", 'stroke-width="3"') + path("M44 78 C56 66 70 60 84 58 V76 Q60 76 44 78 Z", "#7fb0cc", 'stroke-width="4"') + rect(98, 58, 18, 16, 5, "#7fb0cc", 'stroke-width="4"') + rect(126, 58, 18, 16, 5, "#7fb0cc", 'stroke-width="4"') + path("M2 132 H158", "none", 'stroke-width="7"'),
    "plane": f'<g transform="rotate(-24 80 80)">' + path("M70 76 L34 24 H52 L104 74 Z", "#9fc8ee") + path("M18 56 H34 L46 78 H26 Z", "#9fc8ee") + path("M14 74 H116 C142 74 154 84 154 90 C154 96 140 102 116 102 H46 C26 102 14 92 14 74 Z", "#fffdf6") + path("M74 96 L44 142 H62 L108 96 Z", "#7fb6e0") + "".join(circ(x, 86, 4, "#7fb0cc", NO) for x in (66, 82, 98)) + path("M124 78 Q138 80 144 86 H124 Z", "#7fb0cc", 'stroke-width="3"') + "</g>",
    "truck": rect(6, 40, 90, 74, 9, "#fff3dc") + path("M96 62 H128 L152 90 V114 H96 Z", "#7ccfae") + path("M108 72 H124 L138 90 H108 Z", "#dff3ff", 'stroke-width="4"') + line("M20 64 H82", "#f2a24d", 9) + wheel(38, 120, 17) + wheel(120, 120, 17),
    "bicycle": circ(38, 106, 32, "#eef7fb") + circ(122, 106, 32, "#eef7fb") + edged("M38 106 L62 58 H104 L122 106 M62 58 L82 106 H38 M82 106 L104 58 M104 58 L98 38 H116", "#ee7d74", 6) + edged("M50 48 H72", "#8a6a58", 8),
    "deer": path("M52 44 C40 34 38 22 42 10 M46 28 L30 20 M108 44 C120 34 122 22 118 10 M114 28 L130 20", "none", 'stroke-width="8"') + path("M34 62 Q10 50 8 36 Q32 36 46 52 Z", "#d9a26a") + path("M126 62 Q150 50 152 36 Q128 36 114 52 Z", "#d9a26a") + path("M44 48 Q80 28 116 48 C126 84 112 140 80 146 C48 140 34 84 44 48 Z", "#dfae78") + path("M62 104 Q80 92 98 104 C100 128 92 142 80 144 C68 142 60 128 62 104 Z", "#fbe6cb", NO) + circ(56, 82, 6, "#5b4035", NO) + circ(104, 82, 6, "#5b4035", NO) + '<ellipse cx="80" cy="118" rx="10" ry="7" fill="#5b4035" stroke="none"/>' + "".join(circ(x, y, 4, "#fff3dc", NO) for x, y in ((70, 56), (90, 56), (80, 66))),
    "wave": path("M10 140 C10 70 52 22 108 28 C142 34 150 66 128 76 C120 58 98 62 98 84 C98 104 122 112 150 110 V140 Z", "#6db8e4") + line("M28 126 C32 92 56 62 82 58 M56 130 C58 112 68 100 78 94", "#d9f2ff", 7) + circ(128, 26, 7, "#ffffff", 'stroke-width="3"') + circ(146, 44, 5, "#ffffff", 'stroke-width="3"'),
    "drop": path("M80 12 C108 52 126 76 126 102 A46 46 0 0 1 34 102 C34 76 52 52 80 12 Z", "#7cc8f2") + line("M54 104 Q56 122 72 128", "#ffffff", 8),
    "cloud": path("M44 126 C14 126 8 90 36 84 C32 50 76 36 92 62 C120 48 146 72 134 94 C156 104 146 126 124 126 Z", "#f4fbff") + line("M46 108 H92", "#c9dfea", 7),
    "sunrise": path("M18 104 A62 62 0 0 1 142 104 Z", "#ffc24d") + line("M80 12 V26 M30 32 L40 44 M130 32 L120 44", "#f2a24d", 9) + path("M8 104 H152 V126 Q80 146 8 126 Z", "#7fc4ea") + line("M36 118 H70 M92 124 H126", "#ffffff", 6),
    "hotel": building("#fbe3c2", "#d9806a", 84, 118, 4, 3),
    "clap": f'<g transform="rotate(-18 66 88)">' + rect(36, 46, 58, 86, 26, "#ffdcbd") + line("M50 48 V74 M65 44 V72 M80 48 V74", "#d9a88a", 4) + "</g>" + f'<g transform="rotate(16 98 92)">' + rect(68, 52, 56, 84, 26, "#ffe6cf") + line("M82 56 V80 M96 52 V78 M110 56 V80", "#d9a88a", 4) + "</g>" + line("M36 26 L28 10 M80 24 V6 M124 28 L134 12", "#f2a24d", 8),
    "hanamaru": "".join(circ(80 + 46 * math.cos(math.radians(60 * i + 30)), 80 + 46 * math.sin(math.radians(60 * i + 30)), 25, "#ffd9df", 'stroke="#e0697a" stroke-width="8"') for i in range(6)) + circ(80, 80, 46, "#fff6f6", NO) + line("M84 80 C78 74 70 82 76 90 C84 98 100 88 96 72 C90 54 60 56 56 80 C54 106 86 120 106 104", "#e0697a", 9),
    "recycle": "".join(f'<g transform="rotate({120 * i} 80 88)">' + path("M58 40 L72 18 H96 L112 46 L124 40 L114 74 L80 66 L92 58 L84 42 L76 54 Z", "#7ccf8c") + "</g>" for i in range(3)),
    "kimono": path("M48 18 L6 66 L30 92 L44 78 V146 H116 V78 L130 92 L154 66 L112 18 L80 46 Z", "#f7a6b4") + path("M48 18 L88 70 M112 18 L70 76", "none", 'stroke="#fffaf0" stroke-width="10"') + rect(43, 78, 74, 24, 4, "#5f8fc4") + petals(5, 2, 12, "#fff0f4", 64, 122) + petals(5, 2, 10, "#fff0f4", 100, 132),
    "backpack": path("M60 30 A20 18 0 0 1 100 30", "none", 'stroke-width="9"') + rect(14, 74, 24, 50, 10, "#d9806a") + rect(122, 74, 24, 50, 10, "#d9806a") + path("M30 146 V70 C30 40 50 28 80 28 C110 28 130 40 130 70 V146 Z", "#ee8f7c") + rect(46, 84, 68, 46, 12, "#f7b6a4") + rect(72, 78, 16, 20, 5, "#ffd98a", 'stroke-width="4"'),
    "bed": rect(8, 34, 16, 108, 6, "#a97a56") + rect(14, 88, 138, 32, 8, "#d9a26a") + rect(24, 66, 40, 26, 12, "#fffdf6") + path("M60 92 V78 Q60 62 78 62 H128 Q150 62 150 84 V96 H60 Z", "#8fc3ec") + rect(138, 112, 14, 30, 5, "#a97a56"),
    "unlock": path("M50 74 V50 A30 30 0 0 1 108 40", "none", 'stroke-width="21"') + line("M50 74 V50 A30 30 0 0 1 108 40", "#b9c6d3", 11) + rect(28, 68, 104, 78, 18, "#ffcf5c") + circ(80, 102, 11, "#85634f", NO) + path("M80 104 V124", "none", 'stroke-width="9"'),
    "tree": rect(68, 96, 24, 52, 7, "#b3835a") + "".join(circ(x, y, r, "#82c97c") for x, y, r in ((48, 78, 32), (112, 78, 32), (80, 50, 38))) + "".join(circ(x, y, r, "#82c97c", NO) for x, y, r in ((52, 78, 28), (108, 78, 28), (80, 56, 34), (80, 84, 26))) + "".join(circ(x, y, 5, "#a9e09a", NO) for x, y in ((60, 44), (92, 38), (44, 72), (108, 70))),
    "typhoon": edged("M80 80 C80 66 100 66 102 82 C104 106 70 114 56 94 C40 66 64 36 96 42 C134 50 142 96 116 120", "#7fb6e0", 13) + edged("M116 120 C92 142 50 140 30 116", "#7fb6e0", 13),
}

def ball(c, light):
    return circ(80, 80, 56, c) + path("M42 66 Q50 40 78 36", "none", f'stroke="{light}" stroke-width="10"')


def tile(c, light):
    return rect(24, 24, 112, 112, 22, c) + line("M44 48 H76", light, 9)


def body(cloth, legs="#5b7fb0"):
    """まっすぐ 立つ 人（足 → 体 → 頭）。"""
    return path("M66 100 V142 M94 100 V142", "none", 'stroke-width="25"') + line("M66 100 V140 M94 100 V140", legs, 15) + rect(48, 56, 64, 56, 20, cloth) + circ(80, 32, 24, "#ffe0c4") + path("M56 32 C55 6 74 4 82 6 C100 6 107 20 104 32 C96 28 90 22 87 17 C79 26 66 30 56 32 Z", "#6b4c3c")


MORE = {
    "no": body("#8fb9e2") + edged("M44 64 L112 108 M116 64 L48 108", "#ffcfae", 13) + circ(70, 34, 3.4, "#5b4035", NO) + circ(90, 34, 3.4, "#5b4035", NO),
    "stand": path("M46 70 V100 M114 70 V100", "none", 'stroke-width="23"') + line("M46 70 V99 M114 70 V99", "#7cc3a4", 14) + body("#7cc3a4") + circ(71, 34, 3.4, "#5b4035", NO) + circ(90, 34, 3.4, "#5b4035", NO),
    "student": bust(80, 92, 1.18, "#6b4c3c", "#8ecbb0") + path("M80 6 L136 28 L80 50 L24 28 Z", "#5b7fb0") + path("M80 28 L126 34 V58", "none", 'stroke="#f2b632" stroke-width="6"') + circ(126, 62, 7, "#ffd15c", 'stroke-width="3"'),
    "coder": bust(80, 66, 1.16, "#5b463c", "#9b8fd0") + rect(26, 88, 108, 54, 9, "#cfe3f0") + rect(12, 138, 136, 12, 6, "#8fa9c4") + path("M66 104 L54 115 L66 126 M94 104 L106 115 L94 126", "none", 'stroke="#4d7fa8" stroke-width="7"'),
    "zip": face(rect(48, 92, 64, 18, 8, "#e8edf2", 'stroke-width="4"') + path("M58 92 V110 M70 92 V110 M82 92 V110 M94 92 V110", "none", 'stroke-width="4"') + rect(106, 90, 18, 26, 5, "#8fa9c4", 'stroke-width="4"')),
    "worry": face(line("M62 112 Q80 96 98 112", "#85634f", 6), circ(58, 80, 7, "#5b4035", NO) + circ(102, 80, 7, "#5b4035", NO) + line("M44 62 L64 54 M116 62 L96 54", "#85634f", 6)),
    "fog": "".join(edged(f"M{a} {y} H{b}", c, 13) for a, b, y, c in ((40, 122, 36, "#dfe9ee"), (18, 104, 66, "#c9dbe4"), (50, 144, 96, "#dfe9ee"), (24, 116, 126, "#c9dbe4"))),
    "red": ball("#e8645c", "#ffc9c2"), "blue": ball("#5b9fdc", "#d3ebff"), "green": ball("#5cbb85", "#d2f4df"), "yellow": ball("#ffce57", "#fff3cf"),
    "tileblue": tile("#6fb2e4", "#ffffff"), "tileyellow": tile("#ffd76a", "#fffbe6"), "tilewhite": tile("#fffdf6", "#e3d6c2"),
    "curry": '<ellipse cx="80" cy="94" rx="70" ry="42" fill="#fffaf0"/>' + path("M80 58 C120 58 138 76 138 92 C138 110 112 122 80 122 Z", "#c9803e", 'stroke-width="4"') + path("M80 58 C44 58 24 74 24 92 C24 110 48 122 82 122 C74 104 90 78 80 58 Z", "#ffffff", 'stroke-width="4"') + "".join(rect(x, y, 14, 12, 4, c, 'stroke-width="3"') for x, y, c in ((98, 76, "#f28a4a"), (114, 92, "#ffd98a"), (94, 100, "#f28a4a"))),
    "bread": path("M34 72 C10 60 20 24 56 28 H104 C140 24 150 60 126 72 V128 Q126 138 116 138 H44 Q34 138 34 128 Z", "#d9964f") + path("M46 70 C28 58 38 38 58 40 H102 C122 38 132 58 114 70 V126 H46 Z", "#ffe6b8", NO) + shine(62, 60, 7),
    "window": rect(20, 18, 120, 116, 10, "#c98f58") + rect(32, 30, 96, 92, 5, "#bfe6f8") + path("M32 122 V104 Q58 88 84 104 T128 100 V122 Z", "#9fd8a0", NO) + path("M80 30 V122 M32 74 H128", "none", 'stroke="#c98f58" stroke-width="9"') + rect(12, 132, 136, 14, 6, "#d9a26a"),
    "fuji": path("M4 136 C40 118 58 74 66 34 H94 C102 74 120 118 156 136 Z", "#7fa8d6") + path("M66 34 H94 C97 52 102 68 108 82 L94 72 L84 86 L72 72 L54 82 C60 68 63 52 66 34 Z", "#ffffff"),
    "flag": path("M36 14 V148", "none", 'stroke-width="16"') + line("M36 16 V146", "#d9a26a", 7) + path("M42 22 C68 8 92 38 134 22 V86 C92 102 68 72 42 86 Z", "#ea6a5e") + shine(60, 40, 6),
    "car": path("M34 74 L52 40 Q56 34 64 34 H102 Q110 34 114 40 L130 74 Z", "#ee7d74") + path("M50 72 L62 46 H78 V72 Z M86 46 H102 L114 72 H86 Z", "#dff3ff", 'stroke-width="4"') + rect(8, 70, 144, 48, 18, "#ee7d74") + circ(26, 90, 8, "#ffe59b", 'stroke-width="3"') + circ(134, 90, 8, "#ffe59b", 'stroke-width="3"') + wheel(44, 120, 18) + wheel(116, 120, 18),
    "cards": '<g transform="rotate(-14 60 86)">' + rect(18, 26, 78, 112, 12, "#4fa396") + rect(28, 36, 58, 92, 7, "none", 'stroke="#ffffff" stroke-width="4" opacity="0.6"') + "</g>" + '<g transform="rotate(10 100 86)">' + rect(60, 24, 82, 116, 12, "#fffdf6") + petals(5, 6, 22, "#f7a6b4", 101, 82) + circ(74, 40, 5, "#ee7d74", NO) + circ(128, 124, 5, "#ee7d74", NO) + "</g>",
    "arm": path("M22 122 C18 84 30 38 46 22 C56 14 78 18 80 30 C82 42 66 44 62 42 C58 58 58 68 64 78 C84 60 116 62 132 82 C150 106 132 134 104 138 C70 144 40 142 22 122 Z", "#ffcfae") + line("M84 76 C96 70 110 76 116 86", "#d9a88a", 5),
    "piggy": path("M30 52 L34 26 L58 40 Z", "#f59fae") + rect(40, 118, 20, 28, 7, "#f08fa0") + rect(98, 118, 20, 28, 7, "#f08fa0") + '<ellipse cx="80" cy="86" rx="62" ry="48" fill="#ffb9c4"/>' + '<ellipse cx="26" cy="92" rx="16" ry="18" fill="#f59fae"/>' + circ(22, 90, 3, "#85634f", NO) + circ(31, 90, 3, "#85634f", NO) + circ(50, 72, 5, "#5b4035", NO) + path("M76 50 H106", "none", 'stroke-width="8"') + path("M140 74 Q156 66 150 54", "none", 'stroke-width="7"') + circ(90, 22, 17, "#ffd15c") + circ(90, 22, 8, "none", 'stroke-width="3"'),
    "coat": path("M56 16 L18 42 L8 118 L32 122 L40 76 V146 H120 V76 L128 122 L152 118 L142 42 L104 16 Z", "#c99a6a") + path("M56 16 L80 60 L104 16 Q80 32 56 16 Z", "#fffaf0") + path("M56 16 L44 48 L80 74 L116 48 L104 16 L80 62 Z", "#b38356") + path("M80 74 V146", "none", 'stroke-width="4"') + "".join(circ(92, y, 5, "#fff3dc", 'stroke-width="3"') for y in (92, 112, 132)),
    "ladder": edged("M50 12 L38 148 M110 12 L122 148", "#d9a26a", 9) + "".join(edged(f"M{48 - i * 2.4:.0f} {y} H{112 + i * 2.4:.0f}", "#e9bd86", 7) for i, y in enumerate((34, 62, 90, 118))),
    "disk": path("M20 30 Q20 18 32 18 H116 L142 44 V130 Q142 142 130 142 H32 Q20 142 20 130 Z", "#6f97cc") + rect(46, 18, 62, 42, 4, "#dfe8f0") + rect(86, 26, 13, 26, 3, "#6f97cc", 'stroke-width="3"') + rect(40, 82, 80, 60, 6, "#fffaf0") + line("M54 102 H106 M54 120 H92", "#c9b9a4", 6),
    "siren": line("M80 6 V22 M24 28 L36 40 M136 28 L124 40", "#f2a24d", 9) + path("M38 112 V80 C38 48 58 34 80 34 C102 34 122 48 122 80 V112 Z", "#ee6a62") + path("M54 82 C54 62 64 52 76 50", "none", 'stroke="#ffffff" stroke-width="7" opacity="0.75"') + rect(22, 108, 116, 32, 10, "#8fa9c4"),
    "outbox": path("M14 84 H46 L58 104 H102 L114 84 H146 V124 Q146 138 132 138 H28 Q14 138 14 124 Z", "#a9c6d6") + path("M80 80 V20 M56 42 L80 18 L104 42", "none", 'stroke-width="23"') + line("M80 80 V20 M56 42 L80 18 L104 42", "#f0925c", 13),
    "cake": path("M80 10 Q92 24 80 34 Q68 24 80 10 Z", "#ffb84a", 'stroke-width="4"') + rect(73, 34, 14, 26, 4, "#9fd0ee") + rect(26, 58, 108, 76, 12, "#ffe3b3") + path("M26 90 V70 Q26 56 40 56 H120 Q134 56 134 70 V90 Q120 104 107 90 Q94 104 80 90 Q66 104 53 90 Q40 104 26 90 Z", "#fff6f8") + rect(12, 130, 136, 14, 7, "#d9c6a3") + "".join(circ(x, 60, 8, "#ee6a6a", 'stroke-width="3"') for x in (46, 114)),
    "hand": path("M42 92 V50 A9 9 0 0 1 60 50 V76 V26 A9 9 0 0 1 78 26 V72 V20 A9 9 0 0 1 96 20 V74 V34 A9 9 0 0 1 114 34 V92 C122 80 138 82 134 96 C126 124 112 146 82 146 C54 146 42 124 42 92 Z", "#ffd9b8"),
    "detective": bust(76, 90, 1.16, "#6b4c3c", "#c99a6a") + path("M42 62 C42 28 56 20 76 20 C96 20 110 28 110 62 Z", "#c99a6a") + path("M40 56 Q76 68 112 56", "none", 'stroke="#85634f" stroke-width="8"') + '<ellipse cx="76" cy="64" rx="50" ry="9" fill="#d9ac7c"/>' + path("M128 118 L146 142", "none", 'stroke-width="14"') + circ(116, 104, 22, "#d8f0fc") + shine(108, 97, 5),
    "compass": circ(80, 80, 62, "#ffd15c") + circ(80, 80, 47, "#fffdf6", 'stroke-width="4"') + path("M112 48 L90 92 L70 70 Z", "#ea6a5e", 'stroke-width="4"') + path("M48 112 L70 70 L90 92 Z", "#8fb9dc", 'stroke-width="4"') + circ(80, 81, 5, "#fffaf0", 'stroke-width="3"'),
    "capp": path("M22 96 C20 52 48 32 80 32 C112 32 126 56 126 92 Z", "#5b9fdc") + path("M70 90 C104 80 146 84 156 104 C158 114 146 114 134 112 C112 106 92 106 74 108 Z", "#4580bd") + path("M80 34 C66 52 62 72 64 94", "none", 'stroke-width="4" opacity="0.5"') + circ(80, 32, 7, "#4580bd"),
    "bucket": path("M28 50 C28 -4 132 -4 132 50", "none", 'stroke-width="7"') + path("M24 50 H136 L122 140 Q121 146 114 146 H46 Q39 146 38 140 Z", "#7fc4ea") + '<ellipse cx="80" cy="50" rx="56" ry="15" fill="#d9f2ff"/>' + line("M50 78 L56 128", "#ffffff", 7),
    "bath": path("M32 82 V34 Q32 16 48 16 Q62 16 64 30", "none", 'stroke-width="9"') + "".join(circ(x, y, r, "#ffffff", 'stroke-width="4"') for x, y, r in ((66, 66, 14), (92, 58, 18), (118, 68, 13))) + path("M10 78 H150 V96 C150 124 132 134 112 134 H48 C28 134 10 124 10 96 Z", "#fffdf6") + line("M26 96 H120", "#bfe3f5", 8) + path("M40 134 L34 148 M120 134 L126 148", "none", 'stroke-width="9"'),
    "toilet": rect(26, 14, 60, 62, 10, "#fffdf6") + rect(36, 24, 18, 9, 4, "#bfe3f5", 'stroke-width="3"') + path("M30 76 H136 C140 108 116 122 98 124 L102 146 H48 L46 118 C34 108 30 94 30 76 Z", "#fffdf6") + rect(22, 66, 122, 17, 8, "#cfe6f2"),
    "octopus": "".join(edged(d, "#f28b82", 13) for d in ("M46 98 C44 122 34 132 18 130", "M66 104 C66 128 60 142 48 146", "M94 104 C94 128 100 142 112 146", "M114 98 C116 122 126 132 142 130")) + path("M26 72 C26 32 50 12 80 12 C110 12 134 32 134 72 C134 96 120 112 80 112 C40 112 26 96 26 72 Z", "#f28b82") + circ(60, 70, 7, "#5b4035", NO) + circ(100, 70, 7, "#5b4035", NO) + circ(80, 90, 9, "#ffd9cf", 'stroke-width="4"') + shine(56, 38, 8),
    "torch": '<g transform="rotate(-32 80 80)">' + path("M108 52 L154 26 V134 L108 108 Z", "#fff0b3", NO) + rect(12, 60, 70, 40, 10, "#5f8fc4") + path("M80 60 L110 48 V112 L80 100 Z", "#8fb9dc") + rect(38, 66, 24, 12, 6, "#ffd15c", 'stroke-width="3"') + "</g>",
}
MORE_ORDER = "no stand man student coder woman zip worry fog red blue green yellow tileblue tileyellow tilewhite curry bread window fuji flag car cards arm piggy coat ladder disk siren outbox cake hand detective compass capp bucket bath toilet octopus torch".split()
WORK_ORDER = "smile think cry wow bug robot palette ruler ban trash headphones medal frame postbox rocket cap puzzle link printer plus music tshirt letters clapper masks hide bell suitcase helmet bolt shield clip scissors cabinet card news broom scales pad tray".split()
LIFE_ORDER = "door walk school bank hospital torii lantern fireworks kadomatsu cart shopping meal rice noodle karaage pot coffee drink medicine battery bear shinkansen plane truck bicycle deer wave drop cloud sunrise hotel clap hanamaru recycle kimono backpack bed unlock tree typhoon".split()
FROM = {"karaage": "ui/flow/karaage", "medicine": "ui/flow/medicine"}


def cells():
    """3まいの 表。ますごとに (名前, 絵)。"""
    for order, shapes in ((WORK_ORDER, WORK), (LIFE_ORDER, LIFE), (MORE_ORDER, MORE)):
        assert len(order) == 40, len(order)
        core.DRAW.update(shapes)
        yield [core.cell(n, FROM.get(n)) for n in order]
