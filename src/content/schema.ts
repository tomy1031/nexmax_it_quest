import { z } from "zod";

/**
 * 教材データの形（AGENTS.md 必ず守るルール5）。
 * `npm run lint:content` が content/ の JSON をここに通し、ふりがなの付け忘れも調べる。
 *
 * 学生が読む文は、どれも「文字だけ」で持つ。ふりがなは content/furigana.json から表示のときに付ける
 * （HTML のタグ・{漢字|よみ} のような書き方を弾く）。
 */

/** 学生が読む文。HTML や手書きのふりがなを入れさせない。 */
export const learnerText = z
  .string()
  .min(1)
  .refine(
    (s) => !/[<>{}|]/.test(s),
    "学生が読む文に < > { } | は使えない（ふりがなは辞書で付ける）",
  );

/** 3段の ヒント（docs/design/12_1日目の流れ.md §3）。点は 引かない。何段まで 見たかは hintLevel（0〜3）に 記録する。 */
export const hintLadder = z.object({
  /** 1段目: 言葉の 意味だけ（content/words.json の id。1〜3つ）。ことばカードを 出す。 */
  words: z.array(z.string()).min(1).max(3),
  /** 2段目: 見る 所。target は 光らせる 所（HTML の data-hint-target か 3D の Interactable の id）。 */
  look: z.object({ target: z.string().min(1), text: learnerText }),
  /** 3段目: 答えに 近い ヒント（答えそのもの＝正解の 選択肢の 文・書く 文の 見本は 書かない）。 */
  near: learnerText,
});
export type HintLadder = z.infer<typeof hintLadder>;

export const furiganaEntry = z.tuple([z.string().min(1), z.string().regex(/^[ぁ-ゖー・\s]+$/)]);
export const furiganaFile = z.object({
  $comment: z.string().optional(),
  entries: z.array(furiganaEntry),
});

/** 画面の言葉（ボタン・見出し・案内）。キーは「画面.場所」。 */
export const uiFile = z.object({
  $comment: z.string().optional(),
  text: z.record(z.string(), learnerText),
});

// ── 台本 ──────────────────────────────────────────────

export const speakerId = z.enum([
  "me",
  "nexmax",
  "hendy",
  "staff",
  "reception",
  "announce",
  "people",
  "phone",
  "yamamoto",
  /** 松井社長（ネクストメイクの 社長。架空の 人。入社式の 社長の 話。docs/design/16_社長の話.md）。 */
  "matsui",
  "waiter",
  /** 部長（名前の 無い 上司。飲み会の 上級）。 */
  "boss",
  /** ドラッグストアの 薬剤師さん（名前の 無い 人。薬局の ステージ）。 */
  "pharmacist",
  /** 区役所の 窓口の 人（名前の 無い 人。区役所の ステージ）。 */
  "clerk",
  /** マンションの 管理人さん（名前の 無い 人。ごみの ステージ）。 */
  "kanrinin",
  /** クリニックの 医者（名前の 無い 人。病院の ステージ。docs/design/08_ランチと飲み会.md §5-5）。 */
  "doctor",
  /** 営業の りささん・先輩の プログラマーの 奥田さん・ネオンモールの 木村さん（架空。docs/design/12_スキルシートと面接.md §3）。 */
  "risa",
  "okuda",
  "kimura",
  /** りさ先生（女性の 少し 高めの 可愛らしい 声。tomy さん 2026-12-10）。 */
  "teacher",
  /** 郵便の 配達の 人（名前の 無い 人。不在票と 再配達の ステージ）。 */
  "haitatsu",
]);
export type SpeakerId = z.infer<typeof speakerId>;

export const sceneId = z.enum([
  "home",
  /** 入社式の 前の 日の 夜の 家（行き方を 調べる。docs/design/21_行き方を調べる.md）。 */
  "home-night",
  "street",
  "tennoji-concourse",
  "tennoji-platform",
  "train-midosuji",
  "hommachi",
  "hommachi-chuo",
  "train-chuo",
  "awaza",
  "office-lobby",
  "office-hall",
  "office-floor",
  "meeting-room",
  "restaurant",
  "sample-shop",
  "izakaya",
  "konbini",
  "supermarket",
  /** ドラッグストア（休みの日: 薬局。docs/design/08_ランチと飲み会.md §5-1）。 */
  "drugstore",
  /** 区役所（休みの日: 住所の 届け出。docs/design/08_ランチと飲み会.md §5-2）。 */
  "kuyakusho",
  /** 銀行（休みの日: 口座を 作る。docs/design/08_ランチと飲み会.md §5-3）。 */
  "ginko",
  /** マンションの ごみ置き場（ごみの 日と 分別。docs/design/08_ランチと飲み会.md §5-4）。 */
  "gomi",
  /** クリニック（病院の 受付と 診察。docs/design/08_ランチと飲み会.md §5-5）。 */
  "clinic",
  /** 会社の 前の 通りと 公園（地震の そなえ: 避難の 看板・安否の 連絡。docs/design/08_ランチと飲み会.md §5-6）。 */
  "bosai-machi",
  /** マンションの 郵便受け（夜。不在票と 再配達。docs/design/08_ランチと飲み会.md §5-7）。 */
  "yubin",
  /** 自分の 部屋（夜。再配達を 受け取る。ステージ1の 家を 夜に して 使い回す。§5-7）。 */
  "home-yubin",
  /** 帰りの 電車（飲み会の あと。ステージ1の 駅と 電車を 夜に して 使い回す）。 */
  "awaza-night",
  "train-chuo-night",
  "hommachi-night",
  "hommachi-midosuji-night",
  "train-midosuji-night",
  "tennoji-night",
  /** 雨の 朝（電車が おくれる）。ステージ1の 家・道・ホームを 雨に して 使い回す。阿波座の 改札は 新しい 場面。 */
  "home-rain",
  "street-rain",
  "tennoji-rain",
  "awaza-gate",
  /** SES: お客さまの ビルの 前の 広場と、30階の 会議室（docs/design/12_スキルシートと面接.md §6・§10）。 */
  "neon-tower",
  "neon-meeting",
  /** JR 京都駅の 改札の 中（週末の 京都: 停車駅の 表を 読んで 電車を 選ぶ。docs/design/13_週ごとの並び.md §6-1）。 */
  "kyoto-eki",
  /** 稲荷駅の 前から 伏見稲荷大社（大きい 鳥居・手水舎・本殿・千本鳥居・おみやげの 店。§6-1）。 */
  "inari",
  /** 受託 %client%の 夜の 建物の 入口と、事務所の 部屋（Excel の 画面・時計・タイムカード。docs/design/19_案件の構成.md §18）。 */
  "mg-site",
]);
export type SceneId = z.infer<typeof sceneId>;

export const panelId = z.enum([
  "nmchat",
  "avatar",
  "routemap-quiz",
  /** 前の 日の 夜に、地図の 画面（Nexmax Map）で 会社までの 行き方を 調べて、家を 出る 時間を 決める（content/commute.json。docs/design/21_行き方を調べる.md）。 */
  "route-search",
  "memo",
  "report",
  "certificate",
  "talk",
  "team",
  "meeting",
  /** ミーティングの あとに 議事録を 書く（mode は ミーティングの id。03_ステージ2.md §9-4）。 */
  "minutes",
  "listening",
  "listening-lines",
  "tester",
  "wrap-report",
  "food-menu",
  "food-serve",
  "food-book",
  "research",
  "tickets",
  "pullreq",
  "mail",
  /** 本番の サイトで エラーを 再現する・イシューを 書く・直った ことを 確かめる（content/incidents.json。docs/design/09 §8）。 */
  "incident",
  /** 自分で 書く 申込書（mode: tennyu = 区役所の 転入届・koza = 銀行の 口座開設。docs/design/08_ランチと飲み会.md §5-2・§5-3）。 */
  "form",
  /** 自分の プルリクエストに 来た レビューの コメントを 読んで、直して、返事を 書く（content/my-pulls.json。docs/design/09 §10）。 */
  "mypull",
  /** 電話の 伝言メモを 書く（content/dengon.json。docs/design/09 §11）。 */
  "dengon",
  /** チャットで 先輩に 質問する（ターミナル・質問を 書く・お礼。content/shitsumon.json。docs/design/09 §12）。 */
  "shitsumon",
  /** 銀行の 暗証番号を 自分で 決める（docs/design/08_ランチと飲み会.md §5-3）。 */
  "pin",
  /** 会議の 日を 決める（予定の 表で 空いて いる 時間を さがす・見本の メール・山田さんの メール・返事と 予定に 入れる。content/nittei.json。docs/design/09 §13）。 */
  "nittei",
  /** 会社の 安否確認に 自分で 返事を 書く（地震の そなえ。docs/design/08_ランチと飲み会.md §5-6）。 */
  "anpi",
  /** スマホで 再配達を たのむ（番号を 打つ・日と 時間帯を 選ぶ。docs/design/08_ランチと飲み会.md §5-7）。 */
  "redeliver",
  /** 郵便を 受け取る サイン（指で 書く。§5-7）。 */
  "sign",
  /** スキルシート（mode: example = 奥田さんの 見本を 読む・write = 自分で 書く。content/skillsheet.json。docs/design/12 §7）。 */
  "skillsheet",
  /** 服装の きまりの 謎解き（カレンダーに 服の カードを 置く → 理由を 1文で 書く。content/dress-code.json。docs/design/12_1日目の流れ.md §1-2）。 */
  "dress-code",
  /** 授業の 受け方を その場で やって みる（mode: hint = 💡の 練習・stop = 場面で 止まる。docs/design/12_1日目の流れ.md §1-3）。 */
  "jugyo",
  /** 給料明細（mode: read = 読む 確認・keisan = 手取りを 計算・machigai = 山田さんの まちがい・kakei = 予算。docs/design/08_ランチと飲み会.md §5-8）。 */
  "meisai",
  /** 情報セキュリティの 研修（mode: lock・inbox・report・password・code・yamada・promise。content/security.json。docs/design/09 §14）。 */
  "security",
  /** 先輩の 依頼を 聞き取る（mode: kiku = 声で 聞く・hatena = 足りない 所に「？」・memo = 依頼メモを うめる・tanaka = 田中さんの 話・ai = AI に たのむ。content/irai.json。docs/design/12_1日目の流れ.md §5-3）。 */
  "irai",
  /** 勤怠の 画面（mode: yomu = 見本の 表を 読む・nyuryoku = 今日の 出勤と 休けいを 入れる・dakoku = 退勤の 機械。content/kintai.json。docs/design/12_1日目の流れ.md §5-4。有給 yukyu では morau = もらえる 月・yotei = 休む 日・shimekiri = 申請の 締め切り・shonin = 承認の 知らせ。content/yukyu.json）。 */
  "kintai",
  /** 入社式の 自己紹介の 準備（5つの 質問 → 自己紹介の 文。content/jiko.json。docs/design/17_自己紹介.md）。 */
  "jiko-prep",
  /** 自己紹介タイムを 聞く（今 話して いる 人と 問題を 1つ。先生の「次へ 進む」で 進む。docs/design/17_自己紹介.md）。 */
  "jiko-listen",
  /** 先輩に 伝える（声で 言う・型を 見て 言う・書く。mode は content/renraku.json の id。docs/design/19_案件の構成.md §3）。 */
  "tsutaeru",
  /** 整理と 見積もり（mode: board = 聞いた カードを 必ず・できれば・あとでに 分ける・kazoeru = ページを 数えて 金額を 見る。content/seiri.json。docs/design/19_案件の構成.md §15）。 */
  "seiri",
  /** 設計書を 読む（mode: yomu = 表を 読む・awanai = チケットと 合わない 所を さがす・shitsumon = チャットで 聞く・naosu = プルリクエストで 直す。content/sekkei.json。docs/design/19_案件の構成.md §16）。 */
  "sekkei",
  /** 受託：要件定義の 前半（mode: mail = メールを 読んで 言葉を 説明する・rule = 働く 時間の ルールと 読む 確認・keisan = 例の 人で 計算する・memo = 気づいた ことと 質問。content/youken.json。docs/design/19_案件の構成.md §18）。 */
  "youken",
]);
export type PanelId = z.infer<typeof panelId>;

/** ネクマックスの ポーズ。メガネの絵（book）は使わない（tomy さん 2026-11-23）。 */
export const nexmaxPose = z.enum(["guide", "hello", "cheer", "listen", "build"]);

type BeatShape =
  | { t: "say"; who: SpeakerId; text: string; pose?: z.infer<typeof nexmaxPose> }
  | {
      t: "objective";
      text: string;
      target?: string;
      arrow?: boolean;
      hints?: string[];
      /** 3段の ヒント。あれば hints の 代わりに 25・45・70秒で 1段ずつ 出す。 */
      ladder?: HintLadder;
      /** 文の前に出す線のマーク（御堂筋線なら ["M"]）。 */
      lines?: string[];
    }
  | { t: "clear-objective" }
  | { t: "wait"; event: string; else?: Record<string, BeatShape[]> }
  | { t: "tip"; id: string }
  | {
      t: "choice";
      prompt: string;
      options: { text: string; correct?: boolean; then?: BeatShape[] }[];
    }
  | { t: "panel"; id: PanelId; mode?: string; ifVar?: string }
  | { t: "focus"; target: string }
  | { t: "unfocus" }
  | { t: "goto"; anchor: string }
  | { t: "fx"; id: string }
  | { t: "sfx"; id: string }
  | { t: "pause"; ms: number }
  | { t: "give"; item: string }
  | { t: "eat"; foods: string[] }
  | { t: "flag"; id: string }
  | { t: "jump"; to: string }
  | { t: "verdict"; ok: boolean; text: string }
  | { t: "todo-add"; id: string; text: string }
  | { t: "todo-done"; id: string }
  | { t: "memo-add"; id: string; title: string; text: string }
  | { t: "wear"; outfit: "suit" | "casual" | "kigurumi" | "pajama" | "aloha" | "santa" }
  | {
      t: "by-outfit";
      suit: BeatShape[];
      other: BeatShape[];
      funny?: BeatShape[];
      casual?: BeatShape[];
      pajama?: BeatShape[];
      kigurumi?: BeatShape[];
      aloha?: BeatShape[];
      santa?: BeatShape[];
    }
  | { t: "by-arrival"; ontime: BeatShape[]; late: BeatShape[] }
  | { t: "pose"; pose: "bow" | "sit" | "stand"; anchor?: string }
  | {
      t: "dream";
      image?: string;
      title?: string;
      items: { text: string; icon: string; x?: number; y?: number }[];
    }
  | { t: "word-check" }
  | { t: "day-clock"; mode: "today" | "complete" }
  | { t: "end" };

export const beat: z.ZodType<BeatShape> = z.lazy(() =>
  z.discriminatedUnion("t", [
    z.object({
      t: z.literal("say"),
      who: speakerId,
      text: learnerText,
      pose: nexmaxPose.optional(),
    }),
    z.object({
      t: z.literal("objective"),
      text: learnerText,
      target: z.string().optional(),
      arrow: z.boolean().optional(),
      hints: z.array(learnerText).max(3).optional(),
      ladder: hintLadder.optional(),
      lines: z.array(z.string()).optional(),
    }),
    z.object({ t: z.literal("clear-objective") }),
    z.object({
      t: z.literal("wait"),
      event: z.string(),
      /** ちがう出来事が来たときに流す台本（流したあと、また待つ。jump で場面ごとやり直せる）。 */
      else: z.record(z.string(), z.array(beat)).optional(),
    }),
    z.object({ t: z.literal("tip"), id: z.string() }),
    z.object({
      t: z.literal("choice"),
      prompt: learnerText,
      options: z
        .array(
          z.object({
            text: learnerText,
            correct: z.boolean().optional(),
            then: z.array(beat).optional(),
          }),
        )
        .min(2),
    }),
    z.object({
      t: z.literal("panel"),
      id: panelId,
      mode: z.string().optional(),
      /**
       * 台本の 変数（usePlay の vars）に この 名前の 値が ある ときだけ 出す（無ければ 飛ばす）。
       * 例: "deep" … 見本なしの 会話を えらんだ 人だけ（docs/design/09_チケットと朝礼.md §7）。
       */
      ifVar: z.string().min(1).optional(),
    }),
    z.object({ t: z.literal("focus"), target: z.string() }),
    z.object({ t: z.literal("unfocus") }),
    z.object({ t: z.literal("goto"), anchor: z.string() }),
    z.object({ t: z.literal("fx"), id: z.string() }),
    z.object({ t: z.literal("sfx"), id: z.string() }),
    z.object({ t: z.literal("pause"), ms: z.number().int().min(0).max(20000) }),
    z.object({ t: z.literal("give"), item: z.string() }),
    /** 料理を 食べ物ずかんに 入れる（content/foods.json の id。飲み会の 大皿の 料理など、メニューで 選ばない 物）。 */
    z.object({ t: z.literal("eat"), foods: z.array(z.string()).min(1) }),
    z.object({ t: z.literal("flag"), id: z.string() }),
    z.object({ t: z.literal("jump"), to: z.string() }),
    z.object({ t: z.literal("verdict"), ok: z.boolean(), text: learnerText }),
    /** やることリストに足す（tomy さん 2026-11-23「やることが発生した場合にリストを作って表示してください」）。 */
    z.object({ t: z.literal("todo-add"), id: z.string(), text: learnerText }),
    /** やることリストの「できた」（横線を引く）。 */
    z.object({ t: z.literal("todo-done"), id: z.string() }),
    /** メモに足す（自動で書くメモ。tomy さん 2026-11-23「メモは自分でするのではなく、参考としていつでもみれるように自動生成させて」）。 */
    z.object({ t: z.literal("memo-add"), id: z.string(), title: learnerText, text: learnerText }),
    /** 服を着せる（朝は 寝巻きで 起きる）。 */
    z.object({
      t: z.literal("wear"),
      outfit: z.enum(["suit", "casual", "kigurumi", "pajama", "aloha", "santa"]),
    }),
    /**
     * 自分の 服で 分かれる 台本。選ぶ 順は「スーツ → 服の 名前の 台本 → 変な服なら funny → other」
     * （src/lib/outfit.ts の outfitBranch）。服は どれでも 選べる（tomy さん 2026-12-11・12-12）ので、
     * 叱らずに 言い方だけ 変える。変な服には 明るい ツッコミ（docs/design/12_1日目の流れ.md §1-1-1）。
     */
    z.object({
      t: z.literal("by-outfit"),
      suit: z.array(beat),
      other: z.array(beat),
      funny: z.array(beat).optional(),
      casual: z.array(beat).optional(),
      pajama: z.array(beat).optional(),
      kigurumi: z.array(beat).optional(),
      aloha: z.array(beat).optional(),
      santa: z.array(beat).optional(),
    }),
    /**
     * 前の 日の 夜に 決めた 家を 出る 時間で 分かれる 台本（src/lib/commute.ts。docs/design/21_行き方を調べる.md）。
     * 会社に 着く 時間が 8:45 まで なら ontime、おそければ late。まだ 決めて いない（途中の 場面から 始めた）ときは どちらも 流さない。
     * 流す 前に、台本の 変数 %leave%・%train%・%arrive% を 入れる。
     */
    z.object({
      t: z.literal("by-arrival"),
      ontime: z.array(beat),
      late: z.array(beat),
    }),
    /** 自分の しせい（おじぎ・席に すわる・立つ）。sit は anchor の 場所に すわる。 */
    z.object({
      t: z.literal("pose"),
      pose: z.enum(["bow", "sit", "stand"]),
      anchor: z.string().optional(),
    }),
    z.object({
      t: z.literal("dream"),
      /** 思いうかべる場面の絵（public/ からの道。例 "/img/dream/weekend.webp"）。あれば絵文字の代わりに出す。 */
      image: z.string().optional(),
      /** 上に 出す 見出し（無ければ「週末に 行って みたいな……」）。授業の 受け方の「今日の 流れ」など。 */
      title: learnerText.optional(),
      /** x・y は、絵の中で その名前を出す所（絵の左上からの %）。 */
      items: z
        .array(
          z.object({
            text: learnerText,
            icon: z.string(),
            x: z.number().min(0).max(100).optional(),
            y: z.number().min(0).max(100).optional(),
          }),
        )
        .min(1),
    }),
    /** 場面の「ことば チェック」を ここで 出す（書かなければ 場面の 終わりに 出る）。 */
    z.object({ t: z.literal("word-check") }),
    /**
     * 1日の 時計（content/day-clock.json。docs/design/12_1日目の流れ.md §7-2）を 大きく 出して「つぎへ」を 待つ。
     * today = 今日の 流れ（今の ステージに 印）。complete = その 日の 最後（スタンプが 全部 そろう 動き）。
     */
    z.object({ t: z.literal("day-clock"), mode: z.enum(["today", "complete"]) }),
    z.object({ t: z.literal("end") }),
  ]),
);
export type Beat = BeatShape;

