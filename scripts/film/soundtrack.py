"""
オープニングの 動画の 音（音楽・効果音・声）を まぜる。効果音は 全部 ここで 計算して 作る。
音楽は「Romantic Inspiration」（FreePD.com・CC0。商用で 使える・名前を 書かなくて よい）を 動画に 合わせて 切って 使う。
曲を わたさない ときは、ここで 計算した 音楽を 使う。
  python3 scripts/film/soundtrack.py <声の 一覧.json> <出力.wav> [曲.mp3]
声の 一覧は scripts/film/voices.ts が 出す（どの 声の ファイルを 何秒から 流すか）。時間は timeline.mjs に 合わせて ある。
"""

import json
import subprocess
import sys
import wave

import numpy as np

SR = 48000
LEN = 90.0
N = int(SR * LEN)
BEAT = 0.625  # 96 BPM。場面の 切りかえは 拍に 合う
rng = np.random.default_rng(7)

music = np.zeros((N, 2))
fx = np.zeros((N, 2))


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def put(bus, at, sig, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N or i < 0:
        return
    sig = sig[: N - i]
    bus[i : i + len(sig), 0] += sig * gain * np.cos((pan + 1) * np.pi / 4) * 1.4
    bus[i : i + len(sig), 1] += sig * gain * np.sin((pan + 1) * np.pi / 4) * 1.4


def t_(d):
    return np.arange(int(d * SR)) / SR


def piano(note, d=2.0, soft=1.0):
    t = t_(d)
    f = hz(note)
    out = np.zeros_like(t)
    for k, a in enumerate([1, 0.55, 0.28, 0.16, 0.08, 0.05], start=1):
        out += a * soft ** (k - 1) * np.sin(2 * np.pi * f * k * (1 + 0.0004 * k * k) * t) * np.exp(-t * (1.5 + 0.9 * k))
    return out * np.minimum(1, t / 0.004) * np.minimum(1, (d - t) / 0.05)


def pluck(note, d=0.5):
    t = t_(d)
    f = hz(note)
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) * np.exp(-t * 18)) * np.exp(-t * 9) * np.minimum(1, t / 0.003)


def bell(note, d=2.4):
    t = t_(d)
    f = hz(note)
    mod = 2.2 * np.exp(-t * 5) * np.sin(2 * np.pi * f * 3.5 * t)
    return np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 2.4) * np.minimum(1, t / 0.002)


def pad(notes, d, bright=0.4):
    t = t_(d)
    out = np.zeros_like(t)
    for n in notes:
        for det in (-0.06, 0.05):
            f = hz(n + det)
            for k in range(1, 7):
                out += bright ** (k - 1) / k * np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6))
    env = np.minimum(1, t / (d * 0.25)) * np.minimum(1, (d - t) / (d * 0.25))
    return out * env / len(notes)


def bass(note, d=0.6):
    t = t_(d)
    f = hz(note)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)) * np.minimum(1, t / 0.008) * np.minimum(1, (d - t) / 0.06)


def smooth(x, n):
    c = np.cumsum(np.insert(x, 0, 0))
    y = (c[n:] - c[:-n]) / n
    return np.pad(y, (0, len(x) - len(y)))


def noise(d):
    return rng.standard_normal(int(d * SR))


def kick():
    t = t_(0.32)
    return np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 28)))) * np.exp(-t * 11)


def hat(d=0.06):
    n = noise(d)
    return (n - smooth(n, 6)) * np.exp(-t_(d) * 70)


def clap():
    n = noise(0.2)
    return (smooth(n, 3) - smooth(n, 30)) * np.exp(-t_(0.2) * 24)


def whoosh(d, up=True):
    n = noise(d)
    t = t_(d) / d
    a = smooth(n, 60) * 3 * (1 - t if up else t) + (smooth(n, 8) - smooth(n, 40)) * (t if up else 1 - t)
    return a * np.sin(np.pi * t) ** 1.5


# ---- 和音（1小節 = 2.5秒）。明るい 4つの 和音を くり返す
CH = {
    "F": [53, 57, 60, 64],
    "G": [55, 59, 62, 65],
    "Em": [52, 55, 59, 62],
    "Am": [57, 60, 64, 67],
    "C": [48, 55, 60, 64],
    "Dm": [50, 57, 60, 65],
}
ROOT = {"F": 41, "G": 43, "Em": 40, "Am": 45, "C": 36, "Dm": 38}
BAR = 2.5


