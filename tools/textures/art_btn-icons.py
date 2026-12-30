#!/usr/bin/env python3
"""ボタンの カラーアイコンの 表（public/img/ui/emoji/btn-icons.webp。横8 × たて7 ます。1ます 96px）。
ますの 順は src/ui/BtnIcon.tsx の BTN_ICONS と 同じ（tests/ui-parts.test.ts が 数を 見る）。
24px ほどで 見るので、線を 太く・形を 1つに・色を はっきり。まわりに クリームの ふちを 付けて、緑・からし・赤の 上でも 読める ように する。
使い方: python3 tools/textures/art_btn-icons.py
"""
import importlib.util, os, sys
from PIL import Image, ImageFilter

_s = importlib.util.spec_from_file_location("art_ui_core", os.path.join(os.path.dirname(__file__), "art_ui-core.py"))
core = importlib.util.module_from_spec(_s)
_s.loader.exec_module(core)
rect, circ, path, NO = core.rect, core.circ, core.path, core.NO

LINE = "#6b4433"
W = 9
CREAM = (255, 248, 236)
CELL = 96
YEL, ORG, RED, PNK, SKY, BLU, MNT, GRN, CRM, WHT, WOD, INK = (
    "#ffd04f", "#ff9d3d", "#f2616b", "#ff9fb0", "#8fd6f7", "#4f9fe0", "#7fdcb4", "#3dbd7f", "#fff3d9", "#ffffff", "#d99a5b", "#5a3a2c")


def line(d, color, w):
    return path(d, "none", f'stroke="{color}" stroke-width="{w}"')


def edged(d, color, w):
    """ふちの ある 太い 線。"""
    return path(d, "none", f'stroke-width="{w + W * 2}"') + line(d, color, w)


def spin(a, g, k=1.0):
    return f'<g transform="rotate({a} 80 80) translate(80 80) scale({k}) translate(-80 -80)">{g}</g>'


ARROW = "M26 60 H76 V36 Q76 24 87 31 L140 71 Q150 80 140 89 L87 129 Q76 136 76 124 V100 H26 Q16 100 16 90 V70 Q16 60 26 60 Z"
PAPER = rect(34, 16, 92, 128, 14, WHT)

