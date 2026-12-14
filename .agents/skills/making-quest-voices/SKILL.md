---
name: making-quest-voices
description: NEXMAX IT QUEST の「聞く」ボタンの音声を GitHub Actions（Generate Prebuilt Audio）で作り、Gemini が聞いたチェックの結果を読んで、読みまちがいを直す。「音声を作って」「声をチェックして」「読みまちがいを直して」と頼まれたときに使う。学生とその場で声で話す会話（Live の会話練習）の直しには使わない。
---

# 「聞く」ボタンの音声を作ってチェックする

> **2026-12-14 から、Gemini に音声を聞かせるチェックはしない（tomy さんが許可していない。`docs/constraints.md`）。** Actions は `verify` を切ったまま、作るだけにする。音の確かめは tomy さんが Gemini に直接頼む。下のチェックの手順は、許可が出たときのために残してある。

先に `AGENTS.md` と `docs/design/15_音声づくり.md` を読む。tomy さんへの文は日本語で、`docs/用語集.md` の「報告の書き方」に従う。

## 役の分け方

- 音を作る・音を聞いて判定する: Gemini のモデル（Actions の中）
- 動かす・結果を読む・読みを直す・PR にする: あなた

**あなたは音声を直接聞けない。「聞いて確かめた」と書かない。** 音の良し悪しは、必ず `audio-verify-report.json` の判定を根拠に書く。

## 手順

1. 残りの数を見る（キーは要らない）。

   ```bash
   npm run audio:generate -- --dry-run
   ```

2. Actions を動かす。教材を大きく変えたあとは、まず5件だけ作る。`verify` はオンにしない。

   ```bash
   gh workflow run generate-audio.yml -f batch_size=5
   gh run list --workflow generate-audio.yml --limit 1 --json databaseId,status
   gh run watch <実行の番号>
   ```

   **合格した音声は、動かした枝にすぐ入る。** ためすだけのときは、`--ref <作業の枝>` を付けて別の枝で動かす。

3. 結果を取り寄せて読む。

   ```bash
   gh run download <実行の番号> -n audio-verify-report -D audio-report
   ```

4. `flagged`（不合格）を1件ずつ見る。`expectedKana` が正しい読み、`heard` が聞こえた読み、`reasons` が理由。

   | 見えたこと                               | すること                                                   |
   | ---------------------------------------- | ---------------------------------------------------------- |
   | いつも同じ漢字・英字を読みまちがえる     | `content/speak.json` に読みを足す（下の注意）              |
   | `expectedKana` のほうがまちがっている    | `content/furigana.json` の読みを直す                       |
   | 余分なことばを言った・途中で切れた・雑音 | そのままもう一度動かす（無い音声だけ作られる）             |
   | 同じ文が2回つづけて不合格                | 直さず、tomy さんに成果物の `audio-ng/` の音を聞いてもらう |

5. 読みを直したら `npm run audit:speech`・`npm run lint:content`・`npm test` を通し、PR にする。**取り込み（マージ）は tomy さんに頼まれたときだけする。**

入っている音声を聞き直すときは `-f recheck=true`（不合格のものは外れる）。

## 注意

- セリフの文を、読みやすくするために勝手に変えない。変えるのは読みのデータだけ。
- 読みを変えると、その言葉が出る文の音声はすべて作り直しになる。`--dry-run` の「未生成」が増えた数を PR に書く。
- 声（だれがどの声か）は `src/lib/speaker-voices.ts` に決まっている。変える・足すのは tomy さんが決める。
- `public/audio/` は手で直さない。
- Gemini のキーをファイル・コマンド・報告に書かない。キーが無いと言われたら、Secrets の `GEMINI_API_KEY` を tomy さんに入れてもらう。
- 「途中で止まりました」は失敗ではない。`PerDay` と出たら1日の上限なので、次の日にもう一度動かす。