export const section = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  chapter: z.number().int().min(1),
  title: learnerText,
  scene: sceneId,
  spawn: z.string(),
  /** 場面の始めに、持っていないといけない物（途中から始めたときに補う）。 */
  requires: z.array(z.string()).optional(),
  /**
   * この場面の「ことば」（content/words.json の id。多くて 5つ）。
   * 場面の 始めに 絵つきで 予告し、場面の 終わりに「ことば チェック」で 確かめる（docs/design/04_ことばと読む補助.md）。
   */
  words: z.array(z.string()).min(1).max(5).optional(),
  beats: z.array(beat).min(1),
});
export type Section = z.infer<typeof section>;

export const stageFile = z.object({
  id: z.string(),
  title: learnerText,
  subtitle: learnerText,
  /** ゲームの中の日（MM-DD）。入社式の日で、季節もここから決まる（src/lib/season.ts）。 */
  day: z
    .string()
    .regex(/^\d{2}-\d{2}$/)
    .optional(),
  chapters: z.array(z.object({ no: z.number().int(), title: learnerText })),
  /** 修了証に載せる「きょうの ことば」。 */
  words: z.array(z.object({ word: learnerText, en: z.string() })),
  sections: z.array(section).min(1),
});
export type StageFile = z.infer<typeof stageFile>;

// ── 豆知識 ────────────────────────────────────────────

export const tip = z.object({
  id: z.string(),
  title: learnerText,
  /** 1文目（必ず読む）。 */
  text: learnerText,
  /** 「もっと」で出す2文目。 */
  more: learnerText.optional(),
  en: z.string(),
  /** 絵: 3D の部品を撮った絵か、ネクマックスの絵。 */
  image: z.string(),
  pose: nexmaxPose.optional(),
});
export const tipsFile = z.object({ $comment: z.string().optional(), tips: z.array(tip) });
export type Tip = z.infer<typeof tip>;
/** 日本の なぜ？（content/whys.json）。形は 豆知識と 同じ。3D の 中の「？」を 押すと 出る。 */
export const whysFile = z.object({ $comment: z.string().optional(), whys: z.array(tip).min(1) });

// ── ことばの 助け（content/words.json。docs/design/04_ことばと読む補助.md） ──

/**
 * 文の 中の ことばを 押すと 出る 助け。1回 押すと、絵・読み方・やさしい 日本語・英語が 全部 出る。
 * 文の 全訳は 出さない（tomy さんの 改善点まとめ 2026-12-07）。
 */
export const jlptLevel = z.enum(["N5", "N4", "N3", "N2", "N1"]);
export type JlptLevel = z.infer<typeof jlptLevel>;

export const wordEntry = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 文に 出る 形（この字の ままで 文を さがす）。 */
  word: learnerText,
  /** ほかの 形（活用した 形。「光る」の「光って」など）。 */
  forms: z.array(learnerText).optional(),
  /** 絵（絵文字 1つ）。ことばの 絵（img）が 無い ときに 出す。 */
  icon: z.string().min(1),
  /** ことばの 絵（public/img/words/ の 中の ファイル名。Codex で 作る。docs/codex/word_pictures.md）。 */
  img: z
    .string()
    .regex(/^[a-z0-9-]+\.webp$/)
    .optional(),
  /** やさしい 日本語の 言いかえ（N5 の ことばで 1文）。 */
  easy: learnerText,
  en: z.string().min(1),
  /** クメール語。読める 人が 確かめた ものだけ 入れる（無ければ 英語だけ 出す）。 */
  km: z.string().min(1).optional(),
  /** ことばノートの 分け方（生活・駅／仕事／IT）。 */
  kind: z.enum(["life", "work", "it"]),
  /** JLPT レベル目安（N5〜N1）。 */
  jlpt: jlptLevel.optional(),
  /** みんなの日本語（初級I・II）で 習う 課（1〜50課。該当する ものだけ）。 */
  minna: z.number().int().min(1).max(50).optional(),
  /** アプリの 中で 実際に 使われた 文と 場面。 */
  used: z
    .object({
      text: learnerText,
      where: learnerText,
    })
    .optional(),
  /** レベルに 合った 例文（N4 学習中の 学生向け）。 */
  example: learnerText.optional(),
});
export type WordEntry = z.infer<typeof wordEntry>;
export const wordsFile = z.object({
  $comment: z.string().optional(),
  words: z.array(wordEntry).min(1),
});

// ── 文法ノート（content/grammar.json。N4 以上の 文法表現・みんなの日本語の 課つき） ──

export const grammarCategory = z.enum(["polite", "work", "condition", "action", "state"]);
export type GrammarCategory = z.infer<typeof grammarCategory>;

export const grammarEntry = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 文法の 形（例: 「〜ので」「お〜します」）。 */
  pattern: learnerText,
  /** JLPT レベル（N4 以上）。 */
  jlpt: z.enum(["N4", "N3", "N2"]),
  /** みんなの日本語（初級I・II）の 課番号（1〜50課）。 */
  minna: z.number().int().min(1).max(50).optional(),
  /** 使い方の カテゴリ（敬語・ていねい／仕事・説明／条件・理由／動き・順番／ようす・予定）。 */
  category: grammarCategory,
  /** やさしい 日本語での 説明。 */
  easy: learnerText,
  /** 英語での 意味。 */
  en: z.string().min(1),
  /** アプリの 中で 実際に 使われた 文と 場面。 */
  used: z.object({
    text: learnerText,
    where: learnerText,
  }),
  /** レベルに 合った 例文。 */
  example: learnerText,
});
export type GrammarEntry = z.infer<typeof grammarEntry>;
export const grammarFile = z.object({
  $comment: z.string().optional(),
  items: z.array(grammarEntry).min(1),
});

// ── 料理（content/foods.json。docs/design/08_ランチと飲み会.md） ──

/** ランチの メニュー・料理の カード・食べ物ずかんの 1つの 料理。 */
export const foodEntry = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: learnerText,
  /** 絵（絵文字 1つ）。料理の 絵（img）が 無い ときに 出す。 */
  icon: z.string().min(1),
  /** 料理の 絵（public/img/foods/ の 中の ファイル名。Codex で 作る）。 */
  img: z
    .string()
    .regex(/^[a-z0-9-]+\.webp$/)
    .optional(),
  /** やさしい 日本語の 説明（文の 全訳では なく、料理の 説明）。 */
  easy: learnerText,
  en: z.string().min(1),
  /** ねだん（円）。 */
  price: z.number().int().min(1),
  /** 味の ことば（食べながら 話す ときの 手がかり）。 */
  tastes: z.array(learnerText).min(1).max(3),
  /** 注文の 声の 判定に 使う 言い方（漢字・かな。どれか 1つが 聞こえれば よい）。 */
  heard: z.array(z.string().min(1)).min(1),
  /** 料理が 来た ときの ヘンディさんの ひとこと（30字まで）。 */
  senpai: learnerText,
  /** たのむまで 絵と 説明を かくす「？」の 料理。 */
  mystery: z.boolean().optional(),
  /**
   * basic・advanced は さくら食堂の メニュー。sample は 食品サンプルの 店（ケースの サンプルから 選ぶ）。
   * izakaya は 飲み会の 大皿（台本の eat で ずかんに 入る）。konbini は コンビニの たなで 選ぶと 入る。
   */
  level: z.enum(["basic", "advanced", "sample", "izakaya", "konbini"]),
  /** 「調べる」の サイト（content/research.json の food-<research>）。無ければ food-<id>。同じ 料理の 別の 店の 物で 使う。 */
  research: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  /**
   * 「思って いなかった 料理」（ランチの 上級。docs/design/08_ランチと飲み会.md §2-1）。ふたを 開けた ときに 出る ひとこと。
   * これが ある 料理は、来た ときに「食べて みる」か「ほかの 料理を たのむ」を 選べる（どちらも 正しい）。
   */
  surprise: learnerText.optional(),
  /** おどろき度（★1〜3。カンボジアの 学生が おどろきそうな 度合い。食べ物ずかんの カードに 出す）。 */
  odoroki: z.number().int().min(1).max(3).optional(),
  /** 「カンボジアでは？」の 問いかけ（自分の 国と 比べる 質問。カンボジアの 食べ物に ついて 決めつけない）。 */
  cambodia: learnerText.optional(),
});
export type FoodEntry = z.infer<typeof foodEntry>;
export const foodsFile = z.object({
  $comment: z.string().optional(),
  foods: z.array(foodEntry).min(1),
});

// ── チケット（content/tickets.json。docs/design/09_チケットと朝礼.md） ──

const ticketComment = z.object({ who: z.string().regex(/^[a-z]+$/), text: learnerText });
/** アプリの 中の GitHub の 形の 画面。1つの board が、台本の panel "tickets" の mode 1つ。 */
export const ticketBoard = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  repo: z.string().min(1),
  /** 学生が 開く イシューの 番号。 */
  goal: z.number().int(),
  issues: z
    .array(
      z.object({
        no: z.number().int(),
        title: learnerText,
        state: z.enum(["open", "closed"]),
        label: z.string().min(1),
        mine: z.boolean().optional(),
        comments: z.array(ticketComment).min(1),
      }),
    )
    .min(2),
  steps: z.array(z.enum(["open", "comment", "estimate", "close"])).min(2),
  /** コメントは 学生が 自分で 書く。keywords は 組ごとに どれか 1つ 入って いれば よい。 */
  comment: z.object({
    ask: learnerText,
    frame: learnerText,
    keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
    miss: learnerText,
  }),
  reply: ticketComment,
  /**
   * 見積もり（steps に "estimate" が ある とき。コメントの あと）。docs/design/09_チケットと朝礼.md §2-1。
   * 時間は 数字を 選ぶ（読む・決める だけ）。理由は 学生が 1文で 書く（選択式に しない）。
   * max より 長い 時間は「間に合わない」と はっきり 書く（tooLong）。
   */
  estimate: z
    .object({
      ask: learnerText,
      hours: z.array(z.number().int().min(1).max(8)).min(2),
      max: z.number().int().min(1),
      tooLong: learnerText,
      frame: learnerText,
      keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
      miss: learnerText,
      reply: ticketComment,
    })
    .optional(),
  /**
   * 学生が テストの 報告書（4つの 欄）から 作った イシューを、一覧に 出す（docs/design/09_チケットと朝礼.md §2-3）。
   * 番号は goal から 順に。task は ヘンディさんが 直した バグの 画面（その イシューが goal に なる）。
   * wait は、まだ 直して いない 自分の イシューに 付く ヘンディさんの コメント。
   */
  own: z.object({ task: z.string().regex(/^[a-z0-9-]+$/), wait: ticketComment }).optional(),
});
export type TicketBoard = z.infer<typeof ticketBoard>;
export const ticketsFile = z.object({
  $comment: z.string().optional(),
  boards: z.array(ticketBoard).min(1),
});

// ── プルリクエスト（content/pullreqs.json。docs/design/09_チケットと朝礼.md §2-2） ──

/** アプリの 中の GitHub の 形の プルリクエストの 画面。1つの pull が、台本の panel "pullreq" の mode 1つ。 */
export const pullRequest = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  repo: z.string().min(1),
  no: z.number().int(),
  /** つながって いる イシューの 番号。 */
  issue: z.number().int(),
  title: learnerText,
  author: z.string().regex(/^[a-z]+$/),
  /** ブランチの 名前（英語の まま）。 */
  branch: z.string().regex(/^[a-z0-9/_-]+$/),
  base: z.string().regex(/^[a-z0-9/_-]+$/),
  body: learnerText,
  file: z.string().regex(/^[A-Za-z0-9/._-]+$/),
  /** 変わった 所（コードは 英語の まま。日本語を 入れない）。sign は "+" 足した・"-" 消した・" " そのまま。 */
  diff: z
    .array(
      z.object({
        no: z.number().int().min(1),
        sign: z.enum(["+", "-", " "]),
        code: z.string().regex(/^[\x20-\x7e]*$/, "コードに 日本語を 入れない"),
      }),
    )
    .min(5)
    .max(12),
  /** 読む 確認。answer は 答えの 行の no（どれか 1つを 押せば 正解）。miss は 不正解の ときの 文（次に する ことを 1つ）。 */
  questions: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        ask: learnerText,
        answer: z.array(z.number().int()).min(1),
        miss: learnerText,
      }),
    )
    .min(2),
  /** レビューの コメントは 学生が 自分で 書く。keywords は 組ごとに どれか 1つ 入って いれば よい。 */
  comment: z.object({
    ask: learnerText,
    frame: learnerText,
    keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
    miss: learnerText,
  }),
  reply: ticketComment,
  /** 直した バグの 画面（content/bug-tasks.json の id）。学生が 作った イシューと つなぐ。 */
  task: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  /**
   * 行を 選んで、作った 人に 質問する（レビューの コメント。§2-2）。学生が 自分で 書く（選択式に しない）。
   * 判定は ていねいか・質問の 形か。replies は ヘンディさんの 決まった 返事（keywords が 合う もの。
   * 合わなければ 1つ目）。about は AI に わたす 返事の 中身の 説明（英語。学生は 読まない）。
   */
  review: z
    .object({
      ask: learnerText,
      frame: learnerText,
      replies: z
        .array(
          z.object({
            id: z.string().regex(/^[a-z0-9-]+$/),
            about: z.string().min(1),
            keywords: z.array(z.string().min(1)).min(1),
            text: learnerText,
          }),
        )
        .min(1),
    })
    .optional(),
});
export type PullRequest = z.infer<typeof pullRequest>;
export const pullreqsFile = z.object({
  $comment: z.string().optional(),
  pulls: z.array(pullRequest).min(1),
});

// ── 自分の プルリクエストに 来た レビュー（content/my-pulls.json。docs/design/09_チケットと朝礼.md §10） ──

const codeLine = z.string().regex(/^[\x20-\x7e]*$/, "コードに 日本語を 入れない");
const diffLine = z.object({
  no: z.number().int().min(1),
  sign: z.enum(["+", "-", " "]),
  code: codeLine,
});
/** 返事の 判定の 1項目。keywords の どれか 1つが 入って いれば ○。label は ○✕の 横に 出す 名前、hint は ✕の ときの 次に する こと。 */
const replyCheck = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: learnerText,
  keywords: z.array(z.string().min(1)).min(1),
  hint: learnerText,
});
/**
 * 学生が 出した プルリクエスト（作った 人は 学生、レビューを する 人は ヘンディさん）。
 * 1つの pull が、台本の panel "mypull" の mode「id:read」「id:fix」「id:reply」「id:merge」。
 */
export const myPull = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  repo: z.string().min(1),
  no: z.number().int(),
  issue: z.number().int(),
  title: learnerText,
  reviewer: z.string().regex(/^[a-z]+$/),
  branch: z.string().regex(/^[a-z0-9/_-]+$/),
  base: z.string().regex(/^[a-z0-9/_-]+$/),
  /** 学生が 書いた 説明（もう 出して ある）。 */
  body: learnerText,
  file: z.string().regex(/^[A-Za-z0-9/._-]+$/),
  /** 直す 前と 直した あとの 変わった 所（コードは 英語の まま）。 */
  before: z.array(diffLine).min(5).max(12),
  after: z.array(diffLine).min(5).max(12),
  /** CI の チェックの 名前（英語）。 */
  checks: z.array(z.string().regex(/^[a-z0-9 -]+$/)).min(1),
  /** ヘンディさんの 行の コメント（2つ）。line は before の 行、afterLine は after の 行。 */
  comments: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        kind: z.enum(["change", "question"]),
        text: learnerText,
        line: z.number().int().min(1),
        afterLine: z.number().int().min(1),
        /** どの 行の 話かを まちがえた ときの 文（次に 見る 所を 1つ）。 */
        miss: learnerText,
        /** 返事を 書く ときの 文の 形（答えの 文は 出さない）。 */
        frame: learnerText,
        checks: z.array(replyCheck).min(1),
      }),
    )
    .length(2),
  /** 直し方を 選ぶ（コードは 英語の まま）。正解は 1つ。 */
  fix: z.object({
    ask: learnerText,
    options: z
      .array(
        z.object({
          code: z.array(codeLine).min(1),
          correct: z.boolean().optional(),
          miss: learnerText.optional(),
        }),
      )
      .min(2),
    commit: codeLine,
  }),
  /** もう一度 見た あとの ヘンディさんの コメント（Approve）。 */
  approve: learnerText,
  /** よく ない 返事の 例（架空の 山田さん。名前の ある 登場人物には させない）。 */
  bad: z.array(z.object({ text: learnerText, why: learnerText })).min(1),
});
export type MyPull = z.infer<typeof myPull>;
export const myPullsFile = z.object({
  $comment: z.string().optional(),
  pulls: z.array(myPull).min(1),
});

