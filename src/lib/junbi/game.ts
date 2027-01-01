import { acceptsKey, typingKana, typingView } from "@/lib/junbi/typing";

/**
 * IT 用語の シューティングの 決まり（docs/design/36_パソコンの準備.md §6）。
 * 画面も 音も 使わない 計算だけ。tick（時間）と key（打つ）と answer（意味）で 進み、起きた ことを on で 知らせる。
 */

export interface GameWord {
  id: string;
  word: string;
  en: string;
}
export interface GameLevel {
  words: GameWord[];
  /** 一度に 出る 岩の 数。 */
  rocks: number;
  /** 音だけで 出る 語の id。 */
  listen?: readonly string[];
}
export interface GameConfig {
  levels: GameLevel[];
  boss: GameWord[];
  /** 4択の まちがいに 使う 語（出る 語も 入って よい）。 */
  pool: GameWord[];
  /** 意味が 近くて 迷う 組（4択に いっしょに 出さない）。 */
  near?: readonly (readonly string[])[];
  /** 音だけモード。 */
  listenOnly: boolean;
  /** 声が 出せるか（出せない ときは、音だけの 岩を 字に する）。 */
  voice: boolean;
}

export const SHIELD = 5;
/** 聞き直し 2回、または まちがった キー 4つで 字を 出す。 */
export const LISTEN_TRIES = 2;
const LISTEN_MISS = 4;
/** 同じ 語が 戻って くる 回数（これより 後は 出さない。終わらなく ならない）。 */
const RETURN_MAX = 1;
const ROW_LANES = [0, -0.62, 0.62];
/** こわした 所に、つぎの 岩を 出さない 時間（前の 岩の 意味が、つぎの 言葉に 重なって 見えない ように）。 */
export const CLEAR_MS = 1400;

export interface Rock {
  uid: number;
  word: GameWord;
  raw: string;
  /** 0 = 遠く ／ 1 = 船の 前。 */
  at: number;
  /** 0→1 に かかる ミリ秒。 */
  life: number;
  lane: number;
  height: number;
  boss: boolean;
  listen: boolean;
  /** 音だけの 岩の 字を 見せたか。 */
  shown: boolean;
  replays: number;
  misses: number;
  /** 前に 外して 戻って きた 語。 */
  returned: number;
}

export type GameEvent =
  | { t: "spawn"; rock: Rock }
  | { t: "aim"; rock: Rock }
  | { t: "key"; rock: Rock; ok: boolean }
  | { t: "ask"; rock: Rock }
  | { t: "hit"; rock: Rock; combo: number; points: number; last: boolean }
  | { t: "wrong"; rock: Rock }
  | { t: "crash"; rock: Rock }
  | { t: "level"; level: number; boss: boolean }
  | { t: "end"; cleared: boolean };

export interface GameStats {
  keysOk: number;
  keysNg: number;
  kana: number;
  /** 打って いた 時間（はじめの キーから 語の おわりまで）。 */
  typeMs: number;
  meaningOk: number;
  meaningNg: number;
  maxCombo: number;
  score: number;
  words: number;
  cleared: boolean;
}

export type Grade = "S" | "A" | "B" | "C";
export interface GameResult {
  grade: Grade;
  /** 正確さ（％）。 */
  accuracy: number;
  /** 1分に 打った かなの 数。 */
  speed: number;
  meaningOk: number;
  meaningAll: number;
  maxCombo: number;
  score: number;
  cleared: boolean;
}

export function resultOf(s: GameStats): GameResult {
  const keys = s.keysOk + s.keysNg;
  const accuracy = keys ? Math.round((s.keysOk / keys) * 100) : 0;
  const speed = s.typeMs > 500 ? Math.round((s.kana * 60_000) / s.typeMs) : 0;
  const meaningAll = s.meaningOk + s.meaningNg;
  const meaning = meaningAll ? s.meaningOk / meaningAll : 0;
  const points = accuracy * 0.45 + meaning * 35 + Math.min(1, speed / 90) * 20;
  const grade: Grade =
    s.cleared && points >= 93 ? "S" : s.cleared && points >= 80 ? "A" : points >= 55 ? "B" : "C";
  return {
    grade,
    accuracy,
    speed,
    meaningOk: s.meaningOk,
    meaningAll,
    maxCombo: s.maxCombo,
    score: s.score,
    cleared: s.cleared,
  };
}

/** 一番 よい 記録（点の 高い ほう）。 */
export const betterResult = (a: GameResult | null | undefined, b: GameResult): GameResult =>
  a && a.score >= b.score ? a : b;

