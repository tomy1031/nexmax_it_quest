# 12 付録 有給（`yukyu`）の材料（2026-12-11）

`docs/design/12_1日目の流れ.md` §1-8・§1-10・§5-4 の「あとで `yukyu` に使う」材料。

止まった作業（「半年後の10月に、打刻・打刻の修正・有給の相談と申請」を1つのステージでする案。docs/design/09_チケットと朝礼.md §14）は、
1日目の `kintai`（勤怠と退勤）と、2日目以降の `yukyu`（打刻の修正・休みの相談・有給の申請と承認）に分けた。
1日目の `kintai` に使わなかった物を、消さずにここに残す。`content/` に置くと教材のチェック（`npm run lint:content`）や画面に出てしまうので、文書の中に写しておく。

## 使い方

- `yukyu` を作るときは、下の写しを `content/` と `src/` に もどして使う。名前は `kintai` のまま書いてあるので、`yukyu` に合わせて付けかえる。
- 1日目の `kintai` に取りこんで、もう入っている物（同じ id で書きかえた）: ことば `kintai`・`dakoku`・`shukkin`・`taikin`、豆知識 `kintai-dakoku`、なぜ？ `kintai-gate`、時刻を読む `parseTime`（`src/lib/kintai.ts`）。
  下の写しは止まった作業のときの文のまま（1日目の物は文を書きかえた）。
- まだどこにも入っていない物: ことば `yukyu`・`shinsei`・`shonin`・`hikitsugi`・`shiyo`、豆知識 `yukyu-kenri`、なぜ？ `kintai-shiyo`・`kintai-hikitsugi`、声の会話 `kintai-sodan`、
  書類の2つ（打刻の修正・有給の申請。`PaperFormPanel` で出す）、チームの予定から休む日を選ぶ判定、承認の知らせ。勤怠の画面の mode `hyo`（今月の表）・`yotei`（チームの予定）・`shonin`（承認）は画面がまだ無い。
- 書類のメモの値を計算で出すため、止まった作業では `src/lib/paper-form.ts` の `memo` の `value` に関数も書けるようにしていた（`value: UiKey | (() => string)`）。もどすときは、その変更も入れる。
- 止まった作業では勤怠の画面の名前を `Kintai Cloud` にしていた。実在の製品の名前と まぎれないよう、1日目と同じ `Nexmax Kintai`（`content/kintai.json` の `system`）にそろえる。
- 勤怠の画面（`src/ui/hud/KintaiPanel.tsx`）と、退勤の機械（`src/stages/stage2/kintai-parts.tsx`）は、`yukyu` でも同じ物を使う（§5-4）。

## 作った形（2026-12-12。ステージ `yukyu`）

下の写し（止まった作業）から、使った物・変えた物。写しは 残して ある（どこから 来たかが 分かる ように）。

- ステージ id `yukyu`（題「仕事：有給休暇」）。台本 `content/stages/yukyu.json`、データ `content/yukyu.json`（形は `src/content/schema.ts` の `yukyuFile`）、計算 `src/lib/yukyu.ts`（`tests/yukyu.test.ts`）、画面 `src/ui/hud/YukyuPanel.tsx`、3D `src/stages/stage2/yukyu-parts.tsx`・`yukyu-shots.ts`。e2e は `e2e/yukyu.spec.ts`。
- **置く日（案）**: 台本の `day` は 04-06（2週目の はじめ。週末に 家族と 電話した 朝）。章3から「それから 半年。今は 10月です。」で 10月の 第2水曜日に とぶ（かべの カレンダーも 10月に なる）。
  入社してすぐは 有給が 0日（法律では 6か月 働いて から）なので、4月に「いつ もらえるか・いつ 休むか・いつまでに 申請するか」を 計画し、10月に 相談と 申請を する 形に した。止まった作業の「10月の 1日だけ」より、有給の しくみ（半年）が 体で 分かる。
- **ステージ選択**: 1週目（エリア3）の 最後。開く 条件は 帰りの 電車 クリア（`after: ["kaerimichi"]`）。次の エリア4（Aoba の 仕事）は 今までどおり 日報の あとに 開く（有給は 寄り道で、ほかを 止めない。だから 後ろの `after` は 変えて いない）。印は 🌴。
- **勤怠の 画面は 作り直さず 広げた**: panel `kintai` に mode を 4つ 足した（`KintaiPanel` が 見出しを「🌴 有給休暇」に かえて `YukyuPanel` を 出す）。判子・正解の 帯・次へ の ボタンは `src/ui/hud/kintai-ui.tsx` に 出して 2つで 使う（1日目の 見た目は 同じ）。書類は 今の `PaperFormPanel`（form `yukyu`）。メモの 値を 計算で 出す 変更（下の 差分）を 入れた。

| 章  | 場面（id）                   | すること                                                                                                                                                                                                                                                                                                                      | 判定・ヒント                                                                                                                                                                     |
| --- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 有給って 何？（`s01-morau`） | 家族が 11月に 来る → ヘンディさん「有給休暇を 使って、休みましょう」→ パソコン（のこり 0日）→ **有給が もらえる 月を 選ぶ**（4月〜12月の 札。正解で 4月から 🌱 が 育って 10月が 🌴 に なる）→ 豆知識 `yukyu-kenri`                                                                                                            | 考える 確認（選ぶ）。9月 以前・11月 以後で 直す ことが ちがう。3段の ヒント（有給休暇 → 「6か月」の 札が 光る → 「4月から 指で 1つずつ 数えましょう」）                          |
| 2   | いつ 休む？（`s02-yotei`）   | かべの 大きい 画面（11月の 第2週。家族・チーム・ヘンディさん）→ **休む 日を 2日 選ぶ**（リリースの 準備・リリース・ヘンディさんの 休みは 不正解。理由が 出る）→ 会社の 決まり「2週間 前まで」→ **締め切りの 日を 自分で 書く**（10月と 11月の カレンダー。正解で「申請できる 間 10月1日 〜 締め切り」が 緑に、締め切りに ⏰） | 日付は 書く（選ばない）。1週間 前・休みの 日・遅い・早い で 直す ことが ちがう。3段の ヒント（締め切り・申請 → 休みの 1日目が 光る → 「1週間は 7日です。2週間は 何日ですか。」） |
| 3   | 先輩に 相談（`s03-sodan`）   | 半年後。パソコンの 有給が 10日 → ヘンディさんに 相談（声の 会話 `yukyu-sodan`。キーが 無い 人は いつ・何日・引きつぎ を 1文で 書く）→ 山田さん（架空）は 前の 日の 夜に 申請して リリースの 日に 休んだ → 選ぶ 問題 → 豆知識 `yukyu-sodan`                                                                                    | 声か 書いた 文の 判定（選ばない）。山田さんの 問題は 選ぶ                                                                                                                        |
| 4   | 申請と 承認（`s04-shinsei`） | 有給の 申請の 書類（1日目・最後の 日・日数・理由・引きつぎ。理由は 短い 一言で よい・30字を こえたら「短く」）→ 承認の 知らせ（🌴 10本の うち 2本が 🧳 に なり、のこり 8日）→ ヘンディさんに お礼 → メモ「有給休暇の 取り方」→ ことば チェック → 修了証                                                                       | 欄ごとに ○✕（✕には 直す こと 1つ）                                                                                                                                               |

