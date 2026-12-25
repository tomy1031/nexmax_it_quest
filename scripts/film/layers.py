"""
動画の 絵を 重ねる 道具（compose.py と preview.py が 使う）。
絵は どれも float32 の (高さ, 幅, 3)・0〜255。場所は 1600×900 の 座標で わたし、絵の 大きさに 合わせて 縮める。
"""

import json
import os
import subprocess

import numpy as np
from PIL import Image, ImageDraw

W, H = 1600, 900
PAPER = (255, 236, 205)  # はじめの 丸い 窓の 外の 紙
CREAM = np.array([255, 246, 221], np.float32)
GOLD = np.array([255, 196, 92], np.float32)
#: 字幕が 出る 所（y）と「とばす」の ボタンの 所。大事な 物を 置かない
CAPTION = (200, 660, 1400, 860)
SKIP = (1290, 0, 1600, 90)


def timeline(file="./scripts/film/timeline.mjs"):
    """(1秒の コマ数, 場面, 表紙の 秒)。場面には はじめの コマ _at と 長さの コマ _len を 足す。"""
    js = f"import('{file}').then(m=>console.log(JSON.stringify([m.FPS,m.TIMELINE,m.POSTER])))"
    fps, segs, poster = json.loads(subprocess.check_output(["node", "-e", js]))
    at = 0
    for seg in segs:
        seg["_at"], seg["_len"] = at, round(seg["secs"] * fps)
        at += seg["_len"]
        cut = seg.get("cut") or ({"kind": "fade", "secs": seg["fade"]} if seg.get("fade") else None)
        if cut:
            lead = cut.get("lead", cut["secs"] / 2 if cut["kind"] == "band" else 0)
            seg["_cut"] = {**cut, "_from": -round(lead * fps), "_n": max(1, round(cut["secs"] * fps))}
    return fps, segs, poster


def on_air(segs, f):
    """動画の f コマ目に うつる 場面 [(番号, 場面の 中の コマ)] と、切りかえの とちゅうなら その 進み（0〜1）と 形。"""
    k = max(i for i, s in enumerate(segs) if s["_at"] <= f)
    for j in (k, k + 1):
        cut = segs[j].get("_cut") if j < len(segs) else None
        if not cut:
            continue
        i = f - segs[j]["_at"]
        x = i - cut["_from"]
        if 0 <= x < cut["_n"]:
            u = (x + 1) / (cut["_n"] + 1)
            before = [(j - 1, segs[j - 1]["_len"] + i)] if j else []
            return [*before, (j, max(0, i))], u, cut
    return [(k, f - segs[k]["_at"])], None, None


# ---- 動きの 形（film-time.ts の EASE と 同じ）
def _bezier(x1, y1, x2, y2):
    s = np.linspace(0, 1, 1001)
    c = lambda a, b: 3 * a * s * (1 - s) ** 2 + 3 * b * s**2 * (1 - s) + s**3
    xs, ys = c(x1, x2), c(y1, y2)
    return lambda x: float(np.interp(x, xs, ys))


OUT = _bezier(0.16, 1, 0.3, 1)
MOVE = _bezier(0.65, 0, 0.35, 1)
IN_OUT = _bezier(0.45, 0, 0.2, 1)
QUICK = _bezier(0.22, 0.75, 0.2, 1)


def _grid(shape):
    h, w = shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x * (W / w), y * (H / h), W / w


def _over(base, color, a):
    return base * (1 - a[..., None]) + np.asarray(color, np.float32) * a[..., None]


def _soft(d, px):
    """境目からの きょり d（内が 正）→ ぬる こさ 0〜1。"""
    return np.clip(d / px + 0.5, 0, 1)


def _rim(img, d, width, k):
    """丸い 窓の ふち: 外へ にじむ 金と、クリームの 線。d は ふちからの きょり（内が 正）。"""
    if k <= 0:
        return img
    glow = np.exp(-np.clip(-d, 0, None) / (width * 2.6)) * (d < width) * 0.75 * k
    img = _over(img, GOLD, glow.astype(np.float32))
    line = np.clip(np.minimum(d + width * 0.5, width * 0.5 - d) / 1.5 + 0.5, 0, 1) * k
    return _over(img, CREAM, line.astype(np.float32))


def _fade(a, b, u, cut):
    return b * u + a * (1 - u)