def arp(at, name, pattern, gain, inst=piano, octave=12, step=BEAT / 2, d=1.4):
    notes = CH[name]
    for i, k in enumerate(pattern):
        if k is None:
            continue
        put(music, at + i * step, inst(notes[k % 4] + octave * (1 + k // 4), d), gain, 0.35 * np.sin(i * 1.7))


def drums(at, bars=1.0, level=1.0, clapped=True):
    beats = int(round(bars * 4))
    for b in range(beats):
        t = at + b * BEAT
        put(music, t, kick(), 0.5 * level if b % 2 == 0 else 0.0)
        if b % 2 == 1 and clapped:
            put(music, t, clap(), 0.75 * level)
        for h in range(2):
            put(music, t + h * BEAT / 2, hat(), (0.10 if h else 0.06) * level, 0.3)
        put(music, t + BEAT * 0.75, kick(), 0.22 * level if b % 4 == 2 else 0.0)


def groove(at, names, level=1.0, melody=None):
    for i, name in enumerate(names):
        a = at + i * BAR
        put(music, a, pad([n + 12 for n in CH[name]], BAR + 0.3), 0.10 * level)
        for k, off in enumerate([0, 1.5, 2, 3.5]):
            put(music, a + off * BEAT, bass(ROOT[name] + (12 if k == 3 else 0), 0.5), 0.30 * level)
        arp(a, name, [0, 2, 3, 2, 4, 2, 3, 2], 0.12 * level, pluck, 12, BEAT / 2, 0.5)
        drums(a, 1, level)
    for beat, note, d in melody or []:
        put(music, at + beat * BEAT, bell(note, 1.6), 0.085 * level, -0.15)
        put(music, at + beat * BEAT, piano(note, d * BEAT + 0.8), 0.15 * level, 0.1)


# 0〜6.25 夜の 部屋。電話が 鳴る（2.2〜4.3秒）
put(music, 0.0, pad([57, 64, 69, 72], 6.6, 0.25), 0.10)
for i, n in enumerate([76, 72, 69, 71]):
    put(music, 0.3 + i * BEAT, piano(n, 2.4, 0.6), 0.10, 0.2)
for r in range(2):
    a = 2.2 + r * 1.05
    t = t_(0.75)
    buzz = np.sin(2 * np.pi * 142 * t) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 22 * t))) * np.minimum(1, (0.75 - t) / 0.05)
    put(fx, a, smooth(buzz, 9), 0.10)
    for i, n in enumerate([84, 88, 91, 96]):
        put(fx, a + i * 0.13, bell(n, 0.9), 0.13, -0.4 + 0.8 * (r % 2))
put(fx, 5.55, whoosh(0.75), 0.30)
# 6.25〜14 画面に 自分が 出る
put(fx, 7.75, bell(84, 2.2), 0.12)
put(fx, 7.85, bell(91, 2.2), 0.10)
for i, name in enumerate(["F", "G", "Am"]):
    a = 6.25 + i * BAR
    put(music, a, pad([n + 12 for n in CH[name]], BAR + 0.4, 0.25), 0.10)
    arp(a, name, [0, 2, 3, 4, 3, 2, 3, 2], 0.10)
put(fx, 13.15, whoosh(0.9), 0.32)
# 14〜18.25 夜の 大阪（2拍 おくれを 足して 14 に そろえる）
for i, name in enumerate(["F", "C"]):
    a = 14 + i * 2.125
    put(music, a, pad([n + 12 for n in CH[name]], 2.5, 0.45), 0.13)
    put(music, a, bass(ROOT[name], 2.0), 0.24)
    arp(a, name, [0, 2, 4, 3, 5, 4, 7], 0.12, step=0.3)
# 18.25〜23.5 分からなかった ころ（くぐもった 音・さびしい 和音）
for i, name in enumerate(["Am", "Em", "Dm"]):
    a = 18.25 + i * 1.75
    put(music, a, pad(CH[name], 2.1, 0.12), 0.14)
    put(music, a + 0.05, piano(CH[name][3] + 12, 1.8, 0.4), 0.14)
    put(music, a + 0.9, piano(CH[name][1] + 12, 1.4, 0.4), 0.10)
    n = noise(1.6)
    babble = smooth(n, 90) * (0.6 + 0.4 * np.sin(2 * np.pi * 4.3 * t_(1.6))) * np.sin(np.pi * t_(1.6) / 1.6)
    put(fx, a, babble, 0.9)
# 23.5〜35.25 ノート → 町
for a in (24.5, 25.8):
    n = noise(0.5)
    put(fx, a, (smooth(n, 3) - smooth(n, 25)) * np.sin(np.pi * t_(0.5) / 0.5) ** 2, 0.30)