- **事実は `docs/research/有給休暇.md`** に 出どころと 分けて 書いた（6か月・8割・10日、時季変更権、理由は 自由、2年で 時効）。「2週間 前まで」は 作り物の 会社の 決まり、と 豆知識で ことわった。法律では 年休に 会社の「承認」は 要らないが、勤怠の システムの 流れと ことばとして「承認」は 残した（豆知識 `yukyu-kenri` で 権利と 書いた）。
- **遊び心**: 月の 札で 芽が 育って ヤシの木に なる・選んだ 日に 🌴・申請できる 間が 緑の 帯に・承認で ヤシの木 2本が かばんに。**迷わない**: 次に 押す 物は 1つ（3D の 目当てに 全部 `ladder`）、パネルの 字は 見出し＋1文。
- **3D に 置いた 情報**（VR）: パソコンの 画面（のこりの 有給・もらえる 日・選んだ 休み）、かべの 画面（11月の 予定・選んだ 休み・締め切りの 赤い 帯）、かべの カレンダー（10月の 場面では 10月）。ことばの 印 `yukyu`（かべの 画面）、なぜ？ `yukyu-hikitsugi`（かべの 画面の 右）・`yukyu-riyu`（自分の 机の 横）。
- **使った 写し**: ことば `yukyu`・`shinsei`・`shonin`・`hikitsugi`・`shiyo`、豆知識 `yukyu-kenri`（文を 直した）、なぜ？ 2つ（id を `yukyu-` に した）、声の 会話（id を `yukyu-sodan` に）、有給の 申請の 書類と 判定、休む 日を 選ぶ 判定、承認の 知らせ。
- **使わなかった 写し**: 打刻の 修正（mode `hyo`・書類 `kintai-shusei`・ことば `zangyo`）。有給の ステージが 長く なり すぎる（4章で 新しい ことば 5つ）ので 入れなかった。打刻もれは 1日目の `kintai` で 見本（山田さん）として もう 学ぶ。あとで 足す ときは 下の 写しを 使う。

## 台本（`content/stages/kintai.json`。止まった作業の4章）

```json
{
  "id": "kintai",
  "title": "勤怠と 有給休暇",
  "subtitle": "朝の 打刻、打刻の 修正、休みの 相談と 申請を します。",
  "chapters": [
    { "no": 1, "title": "出勤の 打刻" },
    { "no": 2, "title": "打刻の 修正" },
    { "no": 3, "title": "休みの 相談" },
    { "no": 4, "title": "申請と 承認" }
  ],
  "words": [
    { "word": "勤怠", "en": "attendance record (work hours and days off)" },
    { "word": "打刻", "en": "clocking in / out" },
    { "word": "有給休暇", "en": "paid leave" },
    { "word": "申請", "en": "application / request" },
    { "word": "承認", "en": "approval" }
  ],
  "sections": [
    {
      "id": "s01-dakoku",
      "chapter": 1,
      "title": "出勤の 打刻",
      "scene": "office-floor",
      "spawn": "elevator",
      "words": ["kintai", "dakoku", "shukkin"],
      "beats": [
        { "t": "wear", "outfit": "suit" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "10月の 朝 8時54分。会社に 着きました。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "入社して、もう 半年ですね。"
        },
        {
          "t": "objective",
          "text": "自分の 席で 勤怠の 画面を 開こう",
          "target": "my-desk",
          "arrow": true,
          "hints": ["右の 島の、パソコンが 光って いる 席を クリックしましょう。"]
        },
        { "t": "wait", "event": "click:my-desk" },
        { "t": "clear-objective" },
        { "t": "focus", "target": "my-desk" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "仕事の 前に、勤怠の 画面で 打刻します。"
        },
        { "t": "panel", "id": "kintai", "mode": "dakoku" },
        { "t": "unfocus" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "cheer",
          "text": "出勤の 時間が 入りました！"
        },
        { "t": "tip", "id": "kintai-dakoku" }
      ]
    },
    {
      "id": "s02-shusei",
      "chapter": 2,
      "title": "打刻の 修正",
      "scene": "office-floor",
      "spawn": "elevator",
      "words": ["zangyo", "taikin", "shinsei"],
      "beats": [
        { "t": "wear", "outfit": "suit" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "今月の 勤怠の 表も 見て みましょう。"
        },
        { "t": "panel", "id": "kintai", "mode": "hyo" },
        { "t": "say", "who": "me", "text": "あ、昨日の 退勤を 押して いません。" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "listen",
          "text": "だいじょうぶ。だれでも ある ことです。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "その 日の うちに、修正を 申請します。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "時間は、日報と ゲートの 記録で 考えます。"
        },
        { "t": "panel", "id": "form", "mode": "kintai-shusei" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "cheer",
          "text": "申請しました。表の 赤い しるしが 消えます。"
        },
        {
          "t": "choice",
          "prompt": "打刻を 忘れた とき、どう しますか。",
          "options": [
            {
              "text": "何も しません。",
              "then": [
                {
                  "t": "verdict",
                  "ok": false,
                  "text": "不正解です。給料の 計算が できません。申請しましょう。"
                }
              ]
            },
            {
              "text": "月の 終わりに まとめて 直します。",
              "then": [
                {
                  "t": "verdict",
                  "ok": false,
                  "text": "不正解です。時間を 忘れます。すぐ 直しましょう。"
                }
              ]
            },
            {
              "text": "気づいたら すぐ、修正の 申請を 出します。",
              "correct": true,
              "then": [
                {
                  "t": "verdict",
                  "ok": true,
                  "text": "正解です。早く 直せば、時間も 正しく 書けます。"
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "s03-sodan",
      "chapter": 3,
      "title": "休みの 相談",
      "scene": "office-floor",
      "spawn": "elevator",
      "words": ["yukyu", "hikitsugi", "sodan"],
      "beats": [
        { "t": "wear", "outfit": "suit" },
        { "t": "say", "who": "me", "text": "来月、家族が 日本に 来ます！" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "cheer",
          "text": "いいですね！ 有給休暇を 取りましょう。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "まず、チームの 予定を 見ます。"
        },
        {
          "t": "objective",
          "text": "かべの 画面で チームの 予定を 見よう",
          "target": "cal-screen",
          "arrow": true,
          "hints": ["おくの かべの 大きい 画面を クリックしましょう。"]
        },
        { "t": "wait", "event": "click:cal-screen" },
        { "t": "clear-objective" },
        { "t": "focus", "target": "cal-screen" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "家族は 月曜日から 金曜日まで います。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "listen",
          "text": "どの 2日なら、チームが 困りませんか。"
        },
        { "t": "panel", "id": "kintai", "mode": "yotei" },
        { "t": "unfocus" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "申請の 前に、ヘンディさんに 相談します。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "いつ・何日・仕事を どう するか、です。"
        },
        {
          "t": "objective",
          "text": "ヘンディさんに 相談しよう",
          "target": "hendy",
          "arrow": true,
          "hints": ["左の 島の、ヘンディさんを クリックしましょう。"]
        },
        { "t": "wait", "event": "click:hendy" },
        { "t": "clear-objective" },
        { "t": "focus", "target": "hendy" },
        { "t": "say", "who": "me", "text": "ヘンディさん、少し いいですか。" },
        { "t": "panel", "id": "talk", "mode": "kintai-sodan" },
        { "t": "say", "who": "hendy", "text": "先に 言って くれて、助かります。" },
        { "t": "say", "who": "hendy", "text": "テストの チケットは、私が 見ますね。" },
        { "t": "unfocus" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "listen",
          "text": "山田さんの 話も 聞いて ください。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "山田さんは、相談しないで 休みました。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "申請は、休む 前の 日の 夜でした。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "その 日は、リリースの 日でした。"
        },
        {
          "t": "choice",
          "prompt": "山田さんの 休みで、だれが 困りましたか。",
          "options": [
            {
              "text": "だれも 困りません。",
              "then": [
                {
                  "t": "verdict",
                  "ok": false,
                  "text": "不正解です。リリースの 日でした。チームを 考えましょう。"
                }
              ]
            },
            {
              "text": "山田さんの 家族",
              "then": [
                {
                  "t": "verdict",
                  "ok": false,
                  "text": "不正解です。会社の 中を 考えましょう。"
                }
              ]
            },
            {
              "text": "チームの みんな",
              "correct": true,
              "then": [
                {
                  "t": "verdict",
                  "ok": true,
                  "text": "正解です。先に 相談すれば、みんなが 準備できます。"
                }
              ]
            }
          ]
        },
        { "t": "tip", "id": "yukyu-kenri" }
      ]
    },
    {
      "id": "s04-shinsei",
      "chapter": 4,
      "title": "申請と 承認",
      "scene": "office-floor",
      "spawn": "elevator",
      "words": ["shiyo", "shonin", "yukyu"],
      "beats": [
        { "t": "wear", "outfit": "suit" },
        {
          "t": "objective",
          "text": "自分の 席で 有給休暇を 申請しよう",
          "target": "my-desk",
          "arrow": true,
          "hints": ["右の 島の、パソコンが 光って いる 席を クリックしましょう。"]
        },
        { "t": "wait", "event": "click:my-desk" },
        { "t": "clear-objective" },
        { "t": "focus", "target": "my-desk" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "日付・日数・理由・引きつぎを 書きます。"
        },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "guide",
          "text": "理由は「私用のため」で いいです。"
        },
        { "t": "panel", "id": "form", "mode": "yukyu" },
        { "t": "unfocus" },
        { "t": "pause", "ms": 600 },
        { "t": "sfx", "id": "ok" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "cheer",
          "text": "あ、知らせが 来ました！"
        },
        { "t": "panel", "id": "kintai", "mode": "shonin" },
        {
          "t": "objective",
          "text": "ヘンディさんに お礼を 言おう",
          "target": "hendy",
          "arrow": true,
          "hints": ["左の 島の、ヘンディさんを クリックしましょう。"]
        },
        { "t": "wait", "event": "click:hendy" },
        { "t": "clear-objective" },
        { "t": "focus", "target": "hendy" },
        { "t": "say", "who": "me", "text": "承認されました。ありがとう ございます。" },
        { "t": "say", "who": "hendy", "text": "よかったですね。" },
        { "t": "say", "who": "hendy", "text": "ご家族と、大阪を 楽しんで ください！" },
        { "t": "unfocus" },
        {
          "t": "memo-add",
          "id": "kintai",
          "title": "勤怠と 有給休暇",
          "text": "朝 出勤・帰る 前に 退勤を 押す → 忘れたら、すぐ 修正の 申請（日付・時間・理由）→ 休みは チームの 予定を 見て、先に 先輩に 相談（いつ・何日・仕事）→ 申請（理由は「私用のため」・引きつぎ）→ 承認"
        },
        { "t": "word-check" },
        {
          "t": "say",
          "who": "nexmax",
          "pose": "cheer",
          "text": "「勤怠と 有給休暇」 クリアです！"
        },
        { "t": "end" },
        { "t": "panel", "id": "certificate" }
      ]
    }
  ]
}
```

