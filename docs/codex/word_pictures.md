# ことばの絵（Codex の画像生成）

tomy さんの指示（2026-12-08）:「絵を作成する時は、codex経由でgpt-imageを動かしてください。」
「理解させる絵を作るための構成はとても重要。多少極端なくらいでわかりやすくさせる、かつ記憶に強く定着させるために、面白おかしくインパクトのある絵にすることが大切」

全体の方針は `docs/design/07_好奇心と日本の生活.md` の「4. 絵の決まり」。

## 作り方

1. 下の「頼む文」を、言葉ごとに1つのファイルにする（絵柄の記述 ＋ 共通の記述 ＋ その言葉の場面）。
2. Codex を動かす（1回に1枚。いくつかを同時に動かしてよい）。モデルは `gpt-5.6-sol`（設定の ふだんのモデルは、この使い方では通らない）。

   ```bash
   codex exec -m gpt-5.6-sol -s workspace-write --skip-git-repo-check -C "$PWD" - < 頼む文.txt
   ```

3. できた PNG（`codex_out/words/<id>.png`）を目で確かめる（下の「受け入れの確認」）。落ちたら直さずに作り直す。
4. 768px の webp にして `public/img/words/<id>.webp` に置き、`content/words.json` のその言葉に `"img": "<id>.webp"` を足す。

   ```bash
   cwebp -q 82 -resize 768 768 codex_out/words/<id>.png -o public/img/words/<id>.webp
   ```

## 頼む文の形

```text
image-gen-2（gpt-image）で絵を1枚生成してください。
出力: 1024x1024 PNG。保存先: codex_out/words/<id>.png （このファイルだけを作る。ほかのファイルは変えない）
プロンプトは以下（英語のまま逐語で使う）:
<絵柄の記述>
<共通の記述>
Word meaning to show: "<英語の意味>" - <ひとことの説明>
Scene: <その言葉の場面。1つの考え・大きな小道具・大げさな表情・少しの笑い>
```

### 共通の記述（そのまま使う。言いかえない）

```text
Purpose: a vocabulary picture card for Japanese learners (young adult IT students). The MEANING of the word must be understood from the picture alone, at a glance, even at small size.
Make it funny, exaggerated and memorable: ONE clear visual idea, huge props, over-the-top facial expressions, a comic twist. Simple scene, few elements, strong silhouette.
Main character: a young IT intern in a dark navy business suit, white shirt, red tie, short dark-brown hair, warm light skin.
Format: square 1024x1024, the subject fills the frame.
Never: readable text, letters, numbers, kanji, logos, signs with writing, realistic photo rendering, scary or gross imagery, extra fingers, copying characters from any existing game or anime.
```

### 絵柄の記述（見本。tomy さんが選んだものを、全部の絵で そのまま使う）

2026-12-08 に「定期券」で3つの見本を作った（`docs/codex/samples/teikiken_b.webp`・`_c`・`_d`）。**どれにするかは、tomy さんの返事を待っている。**
`public/img/dream/weekend.webp`（ねんどのような 3D のちびキャラ）の絵柄は使わない（tomy さん 2026-12-08）。

b（まんが風）:

```text
Style: original 2D hand-drawn Japanese gag-manga / comic illustration. Bold confident dark-brown outlines with varied line weight, flat bright cheerful colors with simple cel shading, characters about 3 heads tall with very expressive manga faces (huge reactions, sweat drops, sparkle eyes, motion lines, impact stars). Clean white or very light background with a few flat color shapes. Energetic, humorous, like a funny textbook illustration.
```

c（絵本風）:

```text
Style: original warm picture-book illustration, hand-painted gouache and colored-pencil texture, soft rounded simple shapes, characters about 3.5 heads tall with small dot eyes and big expressive mouths and body language, gentle pastel palette with one strong accent color, light cream paper background with visible paper grain. Charming, witty, cozy life-sim mood, like an illustrated travel diary.
```

d（ステッカー風）:

```text
Style: original kawaii flat vector sticker illustration, thick rounded uniform outlines in dark navy, very simple geometric rounded shapes, limited bright palette (sky blue, coral, sunny yellow, mint) on a plain white background, characters 2 heads tall with tiny dot eyes and big simple mouths, bold shapes that read instantly like a well-designed emoji or app-store icon, a little confetti and sparkle. Playful and funny.
```

### 場面の例（定期券）

```text
Word meaning to show: "commuter pass" - one card that lets you ride the train between home and the office as many times as you like.
Scene: the intern proudly holds up a GIANT glowing light-blue IC card (as big as his body) like a hero shield. Behind him, a tiny cute subway train runs back and forth on a loop track between a small house (left) and a small office building (right), with many curved arrows going both ways again and again. A row of ticket gates flies open by itself. Beside him, a happy fat piggy bank is smiling because no coins are leaving it. Expression: super proud, sparkling eyes, big grin.
```

## 場面を考えるときの決まり

- **1枚に1つの考え。** その言葉の意味を、絵だけで言い当てられるか（小さく出しても分かるか）。
- 極端にする: 小道具を体より大きく・表情を大げさに・動きの線。少し笑える ひとひねりを入れる。
- IT の学生なので、IT のたとえが使える言葉は使う（バグ＝画面から出てくる虫、納期＝せまってくるカレンダー など）。
- 読める文字・数字・ロゴを入れない。失敗する役を、名前のある登場人物に似せない。
- 「タイ」という国名・ゲームや作品の名前を、頼む文に書かない。

## 受け入れの確認（1枚ごと）

- 絵だけで意味が分かる（言葉を かくして見ても、近い意味を言える）
- 読める文字・ロゴ・くずれた手が無い
- 絵柄が ほかの ことばの絵と そろっている
- こわい・気持ちの悪い絵に なっていない

## できた絵

| 言葉                       | ファイル | 日  |
| -------------------------- | -------- | --- |
| （絵柄が決まってから作る） |          |     |
