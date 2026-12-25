#!/usr/bin/env python3
"""画面の 絵（docs/design/29_見た目と操作の手本.md §3）。使い方: python3 tools/textures/art_u1-gamen.py [thumbs|emoji]
- thumbs: public/img/ui/thumb/weeks.webp・talks.webp … 一覧の 札の 絵の 表。ことばの 絵（public/img/words）を 小さく して 並べる。
  ますの 順は src/app/thumbs.tsx と 同じ。
- emoji: public/img/ui/emoji/emoji-3.webp〜emoji-5.webp … 絵文字の 代わりの 絵の 表（形は icons_u1.py。順は src/ui/EmojiPic.tsx）。
"""
import os, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
IMG = os.path.join(ROOT, "public/img")
UI = os.path.join(IMG, "ui")

WEEKS = (
    "yoroshiku bug rokku irai mensetsu nyukansho "
    "tashikameru sagasu omoidasu uchiawase denwa nissu "
    "sekkei review test shogai kintai iken "
    "gamen keisan kankokyaku monogatari setsumei kanryo"
).split()
TALKS = (
    "ayashii gate shiyosho hokoku toritsugi suji "
    "kekka memo mitsumori egao negai chorei "
    "kankyo point comment yoyaku nittei mijikai "
    "kanko doga henji shigoto kaigi kikaku "
    "tester junbi rule himitsu ses chumoku "
    "kansei shacho denwachu yakusoku kankei renshu"
).split()


def save(im, path, q):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, quality=q, method=6)
    print(os.path.relpath(path, ROOT), im.size, os.path.getsize(path))


def sheet(names, cols, cell, out, q):
    rows = -(-len(names) // cols)
    s = Image.new("RGB", (cols * cell, rows * cell), "#fff6e2")
    for i, n in enumerate(names):
        im = Image.open(os.path.join(IMG, "words", n + ".webp")).convert("RGB")
        m = round(im.width * 0.03)  # ふちの 白を すこし 落とす
        im = im.crop((m, m, im.width - m, im.height - m)).resize((cell, cell), Image.LANCZOS)
        s.paste(im, (i % cols * cell, i // cols * cell))
    save(s, os.path.join(UI, "thumb", out + ".webp"), q)


def thumbs():
    sheet(WEEKS, 6, 128, "weeks", 35)
    sheet(TALKS, 6, 112, "talks", 28)


def emoji():
    import icons_u1

    for n, pics in enumerate(icons_u1.cells(), 3):
        s = Image.new("RGBA", (96 * 8, 96 * 5))
        for i, im in enumerate(pics):
            s.paste(im, (i % 8 * 96, i // 8 * 96))
        p = os.path.join(UI, "emoji", f"emoji-{n}.webp")
        s.save(p, quality=38, alpha_quality=60, method=6)
        print(os.path.relpath(p, ROOT), os.path.getsize(p))


if __name__ == "__main__":
    for name in sys.argv[1:] or ["thumbs", "emoji"]:
        globals()[name]()