## データ（`content/kintai.json`。止まった作業のもの）

```json
{
  "$comment": "勤怠と 有給休暇（仕事の ステージ kintai。docs/design/09_チケットと朝礼.md §14）。会社と 勤怠の 画面は 作り物（実在の 製品では ない）。日付は 年で 曜日が かわるので データに 書かず、src/lib/kintai.ts で ゲームの 中の 年から 計算する（今日 = 10月の 第2水曜日。休みの 週 = 11月の 第2週）。past は 今日より 前の 出勤の 日（新しい 日が 後ろ）。いちばん 後ろ（昨日）の out が 空 = 打刻もれ。",
  "system": "Kintai Cloud",
  "teiji": { "start": "09:00", "end": "17:30", "rest": "1:00" },
  "past": [
    { "in": "08:49", "out": "17:33" },
    { "in": "08:52", "out": "17:40" },
    { "in": "08:47", "out": "17:35" },
    { "in": "08:55", "out": "17:31" },
    { "in": "08:51", "out": "18:00" },
    { "in": "08:50", "out": "17:38" },
    { "in": "08:46", "out": "19:30" },
    { "in": "08:53", "out": "17:34" },
    { "in": "08:55", "out": "" }
  ],
  "todayIn": "08:54",
  "evidence": { "nippo": "17:41", "gate": "17:52" },
  "dakoku": {
    "ask": "出勤の ボタンを 押しましょう。",
    "done": "出勤 8:54。今日の 仕事が 始まります。"
  },
  "hyo": {
    "ask": "今月の 勤怠の 表を 読みましょう。",
    "questions": [
      {
        "ask": "残業が いちばん 長い 日は、何時間ですか。",
        "options": [{ "text": "30分" }, { "text": "2時間", "correct": true }, { "text": "8時間" }],
        "ok": "正解です。19:30まで 仕事を しました。",
        "ng": "不正解です。「残業」の 列を 見ましょう。"
      },
      {
        "ask": "赤い「打刻もれ」は どこですか。",
        "options": [
          { "text": "昨日の 出勤" },
          { "text": "昨日の 退勤", "correct": true },
          { "text": "今日の 出勤" }
        ],
        "ok": "正解です。昨日、退勤を 押して いません。",
        "ng": "不正解です。赤い しるしの 列を 見ましょう。"
      }
    ]
  },
  "yotei": {
    "title": "11月の 予定（チーム）",
    "ask": "休みを 2日 選びましょう。",
    "need": 2,
    "rows": [
      {
        "id": "family",
        "name": "家族",
        "color": "#d9772b",
        "busy": [
          { "day": 1, "what": "大阪に 来る" },
          { "day": 2, "what": "大阪" },
          { "day": 3, "what": "大阪" },
          { "day": 4, "what": "京都" },
          { "day": 5, "what": "京都" }
        ]
      },
      {
        "id": "team",
        "name": "チーム",
        "color": "#2f6fb0",
        "busy": [
          { "day": 2, "what": "リリースの 準備", "why": "チームの みんなが 要ります。" },
          { "day": 3, "what": "リリース", "why": "チームの みんなが 要ります。" }
        ]
      },
      {
        "id": "hendy",
        "name": "ヘンディさん",
        "color": "#7a52b3",
        "busy": [{ "day": 1, "what": "有給休暇", "why": "仕事を 引きつぐ 人が いません。" }]
      }
    ],
    "ok": "正解です。チームの 予定と 重なりません。",
    "done": "休みが 決まりました！ 木曜日と 金曜日です。"
  },
  "shonin": {
    "title": "お知らせ",
    "body": "有給休暇の 申請が 承認されました。",
    "by": "承認した 人: 部長"
  }
}
```

## 計算と書類（`src/lib/kintai.ts`。止まった作業のもの）

```ts
/**
 * 勤怠と 有給休暇（仕事の ステージ kintai。docs/design/09_チケットと朝礼.md §14）。計算だけ（画面に よらない）。
 * - 日付: 曜日は 年で かわるので、データに 書かず ゲームの 中の 年から 出す。
 *   今日 = 10月の 第2水曜日（昨日は 火曜日。第2月曜日は スポーツの日で 休み）。休む 週 = 11月の 第2週（月〜金。祝日が 入らない）。
 * - 今月の 勤怠の 表（content/kintai.json の past を 今日より 前の 出勤の 日に 後ろから 当てる。昨日の 退勤が 空 = 打刻もれ）。
 * - 打刻の 修正の 申請と、有給休暇の 申請の 欄の 判定（src/ui/hud/PaperFormPanel.tsx で 出す。✕の 欄には 直す こと 1つ）。
 * - チームの 予定で 休む 日を 選ぶ 判定（リリースの 日・引きつぐ 人が 休みの 日は 不正解）。
 */
import { create } from "zustand";
import kintaiJson from "@content/kintai.json";
import type { KintaiData } from "@/content/schema";
import { weekChar } from "@/lib/nittei";
import { norm, type FieldResult, type FormSpec } from "@/lib/paper-form";
import { gameDate } from "@/lib/season";
import { t } from "@/lib/t";

export const KINTAI = kintaiJson as KintaiData;

/** ゲームの 中の 年（4月1日の 入社式の 年。10月は その 年の 秋）。 */
export const kintaiYear = () => gameDate().getFullYear();

/** その 月の 第 n の 〇曜日（weekday は 日曜日=0）。 */
export function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  const first = new Date(year, month - 1, 1).getDay();
  return new Date(year, month - 1, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** 今日（10月の 第2水曜日）。 */
export const kintaiToday = (year: number) => nthWeekday(year, 10, 3, 2);
/** 昨日（火曜日。打刻もれの 日）。 */
export function kintaiYesterday(year: number): Date {
  const d = kintaiToday(year);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
}
/** スポーツの日（10月の 第2月曜日）。 */
export const sportsDay = (year: number) => nthWeekday(year, 10, 1, 2);

/** 休む 週の 日（11月の 第2週。day は 月曜日=1 〜 金曜日=5）。 */
export function yoteiDate(year: number, day: number): Date {
  const mon = nthWeekday(year, 11, 1, 2);
  return new Date(year, 10, mon.getDate() + day - 1);
}

/** 「10月12日」。 */
export const md = (d: Date) => t("nittei.md", { m: d.getMonth() + 1, d: d.getDate() });
/** 「10月12日（火）」。 */
export const mdw = (d: Date) => `${md(d)}${t("nittei.wParen", { w: weekChar(d) })}`;
/** 壁の カレンダーに 出す 今日（MM-DD）。 */
export function kintaiDayKey(year: number): string {
  const d = kintaiToday(year);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ── 時刻 ──

/** 「17:45」「１７：４５」「17時45分」「17時」→ 分（0時から）。読めない ときは null。 */
export function parseTime(raw: string): number | null {
  const s = norm(raw).replace(/：/g, ":");
  const m = /^(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分?|半)?)$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min =
    m[2] !== undefined ? Number(m[2]) : m[3] !== undefined ? Number(m[3]) : /半$/.test(s) ? 30 : 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}
export const toMin = (hhmm: string) => parseTime(hhmm) ?? 0;
/** 分 → 「2:00」。 */
export const fmtDur = (min: number) =>
  `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