// ── お客さまへの メール（content/mails.json。docs/design/09_チケットと朝礼.md §6） ──

/**
 * メールの 欄。メールごとに 使う 欄を 選ぶ（件名は 必ず 使う）。並びは 画面の 順。
 * owabi（おわび）・hokoku（直した ことの 報告）は 障害の おわびの メール（docs/design/09_チケットと朝礼.md §8）。
 */
export const MAIL_FIELD_IDS = [
  "subject",
  "atena",
  "nanori",
  "owabi",
  "hokoku",
  "orei",
  "yotei",
  /** 候補日 3つ（会議の 日を 決める メール。予定の 表で 判定する。docs/design/09 §13）。 */
  "kouho1",
  "kouho2",
  "kouho3",
  "musubi",
] as const;
export type MailFieldId = (typeof MAIL_FIELD_IDS)[number];

/**
 * メールの 1つの 欄（件名・宛名・名乗り・お礼・次の 予定・結び）。学生が 自分で 書く（選択式に しない）。
 * 決まりの 判定: 字が min より 少ない → ✕。must の どれも 無い → ✕。good の 組が 全部 入る → ○。それ以外 → △。
 * check は AI に わたす 問い（英語。学生は 読まない）。frame は 形だけ（答えの 文は 置かない）。fix は 直す こと 1つ。
 */
export const mailField = z.object({
  id: z.enum(MAIL_FIELD_IDS),
  label: learnerText,
  frame: learnerText,
  fix: learnerText,
  min: z.number().int().min(1),
  must: z.array(z.string().min(1)),
  good: z.array(z.array(z.string().min(1)).min(1)),
  check: z.string().min(1),
  /**
   * slot = 候補日（「4月20日（火）10:00〜11:00」の 形）。must・good では なく、メールの calendar（content/nittei.json）の
   * 予定の 表で 見る（日付・曜日・時間・2人とも 空いて いるか・重なり。src/lib/nittei.ts）。AI には 聞かない。
   */
  kind: z.enum(["text", "slot"]).optional(),
});
export type MailField = z.infer<typeof mailField>;

const mailAddress = z.string().regex(/^[a-z0-9.]+@[a-z0-9.]+\.example$/);

/** 1つの メールの 仕事。台本の panel "mail" の mode 1つ。 */
export const mailTask = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  ask: learnerText,
  /** AI に わたす 場面の 説明（英語）。 */
  context: z.string().min(1),
  to: z.object({ name: learnerText, address: mailAddress }),
  /**
   * 宛先を 自分で 選ぶ（似た 名前の 候補。docs/design/19_案件の構成.md §15）。正しい 候補は to と 同じ address。
   * ちがう 候補では 送れない（送る 前に 止まって fix を 出す。だれも まちがえて 送らない）。
   */
  toChoices: z
    .array(
      z.object({
        name: learnerText,
        company: learnerText,
        address: mailAddress,
        fix: learnerText.optional(),
      }),
    )
    .min(2)
    .optional(),
  /** 左に 出す 送る 物（見積もりなど。決まった 行）。 */
  attach: z.object({ title: learnerText, lines: z.array(learnerText).min(1) }).optional(),
  from: mailAddress,
  /** 架空の 山田さんの 下書き（ていねいで ない 例。名前の ある 登場人物には 書かせない）。無い ときは 左に 予定の 表を 出す。 */
  draft: z
    .object({
      who: learnerText,
      address: mailAddress,
      subject: z.string(),
      body: z.array(learnerText).min(1),
    })
    .optional(),
  /** 予定の 表（content/nittei.json の id）。候補日の 欄（kind slot）の 判定と、左の 表に 使う。 */
  calendar: z.string().min(1).optional(),
  /** 書かなくて よい 決まった 行（あいさつ・名乗り・用件）。after の 欄の 次に 出す。%name% は 学生の 名前。 */
  preset: z
    .array(z.object({ after: z.enum(MAIL_FIELD_IDS), label: learnerText, text: learnerText }))
    .optional(),
  /** 使う 欄（件名を 必ず 入れる。同じ 欄を 2回 入れない）。 */
  fields: z
    .array(mailField)
    .min(3)
    .refine((fs) => fs.some((f) => f.id === "subject"), "件名（subject）の 欄が 要る")
    .refine((fs) => new Set(fs.map((f) => f.id)).size === fs.length, "欄の id が 重なって いる"),
  /** くだけた 言葉（どれかが 入って いると、ていねいで ない）。 */
  casual: z.array(z.string().min(1)).min(1),
  /** 署名（%name% は 学生の 名前）。 */
  signature: z.array(learnerText).min(1),
  /** 合格すると 届く 返事（決まった 文。ふりがなを 付けるため AI に 作らせない）。無い ときは 送って おわり（返事は 次の 画面）。 */
  reply: z
    .object({
      who: learnerText,
      address: mailAddress,
      body: z.array(learnerText).min(1),
    })
    .optional(),
});
export type MailTask = z.infer<typeof mailTask>;
export const mailsFile = z.object({
  $comment: z.string().optional(),
  mails: z.array(mailTask).min(1),
});

// ── 電話の 伝言メモ（content/dengon.json。docs/design/09_チケットと朝礼.md §11） ──

export const DENGON_FIELD_IDS = ["dare", "ken", "bango", "jikan"] as const;
export type DengonFieldId = (typeof DENGON_FIELD_IDS)[number];

/**
 * 伝言メモの 欄 1つ（だれから・何の 件・折り返しの 番号・何時までに）。学生が 自分で 書く（選択式に しない）。
 * 決まりの 判定: must の 組が 1つでも 足りない・digits の 数字が ちがう・nums の 数が 無い → ✕。good の 組が 足りない → △。
 */
const dengonField = z.object({
  id: z.enum(DENGON_FIELD_IDS),
  label: learnerText,
  /** 書く 形（答えの 文は 置かない）。 */
  frame: learnerText,
  /** 組ごとに どれか 1つ 要る ことば（無いと ✕）。 */
  must: z.array(z.array(z.string().min(1)).min(1)).optional(),
  /** あると よい ことば（無いと △）。 */
  good: z.array(z.array(z.string().min(1)).min(1)).optional(),
  /** 書いた 数字を 全部 つなげた ものが、これと 同じで ないと ✕（電話番号。- や 空白は 見ない）。 */
  digits: z.string().regex(/^\d+$/).optional(),
  /** 書いた 文に、この 数の どれかが 1つの 数として ないと ✕（何時までに。「14時」の 4 は 数えない）。 */
  nums: z.array(z.string().regex(/^\d+$/)).min(1).optional(),
  /** ✕・△の ときに 出す 直す こと 1つ。 */
  fix: learnerText,
  /** AI に たずねる こと（英語。学生は 読まない）。 */
  check: z.string().min(1),
});
export type DengonField = z.infer<typeof dengonField>;

export const dengonTask = z.object({
  id: z.string().min(1),
  title: learnerText,
  ask: learnerText,
  /** だれへの メモか（例: ヘンディさん）。 */
  to: learnerText,
  /** 電話を 受けた 時間（メモの 上に 自動で 入る）。 */
  time: z.string().regex(/^\d{1,2}:\d{2}$/),
  /** 電話で 聞いた こと（相手の 言った 文。台本の say と 同じ 文）。 */
  call: z.array(learnerText).min(1),
  /** 失敗の 例（架空の 山田さんの メモ）。上級（noCrib）では 出さない。 */
  draft: z.object({ who: learnerText, text: learnerText, note: learnerText }).optional(),
  /**
   * 上級: 左の「電話で 聞いた こと」と 失敗の 例を 出さない（聞いて 覚えた ことと、電話の 間に 書いた 自分の メモだけで 書く）。
   * docs/design/09_チケットと朝礼.md §11-7。
   */
  noCrib: z.boolean().optional(),
  /** AI に わたす 場面の 説明（英語）。 */
  context: z.string().min(1),
  /** 欄（はじめの 取り次ぎ（toritsugi）は だれから・用件の 2つ。伝言メモは 4つ）。id は 重ならない。 */
  fields: z
    .array(dengonField)
    .min(2)
    .max(4)
    .refine((fs) => new Set(fs.map((f) => f.id)).size === fs.length),
});
export type DengonTask = z.infer<typeof dengonTask>;

/** 電話の 上級で、学生が 言う・書く 1回分の 決まり（どれか 1つ 要る ことばの 組と、無い ときの 直す こと）。 */
const callNeed = z.object({ anyOf: z.array(z.string().min(1)).min(1), fix: learnerText });
const callTurn = z.object({
  /** この 番の 前に 相手が 言う 文（聞く 文。はじめは 字を かくす）。 */
  lines: z.array(learnerText),
  /** 学生の 番（無ければ、相手が 言い おわって 電話が 切れる）。 */
  you: z
    .object({
      /** する ことの 目じるし（文の 見本では なく、する ことの 名前だけ）。 */
      task: learnerText,
      need: z.array(callNeed).optional(),
      /** 入って いたら だめな ことば（ヘンディ「さん」など）。 */
      ng: z.array(callNeed).optional(),
      /** 数字を 全部 つなげた 中に、どれかが 入って いれば よい（復唱）。 */
      digits: z
        .object({ anyOf: z.array(z.string().regex(/^\d+$/)).min(1), fix: learnerText })
        .optional(),
    })
    .optional(),
});
export type CallTurn = z.infer<typeof callTurn>;
export type CallYou = NonNullable<CallTurn["you"]>;
/**
 * 電話の 上級（台本の panel "dengon"、mode「call:id」）。相手が 伝言を 声で 言う（Gemini Live か ブラウザの 声）。
 * 学生は 字を 見ないで 聞き、言う か 書いて 答える（選択式に しない）。docs/design/09_チケットと朝礼.md §11-7。
 */
export const dengonCall = z.object({
  id: z.string().min(1),
  /** 相手の 名前（画面の ふきだしの 上。会社と 役だけ。名前の ある 人を 作らない）。 */
  caller: learnerText,
  /** 電話の 画面に 出る 番号（店の 電話。折り返しの 番号とは 別）。 */
  callerNo: z.string().regex(/^[\d-]+$/),
  /** Gemini Live の 声と 役（英語。学生は 読まない）。 */
  voice: z.string().optional(),
  persona: z.string().min(1),
  turns: z.array(callTurn).min(2),
});
export type DengonCall = z.infer<typeof dengonCall>;
export const dengonFile = z.object({
  $comment: z.string().optional(),
  memos: z.array(dengonTask).min(1),
  calls: z.array(dengonCall).optional(),
});

// ── 会議の 日を 決める（content/nittei.json。docs/design/09_チケットと朝礼.md §13） ──

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
/** 予定の 表の 1こま（day は 月曜日=1 〜 金曜日=5。slot は slots の id）。 */
const nitteiCell = z.object({ day: z.number().int().min(1).max(5), slot: z.string().min(1) });
export type NitteiCell = z.infer<typeof nitteiCell>;

export const NITTEI_PARTS = [
  "kenmei",
  "atena",
  "aisatsu",
  "nanori",
  "yoken",
  "kouho",
  "musubi",
  "shomei",
] as const;

export const nitteiTask = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** この 日の 次の 月曜日から 金曜日が「来週」。年は ゲームの 中の 年（曜日は 年で かわるので 計算で 出す）。 */
  weekAfter: z.string().regex(/^\d{2}-\d{2}$/),
  title: learnerText,
  /** 1日の こま（はじめと おわりの 時間）。 */
  slots: z.array(z.object({ id: z.string().min(1), start: hhmm, end: hhmm })).min(2),
  /** 予定の 表に 出る 2人（自分の がわ・お客さま）。busy は 予定が ある こま。 */
  people: z
    .array(
      z.object({
        id: z.string().min(1),
        name: learnerText,
        short: learnerText,
        color: z.string().regex(/^#[0-9a-f]{6}$/),
        busy: z.array(nitteiCell.extend({ what: learnerText })),
      }),
    )
    .length(2),
  /** さがす こまの 数（候補日の 数）。 */
  need: z.number().int().min(1).max(5),
  find: z.object({ ask: learnerText, done: learnerText, hint: learnerText }),
  /** 見本の メール（ヘンディさんが 前に 書いた。形だけを 読む）。候補日は weekAfter の 次の 週で 計算する。 */
  sample: z.object({
    who: learnerText,
    address: z.string().regex(/^[a-z0-9.]+@[a-z0-9.]+\.example$/),
    weekAfter: z.string().regex(/^\d{2}-\d{2}$/),
    ask: learnerText,
    parts: z
      .array(
        z.object({
          part: z.enum(NITTEI_PARTS),
          label: learnerText,
          lines: z.array(learnerText).optional(),
          cells: z.array(nitteiCell).optional(),
          /** なぜ？（content/whys.json の id）。 */
          why: z.string().min(1).optional(),
        }),
      )
      .min(5),
  }),
  /** 失敗の 例（架空の 山田さん。件名なし・「いつが いいですか？」だけ → 山本社長が 2回 書き直す）。 */
  yamada: z.object({
    ask: learnerText,
    mails: z
      .array(
        z.object({
          from: z.enum(["yamada", "yamamoto"]),
          at: learnerText,
          subject: z.string(),
          body: z.array(learnerText).min(1),
        }),
      )
      .min(3),
    count: learnerText,
    mine: learnerText,
  }),
  /** 山本社長の 返事（%slot% は 学生の 候補日の 2つ目、%name% は 学生の 名前）と、学生の 1行の 返信。 */
  reply: z.object({
    who: learnerText,
    address: z.string().regex(/^[a-z0-9.]+@[a-z0-9.]+\.example$/),
    body: z.array(learnerText).min(1),
    addAsk: learnerText,
    writeAsk: learnerText,
    frame: learnerText,
    /** くだけた ことば（あると 不合格）。 */
    casual: z.array(z.string().min(1)).min(1),
  }),
  /** 決まった こまに 入る 予定の 名前（3D の かべの 画面にも 出る）。 */
  event: learnerText,
});
export type NitteiTask = z.infer<typeof nitteiTask>;
export const nitteiFile = z.object({
  $comment: z.string().optional(),
  /** 曜日の 字（日曜日から。計算に 使う。学生は この 並びを 読まない）。 */
  weekChars: z.string().length(7),
  tasks: z.array(nitteiTask).min(1),
});

// ── 給料明細（content/kyuryo.json。docs/design/08_ランチと飲み会.md §5-8） ──

/** 明細の 1行（勤怠は 数と 単位、支給・控除は 円）。id は 問いと 3D の 紙から 指す。 */
const slipRow = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: learnerText,
});
export const payslip = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 名前（無い ときは 学生の 名前を 出す）。 */
  name: learnerText.optional(),
  /** 「4月分」など。 */
  month: learnerText,
  /** 「5月25日 支給」など。 */
  payday: learnerText,
  kintai: z.array(slipRow.extend({ value: z.number().min(0), unit: learnerText })).min(1),
  shikyu: z.array(slipRow.extend({ yen: z.number().int().min(0) })).min(1),
  kojo: z.array(slipRow.extend({ yen: z.number().int().min(0) })).min(1),
});
export type Payslip = z.infer<typeof payslip>;
/** 明細の 行の id（合計の 行も 指せる）。 */
export const SLIP_TOTALS = ["total-shikyu", "total-kojo", "tedori"] as const;
const slipQuiz = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  ask: learnerText,
  /** 答えの 見せ方（金額か 行の 名前か）。 */
  show: z.enum(["yen", "label"]),
  options: z.array(z.object({ row: z.string(), correct: z.boolean().optional() })).min(2),
  /** まちがえた ときの 次に する こと 1つ（「不正解。」の あとに 出す）。 */
  ng: learnerText,
  /** 正解の あとの 一言。 */
  ok: learnerText,
});
export const kyuryoFile = z.object({
  $comment: z.string().optional(),
  slips: z.array(payslip).min(1),
  /** 読む 確認（選択式。明細を 見ながら 答える）。 */
  quiz: z.array(slipQuiz).min(1),
  /** 自分で 計算して 手取りを 入れる（slip の id）。ヒントは 3段（§3-3: 1 総支給額・控除 → 2 合計の 行を 光らせる → 3 式）。 */
  keisan: z.object({ slip: z.string(), ng: learnerText, ok: learnerText, ladder: hintLadder }),
  /** 山田さんの 明細の まちがいを 見つける（メモと くらべる）。rows の どれを 押しても 正解。 */
  machigai: z.object({
    slip: z.string(),
    memo: z.array(z.object({ label: learnerText, value: learnerText })).min(1),
    rows: z.array(z.string()).min(1),
    ng: learnerText,
    ok: learnerText,
  }),
  /** 家計の つまみ（手取りから 分ける）。 */
  budget: z.object({
    slip: z.string(),
    step: z.number().int().min(100),
    items: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          label: learnerText,
          icon: z.string().min(1),
          yen: z.number().int().min(0),
          max: z.number().int().min(1000),
        }),
      )
      .min(3),
  }),
});
export type KyuryoFile = z.infer<typeof kyuryoFile>;

// ── 先輩の 小さな 依頼（content/irai.json。docs/design/12_1日目の流れ.md §5-3） ──

