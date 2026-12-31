# 人の部品の作り方

`docs/design/30_アバターの部品.md` が、作る物の一覧と決まり。ここは、作り方。

## 流れ

`AvatarConfig`（保存の設定）→ `wear.ts`（着方の決まり。何を身に付けるか）→ 部品の表（下の表のファイル）→ `build.ts`（同じ関節・同じ材質を1つにまとめる）→ `Chibi.tsx`（動かす）。

一覧は `catalog.ts` だけ（id・小さい分け・体の形のしぼり `ONLY_F`・はじめの色 `START`）。着がえの画面・写真の台本・テストもここを読む。
一覧の id には、かならず形がある（無いとテスト「全部の id に 形が ある」が落ちる）。保存データに知らない id があった時は、`known` で見分けて、`wear.ts` がその種類のふつうの物にする。

| 組           | ファイル                                                                           | 出す表                                                               |
| ------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 髪           | `hair/{short,medium,long,updo}.ts`（道具は `hair/design.ts` `hair/tie.ts`）        | `SHORT` `MEDIUM` `LONG` `UPDO`                                       |
| 上着         | `tops*.ts` `suits.ts` `patterns.ts` `marks.ts`                                     | `TOPS` `SUITS` `PATTERNS` `MARKS`                                    |
| 下と着ぐるみ | `bottoms.ts` `shoes.ts` `bags.ts` `kigurumi.ts` `costume.ts`                       | `BOTTOMS` `SHOES` `SOCKS` `BAGS` `KIGURUMI` `COSTUMES`               |
| 小物         | `hats.ts` `glasses.ts` `accessories.ts` `neckwear.ts`                              | `HATS` `GLASSES` `ACCESSORIES` `NECKWEAR`                            |
| 顔           | `face/*.ts` と `../chibi.ts` `../brows.ts` `../eye-designs.ts` `../elegant-eye.ts` | `EYES`・`MOTIF_EYES` `MOUTHS` `NOSES` `CHEEKS` `FACE_MARKS` `BEARDS` |
| 登場人物の顔 | `cast.ts`（輪かく・目・まゆ・鼻・口・めがね）と `hair/cast.ts`（髪）               | `CAST` `CAST_HAIR`                                                   |

**登場人物の5人**（ヘンディさん・奥田さん・りささん・松井社長・山本社長）は、`faceShape` にその人の id を書くと、顔と髪が `cast.ts`・`hair/cast.ts` の形になる（部品の `eyes`・`hairStyle` などは使わない）。
輪かくは元の絵から測った「高さと半分のはば」の線。直すときは元の絵と並べて見る。学生の着がえの画面には出さない。

みんなで使う物: `form.ts` `sew.ts` `body.ts` `head.ts` `materials.ts` `types.ts` `build.ts` `wear.ts` `catalog.ts` `hair/fit.ts`。
関数を**足す**のはよい（終わりに足す。名前がぶつからないように）。今ある関数の動きを変えるときは、使っている所を全部見てから。

## 部品1つ

```ts
// tops-shirts.ts（道具は tops-kit.ts）
export function polo(a: PartArgs): Piece[] {
  const { t, color, skin } = a; // t = 体の形の式
  const cloth = clothOf(a, { weave: "pique", tile: 0.9 }); // 布の手ざわり
  return [
    // 1つ目 = もようを貼る布・2つ目 = 首やボタンなど、もようを貼らない物
    ...trunk(cloth, [loft(t, [...hemRoll(…), ...], cloth.c), ...collar(…えり…)], [throat(t, skin), ...]),
    // うでは自分の左だけを書く（右はうつる）
    ...arms(cloth, skin, () => [limb([…そで…], cloth.c)], () => [], 0.4),
  ];
}
// tops.ts の表: polo: { make: polo }。むねのしるしを出す服は markAt: { x, y, size } も書く

// hats.ts
cap: {
  make: (a) => [on("head", [grid(…onLump(SKULL, 向き, 0.018)…), …つば…])],
  press: { rim: [0.09, 0.055, 0.02], lift: 0.012 }, // ふちより上の髪を平らにする
},
```

- 座標（m・身長168cm）: 体は足の下が y=0。肩 `JOINT.shoulder`・こし `JOINT.hip`（0.30）。頭の部品は頭のまん中が原点（てっぺん .218・横 .226・前 .202）で、最後に1.12倍になる。
- 形: `grid`（面）`tube`（管）`ball`（玉）`sheet`（切り抜いた紙・厚みも付く）`disc`（丸い布）。体に乗せるのは `onBody` `frontOf`、頭は `onLump(SKULL, …)` `atHeight`、髪の上は `a.onHair(角度, 高さ, 浮き)`。
- 色は頂点に入れる（`color` に色か式）。`tone(色, 倍率)` で暗く・明るく。材質を足すと描く回数がふえるので、つや・レンズ・布の手ざわりなど要る時だけ `mat` に。
- すその開いた服（スカート・コート・ワンピース）は、おじぎを後ろから見ると前の布のうらが見える。スカートは `bottoms.ts` の `lining`、上着は `build.ts` が `inside`（`sew.ts`）で1まい足す。
- `sit`: いすに座った時の形。スカート・ひざ上のコートは `lapDown(形, t, …)` と `lapLid(t, …)` を必ず入れる（`sew.ts`）。こしまでの上着は `tops-kit.ts` の `trunk` が `perch` を入れる。
- `clear`: 長い髪がよける所（かばん・フード・太いえり・首もと）。せなかのかばんは `under` に横の半分（m）を書くと、そのはばの髪がせなかとかばんの間に入る。
- `bare`: 足が見える下の服。`whole`: ワンピース。
- `a.over(角度, 高さ)`: かばんと首もとだけ。着ている上着の厚み（`bag-fit.ts` が上着の形から測る）。ひもや鎖はこの分だけ浮かせると、シャツでもコートでも服の上に乗る。かばんのひもは `bags.ts` の `webbing`（帯）と `cling`（点）を使う。
- `cover`: ひざ上までのコートの布の [高さ, 浮き]（下 → 上）。下の服には `a.room(高さ)` でその内がわの広さがとどくので、スカートをそこまでにおさえる（`bottoms.ts` の `dress`）。すそより下は、下へ行くほど広がってよい。
- くわしさ（far / normal / close）は `grid` などが自動で変える。ひだのように数が合わせてある所は `fixed`。
- 頭の高さは `form.ts` の `JOINT.head` だけ。顔を写すカメラ（着がえの画面・会話の顔・スキルシート・写真の台本）は、`chibi.ts` の `HEAD.y` か `JOINT.head` から測る。数字を書き写さない。

