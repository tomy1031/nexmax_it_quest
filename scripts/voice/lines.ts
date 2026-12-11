/**
 * 声を 作る 文を 教材から 集める。声・読みは アプリと 同じ 部品で 決める
 * （speaker-voices.ts・speak-text.ts）ので、アプリが 探す id と 必ず そろう。
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { speakText } from "../../src/lib/speak-text.ts";
import { AVATAR_VOICE_PROFILES, SPEAKER_VOICES } from "../../src/lib/speaker-voices.ts";
import { buildFuriganaIndex, kanaOf } from "../../src/lib/text/furigana.ts";
import { voiceClipId } from "../../src/lib/voice-clip-id.ts";

export interface VoiceLine {
  /** 声の 名前＋読みから 決まる id（＝ 音の ファイルの 名前）。 */
  id: string;
  /** 教材の どこの 文か（人が 見る ため）。 */
  where: string;
  who: string;
  voice: string;
  /** 画面に 出る 文。 */
  text: string;
  /** 声に わたす 文。 */
  spoken: string;
  /** 正しい 読み（かな）。辞書で 決められない ときは null。 */
  kana: string | null;
}

export interface Skipped {
  where: string;
  who: string;
  text: string;
  why: string;
}

interface Beat {
  t: string;
  who?: string;
  text?: string;
  prompt?: string;
  hints?: string[];
  options?: { text: string; then?: Beat[] }[];
  else?: Record<string, Beat[]>;
}

const KINDS = { stage: "content/stages", listening: "content/listenings" } as const;
type Kind = keyof typeof KINDS;

/** 「stage:ame」「listening:aoba-kickoff」を 読む。形が ちがう・教材が 無い ときは 投げる。 */
export function parseTarget(target: string, root = "."): { kind: Kind; id: string; file: string } {
  const m = /^(stage|listening):([a-z0-9-]+)$/.exec(target.trim());
  if (!m) {
    throw new Error(
      `対象の 書き方が ちがいます:「${target}」（例 stage:ame、listening:aoba-kickoff）`,
    );
  }
  const kind = m[1] as Kind;
  const id = m[2]!;
  const file = join(root, KINDS[kind], `${id}.json`);
  if (!existsSync(file)) throw new Error(`教材が ありません: ${target}`);
  return { kind, id, file };
}

/** 選べる 対象の 一覧。 */
export function listTargets(root = "."): string[] {
  return (Object.keys(KINDS) as Kind[]).flatMap((kind) =>
    readdirSync(join(root, KINDS[kind]))
      .filter((f) => f.endsWith(".json"))
      .map((f) => `${kind}:${f.replace(/\.json$/, "")}`),
  );
}

/** 対象の 文を 全部 集める（同じ 声の 同じ 文は 1つに まとめる）。 */
export function collectLines(
  target: string,
  root = ".",
): { lines: VoiceLine[]; skipped: Skipped[] } {
  const { kind, file } = parseTarget(target, root);
  const furigana = JSON.parse(readFileSync(join(root, "content/furigana.json"), "utf8")) as {
    entries: [string, string][];
  };
  const index = buildFuriganaIndex(furigana.entries);
  const lines = new Map<string, VoiceLine>();
  const skipped: Skipped[] = [];

  const add = (where: string, who: string, text: string, voice: string) => {
    const spoken = speakText(text);
    if (!spoken) return;
    const id = voiceClipId(voice, spoken);
    if (!lines.has(id))
      lines.set(id, { id, where, who, voice, text, spoken, kana: kanaOf(spoken, index) });
  };
  const addWho = (where: string, who: string, text: string) => {
    // %nickname% などは 学生ごとに 変わるので、作り置きできない
    if (/%[a-zA-Z]+%/.test(text)) {
      skipped.push({ where, who, text, why: "名前など、学生ごとに 変わる 所が ある" });
      return;
    }
    if (who === "me") {
      // 自分の 声は 設定で 男性・女性を 選べる。両方 作る
      for (const p of Object.values(AVATAR_VOICE_PROFILES)) add(where, who, text, p.geminiVoice);
      return;
    }
    const profile = SPEAKER_VOICES[who];
    if (!profile) {
      skipped.push({ where, who, text, why: `「${who}」の 声が まだ 決まって いない` });
      return;
    }
    add(where, who, text, profile.geminiVoice);
  };

  if (kind === "listening") {
    const j = JSON.parse(readFileSync(file, "utf8")) as {
      participants: { id: string; voice?: string }[];
      script: { speaker: string; text: string }[];
    };
    const voices = new Map(j.participants.map((p) => [p.id, p.voice]));
    j.script.forEach((l, i) => {
      const voice = voices.get(l.speaker);
      const where = `${i + 1}文目`;
      if (voice) add(where, l.speaker, l.text, voice);
      else skipped.push({ where, who: l.speaker, text: l.text, why: "声が まだ 決まって いない" });
    });
  } else {
    const j = JSON.parse(readFileSync(file, "utf8")) as {
      sections: { id: string; beats: Beat[] }[];
    };
    // 画面で スピーカーボタンが 付く 文だけ（セリフ・判定・ヒント・選ぶ 前の 質問）
    const walk = (beats: Beat[] | undefined, where: string) => {
      for (const b of beats ?? []) {
        if (b.t === "say" && b.text && b.who) addWho(`${where} セリフ`, b.who, b.text);
        if (b.t === "verdict" && b.text) addWho(`${where} 判定`, "nexmax", b.text);
        if (b.t === "objective")
          for (const h of b.hints ?? []) addWho(`${where} ヒント`, "nexmax", h);
        if (b.t === "choice") {
          if (b.prompt) addWho(`${where} 質問`, "nexmax", b.prompt);
          for (const o of b.options ?? []) walk(o.then, where);
        }
        for (const arr of Object.values(b.else ?? {})) walk(arr, where);
      }
    };
    for (const s of j.sections) walk(s.beats, s.id);
  }
  return { lines: [...lines.values()], skipped };
}