/** 依頼メモの 欄（何を・どこに・いつまで・どう なれば OK）。 */
export const IRAI_FIELDS = ["nani", "doko", "itsu", "ok"] as const;
export type IraiFieldId = (typeof IRAI_FIELDS)[number];
const iraiField = z.object({
  id: z.enum(IRAI_FIELDS),
  label: learnerText,
  /** 下書きの メモ（依頼の 文だけで 書いた もの。分かった つもりの 所も ある）。無ければ 空の 欄。 */
  draft: learnerText.optional(),
  /** 依頼の 文だけで 分かるか（false の 欄に「？」を 置くのが 正解）。 */
  known: z.boolean(),
  /** ？の 置き方が ちがう ときの 理由（次に 見る こと 1つ）。 */
  miss: learnerText,
  /** ヘンディさんの 答え（質問の あとの セリフ。メモの 🔊 でも 言う）。known の 欄には 無い。 */
  answer: learnerText.optional(),
});
const iraiChip = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** どの 欄の 答えの 候補か。 */
  field: z.enum(IRAI_FIELDS),
  text: learnerText,
  correct: z.boolean().optional(),
  /** まちがえた ときの 理由（correct で ない 札だけ）。 */
  miss: learnerText.optional(),
});
export const iraiFile = z.object({
  $comment: z.string().optional(),
  /** ヘンディさんの 依頼（声で 聞く。字は 1回 聞いた あとに 出る）。 */
  request: learnerText,
  /** 画面の 見本（作り物の 社内の お知らせの 画面。実在の 製品の 名前は 使わない）。 */
  portal: z.object({
    title: learnerText,
    items: z.array(learnerText).min(2).max(4),
    /** 「どこ？」の 候補（光る 所）。right が ヘンディさんの 答え。 */
    spots: z.array(z.object({ id: z.string().regex(/^[a-z]+$/), label: learnerText })).length(3),
    right: z.string(),
    /** 足す ボタンの 字と、押すと 出る 画面の 題。 */
    button: learnerText,
    form: learnerText,
  }),
  fields: z.array(iraiField).length(4),
  hatena: z.object({ ok: learnerText, ladder: hintLadder }),
  memo: z.object({ chips: z.array(iraiChip).min(6), ok: learnerText }),
  /** 田中さん（登場人物で ない 人）の 話。先月の 依頼と、チャットの 記録。 */
  tanaka: z.object({
    request: learnerText,
    log: z.array(z.object({ who: z.enum(["tanaka", "hendy"]), text: learnerText })).min(3),
  }),
  /** AI に たのむ（遊び心の 1手。依頼の 文だけ と 4つの メモ の どちらを わたすか）。 */
  ai: z.object({
    ask: learnerText,
    wrong: learnerText,
    ng: learnerText,
    right: learnerText,
    ok: learnerText,
    done: learnerText,
  }),
});
export type IraiFile = z.infer<typeof iraiFile>;
// ── 勤怠と 退勤（content/kintai.json。1日目の 夕方。docs/design/12_1日目の流れ.md §5-4） ──

/** 時刻（「08:54」）。空は 打刻もれ。 */
const kintaiTime = z.string().regex(/^(\d{2}:\d{2})?$/);
/** 長さ（「1:00」）。 */
const kintaiDur = z.string().regex(/^\d:\d{2}$/);
export const kintaiFile = z.object({
  $comment: z.string().optional(),
  /** 勤怠の 画面の 名前（作り物。実在の 製品の 名前は 使わない。英字）。 */
  system: z.string().regex(/^[\x20-\x7e]+$/),
  teiji: z.object({ start: hhmm, end: hhmm, rest: kintaiDur }),
  /** 今日（入社式の 日）。gate = 出勤（ビルの ゲート）・rest = 休けいの 長さ・out = 退勤の 機械を 押す 時刻。 */
  today: z.object({
    gate: hhmm,
    rest: kintaiDur,
    out: hhmm,
    /** 1日の 線の 図に 置く 出来事（時刻の 順）。kind: gate = 出勤の 手がかり・rest = 休けいの 手がかり。 */
    events: z
      .array(
        z.object({
          at: hhmm,
          to: hhmm.optional(),
          icon: z.string().min(1),
          label: learnerText,
          kind: z.enum(["gate", "rest"]).optional(),
        }),
      )
      .min(3),
  }),
  /** 見本の 表（山田さんは 架空の 人）。out が 空 = 打刻もれ。 */
  yamada: z.object({
    rows: z.array(z.object({ day: learnerText, in: kintaiTime, out: kintaiTime })).min(3),
  }),
  /** 見本の 表を 読む 確認（選択式。読む 確認なので 選ぶ 形で よい）。 */
  yomu: z.object({
    questions: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          ask: learnerText,
          options: z.array(z.object({ text: learnerText, correct: z.boolean().optional() })).min(2),
          ok: learnerText,
          ng: learnerText,
        }),
      )
      .min(1),
    ladder: hintLadder,
  }),
  /** 今日の 出勤と 休けいを 自分で 入れる（選択式に しない）。 */
  nyuryoku: z.object({ ladder: hintLadder }),
});
export type KintaiData = z.infer<typeof kintaiFile>;

// ── 有給休暇（content/yukyu.json。2日目以降。docs/design/12_1日目の流れ.md §6 の 11・12_付録_yukyuの材料.md） ──

export const yukyuFile = z.object({
  $comment: z.string().optional(),
  /** 有給が もらえる 決まり（入社から months か月で days 日。労働基準法 39条。docs/research/有給休暇.md）。 */
  grant: z.object({ months: z.number().int().min(1).max(12), days: z.number().int().min(1) }),
  /** 申請の 締め切り（休む 日の 何日 前まで。会社の 決まり。作り物）。 */
  noticeDays: z.number().int().min(1).max(60),
  /** 有給が もらえる 月を 選ぶ（読む・考える 確認。選ぶ 形で よい）。 */
  morau: z.object({
    ask: learnerText,
    rule: learnerText,
    ok: learnerText,
    early: learnerText,
    late: learnerText,
    ladder: hintLadder,
  }),
  /** 休む 日を 選ぶ（11月の 第2週の 月〜金。day は 月曜日=1）。why が ある 予定の 日は 休めない。 */
  yotei: z.object({
    ask: learnerText,
    need: z.number().int().min(1).max(5),
    rows: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          icon: z.string().min(1),
          name: learnerText,
          color: z.string().regex(/^#[0-9a-f]{6}$/),
          busy: z.array(
            z.object({
              day: z.number().int().min(1).max(5),
              what: learnerText,
              why: learnerText.optional(),
            }),
          ),
        }),
      )
      .min(2),
    ok: learnerText,
    done: learnerText,
    ladder: hintLadder,
  }),
  /** 申請の 締め切りの 日を 自分で 書く（選択式に しない）。 */
  shimekiri: z.object({ ask: learnerText, rule: learnerText, ok: learnerText, ladder: hintLadder }),
  /** 承認の 知らせ。 */
  shonin: z.object({ title: learnerText, body: learnerText, by: learnerText }),
});
export type YukyuData = z.infer<typeof yukyuFile>;

// ── チャットで 先輩に 質問する（content/shitsumon.json。docs/design/09_チケットと朝礼.md §12） ──

/** ターミナルの 行（英語の まま）。頭が「!」は エラーの 行、「+」は うまく いった 行（印を 付けて 出す）。 */
const termLine = z.string().regex(/^[\x20-\x7e➜]*$/, "ターミナルの 字に 日本語を 入れない");
const termOption = z.object({
  cmd: z.string().regex(/^[\x20-\x7e]+$/),
  out: z.array(termLine).min(1),
  /** 正しい コマンド（選ぶと 次へ 進む）。 */
  ok: z.boolean().optional(),
  /** まちがいの ときに 出す 次に する こと 1つ。 */
  hint: learnerText.optional(),
});
const termStep = z.object({
  ask: learnerText,
  options: z.array(termOption).min(2),
  /** 正しい コマンドの あと、もう 一度 npm run dev した ときの 出力。 */
  rerun: z.array(termLine).min(1),
  /** 正しい コマンドの あとに、もう 1回 コマンドを 選ぶ（上級: lsof で 調べて から kill）。 */
  then: z.object({ ask: learnerText, options: z.array(termOption).min(2) }).optional(),
});
/** 決まりの ことばの 組（どれか 1つ あれば よい）と、無い ときの 直す こと。 */
const shitsumonNeed = z.object({ anyOf: z.array(z.string().min(1)).min(1), fix: learnerText });
const shitsumonField = z.object({
  id: z.string().min(1),
  label: learnerText,
  /** 書く 形（答えの 文は 置かない）。 */
  frame: learnerText,
  multiline: z.boolean().optional(),
  /** 文の おわりが です・ます か（エラーを 貼る 欄は 見ない）。 */
  polite: z.boolean(),
  /** 組ごとに どれか 1つ 要る（無いと ✕）。 */
  need: z.array(shitsumonNeed).min(1),
  /** あると よい（無いと △）。 */
  good: z.array(shitsumonNeed).optional(),
  /** AI に たずねる こと（英語。学生は 読まない）。 */
  check: z.string().min(1),
});
export type ShitsumonField = z.infer<typeof shitsumonField>;
export const shitsumonTask = z.object({
  id: z.string().min(1),
  title: learnerText,
  repo: z.string().regex(/^[a-z0-9-]+$/),
  /** 朝の 先輩の チャット（チャットの いちばん 上に 出る）。 */
  intro: z.array(learnerText).min(1),
  /** はじめから ターミナルに 出て いる 行。 */
  base: z.array(termLine).min(1),
  run: z.object({ cmd: z.string().regex(/^[\x20-\x7e]+$/), out: z.array(termLine).min(1) }),
  /** 1つ目の エラーを 自分で 直す（コマンドを 選ぶ。読む 確認）。 */
  fix: termStep,
  ask: z.object({
    to: learnerText,
    time: z.string().regex(/^\d{1,2}:\d{2}$/),
    /** 失敗の 例（架空の 山田さん。名前の ある 社員には させない）。上級では 出さない。 */
    draft: z
      .object({ who: learnerText, text: learnerText, reply: learnerText, note: learnerText })
      .optional(),
    /** AI に わたす 場面の 説明（英語）。 */
    context: z.string().min(1),
    fields: z.array(shitsumonField).min(1),
    /** 合格した あとの 先輩の 返事（`…` は コード）。 */
    reply: z.array(learnerText).min(1),
    /**
     * 上級: 欄に 分けず、1つの 箱に 質問 全体を 書く。5つの 部分は 文の どこに あっても よい。
     * core の 部分が ✕なら 送れない。ほかの 部分が 足りない・弱い ときは、先輩が 1つ 聞き返す（follows）。
     * docs/design/09_チケットと朝礼.md §12-8。
     */
    free: z
      .object({
        core: z.array(z.string().min(1)).min(1),
        follows: z
          .array(
            z.object({
              /** この 部分（fields の id）が ○で ない ときに 聞く。無ければ、ほかに 聞く ことが ない ときに 聞く。 */
              field: z.string().min(1).optional(),
              /** 質問に この ことばが もう あれば、聞かない（「いつから」に「今朝」など）。 */
              unless: z.array(z.string().min(1)).min(1).optional(),
              ask: learnerText,
              need: z.array(shitsumonNeed).min(1),
              /** AI に たずねる こと（英語）。 */
              check: z.string().min(1),
            }),
          )
          .min(2),
      })
      .optional(),
  }),
  /** 先輩の 返事の とおりに 直す（コマンドを 選ぶ）。 */
  setup: termStep,
  /** 解決した あとの お礼（1つの 欄）と、先輩の 返事。 */
  thanks: shitsumonField.extend({ reply: z.array(learnerText).min(1) }),
});
export type ShitsumonTask = z.infer<typeof shitsumonTask>;
export const shitsumonFile = z.object({
  $comment: z.string().optional(),
  tasks: z.array(shitsumonTask).min(1),
});

// ── 情報セキュリティの 研修（content/security.json。docs/design/09_チケットと朝礼.md §14） ──

/** 怪しい メールの 見分ける 所（差出人・あわてさせる 言葉・リンクの 行き先・添付）。 */
export const SECURITY_CHECK_KINDS = ["from", "urgent", "link", "attach"] as const;
export type SecurityCheckKind = (typeof SECURITY_CHECK_KINDS)[number];
const securityCheckKind = z.enum(SECURITY_CHECK_KINDS);
/** メールの 押せる 所（from・subject・body-0〜・link・attach）。 */
const securityPart = z.string().regex(/^(from|subject|link|attach|body-\d+)$/);
const securityMail = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** 作り物の 怪しい メールか。 */
    fake: z.boolean(),
    fromName: learnerText,
    /** 作り物の アドレス（.example だけ。実在の 会社の アドレスを 使わない）。 */
    address: z.string().regex(/^[a-z0-9._-]+@[a-z0-9.-]+\.example$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    subject: learnerText,
    body: z.array(learnerText).min(1),
    /** 見える 字（text）と 本当の 行き先（href）。本当には 開かない。 */
    link: z
      .object({
        text: z.string().regex(/^https?:\/\/[\x21-\x7e]+$/),
        href: z.string().regex(/^https?:\/\/[\x21-\x7e]+$/),
      })
      .optional(),
    attach: z.object({ name: z.string().regex(/^[\x20-\x7e]+$/), size: z.string() }).optional(),
    /** 怪しい 所（怪しい メールだけ）。同じ kind の 所は どれか 1つ 押せば よい。 */
    spots: z.array(z.object({ part: securityPart, kind: securityCheckKind, note: learnerText })),
    /** 怪しい メールを「だいじょうぶ」に した ときの 直す こと。 */
    safeWrong: learnerText.optional(),
    /** 本物の メールを「怪しい」に した ときの 直す こと。 */
    realNote: learnerText.optional(),
  })
  .refine(
    (m) => (m.fake ? m.spots.length > 0 && !!m.safeWrong : m.spots.length === 0 && !!m.realNote),
    {
      message: "怪しい メールは spots と safeWrong、本物は realNote が 要る",
    },
  );
export type SecurityMail = z.infer<typeof securityMail>;
export const securityFile = z.object({
  $comment: z.string().optional(),
  inbox: z.object({
    owner: z.string(),
    checks: z.array(z.object({ id: securityCheckKind, title: learnerText, text: learnerText })),
    mails: z.array(securityMail).min(2),
    /** 怪しい 所を さがす ときの 3段の ヒント（docs/design/12_1日目の流れ.md §5-2）。 */
    ladder: hintLadder,
  }),
  /** 怪しい メールを 先輩に チャットで 報告する（欄ごとに 自分で 書く。判定は shitsumon と 同じ 決まり）。 */
  report: z.object({
    time: z.string().regex(/^\d{2}:\d{2}$/),
    /** AI に 渡す 場面の 説明（英語。学生は 読まない）。 */
    context: z.string().min(1),
    fields: z.array(shitsumonField).min(1),
    reply: z.array(learnerText).min(1),
  }),
  password: z.object({
    service: learnerText,
    user: z.string(),
    /** 総務省「国民のための サイバーセキュリティサイト」の「最低でも 10文字 以上」（docs/research/情報セキュリティ.md）。 */
    min: z.number().int().min(8),
    /** 入れては いけない 言葉（名前・会社・続いた 字。小文字で 見る）。 */
    bad: z.array(z.string().regex(/^[a-z0-9]+$/)).min(1),
  }),
  /** 架空の 山田さんが すぐ 報告した 話（チャットの 記録と 時間の 流れ）。 */
  yamada: z.object({
    log: z.array(
      z.object({
        time: z.string().regex(/^\d{2}:\d{2}$/),
        who: z.enum(["yamada", "hendy"]),
        text: learnerText,
      }),
    ),
    steps: z.array(z.object({ time: z.string(), text: learnerText })).min(2),
  }),
  /** 研修の おわりに 書く 約束（1文）。 */
  promise: z.object({ context: z.string().min(1), field: shitsumonField }),
});
export type SecurityData = z.infer<typeof securityFile>;

// ── 先輩に 伝える ＋ NMチャットで みんなに 知らせる（content/renraku.json。docs/design/19_案件の構成.md §3） ──

/** 伝え方。voice = 型を 見ないで 声で 言う・kata = 型を 見て 声で 言う・write = 型の わくを うめて 書く。上下は 付けない。 */
export const renrakuWay = z.enum(["voice", "kata", "write"]);
export type RenrakuWay = z.infer<typeof renrakuWay>;
/** チャットの 返事・リアクションを する 人（NMChat の アイコンが ある 人）。 */
const renrakuMember = z.enum(["hendy", "okuda", "risa", "matsui", "yamamoto", "kimura"]);
export type RenrakuMember = z.infer<typeof renrakuMember>;
const renrakuTitle = z.object({
  /** 画面の 題（無ければ「〇〇さんに 伝える」「みんなに 知らせる」）。第5週からは「報告する」なども 書ける。 */
  title: learnerText.optional(),
});
export const renrakuTell = renrakuTitle.extend({
  /** 伝える 相手（声の 相手・題の 名前）。 */
  to: speakerId,
  /** 何が あったか（画面の 上に 出す 短い 文）。 */
  situation: learnerText,
  /** 選べる 伝え方（無ければ 3つ 全部。上級の 案件では 型を 出さない ["voice","write"]）。 */
  ways: z.array(renrakuWay).min(1).optional(),
  /** AI に 渡す 場面の 説明（英語。学生は 読まない）。 */
  context: z.string().min(1),
  /** 型（frame）と、要る 中身（need）・あると よい 中身（good）。security.json の report と 同じ 形。 */
  fields: z.array(shitsumonField).min(1),
  /** 3回 言えなかった ときに いっしょに 読む 見本（30字まで の 文）。 */
  model: z.array(learnerText).min(1),
  /** 伝わった ときの 相手の 返事。 */
  reply: z.array(learnerText).min(1),
  ladder: hintLadder.optional(),
});
export type RenrakuTell = z.infer<typeof renrakuTell>;
export const renrakuPost = renrakuTitle.extend({
  /** 書く チャンネル（content/nmchat.json の id）。 */
  channel: z.string().min(1),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  context: z.string().min(1),
  /** だれに・何が あったか・何を して ほしいか（3つの 部分）。 */
  fields: z.array(shitsumonField).min(1),
  /** 送った あとの メンバーの 返事（上から 順に 出る）。 */
  replies: z
    .array(
      z.object({ who: renrakuMember, time: z.string().regex(/^\d{2}:\d{2}$/), text: learnerText }),
    )
    .min(1),
  /** 自分の 文に 付く リアクション（絵文字と、押した 人）。 */
  reactions: z.array(z.object({ emoji: z.string().min(1), who: z.array(renrakuMember).min(1) })),
  ladder: hintLadder.optional(),
});
export type RenrakuPost = z.infer<typeof renrakuPost>;
export const renrakuItem = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  tell: renrakuTell,
  post: renrakuPost,
});
export type RenrakuItem = z.infer<typeof renrakuItem>;
export const renrakuFile = z.object({
  $comment: z.string().optional(),
  items: z.array(renrakuItem).min(1),
});