/** 残業（定時より あとの 分）。打刻もれは 0。 */
export function overtime(out: string): number {
  if (!out) return 0;
  return Math.max(0, toMin(out) - toMin(KINTAI.teiji.end));
}

// ── 今月の 勤怠の 表 ──

export type KintaiRowKind = "work" | "off" | "holiday" | "today";
export interface KintaiRow {
  date: Date;
  kind: KintaiRowKind;
  in: string;
  out: string;
  /** 打刻もれ（退勤が 空の 出勤の 日）。 */
  missing: boolean;
  overtime: number;
}

/**
 * 10月1日から 今日までの 行。土日は off、スポーツの日は holiday。
 * stamped が true なら 今日の 出勤が 入る。fixedOut が あれば 昨日の 退勤に 入れる（修正の 申請の あと）。
 */
export function monthRows(year: number, stamped: boolean, fixedOut = ""): KintaiRow[] {
  const today = kintaiToday(year);
  const holiday = sportsDay(year).getDate();
  const days: { date: Date; kind: KintaiRowKind }[] = [];
  for (let n = 1; n <= today.getDate(); n += 1) {
    const date = new Date(year, 9, n);
    const w = date.getDay();
    const kind: KintaiRowKind =
      n === today.getDate()
        ? "today"
        : w === 0 || w === 6
          ? "off"
          : n === holiday
            ? "holiday"
            : "work";
    days.push({ date, kind });
  }
  const work = days.filter((d) => d.kind === "work");
  const past = KINTAI.past.slice(-work.length);
  let wi = 0;
  return days.map((d) => {
    if (d.kind === "work") {
      const p = past[wi - (work.length - past.length)] ?? { in: "", out: "" };
      wi += 1;
      const isYesterday = wi === work.length;
      const out = isYesterday && !p.out ? fixedOut : p.out;
      return {
        ...d,
        in: p.in,
        out,
        missing: Boolean(p.in) && !out,
        overtime: overtime(out),
      };
    }
    if (d.kind === "today")
      return { ...d, in: stamped ? KINTAI.todayIn : "", out: "", missing: false, overtime: 0 };
    return { ...d, in: "", out: "", missing: false, overtime: 0 };
  });
}

// ── 休む 日を 選ぶ ──

/** その 日を 選べるか。選べない ときは 予定の 名前と 理由。 */
export function yoteiPick(day: number): { ok: true } | { ok: false; what: string; why: string } {
  for (const row of KINTAI.yotei.rows) {
    const b = row.busy.find((x) => x.day === day && x.why);
    if (b) return { ok: false, what: b.what, why: b.why ?? "" };
  }
  return { ok: true };
}
/** 選べる 日（正解の 日。木曜日と 金曜日）。 */
export const yoteiFreeDays = () => [1, 2, 3, 4, 5].filter((d) => yoteiPick(d).ok);

/** 選んだ 日と、勤怠の 画面の 出勤・修正の 状態（3D の 画面にも 出す）。 */
export const useKintai = create<{
  stamped: boolean;
  fixedOut: string;
  picked: number[];
  approved: boolean;
}>(() => ({ stamped: false, fixedOut: "", picked: [], approved: false }));

// ── 申請の 欄の 判定 ──

const OK: FieldResult = { ok: true };
const ng = (fix: Parameters<typeof t>[0]): FieldResult => ({ ok: false, fix });

/** 「10月12日」「10/12」「10月12日（火）」→ 月と 日。 */
export function parseMD(raw: string): { m: number; d: number } | null {
  const s = norm(raw).replace(/[（(][^）)]*[）)]$/, "");
  const m = /^(\d{1,2})(?:月|\/)(\d{1,2})日?$/.exec(s);
  if (!m) return null;
  return { m: Number(m[1]), d: Number(m[2]) };
}
const sameMD = (p: { m: number; d: number } | null, d: Date) =>
  Boolean(p && p.m === d.getMonth() + 1 && p.d === d.getDate());

/** です・ます で 終わる 文か（。は 無くても よい）。 */
const polite = (s: string) => /(です|ます|ました|ません|ください|します)[。.！!]?$/.test(norm(s));

export function checkFixDate(text: string, year = kintaiYear()): FieldResult {
  if (!norm(text)) return ng("kintai.e.dateEmpty");
  const p = parseMD(text);
  if (!p) return ng("kintai.e.dateForm");
  if (!sameMD(p, kintaiYesterday(year))) return ng("kintai.e.dateRed");
  return OK;
}

/** 退勤の 時刻: 日報を 送った 時刻より 後、ビルの ゲートを 出た 時刻より 前。 */
export function checkFixTime(text: string): FieldResult {
  if (!norm(text)) return ng("kintai.e.timeEmpty");
  const v = parseTime(text);
  if (v === null) return ng("kintai.e.timeForm");
  if (v < toMin(KINTAI.evidence.nippo)) return ng("kintai.e.timeEarly");
  if (v > toMin(KINTAI.evidence.gate)) return ng("kintai.e.timeLate");
  return OK;
}

/** 理由: 何が あったか（押し忘れ）を 1文で、です・ます で。 */
export function checkFixReason(text: string): FieldResult {
  const s = norm(text);
  if (s.length < 4) return ng("kintai.e.reasonEmpty");
  if (!/(忘|わす|押しませ|おしませ|押して(い)?ませ)/.test(s)) return ng("kintai.e.reasonWhat");
  if (!polite(s)) return ng("kintai.e.polite");
  return OK;
}

export function checkLeaveStart(text: string, year = kintaiYear()): FieldResult {
  if (!norm(text)) return ng("kintai.e.dateEmpty");
  const p = parseMD(text);
  if (!p) return ng("kintai.e.dateForm");
  const [first] = yoteiFreeDays();
  if (!sameMD(p, yoteiDate(year, first ?? 4))) return ng("kintai.e.startWrong");
  return OK;
}

export function checkLeaveEnd(text: string, year = kintaiYear()): FieldResult {
  if (!norm(text)) return ng("kintai.e.dateEmpty");
  const p = parseMD(text);
  if (!p) return ng("kintai.e.dateForm");
  const free = yoteiFreeDays();
  if (!sameMD(p, yoteiDate(year, free[free.length - 1] ?? 5))) return ng("kintai.e.endWrong");
  return OK;
}

