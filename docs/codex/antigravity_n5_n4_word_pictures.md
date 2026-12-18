# Antigravity への画像制作依頼（教材用の単語カード）

対象は、教材の単語登録549件のうち絵がなく絵文字のみだった下の15件だけです。N5・N4の両方の単語候補に入った「マージ」を最初に試作してください。現段階は制作依頼書の作成までで、画像は未生成・未登録です。
スクリーンショット、3Dの背景、駅・証明書の写真や画面を描き直さないでください。別紙の「雨の朝」は既存素材の再利用案、「面接」は検討用です。どちらも今回の制作対象に含めません。

## 制作・確認の手順

1. 作業前に content/words.json の単語IDと public/img/words/ の実ファイルを確認してください。既に絵がある場合は上書きせず「既存」と報告してください。新語でアプリの単語IDが未登録なら、学習資料用の候補として分けてください。
2. public/img/words/hokensho.webp、review.webp、issue.webp を同じフォルダから絵柄の見本にしてください。構図の丸写しはせず、実在人物の写真や個人情報、実際の顧客資料を使わないでください。失敗する役をアプリの登場人物に似せないでください。
3. 1件に1枚。英語の「共通スタイル」に各件の Word meaning と Scene の2行をそのまま続けて使います。見出し、単語、保存先、注意事項を絵に描き込まないでください。背景は淡いクリーム色、正方形1024×1024のPNG。主役を中央に大きく、端の10％には重要な要素を置かないでください。
4. 選択肢、答えを示す印、正解ルート、実際の故障条件、アルファベット、ひらがな、漢字、数字、ロゴ、透かしは禁止です。既存ゲームのキャラクターや作風を模倣しません。読み、単語名、英訳はアプリが別に表示します。
5. 指定の保存先だけに書き出し、既存ファイルを上書きせず、公開・コミット・プッシュやデータ変更はしないでください。作成後にIDごとに「作成／既存／保留」、サイズ、ファイル名、保留理由を一覧で知らせてください。先に merge、kuhaku、kasanaru を試作し、絵柄と語義を確認してから残りを仕上げます。

## 共通スタイル（各絵の先頭に付ける）

```text
Style: original warm picture-book illustration, hand-painted gouache and colored-pencil texture, soft rounded simple shapes, characters about 3.5 heads tall with small dot eyes and big expressive mouths and body language, gentle pastel palette with one strong accent color, light cream paper background with visible paper grain. Charming, witty, cozy life-sim mood, like an illustrated travel diary.
Purpose: a vocabulary picture card for Japanese learners (young adult IT students). The MEANING of the word must be understood from the picture alone, at a glance, even at small size.
Make it funny, exaggerated and memorable: ONE clear visual idea, huge props, over-the-top facial expressions, a comic twist. Simple scene, few elements, strong silhouette.
Main character: a young IT intern in a dark navy business suit, white shirt, red tie, short dark-brown hair, warm light skin.
Format: square 1024x1024, the subject fills the frame.
Never: readable text, letters, numbers, kanji, logos, signs with writing, realistic photo rendering, scary or gross imagery, extra fingers, copying characters from any existing game or anime.
```

## 単語カード15件

### 01. コード（code）　エリア1「入社の日」　stage2/s02-bug-work

- 保存先: `antigravity_out/words/code.png`
- 見分けたい意味：機械に何をさせるか書いた命令。ケーブルや認証番号とは違う。
- 注意：本物のコード、番号、配線、正しい修正行は出さない。

```text
Word meaning to show: program instructions.
Scene: A giant laptop fills the frame. Its editor shows neatly indented short paint strokes, not glyphs. Beside it a tiny wind-up robot lifts a cube in response. The young intern watches the robot in delight. No cable, PIN keypad or actual source code.
```

### 02. 足す（tasu）　エリア1「入社の日」　stage2/s02-bug-work

- 保存先: `antigravity_out/words/tasu.png`
- 見分けたい意味：今あるものを残して、もう一つ入れる。
- 注意：足し算の記号も、差分画面の配色も使わない。