// ── 整理と 見積もり（content/seiri.json。docs/design/19_案件の構成.md §15） ──

export const SEIRI_COLUMNS = ["must", "nice", "later"] as const;
export const seiriColumn = z.enum(SEIRI_COLUMNS);
export type SeiriColumn = z.infer<typeof seiriColumn>;
export const SEIRI_SIZES = ["big", "same", "small"] as const;
export const seiriSize = z.enum(SEIRI_SIZES);
export type SeiriSize = z.infer<typeof seiriSize>;
const seiriId = z.string().regex(/^[a-z0-9-]+$/);
export const seiriCard = z.object({
  id: seiriId,
  icon: z.string().min(1),
  label: learnerText,
  /** stage3 の ミーティングの どの カードから 来たか（聞いた 人を 出す のに 使う）。 */
  from: z.object({
    kind: z.enum(["known", "card", "bonus", "undecided"]),
    ids: z.array(z.string().min(1)).min(1),
  }),
  /** 「必ず」の カード（判定は「必ず」だけ。ほかは「できれば」でも「あとで」でも よい）。 */
  must: z.boolean(),
  /** まちがえた ときに 出す 1文（答えの 列の 名前は 書かない）。 */
  fix: learnerText,
});
export type SeiriCard = z.infer<typeof seiriCard>;
export const seiriPage = z.object({
  id: seiriId,
  icon: z.string().min(1),
  label: learnerText,
  size: seiriSize,
  /** ページの 長さ（絵の 段の 数。基準と くらべる）。 */
  blocks: z.number().int().min(1).max(10),
});
export type SeiriPage = z.infer<typeof seiriPage>;
export const seiriFile = z.object({
  $comment: z.string().optional(),
  board: z.object({
    meeting: z.string().min(1),
    columns: z
      .array(
        z.object({
          id: seiriColumn,
          icon: z.string().min(1),
          label: learnerText,
          sub: learnerText,
        }),
      )
      .length(3),
    cards: z.array(seiriCard).min(4),
    /** 山本社長の 言葉を もう一度 聞く（声と 文）。 */
    replay: z.array(z.object({ card: seiriId, text: learnerText })).min(1),
    ladder: hintLadder,
    reason: z.object({ ask: learnerText, frame: learnerText, fix: learnerText, ok: learnerText }),
  }),
  estimate: z.object({
    base: z.object({
      label: learnerText,
      days: z.number().int().min(1),
      blocks: z.number().int().min(1),
    }),
    /** 1日の 値段（円）。 */
    perDay: z.number().int().min(1),
    /** 大きさごとの 日数。 */
    sizes: z.object({
      big: z.number().int().min(1),
      same: z.number().int().min(1),
      small: z.number().int().min(1),
    }),
    pages: z.array(seiriPage).min(2),
    ladder: hintLadder,
    ladderTotal: hintLadder,
  }),
});
export type SeiriData = z.infer<typeof seiriFile>;

// ── 設計書を 読む（content/sekkei.json。docs/design/19_案件の構成.md §16） ──

const sekkeiId = z.string().regex(/^[a-z0-9-]+$/);
/** コードの 値を 入れる 所の 名前（code の 中の $キー）。 */
const sekkeiKey = z.string().regex(/^[a-zA-Z]+$/);
export const sekkeiItem = z.object({
  id: sekkeiId,
  label: learnerText,
  /** 必須（true）か 任意（false）か。 */
  hissu: z.boolean(),
  limit: learnerText,
  ex: learnerText,
});
export type SekkeiItem = z.infer<typeof sekkeiItem>;
export const sekkeiQuestion = z.object({
  id: sekkeiId,
  ask: learnerText,
  /** number = 数字を 入れる・pick = 必須か 任意かを 押す（読む 確認）。 */
  kind: z.enum(["number", "pick"]),
  answer: z.union([z.number().int(), z.enum(["hissu", "nini"])]),
  unit: learnerText.optional(),
  ok: learnerText,
  fix: learnerText,
  ladder: hintLadder,
});
export type SekkeiQuestion = z.infer<typeof sekkeiQuestion>;
export const sekkeiLine = z.object({
  no: z.number().int().min(1),
  /** 英語の コード。$キー は 値を 入れる 所。 */
  code: z.string().regex(/^[\x20-\x7e]*$/),
  /** 設計書の どの 項目の 行か。 */
  field: sekkeiId.optional(),
  /** 前の 設計書の 値（はじめに 入って いる 値）。 */
  start: z.record(sekkeiKey, z.string().regex(/^[a-z0-9]+$/)).optional(),
  /** 新しい 設計書の 値（正しい 値）。 */
  want: z.record(sekkeiKey, z.string().regex(/^[a-z0-9]+$/)).optional(),
});
export type SekkeiLine = z.infer<typeof sekkeiLine>;
export const sekkeiFile = z.object({
  $comment: z.string().optional(),
  /** 画面の 設計書（図と 表。brief 08 の shiryo が できたら 合わせる）。 */
  shiryo: z.object({
    id: sekkeiId,
    kind: z.literal("zu-hyo"),
    no: z.string().min(1),
    title: learnerText,
    version: learnerText,
    zu: z.object({
      site: learnerText,
      url: z.string().min(1),
      title: learnerText,
      button: learnerText,
    }),
    head: z.object({ item: learnerText, need: learnerText, limit: learnerText, ex: learnerText }),
    items: z.array(sekkeiItem).min(3),
  }),
  yomu: z.array(sekkeiQuestion).min(1),
  ticket: z.object({
    no: z.number().int(),
    title: learnerText,
    lines: z.array(z.object({ id: sekkeiId, text: learnerText })).min(2),
    /** 質問の あと、ヘンディさんが 直した 文。 */
    fixed: z.object({ id: sekkeiId, text: learnerText }),
  }),
  awanai: z.object({
    ticketLine: sekkeiId,
    docItem: sekkeiId,
    ok: learnerText,
    missTicket: learnerText,
    missDoc: learnerText,
    ladder: hintLadder,
  }),
  shitsumon: z.object({
    id: sekkeiId,
    to: learnerText,
    time: z.string().regex(/^\d{1,2}:\d{2}$/),
    intro: learnerText,
    /** AI に わたす 場面の 説明（英語）。 */
    context: z.string().min(1),
    fields: z.array(shitsumonField).min(1),
    reply: z.array(learnerText).min(1),
  }),
  pull: z.object({
    repo: z.string().min(1),
    no: z.number().int(),
    issue: z.number().int(),
    title: learnerText,
    branch: z.string().regex(/^[a-z0-9/-]+$/),
    base: z.string().min(1),
    file: z.string().min(1),
    lines: z.array(sekkeiLine).min(2),
    /** 直す 種類（必須の 印・文字数・人数）。keys は コードの $キー。 */
    kinds: z
      .array(
        z.object({
          id: sekkeiId,
          keys: z.array(sekkeiKey).min(1),
          label: learnerText,
          fix: learnerText,
        }),
      )
      .min(1),
    ladder: hintLadder,
    review: z.object({
      ask: learnerText,
      frame: learnerText,
      keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
      miss: learnerText,
      reply: learnerText,
    }),
  }),
});
export type SekkeiData = z.infer<typeof sekkeiFile>;

// ── 本番の エラー（content/incidents.json。docs/design/09_チケットと朝礼.md §8） ──

/** 判定の ことばの 組（組ごとに、どれか 1つが 入って いれば よい）。 */
const keywordGroups = z.array(z.array(z.string().min(1)).min(1)).min(1);
/** 学生が 書く 欄 1つ（frame は 形だけ。答えの 文は 置かない。fix は 足りない ときの 直す こと 1つ）。 */
const incidentField = z.object({ frame: learnerText, keywords: keywordGroups, fix: learnerText });
const issuePriority = z.enum(["high", "middle", "low"]);
/** イシューを 書く 欄（題・4つの 欄・重要度と 理由）。本番の エラー（incident）と テスト（content/test.json）で 同じ 形。 */
export const incidentIssue = z.object({
  ask: learnerText,
  point: learnerText,
  title: incidentField,
  where: incidentField,
  action: incidentField,
  actual: incidentField,
  expected: incidentField,
  priority: z.object({
    ask: learnerText,
    /** 正しい 重要度（配列なら どれでも ○）と、ほかを 選んだ ときの 文（不正解と はっきり 書き、次に する ことを 1つ）。 */
    answer: z.union([issuePriority, z.array(issuePriority).min(1)]),
    miss: learnerText,
    why: incidentField.extend({ ask: learnerText }),
  }),
});
export type IncidentIssue = z.infer<typeof incidentIssue>;
const incidentDevice = z.enum(["pc", "sp"]);
/** 幅を 変えて ボタンを 押す 手順 1つ。ok は その 幅で 押せる はずか（再現では スマホが false）。 */
const incidentStep = z.object({ device: incidentDevice, text: learnerText, ok: z.boolean() });

/**
 * 本番の サイト（作り物）で 起きた エラー 1つ。台本の panel "incident" の mode は「id:repro」「id:issue」「id:verify」。
 * repro: 幅を 変えて 押し、どんな ときに 起きるかを 確かめる（読む 確認なので 選択式で よい）。
 * issue: 題・4つの 欄・重要度の 理由を 学生が 書く（選択式に しない）。重要度を 選ぶのは「決める」だけ。
 * verify: 直した あと、両方の 幅で 押せる ことを 確かめる。
 */
export const incident = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** イシューを 出す チケットの 組（content/tickets.json の board の id。own.task が この id）。 */
  board: z.string().regex(/^[a-z0-9-]+$/),
  site: z.object({
    name: learnerText,
    /** アドレスの らんに 出す 字（作り物。.example の あとに パス）。 */
    url: z.string().regex(/^[a-z0-9.-]+\.example(\/[a-z0-9/-]*)?$/),
    /** ページの 名前（イシューの「どの 画面で」の 例）。 */
    page: learnerText,
    nav: z.array(learnerText).min(2).max(4),
    hero: learnerText,
    lead: learnerText,
    shop: learnerText,
    hours: learnerText,
    button: learnerText,
    coupon: learnerText,
    form: z.object({
      title: learnerText,
      lines: z.array(learnerText).min(1),
      close: learnerText,
    }),
    /** 直す 前と あとの 版（英語の まま。下の 帯に 出す）。 */
    version: z.object({ before: z.string().min(1), after: z.string().min(1) }),
  }),
  repro: z.object({
    ask: learnerText,
    hint: learnerText,
    steps: z.array(incidentStep).min(2),
    question: z.object({
      ask: learnerText,
      options: z.array(z.object({ text: learnerText, correct: z.boolean().optional() })).min(2),
      ok: learnerText,
      miss: learnerText,
    }),
  }),
  issue: incidentIssue,
  verify: z.object({
    ask: learnerText,
    hint: learnerText,
    steps: z.array(incidentStep).min(2),
    note: learnerText,
    done: learnerText,
  }),
});
export type Incident = z.infer<typeof incident>;
export type IncidentDevice = z.infer<typeof incidentDevice>;
export const incidentsFile = z.object({
  $comment: z.string().optional(),
  incidents: z.array(incident).min(1),
});

// ── テスト：自分で 確かめる（content/test.json。docs/design/19_案件の構成.md §17） ──

export const testFieldId = z.enum(["name", "date", "people", "phone", "memo"]);
export type TestFieldId = z.infer<typeof testFieldId>;
const testOutcome = z.enum(["ok", "error"]);
/** 行動の 判断の 1つ（ok は 正解。verdict は 判定の 文）。 */
const testChoiceOption = z.object({
  text: learnerText,
  ok: z.boolean().optional(),
  verdict: learnerText,
});
/** 予約の 確認ページに 出す 1人分（作り物。名前は だれでも ない 名前、電話は 000 で 始まる）。 */
const testPerson = z.object({
  name: learnerText,
  date: learnerText,
  people: learnerText,
  phone: z.string().regex(/^000-[0-9]{4}-[0-9]{4}$/),
});
/**
 * テスト項目の 表と、予約の フォーム（作り物）・確認ページ・結果の 1文。台本の panel "incident" の mode
 * 「aoba-reserve:koumoku」「:yaru」「:test-issue」「:kakunin」「:tometa」「:kekka」。
 */
export const testFile = z.object({
  $comment: z.string().optional(),
  form: z.object({
    url: z.string().regex(/^[a-z0-9.-]+\.example(\/[a-z0-9/-]*)?$/),
    title: learnerText,
    button: learnerText,
    done: learnerText,
    fields: z
      .array(
        z.object({
          id: testFieldId,
          label: learnerText,
          /** はじめに 入って いる 値（設計書どおり 正しい 値）。 */
          value: z.string(),
          /** 変えられない（日は 選ぶ だけ。テストに 使わない）。 */
          fixed: z.boolean().optional(),
        }),
      )
      .length(5),
    /** エラーの 文（項目ごと）。 */
    errors: z.record(testFieldId, learnerText),
  }),
  koumoku: z.object({
    ask: learnerText,
    point: learnerText,
    /** 期待の 判定（どれか 1つ）。 */
    expectKeywords: z.array(z.string().min(1)).min(1),
    expectFix: learnerText,
    ok: learnerText,
    ladder: hintLadder,
  }),
  rows: z
    .array(
      z.object({
        no: z.number().int().positive(),
        field: testFieldId,
        /** 見本の 行の 入れる 物（学生が 書く 行には 無い）。 */
        input: z.string().optional(),
        expect: testOutcome,
        /** 学生が 書く 行: 型と、不正解の ときの 文。 */
        own: z
          .object({
            frame: learnerText,
            /** 学生が 書かずに 途中の 場面から 始めた ときに 使う 値。 */
            fallback: z.string().min(1),
            emptyFix: learnerText,
            validFix: learnerText,
          })
          .optional(),
      }),
    )
    .min(3),
  yaru: z.object({
    ask: learnerText,
    mismatch: learnerText,
    markNg: learnerText,
    markOk: learnerText,
    done: learnerText,
    ladder: hintLadder,
  }),
  issue: incidentIssue.extend({
    /** イシューの リポジトリと 番号（作り物）・画面の 名前。 */
    repo: z.string().min(1),
    no: z.number().int().positive(),
    page: learnerText,
  }),
  kakunin: z.object({
    ask: learnerText,
    /** アドレスの 番号の 前（作り物）。 */
    url: z.string().regex(/^[a-z0-9.-]+\.example\/[a-z0-9/-]*\/$/),
    mine: z.number().int().positive(),
    other: z.number().int().positive(),
    title: learnerText,
    row: z.object({ no: z.number().int().positive(), input: learnerText, expect: learnerText }),
    me: testPerson,
    otherPerson: testPerson,
    open: learnerText,
    alert: learnerText,
    wrongNo: learnerText,
    closed: learnerText,
    stopped: learnerText,
    seen: learnerText,
    choice: z.object({ ask: learnerText, options: z.array(testChoiceOption).length(3) }),
    markAsk: learnerText,
    markOk: learnerText,
    tometaAsk: learnerText,
    tometaDone: learnerText,
    ladder: hintLadder,
  }),
  kekka: z.object({
    ask: learnerText,
    frame: learnerText,
    fixTotal: learnerText,
    fixOk: learnerText,
    fixNg: learnerText,
    fixPolite: learnerText,
    ok: learnerText,
    ladder: hintLadder,
  }),
});
export type TestData = z.infer<typeof testFile>;

// ── 下調べ（content/research.json。docs/design/03_ステージ2.md の「下調べ」） ──

/** お客さまの サイト（作り物）と、サイトの 中で 答えを さがす 質問。 */
export const researchSite = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: learnerText,
  /** アドレスの らんに 出す 字（作り物。.example で 終わる）。 */
  url: z.string().regex(/\.example$/),
  icon: z.string().min(1),
  lead: learnerText,
  pages: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        label: learnerText,
        icon: z.string().min(1),
        blocks: z.array(z.object({ id: z.string(), text: learnerText })).min(1),
      }),
    )
    .min(2),
  /** answer は 答えが 書いて ある block の id。null は「サイトに 書いて いない」が 正解。 */
  questions: z
    .array(
      z.object({
        id: z.string(),
        ask: learnerText,
        answer: z.string().nullable(),
        memo: learnerText,
      }),
    )
    .min(2),
  memoTitle: learnerText,
  /** 画面の 言葉の 入れかえ（無ければ 下調べの 言葉）。 */
  texts: z.object({ memo: learnerText, done: learnerText, close: learnerText }).optional(),
});
export type ResearchSite = z.infer<typeof researchSite>;
export const researchFile = z.object({
  $comment: z.string().optional(),
  sites: z.array(researchSite).min(1),
});

/** セリフの「聞く」の 読み（content/speak.json）。声だけに 使い、学生の 目には 入らない。 */
export const speakFile = z.object({
  $comment: z.string().optional(),
  readings: z.array(z.tuple([z.string().min(1), z.string().regex(/^[ぁ-ゖァ-ヶー]+$/)])),
});

// ── NMChat ────────────────────────────────────────────

export const chatMessage = z.object({
  from: z.enum(["hendy", "nexmax", "me", "system", "yamada", "tanaka", "yamamoto"]),
  time: z.string(),
  lines: z.array(learnerText).min(1),
});
export const chatFile = z.object({
  $comment: z.string().optional(),
  channels: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      topic: learnerText,
      messages: z.array(chatMessage),
    }),
  ),
});
export type ChatFile = z.infer<typeof chatFile>;

// ── 路線（大阪メトロの一部） ───────────────────────────