export function checkLeaveDays(text: string): FieldResult {
  const s = norm(text).replace(/^二|^ふつか/, "2");
  const m = /^(\d+)(日|日間)?$/.exec(s);
  if (!m) return ng("kintai.e.daysForm");
  if (Number(m[1]) !== KINTAI.yotei.need) return ng("kintai.e.daysWrong");
  return OK;
}

/** 理由: 書いて あれば よい（「私用のため」で よい。くわしく 書かなくて よい）。 */
export function checkLeaveReason(text: string): FieldResult {
  if (norm(text).length < 2) return ng("kintai.e.leaveReason");
  return OK;
}

/** 引きつぎ: だれに・何を を 1文で、です・ます で。 */
export function checkHandover(text: string): FieldResult {
  const s = norm(text);
  if (s.length < 4) return ng("kintai.e.handEmpty");
  if (!/(引きつ|引き継|引継|ひきつ|お願い|おねがい|たのみ|頼み)/.test(s))
    return ng("kintai.e.handWhat");
  if (!/(ヘンディ|さん|チーム|#\d|チケット|テスト|メモ|みんな)/.test(s))
    return ng("kintai.e.handWho");
  if (!polite(s)) return ng("kintai.e.polite");
  return OK;
}

/** 打刻の 修正の 申請（台本の panel "form" mode "kintai-shusei"）。 */
export const KINTAI_FIX_FORM: FormSpec = {
  title: "kintai.fix.title",
  office: "kintai.system",
  help: "kintai.fix.help",
  color: "#1d3557",
  icon: "🕘",
  memoTitle: "kintai.fix.memoTitle",
  memo: [
    { key: "kintai.fix.mDay", value: () => mdw(kintaiYesterday(kintaiYear())) },
    { key: "kintai.fix.mIn", value: () => KINTAI.past[KINTAI.past.length - 1]?.in ?? "" },
    { key: "kintai.fix.mNippo", value: () => KINTAI.evidence.nippo },
    { key: "kintai.fix.mGate", value: () => KINTAI.evidence.gate },
  ],
  memoStack: true,
  memoNote: "kintai.fix.memoNote",
  fields: [
    {
      id: "date",
      label: "kintai.fix.date",
      hint: "kintai.fix.dateHint",
      check: (s) => checkFixDate(s),
    },
    { id: "time", label: "kintai.fix.time", hint: "kintai.fix.timeHint", check: checkFixTime },
    {
      id: "reason",
      label: "kintai.fix.reason",
      hint: "kintai.fix.reasonHint",
      check: checkFixReason,
    },
  ],
  ok: "kintai.fix.ok",
  go: "kintai.fix.go",
  submit: "kintai.fix.submit",
  onPass: (texts) => {
    const v = parseTime(texts.time ?? "");
    if (v !== null) useKintai.setState({ fixedOut: fmtTime(v) });
  },
};

/** 有給休暇の 申請（台本の panel "form" mode "yukyu"）。 */
export const KINTAI_LEAVE_FORM: FormSpec = {
  title: "kintai.leave.title",
  office: "kintai.system",
  help: "kintai.leave.help",
  color: "#2f6f5e",
  icon: "🌴",
  memoTitle: "kintai.leave.memoTitle",
  memo: [
    { key: "kintai.leave.mDays", value: () => leaveDaysText(kintaiYear()) },
    { key: "kintai.leave.mLeft", value: "kintai.leave.mLeftV" },
    { key: "kintai.leave.mTalk", value: "kintai.leave.mTalkV" },
  ],
  memoStack: true,
  memoNote: "kintai.leave.memoNote",
  fields: [
    {
      id: "start",
      label: "kintai.leave.start",
      hint: "kintai.leave.dateHint",
      check: (s) => checkLeaveStart(s),
    },
    {
      id: "end",
      label: "kintai.leave.end",
      hint: "kintai.leave.dateHint",
      check: (s) => checkLeaveEnd(s),
    },
    {
      id: "days",
      label: "kintai.leave.days",
      hint: "kintai.leave.daysHint",
      check: checkLeaveDays,
    },
    {
      id: "reason",
      label: "kintai.leave.reason",
      hint: "kintai.leave.reasonHint",
      check: checkLeaveReason,
    },
    {
      id: "handover",
      label: "kintai.leave.handover",
      hint: "kintai.leave.handHint",
      check: checkHandover,
    },
  ],
  ok: "kintai.leave.ok",
  go: "kintai.leave.go",
  submit: "kintai.leave.submit",
};

/** 「11月11日（木）・11月12日（金）」（選んだ 日）。 */
export function leaveDaysText(year: number): string {
  return yoteiFreeDays()
    .map((d) => mdw(yoteiDate(year, d)))
    .join(t("nittei.bullet"));
}

/** 分 → 「17:45」。 */
export const fmtTime = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
```

## 形・チェック・書類の登録（止まった作業の差分）

```diff
@@ -149,6 +149,8 @@
   "redeliver",
   /** 郵便を 受け取る サイン（指で 書く。§5-7）。 */
   "sign",
+  /** 勤怠の 画面（mode: dakoku = 出勤を 押す・hyo = 今月の 表を 読む・yotei = 休む 日を 選ぶ・shonin = 承認の 知らせ。docs/design/09 §14）。 */
+  "kintai",
 ]);
 export type PanelId = z.infer<typeof panelId>;

@@ -982,6 +984,64 @@
   tasks: z.array(nitteiTask).min(1),
 });

+// ── 勤怠と 有給休暇（content/kintai.json。docs/design/09_チケットと朝礼.md §14） ──
+
+/** 時刻（「08:54」）。空は 打刻もれ。 */
+const kintaiTime = z.string().regex(/^(\d{2}:\d{2})?$/);
+export const kintaiFile = z.object({
+  $comment: z.string().optional(),
+  /** 勤怠の 画面の 名前（作り物。実在の 製品の 名前は 使わない）。 */
+  system: z.string().regex(/^[\x20-\x7e]+$/),
+  teiji: z.object({ start: hhmm, end: hhmm, rest: z.string().regex(/^\d:\d{2}$/) }),
+  /** 今日より 前の 出勤の 日（新しい 日が 後ろ）。いちばん 後ろ（昨日）の out が 空 = 打刻もれ。 */
+  past: z.array(z.object({ in: hhmm, out: kintaiTime })).min(4),
+  todayIn: hhmm,
+  /** 昨日の 退勤の 時刻を 考える ための 記録（日報を 送った 時刻・ビルの ゲートを 出た 時刻）。 */
+  evidence: z.object({ nippo: hhmm, gate: hhmm }),
+  dakoku: z.object({ ask: learnerText, done: learnerText }),
+  hyo: z.object({
+    ask: learnerText,
+    questions: z
+      .array(
+        z.object({
+          ask: learnerText,
+          options: z
+            .array(z.object({ text: learnerText, correct: z.boolean().optional() }))
+            .min(2),
+          ok: learnerText,
+          ng: learnerText,
+        }),
+      )
+      .min(1),
+  }),
+  /** 来月の チームの 予定（第2週の 月〜金。day は 月曜日=1）。why が ある 予定の 日は 休めない。 */
+  yotei: z.object({
+    title: learnerText,
+    ask: learnerText,
+    need: z.number().int().min(1).max(5),
+    rows: z
+      .array(
+        z.object({
+          id: z.string().min(1),
+          name: learnerText,
+          color: z.string().regex(/^#[0-9a-f]{6}$/),
+          busy: z.array(
+            z.object({
+              day: z.number().int().min(1).max(5),
+              what: learnerText,
+              why: learnerText.optional(),
+            }),
+          ),
+        }),
+      )
+      .min(2),
+    ok: learnerText,
+    done: learnerText,
+  }),
+  shonin: z.object({ title: learnerText, body: learnerText, by: learnerText }),
+});
+export type KintaiData = z.infer<typeof kintaiFile>;
+
 // ── チャットで 先輩に 質問する（content/shitsumon.json。docs/design/09_チケットと朝礼.md §12） ──

 /** ターミナルの 行（英語の まま）。頭が「!」は エラーの 行、「+」は うまく いった 行（印を 付けて 出す）。 */
@@ -51,6 +51,7 @@
   libraryIndexFile,
   libraryMangaFile,
   nitteiFile,
+  kintaiFile,
   type Beat,
 } from "../src/content/schema";
 import { buildFuriganaIndex, uncoveredKanji, type FuriganaEntry } from "../src/lib/text/furigana";