ICONS = {
    # 1段目
    "mic": path("M36 74 V82 A44 44 0 0 0 124 82 V74 M80 126 V146 M54 146 H106", "none", f'stroke-width="{W + 5}"') + rect(52, 10, 56, 96, 28, RED) + path("M54 64 H106 V78 A26 26 0 0 1 54 78 Z", "#ffd9b0", NO) + rect(52, 10, 56, 96, 28, "none") + line("M68 30 H80 M68 46 H92", WHT, 8),
    "speaker": path("M18 58 H46 L84 26 V134 L46 102 H18 Z", BLU) + edged("M106 58 Q120 80 106 102", ORG, 8) + edged("M128 38 Q154 80 128 122", ORG, 8),
    "next": path(ARROW, YEL) + line("M32 72 H82", "#fff0b8", 8),
    "back": path("M66 22 Q76 16 76 30 V48 H100 C132 48 146 70 146 96 C146 124 126 138 98 138 H60 Q50 138 50 128 V118 Q50 108 60 108 H98 C110 108 116 104 116 94 C116 84 110 78 98 78 H76 V96 Q76 110 66 104 L20 72 Q10 63 20 54 Z", SKY),
    "again": path("M80 18 A62 62 0 1 1 22 60 L10 54 Q4 48 12 44 L54 24 Q62 22 62 32 L62 78 Q60 86 54 80 L46 72 A36 36 0 1 0 80 44 Q68 44 68 31 Q68 18 80 18 Z", ORG),
    "check": rect(24, 22, 112, 126, 16, WOD) + rect(38, 38, 84, 96, 8, WHT) + rect(56, 10, 48, 28, 10, YEL) + edged("M54 88 L74 108 L110 64", GRN, 12),
    "hint": path("M80 10 C48 10 28 34 28 62 C28 84 42 94 52 106 H108 C118 94 132 84 132 62 C132 34 112 10 80 10 Z", YEL) + path("M68 104 L62 74 L80 84 L98 74 L92 104", "none", 'stroke-width="7"') + rect(52, 104, 56, 22, 8, "#a9c6d6") + path("M64 126 H96 Q94 146 80 146 Q66 146 64 126 Z", "#8fb0c4") + line("M46 56 Q48 34 66 28", WHT, 8),
    "send": path("M12 76 L146 14 Q152 12 150 20 L112 136 Q108 146 100 138 L70 106 Z", WHT) + path("M146 16 L64 98 V136 Q64 146 72 138 L90 122", SKY) + path("M12 76 L146 14 L66 96 Z", "#d6f0ff"),
    # 2段目
    "close": path("M46 24 L80 56 L114 24 Q122 18 130 26 L136 32 Q142 40 134 48 L104 80 L134 112 Q142 120 136 128 L130 134 Q122 142 114 136 L80 104 L46 136 Q38 142 30 134 L24 128 Q18 120 26 112 L56 80 L26 48 Q18 40 24 32 L30 26 Q38 18 46 24 Z", WHT),
    "leave": rect(18, 12, 84, 136, 8, "#8a5a3c") + path("M18 20 Q18 12 26 14 L66 28 Q72 30 72 38 V138 Q72 146 64 145 L26 148 Q18 148 18 140 Z", WOD) + circ(58, 86, 6, YEL, 'stroke-width="5"') + path("M88 66 H112 V54 Q112 44 121 50 L150 74 Q156 80 150 86 L121 110 Q112 116 112 106 V94 H88 Q82 94 82 88 V72 Q82 66 88 66 Z", GRN),
    "play": circ(80, 80, 66, ORG) + path("M64 48 Q64 38 74 43 L116 72 Q124 80 116 88 L74 117 Q64 122 64 112 Z", WHT, 'stroke-width="7"') + line("M36 62 Q44 42 60 34", "#ffd9a6", 8),
    "book": path("M8 40 Q8 32 16 32 H144 Q152 32 152 40 V128 Q152 136 144 136 H16 Q8 136 8 128 Z", RED) + path("M80 38 Q50 16 20 26 V120 Q50 110 80 130 Q110 110 140 120 V26 Q110 16 80 38 Z", WHT) + path("M80 38 V130") + line("M36 50 Q50 46 64 54 M36 72 Q50 68 64 76 M96 54 Q110 46 124 50 M96 76 Q110 68 124 72", "#9cc3da", 8),
    "pencil": spin(45, rect(56, 2, 48, 30, 10, PNK) + rect(56, 24, 48, 16, 0, "#c3d2dc") + rect(56, 38, 48, 76, 0, YEL) + path("M56 112 H104 L80 158 Z", "#ffe2bd") + path("M71 140 H89 L80 158 Z", INK, 'stroke-width="4"') + line("M72 48 V104", "#fff0b8", 8), 0.98),
    "save": path("M30 16 H118 L144 42 V130 Q144 144 130 144 H30 Q16 144 16 130 V30 Q16 16 30 16 Z", BLU) + rect(48, 18, 56, 42, 4, "#dce9f2") + rect(80, 24, 14, 28, 3, INK, NO) + rect(38, 82, 84, 60, 6, WHT) + line("M56 102 H104 M56 122 H92", "#9cc3da", 8),
    "eyes": '<ellipse cx="46" cy="80" rx="36" ry="48" fill="#ffffff"/><ellipse cx="114" cy="80" rx="36" ry="48" fill="#ffffff"/>' + circ(56, 84, 19, INK, NO) + circ(124, 84, 19, INK, NO) + circ(62, 76, 7, WHT, NO) + circ(130, 76, 7, WHT, NO),
    "camera": path("M50 40 L60 22 H100 L110 40", "#c3d2dc") + rect(10, 38, 140, 100, 20, SKY) + circ(80, 88, 36, WHT) + circ(80, 88, 22, "#38648c", 'stroke-width="6"') + circ(72, 80, 7, WHT, NO) + circ(128, 60, 6, RED, NO),
    # 3段目
    "shirt": path("M52 18 L10 44 L26 84 L44 76 V142 H116 V76 L134 84 L150 44 L108 18 Q80 46 52 18 Z", MNT) + path("M80 70 L88 86 L104 88 L92 100 L95 116 L80 108 L65 116 L68 100 L56 88 L72 86 Z", YEL, 'stroke-width="5"'),
    "pin": path("M80 8 C46 8 24 32 24 62 C24 100 62 118 80 152 C98 118 136 100 136 62 C136 32 114 8 80 8 Z", RED) + circ(80, 62, 25, WHT) + line("M44 56 Q48 36 64 28", "#ffb9bd", 8),
    "phone": spin(-6, path("M22 28 Q30 12 48 14 Q58 16 62 34 L66 54 Q68 64 58 70 L52 74 Q64 100 88 110 L93 103 Q99 95 109 98 L130 105 Q146 111 146 122 Q146 140 130 146 Q100 152 62 118 Q14 74 22 28 Z", GRN) + line("M36 38 Q38 28 46 28", "#b7f0cf", 8), 0.98),
    "good": rect(10, 66, 34, 76, 9, BLU) + path("M44 74 Q66 58 70 26 Q72 10 84 10 Q104 12 102 40 L98 58 H132 Q150 58 147 76 L136 126 Q132 140 116 140 H64 Q52 140 44 132 Z", "#ffdcb4") + path("M112 84 H142 M108 108 H136", "none", 'stroke-width="7"'),
    "plus": path("M64 16 H96 Q104 16 104 24 V56 H136 Q144 56 144 64 V96 Q144 104 136 104 H104 V136 Q104 144 96 144 H64 Q56 144 56 136 V104 H24 Q16 104 16 96 V64 Q16 56 24 56 H56 V24 Q56 16 64 16 Z", MNT),
    "trash": path("M32 48 H128 L118 138 Q117 148 106 148 H54 Q43 148 42 138 Z", "#a9cfe4") + rect(16, 28, 128, 24, 11, BLU) + path("M62 28 V16 H98 V28", "none") + line("M64 70 L67 126 M96 70 L93 126", WHT, 10),
    "search": edged("M100 100 L138 138", ORG, 16) + circ(66, 66, 50, SKY) + circ(66, 66, 34, "#e4f7ff", NO) + line("M46 64 Q48 46 66 44", WHT, 10),
    "chat": path("M36 18 H124 Q150 18 150 44 V84 Q150 110 124 110 H82 L48 142 Q42 146 42 138 V110 H36 Q10 110 10 84 V44 Q10 18 36 18 Z", WHT) + circ(48, 64, 10, RED, NO) + circ(80, 64, 10, YEL, NO) + circ(112, 64, 10, GRN, NO),
    # 4段目
    "food": edged("M104 58 L134 10 M82 58 L104 8", WOD, 7) + path("M26 68 Q32 40 80 40 Q128 40 134 68 Z", WHT) + path("M10 66 H150 C150 112 126 134 106 138 V148 H54 V138 C34 134 10 112 10 66 Z", RED) + line("M34 90 Q80 104 126 90", "#ffd9b0", 9),
    "cart": path("M10 22 H34 L52 106 H130", "none", f'stroke-width="{W + 3}"') + path("M36 40 H150 L134 92 H48 Z", YEL) + path("M74 42 L78 90 M110 42 L106 90", "none", 'stroke-width="6"') + circ(64, 132, 14, BLU) + circ(120, 132, 14, BLU),
    "key": spin(-45, circ(80, 40, 34, YEL) + circ(80, 34, 11, CRM, 'stroke-width="7"') + path("M68 72 H92 V146 Q92 152 86 152 H74 Q68 152 68 146 Z", YEL) + path("M92 104 H112 V118 H92 M92 130 H106 V142 H92", YEL), 0.98),
    "print": rect(42, 10, 76, 54, 6, WHT) + rect(10, 52, 140, 66, 18, SKY) + circ(126, 74, 7, GRN, NO) + rect(38, 92, 84, 56, 6, WHT) + line("M56 110 H104 M56 128 H88", ORG, 9),
    "list": rect(18, 14, 124, 132, 18, WHT) + circ(46, 48, 11, RED, NO) + circ(46, 80, 11, YEL, NO) + circ(46, 112, 11, GRN, NO) + line("M70 48 H118 M70 80 H118 M70 112 H104", "#b99a86", 11),
    "stop": rect(22, 22, 116, 116, 24, WHT) + rect(48, 48, 64, 64, 12, RED, NO),
    "medal": path("M40 10 H72 L94 58 L62 76 Z", BLU) + path("M120 10 H88 L66 58 L98 76 Z", RED) + circ(80, 102, 46, YEL) + path("M80 74 L88 92 L108 94 L93 107 L98 126 L80 116 L62 126 L67 107 L52 94 L72 92 Z", WHT, 'stroke-width="5"'),
    "gear": path("M68 12 H92 L97 32 L112 38 L130 28 L146 46 L136 64 L140 74 L152 80 V94 L136 100 L130 114 L138 130 L122 146 L104 136 L94 140 L90 150 H70 L64 138 L50 132 L34 142 L16 124 L26 108 L22 96 L8 90 V72 L24 66 L30 52 L20 36 L36 20 L52 28 L62 26 Z", "#a9c6e4") + circ(80, 82, 24, CRM),
    # 5段目
    "stamp": path("M58 26 Q58 8 80 8 Q102 8 102 26 V74 H58 Z", RED) + rect(44, 70, 72, 26, 10, "#d8434f") + line("M72 26 V60", "#ffb9bd", 9) + '<ellipse cx="80" cy="126" rx="52" ry="20" fill="#ffffff" stroke="#f2616b" stroke-width="9"/>' + line("M60 126 H100", RED, 8),
    "dice": spin(-10, rect(20, 20, 120, 120, 26, WHT) + circ(80, 80, 17, RED, NO) + "".join(circ(x, y, 9, INK, NO) for x in (48, 112) for y in (48, 112)), 0.96),
    "folder": path("M12 40 Q12 26 26 26 H60 L76 44 H134 Q148 44 148 58 V122 Q148 136 134 136 H26 Q12 136 12 122 Z", ORG) + path("M12 68 H148 V122 Q148 136 134 136 H26 Q12 136 12 122 Z", YEL) + line("M34 88 H76", "#fff0b8", 9),
    "clock": circ(80, 82, 64, MNT) + circ(80, 82, 46, WHT, 'stroke-width="6"') + path("M80 56 V84 L100 96", "none", 'stroke-width="11"'),
    "rocket": spin(38, path("M52 98 L22 120 L34 78 Z", ORG) + path("M108 98 L138 120 L126 78 Z", ORG) + path("M80 4 C114 32 118 74 104 112 H56 C42 74 46 32 80 4 Z", WHT) + path("M80 4 C96 17 105 32 109 48 H51 C55 32 64 17 80 4 Z", RED) + circ(80, 74, 15, SKY, 'stroke-width="7"') + path("M62 114 Q80 164 98 114 Z", YEL), 0.95),
    "wrench": spin(40, path("M58 10 V44 L80 56 L102 44 V10 Q128 22 126 52 Q124 76 104 84 V136 Q104 152 80 152 Q56 152 56 136 V84 Q36 76 34 52 Q32 22 58 10 Z", "#a9c6e4") + circ(80, 132, 8, WHT, 'stroke-width="6"'), 0.94),
    "copy": rect(14, 12, 88, 104, 12, SKY) + rect(54, 42, 92, 106, 12, WHT) + line("M74 70 H126 M74 94 H126 M74 118 H106", ORG, 10),
    "film": rect(10, 58, 140, 86, 14, "#6f7f9c") + path("M10 54 L142 18 Q148 17 149 23 L153 40 L16 76 Z", WHT) + path("M42 46 L54 66 M82 35 L94 55 M120 25 L132 45", "none", 'stroke-width="11"') + path("M64 80 L106 101 L64 124 Z", YEL, 'stroke-width="7"'),
    # 6段目
    "flag": path("M34 12 V148", "none", 'stroke-width="17"') + line("M34 14 V146", WOD, 5) + path("M38 18 Q64 6 90 20 T146 20 V88 Q118 102 92 88 T38 88 Z", ORG) + line("M54 36 Q70 28 86 36", "#ffd9a6", 9),
    "smile": circ(80, 80, 66, YEL) + circ(56, 68, 9, INK, NO) + circ(104, 68, 9, INK, NO) + path("M48 92 Q80 132 112 92 Z", WHT, 'stroke-width="7"') + circ(34, 90, 10, "#ff9d7d", NO) + circ(126, 90, 10, "#ff9d7d", NO),
    "question": circ(80, 80, 66, BLU) + line("M56 62 Q56 38 80 38 Q104 38 104 60 Q104 76 88 82 Q80 86 80 98", WHT, 17) + circ(80, 122, 10, WHT, NO),
    "laptop": rect(26, 20, 108, 84, 14, "#6f7f9c") + rect(40, 34, 80, 56, 5, SKY, 'stroke-width="6"') + line("M54 50 L66 62 L54 74 M78 74 H100", WHT, 9) + path("M6 108 H154 L146 134 Q144 140 136 140 H24 Q16 140 14 134 Z", "#dce6ee"),
    "pause": circ(80, 80, 66, WHT) + rect(50, 46, 22, 68, 8, ORG, NO) + rect(88, 46, 22, 68, 8, ORG, NO),
    "stage": rect(10, 14, 140, 90, 12, WHT) + rect(34, 66, 18, 24, 4, RED, NO) + rect(64, 48, 18, 42, 4, YEL, NO) + rect(94, 32, 18, 58, 4, GRN, NO) + path("M80 106 V124 M80 122 L48 148 M80 122 L112 148", "none", f'stroke-width="{W + 4}"'),
    "paper": PAPER + rect(34, 16, 92, 32, 14, ORG) + rect(34, 34, 92, 14, 0, ORG, NO) + path("M34 48 H126") + rect(34, 16, 92, 128, 14, "none") + line("M54 70 H106 M54 94 H106 M54 118 H84", "#9cc3da", 10),
    "point": path("M20 56 H46 L62 38 H136 Q150 38 150 51 Q150 64 136 64 H102 Q116 64 116 78 Q116 90 104 91 Q110 94 109 104 Q107 114 96 114 Q100 126 88 130 H58 Q40 130 32 116 H20 Z", "#ffdcb4") + rect(6, 48, 26, 76, 8, BLU) + path("M72 64 H102 M72 91 H104 M70 114 H96", "none", 'stroke-width="6"'),
    # 7段目
    "mute": path("M18 58 H46 L84 26 V134 L46 102 H18 Z", "#a9c6e4") + edged("M108 60 L144 100 M144 60 L108 100", RED, 10),
    "techo": rect(30, 12, 108, 136, 16, "#2f9aa8") + rect(56, 34, 62, 40, 8, CRM, 'stroke-width="7"') + line("M70 54 H104", ORG, 9) + rect(112, 12, 14, 136, 0, YEL, 'stroke-width="6"') + "".join(rect(18, y, 26, 14, 7, WHT, 'stroke-width="6"') for y in (36, 73, 110)),
    "lock": path("M50 74 V50 A30 30 0 0 1 110 50 V74", "none", f'stroke-width="{W * 3}"') + line("M50 74 V50 A30 30 0 0 1 110 50 V74", "#c3d2dc", 11) + rect(24, 66, 112, 82, 20, YEL) + circ(80, 100, 11, INK, NO) + line("M80 104 V122", INK, 9),
    "face": path("M12 46 V26 Q12 12 26 12 H46 M114 12 H134 Q148 12 148 26 V46 M148 114 V134 Q148 148 134 148 H114 M46 148 H26 Q12 148 12 134 V114", "none", f'stroke-width="{W + 5}"') + circ(80, 80, 44, "#ffdcb4") + path("M36 80 C34 44 60 30 84 34 C112 34 128 54 123 80 C108 76 98 66 92 54 C78 70 54 74 36 80 Z", "#8a5a3c") + circ(64, 90, 6, INK, NO) + circ(96, 90, 6, INK, NO) + path("M70 102 Q80 110 90 102", "none", 'stroke-width="6"'),
    "turn": path("M20 84 C20 48 50 24 84 24 H92 V12 Q92 4 100 9 L132 32 Q140 39 132 46 L100 68 Q92 73 92 64 V52 H84 C64 52 48 64 46 84 Q44 94 33 94 Q20 94 20 84 Z", MNT) + path("M140 76 C140 112 110 136 76 136 H68 V148 Q68 156 60 151 L28 128 Q20 121 28 114 L60 92 Q68 87 68 96 V108 H76 C96 108 112 96 114 76 Q116 66 127 66 Q140 66 140 76 Z", ORG),
    "pose": path("M56 78 L26 36 M104 78 L134 36", "none", f'stroke-width="{W * 3 + 2}"') + line("M56 78 L26 36 M104 78 L134 36", "#ffdcb4", 13) + path("M52 68 H108 L118 128 Q118 146 104 146 H56 Q42 146 42 128 Z", RED) + circ(80, 44, 32, "#ffdcb4") + path("M48 42 C46 12 70 8 84 10 C106 10 114 26 111 42 C100 38 94 32 90 26 C80 36 62 40 48 42 Z", "#8a5a3c") + circ(69, 50, 5, INK, NO) + circ(92, 50, 5, INK, NO),
    "palette": path("M80 14 C34 14 10 46 10 82 C10 122 44 146 78 146 C98 146 94 126 88 116 C82 100 98 92 114 98 C138 104 152 92 150 72 C146 38 116 14 80 14 Z", "#f0c894") + circ(46, 62, 14, RED, 'stroke-width="6"') + circ(86, 44, 14, YEL, 'stroke-width="6"') + circ(120, 66, 13, GRN, 'stroke-width="6"') + circ(42, 100, 14, BLU, 'stroke-width="6"'),
    "redo": f'<g transform="translate(160 0) scale(-1 1)">' + path("M66 22 Q76 16 76 30 V48 H100 C132 48 146 70 146 96 C146 124 126 138 98 138 H60 Q50 138 50 128 V118 Q50 108 60 108 H98 C110 108 116 104 116 94 C116 84 110 78 98 78 H76 V96 Q76 110 66 104 L20 72 Q10 63 20 54 Z", MNT) + "</g>",
}


