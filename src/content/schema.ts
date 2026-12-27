import { z } from "zod";
import { idsOf, type PartId, type PartKind } from "../three/avatar/catalog";
import { WEAR_KINDS, YUKATA_COLOR_IDS, type WearKind, type YukataColor } from "./wear-kinds";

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
  /** 3D で 手がかりから 自分で 判断する 所だけ、3段目を 押してから 出す。 */
  nearOnRequest: z.boolean().optional(),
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
  /** ネオンモールの 森さん（木村さんの チームの 若い 人。架空。社員食堂で 同じ テーブル。docs/design/19_案件の構成.md §2）。 */
  "mori",
  /** りさ先生（女性の 少し 高めの 可愛らしい 声。tomy さん 2026-12-10）。 */
  "teacher",
  /** 郵便の 配達の 人（名前の 無い 人。不在票と 再配達の ステージ）。 */
  "haitatsu",
  /** 観光の 案内の 人（名前の 無い 人。奈良公園・神戸の 北野。docs/design/13_週ごとの並び.md §15・§16）。 */
  "guide",
  /** 不動産屋の 人（名前の 無い 人。部屋を 借りる ステージ。docs/design/25_生活のステージ2.md）。 */
  "fudosan",
  /** よく 行く パン屋の 店長（名前の 無い 人。受託の 要件定義の はじめ。docs/design/16_社長の話.md §12）。 */
  "panya",
  /** 健康診断の 検査の 人（名前の 無い 人。docs/design/25_生活のステージ2.md）。 */
  "kensa",
  /** 同期の 田中さん（架空の ネクストメイクの 社員。帰社日。docs/design/19_案件の構成.md §14）。 */
  "tanaka",
  /** お客さま（%client%）の 管理部の 森本さんと、上の 人の 沢田部長（架空。docs/design/19_案件の構成.md §18・§19）。 */
  "morimoto",
  "sawada",
  /** ネオンモールの 原田部長（木村さんの 上の 人。架空。はじめての 日。docs/design/24_レクチャーの時間.md §12-3）。 */
  "harada",
  /** Aoba 青山の 店の 小川店長（架空。予約の ページの 打ち合わせ・電話・公開・ビデオ）。 */
  "ogawa",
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
  /** 会社の エレベーターの 中（帰社日の 夕方。docs/design/29_ネオンモールの仕事.md）。 */
  "shanai-ev",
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
  /** 郵便局の 中（国際郵便を 送る。docs/design/25_生活のステージ2.md §4）。 */
  "yubinkyoku",
  /** 自分の 部屋の ベランダ（台風の 準備。docs/design/25 §4）。 */
  "veranda",
  /** 新幹線の 改札・ホーム・車内（東京へ 出張。docs/design/25 §4）。 */
  "shin-kaisatsu",
  "shin-home",
  "shin-shanai",
  /** 不動産屋（カウンター・間取り図・はじめに 払う お金の 紙。docs/design/25_生活のステージ2.md）。 */
  "fudosan",
  /** 100円ショップ（docs/design/27_買い物と印鑑.md）。 */
  "hyakkin",
  /** はんこの 店（docs/design/27_買い物と印鑑.md）。 */
  "hankoya",
  /** よく 行く パン屋（受託の 要件定義の はじめ。docs/design/16_社長の話.md §12）。 */
  "panya",
  /** 見に 行く 空の 部屋（1K。ステージ1の 家と 同じ 間取り。同上）。 */
  "heya-room",
  /** 健康診断の 会場（受付と 1番〜4番の ブース。同上）。 */
  "kenshin-kaijo",
  /** 帰りの 電車（飲み会の あと。ステージ1の 駅と 電車を 夜に して 使い回す）。 */
  "awaza-night",
  "train-chuo-night",
  "hommachi-night",
  "hommachi-midosuji-night",
  "hommachi-midosuji-last",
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
  /** SES: お客さまの ビルの 1階の ロビー（受付・ゲート・エレベーター。docs/design/13_はじめての日.md §11）。 */
  "neon-lobby",
  /** SES: お客さまの ビルの 30階の オフィス（窓・ルール・ロッカー・自分の 席・資料の 棚。docs/design/13_はじめての日.md §11）。 */
  "neon-office",
  /** SES: お客さまの ビルの 32階の 社員食堂（窓・見本・タッチの 機械・レジ・長い テーブル。docs/design/19_案件の構成.md §2-3）。 */
  "neon-shokudo",
  /** JR 京都駅の 改札の 中（週末の 京都: 停車駅の 表を 読んで 電車を 選ぶ。docs/design/13_週ごとの並び.md §6-1）。 */
  "kyoto-eki",
  /** 稲荷駅の 前から 伏見稲荷大社（大きい 鳥居・手水舎・本殿・千本鳥居・おみやげの 店。§6-1）。 */
  "inari",
  /** 近鉄 大阪難波駅の 改札の 中（週末の 奈良: 特急券を 買う。docs/design/13_週ごとの並び.md §15）。 */
  "nara-eki",
  /** 奈良公園（鹿・注意の 看板・案内の 人・鹿せんべいの 店）と、東大寺の 大仏殿の 中（受付・大仏・数字の 板）。§15。 */
  "nara-koen",
  /** 川の そばの 桜の 公園（はじめての 週末の 花見。§17。公園は 作り物）。 */
  "hanami-koen",
  /** 川の そばの 夏祭りの 広場（屋台・やぐら・花火。§20。祭りは 作り物）。 */
  "matsuri-hiroba",
  /** 初詣の 神社（列・おみくじ・絵馬・休む所。§22。神社は 作り物）。 */
  "hatsumode-jinja",
  "daibutsu",
  /** 大阪の 駅の 通路（週末の 神戸: 阪急・阪神・JR の 入口。§16）。 */
  "kobe-eki",
  /** 神戸の 北野の 丘・南京町・海の 前の 震災の 記録。§16。 */
  "kitano",
  "nankinmachi",
  "meriken",
  /** 大阪城の 入口（門・立て札・石垣の 一部。自社開発 IDO。docs/design/19_案件の構成.md §23）。全体は 現地調査（ido-chosa）で 作る。 */
  "osaka-castle",
  /** 受託 %client%の 夜の 建物の 入口と、事務所の 部屋（Excel の 画面・時計・タイムカード。docs/design/19_案件の構成.md §18）。 */
  "mg-site",
]);
export type SceneId = z.infer<typeof sceneId>;

export const panelId = z.enum([
  "nmchat",
  "avatar",
  "routemap-quiz",
  "commute-guide",
  /** 旧台本用の名前。実装は新しい共通の経路検索画面（任意）を開く。 */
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
  /** テスターが 見つけた バグが 直ったか、直した 画面を 自分で さわって 確かめる（docs/design/09 §2-2）。 */
  "fix-check",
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
  /** はじめての チケット（mode: yomu = チケットから 3つを 書く・genin = 画面と 正しい 結果を くらべて 電卓で 試す・betsu = 別の バグを さがす・wakeru = 見た ことと 考えた ことを 分ける・tsutaeru = 伝える 文を 書く・naosu = いらない 行を 消す・review = レビューを 読む・kekka-machigai / kekka-jibun / kekka-nanimo = 選んだ 結果。content/ticket.json。docs/design/20_はじめてのチケット.md）。 */
  "ticket",
  /** 勤怠の 画面（mode: yomu = 見本の 表を 読む・nyuryoku = 今日の 出勤と 休けいを 入れる・dakoku = 退勤の 機械。content/kintai.json。docs/design/12_1日目の流れ.md §5-4。有給 yukyu では morau = もらえる 月・yotei = 休む 日・shimekiri = 申請の 締め切り・shonin = 承認の 知らせ。content/yukyu.json）。 */
  "kintai",
  /** 3つの 伝え方（mode: wakeru = 前に 書いた 文を 箱に 分ける・namae = 箱の 名前を めくる・matome = 第2週の まとめ・kotoba = 場面で 選んで 書く。content/horenso.json。docs/design/19_案件の構成.md §5）。 */
  "horenso",
  /** 入社式の 自己紹介の 準備（5つの 質問 → 自己紹介の 文。content/jiko.json。docs/design/17_自己紹介.md）。 */
  "jiko-prep",
  /** 自己紹介タイムを 聞く（今 話して いる 人と 問題を 1つ。先生の「次へ 進む」で 進む。docs/design/17_自己紹介.md）。 */
  "jiko-listen",
  /** IDO の スマホの 画面（mode: start = 言葉・国・年 ／ story:<id> = 物語 ／ ticket = 値段と 買う ／ map = 地図 ／ write = どこが 見たいか 1文で 書く。content/ido.json。docs/design/19_案件の構成.md §23-3）。 */
  "ido",
  /** 先輩に 伝える（声で 言う・型を 見て 言う・書く。mode は content/renraku.json の id。docs/design/19_案件の構成.md §3）。 */
  "tsutaeru",
  /** 整理と 見積もり（mode: board = 聞いた カードを 必ず・できれば・あとでに 分ける・kazoeru = ページを 数えて 金額を 見る。content/seiri.json。docs/design/19_案件の構成.md §15）。 */
  "seiri",
  /** ページを 見せる（mode: tsutaeru = 自分の メモを AI に 伝えて ページを 作る・miseru = 山本社長に 見せながら 聞く・naosu = 聞いた 話で 直して OK を もらう・kurabe = 奥田さんの ページと 見くらべる。content/miseru.json。docs/design/26_ページを見せる.md）。 */
  "miseru",
  /** 学生が 自分の ことばで 答える 欄（台本の hanasu が 出す。mode は hanasu の id。docs/design/29_ネオンモールの仕事.md §2）。 */
  "hanasu",
  /** ネオンモールの 仕事の 画面（mode: shashin = 写真の 中を 見る・wakeru = 話して いい ことと 秘密・erabu = 見せる 買い物を 3つ 選ぶ・toosu:<a・b・c・han> = テスト用の レジに 通す・point = 昼ごはんの ポイント・tokei = カードが 無い 時に する こと・tomatta = 止まるまでの 時間・ichipun = エレベーターの 1分。content/neon.json。docs/design/29_ネオンモールの仕事.md）。 */
  "neon",
  /** 予約の ページの 打ち合わせ（mode: kiku = 自分で 聞く・iken = 2人の 意見・owari = 聞いた ことを 確かめる。content/uchiawase.json）。 */
  "uchiawase",
  /** 設計書を 自分で 書く（mode: hyo = 表・mitsumori = 見積もり・kakunin = 社長に 確かめる・ai = AIに わたす・ai-kiku。content/sekkeisho.json）。 */
  "sekkeisho",
  /** ページを 公開する（mode: saiyo:miru・saiyo:kokai・yoyaku:miseru・yoyaku:kokai。content/kokai.json）。 */
  "kokai",
  /** お店からの ビデオ（mode: aoba-mise・naze・aoba-tsugi。content/video.json）。 */
  "video",
  /** 現地調査（ido-chosa）で 選んだ 理由を 1文で 書く（mode: why。docs/design/19_案件の構成.md §24-2）。 */
  "ido-chosa",
  /** 設計書を 読む（mode: yomu = 表を 読む・awanai = チケットと 合わない 所を さがす・shitsumon = チャットで 聞く・naosu = プルリクエストで 直す。content/sekkei.json。docs/design/19_案件の構成.md §16）。 */
  "sekkei",
  /** 資料の 画面（共有フォルダの 仕様書。mode は 「,」で つないだ 手順: pick = 最新を 選ぶ・find:<番号> = 目次で さがす・read:<番号> = 本文を 読んで 確かめる。content/shiryo.json。docs/design/13_はじめての日.md §7）。 */
  /** 資料の 画面（共有フォルダの 仕様書。mode は 「,」で つないだ 手順: pick = 最新を 選ぶ・find:<番号> = 目次で さがす・read:<番号> = 本文を 読んで 確かめる・count:<番号> = レシートを 数える・none:<id> = 書いて いない ことを たしかめる・ver:<版> = 新しい 版を 出す。content/shiryo.json。docs/design/13_はじめての日.md §7）。 */
  "shiryo",
  /** 組み立ての 画面（ブロックを 並べて ポイントの 計算を 作り、テストの 表を 流す。mode は build・kizuku・fix。content/kumitate.json。docs/design/19_案件の構成.md §9-3）。 */
  "kumitate",
  /** 先輩に 伝える（声で 言う・型を 見て 言う・書く。mode は content/renraku.json の id。docs/design/19_案件の構成.md §3）。 */
  "tsutaeru",
  /** ふりかえり（体験の カードを 2つの 箱に 分ける → 1枚の 理由を 書く。mode は content/furikaeri.json の id。docs/design/19_案件の構成.md §14）。 */
  "furikaeri",
  /** 会社の AIと 働く（消す → 頼む → まちがいを 見つけて 直す。mode は content/ai-shigoto.json の id。docs/design/31_AIと働く.md）。 */
  "ai",
  /** チケットを 1人で 進める（mode は「<id>:kiku|tsukuru|dasu」。聞く → コードと テストを 書いて 動かす → した ことを 書く。content/code-shigoto.json。docs/design/32_1人で進める仕事.md）。 */
  "code",
  /** 重なった 仕事の 順番を 決めて、わけを 伝える（mode は content/junban.json の id。docs/design/32_1人で進める仕事.md）。 */
  "junban",
  /** 企画シート（ido-kikaku。mode: story1 = 最初の スポットの 物語だけ ／ story ／ free ／ price ／ shop ／ reward。docs/design/19_案件の構成.md §25）。 */
  "ido-plan",
  /** 社内コンペ（ido-compe。mode: junbi = 発表の 紙を 作る ／ happyo = 発表する ／ shitsumon = 社長の 質問に 答える。docs/design/19_案件の構成.md §26）。 */
  "ido-happyo",
  /** リリースの あと（自分の IDOの 数を 見る kazu・直す 所を 選ぶ naosu。docs/design/19_案件の構成.md §27）。 */
  "ido-release",
  /** 受託：要件定義の 前半（mode: mail = メールを 読んで 言葉を 説明する・rule = 働く 時間の ルールと 読む 確認・keisan = 例の 人で 計算する・memo = 気づいた ことと 質問。content/youken.json。docs/design/19_案件の構成.md §18）。 */
  "youken",
  /** 受託：要件定義の 後半と 見積もり（mode は content/marine.json の works の id。手順を 1つずつ する 画面。docs/design/19_案件の構成.md §19・§20）。 */
  "marine",
  /** 生活の ステージ（国際郵便・台風・出張・年末調整）の 作業の 画面（mode は content/kurashi.json の works の id。docs/design/25_生活のステージ2.md §4）。 */
  "kurashi",
  /** 生活の ステージ2の 紙を 読む・計算する・書く 画面（mode は「ファイル:画面」。例 "heya:madori"。content/seikatsu/*.json。docs/design/25_生活のステージ2.md）。 */
  "seikatsu",
  /** ウォーターフォールの 時間（mode: play = ゲームの 世界の 10の 場面・map = かべの 滝の 地図。content/taki.json。docs/design/24_レクチャーの時間.md）。 */
  "taki",
  /** 先輩が 貸して くれる まんが（mode は content/manga-kashi.json の items の id。読む → 最後の コマを 書く → くらべる → つづき。docs/design/24_レクチャーの時間.md §10）。 */
  "manga",
  /** 印鑑（mode: chumon = 注文書・kakunin = 字を 確かめる・osu = 紙に 押す・yubin = 郵便の 受け取り。docs/design/27_買い物と印鑑.md §4）。 */
  "inkan",
]);
export type PanelId = z.infer<typeof panelId>;

/** ネクマックスの ポーズ。メガネの絵（book）は使わない（tomy さん 2026-11-23）。 */
export const nexmaxPose = z.enum(["guide", "hello", "cheer", "listen", "build"]);

type BeatShape =
  | {
      t: "say";
      who: SpeakerId;
      text: string;
      pose?: z.infer<typeof nexmaxPose>;
      skipIfSpoken?: boolean;
    }
  | {
      t: "objective";
      text: string;
      target?: string;
      arrow?: boolean;
      hints?: string[];
      /** 3段の ヒント。あれば hints の 代わりに 出す。nearOnRequest の ときは 3段目だけ 手動。 */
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
      noWords?: true;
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
  | {
      t: "face";
      expr: "normal" | "happy" | "surprised" | "thinking" | "tasty" | "tired" | "troubled";
      show?: boolean;
    }
  | { t: "flag"; id: string }
  | { t: "jump"; to: string }
  | { t: "verdict"; ok: boolean; text: string }
  | { t: "todo-add"; id: string; text: string }
  | { t: "todo-done"; id: string }
  | { t: "memo-add"; id: string; title: string; text: string; own?: string[] }
  | {
      t: "wear";
      outfit: WearKind;
      style?: "hoodie" | "cardigan" | "tshirt" | "jacket";
      color?: YukataColor;
    }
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
  | { t: "by-var"; var: string; is?: string; set: BeatShape[]; unset: BeatShape[] }
  | { t: "vars"; from?: "skill"; set?: Record<string, string> }
  | {
      t: "hanasu";
      id: string;
      show?: "kiroku";
      frames?: string[];
      ladder?: HintLadder;
      model: string;
      skip: string;
      replies: Record<string, { again?: true; then: BeatShape[] }>;
    }
  | { t: "pose"; pose: "bow" | "sit" | "stand"; anchor?: string }
  | {
      t: "dream";
      image?: string;
      title?: string;
      items: { text: string; icon: string; x?: number; y?: number }[];
    }
  | { t: "word-check" }
  | {
      t: "time-card";
      day: number;
      weekday?: number;
      time: string;
      lead?: string;
      note?: string;
    }
  | { t: "sleep"; from: string; to: string; ms?: number }
  | { t: "day-clock"; mode: "today" | "complete" }
  | { t: "end" };

/** 時刻（"21:00"・"7:00"）。 */
const clockTime = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/);