export const metroFile = z.object({
  $comment: z.string().optional(),
  lines: z.array(
    z.object({
      id: z.string(),
      letter: z.string().length(1),
      name: learnerText,
      en: z.string(),
      color: z.string().regex(/^#[0-9a-f]{6}$/),
      /** 路線図の上での並び（駅の id）。 */
      stations: z.array(z.string()),
    }),
  ),
  stations: z.array(
    z.object({
      id: z.string(),
      name: learnerText,
      en: z.string(),
      numbers: z.array(z.string()),
      /** 路線図の座標（0〜100）。 */
      x: z.number(),
      y: z.number(),
      /** 名前を出す向き。 */
      label: z.enum(["left", "right", "top", "bottom"]).default("right"),
      weekend: z.object({ text: learnerText, icon: z.string() }).optional(),
    }),
  ),
});
export type MetroFile = z.infer<typeof metroFile>;

// ── 駅のホーム・のりかえの看板 ─────────────────────────

const signTone = z.enum(["navy", "yellow", "white"]);
const arrowDir = z.enum(["left", "right", "up", "down"]);

export const placesFile = z.object({
  $comment: z.string().optional(),
  platforms: z.array(
    z.object({
      id: z.string(),
      station: z.string(),
      line: z.string(),
      prev: z.string().optional(),
      next: z.string().optional(),
      /** 夜の ホーム（帰りの 電車）。あかりを 少し 落とし、人を 少なく する。 */
      night: z.boolean().optional(),
      /** 着いた ときの ホーム（電車が もう 止まって いる。線路は 右だけ）。 */
      arrival: z.boolean().optional(),
      /** 電光掲示板の 右上に 出す 今の 時刻（夜の ホームだけ。この アプリの 中の 時刻）。 */
      now: z.string().optional(),
      /** 電光掲示板の 下に 出す 遅延の 字（雨の 朝）。「遅延」の 札と いっしょに 出す。 */
      delay: learnerText.optional(),
      tracks: z.array(
        z.object({
          side: z.enum(["left", "right"]),
          track: z.number().int(),
          direction: learnerText,
          en: z.string(),
          led: z
            .array(
              z.object({
                kind: learnerText,
                time: z.string(),
                dest: learnerText,
                /** その 日の 最後の 電車（電光掲示板に「最終」と 出る）。 */
                last: z.boolean().optional(),
              }),
            )
            .min(1),
        }),
      ),
    }),
  ),
  transfer: z.array(
    z.object({
      id: z.string(),
      lines: z.array(z.string()),
      text: learnerText,
      en: z.string(),
      tone: signTone,
      arrow: arrowDir.optional(),
      /** 出口の番号（黄色の看板の黒い四角）。 */
      number: z.number().int().positive().optional(),
    }),
  ),
  trainNext: z.record(z.string(), z.array(learnerText)),
  /** 定期券の値段（docs/research/大阪メトロ.md で確かめたもの）。 */
  passFare: z.object({
    $comment: z.string().optional(),
    from: z.string(),
    to: z.string(),
    via: z.string(),
    oneWay: z.number(),
    commute: z.record(z.string(), z.number()),
    deposit: z.number(),
    checked: z.string(),
  }),
});
export type PlacesFile = z.infer<typeof placesFile>;

// ── 主要キャラの見た目 ─────────────────────────────────

export const charactersFile = z.object({
  $comment: z.string().optional(),
  characters: z.array(
    z.object({
      id: z.string(),
      name: learnerText,
      look: z.object({
        outfit: z.enum(["suit", "casual"]),
        figure: z.enum(["m", "f"]),
        skin: z.string(),
        hair: z.string(),
        hairStyle: z.enum([
          "model",
          "spiky",
          "side",
          "bob",
          "long",
          "ponytail",
          "twin",
          "bun",
          /** 奥田さんの くせの ある 髪・りささんの 低い 位置で 結んだ 髪（docs/design/12 §3）。 */
          "messy",
          "lowpony",
        ]),
        glasses: z.boolean(),
        height: z.number().min(140).max(200),
        eyes: z.enum(["round", "smile", "sparkle", "calm", "lashes"]).optional(),
        blush: z.boolean().optional(),
        suit: z.string(),
        shirt: z.string(),
        tie: z.string(),
        coat: z.string(),
        pants: z.string(),
      }),
    }),
  ),
});

// ── 声で 話す 練習（第2章。Gemini Live） ─────────────────

/** 聞きとった 文に、どれか 1つが 入っていれば よい ことばの 組（漢字でも かなでも 聞きとられるので 両方 書く）。 */
const checkGroup = z.array(z.string().min(1)).min(1);

/** 答える 質問 1つ分（質問・見本・判定の ことば）。 */
const talkAsk = z.object({
  ask: learnerText,
  hint: learnerText,
  check: z.array(checkGroup).min(1).optional(),
  need: z.number().int().min(1).optional(),
  retry: learnerText.optional(),
});
export type TalkAsk = z.infer<typeof talkAsk>;

export const talkStep = z.discriminatedUnion("kind", [
  /** 決まった セリフを 言う（受付の あいさつ・おはようございます）。 */
  z.object({
    kind: z.literal("repeat"),
    /** 言う 前に 相手が 言う 一言（「では、報告を どうぞ。」など）。 */
    lead: learnerText.optional(),
    /** 見本の 文。written が あって 学生の 文が ある ときは、学生の 文を 見本に する（無い ときの 代わり）。 */
    say: learnerText,
    /**
     * 学生が 書いた 報告の 文を 見本に する（content/reports.json の id と、何文目か 0〜2）。
     * この ときの check は「必ず 入る ことば」。ほかに、書いた 文の ことばの 半分が 入って いれば 合格。
     * docs/design/09_チケットと朝礼.md §3-2。
     */
    written: z
      .object({ report: z.string().min(1), line: z.number().int().min(0).max(2) })
      .optional(),
    check: z.array(checkGroup).min(1),
    /** いくつの 組が 入っていれば 合格か。 */
    need: z.number().int().min(1),
    retry: learnerText,
  }),
  /** 相手の 質問に 自分の ことばで 答える（選択式に しない。必ず守るルール3）。 */
  z.object({
    kind: z.literal("answer"),
    /** 質問の 前に 言う 一言。 */
    lead: learnerText.optional(),
    ask: learnerText,
    /** 答え方の 見本（ヒント）。 */
    hint: learnerText,
    /** あれば、聞きとった 文に この ことばが 入っているかを 見る（入っていなければ retry を 出して もう一度）。 */
    check: z.array(checkGroup).min(1).optional(),
    need: z.number().int().min(1).optional(),
    retry: learnerText.optional(),
    /**
     * ほかの 質問（あれば、この 質問と あわせた 中から 1つを 会話の はじめに 選ぶ。何度 遊んでも 話す 練習に なる。
     * docs/design/08_ランチと飲み会.md「先輩の 質問が 毎回 変わる」）。URL の ?q=<番号> で 決められる（テスト用）。
     */
    alts: z.array(talkAsk).min(1).optional(),
    /**
     * 見本（ヒント）を 学生の データから 作る。"skillsheet-exp" = 自分の スキルシートの「経験」の 1つ目の 文
     * （無い ときは hint。docs/design/12_スキルシートと面接.md §8）。
     */
    hintFrom: z.literal("skillsheet-exp").optional(),
    /** ヒントの ほかの 見本（hint の 下に ならべて 出す）。 */
    moreHints: z.array(learnerText).min(1).optional(),
  }),
]);
export type TalkStep = z.infer<typeof talkStep>;

/** 見本なしの 会話で、先輩が もう1つ 聞く 質問の 候補（docs/design/09_チケットと朝礼.md §7）。 */
const talkFollow = z.object({
  ask: learnerText,
  /** 学生の 答えに この ことばが あると、この 質問が 合う（先に 候補に 出す）。 */
  when: z.array(z.string().min(1)).min(1).optional(),
  /** 学生の 答えに この ことばが あると、もう 聞かなくて よい（あとに 回す。「困って いる ことは？」に「ありません」など）。 */
  unless: z.array(z.string().min(1)).min(1).optional(),
});
export type TalkFollow = z.infer<typeof talkFollow>;

/**
 * 見本なしの 会話（上級）。先輩が 学生の 答えに 合わせて、仕事の 中身を 1つ 深く 聞く。
 * 質問は 候補から 相手（Gemini Live）が 選んで そのまま 言う（ふりがなを 付けるため、AI に 文を 作らせない）。
 */
const talkDeep = z.object({
  /** 見本なしの ときの 相手の AI への 指示（英語。学生は 読まない）。 */
  persona: z.string().min(1),
  /** はじめの 質問。 */
  open: learnerText,
  /** 話す ことの 目じるし（文の 見本では なく、話す ことの 名前だけ）。 */
  points: z.array(learnerText).min(1).optional(),
  /** はじめの 答えに 入って いて ほしい ことばの 組。 */
  check: z.array(checkGroup).min(1).optional(),
  need: z.number().int().min(1).optional(),
  retry: learnerText.optional(),
  follows: z.array(talkFollow).min(2),
  /** 先輩が もう1つ 聞く 回数（1〜2。はじめの 質問と あわせて 2〜3往復）。 */
  more: z.number().int().min(1).max(2),
  closing: learnerText,
});
export type TalkDeep = z.infer<typeof talkDeep>;

export const talk = z.object({
  id: z.string(),
  partner: speakerId,
  /** 相手の 声（Gemini の 声の 名前）。 */
  voice: z.string().optional(),
  /** 相手の AI への 指示（英語。学生は 読まない）。 */
  persona: z.string().min(1),
  steps: z.array(talkStep).min(1),
  /** true なら、Gemini の キーが 無い ときは 出さずに 先へ 進む（書く 形だけで 進める 練習。朝礼の 報告）。 */
  optional: z.boolean().optional(),
  /**
   * optional の 会話で、キーが 無い ときに 代わりに 出す「書いて 伝える」形（選択式に しない。必ず守るルール3）。
   * 学生が 自分で 文を 書き、check の ことばの 組が need こ 入って いれば 伝わる（docs/design/08_ランチと飲み会.md §5-4）。
   */
  write: talkAsk
    .extend({ check: z.array(checkGroup).min(1), need: z.number().int().min(1) })
    .optional(),
  /** さいごに 相手が 言う 文。 */
  closing: learnerText.optional(),
  /** 見本なしの 会話（上級）。あれば、会話の はじめに「見本なしで 話す」ボタンが 出る。 */
  deep: talkDeep.optional(),
  /** true なら、はじめから 見本なしの 会話に する（見本なしを えらんだ 人だけの 場面。つながらない ときは steps の 形）。 */
  deepFirst: z.boolean().optional(),
  /**
   * この 会話の deep を、deepOf の 会話の「見本なしで 話す」に 使う（その 会話の deep が 無い ときだけ）。
   * 見本なしの 形を、元の 会話の データを 変えずに 足せる。
   */
  deepOf: z.string().min(1).optional(),
  /** true なら、会話の 横に 自分の スキルシートを 出す（面接の 練習と 面接。docs/design/12 §6）。 */
  sheet: z.boolean().optional(),
  /**
   * true なら、学生が 質問する 練習（irai）。札を「質問しよう」に して、聞き方の 型（hint）を はじめから 見せる
   * （docs/design/12_1日目の流れ.md §4-2）。
   */
  asking: z.boolean().optional(),
  /**
   * true なら、キーが あっても「書いて 答える」を えらべる（声でも 書いても よい。学生が 自分の レベルで 選ぶ。
   * 情報セキュリティの「まず ヘンディさんに 報告」。tomy さん 2026-12-15）。
   */
  either: z.boolean().optional(),
});
export const talksFile = z.object({
  $comment: z.string().optional(),
  /** 声の 聞きとりで 別の 似た 音に なりやすい 固有名詞の 言い換え（例: ヘンディ → ヘンリー 等）。 */
  heardAliases: z.record(z.string().min(1), z.array(z.string().min(1))).optional(),
  talks: z.array(talk),
});
export type Talk = z.infer<typeof talk>;

// ── 章の おわりの 報告（docs/design/06_報告と復習.md） ──

/**
 * 3文の 報告の 項目（結論・理由・次に する こと）。
 * id は 欄の 場所の 名前（1つ目・2つ目・3つ目）。朝礼の 報告では 昨日・今日・困って いる こと に 使い回す。
 */
export const wrapItem = z.object({
  id: z.enum(["result", "reason", "next"]),
  label: learnerText,
  help: learnerText,
  /** 文の 形（答えの 文は 置かない）。 */
  frame: learnerText,
  /** 決まりで 見る ときの ことば（どれか 1つ 入って いれば ○）。 */
  keywords: z.array(z.string().min(1)).min(1),
  /** AI に たずねる こと（英語。学生は 読まない）。無ければ 結論・理由・次に する こと の 問い。 */
  check: z.string().min(1).optional(),
  /**
   * true なら、keywords が 1つも 無い 文は「書けて いない」（✕）に する（ぼんやりした 文で 合格させない）。
   * 夕方の 日報の「今日 やった こと」は チケットの 番号か 名前が 要る（「がんばりました。」だけは ✕。docs/design/09 §9）。
   */
  strict: z.boolean().optional(),
  /** ○で ない ときに、その 欄の 下に 出す 直す こと 1つ（無ければ ふつうの 文）。 */
  fix: learnerText.optional(),
});
export type WrapItem = z.infer<typeof wrapItem>;

export const wrapReport = z.object({
  id: z.string(),
  who: speakerId,
  title: learnerText,
  ask: learnerText,
  note: learnerText.optional(),
  /** いっしょに 出す メモの id（play-store の memos）。 */
  memo: z.string().optional(),
  /** AI に わたす 場面の 説明（英語。学生は 読まない）。 */
  context: z.string().min(1),
  /** 1文の 報告。無い 報告（朝礼の 報告）は、選ぶ 画面を 出さずに 3つの 欄から 始める。 */
  one: z
    .object({
      help: learnerText,
      frame: learnerText,
      /** 組ごとに、どれか 1つの ことばが 入って いれば その 組は 合う。 */
      keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
      /** 合う 組が いくつ 要るか。 */
      need: z.number().int().min(1),
      miss: learnerText,
    })
    .optional(),
  three: z.tuple([wrapItem, wrapItem, wrapItem]),
  reply: z.object({
    one: z.array(learnerText).min(1).optional(),
    three: z.array(learnerText).min(1),
  }),
});
export type WrapReportData = z.infer<typeof wrapReport>;
export const reportsFile = z.object({
  $comment: z.string().optional(),
  reports: z.array(wrapReport).min(1),
});

// ── リスニング（聞こえた 言葉を 入れると、かくれた セリフが 浮かび上がる。docs/design/02_リスニング.md） ──

const listeningImage = z.string().regex(/^\/[a-z0-9/_-]+\.(webp|png|jpg)$/);

export const listeningWork = z.discriminatedUnion("kind", [
  /** ことばと 絵を 合わせる。 */
  z.object({
    kind: z.literal("match"),
    title: learnerText,
    lead: learnerText,
    pairs: z.array(z.object({ label: learnerText, image: listeningImage, en: z.string() })).min(2),
  }),
  /** こんな とき、どうする？（場面の 絵＋文＋行動 2つ）。 */
  z.object({
    kind: z.literal("situation"),
    title: learnerText,
    lead: learnerText,
    items: z
      .array(
        z.object({
          id: z.string(),
          image: listeningImage,
          text: learnerText,
          options: z.array(z.object({ text: learnerText, correct: z.boolean().optional() })).min(2),
          /** まちがえたときに もう一度 流す 台本の 文（0 から）。 */
          line: z.number().int().min(0),
          ok: learnerText,
          ng: learnerText,
        }),
      )
      .min(1),
  }),
  /** 聞いた 事実の 札を、ホワイトボードの 所に 置く。 */
  z.object({
    kind: z.literal("sort"),
    title: learnerText,
    lead: learnerText,
    slots: z
      .array(
        z.object({ id: z.string(), icon: z.string(), label: learnerText, answer: learnerText }),
      )
      .min(2),
  }),
]);
export type ListeningWork = z.infer<typeof listeningWork>;

/**
 * 1文ずつ 3段階で 聞く（docs/design/16_社長の話.md）。絵の 問題の 1まい。
 * 絵は image（public からの 道）・cup（信頼の コップの 水の 量を 左から 順に）・clock（時計と 小さな 印）・icons（絵文字を ならべる）の どれか 1つ。
 * label は 学生には 出さない（訳を 見せない）。先生の 画面の 答えと、読み上げの 代わりの 文（alt）に 使う。
 */
export const linePictureOption = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    label: learnerText,
    /**
     * 本物の 絵（Antigravity で 作って 置く。docs/codex/社長の話の絵.md）。まだ 無い ときは
     * draft（仮の 絵）、それも 無ければ cup・clock・icons を 出す。
     */
    image: listeningImage.optional(),
    /** 仮の 絵（3D の 写真・今 ある 絵）。image が 置かれるまで 出す。 */
    draft: listeningImage.optional(),
    cup: z.array(z.number().int().min(0).max(100)).min(1).max(3).optional(),
    clock: z
      .string()
      .regex(/^\d{1,2}:\d{2}$/)
      .optional(),
    icons: z.array(z.string().min(1)).min(1).max(6).optional(),
  })
  .refine(
    (o) => [o.image, o.cup, o.clock, o.icons].filter((x) => x !== undefined).length >= 1,
    "絵（image・cup・clock・icons）の どれかを 書く",
  );
export type LinePictureOption = z.infer<typeof linePictureOption>;

export const lineWork = z.object({
  /** 意味に 合う 絵を 3まいから えらぶ（同じ 文を 聞いて）。 */
  picture: z.object({
    options: z.array(linePictureOption).length(3),
    answer: z.string(),
  }),
  /** 行動で 答える（意味の ある 文だけ）。 */
  action: z
    .object({
      question: learnerText,
      options: z.array(z.object({ text: learnerText, correct: z.boolean().optional() })).min(2),
      ok: learnerText,
      ng: learnerText,
    })
    .optional(),
});
export type LineWork = z.infer<typeof lineWork>;

export const listeningLines = z.object({
  /** 絵の 問題が 開く 割合（%。これを こえたら）。先生の パスワードでも 開く。 */
  unlockRate: z.number().int().min(1).max(99),
  /** 信頼の コップを 出す 文（0 から）。 */
  cupAt: z.number().int().min(0).optional(),
  /** チャレンジの 言葉（N5 を こえる。文に 出て きたら ヒントの 札を 出す）。 */
  challenge: z.array(z.object({ word: learnerText, en: z.string() })).default([]),
  /** 台本と 同じ 数・同じ 順。 */
  works: z.array(lineWork).min(1),
});
export type ListeningLines = z.infer<typeof listeningLines>;