@@ -415,6 +416,32 @@
   }
   collect(readJson(path), path, undefined, NITTEI_SKIP);
 }
+// ── 勤怠と 有給休暇（content/kintai.json。docs/design/09_チケットと朝礼.md §14） ──
+// 時刻・色・id・system（作り物の 画面の 名前。英字）は 学生が 読む 日本語では ない。
+{
+  const path = "content/kintai.json";
+  const data = check(path, kintaiFile);
+  if (data) {
+    parsed.set(path, data);
+    // 休める 日が need と 同じ 数 ない と、申請の 日が 決まらない
+    const free = [1, 2, 3, 4, 5].filter(
+      (d) => !data.yotei.rows.some((r) => r.busy.some((b) => b.day === d && b.why)),
+    );
+    if (free.length !== data.yotei.need)
+      errors.push(`${path}: 休める 日が ${free.length}日（${data.yotei.need}日 要る）`);
+    if (data.past.at(-1)?.out !== "")
+      errors.push(`${path}: 昨日（past の いちばん 後ろ）の 退勤が 空で ない（打刻もれが 無い）`);
+    for (const q of data.hyo.questions)
+      if (q.options.filter((o) => o.correct).length !== 1)
+        errors.push(`${path}: 問い「${q.ask}」の 正解が 1つで ない`);
+  }
+  collect(
+    readJson(path),
+    path,
+    undefined,
+    new Set(["$comment", "system", "teiji", "past", "todayIn", "evidence", "id", "color"]),
+  );
+}
 // メールの 予定の 表（calendar）が ある こと
 for (const m of (parsed.get("content/mails.json") as z.infer<typeof mailsFile> | undefined)
   ?.mails ?? [])
@@ -1,5 +1,6 @@
 import { MONSHIN_FORM, SHINSATSU_FORM } from "@/lib/byoin-form";
 import { KOZA_FORM } from "@/lib/ginko-form";
+import { KINTAI_FIX_FORM, KINTAI_LEAVE_FORM } from "@/lib/kintai";
 import type { FormSpec } from "@/lib/paper-form";
 import { TENNYU_FORM } from "@/lib/yakusho-form";

@@ -9,6 +10,8 @@
   koza: KOZA_FORM,
   monshin: MONSHIN_FORM,
   shinsatsu: SHINSATSU_FORM,
+  "kintai-shusei": KINTAI_FIX_FORM,
+  yukyu: KINTAI_LEAVE_FORM,
 };

 export function formOf(mode: string | undefined): FormSpec {
```

## ことば・豆知識・なぜ？・声の会話・画面の言葉・読み方（止まった作業の差分）

```diff
@@ -5798,6 +5798,153 @@
       "kind": "life",
       "jlpt": "N2",
       "example": "夜の 時間帯を 選びます。"
+    },
+    {
+      "id": "kintai",
+      "word": "勤怠",
+      "icon": "🗓️",
+      "easy": "会社に 来た 時間と 帰った 時間の 記録です。",
+      "en": "attendance record (work hours and days off)",
+      "kind": "work",
+      "jlpt": "N1",
+      "used": {
+        "text": "まず、勤怠の 画面で 出勤を 押します。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "毎朝、勤怠の 画面を 開きます。"
+    },
+    {
+      "id": "dakoku",
+      "word": "打刻",
+      "icon": "⏱️",
+      "easy": "来た 時間や 帰る 時間を 記録する ことです。",
+      "en": "clocking in / out (recording the time)",
+      "kind": "work",
+      "jlpt": "N1",
+      "used": {
+        "text": "打刻は 給料の 計算に 使います。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "会社に 着いたら、すぐ 打刻します。"
+    },
+    {
+      "id": "shukkin",
+      "word": "出勤",
+      "icon": "🏢",
+      "easy": "仕事を しに 会社へ 行く ことです。",
+      "en": "going to work / clock in",
+      "kind": "work",
+      "jlpt": "N3",
+      "used": {
+        "text": "出勤の ボタンを 押しましょう。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "明日は 8時50分に 出勤します。"
+    },
+    {
+      "id": "taikin",
+      "word": "退勤",
+      "icon": "🚪",
+      "easy": "仕事が 終わって 会社を 出る ことです。",
+      "en": "leaving work / clock out",
+      "kind": "work",
+      "jlpt": "N1",
+      "used": {
+        "text": "昨日の 退勤が ありません。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "帰る 前に、退勤の ボタンを 押します。"
+    },
+    {
+      "id": "zangyo",
+      "word": "残業",
+      "icon": "🌙",
+      "easy": "決まった 時間の あとも 仕事を する ことです。",
+      "en": "overtime work",
+      "kind": "work",
+      "jlpt": "N3",
+      "used": {
+        "text": "残業が いちばん 長い 日は、何時間ですか。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "リリースの 日は、2時間 残業しました。"
+    },
+    {
+      "id": "yukyu",
+      "word": "有給休暇",
+      "forms": [
+        "有給"
+      ],
+      "icon": "🌴",
+      "easy": "休んでも 給料が 出る 休みです。",
+      "en": "paid leave / paid holiday",
+      "kind": "work",
+      "jlpt": "N2",
+      "used": {
+        "text": "来月、有給休暇を 取りたいです。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "夏に 有給休暇を 取って、国に 帰ります。"
+    },
+    {
+      "id": "shinsei",
+      "word": "申請",
+      "icon": "📨",
+      "easy": "「〜したいです」と 書いて 出す ことです。",
+      "en": "application / request (formal)",
+      "kind": "work",
+      "jlpt": "N2",
+      "used": {
+        "text": "打刻の 修正を 申請します。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "休みの 申請は、1週間 前までに 出します。"
+    },
+    {
+      "id": "shonin",
+      "word": "承認",
+      "icon": "✅",
+      "easy": "上の 人が「いいです」と 決める ことです。",
+      "en": "approval",
+      "kind": "work",
+      "jlpt": "N1",
+      "used": {
+        "text": "有給休暇の 申請が 承認されました。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "部長が 申請を 承認しました。"
+    },
+    {
+      "id": "hikitsugi",
+      "word": "引きつぎ",
+      "forms": [
+        "引きつぐ",
+        "引きつぎます"
+      ],
+      "icon": "🤝",
+      "easy": "自分の 仕事を、ほかの 人に わたす ことです。",
+      "en": "handover (passing your work to a coworker)",
+      "kind": "work",
+      "jlpt": "N2",
+      "used": {
+        "text": "休む 前の 日に、引きつぎを します。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "テストの 仕事を 田中さんに 引きつぎます。"
+    },
+    {
+      "id": "shiyo",
+      "word": "私用",
+      "icon": "👜",
+      "easy": "自分の 用事です。会社の 仕事では ありません。",
+      "en": "personal business / private matter",
+      "kind": "work",
+      "jlpt": "N1",
+      "used": {
+        "text": "理由は「私用のため」で いいです。",
+        "where": "勤怠と 有給休暇"
+      },
+      "example": "私用で、午後から 休みます。"
     }
   ]
 }
@@ -882,6 +882,24 @@
       "en": "Some mail, such as some credit cards, comes as 'honnin-gentei uketori' (restricted delivery). Only the person whose name is on it can receive it, and you must show an official ID such as your residence card (zairyu card). The name and address on the ID must match.",
       "image": "/img/nexmax/guide.webp",
       "pose": "guide"
+    },
+    {
+      "id": "kintai-dakoku",
+      "title": "打刻",
+      "text": "打刻した 時間で、給料を 計算します。",
+      "more": "残業の お金も、打刻の 時間から 出します。",
+      "en": "In Japanese companies you record the time you start and finish work (dakoku) in an attendance system every day. The company uses these records to calculate your pay, including overtime pay, so the times must be correct. If you forget, you send a correction request (dakoku shusei shinsei). (The system in this app is fictional.)",
+      "image": "/img/nexmax/guide.webp",
+      "pose": "guide"
+    },
+    {
+      "id": "yukyu-kenri",
+      "title": "有給休暇は 働く 人の 権利",
+      "text": "6か月 働くと、ふつう 10日の 有給休暇が もらえます。",
+      "more": "いつ 休むかは、自分で 決めて 申し出ます。",
+      "en": "Under Japan's Labor Standards Act, a worker who has worked continuously for 6 months and came to work on at least 80% of the working days gets 10 days of paid annual leave (for full-time workers). It is a legal right, not a favor. You tell the company the days you want; only when your leave would seriously disrupt the business can the company ask you to move it to other days. Consulting your team early is good manners, not a legal requirement.",
+      "image": "/img/nexmax/guide.webp",
+      "pose": "guide"
     }
   ]
 }
@@ -459,6 +459,33 @@
       "en": "Japan has fewer delivery drivers than before, and every redelivery means extra work, fuel and CO2. In a 2025 government survey, about 8% of parcels had to be delivered again. Choosing a time slot when you are surely at home helps the carrier deliver on the first try.",
       "image": "/img/nexmax/guide.webp",
       "pose": "guide"
+    },
+    {
+      "id": "kintai-shiyo",
+      "title": "なぜ 理由は「私用のため」で いいですか？",
+      "text": "休む 理由を 言わなくても、休めるからです。",
+      "more": "どう 使うかは、自分で 決めて いいです。",
+      "en": "In Japan, when you take paid annual leave you only need to say which days you will take. The purpose of the leave is not asked, so many people simply write 「私用のため」 (for personal reasons) on the form. You may tell your team more if you want to, but you do not have to.",
+      "image": "/img/nexmax/guide.webp",
+      "pose": "guide"
+    },
+    {
+      "id": "kintai-hikitsugi",
+      "title": "なぜ 休む 前に 引きつぎを しますか？",
+      "text": "休んで いる 間も、チームの 仕事が 止まらない ためです。",
+      "more": "だれが 何を するか、メモに 書いて わたします。",
+      "en": "Before a day off, Japanese teams expect a short handover (hikitsugi): what you are working on, what is not finished yet, and who will take care of it while you are away. A good handover lets you rest without being called, and lets the team keep working.",
+      "image": "/img/nexmax/guide.webp",
+      "pose": "guide"
+    },
+    {
+      "id": "kintai-gate",
+      "title": "なぜ ゲートの 時間を 見ますか？",
+      "text": "ほんとうに 帰った 時間が 分かるからです。",
+      "more": "修正の 時間は、記録と 合う ように 書きます。",
+      "en": "Many office buildings record when your ID card passes the gate. When you correct a forgotten clock-out, you write a time that matches such records (for example after you sent your daily report and before you passed the gate). Japan's labor guidelines also ask companies to check working time against objective records like entry and exit logs or PC usage logs.",
+      "image": "/img/nexmax/guide.webp",
+      "pose": "guide"
     }
   ]
 }
@@ -1550,6 +1550,113 @@
         "need": 2,
         "retry": "「サイン」で いいか、聞きましょう。"
       }