export const beat: z.ZodType<BeatShape> = z.lazy(() =>
  z.discriminatedUnion("t", [
    z.object({
      t: z.literal("say"),
      who: speakerId,
      text: learnerText,
      pose: nexmaxPose.optional(),
      /**
       * true なら、直前の 会話（talk）の 相手が 今の 文を しめくくりとして 画面に 出した ときは 飛ばす
       * （同じ セリフを 2回 見せない）。会話を 書いて 答える 形で 済ませた ときは 出す。
       */
      skipIfSpoken: z.boolean().optional(),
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
      /** 下の「ことば」の 札を 出さない（札が 答え そのものに なる 問い）。 */
      noWords: z.literal(true).optional(),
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
    /**
     * 自分の 表情（src/three/my-face.ts）。show を 付けると、少しの 間 カメラが 正面から 顔を 見せて、
     * 表情も その 間だけ（台本は 待たない）。無ければ 次の 場面か 次の face まで その 表情の まま。
     */
    z.object({
      t: z.literal("face"),
      expr: z.enum(["normal", "happy", "surprised", "thinking", "tasty", "tired", "troubled"]),
      show: z.boolean().optional(),
    }),
    z.object({ t: z.literal("flag"), id: z.string() }),
    z.object({ t: z.literal("jump"), to: z.string() }),
    z.object({ t: z.literal("verdict"), ok: z.boolean(), text: learnerText }),
    /** やることリストに足す（tomy さん 2026-11-23「やることが発生した場合にリストを作って表示してください」）。 */
    z.object({ t: z.literal("todo-add"), id: z.string(), text: learnerText }),
    /** やることリストの「できた」（横線を引く）。 */
    z.object({ t: z.literal("todo-done"), id: z.string() }),
    /** メモに足す（自動で書くメモ。tomy さん 2026-11-23「メモは自分でするのではなく、参考としていつでもみれるように自動生成させて」）。 */
    z.object({
      t: z.literal("memo-add"),
      id: z.string(),
      title: learnerText,
      text: learnerText,
      /** 学生が 自分で 書いた 文を うしろに 足す（「<作業>:<手順>」）。1つも 書いて いなければ メモを 出さない。 */
      own: z
        .array(z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/))
        .min(1)
        .optional(),
    }),
    /**
     * ステージの 間だけ 服を 着せる（朝は 寝巻きで 起きる）。保存した アバターは 変えない。
     * office = ふだんの 仕事の 日、own = 休みの 日（src/content/wear-kinds.ts）。
     */
    z.object({
      t: z.literal("wear"),
      outfit: z.enum(WEAR_KINDS),
      /**
       * casual の ときの 形を この ステージの 間だけ 決める（学生の アバターの 設定は 変えない）。
       * "jacket" = ビジネスカジュアル（SES の 現場。tomy さん 2026-12-15。docs/design/13_はじめての日.md §13）。
       */
      style: z.enum(["hoodie", "cardigan", "tshirt", "jacket"]).optional(),
      /** yukata の ときの 色（無ければ こん色）。 */
      color: z.enum(YUKATA_COLOR_IDS).optional(),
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
    /**
     * 台本の 変数で 分かれる 台本（変数に 字が 入って いれば set、空なら unset）。
     * ランチ（上級）の 売り切れ（%soldout%）が 使う（docs/design/08_ランチと飲み会.md §2）。
     */
    z.object({
      t: z.literal("by-var"),
      var: z.string(),
      /** あれば、変数が この 値の ときだけ set を 流す（無ければ、変数が 有るか どうか）。 */
      is: z.string().optional(),
      set: z.array(beat),
      unset: z.array(beat),
    }),
    /**
     * 台本の 変数を そろえる。from: skill = 自分の スキルシートから 聞く スキル 1つ（src/lib/hanasu.ts の skillVars）。
     * set = 決まった 文（選んだ 案の 名前など。%名前% で 出る。名前は 小文字の 英字だけ）。
     */
    z.object({
      t: z.literal("vars"),
      from: z.enum(["skill"]).optional(),
      set: z.record(z.string().regex(/^[a-z]+$/), learnerText).optional(),
    }),
    /**
     * 学生が 自分の ことばで 答える（書く・声）。答えの 中身で、相手の 次の ことばが 変わる（docs/design/29_ネオンモールの仕事.md §2）。
     * 選ぶ 問題では ない。○✕も 出さない（○✕が いる 所だけ、返事の 中に verdict を 書く）。
     * どの 返事に なるかは src/lib/hanasu.ts が 決める（id ごと）。書いて いない 返事に なったら other。
     * again の 返事の あとは、もう 一度 聞く。3回 つづいたら 見本（model）と「つぎへ 進む」を 出し、skip の 返事で 進む。
     * 返事の 名前は 変数 %id% に、学生の 文は 変数 %idtext% に 残る（id は 小文字の 英字だけ）。
     */
    z.object({
      t: z.literal("hanasu"),
      id: z.string().regex(/^[a-z]+$/),
      /** 答える ときに 見る 物（kiroku = カードを 使った 記録の 表。content/neon.json）。 */
      show: z.enum(["kiroku"]).optional(),
      /** 文の 型。ボタンを 押した 時だけ 出る。無ければ ボタンも 出ない。 */
      frames: z.array(learnerText).min(1).max(4).optional(),
      ladder: hintLadder.optional(),
      model: learnerText,
      skip: z.string(),
      replies: z.record(
        z.string(),
        z.object({ again: z.literal(true).optional(), then: z.array(beat) }),
      ),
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
     * 日付と 時間の 札（幕）。暗い 幕に「3月31日（水曜日）」「夜 9時」と 短い 説明を 出し、「つぎへ」を 待つ
     * （tomy さん 2026-12-16「3/31の前日なのか4/1の当日なのか…演出がないと理解できません」。docs/design/21_行き方を調べる.md §1-1）。
     * day は 入社式の 日（ゲームの 中の 日 = 4月1日）から 何日 ずれるか（前の 日は -1）。曜日は ゲームの 中の 年で 計算する。
     * time は 時刻（"21:00"）。3D の 時計（目覚まし）も この 時刻に そろえる。lead は 上の 小さい 字、note は 下の 説明。
     * 場面の 最初の こまに 置くと、章の 札と ことばの 予告より 前に 出す（場面の 始めの 幕）。
     */
    z.object({
      t: z.literal("time-card"),
      day: z.number().int().min(-14).max(60),
      /** セリフで 曜日を 言う とき（日曜日=0）。day の 日から 見て、次に 来る この 曜日に する（年が 変わっても 曜日が 合う）。 */
      weekday: z.number().int().min(0).max(6).optional(),
      time: clockTime,
      lead: learnerText.optional(),
      note: learnerText.optional(),
    }),
    /**
     * 寝る（明かりを 消した あと）。暗く なって Zzz、時計の 針が from から to まで 進む。
     * おわると 暗い 幕の まま 次へ（次の 場面の 始めの time-card で 明るく なる）。字は 出さない ので、自動で 進む。
     */
    z.object({
      t: z.literal("sleep"),
      from: clockTime,
      to: clockTime,
      ms: z.number().int().min(1000).max(15000).optional(),
    }),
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
      /** 使われた 文の 英語訳（押した ときだけ 出す）。 */
      en: z.string().min(1).optional(),
    })
    .optional(),
  /** レベルに 合った 例文（N4 学習中の 学生向け）。 */
  example: learnerText.optional(),
  /** 例文の 英語訳（押した ときだけ 出す）。 */
  exampleEn: z.string().min(1).optional(),
});
export type WordEntry = z.infer<typeof wordEntry>;
export const wordsFile = z.object({
  $comment: z.string().optional(),
  words: z.array(wordEntry).min(1),
});

// ── 文法ノート（content/grammar.json。みんなの日本語 初級 第2版） ──

export const grammarCategory = z.enum(["polite", "work", "condition", "action", "state"]);
export type GrammarCategory = z.infer<typeof grammarCategory>;

const grammarLesson = z.number().int().min(1).max(50);
const grammarReference = z.union([
  z.strictObject({
    kind: z.enum(["related", "context"]),
    lessons: z.array(grammarLesson).min(1),
    note: learnerText,
  }),
  z.strictObject({ kind: z.literal("unverified") }),
]);

export const grammarEntry = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** 文法の 形（例: 「〜ので」「お〜します」）。 */
    pattern: learnerText,
    /** 以前から付いていた目安。教科書の課から JLPT は推測しない。 */
    jlpt: z.enum(["N4", "N3", "N2"]).optional(),
    /** 用法まで対応する課のみ。比較用の課や未照合とは排他。 */
    minna: grammarLesson.optional(),
    reference: grammarReference.optional(),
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
  })
  .refine((g) => (g.minna !== undefined) !== (g.reference !== undefined), {
    message: "minna または reference の一方だけを指定してください",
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
   * shokudo は 社員食堂だけの 料理（日替わり定食。メニューは foodsFile の shokudo）。
   * matsuri・bonenkai・hatsumode は その 行事の 食べ物（同 §20〜§22）。
   * hanami は 花見の お菓子（台本の eat で ずかんに 入る。docs/design/13_週ごとの並び.md §17）。
   */
  level: z.enum([
    "basic",
    "advanced",
    "sample",
    "izakaya",
    "konbini",
    "shokudo",
    "hanami",
    "matsuri",
    "bonenkai",
    "hatsumode",
  ]),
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
  /**
   * 社員食堂の メニュー（SES の 社員食堂。docs/design/19_案件の構成.md §2）。料理は foods の id、ねだんは この 会社の 食堂の ねだん。
   * 今ある 料理（カレー・うどん）も ここに 書けば、食堂の ねだんで 出る。
   */
  shokudo: z
    .array(z.object({ id: z.string(), price: z.number().int().min(1) }))
    .min(1)
    .optional(),
});

// ── チケット（content/tickets.json。docs/design/09_チケットと朝礼.md） ──

const ticketComment = z.object({
  who: z.string().regex(/^[a-z]+$/),
  text: learnerText,
  /** 学生が 直す 行（number の 所だけ 数字の 欄に なる。want で 正解。steps の "edit"）。 */
  edit: z
    .object({
      id: z.string().regex(/^[a-z0-9-]+$/),
      number: z.string().regex(/^\d+$/),
      want: z.string().regex(/^\d+$/),
      max: z.string().regex(/^\d+$/),
      ok: learnerText,
      fix: learnerText,
    })
    .optional(),
});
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
  steps: z.array(z.enum(["open", "edit", "comment", "estimate", "close"])).min(2),
  /** コメントの 数を 直す（steps に "edit" が ある とき。miss は ちがう 行を 押した 時）。 */
  edit: z.object({ ask: learnerText, miss: learnerText, ladder: hintLadder }).optional(),
  /** steps に "comment" が ある ときに 要る。コメントは 学生が 自分で 書く。keywords は 組ごとに どれか 1つ 入って いれば よい。 */
  comment: z
    .object({
      ask: learnerText,
      frame: learnerText,
      keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
      miss: learnerText,
      /** 入って いたら 不合格に する ことば（空白は 数えない）。「問題が あります」など、反対の 意味の 文を 通さない。 */
      reject: z.array(z.string().min(1)).optional(),
      /** reject に 当たった ときに 出す 文（無ければ miss）。 */
      rejectMiss: learnerText.optional(),
      /** 3回 だめな ときに 出す 見本。 */
      model: learnerText.optional(),
    })
    .optional(),
  reply: ticketComment.optional(),
  /**
   * 見積もり（steps に "estimate" が ある とき）。docs/design/09_チケットと朝礼.md §2-1。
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
type TicketBoardFile = z.infer<typeof ticketBoard>;
/** steps に "comment" が 無い board（見積もり だけ）では comment・reply は 無い。画面は その 段に 入らない。 */
export type TicketBoard = TicketBoardFile & Required<Pick<TicketBoardFile, "comment" | "reply">>;
export const ticketsFile = z.object({
  $comment: z.string().optional(),
  boards: z
    .array(
      ticketBoard.refine((b) => !b.steps.includes("comment") || Boolean(b.comment && b.reply), {
        message: "steps に comment が ある ときは、comment と reply が 要る",
      }),
    )
    .min(1),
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
  /** 読む 確認。answer は 答えの 行の no（どれか 1つを 押せば 正解）。miss は 不正解の ときの 文（次に する ことを 1つ）。空なら すぐ コメントを 書く。 */
  questions: z.array(
    z.object({
      id: z.string().regex(/^[a-z0-9-]+$/),
      ask: learnerText,
      answer: z.array(z.number().int()).min(1),
      miss: learnerText,
    }),
  ),
  /** レビューの コメントは 学生が 自分で 書く。keywords は 組ごとに どれか 1つ 入って いれば よい。 */
  comment: z.object({
    ask: learnerText,
    frame: learnerText,
    keywords: z.array(z.array(z.string().min(1)).min(1)).min(1),
    miss: learnerText,
    /** 入って いたら 不合格に する ことば（空白は 数えない）。「問題が あります」など、反対の 意味の 文を 通さない。 */
    reject: z.array(z.string().min(1)).optional(),
    /** reject に 当たった ときに 出す 文（無ければ miss）。 */
    rejectMiss: learnerText.optional(),
  }),
  reply: ticketComment,
  /** 直した バグの 画面（content/bug-tasks.json の id）。学生が 作った イシューと つなぐ。 */
  task: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  /**
   * 行を 選んで、作った 人に 質問する（レビューの コメント。§2-2）。学生が 自分で 書く（選択式に しない）。
   * 判定は ていねいか・質問の 形か。replies は ヘンディさんの 決まった 返事（上から 見て keywords が 合う もの。
   * 合わなければ other。キーが あれば AI が 質問に 合わせて 書く。content/replies.json）。about は AI に わたす 返事の 中身の 説明（英語。学生は 読まない）。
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
            /** この 行を 選んだ ときだけ 使う（diff の no）。無ければ どの 行でも。 */
            line: z.array(z.number().int()).min(1).optional(),
            /** どの ことばにも 合わない ときの 返事（無ければ 1つ目）。 */
            other: z.boolean().optional(),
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
export type DiffLine = z.infer<typeof diffLine>;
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
        /** 同じ 話の、ほかの 行（ここを 押しても 正解）。 */
        lineAlso: z.array(z.number().int().min(1)).min(1).optional(),
        /** 学生が 打ち合わせで 決めた 形ごとに、text・frame・model を 変える（content/uchiawase.json の iken.kangae の review）。 */
        textFrom: z.literal("uchiawase.iken").optional(),
        afterLine: z.number().int().min(1),
        /** どの 行の 話かを まちがえた ときの 文（次に 見る 所を 1つ）。 */
        miss: learnerText,
        /** 返事を 書く ときの 文の 形（答えの 文は 出さない）。 */
        frame: learnerText,
        /** 3回 まちがえた ときに 出す お手本の 返事（決まりの 判定に 通る 文）。 */
        model: learnerText.optional(),
        checks: z.array(replyCheck).min(1),
      }),
    )
    .length(2),
  /**
   * 自分で コードを 打って 直す（docs/design/09_チケットと朝礼.md §10-6。見かたは src/lib/code-fix.ts）。
   * value は 定数に する 数字、mark は 直す 行の しるし（この 字が ある 行に 💬）、model は 3回 だめな ときの 見本。
   */
  fix: z.object({
    ask: learnerText,
    value: z.string().regex(/^\d+$/),
    mark: codeLine,
    tips: z.array(learnerText).min(1).max(3),
    misses: z.object({
      zenkaku: learnerText,
      same: learnerText,
      undefined: learnerText,
      keyword: learnerText,
      value: learnerText,
      taken: learnerText,
      name: learnerText,
      unused: learnerText,
      order: learnerText,
      /** 同じ 数字が まだ 1つ 残って いる。 */
      rest: learnerText.optional(),
      other: learnerText,
    }),
    model: z.array(codeLine).min(1),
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
  /** これからの こと（同じ エラーを くり返さない ために する こと。障害の おわびの メール）。 */
  "korekara",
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
  /** はじめから 入れて おく 学生の 文（保存の 名前。team-rule = 障害の あとに 足した 1行。無ければ 空）。学生は 直せる。 */
  prefill: z.string().min(1).optional(),
  /** はじめから 入って いる 文（学生は 書かない。%name% は 学生の 名前）。must も 通る 文に する。 */
  given: learnerText.optional(),
  /** 入って いたら ✕に する ことば（空白は 数えない）。「直して いません」など、反対の 意味を 通さない。 */
  reject: z.array(z.string().min(1)).optional(),
  check: z.string().min(1),
  /**
   * slot = 候補日（「4月20日（火）10:00〜11:00」の 形）。must・good では なく、メールの calendar（content/nittei.json）の
   * 予定の 表で 見る（日付・曜日・時間・2人とも 空いて いるか・重なり。src/lib/nittei.ts）。AI には 聞かない。
   */
  kind: z.enum(["text", "slot"]).optional(),
  /**
   * must に 足して、組ごとに どれか 1つ 要る（無いと ✕。fix は 組ごと）。
   * 例: 宛名に「様」だけでなく 相手の 名前（山本）も 要る。
   */
  mustAlso: z
    .array(z.object({ anyOf: z.array(z.string().min(1)).min(1), fix: learnerText }))
    .optional(),
  /** この ことばが 入って いたら ✕（まちがえた 相手の 名前・「何も しません」など）。fix は その ときの 直す こと。 */
  forbid: z
    .array(z.object({ words: z.array(z.string().min(1)).min(1), fix: learnerText }))
    .optional(),
});
export type MailField = z.infer<typeof mailField>;

const mailAddress = z.string().regex(/^[a-z0-9.]+@[a-z0-9.-]+\.example$/);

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
  /** 3回 続けて 合格できない ときに 出す 見本（欄の id ごと）。あれば「つぎへ」で、見本で 送って 先へ 進める。 */
  model: z.partialRecord(z.enum(MAIL_FIELD_IDS), learnerText).optional(),
  /** 合格すると 届く 返事（決まった 文。中の 何行かは、content/replies.json で 学生の 文に 合わせて 変わる）。無い ときは 送って おわり（返事は 次の 画面）。 */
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

/** kawari = 何が どう 変わるか（折り返しの いらない 電話）。 */
export const DENGON_FIELD_IDS = ["dare", "ken", "bango", "jikan", "kawari"] as const;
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
  /** 電話を くれた 人（「電話で 聞いた こと」の 名前の 札）。無ければ 山本社長。 */
  caller: z.enum(["yamamoto", "ogawa"]).optional(),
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
  /** この 番に 話す 人（取り次ぎの 前の「お店の 人」など。無ければ caller）。 */
  by: learnerText.optional(),
  /** 学生の 番（無ければ 次の 人に 代わる。さいごの 番なら、相手が 言い おわって 電話が 切れる）。 */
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
      /** 会社の あとに 自分の 名前を 言ったか（「ネクストメイクの 〇〇です」）。どんな 名前でも よい。 */
      intro: z.object({ fix: learnerText }).optional(),
      /** 数と 数え方（正規表現。空白を 取り、漢字の 数字を 直した 文を 見る。例: 5枚・ごまい）。 */
      count: z.object({ re: z.string().min(1), fix: learnerText }).optional(),
      /** 3回 だめな ときに 見せる 見本（%nickname% は 学生の 呼び名）。 */
      model: learnerText,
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
  /** 自分から かける 電話（§11-8）。鳴る 電話に 出る 代わりに、番号（callerNo）を 自分で 打つ。 */
  dial: z.object({ task: learnerText, fix: learnerText }).optional(),
  /** かける 前に 見る メモ（3D の 机の 札と、画面の 右に 同じ ものを 出す）。 */
  prep: z.object({ title: learnerText, lines: z.array(learnerText).min(1).max(5) }).optional(),
  /** 話が おわった ときの 文と、電話を 切る ボタン（無ければ 相手が 先に 切る）。 */
  hangup: z.object({ text: learnerText, button: learnerText }).optional(),
  turns: z.array(callTurn).min(2),
});
export type DengonCall = z.infer<typeof dengonCall>;
export const dengonFile = z.object({
  $comment: z.string().optional(),
  memos: z.array(dengonTask).min(1),
  calls: z.array(dengonCall).optional(),
});

// ── 学生の 文に 合わせて 変わる 返事（content/replies.json。docs/design/09_チケットと朝礼.md §14） ──

/** 決まりの 条件。書いた ものが 全部 合えば 当たり。空白・句読点・大文字と 小文字の ちがいは 見ない。 */
const replyWhen = z.object({
  /** 見る 欄（無ければ その 返事の 欄 全部）。 */
  fields: z.array(z.string().min(1)).min(1).optional(),
  /** 判定で ✕だった 欄（聞き返し）。 */
  miss: z.string().min(1).optional(),
  /** 何か 書いて ある 欄。 */
  filled: z.string().min(1).optional(),
  /** 組ごとに どれか 1つ 要る。 */
  all: z
    .array(z.array(z.string().min(1)).min(1))
    .min(1)
    .optional(),
  /** どれも 無い こと。 */
  none: z.array(z.string().min(1)).min(1).optional(),
  /** 文が この どれかと 同じ。 */
  exact: z.array(z.string().min(1)).min(1).optional(),
});
export type ReplyWhen = z.infer<typeof replyWhen>;
const replyCase = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  when: replyWhen.optional(),
  /** 返事の 文（1文 30字まで）。空は「言わない」。 */
  lines: z.array(learnerText.max(30)).max(3),
});
const replyPick = z
  .array(replyCase)
  .min(1)
  .refine(
    (cs) => !cs.at(-1)?.when,
    "さいごの case は when なし（どれにも 当たらない とき）に する",
  );
