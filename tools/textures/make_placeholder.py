"""
材質の模様（木目・しっくい・れんが…）の 仮の絵を 計算で 作る。画像生成の 絵が できるまで これで 動く。

使い方:  python3 tools/textures/make_placeholder.py [名前 …]
出力: public/img/tex/surf/<名前>.webp（512x512・灰色・上下左右が つながる）
画像生成の 絵が できたら tools/textures/pack.py で 同じ 名前に 上書きする（docs/codex/材質と景色の絵.md）。

灰色の まん中（0.5）が「色を 変えない」。明るい 所は 元の 色を 明るく、暗い 所は 暗く する（src/factory/surface-atlas.ts）。
"""

import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "img", "tex", "surf")
OLD = os.path.join(ROOT, "public", "img", "tex")
N = 512
V, U = np.mgrid[0:N, 0:N] / N


def noise(seed, fu, fv, soft=1.0):
    """上下左右が つながる ざらざら。fu・fv は 横・縦の 細かさ（くり返しの 数）。"""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.normal(size=(N, N)))
    ku = np.fft.fftfreq(N)[None, :] * N
    kv = np.fft.fftfreq(N)[:, None] * N
    d = np.sqrt((ku / fu) ** 2 + (kv / fv) ** 2)
    f *= np.exp(-(d**2) * 0.5 / soft)
    f[0, 0] = 0
    a = np.fft.ifft2(f).real
    return a / (a.std() + 1e-9)


