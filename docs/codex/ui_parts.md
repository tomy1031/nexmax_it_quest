# Codex に頼むこと（UI の部品の絵。2026-12-09 の UI 改善）

tomy さん（2026-12-09）:「UIコンポーネントの画像生成が必要な場合はローカルコーデックスにベット依頼するので、後でプロンプトを生成してください。」

UI と 3D の見た目は、絵が無くても成り立つように CSS と 3D の部品で作ってある（`docs/design/10_見た目の決まり.md`）。
下の絵が届くと、いま CSS の形や絵文字で代わりをしている所を、絵に入れかえられる。**上から順に、効き目が大きい。**

## 使い方

1. Codex のスレッドに、下の指示文を **1回に1枚** 貼る。「共通の記述」は言いかえずに、そのまま入れる。
2. できた PNG を、書いてある名前で `codex_out/ui/` に置いて push する。
3. Claude が切り分けて webp にし、`public/img/ui/` に置いて、画面に入れる（切り分けのスクリプトも Claude が書く）。

決まり:

- 絵の中に、読める文字・数字・ロゴを入れない（文は画面のデータで出す。ふりがなを付けるため）。
- 人・動物・キャラクターを描かない（6 番の ネクマックスの絵だけは別。基準の絵を参照に入れる）。
- 「タイ」という国名は使わない。
- すけた絵が要る物は、**まっ青（#0000FF）の地**に描いてもらい、Claude が青を消して切り出す。
  顔のパーツ（`docs/codex/face_parts.md`）は緑の地だったが、今回は若葉・野菜など緑の物が多いので青にする。

## 共通の記述（1〜5 と 7 の絵に、そのまま使う。言いかえない）

```text
Style: soft hand-painted game UI art for a cozy life-sim game set in a Japanese town in spring
(fully original design, NOT copying any existing game's art, icons or characters).
Shapes: chunky, rounded, slightly puffy toy-like objects, simple 3/4 top-front view, big clear silhouettes that still read at 28 px.
Rendering: smooth soft gradients with 2-3 gentle shade steps, a soft highlight from the top left,
no outline or only a thin warm-brown (#6a5041) outline, no harsh black, no hard drop shadows.
Palette (use only these colors and their lighter tints): cream #fff8e8, milk-tea beige #e6d2ac, cocoa brown #6a5041,
leaf green #1c9364 and young-leaf green #8fcf9b, teal #1b7f8a, sky blue #9fd6f2, sakura pink #f6b8c8, coral #d2485a,
amber yellow #ffc93c, lavender #b9a3e3, warm white #fffdf7.
Never: readable text, letters, numbers, logos, brand marks, people, animals, faces on objects, photo-realism,
neon colors, pure black, dark or gloomy mood.
```

---

## 1. ステージ選択の札のアイコンと、様子のスタンプ（1枚の表。いちばん先に）

いまは絵文字（🚉🏢📝…）。絵文字は PC によって形が変わり、色もそろわない。
保存先: `codex_out/ui/stage-icons-sheet.png` → Claude が 24 個に切って `public/img/ui/stage-icons/<名前>.webp`（192×192）にする。
使う所: ステージ選択の地図の札（表示 28px）・行き先カードの上の帯（44px）・修了証・先生の画面。