export const smartReply = z.object({
  id: z.string().regex(/^[a-z0-9:-]+$/),
  /** もとの 返事の 何行目から（0から）、何行を 入れかえるか。 */
  at: z.number().int().min(0),
  count: z.number().int().min(0),
  /** 決まりで 見る 欄が 1つだけの とき。 */
  field: z.string().min(1).optional(),
  /** AI に わたさない 欄（学生の 名前・宛名・日付）。 */
  skipFields: z.array(z.string().min(1)).optional(),
  /** 聞き返す 返事か（always = かならず 1つ聞く・ifAny = 聞いても よい）。無ければ 聞かない。 */
  ask: z.enum(["always", "ifAny"]).optional(),
  /** AI の 返事に 数字・日・曜日・時間を 1つも 入れさせない（お客さまの メール）。 */
  noNumbers: z.boolean().optional(),
  /** AI の 役（英語）。 */
  brief: z.string().min(1),
  /** AI が 使って よい 事実（英語）。 */
  facts: z.array(z.string().min(1)),
  picks: z.array(replyPick),
  /** 聞き返しに 学生が 答えた あとの 返事（決まりだけ）。 */
  after: z.array(replyPick).optional(),
});
export type SmartReply = z.infer<typeof smartReply>;
export const repliesFile = z.object({
  $comment: z.string().optional(),
  /** AI に わたす 決まり（英語。どの 返事にも 付ける。%count% は 文の 数）。 */
  rules: z.array(z.string().min(1)).min(1),
  replies: z.array(smartReply).min(1),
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
    /**
     * 山本社長が そのまま えらばない 返事（docs/design/09_チケットと朝礼.md §13-8）。上から 見て、送った 候補日に when の こまが 全部 ある ものを 使う。
     * busy は そのあと 山本社長に 入った 予定。のこった 候補日が あれば それを えらび、無ければ 2人とも 空いて いる ほかの 日を 聞く。
     * 日時は いつも ここと 予定の 表から 計算する（AI に 作らせない）。
     */
    changes: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          when: z.array(nitteiCell).min(1),
          busy: z.array(nitteiCell).min(1),
          what: learnerText,
          body: z.array(learnerText).min(1),
          addAsk: learnerText,
        }),
      )
      .optional(),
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
// ── はじめての チケット（content/ticket.json。docs/design/20_はじめてのチケット.md） ──

/** チケットから 書き出す 3つ（何を 直すか・どの 画面か・いつまでか）。 */
export const TICKET_FIELDS = ["nani", "doko", "itsu"] as const;
export type TicketFieldId = (typeof TICKET_FIELDS)[number];
/** 選んだ 結果の 画面（確かめずに 始めた・自分で 直した・何も しなかった）。 */
export const TICKET_RESULTS = ["machigai", "jibun", "nanimo"] as const;
export type TicketResultId = (typeof TICKET_RESULTS)[number];
const ticketShopRow = z.object({
  id: z.enum(["shokei", "zei", "gokei"]),
  label: learnerText,
  /** 画面に 出て いる 数と、正しい 数（円）。 */
  shown: z.number().int(),
  right: z.number().int(),
});
export const ticketFile = z.object({
  $comment: z.string().optional(),
  repo: z.string().min(1),
  issue: z.object({
    no: z.number().int(),
    title: learnerText,
    body: z.array(learnerText).min(1).max(3),
    label: z.string().min(1),
  }),
  /** 学生が 自分で 書く 3つ（選択式に しない）。keywords の どれかが 入って いれば ○。frame は 文の 形だけ（答えは 出さない）。 */
  fields: z
    .array(
      z.object({
        id: z.enum(TICKET_FIELDS),
        label: learnerText,
        frame: learnerText,
        keywords: z.array(z.string().min(1)).min(1),
        miss: learnerText,
      }),
    )
    .length(3),
  yomu: z.object({ ok: learnerText, ladder: hintLadder }),
  /** 作り物の 店の「注文の 確認」の 画面。order は まちがった ボタンの 字（別の バグ）。 */
  shop: z.object({
    name: z.string().min(1),
    page: learnerText,
    item: learnerText,
    price: z.number().int(),
    qty: z.number().int(),
    rows: z.array(ticketShopRow).length(3),
    back: learnerText,
    order: learnerText,
    orderRight: learnerText,
  }),
  genin: z.object({
    rowAsk: learnerText,
    rowMiss: learnerText,
    rowOk: learnerText,
    calcAsk: learnerText,
    /** 電卓で 試す 計算（expr は 数字と 記号だけ）。correct の 計算が 画面の 合計に なる。 */
    calcs: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z]+$/),
          expr: z.string().min(1),
          result: z.number().int(),
          correct: z.boolean().optional(),
          note: learnerText,
        }),
      )
      .length(3),
    ok: learnerText,
    ladder: hintLadder,
  }),
  betsu: z.object({
    ask: learnerText,
    miss: learnerText,
    ok: learnerText,
    note: learnerText,
    ladder: hintLadder,
  }),
  results: z
    .array(
      z.object({
        id: z.enum(TICKET_RESULTS),
        when: learnerText,
        /** hendy = ヘンディさんの チャット・customer = 名前の 無い お客さまの メール。 */
        who: z.enum(["hendy", "customer"]),
        said: z.array(learnerText).min(1).max(2),
        result: learnerText,
        next: learnerText,
      }),
    )
    .length(3),
  wakeru: z.object({
    ask: learnerText,
    chips: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9]+$/),
          text: learnerText,
          kind: z.enum(["mita", "kangaeta"]),
        }),
      )
      .min(4),
    missMita: learnerText,
    missKangaeta: learnerText,
    ok: learnerText,
  }),
  tsutaeru: z.object({
    ask: learnerText,
    mita: z.object({
      label: learnerText,
      frame: learnerText,
      missNumber: learnerText,
      missReverse: learnerText,
      missOmoi: learnerText,
      missPolite: learnerText,
    }),
    kangaeta: z.object({
      label: learnerText,
      frame: learnerText,
      missCause: learnerText,
      missOmoi: learnerText,
    }),
    ok: learnerText,
    reply: learnerText,
    ladder: hintLadder,
  }),
  /** いらない 行（extra）を 1つ 消す。コードの 中に 日本語を 入れない。 */
  naosu: z.object({
    file: z.string().min(1),
    ask: learnerText,
    lines: z
      .array(
        z.object({
          no: z.number().int(),
          code: z.string().regex(/^[\x20-\x7e]+$/),
          extra: z.boolean().optional(),
        }),
      )
      .min(4),
    miss: learnerText,
    ok: learnerText,
    test: z.string().regex(/^[\x20-\x7e]+$/),
  }),
  review: z.object({
    pr: z.number().int(),
    title: learnerText,
    branch: z.string().regex(/^[a-z0-9/-]+$/),
    ask: learnerText,
    comments: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z]+$/),
          line: z.number().int(),
          text: learnerText,
        }),
      )
      .length(2),
    done: learnerText,
  }),
});
export type TicketFile = z.infer<typeof ticketFile>;
// ── 資料の 画面（content/shiryo.json。docs/design/13_はじめての日.md §7） ──

/** 仕様書の 番号（「3」「3-2」。半角）。 */
const shiryoNo = z.string().regex(/^\d+(-\d+)*$/);
/** 学生が 読む 本文の 1文（30字まで。全部を 読ませない）。 */
const shiryoLine = learnerText.refine((s) => [...s].length <= 30, "本文の 1文は 30字まで");
export const shiryoFile = z.object({
  $comment: z.string().optional(),
  /** 共有フォルダの 場所（画面の 上に 出す）。 */
  folder: learnerText,
  /** いつも 上に 出す メモ（今日 読む 所）。 */
  memo: z.object({ title: learnerText, text: learnerText }),
  /** 1. 新しい 仕様書を 開く（読む 確認）。files の うち latest が 1つ。 */
  pick: z.object({
    ask: learnerText,
    files: z
      .array(
        z.object({
          id: z.string().min(1),
          name: learnerText,
          /** 版の 番号（「1.3」）。 */
          version: z.string().regex(/^\d+\.\d+$/),
          date: learnerText,
          correct: z.boolean().optional(),
        }),
      )
      .min(2),
    ok: learnerText,
    ng: learnerText,
    /** 古い 版を 開いた ときの 奥田さんの 一言。 */
    ngOkuda: learnerText,
    ladder: hintLadder,
  }),
  /** 2. 目次で 番号を さがす（読む 確認）。%no% は さがす 番号に かわる。 */
  find: z.object({
    ask: learnerText,
    ok: learnerText,
    ng: learnerText,
    ladder: hintLadder,
  }),
  /** 目次（長い。番号と 題）。 */
  toc: z.array(z.object({ no: shiryoNo, title: learnerText })).min(12),
  /** 本文（番号ごと。短い 文と 横の 絵）。 */
  sections: z
    .array(
      z.object({
        no: shiryoNo,
        lines: z.array(shiryoLine).min(1).max(3),
        pics: z.array(z.object({ icon: z.string().min(1), text: learnerText })).max(3),
      }),
    )
    .min(1),
  /** 3. 本文を 読んで 確かめる（選ぶ。本文は 横に 出した まま）。section は 本文の 番号。 */
  read: z.object({
    ask: learnerText,
    ng: learnerText,
    done: learnerText,
    questions: z
      .array(
        z.object({
          id: z.string().min(1),
          section: shiryoNo,
          q: learnerText,
          options: z.array(z.object({ text: learnerText, correct: z.boolean().optional() })).min(2),
          ok: learnerText,
          ladder: hintLadder,
          /** 新しい 版（update）の 時だけ 出す 問い（mode に ver:<版> が ある とき）。無ければ 前の 版の 問い。 */
          ver: z
            .string()
            .regex(/^\d+\.\d+$/)
            .optional(),
        }),
      )
      .min(1),
  }),
  /**
   * 4. レシートを 見て、ポイントを 数字で 入れる（mode の count:<番号>。選ばない。docs/design/19_案件の構成.md §9-2）。
   * points は 決まりから 計算した 数（tests/kumitate.test.ts と 同じ 決まり）。
   */
  count: z
    .object({
      ask: learnerText,
      ng: learnerText,
      receipts: z
        .array(
          z.object({
            id: z.string().regex(/^[a-z0-9-]+$/),
            day: learnerText,
            yen: z.number().int().min(1),
            points: z.number().int().min(0),
            ok: learnerText,
            ladder: hintLadder,
          }),
        )
        .min(1),
    })
    .optional(),
  /**
   * 5. 書いて いない ことを たしかめる（mode の none:<id>。目次の ほかの 番号も 開いて 読み、「書いて ある／いない」で 答える。§10-1）。
   */
  none: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        ask: learnerText,
        q: learnerText,
        yes: learnerText,
        no: learnerText,
        ngYes: learnerText,
        ok: learnerText,
        ladder: hintLadder,
      }),
    )
    .optional(),
  /** 新しい 版（mode の ver:<版> の 時だけ、共有フォルダに 増えて 最新に なる。no の 本文に line が 1行 増える）。 */
  update: z
    .object({
      file: z.object({
        id: z.string().min(1),
        name: learnerText,
        version: z.string().regex(/^\d+\.\d+$/),
        date: learnerText,
      }),
      no: shiryoNo,
      line: shiryoLine,
      /** 「変えた 所」の 番号（mode の see:<番号>）に 増える 行。質問した 学生の 名前（%nickname%）が 出る。 */
      changed: z.object({ no: shiryoNo, lines: z.array(shiryoLine).min(1).max(3) }),
    })
    .optional(),
  /** 「変えた 所」を 見る（mode の see:<番号>）ときの 案内。 */
  see: z.object({ ask: learnerText }),
});
export type ShiryoFile = z.infer<typeof shiryoFile>;

// ── 組み立ての 画面（content/kumitate.json。docs/design/19_案件の構成.md §9-3） ──

const kumitateDay = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
const kumitateRow = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** はらった 金額（円）。 */
  yen: z.number().int().min(1),
  /** もとの 値段（半額シールの 商品だけ）。 */
  price: z.number().int().min(1).optional(),
  day: kumitateDay,
  /** 正しい ポイント（決まりから 計算した 数。tests/kumitate.test.ts で 全部 確かめる）。 */
  expected: z.number().int().min(0),
  /** 表に 出す 説明（半額シールの 商品など）。 */
  note: learnerText.optional(),
});
const kumitateStep = z.object({
  /** 上に 出す、今 する こと。 */
  lead: learnerText,
  /** 全部 緑（または 決められない 行だけ）に なった ときの 文。 */
  ok: learnerText,
  /** 赤い 行が ある ときの 文（次に する ことを 1つ）。 */
  ng: learnerText,
  ladder: hintLadder,
});
export const kumitateFile = z.object({
  $comment: z.string().optional(),
  /** ブロック。op は 計算の 種類（src/lib/kumitate.ts）。chapter2 は 章2（1.4）で 増える ブロック。 */
  blocks: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        op: z.enum(["div200", "floor", "tue2", "paid"]),
        text: learnerText,
        icon: z.string().min(1),
        chapter2: z.boolean().optional(),
      }),
    )
    .min(3),
  /** パレットに 出す 順（答えの 順に しない）。 */
  paletteOrder: z.array(z.string()).min(3),
  /** 章1の 答えの 順。 */
  answer: z.array(z.string()).min(3),
  rows: z.array(kumitateRow).min(4),
  /** 章2で 足される 行（半額シールの 商品）。正しい ポイントは 1.4 の 決まりの 数。 */
  newRow: kumitateRow,
  build: kumitateStep,
  kizuku: kumitateStep.extend({ unknown: learnerText }),
  fix: kumitateStep,
});
export type KumitateFile = z.infer<typeof kumitateFile>;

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

// ── 3つの 伝え方（content/horenso.json。第4週の 金曜の レクチャー。docs/design/19_案件の構成.md §5） ──

/** 3つの 箱（報告・連絡・相談）。 */
export const horensoBoxId = z.enum(["hokoku", "renraku", "sodan"]);
export type HorensoBoxId = z.infer<typeof horensoBoxId>;
/** 答えの 記録の id（src/lib/answers-rules.ts の itemId と 同じ 形）。 */
const answerItemId = z.string().regex(/^[A-Za-z0-9:._-]+$/);
export const horensoFile = z.object({
  $comment: z.string().optional(),
  /** 3つの 箱。label は 名前を 出す 前の 言い方（伝える・知らせる・聞く）。name が 出るのは 場面3から。 */
  boxes: z
    .array(
      z.object({
        id: horensoBoxId,
        icon: z.string().min(1),
        label: learnerText,
        name: learnerText,
        /** 名前の 読み（書いた 文の 判定で、ひらがなで 書いた 名前も 通す）。 */
        kana: z.string().regex(/^[ぁ-ゖー]+$/),
        en: z.string().min(1),
        /** 名前の カードの 1文（N5 の ことば）。 */
        desc: learnerText,
        color: z.string().regex(/^#[0-9a-f]{6}$/),
        /** 別の 箱を えらんだ とき、なぜ ちがうかを 1文で（名前は 出さない）。 */
        not: learnerText,
      }),
    )
    .length(3),
  /** 前に 書いた 文の カード（第2〜4週）。parts の 1つずつに、さがす 答えの id を 前から 順に 書く。全部 そろわなければ 見本。 */
  cards: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        week: z.number().int().min(1).max(30),
        /** どの 場面で 書いたか（「はじめての チケット」）。 */
        where: learnerText,
        parts: z.array(z.array(answerItemId).min(1)).min(1),
        sample: learnerText,
        box: horensoBoxId,
        /** 正しい 箱の 理由（1文。正解でも 不正解でも 出す）。 */
        reason: learnerText,
      }),
    )
    .min(3),
  /** 第2週の 先生の まとめの 3文（もう一度 出す）。 */
  matome: z.array(z.object({ icon: z.string().min(1), text: learnerText })).length(3),
  /** 場面の カード（どれを するか 選んで、最初の 1文を 書く）。 */
  scenes: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        icon: z.string().min(1),
        text: learnerText,
        box: horensoBoxId,
        reason: learnerText,
        /** 書く 文の 型（いつも 出す）。 */
        frame: learnerText,
        /** 最初の 1文に 入れる 場面の ことば（どれか 1つ。ひらがなも 入れる）。 */
        keys: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(2),
  /** 見本の 文（場面の カードと ちがう 場面）。 */
  mihon: learnerText,
  wakeruLadder: hintLadder,
  kotobaLadder: hintLadder,
});
export type HorensoData = z.infer<typeof horensoFile>;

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
  /** 自分で 打つ とき、この 書き方も 同じ コマンドと して 受け取る（npm i など）。 */
  accept: z.array(z.string().regex(/^[\x20-\x7e]+$/)).optional(),
  /** 正しい コマンド（選ぶと 次へ 進む）。 */
  ok: z.boolean().optional(),
  /** まちがいの ときに 出す 次に する こと 1つ。 */
  hint: learnerText.optional(),
});
/**
 * 自分で 打つ とき（docs/design/09_チケットと朝礼.md §12-9）だけの コマンド。ボタンには 出さない。
 * cmd の おわりが * なら、そこまで 同じ コマンドの どれにも 当たる。上から 見て、はじめに 当たった ものを 使う。
 */
const typedCommand = z
  .object({
    cmd: z.string().regex(/^[\x20-\x7e]+$/),
    out: z.array(termLine),
    ok: z.boolean().optional(),
    hint: learnerText.optional(),
  })
  .refine((c) => c.ok || c.hint, "正しく ない コマンドには hint（直す こと 1つ）が 要る");