def _iris(a, b, u, cut):
    x, y, px = _grid(b.shape)
    holes = cut.get("at", [[W / 2, H / 2]])
    holes = holes if isinstance(holes[0], list) else [holes]
    part = W / len(holes)
    k = 0.16 + 0.84 * IN_OUT(u)
    d = np.empty_like(x)
    for i, (cx, cy) in enumerate(holes):
        mine = (x >= part * i) & (x < part * (i + 1))
        far = np.hypot(max(cx - part * i, part * (i + 1) - cx), max(cy, H - cy)) + 40
        d = np.where(mine, far * k - np.hypot(x - cx, y - cy), d)
    m = _soft(d, 2 * px)[..., None]
    return _rim(a * (1 - m) + b * m, d, 16, 1 - u**3)


def _band(a, b, u, cut):
    x, y, px = _grid(b.shape)
    color = cut.get("color", "#d9566b")
    rgb = np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)], np.float32)
    if cut.get("back"):
        x = W - x
    slope = 0.32
    d = x + y * slope  # ななめの 向きの 場所
    end = W + H * slope
    wide = end * 0.62
    k = MOVE(u) * (end + wide + 120) - 60
    front, tail = k, k - wide
    m = _soft(tail - d, 2 * px)[..., None]
    img = a * (1 - m) + b * m
    img = _over(img, rgb, _soft(front - d, 2 * px) * _soft(d - tail, 2 * px))
    # 前と 後ろに 細い 明るい 帯を 1本ずつ
    light = rgb * 0.45 + CREAM * 0.55
    for p, w in ((front - 74, 40), (tail + 34, 22)):
        img = _over(img, light, _soft(d - p, 2 * px) * _soft(p + w - d, 2 * px))
    return img


