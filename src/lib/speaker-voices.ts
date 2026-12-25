import type { AvatarConfig, Figure } from "@/lib/store";

/**
 * 登場人物ごとの 声の 設定（Gemini Live の 声 ＋ ブラウザ speechSynthesis の 声の 高さ・性別）。
 *
 * すでに 決まっている 人物の 声は そのまま 守る:
 * - ヘンディさん: Puck（content/talks.json・listenings/*.json・bug-tasks.json）
 * - 山本社長: Kore（content/talks.json・listenings/aoba-kickoff.json・meetings/aoba-kickoff.json）
 * - 受付の 人・店員さん: Leda（content/talks.json）
 * - 部長: Charon（content/talks.json）
 * - 窓口の 人・薬剤師さん・電話: Kore（content/talks.json）
 *
 * 新しく 決めた 声（tomy さん 2026-12-10）:
 * - りさ先生（teacher / risa）: 女性の 少しだけ 高めの 可愛らしい 声（Aoede / pitch 1.16）
 * - アバター（me）: 声の タイプ（未設定の ときは アバターの 体型 figure に 自動で 合わせる）で 男性（Orus）/ 女性（Leda）
 */

export interface SpeakerVoiceProfile {
  /** Gemini Live prebuiltVoiceConfig.voiceName */
  readonly geminiVoice: string;
  /** ブラウザ speechSynthesis で 優先する 性別 */
  readonly gender: "m" | "f";
  /** ブラウザ speechSynthesis の 声の 高さ（1.0 が ふつう） */
  readonly pitch: number;
  /** 読み上げの 速さ（N4 学習中の 学生に 聞きとりやすい 速さ） */
  readonly rate: number;
}

/** 固定の 登場人物の 声の プロファイル。 */
export const SPEAKER_VOICES: Record<string, SpeakerVoiceProfile> = {
  hendy: { geminiVoice: "Puck", gender: "m", pitch: 0.96, rate: 0.85 },
  yamamoto: { geminiVoice: "Kore", gender: "m", pitch: 0.9, rate: 0.85 },
  // Aoba 青山の 店の 小川店長（落ち着いた 女性の 声）
  ogawa: { geminiVoice: "Leda", gender: "f", pitch: 1.02, rate: 0.85 },
  reception: { geminiVoice: "Leda", gender: "f", pitch: 1.06, rate: 0.85 },
  waiter: { geminiVoice: "Leda", gender: "f", pitch: 1.04, rate: 0.85 },
  boss: { geminiVoice: "Charon", gender: "m", pitch: 0.82, rate: 0.84 },
  clerk: { geminiVoice: "Kore", gender: "m", pitch: 0.94, rate: 0.85 },
  pharmacist: { geminiVoice: "Kore", gender: "f", pitch: 1.0, rate: 0.85 },
  phone: { geminiVoice: "Kore", gender: "m", pitch: 0.94, rate: 0.85 },
  // 声の 会話（content/talks.json）と 同じ 声（2026-12-11）。お医者さん・管理人さんは 落ち着いた 声、配達の 人は 明るい 声
  doctor: { geminiVoice: "Charon", gender: "m", pitch: 0.92, rate: 0.85 },
  kanrinin: { geminiVoice: "Charon", gender: "m", pitch: 0.84, rate: 0.84 },
  haitatsu: { geminiVoice: "Puck", gender: "m", pitch: 1.0, rate: 0.85 },
  // 不動産屋の 人（部屋を 借りる。docs/design/25_生活のステージ2.md）: 明るい 女性の 声
  fudosan: { geminiVoice: "Kore", gender: "f", pitch: 1.02, rate: 0.85 },
  // よく 行く パン屋の 店長: 落ち着いた 女性の 声
  panya: { geminiVoice: "Leda", gender: "f", pitch: 1.0, rate: 0.85 },
  // 健康診断の 検査の 人: はっきりした 声
  kensa: { geminiVoice: "Kore", gender: "m", pitch: 0.98, rate: 0.85 },
  // りさ先生: 女性の 少しだけ 高めの 可愛らしい 声
  teacher: { geminiVoice: "Aoede", gender: "f", pitch: 1.16, rate: 0.86 },
  risa: { geminiVoice: "Aoede", gender: "f", pitch: 1.16, rate: 0.86 },
  // SES の ステージ（docs/design/12_スキルシートと面接.md §3）: 木村さんは 40代の 男性。
  // 奥田さんは 下の ライブラリの まんがと 同じ 人なので、同じ 声（okuda）を 使う
  kimura: { geminiVoice: "Charon", gender: "m", pitch: 0.88, rate: 0.84 },
  // 原田部長（木村さんの 上の 人。架空。docs/design/24 §12-3）: 低めの 落ち着いた 男性の 声
  harada: { geminiVoice: "Orus", gender: "m", pitch: 0.84, rate: 0.84 },
  // 森さん（ネオンモールの 若い 社員。社員食堂。docs/design/19_案件の構成.md §2）: 明るい 若い 女性の 声
  mori: { geminiVoice: "Kore", gender: "f", pitch: 1.1, rate: 0.85 },
  // 受託の お客さま（docs/design/19_案件の構成.md §18・§19。架空の 人）: 森本さんは 落ち着いた 女性、沢田部長は 低めの 男性の 声
  morimoto: { geminiVoice: "Kore", gender: "f", pitch: 1.02, rate: 0.85 },
  sawada: { geminiVoice: "Charon", gender: "m", pitch: 0.84, rate: 0.84 },
  // 松井社長（入社式の 社長の 話。docs/design/16_社長の話.md §3）: 落ち着いた 社長らしい 声。
  // Live で 使えると 分かって いる 声から えらんだ（読み方の 指示は scripts/generate_audio.ts の styleHintFor）
  matsui: { geminiVoice: "Charon", gender: "m", pitch: 0.86, rate: 0.82 },
  // ネクマックス: 明るく 親しみやすい マスコットボイス
  nexmax: { geminiVoice: "Zephyr", gender: "f", pitch: 1.12, rate: 0.86 },
  staff: { geminiVoice: "Orus", gender: "m", pitch: 0.92, rate: 0.86 },
  // テレビの ニュースの 人: 落ち着いた 男性の 声
  announcer: { geminiVoice: "Charon", gender: "m", pitch: 0.96, rate: 0.86 },
  announce: { geminiVoice: "Aoede", gender: "f", pitch: 1.06, rate: 0.86 },
  // 案内の 人（京都の 神社・奈良公園・神戸の 北野。聞く 練習）: 明るく 落ち着いた 女性の 声
  guide: { geminiVoice: "Leda", gender: "f", pitch: 1.04, rate: 0.85 },
  people: { geminiVoice: "Fenrir", gender: "m", pitch: 0.95, rate: 0.86 },
  yamada: { geminiVoice: "Fenrir", gender: "m", pitch: 0.98, rate: 0.86 },
  tanaka: { geminiVoice: "Orus", gender: "m", pitch: 0.95, rate: 0.86 },
  // ライブラリの まんが（academy の 登場人物。docs/design/11_ネクストメイクライブラリ.md §10）。
  // 同じ 人は いつも 同じ 声。説明（ナレーション）と 画面の 字は 落ち着いた 声。部長は boss と 同じ 声
  soka: { geminiVoice: "Leda", gender: "f", pitch: 1.1, rate: 0.86 },
  okuda: { geminiVoice: "Orus", gender: "m", pitch: 0.9, rate: 0.85 },
  shirai: { geminiVoice: "Fenrir", gender: "m", pitch: 1.0, rate: 0.86 },
  shinjin: { geminiVoice: "Puck", gender: "m", pitch: 1.04, rate: 0.86 },
  customer: { geminiVoice: "Aoede", gender: "f", pitch: 1.02, rate: 0.84 },
  anata: { geminiVoice: "Leda", gender: "f", pitch: 1.14, rate: 0.86 },
  couple: { geminiVoice: "Aoede", gender: "f", pitch: 1.12, rate: 0.86 },
  senpai: { geminiVoice: "Kore", gender: "f", pitch: 1.04, rate: 0.85 },
  bucho: { geminiVoice: "Charon", gender: "m", pitch: 0.82, rate: 0.84 },
  obaasan: { geminiVoice: "Kore", gender: "f", pitch: 0.92, rate: 0.82 },
  narration: { geminiVoice: "Charon", gender: "m", pitch: 0.94, rate: 0.84 },
  gamen: { geminiVoice: "Kore", gender: "f", pitch: 1.0, rate: 0.86 },
};

