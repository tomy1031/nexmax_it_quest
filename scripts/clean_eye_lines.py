"""
目の 表（public/img/face/face_eyes_*.png）から、まぶたの 上の 細い 二重の 線を 消す。
顔に 貼ると 1px ほどの 線に なり、ひっかき傷の ように 見えるため（tomy さん 2026-12-22「目が 不自然」）。
消した あと、src/three/face-atlas.json の マスの 四角を 描きなおす。もう 消した 絵に もう一度 かけても 変わらない。

使い方:  python3 scripts/clean_eye_lines.py
"""

import json
import os

import numpy as np
from PIL import Image

from cut_face_parts import OUT_IMG, OUT_JSON, cells

SHEETS = ("face_eyes_jewel1", "face_eyes_charm1")
COLS, ROWS = 6, 4


def parts(mask):
    """つながった 点の かたまり（8方向）。"""
    seen = np.zeros(mask.shape, bool)
    h, w = mask.shape
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        seen[y, x] = True
        stack, out = [(y, x)], []
        while stack:
            cy, cx = stack.pop()
            out.append((cy, cx))
            for ny in range(max(0, cy - 1), min(h, cy + 2)):
                for nx in range(max(0, cx - 1), min(w, cx + 2)):
                    if mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        yield np.array(out)


def main():
    with open(OUT_JSON, encoding="utf-8") as f:
        atlas = json.load(f)
    for name in SHEETS:
        path = os.path.join(OUT_IMG, f"{name}.png")
        a = np.array(Image.open(path).convert("RGBA"))
        ch, cw = a.shape[0] / ROWS, a.shape[1] / COLS
        for r in range(ROWS):
            for c in range(COLS):
                y0, y1, x0, x1 = int(r * ch), int((r + 1) * ch), int(c * cw), int((c + 1) * cw)
                cell = a[y0:y1, x0:x1]
                found = sorted(parts(cell[..., 3] > 70), key=len, reverse=True)
                if len(found) < 2:
                    continue
                top = found[0][:, 0].mean()
                keep = np.zeros(cell.shape[:2], bool)
                for p in found:
                    if p is found[0] or p[:, 0].mean() > top:
                        keep[p[:, 0], p[:, 1]] = True
                # 残す 絵の ふちの ぼかし（1px）は 残す
                near = keep.copy()
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        near |= np.roll(keep, (dy, dx), (0, 1))
                cell[~near] = 0
        im = Image.fromarray(a, "RGBA")
        im.save(path, optimize=True)
        atlas[name]["cells"] = cells(im)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