def _pil(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def _zoom(a, b, u, cut):
    h, w = b.shape[:2]
    x, y, px = _grid(b.shape)
    boxes = cut.get("from", [[W * 0.3, H * 0.2, W * 0.4, H * 0.5]])
    boxes = boxes if isinstance(boxes[0], list) else [boxes]
    part = W / len(boxes)
    k = MOVE(u)
    img = a
    for i, (bx, by, bw, bh) in enumerate(boxes):
        x0, y0 = bx * (1 - k) + part * i * k, by * (1 - k)
        x1, y1 = (bx + bw) * (1 - k) + part * (i + 1) * k, (by + bh) * (1 - k) + H * k
        # 四角の 中に、次の 場面の その 半分を 形を くずさずに 入れる
        s = max((x1 - x0) / part, (y1 - y0) / H)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        ox, oy = part * (i + 0.5) - cx / s, H / 2 - cy / s
        inner = _pil(b).transform(
            (w, h), Image.AFFINE, (1 / s, 0, ox * w / W, 0, 1 / s, oy * h / H), Image.BICUBIC
        )
        r = cut.get("round", 26) * (1 - k)
        qx = np.abs(x - cx) - (x1 - x0) / 2 + r
        qy = np.abs(y - cy) - (y1 - y0) / 2 + r
        d = r - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
        mine = ((x >= part * i) & (x < part * (i + 1))).astype(np.float32)
        m = (_soft(d, 2 * px) * mine)[..., None]
        img = img * (1 - m) + np.asarray(inner, np.float32) * m
        rim = _rim(img, d, 10, (1 - u) ** 0.6 * min(1, u * 6))
        img = rim * mine[..., None] + img * (1 - mine[..., None])
    return img


def _spin(a, b, u, cut):
    h, w = b.shape[:2]
    x, y, px = _grid(b.shape)
    cx, cy = cut.get("at", [W / 2, H / 2])
    turn = np.deg2rad(cut.get("turn", -200)) * (1 - IN_OUT(min(1, u / 0.9)))
    # 回って いる 間は 大きく して、すみに 何も 無い 所を 出さない
    c, n = np.cos(turn), np.sin(turn)
    s = 1.0
    for dx in (-cx, W - cx):
        for dy in (-cy, H - cy):
            qx, qy = c * dx + n * dy, c * dy - n * dx
            s = max(s, qx / (W - cx) if qx > 0 else -qx / cx, qy / (H - cy) if qy > 0 else -qy / cy)
    c, n = c / (s * 1.005), n / (s * 1.005)
    mx, my = cx * w / W, cy * h / H
    m = (c, n, mx - c * mx - n * my, -n, c, my + n * mx - c * my)
    inner = np.asarray(_pil(b).transform((w, h), Image.AFFINE, m, Image.BICUBIC), np.float32)
    far = np.hypot(max(cx, W - cx), max(cy, H - cy)) + 40
    # 小さい 丸で くるっと 回ってから、ひろがる
    grow = 0.05 + 0.33 * OUT(min(1, u / 0.5)) + 0.62 * IN_OUT(max(0, (u - 0.35) / 0.65))
    d = far * grow - np.hypot(x - cx, y - cy)
    q = _soft(d, 2 * px)[..., None]
    img = _rim(a * (1 - q) + inner * q, d, 18, 1 - u**4)
    return img


def _open(a, b, u, cut):
    """左右の 画面が まん中から 両がわへ 開く。次の 場面は 少し 大きい 所から もどる。はじめを 速く して、前と 次の 人が いっしょに 見える 間を 短く する。"""
    h, w = b.shape[:2]
    x, _, _ = _grid(b.shape)
    n = round(QUICK(u) * w / 2)
    s = 1 + 0.07 * (1 - OUT(u))
    q = (1 / s, 0, w / 2 * (1 - 1 / s), 0, 1 / s, h / 2 * (1 - 1 / s))
    img = np.array(_pil(b).transform((w, h), Image.AFFINE, q, Image.BICUBIC), np.float32)
    img[:, : w // 2 - n] = a[:, n : w // 2]
    img[:, w // 2 + n :] = a[:, w // 2 : w - n]
    return _rim(img, n * W / w - np.abs(x - W / 2), 12, 1 - u**4)


CUTS = {"fade": _fade, "iris": _iris, "band": _band, "zoom": _zoom, "spin": _spin, "open": _open}


def join(before, after, u, cut):
    """前の 場面 before（None なら 紙の 色）から after へ、u（0〜1）だけ 切りかわった 絵。"""
    if before is None:
        before = np.broadcast_to(np.array(PAPER, np.float32), after.shape)
    return CUTS[cut["kind"]](before, after, u, cut)


def split(a, px):
    """赤みと 青みを 左右に ずらす。"""
    n = max(1, round(px * a.shape[1] / W))
    out = a.copy()
    out[:, n:, 0] = a[:, :-n, 0]
    out[:, :-n, 2] = a[:, n:, 2]
    return out


# ---- 動く 絵の 層
def graphics(img, dirs, i):
    """書き出した 動く 絵（render-graphics.mjs）の i コマ目を 重ねる。色を ぬいた 場面の 上でも、色は 残る。"""
    size = (img.shape[1], img.shape[0])

    def read(path, mode):
        if not os.path.exists(path):
            return None
        im = Image.open(path).convert(mode)
        return np.asarray(im if im.size == size else im.resize(size, Image.BILINEAR), np.float32)

    for d in dirs:
        over = read(f"{d}/over/{i:05d}.webp", "RGBA")
        if over is not None:
            a = over[..., 3:] / 255
            img = img * (1 - a) + over[..., :3] * a
        light = read(f"{d}/light/{i:05d}.jpg", "RGB")
        if light is not None:
            img = add_light(img, light)
    return img


def add_light(img, light):
    """光を 足す。明るい 地（紙・昼の 空・白い 壁）では 足しても 見えないので、上から 金色を ぬる。"""
    light = np.clip(light - 3, 0, None) * (255 / 252)
    s = light.max(axis=2, keepdims=True) / 255
    # 地の 明るさは、まわりと ならして 見る（紙の 上の 黒い 字の 所だけ 線の 色が 変わらない ように）
    h, w = img.shape[:2]
    ground = _pil(img).convert("L").resize((w // 32, h // 32), Image.BOX).resize((w, h), Image.BICUBIC)
    k = np.clip((np.asarray(ground, np.float32) / 255 - 0.42) / 0.33, 0, 1)[..., None]
    k = k * k * (3 - 2 * k)
    hue = light / np.maximum(s * 255, 1)
    paint = hue * np.array([255, 218, 158], np.float32)  # クリーム → 金、金 → こい 金
    thick = s**1.4  # うすい にじみは もっと うすく（紙が こげた ように 見えない）
    # 暗い 地でも、下の 青を 少し へらして 金色を きれいに 見せる
    return (img * (1 - 0.45 * s) + light) * (1 - k) + (img * (1 - thick) + paint * thick) * k


def mark(img, f, fps, lines):
    """字幕の 場所と「とばす」の 場所を 薄い 四角で しめす。"""
    im = _pil(img)
    q = ImageDraw.Draw(im, "RGBA")
    s = im.width / W
    t = f / fps
    boxes = [(SKIP, (60, 120, 255))]
    if any(x["start"] <= t < x["end"] for x in lines):
        boxes.append((CAPTION, (40, 30, 80)))
    for box, c in boxes:
        q.rectangle([v * s for v in box], fill=(*c, 70), outline=(255, 255, 255, 200))
    return np.asarray(im, np.float32)