```text
image-gen-2 で画像を1枚生成してください。出力: 1536x1024 PNG。保存先: codex_out/ui/stage-icons-sheet.png
<共通の記述>
Layout: a grid of 6 columns x 4 rows of equal 256x256 square cells on a flat pure blue (#0000FF) background.
One icon per cell, centered, filling about 70% of the cell, with clear blue space around it.
Do not draw grid lines, numbers, labels or any text. No blue color inside the icons. All icons share the same light direction,
the same size and the same level of detail, so they look like one icon set.
Row 1 (left to right):
 1. a small subway station entrance with stairs going down and a round blank sign on a pole
 2. a friendly mid-size office building with many windows and a small tree beside it
 3. an open notebook with a pencil lying on it (a daily report)
 4. a magnifying glass over a small window panel with three colored lines (code review)
 5. a desk telephone with a curly cord, the handset slightly lifted
 6. two overlapping speech bubbles, the front one with three dots (asking a question)
Row 2:
 7. a small board with three sticky notes in pink, yellow and green and one check mark (task tickets)
 8. a round warning lamp on a small base, glowing soft amber, gentle not scary (incident response)
 9. a crescent moon with two small stars above a small train front (the last train home)
10. an open umbrella in teal with a few light-blue rain drops
11. a Japanese set-meal tray: a rice bowl, a soup bowl and a main dish plate (lunch)
12. a red paper lantern (blank, no writing) with a small plate of skewers beside it (after-work dinner)
Row 3:
13. a plate of spaghetti with a fork floating above it lifting the noodles (a plastic food sample)
14. a small convenience store front with a striped awning in green and blue and a glass door (no letters)
15. a shopping cart with a leek, a carrot and a milk carton sticking out
16. a medicine bottle with a blank label and two capsules beside it
17. a public office building with a wide entrance, columns and a small clock with plain tick marks
18. a bank building with a round coin emblem above the door (blank coin, no symbol)
Row 4:
19. a "well done" flower-circle stamp: a spiral circle with five round petals around it, drawn in coral pink like a teacher's red pen
20. a chunky padlock in cream and cocoa brown, closed
21. a small blank ribbon badge in amber yellow with two tails (a "new" badge with no text)
22. an open book with a teal bookmark ribbon
23. a small golden trophy cup with two handles
24. a round speech bubble in lavender with one soft question mark shape inside (this single symbol is allowed in this cell only)
```

## 2. ステージ選択の地図の背景（2枚）

いまは CSS の色のべた（`src/app/TownMap.tsx` の `AREA_BG`）。札と道はプログラムが上に描くので、**まん中は空けておく**。
保存先: `codex_out/ui/townmap-work.png`・`townmap-life.png` → `public/img/ui/town-map/area-work.webp`・`area-life.webp`
（まん中の横長の帯 1536×600 を使う）。

```text
image-gen-2 で画像を1枚生成してください。出力: 1536x1024 PNG。保存先: codex_out/ui/townmap-work.png
<共通の記述>
Scene: a top-down picture-book map background of a friendly Japanese business district in spring, seen straight from above
with a slight tilt, very soft and low contrast so that buttons placed on top stay easy to read.
Composition: the important art is ONLY along the outer edges. The whole center area (about 80% of the width and 60% of the height)
is an almost empty soft young-leaf green lawn and a pale cream plaza with only very faint texture: NO roads, NO buildings,
NO objects and NO text in the center.
Along the top edge: a row of tiny pastel office buildings and a small subway station roof. Along the bottom edge: sakura trees
in bloom, round bushes and a low wooden fence. In two corners: a small pond with a bridge, and a few scattered sakura petals.
Colors are light: lawn #cfeab5, plaza #fbf1dc, paths #ecd3b0. No people, no cars, no signs with writing.
The left and right edges should be plain lawn so the image can sit next to another map image.
```

```text
image-gen-2 で画像を1枚生成してください。出力: 1536x1024 PNG。保存先: codex_out/ui/townmap-life.png
<共通の記述>
Scene: the same kind of top-down picture-book map background as the attached work-district map (match its style, colors and
softness exactly), but for a cozy Japanese shopping street neighborhood in spring.
Composition: the important art is ONLY along the outer edges. The whole center area (about 80% of the width and 60% of the height)
is an almost empty pale cream plaza and soft lawn with only very faint texture: NO roads, NO buildings, NO objects, NO text.
Along the top edge: a row of tiny shops with striped awnings in pink, mint and yellow, a small shrine gate in soft coral and
a round red lantern (blank). Along the bottom edge: flower beds, round bushes, a bench and a vending machine (blank, no logos).
In two corners: a small river with stepping stones, and a sakura tree. Colors are light: lawn #cfeab5, plaza #fbf1dc, paths #ecd3b0.
The left and right edges should be plain so the image can sit next to another map image.
```

