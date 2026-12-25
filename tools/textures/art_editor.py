"""着がえの 画面の 部屋の 絵を 仕上げる（art_editor.mjs が 描いた 絵 → public/img/ui/changing-room.webp）。

色を 明るく し、電きゅうの あかりと、鏡の 光の すじを のせる。鏡の 中は すきとおった まま（画面で 選んだ 色が 見える）。
使い方: python3 tools/textures/art_editor.py <art_editor.mjs の png>
"""

import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "../../public/img/ui/changing-room.webp")
# 電きゅうの まん中と、鏡の 中の 四角（art_editor_room.js の VIEW で 見た ときの 位置）
LAMPS = [(281, 182), (282, 294), (283, 405), (630, 182), (629, 294), (628, 405)]
GLASS = (300, 66, 612, 534)

src = np.asarray(Image.open(sys.argv[1]).convert("RGBA")).astype(float) / 255
H, W = src.shape[:2]
rgb, a = src[..., :3], src[..., 3:]

# 明るく、色を はっきり
lum = rgb @ np.array([0.3, 0.59, 0.11])
rgb = np.clip(lum[..., None] + (rgb - lum[..., None]) * 1.12, 0, 1)
rgb = np.clip(rgb**0.9 * np.array([1.012, 1.0, 1.0]) + 0.008, 0, 1)


def soft(draw, blur):
    m = Image.new("L", (W, H), 0)
    draw(ImageDraw.Draw(m))
    return np.asarray(m.filter(ImageFilter.GaussianBlur(blur))).astype(float)[..., None] / 255


def dots(r):
    return lambda d: [d.ellipse([x - r, y - r, x + r, y + r], fill=255) for x, y in LAMPS]


# 電きゅうの あかり（まわりの 木も 明るく なる）
for r, blur, k in ((34, 26, 0.55), (17, 8, 0.6)):
    g = soft(dots(r), blur) * k
    rgb = 1 - (1 - rgb) * (1 - g * np.array([1.0, 0.86, 0.52]))

# 左上から 入る あかり（部屋 全体に うすく）
y, x = np.mgrid[0:H, 0:W]
sun = np.clip(1 - np.hypot((x - 250) / 1500, (y + 80) / 900), 0, 1)[..., None]
rgb = 1 - (1 - rgb) * (1 - 0.1 * sun * np.array([1.0, 0.93, 0.76]))

# 鏡の 中に ななめの 光
x0, y0, x1, y1 = GLASS


def streaks(d):
    for at, w, v in ((60, 78, 88), (164, 24, 74), (300, 12, 46)):
        d.polygon([(x0 + at + 190, y0), (x0 + at + 190 + w, y0), (x0 + at + w - 60, y1), (x0 + at - 60, y1)], fill=v)


hole = 1 - a
shine = soft(streaks, 1.2) * hole
edge = soft(lambda d: d.rounded_rectangle([x0 + 9, y0 + 9, x1 - 9, y1 - 9], 76, fill=255), 7)
rim = (1 - edge) * hole * 0.34
alpha = a + shine + rim
color = np.where(alpha > 0.001, (rgb * a + np.array([1.0, 1.0, 1.0]) * shine + np.array([0.80, 0.66, 0.58]) * rim) / np.maximum(alpha, 0.001), 1)
out = np.concatenate([np.clip(color, 0, 1), np.clip(alpha, 0, 1)], axis=2)
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(OUT, "WEBP", quality=80, method=6)
print(OUT, os.path.getsize(OUT) // 1024, "KB")