export type TypedCommand = z.infer<typeof typedCommand>;
/** 打つ ときの ヒント（1つ目 = どの コマンドか、2つ目 = 形）。 */
const typedTips = z.array(learnerText).min(1).max(3).optional();
const termStep = z.object({
  ask: learnerText,
  /** 自分で 打つ ときの 文（ask が「選びましょう」の とき）。 */
  askTyped: learnerText.optional(),
  tips: typedTips,
  typed: z.array(typedCommand).optional(),
  options: z.array(termOption).min(2),
  /** 正しい コマンドの あと、もう 一度 npm run dev した ときの 出力。 */
  rerun: z.array(termLine).min(1),
  /** 正しい コマンドの あとに、もう 1回 コマンドを 選ぶ（上級: 起動元を 確かめた あと、ポートを 再確認）。 */
  then: z
    .object({
      ask: learnerText,
      askTyped: learnerText.optional(),
      tips: typedTips,
      typed: z.array(typedCommand).optional(),
      options: z.array(termOption).min(2),
    })
    .optional(),
});
/** 決まりの ことばの 組（どれか 1つ あれば よい）と、無い ときの 直す こと。 */
const shitsumonNeed = z.object({
  anyOf: z.array(z.string().min(1)).min(1),
  fix: learnerText,
  /** この ことばが 入って いたら、意味が 反対なので ✕（例: 「解決しません」）。 */
  ng: z.array(z.string().min(1)).optional(),
});
const shitsumonField = z.object({
  id: z.string().min(1),
  label: learnerText,
  /** 書く 形（答えの 文は 置かない）。 */
  frame: learnerText,
  /** はじめから 入って いる 文（前に 考えた 自分の 案。%変数% が 全部 決まって いる ときだけ。src/lib/hanasu.ts の prefillOf）。 */
  prefill: learnerText.optional(),
  multiline: z.boolean().optional(),
  /** 文の おわりが です・ます か（エラーを 貼る 欄は 見ない）。 */
  polite: z.boolean(),
  /** 組ごとに どれか 1つ 要る（無いと ✕）。 */
  need: z.array(shitsumonNeed).min(1),
  /** あると よい（無いと △）。 */
  good: z.array(shitsumonNeed).optional(),
  /** 入って いたら ✕に する 言い方（意味が 反対の 文。例:「先輩に 言いません」）。 */
  ng: z.array(shitsumonNeed).optional(),
  /**
   * 数字の 向き: label の ことばの すぐ 後ろの 数字が wrong に あると ✕（チケットと 設計書の 数字が 反対）。
   * 数字が 見つからない ときは 見ない（need だけで 見る）。
   */
  bind: z
    .array(
      z.object({
        label: z.array(z.string().min(1)).min(1),
        wrong: z.array(z.string().min(1)).min(1),
        fix: learnerText,
      }),
    )
    .optional(),
  /** AI に たずねる こと（英語。学生は 読まない）。 */
  check: z.string().min(1),
  /** 3回 ✕の ときに 出す お手本（エラーを 貼る 欄は 無くて よい。貼る エラーを 画面が 足す）。 */
  model: learnerText.optional(),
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
  run: z.object({
    cmd: z.string().regex(/^[\x20-\x7e]+$/),
    out: z.array(termLine).min(1),
    tips: typedTips,
  }),
  /**
   * 自分で 打つ ターミナル（決まった コマンドだけに 答える。本物の コマンドは 動かさない）。
   * always = いつも 打つ（上級）、optional = ボタンで 選ぶか、自分で 打つかを 学生が 決める。
   */
  shell: z.object({
    typing: z.enum(["always", "optional"]),
    node: z.string().regex(/^v\d+\.\d+\.\d+$/),
    npm: z.string().regex(/^\d+\.\d+\.\d+$/),
    /** package.json の version と scripts（「npm run」で 出る）。 */
    version: z.string().min(1),
    scripts: z.record(z.string(), z.string()),
    ls: z.string().min(1),
  }),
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
        /** 3回 ✕の ときの お手本（1つの 箱に 書く 全文。エラーの 文は 画面が 足す）。 */
        model: learnerText.optional(),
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
/**
 * 仕様書の 質問（ターミナルの ない 形。お客さまの 会社の 担当の 人に、仕様書に 書いて いない ことを 聞く。
 * docs/design/19_案件の構成.md §10-1 の 場面6）。判定は ShitsumonTask の 質問と 同じ（src/lib/shitsumon.ts）。
 */
export const shitsumonSpecTask = z.object({
  id: z.string().min(1),
  title: learnerText,
  /** 相手（台本の 話す 人の id。木村さん など）。 */
  to: speakerId,
  time: z.string().regex(/^\d{1,2}:\d{2}$/),
  /** 相手の 前の チャット（いちばん 上に 出る）。 */
  intro: z.array(learnerText).min(1),
  /** 左に 出す 仕様書の 番号（content/shiryo.json の sections）。 */
  spec: z.string().regex(/^\d+(-\d+)*$/),
  /** 左に 出す、見つけた こと（テストの 新しい 行など）。 */
  found: learnerText,
  /** 失敗の 例（架空の 山田さん）。 */
  draft: z.object({ who: learnerText, text: learnerText, reply: learnerText, note: learnerText }),
  /** AI に わたす 場面の 説明（英語）。 */
  context: z.string().min(1),
  fields: z.array(shitsumonField).min(1),
  /** 合格した あとの 相手の 返事。 */
  reply: z.array(learnerText).min(1),
});
export type ShitsumonSpecTask = z.infer<typeof shitsumonSpecTask>;
/** 自分で 打った コマンドが 合わない ときの「次に する こと」（1つずつ）。 */
export const shellHints = z.object({
  notFound: learnerText,
  near: learnerText,
  space: learnerText,
  fullwidth: learnerText,
  noScript: learnerText,
  scripts: learnerText,
  npmUnknown: learnerText,
  danger: learnerText,
  harmless: learnerText,
  unused: learnerText,
  multi: learnerText,
  same: learnerText,
  rerun: learnerText,
});
export type ShellHints = z.infer<typeof shellHints>;
export const shitsumonFile = z.object({
  $comment: z.string().optional(),
  shell: shellHints,
  tasks: z.array(shitsumonTask).min(1),
  specTasks: z.array(shitsumonSpecTask).optional(),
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
  /**
   * 3週目の ステージ security2「見つけたら、伝えて、知らせる」（docs/design/19_案件の構成.md §4）。
   * mails は 全員に 来た メール（受信箱 inbox:security2 で 出す。今の 受信箱には 出さない）。
   * promise は おわりの 約束の 1文（promise:security2。help と hints は 画面の 上の 案内）。
   */
  security2: z
    .object({
      mails: z.array(securityMail).min(1),
      promise: z.object({
        context: z.string().min(1),
        field: shitsumonField,
        help: learnerText,
        hints: z.array(learnerText).min(1),
      }),
    })
    .optional(),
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
  /** true なら、書いて 3回 伝わらなかった ときに、見本（model）と「つぎへ 進む」を 出す。 */
  skip: z.boolean().optional(),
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
  /** 3回 うまく いかなかった ときに 出す 見本（あれば「つぎへ 進む」も 出る。無ければ 今までと 同じ）。 */
  model: z.array(learnerText).min(1).optional(),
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
/**
 * 伝えるだけの もの（チャットは 無い）。生活の ステージで 不動産屋の 人や 受付の 人に 言う（docs/design/25_生活のステージ2.md）。
 * persona は 声の 相手が だれか（AI に 渡す 英語。学生は 読まない）。
 */
export const renrakuTellOnly = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  persona: z.string().min(1),
  tell: renrakuTell,
});
export type RenrakuTellOnly = z.infer<typeof renrakuTellOnly>;
export const renrakuFile = z.object({
  $comment: z.string().optional(),
  items: z.array(renrakuItem).min(1),
  tells: z.array(renrakuTellOnly).optional(),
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
  /** 「必ず」に しても 不正解に しない（山本社長に 見せて 確かめる）。 */
  kakunin: z.boolean().optional(),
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
    reason: z.object({
      ask: learnerText,
      frame: learnerText,
      fix: learnerText,
      ok: learnerText,
      /** カードごとの 理由の ことば（どれか 1つ 入れば ○）。無い カードは 理由の 言葉だけで 見る。 */
      words: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
      /** 反対の 意味（これが 入ると ✕。「なくても いい」など）。 */
      not: z.array(z.string().min(1)).optional(),
      /** 3回 続けて 合格できない ときに 出す 見本（カードの id ごと）。 */
      model: z.record(z.string(), learnerText).optional(),
    }),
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

// ── ページを 見せる（content/miseru.json。docs/design/26_ページを見せる.md） ──

export const MISERU_SECTIONS = ["top", "jobs", "cond", "look", "apply"] as const;
export const miseruSection = z.enum(MISERU_SECTIONS);
export type MiseruSection = z.infer<typeof miseruSection>;
const miseruId = z.string().regex(/^[a-z0-9-]+$/i);
/** 山本社長が 言う 文と 顔（then は 言った あとの 顔。nod は うなずく）。 */
export const MISERU_FACES = [
  "normal",
  "thinking",
  "happy",
  "surprised",
  "troubled",
  "natsukashii",
] as const;
export const miseruFace = z.enum(MISERU_FACES);
export type MiseruFace = z.infer<typeof miseruFace>;
export const miseruReply = z.object({
  face: miseruFace,
  then: miseruFace.optional(),
  nod: z.boolean().optional(),
  lines: z.array(learnerText).min(1).max(3),
});
export type MiseruReply = z.infer<typeof miseruReply>;
/** AI に 渡せる 材料（1つの 話）。 */
export const miseruZairyo = z.object({
  id: miseruId,
  icon: z.string().min(1),
  label: learnerText,
  section: miseruSection,
  /** 思い・笑顔の 話（置く 所を 動かせる）。 */
  story: z.boolean().optional(),
  memo: learnerText,
  /** ページに 出る 文。 */
  page: learnerText,
  /** 山本社長が その 話を する 文。 */
  tell: z.array(learnerText).min(1).max(3),
});
export type MiseruZairyo = z.infer<typeof miseruZairyo>;
/** ページの 様子（保存する 物。奥田さんの ページも 同じ 形）。 */
export const miseruPage = z.object({
  given: z.array(miseruId),
  order: z.array(miseruSection).length(MISERU_SECTIONS.length),
  /** いちばん 上に 書いた 自分の 言葉（空なら はじめの 言葉）。 */
  top: z.string().max(40),
  storyAt: miseruSection,
  storySize: z.enum(["small", "big"]),
  color: miseruId,
  photoAt: miseruSection.nullable(),
  big: z.array(miseruSection),
  /** 応募の 所に 足した こと（id は channels。自分の 言葉なら null）。 */
  send: z.array(z.object({ id: miseruId.nullable(), text: z.string().min(1).max(40) })),
  /** 奥田さんの ページの 見せ方を まねした 所。 */
  deco: z.array(miseruSection),
});
export type MiseruPage = z.infer<typeof miseruPage>;
const miseruLines = z.array(learnerText).min(1).max(3);
const miseruBySection = z.object({
  top: miseruLines,
  jobs: miseruLines,
  cond: miseruLines,
  look: miseruLines,
  apply: miseruLines,
});
const miseruHeard = z.array(z.string().min(1)).min(1);
export const miseruFile = z.object({
  $comment: z.string().optional(),
  meeting: z.string().min(1),
  /** 学生の 文を 読む ときの 言葉（材料・所を 見分ける）。 */
  yomi: z.object({
    omoi: miseruHeard,
    job1: miseruHeard,
    job2: miseruHeard,
    pay: miseruHeard,
    cond: miseruHeard,
    notCond: miseruHeard,
    start: miseruHeard,
    jobs: miseruHeard,
    notJobs: miseruHeard,
    apply: miseruHeard,
    photo: miseruHeard,
    design: miseruHeard,
    story: miseruHeard,
    condAt: miseruHeard,
    jobsAt: miseruHeard,
    applyAt: miseruHeard,
  }),
  /** 社長の 声の 字から、どの 材料の 話かを 見る 言葉。 */
  told: z.record(miseruId, miseruHeard),
  /** 声の 山本社長の 役の 文（%facts%・%section%・%left% は プログラムが 入れる）。 */
  persona: z.array(z.string().min(1)).min(1),
  /** 声で 直しを 聞く AI の 役の 文（直すのは page-editor.ts）。 */
  aiPersona: z.string().min(1),
  sections: z
    .array(
      z.object({
        id: miseruSection,
        icon: z.string().min(1),
        label: learnerText,
        head: learnerText,
      }),
    )
    .length(MISERU_SECTIONS.length),
  zairyo: z.array(miseruZairyo).min(8),
  page: z.object({
    site: learnerText,
    boshu: learnerText,
    boshuSub: learnerText,
    aki: learnerText,
    noPhoto: learnerText,
    job1Head: learnerText,
    job2Head: learnerText,
    rows: z.object({ pay: learnerText, cond: learnerText, start: learnerText }),
    form: z.array(learnerText).length(3),
    send: learnerText,
    sendFrom: learnerText,
    deco: z.object({ step1: learnerText, step2: learnerText }),
  }),
  colors: z
    .array(
      z.object({
        id: miseruId,
        label: learnerText,
        main: z.string().regex(/^#[0-9a-f]{6}$/),
        soft: z.string().regex(/^#[0-9a-f]{6}$/),
        ink: z.string().regex(/^#[0-9a-f]{6}$/),
        heard: miseruHeard,
      }),
    )
    .min(2),
  ai: z.object({
    first: miseruLines,
    missing: learnerText,
    leaveOpen: learnerText,
    put: learnerText,
    storyBottom: learnerText,
    done: learnerText,
    ownTop: learnerText,
    mada: learnerText,
    mou: learnerText,
    same: learnerText,
    askTarget: learnerText,
    askWhere: learnerText,
    askTop: learnerText,
    back: learnerText,
    thinking: learnerText,
  }),
  shacho: z.object({
    top: z.object({
      boshu: miseruReply,
      omoi: miseruReply,
      kore: miseruReply,
      own: miseruReply,
      ok: miseruReply,
    }),
    shita: miseruReply,
    aki: miseruReply,
    sorotta: miseruReply,
    iroChigau: miseruReply,
    iroOnaji: miseruReply,
    shashin: miseruReply,
    oubo: miseruReply,
    ouboOk: miseruReply,
    ouboAto: miseruReply,
    ouboWakaranai: miseruReply,
    hai: miseruReply,
    bonyari: miseruReply,
    bonyariOk: miseruReply,
    kiniTop: miseruReply,
    kiniAki: miseruReply,
    kiniIro: miseruReply,
    kiniHoka: miseruReply,
    kiniNai: miseruReply,
    omoiHanasu: miseruReply,
    omoiTsuzuki: miseruReply,
    mata: miseruReply,
    zenbu: miseruReply,
    shashinMada: miseruReply,
    mitei: miseruReply,
    kikoenai: miseruReply,
    hokamo: miseruReply,
    ok: miseruReply,
    kaeru: miseruReply,
    modoru: miseruReply,
  }),
  hendy: z.object({ kaeru: miseruLines, modoru: miseruLines }),
  okuda: z.object({
    page: miseruPage,
    koko: miseruBySection,
    doushite: miseruBySection,
    kiku: miseruLines,
    mouIchido: miseruLines,
    naruhodo: miseruLines,
    kufu: miseruLines,
    ireta: miseruLines,
  }),
  kufu: z.object({
    own: learnerText,
    send: learnerText,
    photo: learnerText,
    order: learnerText,
    color: learnerText,
    story: learnerText,
  }),
  channels: z.array(z.object({ id: miseruId, add: learnerText, heard: miseruHeard })).min(3),
  ladders: z.object({
    tsutaeru: hintLadder,
    miseru: hintLadder,
    oubo: hintLadder,
    kiku: hintLadder,
    riyu: hintLadder,
  }),
  ui: z.record(z.string().regex(/^[a-zA-Z]+$/), learnerText),
});
export type MiseruData = z.infer<typeof miseruFile>;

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
const incidentField = z.object({
  frame: learnerText,
  keywords: keywordGroups,
  reject: z.array(z.string().min(1)).optional(),
  fix: learnerText,
});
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

export const testFieldId = z.enum(["name", "date", "time", "people", "phone", "memo"]);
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
      .length(6),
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
        /** この 幅で ためす 行（sp = スマホ。無ければ どの 幅でも よい）。 */
        device: z.enum(["pc", "sp"]).optional(),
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
    /** 幅を 決めた 行の 案内（sp = 幅が ちがう 時・swap = 幅の かえ方）。 */
    device: z.object({ sp: learnerText, swap: learnerText }).optional(),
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
  /** 読みは かなだけ。「、」は、もとの 字にも 同じ 数だけ ある ときだけ 使える（「今、」→「いま、」）。 */
  readings: z.array(
    z
      .tuple([z.string().min(1), z.string().regex(/^[ぁ-ゖァ-ヶー][ぁ-ゖァ-ヶー、]*$/)])
      .refine(
        ([word, reading]) => word.split("、").length === reading.split("、").length,
        "読みの「、」の 数が もとの 字と ちがう",
      ),
  ),
});

// ── NMChat ────────────────────────────────────────────

export const chatMessage = z.object({
  from: z.enum(["hendy", "nexmax", "me", "system", "yamada", "tanaka", "yamamoto", "ogawa"]),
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

/** アバターの 部品の id（src/three/avatar/catalog.ts の 一覧に ある 物だけ）。 */
const part = <K extends PartKind>(k: K) => z.enum(idsOf(k) as [PartId<K>, ...PartId<K>[]]);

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
        hairStyle: part("hairStyle"),
        glasses: z.boolean(),
        height: z.number().min(140).max(200),
        /** 目は 人の 目の 形だけ（星・ねこ などの 遊びの 目は 使わない）。 */
        eyes: z
          .enum([
            "round",
            "smile",
            "sparkle",
            "calm",
            "small",
            "lashes",
            "droopy",
            "sharp",
            "dot",
            "bright",
            "sleepy",
            "softRound",
            "softSparkle",
            "softAlmond",
            "softCool",
            "softSmall",
          ])
          .optional(),
        faceShape: z.enum(["classic", "oval", "softTaper"]).optional(),
        eyeColor: z.string().optional(),
        eyebrow: part("eyebrow").optional(),
        nose: part("nose").optional(),
        mouth: part("mouth").optional(),
        cheek: part("cheek").optional(),
        faceMark: part("faceMark").optional(),
        beard: part("beard").optional(),
        /** 目じりと 口の 横の 笑いじわ（年上の 人だけ）。 */
        wrinkle: z.boolean().optional(),
        hairTip: part("hairTip").optional(),
        hair2: z.string().optional(),
        glassesStyle: part("glassesStyle").optional(),
        glassesColor: z.string().optional(),
        accessory: part("accessory").optional(),
        neckwear: part("neckwear").optional(),
        neckColor: z.string().optional(),
        bagStyle: part("bagStyle").optional(),
        bagColor: z.string().optional(),
        casualStyle: part("casualStyle").optional(),
        coat2: z.string().optional(),
        suitStyle: part("suitStyle").optional(),
        suitNeck: part("suitNeck").optional(),
        bottom: z.enum(["pants", "skirt"]).optional(),
        bottomStyle: part("bottomStyle").optional(),
        shoeType: part("shoeType").optional(),
        shoes: z.string().optional(),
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
  /** 3回 うまく いかなかった ときに 見せる 答えの 見本。 */
  model: learnerText.optional(),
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
  /** はじめの 質問で 3回 うまく いかなかった ときに 見せる 見本。 */
  model: learnerText.optional(),
  follows: z.array(talkFollow).min(2),
  /** 先輩が もう1つ 聞く 回数（1〜2。はじめの 質問と あわせて 2〜3往復）。 */
  more: z.number().int().min(1).max(2),
  closing: learnerText,
  /**
   * true なら あいさつ などの 短い 会話。話しおわっても 台本の 変数 deep を 入れない
   * （あとの「見本なしを えらんだ 人だけの 場面」を 出さない。docs/design/09_チケットと朝礼.md §7-8）。
   */
  light: z.boolean().optional(),
});
export type TalkDeep = z.infer<typeof talkDeep>;

/** 意味が伝わったあとだけ出す、同じ意味の丁寧な言い方。文の一部分ではなく発言全体を比べる。 */
const talkPolitePractice = z.object({
  after: z.number().int().min(0),
  /** 声と書く代替が同じ一問のときだけ。 */
  alsoWriting: z.boolean().optional(),
  examples: z
    .array(
      z.object({
        model: learnerText.refine(
          (s) => [...s.replace(/\s/g, "")].length <= 30 && !s.includes("%"),
        ),
        /** 学生には出さない。この言い方を言ったときだけ丁寧な見本をすすめる。 */
        informal: z.array(z.string().trim().min(1)).min(1),
      }),
    )
    .min(1),
});

export const talk = z
  .object({
    id: z.string(),
    partner: speakerId,
    /** 相手の 声（Gemini の 声の 名前）。 */
    voice: z.string().optional(),
    /** 相手の AI への 指示（英語。学生は 読まない）。 */
    persona: z.string().min(1),
    steps: z.array(talkStep).min(1),
    politePractice: talkPolitePractice.optional(),
    /** true なら、Gemini の キーが 無い ときは 出さずに 先へ 進む（書く 形だけで 進める 練習。朝礼の 報告）。 */
    optional: z.boolean().optional(),
    /**
     * optional の 会話で、キーが 無い ときに 代わりに 出す「書いて 伝える」形（選択式に しない。必ず守るルール3）。
     * 学生が 自分で 文を 書き、check の ことばの 組が need こ 入って いれば 伝わる（docs/design/08_ランチと飲み会.md §5-4）。
     */
    write: talkAsk
      .extend({
        /** 空（[]）なら 判定しない（日本語で 何か 書けば 進む。答えられない ことを 先に 体験する 所。docs/design/24 §11）。 */
        check: z.array(checkGroup),
        need: z.number().int().min(0),
        /** 書く 問いが、steps の 何番目と 同じ 質問か（判定を 同じに する。無ければ 0）。 */
        step: z.number().int().min(0).optional(),
      })
      .optional(),
    /** さいごに 相手が 言う 文。 */
    closing: learnerText.optional(),
    /** 学生の 質問への 答え（when の ことばが 入って いたら、closing の かわりに 言う。上から 見る）。 */
    replies: z
      .array(
        z.object({
          when: z.array(z.string().min(1)).min(1),
          text: learnerText,
          /** この 返事に なった 時に 覚える 印（台本の by-var の 名前）。 */
          set: z.string().min(1).optional(),
        }),
      )
      .min(1)
      .optional(),
    /**
     * あと 1つだけ 足りない ときの、retry の かわりの 文（src/lib/ses-replies.ts の sesReplyCue）。
     * name = 自分の 名前が 無い ／ start = 着く 時間では なく、仕事が 始まる 時間を 言った。
     */
    cues: z.object({ name: learnerText.optional(), start: learnerText.optional() }).optional(),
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
  })
  .superRefine((value, ctx) => {
    const practice = value.politePractice;
    if (!practice) return;
    const step = value.steps[practice.after];
    // 会話の途中を止めず、自由回答・別の質問に言い方だけの見本を当てない。
    if (
      practice.after !== value.steps.length - 1 ||
      !step?.check ||
      (step.kind === "answer" ? Boolean(step.alts) : Boolean(step.written))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["politePractice", "after"],
        message: "最後の、内容を見られる共通の一問に付けてください",
      });
    }
    if (practice.alsoWriting && (!value.write || value.steps.length !== 1)) {
      ctx.addIssue({
        code: "custom",
        path: ["politePractice", "alsoWriting"],
        message: "書く形でも同じ一問のときだけ付けてください",
      });
    }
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
  /** どの 文も この ことばで 終わる ときは「書けて いない」（✕）に する（聞かれた ことと 反対の 意味。「好きではありません」など）。空白を 入れないで 書く。 */
  ban: z.array(z.string().min(1)).optional(),
});
export type WrapItem = z.infer<typeof wrapItem>;

export const wrapReport = z.object({
  id: z.string(),
  who: speakerId,
  title: learnerText,
  ask: learnerText,
  note: learnerText.optional(),
  /** 1文・3文を 選ぶ ボタンの 説明（無ければ 共通の 文。3つの 欄の 名前が 共通と ちがう 報告で 使う）。 */
  oneSub: learnerText.optional(),
  threeSub: learnerText.optional(),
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
  /** 3回 うまく いかなかった ときに 出す 見本（あれば「つぎへ 進む」も 出る。無ければ 今までと 同じ）。 */
  model: z.array(learnerText).min(1).optional(),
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
 * 全体を 聞いて うめる（docs/design/16_社長の話.md §12）。絵の 問題の 1まい。
 * 絵は image（public からの 道）・cup（信頼の コップの 水の 量を 左から 順に）・clock（時計と 小さな 印）・icons（絵文字を ならべる）の どれか 1つ。
 * label は 先生の 画面の 答えと、読み上げの 代わりの 文（alt）に 使う。学生には、絵文字の 絵の ときと（絵だけでは 仕事の ちがいが 分かりにくい）、答えた あとに 出す。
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

/** 話の 中身の 問題（全体を 聞いた あと。だれが 何を したか など）。答えの 絵は 3まいから えらぶ。 */
export const listenQuestion = z.object({
  question: learnerText,
  /** 答えが ある 文（0 から。答えた あとに、その 文を 見せて もう 一度 聞ける）。 */
  line: z.number().int().min(0),
  picture: z.object({
    options: z.array(linePictureOption).length(3),
    answer: z.string(),
  }),
});
export type ListenQuestion = z.infer<typeof listenQuestion>;

/** 行動で 答える（聞いた ことを 仕事で どう 使うか）。 */
export const listenAction = z.object({
  question: learnerText,
  options: z.array(z.object({ text: learnerText, correct: z.boolean().optional() })).min(2),
  ok: learnerText,
  ng: learnerText,
});
export type ListenAction = z.infer<typeof listenAction>;

export const listeningLines = z.object({
  /** 話の 中身の 問題が 開く 割合（全体の %。これを こえたら）。先生の パスワードでも 開く。 */
  unlockRate: z.number().int().min(1).max(99),
  /** 信頼の コップを 出す 文（0 から）。 */
  cupAt: z.number().int().min(0).optional(),
  /** チャレンジの 言葉（N5 を こえる。ヒントの 札を 出す）。 */
  challenge: z.array(z.object({ word: learnerText, en: z.string() })).default([]),
  questions: z.array(listenQuestion).min(1).max(4),
  actions: z.array(listenAction).default([]),
});
export type ListeningLines = z.infer<typeof listeningLines>;

/** 聞く 練習の 種類（一覧の 札。docs/design/16_社長の話.md §11）。 */
export const LISTENING_KINDS = ["aisatsu", "setsumei", "irai", "rusuban", "kaigi"] as const;
export type ListeningKind = (typeof LISTENING_KINDS)[number];

export const listeningFile = z.object({
  $comment: z.string().optional(),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  focus: learnerText,
  /** どの ステージ・第何週・どんな 種類か（「聞く 練習」の 一覧 /listen と 宿題の 一覧で 使う）。 */
  place: z
    .object({
      stage: z.string(),
      week: z.number().int().min(1),
      kind: z.enum(LISTENING_KINDS),
    })
    .optional(),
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
  /** 全体を 聞いて うめる 練習（あれば panel「listening-lines」で 使う）。 */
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
  /** この ことに 答える 人（others の id。無ければ client。docs/design/24_レクチャーの時間.md §11）。 */
  by: z.string().optional(),
  /**
   * 1回目は あいまいに 答える（first）。同じ 人が 続けて 確かめると secret で 開く（回数は 使わない）。
   * need: 確かめる 言葉（どれか 1つ。学生は 見ない）。note: 学生への ひとこと。
   */
  aimai: z.object({ first: learnerText, need: keywordList.min(1), note: learnerText }).optional(),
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
  /** 次に する ことを いくつ 書くか（無ければ 1つ）。 */
  nextNeed: z.number().int().min(1).max(3).optional(),
  /** 「まだ 決まって いない」の ほかに、まだ 決まって いない ことだと 分かる 言葉（社内で 確認中・返事を 待つ など）。 */
  openAlso: keywordList.optional(),
  /** 3回 続けて 合格できない ときに 出す 見本（欄ごと。あれば「つぎへ」で 進める。見本なしの 上級でも 止めない）。 */
  model: z.object({ decided: learnerText, open: learnerText, next: learnerText }).optional(),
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
  /** client の となりで、by の カードに 答える 人。call は 名前を 呼んだ 印、handoff は 呼ばなかった 時に client が 言う 文。 */
  others: z
    .array(
      z.object({
        id: z.string(),
        call: keywordList.min(1),
        handoff: learnerText,
        praise: learnerText,
      }),
    )
    .optional(),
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
  /** 上級で ない ミーティングの 議事録（docs/design/19_案件の構成.md §19）。 */
  minutes: meetingMinutes.optional(),
  /**
   * 聞けなかった カードを、結果の 画面で 先輩が 聞いて くれる（全部の 答えが そろって 先へ 進める。§19）。
   * memo が true なら、質問の 間、準備で 書いた「聞く こと」のメモを 出す。
   */
  helper: z.object({ who: z.string(), text: learnerText, memo: z.boolean().optional() }).optional(),
});
export type MeetingFile = z.infer<typeof meetingFile>;

// ── テスター業務（バグ報告。academy の houkoku_bug_quiz を 3D 体験へ） ────

export const bugTask = z.object({
  id: z.string(),
  /** 画面の 名前（学生が 読む）。 */
  screen: learnerText,
  /** テスターの見本の ID（旧公開パスを使った名前）。 */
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
    /** 書き方の 例（はじめの 1問だけ。この 画面の 答えが 分からない ように、ほかの 画面の バグで 見せる）。 */
    example: z
      .object({ action: learnerText, actual: learnerText, expected: learnerText })
      .optional(),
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
  /**
   * 直した 画面を 自分で さわって 確かめる（panel fix-check。mode は task の id）。
   * 画面の 合計の 数字を 読んで 書く（src/ui/hud/FixCheckPanel.tsx。docs/design/09_チケットと朝礼.md §2-2）。
   */
  fixCheck: z.object({
    task: z.string(),
    title: learnerText,
    /** 順番に する こと。 */
    steps: z.array(learnerText).min(1).max(4),
    frame: learnerText,
    /** まだ ＋を 押して いない とき（数が 2に なって いない）。 */
    notYet: learnerText,
    miss: learnerText,
    /** 3回 ちがった あとに 見せる 見本。 */
    model: learnerText,
    ok: learnerText,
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
 * ウォーターフォールの 時間（content/taki.json。docs/design/24_レクチャーの時間.md）
 * 授業用の 10の 場面と、会社の かべの 滝の 地図。
 * ------------------------------------------------------------------ */

/** 文を 出す 決まり。if は 全部 選んだ とき、unless は どれも 選んで いない ときだけ 出る。 */
const takiWhen = {
  if: z.array(z.string().min(1)).min(1).optional(),
  unless: z.array(z.string().min(1)).min(1).optional(),
};
export const takiTalk = z.object({
  /** guide = ネクマックス ／ boss = 社長 ／ player = 遊ぶ 人（順番で 回る）／ guest = お客さま ／ system = 地の 文。 */
  who: z.enum(["guide", "boss", "engineer", "player", "guest", "system"]),
  text: learnerText,
  ...takiWhen,
});
export type TakiTalk = z.infer<typeof takiTalk>;
/** 困った ことを ならべる 所（issues = テストで 見つかった 物 ／ left = 直さないで 出した 物）。 */
const takiShow = z.object({ show: z.enum(["issues", "left"]) });
export const takiOption = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  text: learnerText,
  ...takiWhen,
  /** 選んだ あとに 起きた こと。 */
  lines: z.array(takiTalk).min(1),
});
export type TakiOption = z.infer<typeof takiOption>;
export const takiScene = z.object({
  id: z.string().regex(/^s\d+$/),
  /** 章の 名前（滝の 段）。 */
  name: learnerText,
  desc: learnerText,
  /** 場面の 左に 立つ 人。 */
  cast: z.enum(["guide", "boss", "engineer"]),
  /** その 人の ドット絵（quest-art.tsx の 絵。base = 水色の ネクマックス ／ p07 など = 30の 場面の 相手役）。 */
  art: z.string().regex(/^(base|angel|engineer|p\d\d)$/),
  lines: z.array(z.union([takiTalk, takiShow])).min(1),
  ask: learnerText,
  options: z.array(takiOption).min(3).max(4),
});
export type TakiScene = z.infer<typeof takiScene>;
/** テストの 章で 出て くる 困った こと。back は 決める はずだった 場面、days は 直す 日の 数。 */
export const takiIssue = z.object({
  id: z.string().regex(/^[a-z]+$/),
  text: learnerText,
  back: z.string(),
  days: z.number().int().min(1).max(9),
  ...takiWhen,
});
export type TakiIssue = z.infer<typeof takiIssue>;
export const takiStep = z.object({
  id: z.string().regex(/^[a-z]+$/),
  name: learnerText,
  term: learnerText,
  en: z.string().min(1),
  text: z.array(learnerText).min(1).max(2),
});
export type TakiStep = z.infer<typeof takiStep>;
/** どの ステージが 滝の どの 段か。from が あれば、その 段から 上に もどった 印を 出す。 */
export const takiStage = z.object({
  stage: z.string().min(1),
  sections: z.array(z.string().min(1)).min(1).optional(),
  step: z.string(),
  from: z.string().optional(),
  /** どの 仕事の 段か（採用ページ・予約の ページ）。2つ目の 仕事で 印が はじめに もどる 理由が 分かる。 */
  page: learnerText.optional(),
});
export type TakiStage = z.infer<typeof takiStage>;
export const takiFile = z.object({
  $comment: z.string().optional(),
  /** 見積もりの 選び方ごとの、テストで 直せる 日の 数。 */
  days: z.record(z.string(), z.number().int().min(0)),
  scenes: z.array(takiScene).length(10),
  issues: z.array(takiIssue).min(1),
  steps: z.array(takiStep).length(5),
  stages: z.array(takiStage).min(1),
});
export type TakiData = z.infer<typeof takiFile>;

/** 会社の かべの「仕事の 地図」（3つの タイプと、今の 仕事の 札。docs/design/24_レクチャーの時間.md §12-2）。 */
export const shigotoTypeId = z.enum(["ses", "jutaku", "jisha"]);
export type ShigotoTypeId = z.infer<typeof shigotoTypeId>;
export const shigotoChizuFile = z.object({
  $comment: z.string().optional(),
  title: learnerText,
  /** 「今の 仕事」の 札。 */
  now: learnerText,
  types: z
    .array(
      z.object({
        id: shigotoTypeId,
        icon: z.string().min(1),
        name: learnerText,
        text: learnerText,
        color: z.string().regex(/^#[0-9a-f]{6}$/),
      }),
    )
    .length(3),
  /** その ステージの 時、札が どの タイプに 付くか。 */
  stages: z.array(z.object({ type: shigotoTypeId, stages: z.array(z.string()).min(1) })).min(1),
});
export type ShigotoChizu = z.infer<typeof shigotoChizuFile>;

/* ------------------------------------------------------------------ *
 * 先輩が 貸して くれる まんが（content/manga-kashi.json。docs/design/24_レクチャーの時間.md §10）
 * まんがの 絵と セリフは content/library/manga/ の 物を そのまま 使う。ここには「どこを 読むか・どの コマを 書くか」だけを 書く。
 * ------------------------------------------------------------------ */

/** [x, y, 幅, 高さ]。ページの 絵では なく、その コマの 四角に 対する 割合（0〜1）。 */
const komaRect = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);
/** 読む 所。page は 1から（ライブラリの まんがの ページ）、frames は 0から（無ければ ページ 全部）。 */
const mangaRead = z.object({
  page: z.number().int().min(1),
  frames: z.array(z.number().int().min(0)).min(1).optional(),
  /** ここで オートを 止めて、となりの 人と 話す（まんがの クイズの 答えの 前など）。 */
  talk: learnerText.optional(),
});
export type MangaRead = z.infer<typeof mangaRead>;
export const mangaKashiItem = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** content/library/manga/ の id。 */
  manga: z.string().min(1),
  read: z.array(mangaRead).min(1),
  /** 学生が 言葉を 書く コマ。 */
  koma: z.object({
    page: z.number().int().min(1),
    frame: z.number().int().min(0),
    /** もとの 字を かくす 白い 紙。plain = 吹き出しの 中を ぬる ／ card = チャットの 1つの 箱 ／ bubble = 新しい 吹き出し。 */
    paper: z.array(z.object({ rect: komaRect, look: z.enum(["plain", "card", "bubble"]) })).min(1),
    /** 学生の 文を 出す 所。 */
    text: komaRect,
    /** 新しい 吹き出しの しっぽの 先（話す 人の 口）。 */
    tail: z.tuple([z.number(), z.number()]).optional(),
  }),
  /** 学生に 聞く こと。 */
  ask: learnerText,
  /** AI に わたす 場面の 説明（英語。学生は 読まない）。 */
  context: z.string().min(1),
  /** 判定の 部分。どの 部分も 同じ 1つの 文を 見る（src/lib/manga-kashi.ts の judgeKoma）。 */
  fields: z.array(shitsumonField).min(1),
  ladder: hintLadder,
  /** 3回 うまく いかなかった ときに 出す 見本。 */
  model: learnerText,
  /** もとの まんがの 言葉（くらべる とき）。text は まんがの セリフに ある 文。 */
  moto: z.object({
    page: z.number().int().min(1),
    frame: z.number().int().min(0),
    text: learnerText,
  }),
  /** くらべた あとに 読む つづき。 */
  after: z.array(mangaRead).optional(),
});
export type MangaKashiItem = z.infer<typeof mangaKashiItem>;
export const mangaKashiFile = z.object({
  $comment: z.string().optional(),
  items: z.array(mangaKashiItem).min(1),
});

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
  /**
   * 現場（お客さまの 会社）の 仕事の 行。帰社日に「経験」の 欄に 1行 増える（台本の mode「genba:<id>」）。
   * 学生は 行の 下に 一言 足せる（書かなくても よい）。docs/design/19_案件の構成.md §14。
   */
  genba: z.object({
    lead: learnerText,
    /** 増えた 行の 札（英語の 印）。 */
    badge: z.string().min(1),
    noteLead: learnerText,
    frames: z.array(learnerText).min(1),
    /** 書く 所に うすく 出す 文（ふりがなを 付けられない ので 漢字を 使わない）。 */
    placeholder: learnerText.refine((s) => !/\p{Script=Han}/u.test(s), "漢字を 使わない"),
    maxLength: z.number().int().min(1),
    lines: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          icon: z.string().min(1),
          text: learnerText,
        }),
      )
      .min(1),
  }),
});
export type SkillsheetData = z.infer<typeof skillsheetFile>;