（2枚目は、1枚目のできた絵を参照の画像として渡す。）

## 3. 春の飾りと、小さい部品（1枚の表）

いまは CSS の丸いぼかしや、CSS で作った形。
保存先: `codex_out/ui/decor-sheet.png` → Claude が切って `public/img/ui/decor/<名前>.webp` にする。

| マス | 名前            | 使う所                                                                   |
| ---- | --------------- | ------------------------------------------------------------------------ |
| 1    | `sakura-branch` | 設定・ストーリー・読みこみ中・修了証・章のはじめの札の、左上のすみ       |
| 2    | `leaf-branch`   | 同じ画面の、右下のすみ                                                   |
| 3    | `cloud`         | 雲の形の見出しの板（字のうしろ）・ダイブの空・3D の空の雲（板に貼る）    |
| 4    | `petals`        | ダイブの演出・正解のきらきら（いまは丸い板）                             |
| 5    | `sparkles`      | 合格の札の横・章のはじめの札・正解のきらきら                             |
| 6    | `cloche`        | 食べ物ずかんの「まだ見ていない料理」（いまは CSS のふた。`FoodPicture`） |

```text
image-gen-2 で画像を1枚生成してください。出力: 1536x1024 PNG。保存先: codex_out/ui/decor-sheet.png
<共通の記述>
Layout: a grid of 3 columns x 2 rows of equal 512x512 square cells on a flat pure blue (#0000FF) background.
One item (or one small set) per cell, centered, with clear blue space around it. Do not draw grid lines, numbers, labels or text.
No blue color inside the items.
Row 1 (left to right):
 1. a sakura branch coming in from the top-left corner of its cell toward the center, with soft pink blossoms, a few buds
    and two small young leaves (a corner decoration)
 2. a branch of fresh young green leaves coming in from the bottom-right corner of its cell toward the center, with one small
    white flower (a corner decoration)
 3. one fluffy rounded white cloud, wide and low with a flat calm middle (text will be placed on it later),
    with a very soft cream-pink shade on its underside
Row 2:
 4. a set of eight separate small pieces scattered evenly: five sakura petals in slightly different pinks and angles,
    and three small young green leaves
 5. a set of six separate small sparkles: three four-pointed stars in amber yellow, two in warm white with a thin amber edge,
    and one small round shine, in three sizes
 6. a round food cover (cloche) in cream with a cocoa-brown round knob on top, sitting on a milk-tea beige plate, front view,
    with a small sparkle on its left side
```

## 4. カードの上の帯の模様（つなげられる模様）

行き先カードの上の帯・修了証の地・章のはじめの札に、うすく敷く。いまは CSS の点線だけ。
保存先: `codex_out/ui/pattern-spring.png` → `public/img/ui/pattern-spring.webp`（512×512 にちぢめて、くり返して敷く）。

```text
image-gen-2 で画像を1枚生成してください。出力: 1024x1024 PNG。保存先: codex_out/ui/pattern-spring.png
<共通の記述>
A seamless, tileable pattern (the left edge continues into the right edge, the top edge continues into the bottom edge).
Background: flat cream #fff8e8. Motifs: small sakura blossoms, single petals, tiny young leaves and small dots, evenly and loosely
scattered with lots of empty space between them, each motif about 40-60 px.
Very low contrast: the motifs are only slightly darker or pinker than the background (#f7e9cf, #f9dfe0, #e3efcf),
like a faint watermark on writing paper, so that dark-brown text placed on top stays perfectly readable.
No outlines, no shadows, no gradients on the background.
```

## 5. きょうの流れのアイコン（急ぎません）

行き先カードの「きょうの流れ」は、いま絵文字が 50 個ほどある。1 と同じ共通の記述と同じ並べ方（6×4 の表・青の地）で、
あとから 2〜3 枚に分けて頼む。中身の一覧は、絵が要るときに Claude が `src/app/StageSelect.tsx` の `STAGE_CARDS` から作る。

## 6. ネクマックスの絵（3枚。基準の絵を参照に入れる）

