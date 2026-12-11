---
name: making-quest-voices
description: NEXMAX IT QUEST のセリフの音声を GitHub Actions（Gemini Live）で作り、Gemini が聞いたチェックの結果を読んで、読みまちがいを直し、作り直して PR にする。「音声を作って」「声をチェックして」「読みまちがいを直して」と頼まれたときに使う。学生とその場で声で話す会話（Live の会話練習）の直しには使わない。
---

# セリフの音声を作ってチェックする

先に `AGENTS.md` と `docs/design/14_音声づくり.md` を読む。tomy さんへの文は日本語で、`docs/用語集.md` の「報告の書き方」に従う。

## 役の分け方

- 音を作る: Gemini Live（Actions の中）
- 音を聞いて判定する: 音声を入力できる Gemini のモデル（Actions の中）
- 動かす・結果を読む・読みを直す・PR にする: あなた

**あなたは音声を直接聞けない。「聞いて確かめた」と書かない。** 音の良し悪しは、必ず `report.json` の判定を根拠に書く。

## 手順

1. 対象を決める。

   ```bash
   npm run voice -- list
   npm run voice -- plan --target stage:ame
   ```

2. はじめての教材は5文だけ作る。合格したら全部作る。

   ```bash
   gh workflow run voice.yml -f target=stage:ame -f limit=5
   gh run list --workflow voice.yml --limit 1 --json databaseId,status
   gh run watch <実行の番号>
   ```

   続きは、1回目の結果に出た枝を `--ref` で指定する（同じ枝に足していく）。

   ```bash
   gh workflow run voice.yml --ref voice/stage-ame-123 -f target=stage:ame
   ```

3. 結果を取り寄せて `report.json` を読む。

   ```bash
   gh run download <実行の番号> -n voice-report -D voice-report
   ```

4. `failed` を1文ずつ見る。`kana` が正しい読み、`heard` が聞こえた読み、`reasons` が理由。

   | 見えたこと                               | すること                                                      |
   | ---------------------------------------- | ------------------------------------------------------------- |
   | いつも同じ漢字・英字を読みまちがえる     | `content/speak.json` に読みを足す（下の注意）                 |
   | `kana` のほうがまちがっている            | `content/furigana.json` の読みを直す                          |
   | 余分なことばを言った・途中で切れた・雑音 | そのままもう一度動かす（無い文だけ作られる）                  |
   | 同じ文が2回つづけて不合格                | 直さず、tomy さんに `voice-report/ng/<id>.wav` を聞いてもらう |

5. 読みを直したら、`voice/…` の枝で `npm run audit:speech` と `npm run lint:content` と `npm test` を通し、その枝に push してから手順2の `--ref` でもう一度動かす。
6. `left` が空で、残る `failed` が無いか、tomy さんの判断待ちだけになったら PR を作る。PR には `report.md` の数（合格・不合格・作らない文）を書く。**取り込み（マージ）は tomy さんに頼まれたときだけする。**

## 注意

- セリフの文を、読みやすくするために勝手に変えない。変えるのは読みのデータだけ。
- `content/speak.json` の読みを変えると、その言葉が出るほかの教材の音声も古くなる。`npm run voice -- list` で数が減った教材を PR に書く。
- 声（だれがどの声か）は `src/lib/speaker-voices.ts` に決まっている。変える・足すのは tomy さんが決める。`report.json` の `skipped` に「声がまだ決まっていない」とある人は、tomy さんに聞く。
- `content/voices/` と `public/audio/voices/` は手で直さない。
- Gemini のキーをファイル・コマンド・報告に書かない。キーが無いと言われたら、Secrets の `GEMINI_API_KEY` を tomy さんに入れてもらう。
- 「途中で止まりました」は失敗ではない。回数の上限なら、時間をおいて同じ枝でもう一度動かす。