// ── ふりかえり（content/furikaeri.json。docs/design/19_案件の構成.md §14） ──

/**
 * 自分の 体験の カードを 2つの 箱に 分ける（正解を 決めない）→ 1枚 選んで 理由を 1文で 書く。
 * 理由は 型の ことば（から・ので）が 入り、longer の 字より 長ければ 合格（中身の 正しさは 見ない）。
 */
export const furikaeriSort = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  lead: learnerText,
  boxes: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        icon: z.string().min(1),
        label: learnerText,
      }),
    )
    .length(2),
  cards: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        icon: z.string().min(1),
        text: learnerText,
      }),
    )
    .min(2)
    .max(8),
  /** 全部 分けた ときの 一言。 */
  sortDone: learnerText,
  reason: z.object({
    lead: learnerText,
    frames: z.array(learnerText).min(1),
    keywords: z.array(z.string().min(1)).min(1),
    longer: z.number().int().min(1),
    miss: learnerText,
    ok: learnerText,
    /** 3回 うまく いかなかった ときに 出す 見本（あれば「つぎへ 進む」も 出る。無ければ 今までと 同じ）。 */
    model: learnerText.optional(),
    /** 3段の ヒント（押した 時だけ。ことばの 意味 → 見る 所 → 答えに 近い 形）。 */
    ladder: hintLadder,
  }),
});
export type FurikaeriSort = z.infer<typeof furikaeriSort>;
export const furikaeriFile = z.object({
  $comment: z.string().optional(),
  sorts: z.array(furikaeriSort).min(1),
});

// ── AIと 働く（content/ai-shigoto.json。docs/design/31_AIと働く.md） ──

/** お客さまの 情報を 消す（secret の 字を 全部 押すと 合格。why は 押した ときの 説明）。 */
export const aiHide = z.object({
  ask: learnerText,
  lines: z
    .array(
      z.array(
        z.object({
          text: learnerText,
          /** 押せる 字だけに 付ける。 */
          id: z
            .string()
            .regex(/^[a-z0-9-]+$/)
            .optional(),
          secret: z.boolean().optional(),
          /** 消した あとに 出る 字（例: 〔名前〕）。 */
          mask: learnerText.optional(),
          why: learnerText.optional(),
        }),
      ),
    )
    .min(1),
  ok: learnerText,
});
export const aiAnswerLine = z.object({
  no: z.number().int().min(1),
  text: z.string(),
  /** ＋（足した 行）・−（消した 行）。コードの とき だけ。 */
  sign: z.enum(["+", "-"]).optional(),
  /** まちがいの 行。空白を 取った 文が accept の どれかと 同じなら 直った。remove なら、空に すると 直った。 */
  wrong: z
    .object({
      ask: learnerText,
      accept: z.array(z.string().min(1)).optional(),
      /** 文の とき: 組ごとに どれか 1つ 要る。hasNot は 入って いたら ✕。 */
      has: z.array(z.array(z.string().min(1)).min(1)).optional(),
      hasNot: z.array(z.string().min(1)).optional(),
      remove: z.boolean().optional(),
      model: z.string(),
      miss: learnerText,
      ok: learnerText,
    })
    .optional(),
});
export const aiTask = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  hide: aiHide.optional(),
  ask: z.object({
    lead: learnerText,
    /** 頼む 物の もと（レビューの コメントなど）。書く 欄の 上に 出す。 */
    memo: z.array(learnerText).min(1).optional(),
    /** AI に 渡す 場面の 説明（英語。学生は 読まない）。 */
    context: z.string().min(1),
    fields: z.array(shitsumonField).min(1),
    model: z.array(learnerText).min(1),
  }),
  answer: z.object({
    /** AI の 返事。 */
    say: z.array(learnerText).min(1),
    /** くらべる 物（無ければ 返事だけで おわり）。 */
    kurabe: z
      .object({
        kind: z.enum(["code", "text"]),
        lead: learnerText,
        source: z.object({ title: learnerText, lines: z.array(z.string()).min(1) }),
        lines: z.array(aiAnswerLine).min(2),
        /** 合って いる 行を 押した とき。 */
        right: learnerText,
        /** まだ 残って いるのに「全部 見た」を 押した とき。 */
        rest: learnerText,
        done: learnerText,
        ladder: hintLadder,
      })
      .optional(),
  }),
});
export type AiTask = z.infer<typeof aiTask>;
export type AiAnswerLine = z.infer<typeof aiAnswerLine>;
export const aiShigotoFile = z.object({
  $comment: z.string().optional(),
  tasks: z.array(aiTask).min(1),
});
export type AiShigotoFile = z.infer<typeof aiShigotoFile>;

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
  hendy: z.object({
    reactions: z.array(learnerText).min(1),
    /** 名前を 聞いた あとの 反応（自己紹介の 1問目）。 */
    nice: learnerText,
    end: learnerText,
    again: learnerText,
  }),
  listen: z.object({
    food: learnerText,
    place: learnerText,
    like: learnerText,
    write: learnerText,
  }),
});
export type JikoData = z.infer<typeof jikoFile>;
export type JikoCard = z.infer<typeof jikoCard>;