export const listeningFile = z.object({
  $comment: z.string().optional(),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  focus: learnerText,
  participants: z
    .array(z.object({ id: z.string(), name: learnerText.optional(), voice: z.string().optional() }))
    .min(1),
  script: z.array(z.object({ speaker: z.string(), text: learnerText })).min(1),
  keywords: z.array(z.string().min(1)).min(1),
  preOpen: z.array(z.string().min(1)).default([]),
  /** [字, 読み]。数字・英字の、聞くとき だけの 読み。 */
  sounds: z.array(z.tuple([z.string().min(1), z.string().regex(/^[ぁ-ゖー]+$/)])).default([]),
  revealGoal: z.number().int().min(1).max(100),
  check: z.object({ minLength: z.number().int().min(1), maxMiss: z.number().int().min(1) }),
  glossary: z.array(z.object({ word: learnerText, en: z.string() })).default([]),
  works: z.array(listeningWork).default([]),
  /** 1文ずつ 3段階で 聞く（あれば panel「listening-lines」で 使う）。 */
  lines: listeningLines.optional(),
  memo: z.object({ id: z.string(), title: learnerText, text: learnerText }),
});
export type ListeningFile = z.infer<typeof listeningFile>;
// ── お客さまとの ミーティング（質問の 時間。content/meetings/*.json。設計 03_ステージ2.md §4） ──

const keywordList = z.array(z.string().min(1));

/** ホワイトボードの「？」カード（必ず 聞く こと）と、かくれた ボーナス。 */
export const meetingCard = z.object({
  id: z.string(),
  icon: z.string(),
  label: learnerText,
  en: z.string(),
  /** お客さまの 答え（カードの 文が 正）。 */
  secret: learnerText,
  /** ホワイトボードに 入る 短い 答え。 */
  short: learnerText,
  /** 質問の 見かたの キーワード（学生は 見ない）。 */
  keywords: keywordList.min(1),
  /** お客さまの 返事の 中の 印（学生は 見ない）。 */
  markers: keywordList,
  frame: learnerText.optional(),
  example: learnerText.optional(),
  praise: learnerText.optional(),
});
export type MeetingCard = z.infer<typeof meetingCard>;

/** 上級（03_ステージ2.md §9-1）: カードごとの 1回目の 答えと 深掘りの 形。2回目の 答えは カードの secret。 */
export const meetingAdvCard = z.object({
  /** reason = 理由を 聞く ／ confirm = あいまいな 答えを 確かめる。 */
  kind: z.enum(["reason", "confirm"]),
  /** 山本社長の 1回目の 答え（短い・あいまい）。 */
  first: learnerText,
  /** 深掘りに 要る 言葉（どれか 1つ。学生は 見ない）。 */
  need: keywordList.min(1),
});
export type MeetingAdvCard = z.infer<typeof meetingAdvCard>;

const byKind = z.object({ reason: learnerText, confirm: learnerText });

/** 議事録の 欄（03_ステージ2.md §9-4）。 */
export const minutesFieldId = z.enum(["decided", "open", "next"]);
export type MinutesFieldId = z.infer<typeof minutesFieldId>;

export const meetingMinutes = z.object({
  title: learnerText,
  /** AI に わたす 場面の 説明（英語。学生は 読まない）。 */
  context: z.string(),
  fields: z
    .array(
      z.object({
        id: minutesFieldId,
        label: learnerText,
        /** 欄の 説明（書く 助けは これだけ。文の 型・お手本は 出さない）。 */
        help: learnerText,
        /** AI への 問い（英語）。 */
        check: z.string(),
        /** 欄が ✕・△の ときに 次に する こと。 */
        fix: z.object({ missing: learnerText, partial: learnerText }),
      }),
    )
    .length(3),
  /** 開いた カードの 事実の 言葉（決まった こと）。 */
  facts: z.record(z.string(), keywordList.min(1)),
  /** 半分・開いて いない カードの 言葉（まだ 決まって いない こと）。 */
  cardWords: z.record(z.string(), keywordList.min(1)),
  /** ミーティングの おわりに 山本社長が 台本で「相談中」と 言う こと（undecided の id。メモに いつも 出す）。 */
  said: z.array(z.string()),
  /** まだ 決まって いない ことの 言葉（写真・相談中 など）。 */
  openWords: keywordList.min(1),
  /** 次に する ことの 言葉（来週・メール・返事 など）。 */
  nextWords: keywordList.min(1),
  /** です・ます で 書いて いない ときの 次に する こと。 */
  politeFix: learnerText,
  memoTitle: learnerText,
});
export type MeetingMinutes = z.infer<typeof meetingMinutes>;

export const meetingAdv = z.object({
  cards: z.record(z.string(), meetingAdvCard),
  /** どの 形でも 通す 深掘りの 言葉（「もう 少し くわしく」）。 */
  always: keywordList,
  /** 深掘りに 要る 言葉が 無い ときの 山本社長の 返事。 */
  again: learnerText,
  /** 1回目の 答えの あとに 出す 次に する こと。 */
  next: byKind,
  /** カードが 開いた ときの ひとこと。 */
  opened: byKind,
  /** 深掘りに 要る 言葉が 無い ときの ひとこと。 */
  miss: byKind,
  /** 2回 続けて 入らなかった ときの ひとこと。 */
  handoff: learnerText,
  /** 結果の 画面の 見出し（まだ はっきり して いない こと）。 */
  halfTitle: learnerText,
  minutes: meetingMinutes,
});
export type MeetingAdv = z.infer<typeof meetingAdv>;

export const meetingFile = z.object({
  $comment: z.string().optional(),
  id: z.string(),
  title: learnerText,
  client: z.object({ id: z.string(), name: learnerText, role: learnerText, voice: z.string() }),
  slots: z.number().int().positive(),
  minutesPerSlot: z.number().int().positive(),
  opening: learnerText,
  persona: z.string(),
  known: z.array(
    z.object({
      id: z.string(),
      icon: z.string(),
      label: learnerText,
      answer: learnerText,
      keywords: keywordList.min(1),
    }),
  ),
  cards: z.array(meetingCard).min(1),
  bonus: z.array(meetingCard),
  undecided: z.array(
    z.object({
      id: z.string(),
      icon: z.string(),
      label: learnerText,
      keywords: keywordList.min(1),
    }),
  ),
  replies: z.object({
    known: learnerText.refine((s) => s.includes("%answer%"), "%answer% が 要る"),
    undecided: learnerText,
    offTopic: learnerText,
    unclear: learnerText,
  }),
  /** お客さまの 返事が どれに あたるかの 印（カードの markers が 当たらない とき）。 */
  replyMarkers: z.object({
    known: keywordList,
    undecided: keywordList,
    offTopic: keywordList,
    unclear: keywordList,
  }),
  /** 深い 質問の 印（なぜ・どうして・どんな など）。 */
  deepMarkers: keywordList,
  feedback: z.object({
    new: learnerText,
    bonus: learnerText,
    known: learnerText,
    unclear: learnerText,
    offTopic: learnerText,
    undecided: learnerText,
    deep: learnerText,
  }),
  lesson: z.object({
    title: learnerText,
    lead: learnerText,
    tips: z.array(
      z.object({ id: z.string(), icon: z.string(), title: learnerText, text: learnerText }),
    ),
    prompt: learnerText,
    examples: z.array(
      z.object({
        id: z.string(),
        who: z.string(),
        text: learnerText,
        good: z.boolean(),
        tip: z.string(),
        reason: learnerText,
        /** 上級: 新人の 返事の 前の 山本社長の 文。 */
        before: learnerText.optional(),
      }),
    ),
  }),
  result: z.object({
    stars: z.tuple([z.number().int(), z.number().int(), z.number().int()]),
    allFound: learnerText,
    someLeft: learnerText,
    memoTitle: learnerText,
  }),
  /** 質問の 例と、当たるはずの カード・結果（単体テスト）。 */
  tests: z.array(
    z.object({
      say: z.string(),
      card: z.string().optional(),
      result: z.enum(["new", "bonus", "known", "undecided", "offTopic", "unclear"]).optional(),
    }),
  ),
  /** 上級の 決まり（あれば 上級の 形。03_ステージ2.md §9）。 */
  adv: meetingAdv.optional(),
});
export type MeetingFile = z.infer<typeof meetingFile>;

// ── テスター業務（バグ報告。academy の houkoku_bug_quiz を 3D 体験へ） ────

export const bugTask = z.object({
  id: z.string(),
  /** 画面の 名前（学生が 読む）。 */
  screen: learnerText,
  /** public/ からの 相対パス（例: "tools/bug_report/site1-food-order/app.html"）。 */
  site: z.string().regex(/^tools\/bug_report\/[a-z0-9-]+\/app\.html$/),
  /** なぞの カードの 絵（絵文字 1つ）。 */
  icon: z.string().min(1),
  /** どんな 画面かの 説明（なぞの カードの「きまり」。画面の 動きと 見くらべる）。 */
  about: learnerText,
  /** 3段の ヒント（docs/design/12_1日目の流れ.md §1-5・§3）。look.target は bug-<id>。 */
  ladder: hintLadder,
  /** 2段目で 光らせる 所（テストする 画面の 中の CSS セレクタ。テスト画面は iframe なので、パネルが 中に 光を 付ける）。 */
  lookAt: z.string().min(1),
  /** この 画面の 報告の 形。point は 大事な こと 1つ。action・actual・expected は 欄に 出す 文の 型（＿＿ を うめる）。 */
  report: z.object({
    point: learnerText,
    action: learnerText,
    actual: learnerText,
    expected: learnerText,
  }),
  /** 画面に ある バグの 正解情報（model は お手本として 学生も 読む、note は AI 判定用）。 */
  bugs: z
    .array(
      z.object({
        model: learnerText,
        note: z.string().min(1),
      }),
    )
    .min(1),
});
export type BugTask = z.infer<typeof bugTask>;

export const bugTasksFile = z.object({
  $comment: z.string().optional(),
  /** ステージ2 クリアに 必要な 報告の 数（はじめの requiredCount この 画面が 今日の なぞ。残りは「もっと さがす」）。 */
  requiredCount: z.number().int().min(1),
  /** Gemini Live で ヘンディさんが バグ報告を 聞く ときの 指示文（英語）。 */
  hendyPersona: z.string().min(1),
  /** ヘンディさんの 声。 */
  hendyVoice: z.string().min(1),
  /** 3D の オフィスを 歩く 目当て（自分の 席へ・ヘンディさんへ）の 3段の ヒント（docs/design/12_1日目の流れ.md §3-4）。 */
  walk: z.object({
    desk: z.object({ ladder: hintLadder }),
    hendy: z.object({ ladder: hintLadder }),
  }),
  tasks: z.array(bugTask).min(1),
});
export type BugTasksFile = z.infer<typeof bugTasksFile>;

/* ------------------------------------------------------------------ *
 * ライブラリの ゲーム「ウォーターフォール クエスト」（academy から 写した 教材）
 * docs/design/11_ネクストメイクライブラリ.md § ゲーム: ウォーターフォール クエスト。
 * 形は academy の src/content/schema.ts の questSchema と 同じ（写した JSON を 手で 直さないので、こちらが 合わせる）。
 * 読み方は 教材の 中の furigana を 先に 使い、無い 言葉は content/furigana.json を 使う。
 * ------------------------------------------------------------------ */

/** クエストの 1手（4つの えらびかたの うちの 1つ）。critical＝いちばん 良い 手／hit＝良い 手／miss＝外れ。 */
export const questOption = z.object({
  text: learnerText,
  type: z.enum(["critical", "hit", "miss"]),
  /** 隠れリスク（たまった バグ）の 増減。 */
  risk: z.number().int(),
  /** 外した ときの 体力の 減り（連続ミスの 回数を かける）。 */
  hpCost: z.number().int().min(0),
  /** お金の 増減（0 か 負の 数）。 */
  moneyCost: z.number().int().max(0),
  /** えらんだ あとに 必ず 読ませる 説明。 */
  explanation: learnerText,
  /** えらんだ 直後の ひとこと。 */
  resultText: learnerText,
});
export type QuestOption = z.infer<typeof questOption>;

export const questPhase = z.object({
  id: z.number().int().min(1),
  chapter: learnerText,
  name: learnerText,
  desc: learnerText,
  enemy: z.object({
    name: learnerText,
    art: z.enum(["angel", "yamada", "engineer"]),
  }),
  /** 場面の 前の 会話。hero は 遊ぶ 人に 順番で 割り当てる。 */
  dialogue: z
    .array(
      z.object({
        speaker: z.enum(["hero", "god", "yamada", "engineer", "system"]),
        text: learnerText,
      }),
    )
    .default([]),
  question: learnerText,
  options: z.array(questOption).length(4),
});
export type QuestPhase = z.infer<typeof questPhase>;

export const questFile = z
  .object({
    kind: z.literal("quest"),
    id: z.string().regex(/^[a-z0-9_-]+$/),
    title: learnerText,
    description: learnerText,
    focus: learnerText,
    budgetBase: z.number().int().positive().default(2000),
    budgetPerMember: z.number().int().min(0).default(500),
    turnCostPerMember: z.number().int().min(0).default(5),
    startHp: z.number().int().positive().default(100),
    phases: z.array(questPhase).min(1),
    /** この 教材だけの 読み方（content/furigana.json より 先に 使う）。 */
    furigana: z.array(furiganaEntry).optional(),
  })
  .superRefine((quest, ctx) => {
    // 1場面に critical 1つと hit 1つ。どちらかが 欠けると その 場面から 出られない（academy と 同じ 検査）
    quest.phases.forEach((phase, i) => {
      const count = (type: string) => phase.options.filter((o) => o.type === type).length;
      if (count("critical") !== 1 || count("hit") !== 1) {
        ctx.addIssue({
          code: "custom",
          path: ["phases", i, "options"],
          message: `場面 ${phase.id}: critical と hit を 1つずつ 置く（いまは critical ${count("critical")} / hit ${count("hit")}）`,
        });
      }
    });
  });
export type Quest = z.infer<typeof questFile>;

/* ------------------------------------------------------------------ *
 * ネクストメイクライブラリ（docs/design/11_ネクストメイクライブラリ.md）。
 * academy から scripts/sync_academy.mjs で 写した まんがと 読みもの。形は 写す ときに 画面に 要る ものだけに しぼる。
 * 読み方は academy の 形（教材ごとの furigana）の まま 持つ（かたかなの 読みも ある ので、ここでは 字の 種類を 見ない）。
 * ------------------------------------------------------------------ */
const libraryReading = z.tuple([z.string().min(1), z.string().min(1)]);
const libraryImage = z.object({ src: z.string().min(1) });
const libraryVocab = z.object({
  term: z.string().min(1),
  reading: z.string().min(1),
  meaning: z.string().min(1),
  en: z.string().optional(),
});