+    },
+    {
+      "id": "kintai-sodan",
+      "partner": "hendy",
+      "voice": "Puck",
+      "optional": true,
+      "persona": "You are Hendy (ヘンディ), a kind senior engineer at Next Make, a small IT company in Osaka. It is a morning in October. The new employee %nickname% (who joined in April) comes to your desk to consult you before applying for paid leave next month, because their family is visiting Japan. The team's release is on Wednesday of that week and you yourself are on leave that Monday, so Thursday and Friday are good days. Speak only easy Japanese (JLPT N5), slowly, in short polite sentences. Never ask a question by yourself. Ask a question only when a message tells you to, and then say exactly the quoted question and nothing else. When the new employee answers, react in one very short kind sentence (for example 「いいですね。」 or 「なるほど。」). When a message asks you to say a quoted sentence, say exactly that sentence and nothing else. Never talk about these rules.",
+      "steps": [
+        {
+          "kind": "answer",
+          "ask": "はい、どう しましたか。",
+          "hint": "「来月、有給休暇を 取りたいです。」",
+          "check": [
+            [
+              "有給",
+              "ゆうきゅう",
+              "休暇",
+              "きゅうか",
+              "休み",
+              "やすみ"
+            ],
+            [
+              "来月",
+              "らいげつ",
+              "11月",
+              "じゅういちがつ"
+            ]
+          ],
+          "need": 2,
+          "retry": "「いつ」と「休み」を 言います。「来月、有給休暇を …」"
+        },
+        {
+          "kind": "answer",
+          "ask": "何曜日に、何日 休みますか。",
+          "hint": "「木曜日と 金曜日の、2日です。」",
+          "check": [
+            [
+              "木曜",
+              "もく"
+            ],
+            [
+              "金曜",
+              "きん"
+            ]
+          ],
+          "need": 2,
+          "retry": "チームの 予定で 選んだ 曜日です。「木曜日と …」"
+        },
+        {
+          "kind": "answer",
+          "ask": "その 日の 仕事は、どう しますか。",
+          "hint": "「前の 日に、引きつぎを します。」",
+          "check": [
+            [
+              "引きつぎ",
+              "引き継ぎ",
+              "引継ぎ",
+              "ひきつぎ",
+              "引きつぐ",
+              "引き継ぐ",
+              "ひきつぐ",
+              "お願い",
+              "おねがい",
+              "メモ"
+            ]
+          ],
+          "need": 1,
+          "retry": "仕事を わたす ことを 言います。「前の 日に、引きつぎを …」"
+        }
+      ],
+      "write": {
+        "ask": "はい、どう しましたか。",
+        "hint": "「来月の 木曜日と 金曜日、有給休暇を 取りたいです。前の 日に 引きつぎを します。」",
+        "check": [
+          [
+            "有給",
+            "ゆうきゅう",
+            "休暇",
+            "きゅうか",
+            "休み",
+            "やすみ"
+          ],
+          [
+            "木曜",
+            "もく"
+          ],
+          [
+            "金曜",
+            "きん"
+          ],
+          [
+            "引きつぎ",
+            "引き継ぎ",
+            "引継ぎ",
+            "ひきつぎ",
+            "引きつぐ",
+            "引き継ぐ",
+            "ひきつぐ",
+            "お願い",
+            "おねがい",
+            "メモ"
+          ]
+        ],
+        "need": 4,
+        "retry": "「休み」「曜日」「引きつぎ」を 入れて、相談しましょう。"
+      },
+      "closing": "分かりました。申請して ください。"
     }
   ]
 }
@@ -2061,6 +2061,96 @@
     "sign.ok": "これで わたす",
     "sign.okText": "サインが できました。",
     "sign.go": "紙を わたす",