```text
Word meaning to show: add one more thing.
Scene: The intern, balanced on tiptoe, places one oversized yellow building block on top of an existing short stack of blue blocks. Keep all the blue blocks in place, with the new block just touching them. No arithmetic symbols, plus sign or code-editor colors.
```

### 03. 問題（mondai）　エリア1「入社の日」　stage2/s02-bug-work

- 保存先: `antigravity_out/words/mondai.png`
- 見分けたい意味：仕事を進められなくする困り事。試験の問いではない。
- 注意：試験用紙、疑問符、修理の方法は描かない。

```text
Word meaning to show: a problem that blocks the work.
Scene: An oversized envelope wedges sideways halfway through the rollers of a small office mail conveyor. Smaller envelopes pile up behind it. The intern looks concerned at the clear obstruction. No question mark, exam sheet or proposed fix.
```

### 04. 空白（kuhaku）　エリア6「作ってとどける」　review/r01-read

- 保存先: `antigravity_out/words/kuhaku.png`
- 見分けたい意味：何も書かれていない部分。欄全体が空とは限らない。
- 注意：文字の削除、空欄の警告、実際の名前は見せない。

```text
Word meaning to show: a blank space within a line.
Scene: Close up on a single wide input box. Two groups of thick indigo brush strokes on the same baseline leave a large unmistakable blank interval between them. A tiny intern peers up at that gap from below. No glyphs, names, eraser, alert or deletion instructions.
```

### 05. 緑（midori）　エリア6「作ってとどける」　review/r02-fix

- 保存先: `antigravity_out/words/midori.png`
- 見分けたい意味：色の名前。画面での意味は、色が付く場所によって変わる。
- 注意：緑を「いつでも正解」と教えない。合格印や差分画面は使わない。

```text
Word meaning to show: the color green.
Scene: The intern holds a giant bright green leaf next to a broad paint swatch of the very same green. All other elements use quiet warm neutral colors. The leaf and swatch must dominate. No check marks, traffic lights, score badges or interface elements.
```

### 06. 短い（mijikai）　エリア6「作ってとどける」　review/r03-reply

- 保存先: `antigravity_out/words/mijikai.png`
- 見分けたい意味：長さの差。「短いからよい」とは限らない。
- 注意：優劣を示す印、模範の返事、文字数は入れない。

```text
Word meaning to show: short in length.
Scene: Two upright pencils of the same thickness stand side by side on a shared baseline. A small intern hugs the very short pencil. The longer one is behind it, fully visible and clearly much taller. Neutral expression. No markings, measurement numbers, praise or approval symbols.
```

### 07. 伝わる（tsutawaru）　エリア6「作ってとどける」　review/r03-reply

- 保存先: `antigravity_out/words/tsutawaru.png`
- 見分けたい意味：言っただけでなく、相手が同じ意味を理解した状態。
- 注意：送信ボタンや封筒だけでは「送る」と混同する。

```text
Word meaning to show: the listener understands the intended idea.
Scene: One intern speaks to a coworker. A simple bright red umbrella appears alone inside the speaker's round speech bubble, and the very same umbrella appears in the listener’s fluffy thought bubble as the listener nods. Faces and matching objects fill the frame. No mail icons or text.
```

### 08. マージ（merge）　エリア6「作ってとどける」　review/r04-merge

- 保存先: `antigravity_out/words/merge.png`
- 見分けたい意味：別々に作った変更を、一つの成果にまとめる。
- 注意：承認や公開を示す印、実際の操作ボタンは描かない。

```text
Word meaning to show: merge two contributions into one shared result.
Scene: Two coworkers each fit a distinct piece into ONE large shared application panel: a blue circular dial from the left and an orange square tile from the right. Both pieces remain visible and interlock with the panel. No approval stamp, upload cloud, deployment rocket or real product interface.
```

### 09. 大丈夫（daijobu）　エリア6「作ってとどける」　shogai/s01-renraku

- 保存先: `antigravity_out/words/daijobu.png`
- 見分けたい意味：この場面では、慌てなくてもよいという声かけ。解決済みではない。
- 注意：エラーが消えた画面、完了印、実在の社員は描かない。