export const libraryMangaFile = z.object({
  kind: z.literal("manga"),
  id: z.string().regex(/^[a-z0-9_-]+$/),
  format: z.enum(["yonkoma", "story"]),
  title: z.string().min(1),
  description: z.string().min(1),
  speechInImage: z.boolean(),
  characters: z.array(
    z.object({ id: z.string().min(1), name: z.string().min(1), role: z.string() }),
  ),
  furigana: z.array(libraryReading),
  vocab: z.array(libraryVocab),
  pages: z
    .array(
      z.object({
        title: z.string().optional(),
        note: z.string().optional(),
        panels: z
          .array(
            z.object({
              size: z.enum(["normal", "wide", "tall", "page"]),
              image: z.string().min(1).optional(),
              caption: z.string().optional(),
              lines: z.array(z.object({ speaker: z.string().min(1), text: z.string().min(1) })),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
export type LibraryManga = z.infer<typeof libraryMangaFile>;

const libraryCard = z.object({
  icon: z.string().optional(),
  label: z.string().optional(),
  title: z.string().min(1),
  text: z.string().optional(),
  items: z.array(z.string()).optional(),
  image: libraryImage.optional(),
});

export const libraryBlock = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("heading"),
    level: z.union([z.literal(2), z.literal(3)]),
    text: z.string(),
  }),
  z.object({ kind: z.literal("paragraph"), text: z.string() }),
  z.object({
    kind: z.literal("image"),
    src: z.string().min(1),
    caption: z.string().optional(),
    size: z.enum(["normal", "wide"]).optional(),
  }),
  z.object({ kind: z.literal("callout"), tone: z.enum(["point", "care"]), text: z.string() }),
  z.object({ kind: z.literal("list"), items: z.array(z.string()).min(1) }),
  z.object({
    kind: z.literal("steps"),
    items: z.array(z.string()).min(1),
    images: z.array(libraryImage.nullable()).optional(),
  }),
  z.object({ kind: z.literal("vocab"), items: z.array(libraryVocab).min(1) }),
  z.object({
    kind: z.literal("link"),
    to: z.string().regex(/^(manga|article)\/[a-z0-9_-]+$/),
    label: z.string(),
  }),
  z.object({
    kind: z.literal("extlink"),
    url: z.string().url(),
    label: z.string(),
    note: z.string().optional(),
  }),
  z.object({
    kind: z.literal("characters"),
    items: z
      .array(
        z.object({
          name: z.string(),
          role: z.string(),
          note: z.string(),
          image: z.string().optional(),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal("hero"),
    eyebrow: z.string().optional(),
    title: z.string(),
    lead: z.string().optional(),
    note: z.string().optional(),
    image: libraryImage.optional(),
  }),
  z.object({
    kind: z.literal("cards"),
    tone: z.enum(["plain", "dark", "step"]).default("plain"),
    columns: z.number().int().min(2).max(5).optional(),
    reveal: z.boolean().optional(),
    items: z.array(libraryCard).min(1),
  }),
  z.object({
    kind: z.literal("missions"),
    items: z
      .array(
        z.object({
          badge: z.string().optional(),
          title: z.string(),
          where: z.string().optional(),
          points: z.array(z.string()).min(1),
          hint: z.string().optional(),
          note: z.string().optional(),
          focus: z.boolean().optional(),
          image: libraryImage.optional(),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal("compare"),
    before: z.object({ title: z.string(), lines: z.array(z.string()).min(1) }),
    after: z.object({ title: z.string(), lines: z.array(z.string()).min(1) }),
  }),
  z.object({
    kind: z.literal("banner"),
    tone: z.enum(["goal", "message", "quote"]).default("message"),
    icon: z.string().optional(),
    title: z.string().optional(),
    text: z.string(),
    badges: z.array(z.string()).optional(),
  }),
]);
export type LibraryBlock = z.infer<typeof libraryBlock>;

export const libraryArticleFile = z.object({
  kind: z.literal("article"),
  id: z.string().regex(/^[a-z0-9_-]+$/),
  title: z.string().min(1),
  description: z.string().min(1),
  furigana: z.array(libraryReading),
  blocks: z.array(libraryBlock).min(1),
});
export type LibraryArticle = z.infer<typeof libraryArticleFile>;

const libraryShelfItem = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  cover: z.string().nullable(),
  furigana: z.array(libraryReading),
});
export const libraryIndexFile = z.object({
  $comment: z.string().optional(),
  manga: z.array(libraryShelfItem.extend({ panels: z.number().int().min(1) })),
  articles: z.array(libraryShelfItem),
});
export type LibraryIndex = z.infer<typeof libraryIndexFile>;

/**
 * まんがの コマの 四角（scripts/detect_manga_frames.mjs が 作る。手で 直さない。
 * docs/design/11_ネクストメイクライブラリ.md §10）。四角は [x, y, 幅, 高さ]（絵の 幅・高さに 対する 割合）。
 */
const frameRect = z
  .tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().gt(0), z.number().gt(0)])
  .refine(([x, y, w, h]) => x + w <= 1.0001 && y + h <= 1.0001, "絵の 外に はみ出して いる");
export const libraryFramesFile = z.object({
  $comment: z.string().optional(),
  rules: z.record(z.string(), z.number()),
  images: z.record(
    z.string(),
    z.object({
      w: z.number().int().positive(),
      h: z.number().int().positive(),
      frames: z.array(frameRect).min(1),
      fixed: z.literal(true).optional(),
    }),
  ),
});
export type LibraryFrames = z.infer<typeof libraryFramesFile>;

/** 機械で 取れない ページの 直し（IT Quest が 持つ。理由を 1行）。 */
export const libraryFramesFixFile = z.object({
  $comment: z.string().optional(),
  pages: z.record(
    z.string(),
    z.object({ reason: z.string().min(1), frames: z.array(frameRect).min(1) }),
  ),
});

/**
 * まんがの 演出の 表（IT Quest が 持つ。目で 見て 書く）。
 * まんが id → 読む 単位（ページ。1コマ 1枚の 絵なら その コマ）→ 行ごとの コマの 番号（null は ページ 全体）。
 */
export const libraryDirectionFile = z.object({
  $comment: z.string().optional(),
  manga: z.record(z.string(), z.array(z.array(z.number().int().min(0).nullable()))),
});
export type LibraryDirection = z.infer<typeof libraryDirectionFile>;
// ── スキルシート（content/skillsheet.json。docs/design/12_スキルシートと面接.md §7） ──

/** スキルの 星: 1 = ★ 勉強して います・3 = ★★★ できます。 */
export const skillLevel = z.union([z.literal(1), z.literal(3)]);
export type SkillLevel = z.infer<typeof skillLevel>;

const skillFieldId = z.enum(["skill", "keiken", "tokui", "pr"]);
export type SkillFieldId = z.infer<typeof skillFieldId>;

/** 見本・仮の 中身の スキル（kind の 種類の id の 札に、星 level）。 */
const skillPick = z.object({ kind: z.string(), id: z.string(), level: skillLevel });

/**
 * スキルシートの 画面の データ。見本（奥田さん）・書く 欄の 型と ヒント・経験の カード・判定の ことば。
 * 学生が 書いた 中身は 端末に だけ 保存する（src/lib/skillsheet.ts。DB には 送らない）。
 * 文の 見本（答え）は 置かない。型（frame）だけ（必ず守るルール3）。
 */
export const skillsheetFile = z.object({
  $comment: z.string().optional(),
  /** スキルの 欄（§7-2 の 1）。種類ごとの 札と、自分で 足す 札。 */
  skills: z.object({
    /** 欄の 上の 1文。 */
    lead: learnerText,
    /** 種類（タブ）。1画面に 出すのは 1つの 種類だけ。 */
    kinds: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          name: learnerText,
          icon: z.string().min(1),
          /** 札（言語・ツールの 名前は 英語の まま）。 */
          items: z
            .array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), name: learnerText }))
            .min(2),
        }),
      )
      .min(1),
    /** 自分で 名前を 書いて 足す 札（max 個まで・名前は maxLength 字まで）。 */
    custom: z.object({
      name: learnerText,
      icon: z.string().min(1),
      /** 紙の 上の 行の 名前。 */
      paperName: learnerText,
      lead: learnerText,
      /** 書く 所に うすく 出す 例（ふりがなを 付けられない ので 漢字を 使わない）。 */
      placeholder: learnerText.refine((s) => !/\p{Script=Han}/u.test(s), "漢字を 使わない"),
      max: z.number().int().min(1),
      maxLength: z.number().int().min(1),
    }),
  }),
  /** 星の 意味（★ と ★★★）。 */
  levels: z.object({ study: learnerText, can: learnerText }),
  /** 4つの 欄の 名前と、見本を 読む ときの 説明（1文）。 */
  fields: z
    .array(z.object({ id: skillFieldId, name: learnerText, explain: learnerText }))
    .length(4),
  /** 奥田さんの 見本（V3）。 */
  example: z.object({
    skills: z.array(skillPick).min(1),
    keiken: z.array(learnerText).min(1),
    tokui: z.array(learnerText).min(1),
    pr: z.array(learnerText).min(1),
  }),
  /** 経験の カード。when の ステージの どれかを 終えた 人に 出す（無ければ だれにでも 出る）。 */
  keiken: z.object({
    lead: learnerText,
    max: z.number().int().min(1),
    cards: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          icon: z.string().min(1),
          text: learnerText,
          when: z.array(z.string().min(1)).min(1).optional(),
        }),
      )
      .min(2),
  }),
  /** 得意な こと（1文。書く）。 */
  tokui: z.object({
    lead: learnerText,
    frames: z.array(learnerText).min(1),
    /** ことばの ヒント（押しても 文は 入らない）。 */
    hints: z.array(z.object({ icon: z.string().min(1), text: learnerText })).min(1),
    /** どれか 1つ 要る ことば。 */
    keywords: z.array(z.string().min(1)).min(1),
    /** この 字の 数より 長い こと（空白・句読点は 数えない）。 */
    longer: z.number().int().min(1),
    miss: learnerText,
    /** AI に たずねる こと（英語。学生は 読まない）。 */
    check: z.string().min(1),
  }),
  /** 自己PR（「1文で」か「3文で」を 自分で 選ぶ。書く）。 */
  pr: z.object({
    lead: learnerText,
    one: z.object({ frame: learnerText }),
    three: z.array(z.object({ name: learnerText, frame: learnerText })).length(3),
    /** 型の ことば（どれか 1つ 要る）。 */
    keywords: z.array(z.string().min(1)).min(1),
    miss: learnerText,
    check: z.string().min(1),
  }),
  /** 途中の 場面から 始めた 人の 仮の 中身（書いて いない ときだけ 使う）。 */
  defaults: z.object({
    skills: z.array(skillPick).min(1),
    keiken: z.array(z.string()).min(1),
    tokui: learnerText,
    pr: z.array(learnerText).min(1),
  }),
});
export type SkillsheetData = z.infer<typeof skillsheetFile>;

// ── 服装の きまりの 謎解き（content/dress-code.json。docs/design/12_1日目の流れ.md §1-2） ──

export const dressCodeFile = z.object({
  $comment: z.string().optional(),
  /** きまりの 表（ヘンディさんの 話。絵文字と 短い 文）。 */
  rules: z
    .array(
      z.object({
        id: z.string(),
        icon: z.string(),
        when: learnerText,
        wear: learnerText,
        ng: z.boolean().optional(),
      }),
    )
    .min(2),
  /** 服の カード。 */
  cards: z.array(z.object({ id: z.string(), icon: z.string(), label: learnerText })).min(3),
  /** カレンダーの 日。ok は 置いて よい カード、why は まちがえた ときの 1文。 */
  days: z
    .array(
      z.object({
        id: z.string(),
        date: learnerText,
        icon: z.string(),
        what: learnerText,
        ok: z.array(z.string()).min(1),
        why: learnerText,
      }),
    )
    .min(2),
  ladder: hintLadder,
  /** 理由を 1文で 書く（書く 練習。選ぶ 形に しない）。 */
  write: z.object({
    day: z.string(),
    prompt: learnerText,
    /** どれか 1つが 入って いれば 正解（キーが 無くても 動く 判定）。 */
    keys: z.array(z.string()).min(1),
    /** 文の 型（初級の 助け。答えの 全文は 書かない）。 */
    pattern: learnerText,
    ng: learnerText,
    ok: learnerText,
  }),
  /** 💡の 練習（入社式の 授業の 受け方）。 */
  hintQuiz: z.object({
    question: learnerText,
    /** 見る 物（お知らせの 小さな カード。id は 2段目で 光らせる 所）。 */
    card: z.array(z.object({ id: z.string(), text: learnerText })).min(1),
    options: z.array(learnerText).min(2),
    answer: z.number().int().min(0),
    ladder: hintLadder,
  }),
});
export type DressCode = z.infer<typeof dressCodeFile>;

// ── 行き方を 調べる（content/commute.json。docs/design/21_行き方を調べる.md） ──

const hm = z.string().regex(/^\d{1,2}:\d{2}$/);
export const commuteFile = z.object({
  $comment: z.string().optional(),
  /** 地図の 画面の 名前（アプリの 中の 名前。本物の 地図の サービスの 名前は 使わない）。 */
  app: z.string(),
  /** 入社式が 始まる 時刻。 */
  start: hm,
  /** 着きたい 時刻（始まる 15分 前）。これより おそく 着くと「おそい」。 */
  target: hm,
  /** 家から 乗る 駅の ホームまで 歩く 分。 */
  walkHome: z.number().int().min(0),
  /** 降りる 駅から 会社の 会場まで 歩く 分。 */
  walkOffice: z.number().int().min(0),
  /** 乗りかえで 歩く 分。 */
  transfer: z.number().int().min(0),
  /** 乗る 駅・乗りかえる 駅・降りる 駅（content/metro.json の 駅の id）。 */
  home: z.string(),
  change: z.string(),
  office: z.string(),
  /** 乗る 電車（順に）。first から every 分 ごとに 出る。ride は 乗って いる 分。 */
  legs: z
    .array(
      z.object({
        line: z.string(),
        from: z.string(),
        to: z.string(),
        direction: learnerText,
        first: hm,
        every: z.number().int().min(1),
        ride: z.number().int().min(1),
      }),
    )
    .min(1),
  /** 地図に 出す 駅（押せる 印）。 */
  pins: z.array(z.string()).min(2),
  /** 家を 出る 時間の 札。 */
  leaveOptions: z.array(hm).min(2),
});
export type CommuteData = z.infer<typeof commuteFile>;

// ── 1日の 時計（content/day-clock.json。docs/design/12_1日目の流れ.md §7-2） ──

export const dayClockFile = z.object({
  $comment: z.string().optional(),
  days: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        /** 日の 名前（content/ui.json の キー。例「1日目」）。 */
        dayKey: z.string(),
        /** この 日に 並べる エリア（stage-order.ts の AREAS の id）。並びは STAGE_ORDER の 順。 */
        areas: z.array(z.string()).min(1),
        /** ステージ（保存の id）ごとの 時刻（H:MM・24時間）・絵（public/img/ui/flow/ の 名前）・短い 題（ui.json の キー）。 */
        steps: z.record(
          z.string(),
          z.object({
            time: z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/),
            img: z.string().regex(/^[a-z-]+$/),
            labelKey: z.string(),
          }),
        ),
      }),
    )
    .min(1),
});
export type DayClockData = z.infer<typeof dayClockFile>;

// ── 入社式の 自己紹介（content/jiko.json。docs/design/17_自己紹介.md） ──

const jikoCard = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  word: learnerText,
  icon: z.string().min(1),
  /** 本物の 絵（public/ からの 場所）。無い 間は draft → icon。 */
  image: z.string().regex(/^img\/jiko\/[a-z0-9-]+\.webp$/),
  draft: z.string().optional(),
});
const jikoField = z.object({
  label: learnerText,
  kind: z.enum(["text", "card"]),
  /** 例（入れる 所の うすい 字）。 */
  example: learnerText,
  /** card の ときの カードの 組（cards の キー）。 */
  cards: z.string().optional(),
  /** text の ときの 例の 札（押すと 入る。書きかえて よい）。 */
  chips: z.array(learnerText).optional(),
});
export const jikoFile = z.object({
  $comment: z.string().optional(),
  /** 最初と 最後の 文（全員 同じ）。 */
  open: learnerText,
  close: learnerText,
  questions: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z]+$/),
        /** ヘンディさんが 聞く 文（準備の 画面にも 出す）。 */
        ask: learnerText,
        sub: learnerText.optional(),
        /** テンプレートの 文。%a%・%b% に 答えが 入る。 */
        template: learnerText,
        a: jikoField,
        b: jikoField.optional(),
      }),
    )
    .length(5),
  cards: z.record(z.string(), z.array(jikoCard).min(3)),
  hendy: z.object({ reactions: z.array(learnerText).min(1), end: learnerText, again: learnerText }),
  listen: z.object({
    food: learnerText,
    place: learnerText,
    like: learnerText,
    write: learnerText,
  }),
});
export type JikoData = z.infer<typeof jikoFile>;
export type JikoCard = z.infer<typeof jikoCard>;

// ── 単語 セットと 単語 テスト（content/word-sets.json。docs/design/04_ことばと読む補助.md §12） ──

export const wordSetEntry = z.object({
  /** content/words.json の ことばの id。 */
  id: z.string(),
});

export const wordSet = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 「第1週」など。 */
  label: learnerText,
  /** セットの 題（「会社と あいさつ」など）。 */
  title: learnerText,
  /** どの ケースの ことばか（「入社の 日」など）。 */
  case: learnerText,
  /** 単語 テストの 番号。 */
  test: z.number().int().min(1),
  words: z.array(wordSetEntry).length(20),
  /** 意味の 問題で いっしょに ならべない 組（英語が 近い）。 */
  apart: z.array(z.array(z.string()).min(2)).optional(),
});
export type WordSet = z.infer<typeof wordSet>;

export const wordSetsFile = z.object({
  $comment: z.string().optional(),
  sets: z.array(wordSet).min(1),
});

// ── お客さまの 会社（content/clients.json。仮の 名前を 1か所に。docs/design/19_案件の構成.md §18） ──

export const clientsFile = z.object({
  $comment: z.string().optional(),
  clients: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        /** 会社の 名前（ここだけに 書く。ほかの 文は %client%）。 */
        name: learnerText,
        about: learnerText,
        /** 担当の 人（content/characters.json の id）。 */
        contact: z.string(),
        url: z.string().regex(/\.example$/),
      }),
    )
    .min(1),
});
export type ClientsFile = z.infer<typeof clientsFile>;

// ── 受託：要件定義の 前半（content/youken.json。docs/design/19_案件の構成.md §18） ──

const clock = z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/);
export const youkenField = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: learnerText,
  /** min = 時間と 分で 入れる（答えは 分）・yen = 円。 */
  kind: z.enum(["min", "yen"]),
  answer: z.number().int().min(0),
  fix: learnerText,
});
export const youkenPerson = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  who: learnerText,
  lead: learnerText,
  /** 上級（「もっと やる」を 押した 人だけ）。 */
  advanced: z.boolean().optional(),
  /** 1週間 40時間を こえた 分も 割増に する。 */
  weekly: z.boolean().optional(),
  days: z
    .array(
      z.object({
        label: learnerText,
        shifts: z.array(z.tuple([clock, clock])).min(1),
        breaks: z.array(z.tuple([clock, clock])),
      }),
    )
    .min(1),
  fields: z.array(youkenField).min(1),
  ladder: hintLadder,
});
export type YoukenPerson = z.infer<typeof youkenPerson>;
export type YoukenField = z.infer<typeof youkenField>;

export const youkenFile = z.object({
  $comment: z.string().optional(),
  mail: z.object({
    from: learnerText,
    address: z.string().regex(/@[a-z0-9.-]+\.example$/),
    to: learnerText,
    date: learnerText,
    subject: learnerText,
    body: z.array(learnerText).min(3),
  }),
  kotoba: z.object({
    need: z.number().int().min(1),
    frame: learnerText,
    /** 判定の 字（形「〜の ことです。」の「こと」・終わり・「これは」で 始まっても よい）。学生は 読まない。 */
    must: z.string().min(1),
    ends: z.array(z.string().min(1)).min(1),
    self: z.array(z.string().min(1)),
    ok: learnerText,
    fixForm: learnerText,
    fixWord: learnerText,
    fixMeaning: learnerText,
    fixSame: learnerText,
    items: z
      .array(
        z.object({
          /** content/words.json の id。 */
          id: z.string(),
          word: learnerText,
          alias: z.array(z.string()).optional(),
          keys: z.array(z.string().min(1)).min(1),
        }),
      )
      .min(2),
    ladder: hintLadder,
  }),
  rule: z.object({
    title: learnerText,
    rows: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          head: learnerText,
          lines: z.array(learnerText).min(1),
        }),
      )
      .min(1),
    questions: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          ask: learnerText,
          options: z.array(learnerText).min(2),
          answer: z.number().int().min(0),
          ok: learnerText,
          fix: learnerText,
          ladder: hintLadder,
        }),
      )
      .length(5),
  }),
  keisan: z.object({
    jikyu: z.number().int().positive(),
    zentei: z.array(learnerText).min(1),
    weekly: learnerText,
    people: z.array(youkenPerson).min(4),
    matome: z.object({
      people: z.array(z.string()).min(1),
      title: learnerText,
      lead: learnerText,
      note: learnerText,
    }),
    shitsumon: z.object({
      ask: learnerText,
      frame: learnerText,
      keys: z.array(z.string().min(1)).min(1),
      ok: learnerText,
      fixForm: learnerText,
      fixKey: learnerText,
      ladder: hintLadder,
    }),
  }),
  memo: z.object({
    kizuki: z.number().int().min(1),
    min: z.number().int().min(1),
    boxes: z
      .array(
        z.object({ id: z.string().regex(/^[a-z0-9-]+$/), label: learnerText, help: learnerText }),
      )
      .length(5),
    okKizuki: learnerText,
    okShitsumon: learnerText,
    fixShort: learnerText,
    fixAsk: learnerText,
    fixSame: learnerText,
    ladder: hintLadder,
  }),
});
export type YoukenData = z.infer<typeof youkenFile>;