def make(name):
    body = f'<g stroke="{LINE}" stroke-width="{W}">{ICONS[name]}</g>'
    big = 480
    im = core.svg_to_image(f'<g transform="translate(80 80) scale(.86) translate(-80 -80)">{body}</g>', big)
    im = core.soften(im)
    # シールの ような クリームの ふち（形を 太らせて 下に しく）
    a = im.getchannel("A").point(lambda v: 255 if v > 90 else 0)
    for _ in range(3):
        a = a.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 110 else 0)
    a = a.filter(ImageFilter.GaussianBlur(2.2))
    base = Image.new("RGBA", im.size, (*CREAM, 0))
    base.putalpha(a)
    base.alpha_composite(im)
    # ますの はしに 4px の すきまを 残す（ちぢめて 出した とき、となりの 絵が にじまない）
    x0, y0, x1, y1 = base.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    room = big - 2 * round(big * 4 / CELL)
    k = min(1, room / (x1 - x0), room / (y1 - y0))
    cut = base.crop((x0, y0, x1, y1)).resize((round((x1 - x0) * k), round((y1 - y0) * k)), Image.LANCZOS)
    out = Image.new("RGBA", (big, big), (*CREAM, 0))
    out.paste(cut, ((big - cut.width) // 2, (big - cut.height) // 2))
    return out.resize((CELL, CELL), Image.LANCZOS)


if __name__ == "__main__":
    out = Image.new("RGBA", (CELL * 8, CELL * 7))
    assert len(ICONS) == 56, len(ICONS)
    for i, n in enumerate(ICONS):
        out.paste(make(n), (i % 8 * CELL, i // 8 * CELL))
    p = os.path.join(core.UI, "emoji", "btn-icons.webp")
    out.save(p, quality=72, alpha_quality=80, method=6)
    print(p, out.size, os.path.getsize(p))
    if len(sys.argv) > 1:
        out.save(sys.argv[1])