```text
Word meaning to show: reassurance that there is no need to panic.
Scene: At an office desk, a calm anonymous coworker gently lowers one open palm in a soothing gesture. The tense intern exhales a soft puff, visibly relaxing their shoulders. Keep the monitor face turned away. No success symbol, fixed system or celebration.
```

### 10. 起きる（okiru）　エリア6「作ってとどける」　shogai/s01-renraku

- 保存先: `antigravity_out/words/okiru.png`
- 見分けたい意味：出来事が発生すること。眠りから覚める意味ではない。
- 注意：起床場面、課題に登場する端末や故障条件は出さない。

```text
Word meaning to show: an event occurs unexpectedly.
Scene: An ordinary printer suddenly bunches paper into a playful accordion as it runs. Tiny motion lines show the instant it happens. The intern looks surprised. No sleeping, bed, alarm clock, phone, booking site or device comparison.
```

### 11. クーポン（coupon）　エリア6「作ってとどける」　shogai/s02-saigen

- 保存先: `antigravity_out/words/coupon.png`
- 見分けたい意味：代金を割り引いてもらうための券。切符とは違う。
- 注意：割引率、文字、予約画面、店の看板は入れない。

```text
Word meaning to show: a coupon that reduces the price.
Scene: At a tiny bakery counter, the intern presents a large scalloped coupon with a single bun pictogram beside a real bun. The cashier slides one plain coin back toward the intern's purse, leaving fewer coins on the tray. Focus on coupon and returned coin. No percentage, transit tickets, prices or labels.
```

### 12. 閉じる（tojiru）　エリア6「作ってとどける」　shogai/s02-saigen

- 保存先: `antigravity_out/words/tojiru.png`
- 見分けたい意味：開いた小さな画面だけを消す。電源を切ることではない。
- 注意：閉じるボタンの位置や正しいタップ先を示さない。

```text
Word meaning to show: close a pop-up while the application stays open.
Scene: On one giant monitor, a foreground pop-up panel curls inward like folding paper and shrinks away. The main display behind it remains lit with the same simple landscape. A small intern watches. No visible buttons, pointer, crosses or power symbols.
```

### 13. 見つかる（mitsukaru）　エリア6「作ってとどける」　shogai/s02-saigen

- 保存先: `antigravity_out/words/mitsukaru.png`
- 見分けたい意味：探していたものが見える、分かるという結果。
- 注意：探す途中の虫眼鏡だけにしない。不具合の場所は示さない。

```text
Word meaning to show: something sought is found.
Scene: A large bright orange key with a distinctive round bow peeks out from beneath a desk notebook. The intern's eyes meet the key and their face lights up with relief. A tiny sparkle emphasizes the discovered key. No magnifying glass, bugs, screens or clues to a test failure.
```

### 14. 帯（obi）　エリア6「作ってとどける」　shogai/s04-fix

- 保存先: `antigravity_out/words/obi.png`
- 見分けたい意味：画面の横に長く、縦に細い部分。衣服の帯ではない。
- 注意：予約ページの配置、ボタンとの位置関係、修正方法は再現しない。

```text
Word meaning to show: a narrow horizontal banner across a screen.
Scene: One large generic display shows a slender orange strip spanning nearly its full width across a pale neutral layout, with two very small abstract shapes underneath for scale. The intern peeks from behind. No sash, clothing belt, buttons, browser labels, coupons or overlapping controls.
```

### 15. 重なる（kasanaru）　エリア6「作ってとどける」　shogai/s04-fix

- 保存先: `antigravity_out/words/kasanaru.png`
- 見分けたい意味：一つの物がもう一つの物の上にかかる。
- 注意：スマホ、帯と予約ボタンの組み合わせ、原因の説明は描かない。

```text
Word meaning to show: two objects overlap.
Scene: The intern holds two giant translucent cutouts, a blue circle and a yellow square, with only one corner overlapping. Both distinct outlines remain visible through the shared patch, which turns green. Leave broad separate areas of each color. No mobile device, website, banners, controls or arrows.
```