const shuffle = <T>(xs: readonly T[], rng: () => number): T[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

export class TypingGame {
  rocks: Rock[] = [];
  aimed: Rock | null = null;
  /** 意味の 4択（出て いる 間だけ）。 */
  choices: GameWord[] | null = null;
  phase: "banner" | "play" | "end" = "banner";
  level = 0;
  shield = SHIELD;
  combo = 0;
  readonly stats: GameStats = {
    keysOk: 0,
    keysNg: 0,
    kana: 0,
    typeMs: 0,
    meaningOk: 0,
    meaningNg: 0,
    maxCombo: 0,
    score: 0,
    words: 0,
    cleared: false,
  };
  private uid = 0;
  private banner = 0;
  private queue: { word: GameWord; returned: number }[] = [];
  private gap = 0;
  /** さいごに こわした 所と、それからの 時間。 */
  private hitLane: number | null = null;
  private sinceHit = Infinity;
  /** 打つのが 速い 人ほど 小さい（岩が 速い）。 */
  private ease = 1.3;
  private typing = false;
  private cfg: GameConfig;
  private rng: () => number;
  private on: (e: GameEvent) => void;

  constructor(cfg: GameConfig, on: (e: GameEvent) => void, rng: () => number = Math.random) {
    this.cfg = cfg;
    this.on = on;
    this.rng = rng;
  }

  get bossLevel(): boolean {
    return this.level === this.cfg.levels.length;
  }
  get bossLeft(): number {
    return this.bossLevel ? this.queue.length + this.rocks.length : 0;
  }

  start(): void {
    this.enter(0);
  }

  private enter(level: number): void {
    this.level = level;
    const boss = this.bossLevel;
    const words = boss ? this.cfg.boss : this.cfg.levels[level]!.words;
    this.queue = (boss ? [...words] : shuffle(words, this.rng)).map((word) => ({
      word,
      returned: 0,
    }));
    this.phase = "banner";
    this.banner = boss ? 2600 : 2000;
    this.gap = 0;
    this.on({ t: "level", level, boss });
  }

  /** dt ミリ秒 進める（画面の 1こまごと）。 */
  tick(dt: number): void {
    if (this.phase === "end") return;
    if (this.phase === "banner") {
      this.banner -= dt;
      if (this.banner <= 0) this.phase = "play";
      return;
    }
    if (this.typing && this.aimed && !this.choices) this.stats.typeMs += dt;
    // 意味を 考える 間は ほとんど 止まる。打って いる 間は 少し ゆっくり
    const slow = this.choices ? 0.08 : this.aimed?.raw ? 0.7 : 1;
    for (const r of [...this.rocks]) {
      r.at += (dt * slow) / r.life;
      if (r.at >= 1) this.crash(r);
      if (this.phase !== "play") return;
    }
    this.gap -= dt;
    this.sinceHit += dt;
    if (this.gap <= 0 && !this.choices) this.spawn();
    // さいごの 岩の 意味を 見せて から、つぎの 段へ（大きい 岩の あとは すぐ おわる）
    if (!this.rocks.length && !this.queue.length && (this.bossLevel || this.sinceHit >= CLEAR_MS))
      this.nextLevel();
  }

  private nextLevel(): void {
    if (this.bossLevel || (this.level + 1 === this.cfg.levels.length && !this.cfg.boss.length)) {
      this.finish(true);
      return;
    }
    this.enter(this.level + 1);
  }

  finish(cleared: boolean): void {
    if (this.phase === "end") return;
    this.phase = "end";
    this.stats.cleared = cleared;
    this.choices = null;
    this.aimed = null;
    this.on({ t: "end", cleared });
  }

  private spawn(): void {
    const next = this.queue[0];
    if (!next) return;
    const boss = this.bossLevel;
    const level = this.cfg.levels[this.level];
    const listen =
      this.cfg.voice &&
      (this.cfg.listenOnly || Boolean(level?.listen?.includes(next.word.id) && !next.returned));
    const max = boss || this.cfg.listenOnly ? 1 : (level?.rocks ?? 1);
    if (this.rocks.length >= max) return;
    // 音だけの 岩は 1つだけで 出す（どれを 聞いて いるか 迷わない）
    if (this.rocks.length > 0 && (listen || this.rocks.some((r) => r.listen))) return;
    const used = new Set(this.rocks.map((r) => r.lane));
    if (this.hitLane !== null && this.sinceHit < CLEAR_MS) used.add(this.hitLane);
    const lane = (boss || listen ? [0] : shuffle(ROW_LANES, this.rng)).find((l) => !used.has(l));
    // 空いて いる 所が できる まで 待つ
    if (lane === undefined) return;
    this.queue.shift();
    const n = typingKana(next.word.word).length;
    const rock: Rock = {
      uid: ++this.uid,
      word: next.word,
      raw: "",
      at: 0,
      life: (9000 + n * 2300 + (listen ? 5000 : 0) + (boss ? 6000 : 0)) * this.ease,
      lane,
      height: boss ? 0 : (this.rng() - 0.5) * 0.5,
      boss,
      listen,
      shown: !listen,
      replays: 0,
      misses: 0,
      returned: next.returned,
    };
    this.rocks.push(rock);
    this.gap = boss ? 900 : 2600 * this.ease;
    this.on({ t: "spawn", rock });
    if (listen || boss) this.aim(rock);
  }

  private aim(rock: Rock): void {
    this.aimed = rock;
    this.typing = false;
    this.on({ t: "aim", rock });
  }

  /** ねらいを 外す（ほかの 岩を 打ち直す）。 */
  release(): void {
    if (!this.aimed || this.choices || this.aimed.listen || this.aimed.boss) return;
    this.aimed.raw = "";
    this.aimed = null;
    this.typing = false;
  }

  /** 音だけの 岩を もう一度 聞く。2回 押したら 字を 出す。 */
  replay(): void {
    const r = this.aimed;
    if (!r?.listen) return;
    r.replays += 1;
    if (r.replays >= LISTEN_TRIES) r.shown = true;
  }

  /** 1つ 打つ（a〜z と -）。 */
  key(k: string): void {
    if (this.phase !== "play" || this.choices) return;
    if (!this.aimed) {
      const hit = [...this.rocks]
        .sort((a, b) => b.at - a.at)
        .find((r) => acceptsKey(r.word.word, "", k));
      if (!hit) {
        if (this.rocks.length) {
          this.stats.keysNg += 1;
          this.on({ t: "key", rock: this.rocks[0]!, ok: false });
        }
        return;
      }
      this.aim(hit);
    }
    let r = this.aimed!;
    this.typing = true;
    // 同じ 字で 始まる 岩が 2つ ある とき（ログイン・リンク）: 分かれた 字で、合う 方に ねらいを 移す
    if (!r.listen && !r.boss && !acceptsKey(r.word.word, r.raw, k)) {
      const other = this.rocks.find((x) => x !== r && acceptsKey(x.word.word, r.raw, k));
      if (other) {
        other.raw = r.raw;
        r.raw = "";
        this.aim(other);
        this.typing = true;
        r = other;
      }
    }
    if (!acceptsKey(r.word.word, r.raw, k)) {
      this.stats.keysNg += 1;
      r.misses += 1;
      if (r.listen && r.misses >= LISTEN_MISS) r.shown = true;
      this.on({ t: "key", rock: r, ok: false });
      return;
    }
    r.raw += k;
    this.stats.keysOk += 1;
    this.on({ t: "key", rock: r, ok: true });
    if (!typingView(r.word.word, r.raw).done) return;
    this.typing = false;
    this.stats.kana += typingKana(r.word.word).length;
    r.shown = true;
    const wrong = shuffle(
      this.cfg.pool.filter(
        (w) =>
          w.id !== r.word.id &&
          w.en !== r.word.en &&
          !this.cfg.near?.some((g) => g.includes(w.id) && g.includes(r.word.id)),
      ),
      this.rng,
    ).slice(0, 3);
    this.choices = shuffle([r.word, ...wrong], this.rng);
    this.on({ t: "ask", rock: r });
  }

  /** 意味を 選ぶ。 */
  answer(i: number): void {
    const r = this.aimed;
    const picked = this.choices?.[i];
    if (!r || !picked || this.phase !== "play") return;
    this.choices = null;
    if (picked.id !== r.word.id) {
      this.stats.meaningNg += 1;
      this.drop(r);
      this.on({ t: "wrong", rock: r });
      this.hurt(r);
      return;
    }
    this.stats.meaningOk += 1;
    this.stats.words += 1;
    this.combo += 1;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    const n = typingKana(r.word.word).length;
    const points = Math.round(
      (100 + n * 20 + Math.round((1 - r.at) * 100)) *
        (1 + Math.min(this.combo - 1, 10) * 0.1) *
        (r.listen ? 1.5 : 1) *
        (r.boss ? 2 : 1),
    );
    this.stats.score += points;
    // 近くまで 来る 前に 打てたら、つぎの 岩は 少し 速く
    this.ease = Math.max(0.6, Math.min(2.6, this.ease * (r.at < 0.5 ? 0.93 : 1.03)));
    this.drop(r);
    const last = this.bossLevel && this.queue.length === 0;
    this.on({ t: "hit", rock: r, combo: this.combo, points, last });
    this.gap = Math.min(this.gap, r.boss ? 1400 : 900);
    this.hitLane = r.lane;
    this.sinceHit = 0;
  }

  private drop(r: Rock): void {
    this.rocks = this.rocks.filter((x) => x !== r);
    if (this.aimed === r) {
      this.aimed = null;
      this.typing = false;
      this.choices = null;
    }
  }

  private crash(r: Rock): void {
    this.drop(r);
    this.on({ t: "crash", rock: r });
    this.hurt(r);
  }

  /** シールドが 1つ へって、語は あとで 戻って くる。 */
  private hurt(r: Rock): void {
    this.combo = 0;
    this.shield -= 1;
    this.ease = Math.min(2.6, this.ease * 1.3);
    if (this.shield <= 0) {
      this.finish(false);
      return;
    }
    if (r.returned < RETURN_MAX) this.queue.push({ word: r.word, returned: r.returned + 1 });
    this.gap = Math.max(this.gap, 1200);
  }
}