ネクマックスは academy と同じ絵。**`public/img/nexmax/reference.webp` を参照の画像として必ず付ける**（AGENTS.md の6番）。
作り方・地の色・切り出し方は、今ある `public/img/nexmax/` の絵（`hello.webp`・`guide.webp` など）と同じにする。

| 保存先                         | 置く場所                      | 使う所                               | Pose（参照の絵の説明のあとに足す）                                                                                                                                                                                                                                |
| ------------------------------ | ----------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codex_out/ui/nexmax-bye.png`  | `public/img/nexmax/bye.webp`  | 「今日は ここまで」の画面            | `Pose: the same robot character waves one hand high with a gentle, satisfied smile and half-closed happy eyes, holding a small cream notebook under the other arm, a few small sparkles and one sakura petal near it. Mood: "good work today, see you tomorrow".` |
| `codex_out/ui/nexmax-walk.png` | `public/img/nexmax/walk.webp` | 読みこみ中（いまは `hello.webp`）    | `Pose: the same robot character walks to the right in a cheerful marching step, one arm swinging forward, carrying a small teal shoulder bag, looking ahead with a bright smile. Mood: "let's go".`                                                               |
| `codex_out/ui/nexmax-desk.png` | `public/img/nexmax/desk.webp` | メニューの最初のページ（急ぎません） | `Pose: the same robot character sits at a small rounded cream desk with a closed teal laptop and a cup of green tea, resting its chin on both hands with a relaxed smile, one sakura petal on the desk. Mood: "taking a short break".`                            |

```text
image-gen-2 で画像を1枚生成してください。出力: 1024x1024 PNG、白背景、文字なし。保存先: <表の保存先>
参照の画像（reference.webp）のキャラクターと、色・形・顔・線の太さを完全に同じにしてください。
Full body, centered, soft drop shadow under the feet, plain white background, no text, no logos.
<表の Pose>
```

## 7. 画面の中の小さい絵（2枚。急ぎません）

作っている間に「ここは絵があると良い」と分かった所。いまは CSS の形と色だけで出している。

**7-A 調べる画面の、店のサイトの絵** — 保存先: `codex_out/ui/site-cafe.png` → `public/img/ui/site-cafe.webp`（480×200 に切る）

```text
image-gen-2 で画像を1枚生成してください。出力: 1536x1024 PNG。保存先: codex_out/ui/site-cafe.png
<共通の記述>
A wide banner illustration for the top of a small Japanese café website, the subject sits in the middle horizontal band
(the top and bottom 20% will be cropped away): a round wooden tray with a matcha latte in a cream cup, a small plate of
three-colour dango and a slice of roll cake, a tiny vase with one sakura twig, on a pale wooden table.
Background: soft out-of-focus cream wall with one round window showing sky blue. No signboard, no menu board, no text.
```

**7-B 伝言メモの飾り** — 保存先: `codex_out/ui/memo-decor.png` → `public/img/ui/memo-clip.webp` ほか（Claude が切り分ける）

```text
image-gen-2 で画像を1枚生成してください。出力: 1536x1024 PNG。保存先: codex_out/ui/memo-decor.png
<共通の記述>
A sheet of 3 separate objects in one row on a flat pure blue #0000FF background, wide blue gaps between them,
nothing touches the edges, no shadows on the blue:
1. a chunky teal bulldog paper clip seen from the front
2. a short strip of sakura-pink masking tape with a slightly torn edge, tilted a little
3. a cocoa-brown rounded pencil with an amber tip, lying diagonally
```

アバターづくりの、見本のアバターの小さい絵は Codex に頼まない（3D のアバターを そのまま写して Claude が作る）。

---

## 絵が届いたあとに Claude がすること

- 表（1・3）を切り分けるスクリプトを書く（青を消す。ふちの青のにじみも消す）。
- 札・カード・すみの飾り・食べ物ずかんのふた・雲を、絵に入れかえる（絵が無いときは、今の CSS の形のまま出るようにする）。
- `CREDITS.md` に、Codex の画像生成で作った絵であることを足す。