// ── IDO（自社開発の 観光の アプリ。content/ido.json。docs/design/19_案件の構成.md §23-3） ──

const idoChoice = z.object({ id: z.string().regex(/^[a-z0-9-]+$/), label: learnerText });
/** 物語の 1こま（絵 1枚と 文 1つ。文は 30字まで。絵が 無い ときは icon を 出す）。 */
const idoFrame = z.object({
  text: learnerText,
  icon: z.string().min(1),
  /** public/img/ido/ の 絵（まだ 無い。置けば そのまま 替わる）。 */
  img: z
    .string()
    .regex(/^[a-z0-9-]+\.webp$/)
    .optional(),
});
export const idoStory = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** スポットの 名前（地図の 点にも 出す）。 */
  spot: learnerText,
  /** 無料で 見られる 1本か（ほかは チケットで 開く）。 */
  free: z.boolean().optional(),
  /** 地図の 上の 場所（左上からの %）。 */
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  frames: z.array(idoFrame).min(1).max(3),
});
export const idoShop = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(["eat", "stay", "buy", "do"]),
  name: learnerText,
  icon: z.string().min(1),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});
/**
 * 現地調査（ido-chosa）の スポットの 候補（docs/design/19_案件の構成.md §24）。文は docs/research/大阪城.md の 確かめた 事実だけ。
 * 3D の 位置は src/stages/ido/castle-layout.ts（教材の データには 置かない）。
 */
export const idoChosaSpot = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** スポットの 名前（3D の 札・手もとの 地図にも 出す）。 */
  name: learnerText,
  /** 場所の 紹介の 題（「ここは 〜です。」）。 */
  title: learnerText,
  /** 短い 事実（1文。30字まで）。 */
  text: learnerText,
  /** もう 1文（あれば）。 */
  more: learnerText.optional(),
  /** 「だれが」の 事実（あれば。企画シートの 事実の カードに 出す。docs/research/大阪城.md の 確かめた 事実だけ）。 */
  fact: learnerText.optional(),
  en: z.string().min(1),
  icon: z.string().min(1),
});
/** 物語と 売り方（ido-kikaku）の 材料（docs/design/19_案件の構成.md §25）。 */
export const idoKikaku = z.object({
  /** ヘンディさんの 見本の 1文を「いつ・だれが・何を」に 分けた 物（型の 札に 出す）。 */
  sample: z.object({
    spot: learnerText,
    itsu: learnerText,
    dare: learnerText,
    nani: learnerText,
  }),
  /** 値段の 3つと、無料の 物語を 見た 100人の うち 買う 人（作り物の 見こみ）。 */
  prices: z
    .array(
      z.object({
        price: z.number().int().min(1),
        buyers: z.number().int().min(0).max(100),
      }),
    )
    .length(3),
  /** 社内コンペ（ido-compe）で、企画シートの 空の 所に 入れる 見本（§26-3）。 */
  happyo: z
    .object({
      spotId: z.string(),
      story: z.array(learnerText).min(1).max(3),
      who: learnerText,
      price: z.number().int().min(1),
      priceReason: learnerText,
      shops: z.array(z.string()).min(1),
      reward: learnerText,
    })
    .optional(),
});
export const idoPlace = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 場所の 名前（スマホの 上に 出す）。 */
  name: learnerText,
  /** チケットの 値段（円。作り物）。 */
  price: z.number().int().min(0),
  stories: z.array(idoStory).min(1),
  shops: z.array(idoShop),
  /** 現地調査の スポットの 候補（ゲームの 中の 場所だけ）。 */
  spots: z.array(idoChosaSpot).optional(),
  /** 物語と 売り方の 材料（ゲームの 中の 場所だけ）。 */
  kikaku: idoKikaku.optional(),
});
export const idoFile = z.object({
  $comment: z.string().optional(),
  /** はじめに 聞く こと（表示の 言葉・国・年）。 */
  start: z.object({
    langs: z.array(idoChoice).min(2),
    countries: z.array(idoChoice).min(2),
    ages: z.array(idoChoice).min(2),
  }),
  places: z.array(idoPlace).min(1),
});
export type IdoData = z.infer<typeof idoFile>;
export type IdoChosaSpot = z.infer<typeof idoChosaSpot>;

/**
 * 企画シート（docs/design/11_三つの働き方.md §4-4）。端末に 保存する（src/lib/ido-plan.ts。DB には 送らない）。
 * 現地調査で spots（id・名前・立て札の 場所）と reason を 書き、物語・値段・店・ごほうびは ido-kikaku で 書く。
 */
export const idoPlan = z.object({
  placeId: z.string(),
  teamName: z.string(),
  spots: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        /** 3文まで。1文 30字まで（ido-kikaku で 書く）。 */
        story: z.array(z.string()).max(3),
        /** 立て札を 置いた 所（ゲームの 中だけ）。 */
        qr: z.object({ x: z.number(), z: z.number() }).nullable(),
      }),
    )
    .max(5),
  /** この 5つを 選んだ 理由（1文。§4-4 に 無いので 足した。docs/design/19_案件の構成.md §24-3）。 */
  reason: z.string(),
  freeSpotId: z.string(),
  price: z.number().int().min(0),
  shops: z.array(z.string()),
  reward: z.string(),
  /** だれに 来て ほしいか・値段の 理由（社内コンペと チームの 発表で 書く。前の 保存には 無い。§26-3）。 */
  who: z.string().optional(),
  priceReason: z.string().optional(),
});
export type IdoPlan = z.infer<typeof idoPlan>;
export type IdoPlace = z.infer<typeof idoPlace>;
export type IdoStory = z.infer<typeof idoStory>;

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

// ── 宿題の 材料（content/homework.json。docs/design/04_ことばと読む補助.md §13） ──

export const skitRole = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 台本に 出す 名前（%nickname% は 新入社員の 役の 学生の 名前）。 */
  name: learnerText,
  /** 役の 説明（「新入社員」「先輩」など）。 */
  label: learnerText,
  /** くじで 決める 組（a・b）。1人が 同じ 組の 役を 全部 言う。 */
  part: z.enum(["a", "b"]),
});

export const skitLine = z.object({
  role: z.string(),
  text: learnerText,
  /** 行の 横の 小さい 説明（「NMチャットに 書く 文」など）。 */
  note: learnerText.optional(),
});

export const skit = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  /** 配る 週。 */
  week: z.number().int().min(1),
  /** 発表する 週。 */
  present: z.number().int().min(1),
  /** どんな 場面か（1文）。 */
  scene: learnerText,
  roles: z.array(skitRole).min(2),
  /** 先生の 画面だけに 出す メモ（「背中を 合わせて 言う」など）。 */
  teacherNote: learnerText.optional(),
  /** 1分で 言える 長さ（10行まで）。 */
  lines: z.array(skitLine).min(4).max(10),
});
export type Skit = z.infer<typeof skit>;

export const dictation = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  week: z.number().int().min(1),
  /** どの 場面の セリフか。 */
  from: learnerText,
  lines: z.array(learnerText).length(3),
});
export type Dictation = z.infer<typeof dictation>;

export const summaryTest = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: learnerText,
  title: learnerText,
  week: z.number().int().min(1),
  /** まとめの テストの 番号。 */
  test: z.number().int().min(1),
  /** 出す 単語 セット（content/word-sets.json の id）。無い ときは upTo から 決める。 */
  sets: z.array(z.string()).min(1).optional(),
  /**
   * この 週までに 入って いる 単語 セットを 全部 出す（単語 テストの 番号が upTo 以下の セット）。
   * 足りない 週が あっても、ある セットだけで 作る（src/lib/homework.ts の summarySets）。
   */
  upTo: z.number().int().min(1).optional(),
  /** 出す ことばの 数（1語に 読みと 意味の 2問）。 */
  words: z.number().int().min(1),
});
export type SummaryTest = z.infer<typeof summaryTest>;

/** 「声で 言う（1分）」の 質問（先生の 端末。docs/design/04_ことばと読む補助.md §14）。 */
export const speakQuestion = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** ヘンディさんが 聞く 文（30字まで）。 */
  ask: learnerText,
  /** 「ヒントを 出す」で 出す 文の 形（答えは 書かない）。 */
  hint: learnerText,
});

export const speakSet = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 使う 週。 */
  week: z.number().int().min(1),
  title: learnerText,
  questions: z.array(speakQuestion).min(1).max(5),
});
export type SpeakSet = z.infer<typeof speakSet>;

export const homeworkFile = z.object({
  $comment: z.string().optional(),
  skits: z.array(skit).min(1),
  dictations: z.array(dictation).min(1),
  summaries: z.array(summaryTest).min(1),
  speaks: z.array(speakSet).optional(),
});
export type HomeworkData = z.infer<typeof homeworkFile>;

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

/**
 * オープニングの 動画の セリフと 字幕（content/movies/*.json。docs/design/24_オープニングの動画.md）。
 * start・end は 動画の 秒。who: f・m = 主人公の 女の子・男の子（未来の 自分）、both = 2人で いっしょに。
 */
export const movieLine = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    who: z.enum(["f", "m", "both"]),
    text: learnerText,
    /** 小さく 添える 英語。いちばん 大切な 最後の 1行には 付けない。 */
    en: z.string().min(1).optional(),
    start: z.number().min(0),
    end: z.number().min(0),
  })
  .refine((l) => l.end > l.start, "end は start より あと");
export const movieFile = z
  .object({
    $comment: z.string().optional(),
    id: z.string().regex(/^[a-z0-9-]+$/),
    video: z.string().min(1),
    seconds: z.number().positive(),
    lines: z.array(movieLine).min(1),
  })
  .refine(
    (m) =>
      m.lines.every((l, i) => l.end <= m.seconds && (i === 0 || l.start >= m.lines[i - 1]!.end)),
    "字幕の 時間が 重なって いるか、動画より 長い",
  );
export type MovieData = z.infer<typeof movieFile>;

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

// ── 受託：要件定義の 後半と 見積もり（content/marine.json。docs/design/19_案件の構成.md §19・§20） ──

/** 左に 出す 資料。text は docs の id、ほかは 学生の 保存から 作る 画面。 */
export const marineViewId = z.enum([
  "kikukoto",
  "nagare",
  "youkyu",
  "yoken",
  "gamen",
  "tsunagari",
  "hyo",
  "hyoB",
  "hyoC",
  "bou",
  "an",
]);
export type MarineViewId = z.infer<typeof marineViewId>;

/** 書いた 文の 決まりの 判定（need は 全部の 組から 1つずつ。not は 意味が 反対の 言い方）。 */
export const marineRule = z.object({
  min: z.number().int().min(1),
  /** 文の 終わり: ask = 質問、polite = です・ます、kinou = 〜できる 機能、any = 見ない。 */
  end: z.enum(["ask", "polite", "kinou", "any"]),
  endFix: learnerText,
  need: z.array(z.object({ anyOf: z.array(z.string().min(1)).min(1), fix: learnerText })),
  not: z.array(z.object({ anyOf: z.array(z.string().min(1)).min(1), fix: learnerText })).optional(),
});
export type MarineRule = z.infer<typeof marineRule>;

const marineBase = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 上の 帯（する ことを 1文）。 */
  lead: learnerText,
  view: marineViewId.optional(),
  /** view の 代わりに 出す 資料（docs の id）。 */
  doc: z.string().optional(),
  /** view の 代わりに 出す、自分の 聞いた メモ（content/listenings の id。書けた 所だけ 見える。もう 一度 聞ける）。 */
  listen: z.string().optional(),
  ladder: hintLadder.optional(),
};

export const marineStep = z.discriminatedUnion("kind", [
  /** 読む 確認（選ぶ 形）。 */
  z.object({
    kind: z.literal("quiz"),
    ...marineBase,
    ask: learnerText,
    options: z.array(z.object({ text: learnerText, fix: learnerText.optional() })).min(2),
    answer: z.number().int().min(0),
    ok: learnerText,
    fix: learnerText,
  }),
  /** カードを 列に 分ける。to が 2つ 以上の カードは どの 列でも よい。 */
  z.object({
    kind: z.literal("sort"),
    ...marineBase,
    columns: z
      .array(
        z.object({
          id: z.string(),
          label: learnerText,
          icon: z.string(),
          color: z.string(),
          /** はじめは 出さない 列。ほかの 列に 置けない カードだけが 残った 時、button を 押すと 出る（docs/design/24 §12-7）。 */
          later: z.object({ button: learnerText, ok: learnerText, early: learnerText }).optional(),
        }),
      )
      .min(2),
    cards: z
      .array(
        z.object({
          id: z.string(),
          icon: z.string(),
          text: learnerText,
          /** 準備で 書いた 自分の 質問（content/youken.json の memo の 箱の id）。書いて あれば text の 代わりに 出す。 */
          mine: z.string().optional(),
          to: z.array(z.string()).min(1),
          fix: learnerText,
        }),
      )
      .min(2),
    ok: learnerText,
    /** 全部の カードを この 列に 入れた 時の 一言。 */
    allIn: z.object({ col: z.string(), who: learnerText, text: learnerText }).optional(),
  }),
  /** 1つの 文を 自分で 書く。 */
  z.object({
    kind: z.literal("write"),
    ...marineBase,
    ask: learnerText,
    frame: learnerText.optional(),
    /** 見せて よい 言葉（ヒントの 言葉）。 */
    hints: z.array(learnerText).optional(),
    rule: marineRule,
    ok: learnerText,
    model: learnerText,
  }),
  /** 自分で 計算した 数字を 入れる。 */
  z.object({
    kind: z.literal("number"),
    ...marineBase,
    ask: learnerText,
    unit: learnerText,
    answer: z.number(),
    fix: learnerText,
    /** 3回 うまく いかない 時に 見せる 式。 */
    shiki: learnerText,
    ok: learnerText,
    /** この 計算が できると のびる 棒（view bou）。 */
    bar: z.string().optional(),
  }),
  /** 見る だけ（合意の 印・案の 表 など）。 */
  z.object({
    kind: z.literal("show"),
    ...marineBase,
    text: learnerText,
    stamp: learnerText.optional(),
  }),
  /** 要件の 行ごとに、要る 画面を 選ぶ（1行に 1つ 以上）。 */
  z.object({
    kind: z.literal("araidashi"),
    ...marineBase,
    rows: z
      .array(
        z.object({
          id: z.string(),
          line: learnerText,
          ask: learnerText,
          answers: z.array(z.string()).min(1),
          fix: learnerText,
        }),
      )
      .min(1),
    ok: learnerText,
  }),
  /** 線は 先に かいて ある 図の 枠に、画面の カードを 置く。 */
  z.object({ kind: z.literal("map"), ...marineBase, ok: learnerText, fix: learnerText }),
  /** 動く 見本（試作）を さわって、足りない 物を 見つける。 */
  z.object({ kind: z.literal("mihon"), ...marineBase }),
  /** 基準と 比べて カードを 出す。 */
  z.object({ kind: z.literal("poker"), ...marineBase, rounds: z.array(z.string()).min(1) }),
]);
export type MarineStep = z.infer<typeof marineStep>;
export type MarineStepOf<K extends MarineStep["kind"]> = Extract<MarineStep, { kind: K }>;

// ── 生活の ステージの 作業（content/kurashi.json。docs/design/25_生活のステージ2.md §4） ──

/** 表・紙の 資料。画面の 左と、3D の 紙・板（src/factory/doc-board.tsx）の 両方に 同じ 物を 出す。 */
export const kurashiDoc = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  icon: z.string(),
  title: learnerText,
  /** 題の 色（こい 色。字は 白）。 */
  color: z.string().regex(/^#[0-9a-f]{6}$/),
  /** 表の 列の 名前。 */
  head: z.array(learnerText).optional(),
  /** 列の はばの 割合（無ければ 同じ はば）。 */
  widths: z.array(z.number().positive()).optional(),
  rows: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        cells: z.array(learnerText).min(1),
        big: z.boolean().optional(),
      }),
    )
    .min(1),
  note: learnerText.optional(),
});
export type KurashiDoc = z.infer<typeof kurashiDoc>;

const [kurashiQuiz, kurashiSort, kurashiWrite, kurashiNumber, kurashiShow] = marineStep.options;

/** 紙・ネットの 画面に 自分で 書く 欄。num = 数字、latin = 英語（ローマ字）だけ、text = 自由。 */
export const kurashiField = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: learnerText,
  kind: z.enum(["num", "latin", "text"]),
  /** 欄の 下に 小さく 出す 形（答えは 書かない）。 */
  frame: learnerText.optional(),
  /** num の 答え。 */
  answer: z.number().optional(),
  /** latin・text: どれか 1つは 入って いて ほしい 言葉の 組。 */
  need: z.array(z.object({ anyOf: z.array(z.string()).min(1), fix: learnerText })).optional(),
  /** これだけでは 足りない 言葉（欄の 全部が この 言葉の とき）。 */
  tooShort: z.object({ anyOf: z.array(z.string()).min(1), fix: learnerText }).optional(),
  fix: learnerText,
  model: learnerText,
});
export type KurashiField = z.infer<typeof kurashiField>;

export const kurashiStep = z.discriminatedUnion("kind", [
  kurashiQuiz,
  kurashiSort,
  kurashiWrite,
  kurashiNumber,
  kurashiShow,
  /** いくつかの 欄を 自分で 書く。 */
  z.object({
    kind: z.literal("form"),
    ...marineBase,
    title: learnerText,
    fields: z.array(kurashiField).min(1),
    ok: learnerText,
  }),
  /** 資料（doc）の 行を 押して さがす。 */
  z.object({
    kind: z.literal("pick"),
    ...marineBase,
    targets: z
      .array(z.object({ ask: learnerText, row: z.string(), ok: learnerText, fix: learnerText }))
      .min(1),
  }),
  /** 新幹線の 席の 図から えらぶ。 */
  z.object({
    kind: z.literal("seat"),
    ...marineBase,
    ask: learnerText,
    rows: z.array(z.number().int()).min(2),
    taken: z.array(z.string()),
    /** 正しい 席（列の 字。行は どれでも よい）。 */
    col: z.enum(["A", "B", "C", "D", "E"]),
    ok: learnerText,
    /** 窓の 反対側・まん中や 通路の 席を えらんだ とき。 */
    fixSide: learnerText,
    fixAisle: learnerText,
  }),
]);
export type KurashiStep = z.infer<typeof kurashiStep>;
export type KurashiStepOf<K extends KurashiStep["kind"]> = Extract<KurashiStep, { kind: K }>;

export const kurashiFile = z.object({
  $comment: z.string().optional(),
  docs: z.array(kurashiDoc).min(1),
  works: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        icon: z.string(),
        title: learnerText,
        steps: z.array(kurashiStep).min(1),
      }),
    )
    .min(1),
});
export type KurashiFile = z.infer<typeof kurashiFile>;

export const marineGamen = z.object({
  id: z.string(),
  icon: z.string(),
  label: learnerText,
  /** 小さい 絵の 形（表・入力・スマホ など）。 */
  shape: z.enum(["table", "form", "list", "phone", "login", "sheet"]),
  /** 作る 日数（A 全部・B 必ずだけ・C シフトと 実績だけ。0 は 作らない）。 */
  a: z.number().min(0),
  b: z.number().min(0),
  c: z.number().min(0),
  /** 最初の 7枚は 無し。hani = お客さまの 返事で 足した 画面、yukyu = 有給の 画面、junbi = 画面では ない 仕事。 */
  from: z.enum(["hani", "yukyu", "junbi"]).optional(),
});
export type MarineGamen = z.infer<typeof marineGamen>;