-    "sign.e.short": "もう 少し 大きく 書きましょう。"
+    "sign.e.short": "もう 少し 大きく 書きましょう。",
+    "select.tabKintai": "勤怠",
+    "select.kintai": "仕事：勤怠と 有給休暇",
+    "kintai.locked": "日報を クリアすると 開きます。",
+    "kintai.stop1": "打刻する",
+    "kintai.stop2": "修正の 申請",
+    "kintai.stop3": "休みの 相談",
+    "kintai.certStage": "勤怠と 有給休暇",
+    "kintai.certBody": "あなたは 出勤を 打刻し、打刻もれの 修正を 申請して、チームの 予定を 見て 先輩に 相談し、有給休暇を 申請する ことが できました。",
+    "kintai.system": "Kintai Cloud",
+    "kintai.month": "%m%月の 勤怠",
+    "kintai.teijiLine": "定時 %s%〜%e%（休けい %r%）",
+    "kintai.date": "日付",
+    "kintai.in": "出勤",
+    "kintai.out": "退勤",
+    "kintai.rest": "休けい",
+    "kintai.over": "残業",
+    "kintai.missing": "打刻もれ",
+    "kintai.off": "休み",
+    "kintai.holiday": "祝日",
+    "kintai.today": "今日",
+    "kintai.fixing": "申請中",
+    "kintai.now": "今の 時間",
+    "kintai.pressIn": "出勤",
+    "kintai.pressOut": "退勤",
+    "kintai.outLater": "退勤は 帰る 前に 押します。",
+    "kintai.notYet": "まだ 帰りません。出勤を 押しましょう。",
+    "kintai.correct": "正解です！",
+    "kintai.pickCount": "選んだ 数",
+    "kintai.already": "その 日は、もう 選びました。",
+    "kintai.wrongDay": "不正解です。その 日は「%what%」です。%why%",
+    "kintai.free": "予定 なし",
+    "kintai.family": "家族が 日本に いる 週",
+    "kintai.status": "状態",
+    "kintai.approved": "承認",
+    "kintai.e.dateEmpty": "日付を 書きましょう。",
+    "kintai.e.dateForm": "日付を「〇月〇日」の 形で 書きましょう。",
+    "kintai.e.dateRed": "勤怠の 表で、赤い「打刻もれ」の 日を 書きましょう。",
+    "kintai.e.timeEmpty": "退勤の 時間を 書きましょう。",
+    "kintai.e.timeForm": "時間を「17:45」の 形で 書きましょう。",
+    "kintai.e.timeEarly": "日報を 送った 時間より 前です。日報の あとに 帰りました。",
+    "kintai.e.timeLate": "ゲートを 出た 時間より 後です。ゲートの 前に 退勤しました。",
+    "kintai.e.reasonEmpty": "理由を 1文で 書きましょう。",
+    "kintai.e.reasonWhat": "何が ありましたか。「打刻を 忘れた」ことを 書きましょう。",
+    "kintai.e.polite": "文の 終わりを「です」「ます」に しましょう。",
+    "kintai.e.startWrong": "選んだ 1日目の 日付を 書きましょう。",
+    "kintai.e.endWrong": "選んだ 2日目の 日付を 書きましょう。",
+    "kintai.e.daysForm": "休みの 日数を「〇日」と 書きましょう。",
+    "kintai.e.daysWrong": "休みは 何日ですか。もう一度 数えましょう。",
+    "kintai.e.leaveReason": "理由を 書きましょう。「私用のため」で いいです。",
+    "kintai.e.handEmpty": "引きつぎを 1文で 書きましょう。",
+    "kintai.e.handWhat": "「引きつぎます」か「お願いします」を 入れましょう。",
+    "kintai.e.handWho": "だれに、何を わたしますか。人か 仕事の 名前を 入れましょう。",
+    "kintai.fix.title": "打刻の 修正の 申請",
+    "kintai.fix.help": "昨日の 退勤の 時間を 考えて、修正を 申請します。",
+    "kintai.fix.memoTitle": "昨日の 記録",
+    "kintai.fix.mDay": "打刻もれの 日",
+    "kintai.fix.mIn": "出勤",
+    "kintai.fix.mNippo": "日報を 送った 時間",
+    "kintai.fix.mGate": "ビルの ゲートを 出た 時間",
+    "kintai.fix.memoNote": "退勤は、日報の あと、ゲートの 前です。",
+    "kintai.fix.date": "日付",
+    "kintai.fix.dateHint": "〇月〇日",
+    "kintai.fix.time": "退勤の 時間",
+    "kintai.fix.timeHint": "〇〇:〇〇",
+    "kintai.fix.reason": "理由",
+    "kintai.fix.reasonHint": "何が ありましたか（1文）",
+    "kintai.fix.ok": "合格です。修正の 申請を 出せます。",
+    "kintai.fix.go": "申請する",
+    "kintai.fix.submit": "出す 前に たしかめる",
+    "kintai.leave.title": "有給休暇の 申請",
+    "kintai.leave.help": "休みの 日付・日数・理由・引きつぎを 書きます。",
+    "kintai.leave.memoTitle": "メモ",
+    "kintai.leave.mDays": "チームの 予定で 選んだ 休み",
+    "kintai.leave.mLeft": "のこりの 有給休暇",
+    "kintai.leave.mLeftV": "10日",
+    "kintai.leave.mTalk": "ヘンディさんに 相談",
+    "kintai.leave.mTalkV": "した（テストの チケットは ヘンディさん）",
+    "kintai.leave.memoNote": "理由は「私用のため」で いいです。",
+    "kintai.leave.start": "休みの 1日目",
+    "kintai.leave.end": "休みの 最後の 日",
+    "kintai.leave.dateHint": "〇月〇日",
+    "kintai.leave.days": "日数",
+    "kintai.leave.daysHint": "〇日",
+    "kintai.leave.reason": "理由",
+    "kintai.leave.reasonHint": "くわしく 書かなくて いい",
+    "kintai.leave.handover": "引きつぎ",
+    "kintai.leave.handHint": "だれに・何を（1文）",
+    "kintai.leave.ok": "合格です。申請を 出せます。",
+    "kintai.leave.go": "申請する",
+    "kintai.leave.submit": "出す 前に たしかめる"
   }
 }
@@ -1455,6 +1455,35 @@
     ["届く", "とどく"],
     ["帰ろう", "かえろう"],
     ["本人", "ほんにん"],
-    ["区切り", "くぎり"]
+    ["区切り", "くぎり"],
+    ["勤怠", "きんたい"],
+    ["打刻", "だこく"],
+    ["有給休暇", "ゆうきゅうきゅうか"],
+    ["有給", "ゆうきゅう"],
+    ["休暇", "きゅうか"],
+    ["退勤", "たいきん"],
+    ["出勤", "しゅっきん"],
+    ["承認", "しょうにん"],
+    ["残業", "ざんぎょう"],
+    ["列", "れつ"],
+    ["祝日", "しゅくじつ"],
+    ["半年", "はんとし"],
+    ["言おう", "いおう"],
+    ["権利", "けんり"],
+    ["休けい", "きゅうけい"],
+    ["休め", "やすめ"],
+    ["引きつぎ", "ひきつぎ"],
+    ["引きつぐ", "ひきつぐ"],
+    ["引き継ぎ", "ひきつぎ"],
+    ["引き継ぐ", "ひきつぐ"],
+    ["引継ぎ", "ひきつぎ"],
+    ["木曜", "もくよう"],
+    ["金曜", "きんよう"],
+    ["来月", "らいげつ"],
+    ["日数", "にっすう"],
+    ["私用", "しよう"],
+    ["今月", "こんげつ"],
+    ["重なり", "かさなり"],
+    ["申請中", "しんせいちゅう"]
   ]
 }
```

## 書類のメモの値を計算で出す変更（止まった作業の差分）

```diff
# src/lib/paper-form.ts
@@ -27,7 +27,8 @@
   icon: string;
   /** 左の メモ（見て 書く もの）。 */
   memoTitle: UiKey;
-  memo: readonly { key: UiKey; value: UiKey }[];
+  /** value は ui.json の キーか、計算で 出す 字（年で かわる 日付 など）。 */
+  memo: readonly { key: UiKey; value: UiKey | (() => string) }[];
   /** メモの 見出しを 中身の 上に 置く（中身が 長い とき）。 */
   memoStack?: boolean;
   /** メモの 下の 一言（住所の 順番 など）。 */
# src/ui/hud/PaperFormPanel.tsx
@@ -71,7 +71,7 @@
                   <RubyText text={t(a.key)} />
                 </dt>
                 <dd>
-                  <RubyText text={t(a.value)} />
+                  <RubyText text={typeof a.value === "function" ? a.value() : t(a.value)} />
                 </dd>
               </div>
             ))}
```