## 髪

短い髪・中くらいの髪は、数字の表（`HairDesign`）を書くと形になる（`hair/design.ts`）。

| 書く所   | できる物                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------- |
| `locks`  | 頭にかぶせる形。角度ごとの、さかいの高さと毛先の長さ                                                    |
| `clumps` | その上にのる大きい束（葉の形）。厚みと、束のかげが出る。`lay` で同じ設定をならべ、`both` で右にもうつす |
| `curls`  | うず（大きいカール）。`ring` で輪にならべる                                                             |
| `under`  | 下にもう1まいかぶせる形（かり上げ・えりあし）。`HairDesign` をそのまま書く                              |
| `hem`    | すそのまるまり（外はね・内まき）                                                                        |
| `fade`   | かり上げの明るさ。つやも消える                                                                          |
| `bumps`  | 小さいまるいでこぼこ（アフロ）                                                                          |
| `more`   | 髪ではない物（ゴム・リボン）                                                                            |
| `hat`    | ぼうしをかぶるとなる髪型（頭の上に高い物がある髪だけ）                                                  |

長い髪・まとめ髪は `hair/tie.ts` の道具を `tied` でまとめる。`shell` 頭をおおう髪・`lock` 1束・`bang` 前髪の1束・`wisp` おくれ毛・`bundle` 結んだ髪・`braid` 三つ編み・`puff` おだんご・`curl` たてまき・`ringOn` と `ring` ゴムやシュシュ・`bow` リボン・`pair` 左右に同じ物。

- `around("whorl" | "round" | "slick" | "flick")` = 頭1周の土台。えりあし（後ろすがた）の形を4つから選ぶ。`SHORN` = 1本のなめらかなはえぎわ、`FADE` = 上の髪の下から見えるかり上げ（`under: FADE`）。
- `cheek(角度, 毛先の高さ, 根もと)`（短い・中くらい）と `frame(tip, 左右, 毛先の高さ, 髪の長さ)`（長い）= 顔の横の髪を太・中・細の束に分ける。1まいの板にしない。
- `tall` = 毛の流れの分け方（りんかくになるので close で 1.5倍）。よこの分け方（`n`）は close でも増えない。
- `sheen` = 仕上げのつや。束ごとに高さをずらす（`inLock` で束の番号を頂点の色の緑にかくす）。
- `budOn(向き, 半径)` = おだんごと、その根もとのゴムの位置。
- 毛先の色（tips）は、たれる髪では どの束も同じ高さから。前髪には付かない。メッシュは、長い髪では自分の左の顔の横1すじ。
  結び目を動かしたら、`accessories.ts` の `KNOTS` も直す（シュシュが付く所）。

## 布の手ざわり

材質を1つにまとめ、どの布かを頂点に書くので、何種類使っても描く回数はふえない。

- 上着: `tops-fabric.ts` の `clothOf(a, { weave })`。学生がもようを選んでいる時は、もようが勝つ。
- 下の服・くつ: `leg-fabric.ts` の `woven("denim", 形)` と `legMaterial()`（plain denim canvas sweat cord fleece leather wet）。
- ぼうし・着ぐるみ: `hat-fabric.ts` の `woven("knit", 形)` と `fabric()`（plain knit rib straw gloss plush terry）。
- `woven` は、色をぬった後・`join` や `sides` の前に。頂点の色の赤に 2×番号を足している（ふつうの色は 0〜1 なのでまざらない）。

もよう（`topPattern`）は、`print: true` の形に `build.ts` が貼る。uv は使わず、体は角度と高さ・うでは面の向きで測る（`AROUND`。右うでの −3 は、うつした形でもようを左とそろえるため）。座った形でも、立った形の場所（`printAt`）で貼るので、もようがずれない。1ますの大きさは `patterns.ts` の `tile`（0.6・0.8・1.2 だと、胴とそででそろう）。

シェーダー（GLSL）の文字列の中に、日本語の注を書かない（`npm run lint:content` が学生の読む文とまちがえる）。注は文字列の外に書く。

## 写真

```
/tmp/…/look/tool/shoot.sh <組> <出力の名前> <表> [行の番号,…]     # KEEP=1 で作り直さない
node /tmp/…/look/tool/mk_parts.mjs                                # catalog から表を作り直す
```

表: `std` `cast` `hair-all` `tops` `suits` `bottoms` `shoes` `bags` `kigurumi` `costume` `hats` `glasses` `accessories` `neckwear` `eyes` `face` `preset`。

テスト: `npx vitest run tests/avatar.test.ts tests/avatar-catalog.test.ts tests/avatar-outline.test.ts`（三角形の上限・はみ出し・一覧の抜けも見る）。