export const marineRound = z.object({
  id: z.string(),
  /** 出す 画面（gamen の id）。 */
  gamen: z.string(),
  /** 見本の 回（先輩だけが 出す）。 */
  mihon: z.boolean().optional(),
  seniors: z
    .array(z.object({ who: z.enum(["okuda", "hendy"]), days: z.number(), why: learnerText }))
    .length(2),
  /** 開いた あとに する こと: ask = 理由を 聞く、why = 自分の 理由を 書く、none = 見る だけ。 */
  after: z.enum(["ask", "why", "none"]),
  write: z
    .object({
      ask: learnerText,
      frame: learnerText,
      hints: z.array(learnerText).optional(),
      rule: marineRule,
      ok: learnerText,
      model: learnerText,
    })
    .optional(),
  /** 決まった 日数と、ヘンディさんの 一言。 */
  final: z.number(),
  finalText: learnerText,
});
export type MarineRound = z.infer<typeof marineRound>;

export const marineFile = z.object({
  $comment: z.string().optional(),
  docs: z.array(
    z.object({
      id: z.string(),
      icon: z.string(),
      title: learnerText,
      rows: z.array(z.object({ head: learnerText, lines: z.array(learnerText).min(1) })).min(1),
    }),
  ),
  /** 要求カード（s06 で 出る）。 */
  youkyu: z.array(z.object({ id: z.string(), icon: z.string(), text: learnerText })).min(1),
  /** 要件定義書（学生の 保存が 無い 時の 見本も ここ）。 */
  yoken: z.object({
    title: learnerText,
    mokuteki: learnerText,
    mokutekiLabel: learnerText,
    suruLabel: learnerText,
    kinouLabel: learnerText,
    kimariLabel: learnerText,
    suru: z.array(learnerText).min(1),
    shinai: z.array(learnerText).min(1),
    kimari: z.array(learnerText).min(1),
    /** 「決まり」の 欄の 中の「まもる こと」（いつも まもる 決まり。docs/design/24 §12-7）。 */
    mamoruLabel: learnerText,
    mamoru: z.array(learnerText).min(1),
    /** お客さまの 返事の あとに 足す 行（mitsumori 章2）。 */
    hani: z.object({
      shinai: z.array(learnerText),
      kinou: z.array(z.object({ col: z.string(), text: learnerText })),
    }),
  }),
  gamen: z.array(marineGamen).min(7),
  /** 画面の つながりの 図（x・y は %。枠は 画面の id。fixed は はじめから 置いて ある）。 */
  tsunagari: z.object({
    slots: z.array(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        fixed: z.boolean().optional(),
        note: learnerText.optional(),
      }),
    ),
    lines: z.array(z.tuple([z.string(), z.string()])),
  }),
  mihon: z.object({
    tabs: z
      .array(z.object({ id: z.string(), label: learnerText, todo: learnerText, done: learnerText }))
      .length(4),
    staff: z.array(learnerText).length(3),
    shisetsu: z.array(learnerText).length(2),
    /** 要件の 行。found は 試作に 無い 物（押すと 見つかる）。where は ある 所。 */
    rows: z.array(
      z.object({
        id: z.string(),
        text: learnerText,
        found: learnerText.optional(),
        where: learnerText.optional(),
      }),
    ),
    mieru: learnerText,
    mieruFound: learnerText,
  }),
  poker: z.object({
    cards: z.array(z.number()).length(7),
    kijun: z.string(),
    kijunDays: z.number(),
    rule: z.array(learnerText).length(5),
    big: learnerText,
    same: learnerText,
    small: learnerText,
    /** だまって 合わせる 時の 判定。 */
    awaseru: learnerText,
    awaseruNg: learnerText,
    /** 授業で 使う 紙（/mitsumori-card）の、日数を 考える 画面。 */
    print: z
      .array(z.object({ icon: z.string().min(1), label: learnerText, text: learnerText }))
      .optional(),
    rounds: z.array(marineRound).min(1),
  }),
  money: z.object({
    perDay: z.number().int(),
    yosan: z.number().int(),
    /** 作る 以外の 日数の 割合（%）。 */
    rates: z.array(
      z.object({
        id: z.string(),
        label: learnerText,
        icon: z.string(),
        pct: z.number(),
        what: learnerText,
      }),
    ),
    plans: z
      .array(
        z.object({
          id: z.enum(["a", "b", "c"]),
          label: learnerText,
          text: learnerText,
          not: learnerText.optional(),
        }),
      )
      .length(3),
  }),
  works: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        icon: z.string(),
        title: learnerText,
        steps: z.array(marineStep).min(1),
        /** おわると メニューに 出る 物・直る 物。 */
        gives: z
          .array(
            z.enum([
              "youkyu",
              "yoken",
              "agreed",
              "gamen",
              "tsunagari",
              "hani",
              "mitsumori",
              "anb",
              "an",
            ]),
          )
          .optional(),
      }),
    )
    .min(1),
});
export type MarineData = z.infer<typeof marineFile>;
export type MarineWork = MarineData["works"][number];

// ── 生活の ステージ2の 画面（content/seikatsu/*.json。docs/design/25_生活のステージ2.md） ──
// 紙を 見ながら、手順（steps）を 1つずつ する。紙は 間取り図（madori）か 表（sheet）。ステージごとに 1ファイル。

const seikatsuId = z.string().regex(/^[a-z0-9-]+$/);
/** 間取り図の 1部屋。x・y・w・h は 図の 中の ％。 */
export const madoriRoom = z.object({
  id: seikatsuId,
  kind: z.enum(["heya", "kitchen", "ldk", "furo", "toilet", "genkan"]),
  icon: z.string().min(1),
  label: learnerText,
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  w: z.number().min(5).max(100),
  h: z.number().min(5).max(100),
});
export const madoriPlan = z.object({
  id: seikatsuId,
  name: learnerText,
  type: learnerText,
  walk: learnerText,
  rent: z.number().int().min(1000),
  kanri: z.number().int().min(0),
  rooms: z.array(madoriRoom).min(3),
});
export type MadoriPlan = z.infer<typeof madoriPlan>;
/** 表の 1行（cells は 列の 順）。 */
export const seikatsuRow = z.object({
  id: seikatsuId,
  icon: z.string().optional(),
  cells: z.array(learnerText).min(1),
  /** 金額（合計を 画面が 計算する 行だけ）。 */
  yen: z.number().int().min(0).optional(),
});
export const seikatsuSheet = z.object({
  kind: z.literal("sheet"),
  title: learnerText,
  /** 右上の 小さい 字（日付・名前など）。 */
  sub: learnerText.optional(),
  columns: z.array(learnerText).min(1),
  rows: z.array(seikatsuRow).min(1),
  /** 合計の 行（rows の yen を 足す。money の 手順が 終わるまで「？」）。 */
  total: learnerText.optional(),
  /** 表の 下の 説明。 */
  notes: z.array(learnerText).optional(),
});
export type SeikatsuSheet = z.infer<typeof seikatsuSheet>;
const seikatsuView = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("madori"), plans: z.array(madoriPlan).min(2).max(3) }),
  seikatsuSheet,
]);
export type SeikatsuView = z.infer<typeof seikatsuView>;

const stepBase = {
  id: seikatsuId,
  /** すること（1文）。 */
  ask: learnerText,
  /** 正解の あとの 一言。 */
  ok: learnerText,
  /** まちがえた ときの 次に する こと 1つ（「不正解。」の あとに 出す）。 */
  ng: learnerText,
  ladder: hintLadder.optional(),
};
/** 書く 欄（先輩に 伝える 画面と 同じ 決まり。exact は 日付・金額など、その とおりに 書く 物）。 */
export const seikatsuField = shitsumonField.extend({
  exact: z.array(z.string().min(1)).min(1).optional(),
});
export type SeikatsuField = z.infer<typeof seikatsuField>;
export const seikatsuStep = z.discriminatedUnion("kind", [
  /** 選ぶ（読む 確認）。clock・icon は 問いの 横に 出す 時計と 絵。 */
  z.object({
    kind: z.literal("quiz"),
    ...stepBase,
    clock: z
      .string()
      .regex(/^([01]?\d|2[0-3]):[0-5]\d$/)
      .optional(),
    icon: z.string().optional(),
    options: z
      .array(z.object({ text: learnerText, correct: z.boolean().optional() }))
      .min(2)
      .max(4),
  }),
  /** 紙の 上の 所を 押す。answers が 2つ 以上なら 全部 押す。ngBy は その 所を 押した ときだけの 説明。 */
  z.object({
    kind: z.literal("tap"),
    ...stepBase,
    answers: z.array(z.string().min(1)).min(1),
    ngBy: z.record(z.string(), learnerText).optional(),
  }),
  /** 数を 自分で 計算して 入れる。near は よく ある まちがいの 数と、その 説明。 */
  z.object({
    kind: z.literal("number"),
    ...stepBase,
    answer: z.number().int().min(0),
    unit: learnerText,
    near: z.array(z.object({ value: z.number().int(), fix: learnerText })).optional(),
    ladder: hintLadder,
  }),
  /** 欄を 自分で 書く。3回 だめなら model を 見て 進める。values は はじめから 書いて ある 字（直す 練習）。 */
  z.object({
    kind: z.literal("form"),
    ...stepBase,
    /** AI に 渡す 場面の 説明（英語。学生は 読まない）。 */
    context: z.string().min(1),
    fields: z.array(seikatsuField).min(1),
    values: z.record(z.string(), learnerText).optional(),
    model: z.record(z.string(), learnerText),
  }),
]);
export type SeikatsuStep = z.infer<typeof seikatsuStep>;
export const seikatsuPanel = z.object({
  id: seikatsuId,
  icon: z.string().min(1),
  title: learnerText,
  help: learnerText,
  view: seikatsuView,
  steps: z.array(seikatsuStep).min(1),
});
export type SeikatsuPanelData = z.infer<typeof seikatsuPanel>;
export const seikatsuFile = z.object({
  $comment: z.string().optional(),
  id: seikatsuId,
  /** 見出しの 帯の 色（こい 色。字は 白）。 */
  band: z.string().regex(/^#[0-9a-f]{6}$/),
  panels: z.array(seikatsuPanel).min(1),
});
export type SeikatsuFile = z.infer<typeof seikatsuFile>;

// ── ネオンモールの 仕事（content/neon.json。docs/design/29_ネオンモールの仕事.md） ──

export const neonFile = z.object({
  $comment: z.string().optional(),
  ui: z.object({
    place: learnerText,
    frames: learnerText,
    tsugi: learnerText,
    heard: learnerText,
  }),
  /** 声（Gemini Live）への 指示。返事の 文は 画面が 決めるので、聞く だけ。 */
  persona: z.object({ hanasu: z.string(), ichipun: z.string() }),
  /** スマホの カメラの 中で、写っては いけない 物を 見つける（はじめての 日）。 */
  shashin: z.object({
    title: learnerText,
    lead: learnerText,
    sub: learnerText,
    ng: learnerText,
    done: learnerText,
    /** 紙に 書いて ある 名前（架空の 会社）。 */
    paper: learnerText,
    board: learnerText,
    spots: z
      .array(
        z.object({
          id: z.enum(["code", "namae", "yotei"]),
          name: learnerText,
          why: learnerText,
        }),
      )
      .length(3),
    ladder: hintLadder,
  }),
  /** 話して いい ことと 秘密を 分ける（はじめての 日）。 */
  wakeru: z.object({
    title: learnerText,
    lead: learnerText,
    ok: learnerText,
    himitsu: learnerText,
    done: learnerText,
    cards: z
      .array(
        z.object({
          id: z.string(),
          icon: z.string(),
          text: learnerText,
          box: z.enum(["ok", "himitsu"]),
          why: learnerText,
        }),
      )
      .min(4),
  }),
  /** 木村さんに 見せる 買い物（6つから 3つ）。 */
  miseru: z.object({
    title: learnerText,
    lead: learnerText,
    sub: learnerText,
    go: learnerText,
    pass: learnerText,
    hanasu: learnerText,
    yen: learnerText,
    pt: learnerText,
    kinds: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z]+$/),
          /** はらう 金額。 */
          yen: z.number().int().positive(),
          /** もとの 値段（割引の 時だけ）。 */
          price: z.number().int().positive().optional(),
          icon: z.string(),
        }),
      )
      .length(6),
    hanName: learnerText,
    hanNote: learnerText,
  }),
  /** 自分の 昼ごはんの ポイント（社員食堂）。 */
  point: z.object({
    title: learnerText,
    lead: learnerText,
    rule: learnerText,
    unit: learnerText,
    check: learnerText,
    ng: learnerText,
    model: learnerText,
  }),
  /** カードが 無い 時に する こと（時計が 進む）。 */
  tokei: z.object({
    title: learnerText,
    lead: learnerText,
    iu: learnerText,
    uketsuke: learnerText,
    sagasu: learnerText,
    sagashita: z.array(learnerText).length(2),
    clock: learnerText,
  }),
  tomatta: z.object({
    title: learnerText,
    kizuku: learnerText,
    tomaru: learnerText,
    lead: learnerText,
    minutes: learnerText,
  }),
  kiroku: z.object({
    title: learnerText,
    jikan: learnerText,
    place: learnerText,
    rows: z.array(z.object({ jikan: learnerText, place: learnerText })).min(3),
  }),
  /** 夕方の エレベーターの 1分（帰社日）。 */
  ichipun: z.object({
    title: learnerText,
    lead: learnerText,
    place: learnerText,
    end: learnerText,
    left: learnerText,
    floors: z.number().int().min(2),
    seconds: z.number().int().positive(),
    /** 書いた 1字を 何秒と 数えるか（声で 話す 人と 同じ くらいに する）。 */
    secondsPerChar: z.number().positive(),
    replies: z.object({
      kazu: learnerText,
      zero: learnerText,
      card: learnerText,
      komatta: learnerText,
      tsukau: learnerText,
      dekita: learnerText,
      hai: learnerText,
      wakaranai: learnerText,
    }),
    mijikai: learnerText,
    owari: learnerText,
  }),
});
export type NeonFile = z.infer<typeof neonFile>;

/**
 * 新しい 5つの データの 形の 案（zod）。src/content/schema.ts の おわりに 足して 使う。
 * content/*.json から 機械で 作ったので、今の データとは 合って いる。まだ 型検査・lint は 動かして いない。
 * 決まった 言葉だけの 所（who・kind・id など）は、必要なら z.enum に しぼる。
 */
/** 1人が 言う こと（face は 顔。nod = うなずく・sets = 覚える 印・answer = 学生の 答えを 待つ）。 */
const serifu = z.object({
  who: speakerId,
  face: z.enum(["normal", "happy", "troubled", "thinking", "surprised"]).optional(),
  lines: z.array(learnerText.max(40)),
  nod: z.boolean().optional(),
  sets: z.string().optional(),
  answer: z.string().optional(),
});

// ── content/uchiawase.json ──
export const uchiawaseFile = z.object({
  $comment: z.string().optional(),
  people: z.array(
    z.object({
      id: z.string(),
      where: learnerText,
    }),
  ),
  /** 右の 仮の ページで 変わる 所。 */
  page: z.object({
    site: learnerText,
    url: z.string(),
    title: learnerText,
    button: learnerText,
    aki: learnerText,
    spots: z.array(
      z.object({
        id: z.string(),
        chip: learnerText,
      }),
    ),
    fields: z.array(
      z.object({
        id: z.string(),
        label: learnerText,
      }),
    ),
  }),
  /** 見る 順（上から。はじめに 当たった 1つ）。 */
  order: z.array(z.string()),
  /** お客さまに 聞ける こと（1つ = 質問 1つ）。 */
  asks: z.array(
    z.object({
      id: z.string(),
      icon: z.string(),
      spot: z.string().optional(),
      chip: learnerText.optional(),
      memo: learnerText,
      /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
      heard: z.array(z.array(z.array(z.string()))),
      /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
      iikata: z.array(learnerText),
      answer: z.array(serifu),
      /** もう 一度 聞いた 時の 答え。 */
      again: z.array(serifu),
      /** 答えの すぐ あとに「どうしてですか」と 聞いた 時の 答え。 */
      naze: z.array(serifu).optional(),
      /** 右の 仮の ページで 変わる 所。 */
      page: z
        .array(
          z.object({
            op: z.string(),
            field: z.string(),
            value: learnerText.optional(),
          }),
        )
        .optional(),
      /** 設計書（content/sekkeisho.json）の どの 行に カードが 置けるか。 */
      sekkei: z.array(z.string()).optional(),
      /** 入って いたら 当てない 言葉。 */
      not: z.array(z.string()).optional(),
      /** あとの 場面で 変わる 言葉（作る 人への メモ。画面には 出さない）。 */
      ato: z
        .array(
          z.object({
            stage: z.string(),
            section: z.string(),
            var: z.string(),
            /** 打ち合わせで 聞いた 時。 */
            kiita: z.array(learnerText),
            /** 打ち合わせで 聞かなかった 時。 */
            kikanai: z.array(learnerText),
          }),
        )
        .optional(),
      /** この 質問で、次の 画面（2人の 意見）へ 行く。 */
      goto: z.string().optional(),
      /** 「まだ 決めて いません」の 質問（設計書の「まだ 決まって いない こと」に 入る）。 */
      mitei: z.boolean().optional(),
    }),
  ),
  tsuzuki: z.object({
    /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
    heard: z.array(z.string()),
    nashi: z.array(serifu),
  }),
  hoka: z.object({
    $note: z.string().optional(),
    heardMouichido: z.array(z.string()),
    /** 「まだ 決めて いません」の 質問（設計書の「まだ 決まって いない こと」に 入る）。 */
    mitei: z.array(serifu),
    kikoenai: z.array(serifu),
    kikoenai2: z.array(serifu),
    bonyari: z.array(serifu),
    aisatsu: z.array(serifu),
    orei: z.array(serifu),
    heardBonyari: z.array(z.string()),
    heardAisatsu: z.array(z.string()),
    heardOrei: z.array(z.string()),
  }),
  iken: z.object({
    $note: z.string().optional(),
    hajime: z.array(serifu),
    lead: learnerText,
    /** 学生の 考えの 4つの 形。 */
    kangae: z.array(
      z.object({
        id: z.string(),
        icon: z.string(),
        label: learnerText,
        /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
        heard: z.array(z.array(z.array(z.string()))),
        /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
        iikata: z.array(learnerText),
        say: z.array(serifu),
        dousite: z.array(serifu),
        riyuRei: z.array(learnerText),
        /** おわりに 必ず そろえる こと。 */
        owari: z.array(serifu),
        riyu: learnerText,
        /** 設計書（content/sekkeisho.json）の どの 行に カードが 置けるか。 */
        sekkei: z
          .object({
            item: learnerText,
            need: learnerText,
            /** 数の 欄（preset = はじめから 入って いる・card = 聞いた カード・number = 学生が 数を 入れる・kimeta = 打ち合わせで 決めた 形）。 */
            limit: learnerText,
            ex: learnerText,
          })
          .optional(),
        form: z
          .object({
            label: learnerText,
            kind: z.string(),
          })
          .nullable()
          .optional(),
        /** プルリクエスト（content/sekkei.json の pull）の 7行目を これに かえる。 */
        pullLine: z
          .object({
            no: z.number(),
            field: z.string(),
            code: z.string(),
            start: z.object({
              required: z.string().optional(),
              maxLength: z.string(),
              show: z.string().optional(),
            }),
            want: z.object({
              required: z.string().optional(),
              maxLength: z.string(),
              show: z.string().optional(),
            }),
          })
          .optional(),
        /** レビューの 2つ目の コメントを これに かえる。 */
        review: z
          .object({
            text: learnerText,
            frame: learnerText,
            model: learnerText,
          })
          .optional(),
        zoom: z.array(serifu).optional(),
        hitotsuLabel: z
          .object({
            rei: z.array(learnerText),
            max: z.number(),
            nashi: learnerText,
          })
          .optional(),
        wakeru: z
          .object({
            hai: z.string(),
            iie: z.string(),
            nashi: z.string(),
          })
          .optional(),
      }),
    ),
    mijikai: z.array(serifu),
    damatte: z.array(serifu),
    matome: z.array(serifu),
  }),
  /** おわりに 必ず そろえる こと。 */
  owari: z.object({
    /** 聞かなかった 時に、相手から 言って くれる こと。 */
    tarinai: z.array(
      z.object({
        unless: z.string(),
        lines: z.array(serifu),
        gives: z.string(),
      }),
    ),
    kakunin: z.object({
      unless: z.string(),
      lines: z.array(serifu),
      gives: z.string(),
    }),
    yomu: z.object({
      lead: learnerText,
      rei: z.array(learnerText),
      /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
      heard: z.array(z.array(z.string())),
      need: z.number(),
      ok: z.array(serifu),
      mijikai: z.array(serifu),
    }),
    hoka: z.object({
      lines: z.array(serifu),
      $note: z.string().optional(),
      button: learnerText,
    }),
    shime: z.array(serifu),
  }),
  kata: z.object({
    $note: z.string().optional(),
    kiku: z.array(learnerText),
    iken: z.array(learnerText),
    riyu: z.array(learnerText),
    yomu: z.array(learnerText),
  }),
  /** 💡の 3段ヒント。 */
  ladders: z.object({
    kiku: hintLadder,
    fukaku: hintLadder,
    iken: hintLadder,
    riyu: hintLadder,
    yomu: hintLadder,
  }),
  ui: z.object({
    memoTitle: learnerText,
    kiku: learnerText,
    mic: learnerText,
    place: learnerText,
    hint: learnerText,
    owaru: learnerText,
    kangaeTitle: learnerText,
    kangaePlace: learnerText,
    riyuPlace: learnerText,
    /** 「まだ 決めて いません」の 質問（設計書の「まだ 決まって いない こと」に 入る）。 */
    mitei: learnerText,
    next: learnerText,
  }),
  /** 声の AI への 指示（英語。学生は 読まない）。 */
  persona: z.array(z.string()),
});
export type UchiawaseData = z.infer<typeof uchiawaseFile>;