for i, name in enumerate(["F", "G", "Em", "Am"]):
    a = 23.5 + i * BAR
    put(music, a, pad([n + 12 for n in CH[name]], BAR + 0.3, 0.3 + i * 0.08), 0.08 + 0.02 * i)
    arp(a, name, [0, 2, 3, 2, 4, 3, 5, 4], 0.09 + 0.02 * i, piano if i < 2 else pluck)
    if i >= 2:
        put(music, a, bass(ROOT[name], 2.2), 0.26)
        for b in range(4):
            put(music, a + b * BEAT, kick(), 0.28 + 0.05 * i)
scale = [60, 62, 64, 67, 69]
for i in range(34):  # 建物が ぽんぽん 出る
    a = 28.55 + 2.4 * (i / 34) ** 0.8
    put(fx, a, pluck(scale[i % 5] + 12 * (1 + i // 12), 0.25), 0.085, rng.uniform(-0.8, 0.8))
put(fx, 30.9, whoosh(1.9), 0.30)
for b in range(3):
    put(music, 33.5 + b * BEAT, clap(), 0.3 + 0.15 * b)
put(music, 33.5, pad([65, 69, 72, 76], 1.9, 0.5), 0.12)
# 35.25〜50.25 昼の 町・遊びの 映像
theme = [(0, 76, 1), (1, 79, 1), (2, 84, 2), (4, 83, 1), (5, 79, 1), (6, 74, 2), (8, 76, 1), (9, 79, 1), (10, 83, 2), (12, 81, 1), (13, 79, 1), (14, 76, 2)]
put(fx, 35.2, bell(96, 2.5), 0.11)
groove(35.25, ["F", "G", "Em", "Am", "F", "G"], 0.95, theme + [(b + 16, n, d) for b, n, d in theme[:6]])
put(fx, 40.0, whoosh(0.9), 0.35)
# 失敗の ところ: こまった 音では なく、ぽよん と した 楽しい 音
for a in (41.0, 44.0):
    t = t_(0.5)
    put(fx, a, np.sin(2 * np.pi * (300 * t + 34 * np.sin(2 * np.pi * 5 * t))) * np.exp(-t * 7), 0.16)
put(fx, 47.1, whoosh(0.35), 0.16)
put(fx, 49.2, bell(79, 1.8), 0.12)
put(fx, 49.35, bell(84, 1.8), 0.13)
# 50.25〜53.5 はじめの 明かり
put(music, 50.25, pad([65, 69, 72, 76], 3.6, 0.3), 0.14)
for i, n in enumerate([72, 76, 79, 84, 88]):
    put(fx, 51.0 + i * 0.28, bell(n, 2.6), 0.10, -0.5 + i * 0.25)
# 53.5〜66.5 仕事
groove(53.5, ["C", "Am", "F", "G", "C"], 0.62)
for i in range(16):
    n = noise(0.02)
    put(fx, 54.2 + i * 0.088 + rng.uniform(0, 0.02), n * np.exp(-t_(0.02) * 200), 0.06, 0.1)
for i in range(16):
    n = noise(0.02)
    put(fx, 62.9 + i * 0.088 + rng.uniform(0, 0.02), n * np.exp(-t_(0.02) * 200), 0.06, 0.1)
put(fx, 55.75, pluck(79, 0.4), 0.16)
put(fx, 56.1, pluck(74, 0.5), 0.16)
put(fx, 56.35, pluck(73, 0.7), 0.13)
for i, n in enumerate([76, 79, 84, 88]):
    put(fx, 64.45 + i * 0.09, bell(n, 1.6), 0.13)
# 66.5〜74 たくさん 練習しましょう（1つ 通じる たびに 音が 上がる）
groove(66.5, ["F", "G", "Am"], 1.0, theme[:9])
for i, n in enumerate([72, 74, 76, 79, 81, 84]):
    put(fx, 66.5 + i * 1.25, bell(n, 1.3), 0.12, -0.5 + 0.2 * i)
# 74〜81 全部の 明かり・町の 名前
for i, name in enumerate(["F", "G", "C"]):
    a = 74 + i * 2.4
    put(music, a, pad([n + 12 for n in CH[name]], 3.0, 0.55), 0.17)
    put(music, a, pad(CH[name], 3.0, 0.4), 0.12)
    put(music, a, bass(ROOT[name], 2.4), 0.30)
    arp(a, name, [0, 2, 3, 4, 5, 6, 7, 6], 0.11, pluck, 12, 0.3, 0.6)
for i in range(30):
    put(fx, 74.2 + i * 0.11, bell(scale[i % 5] + 24 + 12 * (i % 2), 0.9), 0.030, rng.uniform(-0.9, 0.9))
put(fx, 76.6, whoosh(1.7), 0.28)
for n in (72, 76, 79, 84):
    put(fx, 78.4, bell(n, 3.0), 0.09)
# 81〜90 約束・朝
for i, (name, a) in enumerate([("F", 81.2), ("G", 83.4), ("C", 85.75)]):
    put(music, a, pad([n + 12 for n in CH[name]], 2.8 if i < 2 else 4.2, 0.3), 0.11)
    put(music, a, bass(ROOT[name], 2.0), 0.18)
    arp(a, name, [0, 2, 3, 4, 3, 5], 0.12, step=0.36)
for i, (n, a) in enumerate([(76, 85.8), (79, 86.4), (84, 87.0), (88, 88.15), (96, 88.3)]):
    put(fx, a, bell(n, 3.0), 0.11, -0.3 + i * 0.15)
put(fx, 86.7, whoosh(1.0), 0.22)


def reverb(x, d=1.9, wet=0.22):
    t = t_(d)
    out = np.zeros_like(x)
    size = 1 << int(np.ceil(np.log2(len(x) + len(t))))
    for ch in range(2):
        ir = smooth(rng.standard_normal(len(t)), 5) * np.exp(-t * 3.4)
        ir /= np.sqrt(np.sum(ir**2))
        out[:, ch] = np.fft.irfft(np.fft.rfft(x[:, ch], size) * np.fft.rfft(ir, size), size)[: len(x)]
    return x + out * wet


# ---- 声
voice = np.zeros((N, 2))
duck = np.ones(N)
for v in json.load(open(sys.argv[1])):
    # 学生が 聞きやすい ように 少し ゆっくり
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", v["file"], "-af", f"highpass=f=80,atempo={v.get('tempo', 0.9)}",
         "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"],
        capture_output=True, check=True,
    ).stdout
    s = np.frombuffer(raw, dtype=np.float32).astype(float)
    s = s / np.sqrt(np.mean(s[np.abs(s) > 0.01] ** 2)) * 0.13 * v.get("gain", 1)
    put(voice, v["at"], s, 1.0, v.get("pan", 0))
    a, b = int((v["at"] - 0.25) * SR), int((v["at"] + len(s) / SR + 0.3) * SR)
    duck[max(a, 0) : b] = 0.42
    print(f"{v['id']}: {v['at']:.2f} - {v['at'] + len(s) / SR:.2f}")
duck = smooth(np.pad(duck, (SR // 10, SR // 10), mode="edge"), SR // 5)[:N]

def film_bgm(path):
    """曲（150秒）を 拍と 和音が 同じに なる 2か所で つないで 90秒に する。
    はじめの 静かな ピアノ → ノートを 開く 所（24秒）から リズム → 練習の 所から いちばん 大きく → 約束の 所（81.5秒）から おわりの 静かな 所。"""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    song = np.frombuffer(raw, dtype=np.float32).astype(float).reshape(-1, 2)
    out = np.zeros((N, 2))
    x = int(0.16 * SR)
    # (動画の はじめ, おわり, 曲を 何秒 先に 進めるか)
    parts = [(0.0, 24.0, 0.0), (24.0, 81.5, 19.202), (81.5, LEN, 57.608)]
    for i, (a, b, off) in enumerate(parts):
        i0 = max(0, int(a * SR) - (x if i else 0))
        i1 = min(N, int(b * SR))
        seg = song[i0 + int(off * SR) : i1 + int(off * SR)]
        i1 = i0 + len(seg)
        g = np.ones(len(seg))
        if i:
            g[:x] = np.sin(np.linspace(0, np.pi / 2, x))
        if i < len(parts) - 1:
            g[-x:] = np.cos(np.linspace(0, np.pi / 2, x))
        out[i0:i1] += seg * g[:, None]
    # 静かな 所と 大きい 所の 差を 半分に する（電話や 教室の スピーカーでも 聞こえる ように）
    level = np.sqrt(smooth(np.pad((out**2).mean(1), SR * 2, mode="edge"), SR * 4)[:N]) + 1e-3
    return out * np.sqrt(0.11 / np.maximum(level, 0.02))[:, None] * 0.95


bgm = film_bgm(sys.argv[3]) if len(sys.argv) > 3 else reverb(music) * 0.8
mix = bgm * duck[:, None] + reverb(fx, 1.4, 0.3) * 0.9 * (0.5 + 0.5 * duck[:, None]) + reverb(voice, 0.7, 0.05)
fade = np.minimum(1, (LEN - np.arange(N) / SR) / 1.4)
mix = np.tanh(mix * fade[:, None] * 1.15)
mix = mix / np.max(np.abs(mix)) * 0.92
with wave.open(sys.argv[2], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype("<i2").tobytes())