def step(a, e0, e1):
    t = np.clip((a - e0) / (e1 - e0 + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def rnd(seed, shape):
    return np.random.default_rng(seed).random(shape)


def cell(rows, cols, shift=0.0, seed=1):
    """格子の 中の 位置（0〜1）と、ますごとの 乱数。shift は 1段おきの ずらし。"""
    v = V * rows
    row = np.floor(v).astype(int)
    u = U * cols + (row % 2) * shift
    col = np.floor(u).astype(int) % cols
    return u % 1, v % 1, rnd(seed, (rows, cols))[row % rows, col], row, col


def wood():
    warp = noise(3, 1, 2.2) * 0.34 + noise(4, 3, 8) * 0.045
    ring = np.sin(2 * np.pi * (V * 9 + warp))
    grain = noise(5, 5, 170) * 0.5 + noise(6, 14, 230) * 0.3
    pore = step(noise(7, 9, 200), 1.7, 2.6)
    return 0.5 + ring * 0.036 + grain * 0.045 - pore * 0.10


def plank():
    fu, fv, tone, row, _ = cell(5, 1, 0, 11)
    joint = rnd(12, 5)[row % 5]
    d = np.abs((U - joint + 0.5) % 1 - 0.5) * N
    warp = noise(13, 2, 5) * 0.5 + rnd(14, 5)[row % 5] * 3
    a = 0.5 + (tone - 0.5) * 0.17
    a += np.sin(2 * np.pi * (fv * 1.6 + warp)) * 0.035 + noise(15, 5, 170) * 0.035
    e = np.minimum(fv, 1 - fv) * N / 5
    a -= (1 - step(e, 0.5, 3.4)) * 0.27 + (1 - step(d, 0.4, 2.4)) * 0.2
    a += np.exp(-((fv * N / 5 - 5) ** 2) / 4) * 0.08
    return a


def light(h, k=1.0):
    """高さの 絵を 左上からの 光で 見た 明るさ。"""
    gx = np.roll(h, 1, 1) - np.roll(h, -1, 1)
    gy = np.roll(h, 1, 0) - np.roll(h, -1, 0)
    return (gx * 0.6 + gy) * k


def plaster():
    h = noise(22, 34, 22) * 0.3 + noise(23, 90, 70) * 0.35
    return 0.5 + light(h, 0.085)


def stucco():
    h = np.maximum(noise(31, 46, 46), -0.4) + noise(32, 110, 110) * 0.35
    return 0.5 + light(h, 0.05)


def concrete():
    a = 0.5 + noise(41, 4, 5) * 0.012 + noise(42, 14, 11) * 0.012 + noise(43, 120, 120) * 0.012
    a -= step(noise(44, 70, 70), 2.5, 3.2) * 0.16
    for k in (0.0, 0.5):  # 型わくの すじ
        d = np.abs((V - k + 0.5) % 1 - 0.5) * N
        a -= (1 - step(d, 0.6, 2.2)) * 0.13
        a += np.exp(-((d - 4) ** 2) / 3) * 0.03
    for cu in (0.17, 0.83):  # まるい あな
        for cv in (0.13, 0.37, 0.63, 0.87):
            d = np.hypot(U - cu, V - cv) * N
            a -= (1 - step(d, 6, 8)) * 0.16
            a += np.exp(-((d - 8.5) ** 2) / 2) * 0.06 * np.sign(V - cv)
    return a


def block_wall(rows, cols, gap, seed, tone=0.2, shift=0.5, bevel=1.0, rough=0.035):
    fu, fv, t, _, _ = cell(rows, cols, shift, seed)
    eu = np.minimum(fu, 1 - fu) * N / cols
    ev = np.minimum(fv, 1 - fv) * N / rows
    e = np.minimum(eu, ev)
    a = 0.52 + (t - 0.5) * tone + noise(seed + 1, 80, 80) * rough
    a += np.exp(-((fv * N / rows - gap - 2.5) ** 2) / 4) * step(eu, gap, gap + 3) * 0.13 * bevel
    a -= np.exp(-(((1 - fv) * N / rows - gap - 2) ** 2) / 5) * step(eu, gap, gap + 3) * 0.12 * bevel
    m = step(e, gap - 0.8, gap + 0.8)
    return a * m + (0.36 + noise(seed + 2, 90, 90) * 0.02) * (1 - m)


def brick():
    return block_wall(8, 4, 3.4, 51, 0.24)


def tile():
    a = block_wall(8, 8, 2.0, 61, 0.09, 0, 0.9, 0.008)
    fu, fv, _, _, _ = cell(8, 8, 0, 61)
    return a + np.exp(-((fu - 0.28) ** 2 + (fv - 0.26) ** 2) / 0.02) * 0.06


def siding():
    fu, fv, t, row, _ = cell(6, 1, 0, 71)
    a = 0.5 + (t - 0.5) * 0.04 + (0.5 - fv) * 0.07 + noise(72, 4, 120) * 0.018
    e = (1 - fv) * N / 6
    a -= np.exp(-(e**2) / 26) * 0.24
    a += np.exp(-((fv * N / 6 - 2) ** 2) / 4) * 0.12
    d = np.abs((U - rnd(73, 6)[row % 6] + 0.5) % 1 - 0.5) * N
    return a - (1 - step(d, 0.4, 1.8)) * 0.1


def metal():
    a = 0.5 + noise(81, 240, 2) * 0.016 + noise(82, 4, 3) * 0.008
    return a - step(noise(83, 200, 8), 2.7, 3.4) * 0.05


def fabric():
    k = 32
    wu = np.sin(2 * np.pi * U * k) * 0.5 + 0.5
    wv = np.sin(2 * np.pi * V * k) * 0.5 + 0.5
    over = (np.floor(U * k) + np.floor(V * k)) % 2
    a = 0.44 + np.where(over > 0, wv, wu) * 0.13
    return a + noise(91, 140, 140) * 0.03 


def scatter(seed, count, size, squash=0.55, tone=0.2):
    """葉や 草を かさねて 置く（はしは 反対がわへ 回す）。"""
    r = np.random.default_rng(seed)
    a = np.full((N, N), 0.36)
    y, x = np.mgrid[0:N, 0:N]
    for i in range(count):
        cx, cy, an = r.random() * N, r.random() * N, r.random() * np.pi * 2
        s = size * (0.7 + r.random() * 0.6)
        dx = (x - cx + N / 2) % N - N / 2
        dy = (y - cy + N / 2) % N - N / 2
        p = (dx * np.cos(an) + dy * np.sin(an)) / s
        q = (-dx * np.sin(an) + dy * np.cos(an)) / (s * squash)
        inside = p**2 + (q / np.clip(1 - p**2 * 0.55, 0.2, 1)) ** 2
        t = 0.42 + (i / count) * 0.12 + (r.random() - 0.5) * tone
        shade_ = t - (p * np.cos(an + 0.9) + q * 0.35) * 0.06 - np.exp(-(q**2) / 0.006) * 0.05
        a = np.where(inside < 1, shade_ - step(inside, 0.72, 1) * 0.06, a)
    return a


def leaf():
    return scatter(101, 300, 34)


def grass():
    a = 0.5 + noise(111, 6, 6) * 0.03
    blades = noise(112, 90, 14) * 0.05 + noise(113, 60, 22) * 0.04
    tuft = step(noise(114, 16, 12), 1.0, 2.2) * 0.07
    return a + blades + tuft - step(-noise(115, 40, 16), 1.6, 2.6) * 0.08


def stone():
    """みがいた 石の 細かい 粒（目地は 床の 絵が 描く。大きな むらは よごれに 見えるので 入れない）。"""
    a = 0.5 + noise(123, 120, 120) * 0.012 + noise(122, 30, 30) * 0.008
    a += step(noise(124, 62, 62), 2.0, 2.7) * 0.10
    a -= step(noise(125, 58, 58), 2.1, 2.8) * 0.09
    return a


def carpet():
    a = 0.5 + noise(131, 90, 90) * 0.03 + noise(132, 50, 50) * 0.02
    fu, fv, _, row, col = cell(2, 2, 0, 133)
    turn = (row + col) % 2
    a += np.where(turn > 0, np.sin(2 * np.pi * U * 56), np.sin(2 * np.pi * V * 56)) * 0.03
    e = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * N / 2
    return a - (1 - step(e, 0.3, 2)) * 0.09


def facade():
    """遠くの ビルの 窓（まど わくと 階の 帯）。"""
    fu, fv, t, _, _ = cell(6, 6, 0, 141)
    win = step(fu, 0.14, 0.18) * step(1 - fu, 0.14, 0.18) * step(fv, 0.2, 0.24) * step(1 - fv, 0.24, 0.28)
    a = 0.56 + noise(142, 20, 20) * 0.012
    glass = 0.27 + t * 0.12 + np.clip((fu + 1 - fv) - 0.85, 0, 0.35) * 0.4
    a = a * (1 - win) + glass * win
    return a - np.exp(-((fv * N / 6 - 2) ** 2) / 5) * 0.08


def ceiling():
    """駅や 会社の 天井の 板（60cm の 板と 細い みぞ）。"""
    fu, fv, t, _, _ = cell(4, 2, 0, 151)
    e = np.minimum(np.minimum(fu, 1 - fu) * N / 2, np.minimum(fv, 1 - fv) * N / 4)
    a = 0.52 + (t - 0.5) * 0.03 - step(noise(152, 70, 70), 1.9, 2.6) * 0.05
    return a - (1 - step(e, 0.8, 2.6)) * 0.2 + np.exp(-((e - 4.5) ** 2) / 3) * 0.05


def ballast():
    """線路の 石。"""
    return scatter(161, 900, 17, 0.8, 0.34)


def tenji():
    """点字ブロック（30cm の 板 2×2。1まいに 丸い 点が 5×5）。"""
    fu, fv, _, _, _ = cell(2, 2, 0, 171)
    e = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * N / 2
    pu, pv = (fu * 5) % 1 - 0.5, (fv * 5) % 1 - 0.5
    d = np.hypot(pu, pv)
    a = 0.47 + noise(172, 120, 120) * 0.008
    a += (1 - step(d, 0.27, 0.31)) * 0.10
    ring_ = np.exp(-((d - 0.29) ** 2) / 0.0012)
    a += ring_ * np.clip(-(pu * 0.6 + pv) / 0.3, -1, 1) * 0.17
    return a - (1 - step(e, 0.8, 2.6)) * 0.22


def moquette():
    """電車の いすの 布（短い 毛と、小さい ひし形の 織り）。"""
    a = 0.5 + noise(181, 120, 120) * 0.035
    d = np.abs((U * 8) % 1 - 0.5) + np.abs((V * 8) % 1 - 0.5)
    a += np.where(d < 0.2, 0.09, 0) - np.exp(-((d - 0.42) ** 2) / 0.0016) * 0.06
    return a


def bark():
    """木の みき（たての われ目）。"""
    warp = noise(191, 6, 2) * 0.35 + noise(192, 14, 5) * 0.14
    r = np.abs(((U * 9 + warp) % 1) - 0.5) * 2
    return 0.45 + r * 0.16 - (1 - step(r, 0.08, 0.3)) * 0.18 + noise(193, 90, 26) * 0.03


def old(name, k):
    """前から ある 絵を 灰色に して 使う。"""

    def run():
        im = Image.open(os.path.join(OLD, name)).convert("L").resize((N, N), Image.LANCZOS)
        a = np.asarray(im).astype(np.float64) / 255
        return 0.5 + (a - a.mean()) * k

    return run


KINDS = {
    "wood": wood, "plank": plank, "plaster": plaster, "stucco": stucco, "concrete": concrete,
    "brick": brick, "tile": tile, "siding": siding, "metal": metal, "fabric": fabric, "leaf": leaf,
    "grass": grass, "stone": stone, "carpet": carpet, "facade": facade, "ceiling": ceiling,
    "ballast": ballast, "tenji": tenji, "moquette": moquette, "bark": bark,
    "kawara": old("kawara.webp", 0.9), "asphalt": old("asphalt.webp", 0.9), "tatami": old("tatami.webp", 0.9),
}  # fmt: skip


def main():
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or KINDS:
        a = np.clip(KINDS[name]() - 0, 0, 1)
        a = np.clip(a - a.mean() + 0.5, 0, 1)
        path = os.path.join(OUT, f"{name}.webp")
        Image.fromarray((a * 255).round().astype(np.uint8), "L").save(path, quality=72, method=6)
        print(f"{name:9s} std={a.std():.3f} {os.path.getsize(path) // 1024}KB")


if __name__ == "__main__":
    main()