// ── content/sekkeisho.json ──
export const sekkeishoFile = z.object({
  $comment: z.string().optional(),
  hyo: z.object({
    no: z.string(),
    title: learnerText,
    version: learnerText,
    by: learnerText,
    lead: learnerText,
    cols: z.object({
      item: learnerText,
      need: learnerText,
      /** 数の 欄（preset = はじめから 入って いる・card = 聞いた カード・number = 学生が 数を 入れる・kimeta = 打ち合わせで 決めた 形）。 */
      limit: learnerText,
      riyu: learnerText,
    }),
    aki: learnerText,
    top: z.object({
      id: z.string(),
      label: learnerText,
      from: z.string(),
      card: learnerText,
    }),
    /** 表の 行。 */
    rows: z.array(
      z.object({
        id: z.string(),
        label: learnerText,
        need: z.string(),
        /** 数の 欄（preset = はじめから 入って いる・card = 聞いた カード・number = 学生が 数を 入れる・kimeta = 打ち合わせで 決めた 形）。 */
        limit: z.object({
          kind: z.string(),
          text: learnerText.optional(),
          from: z.string().optional(),
          nashi: z.string().optional(),
          min: z.number().optional(),
          answer: z.number().optional(),
          unit: learnerText.optional(),
        }),
        riyu: z.object({
          rei: learnerText.optional(),
          from: z.string().optional(),
          kind: z.string().optional(),
        }),
        needFix: learnerText.optional(),
        nai: z
          .object({
            who: z.string(),
            lines: z.array(learnerText),
            ask: z.string(),
          })
          .optional(),
        ok: learnerText.optional(),
        old: z
          .object({
            value: z.number(),
            who: z.string(),
            lines: z.array(learnerText),
          })
          .optional(),
        fix: learnerText.optional(),
        note: learnerText.optional(),
      }),
    ),
    /** 表の 下に 置ける カード。 */
    more: z.array(
      z.object({
        id: z.string(),
        label: learnerText,
        from: z.string(),
        text: learnerText,
      }),
    ),
    riyuNote: learnerText,
    ok: learnerText,
    chat: z.object({
      $note: z.string().optional(),
      with: z.string(),
      open: learnerText,
      place: learnerText,
      mae: z.array(learnerText),
      answers: z.object({
        ninzu: z.array(learnerText),
        jikan: z.array(learnerText),
        kyunin: z.array(learnerText),
      }),
      /** あとの 場面で 変わる 言葉（作る 人への メモ。画面には 出さない）。 */
      ato: z.array(learnerText),
    }),
    ladder: hintLadder,
  }),
  mitsumori: z.object({
    $comment: z.string().optional(),
    lead: learnerText,
    base: z.object({
      label: learnerText,
      days: z.number(),
      blocks: z.number(),
    }),
    perDay: z.number(),
    sizes: z.object({
      big: z.number(),
      same: z.number(),
      small: z.number(),
    }),
    pages: z.array(
      z.object({
        id: z.string(),
        icon: z.string(),
        label: learnerText,
        size: z.string(),
        blocks: z.number(),
      }),
    ),
    answer: z.object({
      days: z.number(),
      yen: z.number(),
    }),
    ok: learnerText,
    fixDays: learnerText,
    fixYen: learnerText,
    ladder: hintLadder,
    ladderTotal: hintLadder,
  }),
  kakunin: z.object({
    $note: z.string().optional(),
    with: z.string(),
    attach: z.array(learnerText),
    okuru: z.object({
      lead: learnerText,
      frame: learnerText,
      need: z.array(
        z.object({
          anyOf: z.array(z.string()),
          fix: learnerText,
        }),
      ),
      model: learnerText,
    }),
    henji: z.array(learnerText),
    button: learnerText,
    tomeru: serifu,
    kiku: z.object({
      lead: learnerText,
      /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
      heard: z.array(z.array(z.array(z.string()))),
      /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
      iikata: z.array(learnerText),
      bonyari: z.object({
        /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
        heard: z.array(z.string()),
        henji: z.array(learnerText),
        /** あとの 場面で 変わる 言葉（作る 人への メモ。画面には 出さない）。 */
        ato: serifu,
      }),
      model: learnerText,
    }),
    ok: z.array(learnerText),
    jibunDe: serifu,
    ladder: hintLadder,
  }),
  ai: z.object({
    lead: learnerText,
    watasu: z.object({
      id: z.string(),
      label: learnerText,
      button: learnerText,
    }),
    thinking: learnerText,
    done: z.array(learnerText),
    /** AIが 読んだ 物の 一覧。 */
    yonda: z.object({
      title: learnerText,
      note: learnerText,
      items: z.array(
        z.object({
          id: z.string(),
          icon: z.string(),
          label: learnerText,
          lines: z.array(learnerText),
          gives: z.string().optional(),
        }),
      ),
    }),
    kiku: z.object({
      $note: z.string().optional(),
      who: z.string(),
      lines: z.array(learnerText),
      /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
      heard: z.array(z.array(z.array(z.string()))),
      rei: z.array(learnerText),
      ok: z.array(learnerText),
      hoka: z.array(learnerText),
      wakaranai: z.array(learnerText),
    }),
  }),
});
export type SekkeishoData = z.infer<typeof sekkeishoFile>;

// ── content/kokai.json ──
export const kokaiFile = z.object({
  $comment: z.string().optional(),
  saiyo: z.object({
    url: z.string(),
    miru: z.object({
      lead: learnerText,
      kiku: z.object({
        who: z.string(),
        lines: z.array(learnerText),
        $note: z.string().optional(),
        omoidasu: z.array(learnerText),
        kotae: z.array(
          z.object({
            id: z.string(),
            /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
            heard: z.array(z.string()),
            lines: z.array(learnerText),
          }),
        ),
        hoka: z.array(learnerText),
        /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
        iikata: z.array(learnerText),
      }),
      steps: z.array(
        z.object({
          id: z.string(),
          device: z.string().optional(),
          text: learnerText,
        }),
      ),
      obo: z.object({
        done: learnerText,
        close: learnerText,
      }),
      /** あとの 場面で 変わる 言葉（作る 人への メモ。画面には 出さない）。 */
      ato: z.array(serifu),
      ladder: hintLadder,
    }),
    kokai: z.object({
      chat: z.array(
        z.object({
          who: z.string(),
          time: z.string(),
          lines: z.array(learnerText),
        }),
      ),
      button: learnerText,
      busy: learnerText,
      done: learnerText,
      e: z.array(
        z.object({
          id: z.string(),
          caption: learnerText,
          art: z.string(),
          kari: z.string().optional(),
          counter: z
            .object({
              label: learnerText,
              from: z.number(),
              to: z.number(),
              ms: z.number(),
            })
            .optional(),
        }),
      ),
    }),
  }),
  yoyaku: z.object({
    url: z.string(),
    miseru: z.object({
      lead: learnerText,
      people: z.array(z.string()),
      hajime: z.array(serifu),
      /** 見せる 順番は 自由。 */
      miseruMono: z.array(
        z.object({
          id: z.string(),
          icon: z.string(),
          label: learnerText,
        }),
      ),
      $note: z.string().optional(),
      yoyaku: z.object({
        lead: learnerText,
        kita: z.array(serifu),
        gamen: z.object({
          var: z.string(),
          /** 打ち合わせで 聞いた 時。 */
          kiita: z.array(serifu),
          /** 打ち合わせで 聞かなかった 時。 */
          kikanai: z.array(z.unknown()),
        }),
        memo: learnerText,
        kyunin: z.object({
          by: z.string(),
          hajime: z.array(serifu),
          /** 打ち合わせで 聞いた 時。 */
          kiita: z.object({
            /** 右の 仮の ページで 変わる 所。 */
            page: z.array(learnerText),
            lines: z.array(serifu),
          }),
          /** 打ち合わせで 聞かなかった 時。 */
          kikanai: z.object({
            /** 右の 仮の ページで 変わる 所。 */
            page: z.array(learnerText),
            lines: z.array(serifu),
            tasu: z.object({
              lead: learnerText,
              place: learnerText,
              max: z.number(),
              rei: z.array(learnerText),
              fix: learnerText,
            }),
            /** あとの 場面で 変わる 言葉（作る 人への メモ。画面には 出さない）。 */
            ato: z.array(serifu),
          }),
        }),
      }),
      kekka: z.object({
        lead: learnerText,
        /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
        heard: z.array(z.array(z.array(z.string()))),
        /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
        iikata: z.array(learnerText),
        ok: z.array(serifu),
        oksugi: z.object({
          $note: z.string().optional(),
          /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
          heard: z.array(z.string()),
          lines: z.array(serifu),
        }),
        model: learnerText,
      }),
      ok: z.object({
        lead: learnerText,
        /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
        heard: z.array(z.array(z.array(z.string()))),
        /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
        iikata: z.array(learnerText),
        bonyari: z.array(serifu),
        mada: z.array(serifu),
        itsu: z.object({
          var: z.string(),
          /** 打ち合わせで 聞いた 時。 */
          kiita: z.array(serifu),
          /** 打ち合わせで 聞かなかった 時。 */
          kikanai: z.array(z.unknown()),
        }),
        ok: z.array(serifu),
        model: learnerText,
      }),
      kata: z.object({
        $note: z.string().optional(),
        kekka: z.array(learnerText),
        ok: z.array(learnerText),
        kyunin: z.array(learnerText),
      }),
      /** 💡の 3段ヒント。 */
      ladders: z.object({
        kekka: hintLadder,
        ok: hintLadder,
        kyunin: hintLadder,
      }),
    }),
    kokai: z.object({
      button: learnerText,
      busy: learnerText,
      done: learnerText,
      /** 公開の 日の できごと（1つずつ「つぎへ」）。 */
      nagare: z.array(
        z.object({
          time: z.string(),
          kind: z.string(),
          text: learnerText.optional(),
          who: z.string().optional(),
          lines: z.array(learnerText).optional(),
          face: z.string().optional(),
        }),
      ),
      $note: z.string().optional(),
    }),
  }),
});
export type KokaiData = z.infer<typeof kokaiFile>;

// ── content/genin.json ──
export const geninFile = z.object({
  $comment: z.string().optional(),
  genin: z.object({
    lead: learnerText,
    /** 昨日 変えた 物（出す・消すを 学生が 切りかえる）。 */
    kaeta: z.array(
      z.object({
        id: z.string(),
        time: z.string(),
        icon: z.string(),
        label: learnerText,
        off: learnerText,
      }),
    ),
    toggle: z.object({
      on: learnerText,
      off: learnerText,
    }),
    $note: z.string().optional(),
    kekka: z.array(
      z.object({
        when: z.object({
          kokai: z.boolean(),
          coupon: z.boolean().optional(),
        }),
        ok: z.boolean(),
        text: learnerText,
        device: z.string().optional(),
      }),
    ),
    modosu: learnerText,
    done: z.object({
      when: z.object({
        kokai: z.boolean(),
        shashin: z.boolean(),
        coupon: z.boolean(),
      }),
      text: learnerText,
    }),
    mada: z.object({
      when: z.object({
        kokai: z.boolean(),
        shashin: z.boolean(),
        coupon: z.boolean(),
      }),
      text: learnerText,
    }),
    doushite: z.object({
      ask: learnerText,
      $note: z.string().optional(),
      show: z.string(),
    }),
    ladder: hintLadder,
  }),
  tasu: z.object({
    lead: learnerText,
    table: z.object({
      title: learnerText,
      /** 表の 行。 */
      rows: z.array(learnerText),
    }),
    frame: learnerText,
    /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
    heard: z.array(z.array(z.array(z.string()))),
    rei: z.array(learnerText),
    max: z.number(),
    fix: learnerText,
    ok: z.array(serifu),
    $note: z.string().optional(),
    ladder: hintLadder,
  }),
  saitest: z.object({
    lead: learnerText,
    /** 直した 行の 番号。 */
    naoshita: z.array(z.number()),
    all: z.number(),
    dake: serifu,
    nai: serifu,
    nokori: serifu,
    run: learnerText,
    done: learnerText,
    $note: z.string().optional(),
    ladder: hintLadder,
  }),
});
export type GeninData = z.infer<typeof geninFile>;

// ── content/video.json ──
export const videoFile = z.object({
  $comment: z.string().optional(),
  /** ビデオ。scenes を 順に 出す。 */
  videos: z.array(
    z.object({
      id: z.string(),
      title: learnerText,
      who: z.string(),
      art: z
        .object({
          scene: z.string(),
          kari: z.string(),
        })
        .optional(),
      scenes: z.array(
        z.object({
          id: z.string(),
          show: z.string(),
          lines: z.array(learnerText).optional(),
          var: z.string().optional(),
          /** 打ち合わせで 聞いた 時。 */
          kiita: z.array(learnerText).optional(),
          /** 打ち合わせで 聞かなかった 時。 */
          kikanai: z.array(learnerText).optional(),
        }),
      ),
      replay: learnerText.optional(),
      kotae: z
        .object({
          place: learnerText,
          mic: learnerText,
          /** 学生の 言い方の 例（ヒントの 3段目と、テストに 使う）。 */
          iikata: z.array(learnerText),
          kata: z.array(learnerText),
          mijikai: z.array(learnerText),
          aikotoba: z.array(
            z.object({
              id: z.string(),
              /** 当たる 言葉。外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ（空白と 句読点は 見ない）。 */
              heard: z.array(z.string()),
              unlessMemo: z.array(z.string()).optional(),
              lines: z.array(learnerText),
            }),
          ),
          itsumo: z.array(learnerText),
          memo: z.object({
            id: z.string(),
            title: learnerText,
            text: z.string(),
          }),
        })
        .optional(),
    }),
  ),
  /** 答えの すぐ あとに「どうしてですか」と 聞いた 時の 答え。 */
  naze: z.object({
    $note: z.string().optional(),
    lead: learnerText,
    place: learnerText,
    frame: learnerText,
    rei: z.array(learnerText),
    max: z.number(),
    mijikai: learnerText,
    ladder: hintLadder,
  }),
});
export type VideoData = z.infer<typeof videoFile>;

// ── content/code-shigoto.json・content/junban.json（docs/design/32_1人で進める仕事.md） ──
/** 見本の 無い 所で 自分の 言葉で 書く 欄（聞く・した ことを 書く・わけを 伝える）。 */
const jibunWrite = z.object({
  lead: learnerText,
  /** AI に 渡す 場面の 説明（英語。学生は 読まない）。 */
  context: z.string().min(1),
  fields: z.array(shitsumonField).min(1),
  /** 3回 伝わらなかった ときの 見本。 */
  model: z.array(learnerText).min(1),
  /** 伝わった ときの 返事。 */
  who: speakerId,
  reply: z.array(learnerText).min(1),
});
export type JibunWrite = z.infer<typeof jibunWrite>;
const codeValue = z.union([z.number(), z.string()]);
export const codeParam = z.object({
  id: z.string().regex(/^[a-z]+$/),
  label: learnerText,
  /** あれば 選ぶ 欄（曜日・場所など）。無ければ 数を 打つ。 */
  options: z.array(z.string().min(1)).min(2).optional(),
});
export type CodeParam = z.infer<typeof codeParam>;
export const codeCase = z.object({ args: z.array(codeValue).min(1), want: codeValue });
export type CodeCase = z.infer<typeof codeCase>;
export const codeTask = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  no: z.number().int().positive(),
  /** チケットの 文（足りない 所が ある ことも ある）。 */
  body: z.array(learnerText).min(1),
  /** レビューする 仕事だけ: ほかの 人の コード（行の 番号を 付けて 出す）。 */
  code: z.array(z.string()).optional(),
  kiku: jibunWrite.optional(),
  /** 聞いて 分かった こと（コードを 書く 時に、チケットの 下に 出す）。 */
  notes: z.array(learnerText).optional(),
  tsukuru: z
    .object({
      lead: learnerText,
      file: z.string().min(1),
      /** 作る 関数の 名前。 */
      fn: z.string().regex(/^[A-Za-z]+$/),
      params: z.array(codeParam).min(1).max(2),
      /** 答えの 名前（「送料」など）。outOptions が あれば 選ぶ 欄（"open" など、コードの 値の まま）。 */
      out: learnerText,
      outOptions: z.array(z.string().min(1)).min(2).optional(),
      start: z.array(z.string()).min(1),
      /** 前の 仕事の、自分の コードと テストから 始める（その id。無い 時は 前の 見本から）。 */
      carry: z.string().optional(),
      startCases: z.array(codeCase),
      /** 自分の テストに 要る 物（when は 引数の 順。値が 同じか、min〜max の 中か）。 */
      must: z.array(
        z.object({
          when: z.array(
            z.object({
              is: z.array(codeValue).optional(),
              min: z.number().optional(),
              max: z.number().optional(),
            }),
          ),
          miss: learnerText,
        }),
      ),
      /** 画面が 確かめる 物（学生の テストに 無い 所も 見る）。 */
      checks: z.array(codeCase.extend({ miss: learnerText })).min(1),
      model: z.array(z.string()).min(1),
      modelCases: z.array(codeCase).min(1),
      ok: learnerText,
      ladder: hintLadder,
    })
    .optional(),
  dasu: jibunWrite.optional(),
});
export type CodeTask = z.infer<typeof codeTask>;
/** コードを 書く 仕事（tsukuru の ある 物）。 */
export type MakeTask = CodeTask & { tsukuru: NonNullable<CodeTask["tsukuru"]> };
export const codeShigotoFile = z.object({
  $comment: z.string().optional(),
  tasks: z.array(codeTask).min(1),
});
export const junbanTask = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: learnerText,
  lead: learnerText,
  /** 今の 時間。 */
  now: learnerText,
  cards: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z]+$/),
        icon: z.string().min(1),
        from: speakerId,
        what: learnerText,
        until: learnerText,
        time: learnerText,
        /** 今、だれが 困って いるか。 */
        now: learnerText,
        /** この カードが 正しい 順番に 無い とき（上から 見て 最初の 1つ だけ 出す）。 */
        miss: learnerText,
      }),
    )
    .min(3)
    .max(5),
  order: z.array(z.string()).min(3),
  ok: learnerText,
  ladder: hintLadder,
  why: jibunWrite,
});
export type JunbanTask = z.infer<typeof junbanTask>;
export const junbanFile = z.object({
  $comment: z.string().optional(),
  tasks: z.array(junbanTask).min(1),
});