// 大学生の アバターの 声（tomy さん 2026-12-11: 若くて 元気な 男性・女性の 声）
export const AVATAR_VOICE_PROFILES: Record<Figure, SpeakerVoiceProfile> = {
  m: { geminiVoice: "Fenrir", gender: "m", pitch: 1.04, rate: 0.88 },
  f: { geminiVoice: "Leda", gender: "f", pitch: 1.12, rate: 0.88 },
};

const DEFAULT_PROFILE: SpeakerVoiceProfile = SPEAKER_VOICES.nexmax!;

/** アバターの 声の 性別（明示的に 選んで いれば それ、未設定なら 体型 figure に 合わせる）。 */
export function avatarVoiceGender(
  avatar: Pick<AvatarConfig, "figure" | "voiceGender"> | undefined,
): Figure {
  return avatar?.voiceGender ?? avatar?.figure ?? "m";
}

/** 話者 id（who）から 声の プロファイルを 返す。me の ときは アバターの 声の 性別で 決める。 */
export function voiceProfileFor(
  who: string | undefined,
  genderForMe: Figure = "m",
): SpeakerVoiceProfile {
  if (who === "me") return AVATAR_VOICE_PROFILES[genderForMe];
  if (who && SPEAKER_VOICES[who]) return SPEAKER_VOICES[who]!;
  return DEFAULT_PROFILE;
}

const MALE_VOICE_HINT = /otoya|keita|ichiro|hattori|naoki|daichi|takumi|male|man|男/i;
const FEMALE_VOICE_HINT = /kyoko|nanami|haruka|ayumi|sayaka|mayu|o-ren|shiori|aoi|female|woman|女/i;

/** ブラウザの 日本語の 声の 一覧から、人物の 性別に近い 声を 選ぶ。 */
export function pickJaBrowserVoice(
  voices: readonly SpeechSynthesisVoice[],
  gender: "m" | "f",
): SpeechSynthesisVoice | null {
  const ja = voices.filter((v) => v.lang.toLowerCase().startsWith("ja"));
  if (ja.length === 0) return null;
  const matcher = gender === "m" ? MALE_VOICE_HINT : FEMALE_VOICE_HINT;
  const matched =
    ja.find((v) => matcher.test(v.name) && v.localService) ?? ja.find((v) => matcher.test(v.name));
  if (matched) return matched;
  return (
    ja.find((v) => v.lang.toLowerCase() === "ja-jp" && v.localService) ??
    ja.find((v) => v.lang.toLowerCase() === "ja-jp") ??
    ja[0] ??
    null
  );
}
