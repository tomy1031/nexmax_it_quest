/**
 * ページを 見せる（ステージ aoba-miseru。docs/design/26_ページを見せる.md）の 計算だけ（画面に よらない。tests/miseru.test.ts）。
 *
 * - ページの 様子（MiseruPage）と、AI が できる 決まった 操作（PageOp）。
 * - 山本社長の 反応: ページの 中身で 決まる（reactionOf・editReaction）。
 * - 山本社長の 答え: 聞き方の 深さで 決まる（depthOf・answerOf）。ぼんやりした 聞き方では 新しい 話は 出ない。
 * - 終わりの OK: まだ 気に なる 所が あれば「会社で 考えます」（closeOf）。
 *
 * 点数・○✕は 無い（ページの 正解は 1つでは ない）。社長が 言う 文は 全部 content/miseru.json に ある 文だけ。
 */
import miseruJson from "@content/miseru.json";
import {
  MISERU_SECTIONS,
  type MiseruData,
  type MiseruFace,
  type MiseruPage,
  type MiseruReply,
  type MiseruSection,
  type MiseruZairyo,
} from "@/content/schema";
import { hit, meetingStatement, norm, type Norm } from "@/lib/meeting/match";

export const MISERU = miseruJson as unknown as Omit<MiseruData, "ui"> & {
  ui: typeof miseruJson.ui;
};
export type { MiseruFace, MiseruPage, MiseruSection, MiseruZairyo };
export const SECTIONS = MISERU_SECTIONS;

/** 自分の 言葉・足した 言葉の 長さ（これより 長い 文は 切る）。 */
export const TOP_MAX = 24;
export const SEND_MAX = 16;
/** 1回に 読む 学生の 文の 長さ。 */
export const SAY_MAX_CHARS = 120;

export const zairyoById = (id: string): MiseruZairyo | undefined =>
  MISERU.zairyo.find((z) => z.id === id);
export const sectionLabel = (id: MiseruSection): string =>
  MISERU.sections.find((s) => s.id === id)!.label;
export const colorOf = (id: string) => MISERU.colors.find((c) => c.id === id) ?? MISERU.colors[0]!;

/** 思い・笑顔の 話（置く 所を 動かせる）。 */
export const STORY_IDS: readonly string[] = MISERU.zairyo.filter((z) => z.story).map((z) => z.id);
/** 笑顔の 中身が ある 話（「会社の 思い」だけでは、まだ 中身が 無い）。 */
const STORY_BODY = ["why", "mata"];
/** 所ごとの、無いと「まだ 分かりません」に なる 材料。 */
export const NEEDS: Partial<Record<MiseruSection, readonly string[]>> = {
  jobs: ["job1", "job2"],
  cond: ["pay", "cond", "start"],
};

export const emptyPage = (): MiseruPage => ({
  given: [],
  order: [...SECTIONS],
  top: "",
  storyAt: "apply",
  storySize: "small",
  color: "hai",
  photoAt: null,
  big: [],
  send: [],
  deco: [],
});

/** 字の 数で 切る（絵文字も 1字）。改行や 続く 空白は 1つの 空白に する。 */
export function clip(text: string, max: number): string {
  const s = text.replace(/\s+/g, " ").trim();
  const chars = [...s];
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : s;
}

// ── ページの 中身を 見る ───────────────────────────────────

export const missingIn = (page: MiseruPage, section: MiseruSection): string[] =>
  (NEEDS[section] ?? []).filter((id) => !page.given.includes(id));
export const missingAll = (page: MiseruPage): string[] =>
  SECTIONS.flatMap((s) => missingIn(page, s));

/** ページに 入って いる 思いの 話。 */
export const storiesOn = (page: MiseruPage): string[] =>
  page.given.filter((id) => STORY_IDS.includes(id));

/** 自分の 言葉が、社長の 思いの 話に つながって いる（社長から 話を 聞いた あとだけ 数える）。 */
function ownTellsStory(page: MiseruPage, heard: readonly string[]): boolean {
  if (!page.top || !heard.some((id) => STORY_BODY.includes(id))) return false;
  const h = norm(page.top);
  return MISERU.yomi.omoi.some((w) => hit(h, w));
}

/** いちばん 上に、笑顔の 話が ある（社長が 伝えたい ことが、はじめに 見える）。 */
export function storyOnTop(page: MiseruPage, heard: readonly string[]): boolean {
  const body = storiesOn(page).some((id) => STORY_BODY.includes(id));
  return (page.storyAt === "top" && body) || ownTellsStory(page, heard);
}

/** 社長が まだ 気に なって いる 所（ページの 順で 上から）。 */
export function remaining(page: MiseruPage, heard: readonly string[]): MiseruSection[] {
  return page.order.filter((s) => sectionRemains(page, s, heard));
}

function sectionRemains(
  page: MiseruPage,
  section: MiseruSection,
  heard: readonly string[],
): boolean {
  if (section === "top") return !storyOnTop(page, heard);
  if (section === "look") return page.color !== "midori";
  return missingIn(page, section).length > 0;
}

// ── AI が できる 決まった 操作 ─────────────────────────────

export type MoveTarget = MiseruSection | "story" | "photo";
export type PageOp =
  | { op: "move"; target: MoveTarget; to: "top" | "bottom" }
  | { op: "top-text"; text: string }
  | { op: "add"; ids: string[] }
  | { op: "color"; color: string }
  | { op: "size"; target: MoveTarget; to: "big" | "small" }
  | { op: "remove"; target: MoveTarget | "top-text" };

/** 操作が できなかった 訳・聞き返し。 */
export type EditMiss = "mada" | "mou" | "same" | "askTarget" | "askWhere" | "askTop";
export interface EditResult {
  page: MiseruPage;
  changed: boolean;
  /** 変わらなかった 訳（変わった ときは null）。 */
  miss: EditMiss | null;
  /** 2つ 頼まれて、片方だけ できなかった 訳。 */
  also?: EditMiss;
}

const withGiven = (page: MiseruPage, id: string): MiseruPage => {
  if (page.given.includes(id)) return page;
  const next = { ...page, given: [...page.given, id] };
  if (id === "design") return { ...next, color: "midori" };
  if (id === "photo") return { ...next, photoAt: next.photoAt ?? "look" };
  return next;
};

/** メモを AI に 渡す（その 所が できる）。 */
export const giveZairyo = withGiven;

/** 1つの 操作を する。heard は 学生が 聞いた 材料（聞いて いない 話は 入れられない）。 */
export function applyOp(page: MiseruPage, op: PageOp, heard: readonly string[]): EditResult {
  const done = (next: MiseruPage): EditResult => ({ page: next, changed: true, miss: null });
  const fail = (miss: EditMiss): EditResult => ({ page, changed: false, miss });
  switch (op.op) {
    case "add": {
      const known = op.ids.filter((id) => zairyoById(id) && heard.includes(id));
      if (known.length === 0) return fail("mada");
      const fresh = known.filter((id) => !page.given.includes(id));
      if (fresh.length === 0) {
        // 色を 変えた あとで「店の 色を 入れて」と 言われたら、もどす
        if (known.includes("design") && page.color !== "midori")
          return done({ ...page, color: "midori" });
        return fail("mou");
      }
      return done(fresh.reduce(withGiven, page));
    }
    case "top-text": {
      const text = clip(op.text, TOP_MAX);
      if (!text) return fail("askTop");
      return text === page.top ? fail("same") : done({ ...page, top: text });
    }
    case "color": {
      if (!MISERU.colors.some((c) => c.id === op.color)) return fail("askTarget");
      if (op.color === "midori" && !heard.includes("design")) return fail("mada");
      if (op.color === page.color) return fail("same");
      const next = op.color === "midori" ? withGiven(page, "design") : page;
      return done({ ...next, color: op.color });
    }
    case "move": {
      if (op.target === "story") {
        if (!STORY_IDS.some((id) => heard.includes(id))) return fail("mada");
        // まだ 渡して いない 話は、いっしょに 入れる
        const base = storiesOn(page).length
          ? page
          : STORY_IDS.filter((id) => heard.includes(id)).reduce(withGiven, page);
        const at: MiseruSection = op.to === "top" ? "top" : page.order[page.order.length - 1]!;
        const size = op.to === "top" ? "big" : "small";
        if (base === page && page.storyAt === at) return fail("same");
        return done({ ...base, storyAt: at, storySize: size });
      }
      if (op.target === "photo") {
        if (!heard.includes("photo")) return fail("mada");
        const at: MiseruSection = op.to === "top" ? "top" : "look";
        if (page.given.includes("photo") && page.photoAt === at) return fail("same");
        return done({ ...withGiven(page, "photo"), photoAt: at });
      }
      // いちばん 上の 所は 動かない（ほかの 所は、その すぐ 下へ 上がる）
      if (op.target === "top") return fail("askTarget");
      const target = op.target;
      const rest = page.order.filter((s) => s !== "top" && s !== target);
      const order: MiseruSection[] =
        op.to === "top" ? ["top", target, ...rest] : ["top", ...rest, target];
      if (order.join() === page.order.join()) return fail("same");
      // 下に 置いた 思いの 話は、いちばん 下の 所に ついて いく
      const storyAt = page.storyAt === "top" ? "top" : order[order.length - 1]!;
      return done({ ...page, order, storyAt });
    }
    case "size": {
      if (op.target === "story") {
        if (storiesOn(page).length === 0) return fail("mada");
        return page.storySize === op.to ? fail("same") : done({ ...page, storySize: op.to });
      }
      const s: MiseruSection = op.target === "photo" ? "look" : op.target;
      const has = page.big.includes(s);
      if (has === (op.to === "big")) return fail("same");
      return done({ ...page, big: has ? page.big.filter((x) => x !== s) : [...page.big, s] });
    }
    case "remove": {
      if (op.target === "top-text")
        return page.top ? done({ ...page, top: "" }) : fail("askTarget");
      if (op.target === "photo")
        return page.given.includes("photo")
          ? done({ ...page, given: page.given.filter((x) => x !== "photo"), photoAt: null })
          : fail("askTarget");
      const gone =
        op.target === "story"
          ? STORY_IDS
          : MISERU.zairyo.filter((z) => z.section === op.target && !z.story).map((z) => z.id);
      const given = page.given.filter((id) => !gone.includes(id));
      if (given.length === page.given.length) return fail("askTarget");
      return done({
        ...page,
        given,
        ...(op.target === "look" ? { color: "hai", photoAt: null } : {}),
      });
    }
  }
}

/** 続けて する（1つでも 変われば 変わった）。 */
export function applyOps(
  page: MiseruPage,
  ops: readonly PageOp[],
  heard: readonly string[],
): EditResult {
  let at = page;
  let changed = false;
  let miss: EditMiss | null = ops.length ? null : "askTarget";
  for (const op of ops) {
    const r = applyOp(at, op, heard);
    at = r.page;
    changed ||= r.changed;
    miss ??= r.miss;
  }
  return changed
    ? { page: at, changed, miss: null, ...(miss && miss !== "same" ? { also: miss } : {}) }
    : { page: at, changed, miss };
}

// ── 頼む 文を 読む（キーが 無い ときの AI。だめな ときも ここ） ──────

const Y = MISERU.yomi;
const any = (h: Norm, words: readonly string[]) => words.some((w) => hit(h, w));
const re = (h: Norm, r: RegExp) => r.test(h.raw) || r.test(h.kana);

/** 文の 中の「材料」。 */
export function zairyoIn(h: Norm): string[] {
  const out: string[] = [];
  const add = (...ids: string[]) => ids.forEach((id) => !out.includes(id) && out.push(id));
  const job1 = any(h, Y.job1);
  const job2 = any(h, Y.job2);
  const pay = any(h, Y.pay);
  const cond = any(h, Y.cond) && !any(h, Y.notCond);
  const start = any(h, Y.start);
  if (pay) add("pay");
  if (cond) add("cond");
  if (start) add("start");
  // 「先生の 給料」は 給料の 話
  if (!pay && !cond && !start) {
    if (job1) add("job1");
    if (job2) add("job2");
    if (!job1 && !job2 && any(h, Y.jobs) && !any(h, Y.notJobs)) add("job1", "job2");
  }
  if (any(h, Y.apply)) add("apply");
  if (any(h, Y.photo)) add("photo");
  if (any(h, Y.design)) add("design");
  if (storyIn(h)) add(...STORY_IDS);
  return out;
}

/** 思い・笑顔の 話の こと（「〜と 思います」は 数えない）。 */
function storyIn(h: Norm): boolean {
  if (any(h, Y.story)) return true;
  if (/(思い|おもい)(?!ま|つ|出|だ)/.test(h.raw)) return true;
  return /(抹茶|まっちゃ|カンボジア|かんぼじあ|社長|しゃちょう|学生さん|その|あの|日|ひ)の?(話|はなし)(?!し)/.test(
    h.raw,
  );
}

/** 文の 中の「所」。 */
function targetIn(h: Norm, current: MiseruSection | null): MoveTarget | null {
  if (any(h, Y.photo)) return "photo";
  if (storyIn(h) || /^(話|はなし)(を|が|も)/.test(h.raw)) return "story";
  if (any(h, Y.condAt)) return "cond";
  if (any(h, Y.jobsAt)) return "jobs";
  if (any(h, Y.applyAt)) return "apply";
  if (re(h, /(色|いろ)の(所|ところ|話|はなし)|店のよう(す|子)/)) return "look";
  if (re(h, /ここ|この(所|ところ|ぺじ)/) && current) return current;
  return null;
}

/** 「いちばん 上の 言葉を ○○に」「○○と 書いて」から、○○だけを 取る（学生の 字の まま）。 */
export function topTextIn(text: string): string | null {
  const s = text.normalize("NFKC").trim();
  const quoted = /[「『"“]([^」』"”]{1,40})[」』"”]/.exec(s)?.[1];
  const h = norm(s);
  const topWord = re(
    h,
    /(いちばん|1番|一番|1ばん)(上|うえ)|上の(言葉|文|字)|うえの(ことば|ぶん)|たいとる|題|とっぷ|見出し|みだし/,
  );
  const write = re(
    h,
    /(と|って|に|を)(書い|かい|書き|かき|変え|かえ|直し|なおし|し(て|た)|入れ|いれ)/,
  );
  if (quoted) return topWord || write ? quoted.trim() : null;
  if (!topWord) return null;
  const m =
    /(?:いちばん|一番|1番|1ばん)?\s*(?:上|うえ|タイトル|題|トップ|見出し)\s*(?:の\s*(?:言葉|ことば|文|字|ところ|所))?\s*(?:を|は|に)\s*[、,]?\s*(.+?)\s*(?:と|って|に)\s*(?:書|か(?:い|き|え)|変|直|なお|し(?:て|た)|入れ|いれ)/.exec(
      s,
    );
  const got = m?.[1]?.trim();
  if (!got) return null;
  // 「いちばん 上を 笑顔の 話に して」は 言葉では なく、動かす お願い
  const g = norm(got);
  if (/(話|はなし|写真|しゃしん|所|ところ|紹介|色)$/.test(g.raw)) return null;
  if (/^(もっと|少し|大きく|小さく)/.test(g.raw)) return null;
  return got;
}

const UP = /上|うえ|はじめ|初め|始め|最初|さいしょ|先に|さきに|(前|まえ)に|とっぷ|1番目|いちばんめ/;
const DOWN = /下|した(に|へ|の)|最後|さいご|後ろ|うしろ|(後|あと)に/;
const BIG = /大き|おおき|でか|目立|めだ/;
const SMALL = /小さ|ちいさ/;
const REMOVE =
  /消し|けし|消す|けす|いらな|要らな|削除|さくじょ|なくし|無くし|取って|とって(?!も)|やめ/;
const ADD =
  /入れ|いれ|足し|たし|書い|かい(て|た)|載せ|のせ|追加|ついか|付け|つけ|出し|だし|加え|くわえ/;

export interface EditPlan {
  ops: PageOp[];
  /** 2つに 取れる・何の ことか 分からない とき（聞き返す）。 */
  ask: "askTarget" | "askWhere" | "askTop" | null;
}

/** 日本語が 少し まちがって いても、何を したいかを 取る。 */
export function parseEdit(text: string, current: MiseruSection | null): EditPlan {
  // 「して 下さい」の「下」を、置く 所の「下」に 数えない
  const h = norm(clip(text, SAY_MAX_CHARS).replace(/下\s*さい/g, ""));
  const plan = (...ops: PageOp[]): EditPlan => ({ ops, ask: null });
  const ask = (a: EditPlan["ask"]): EditPlan => ({ ops: [], ask: a });

  const top = topTextIn(text);
  if (top) return plan({ op: "top-text", text: top });

  const target = targetIn(h, current);
  if (re(h, REMOVE)) {
    if (!target && re(h, /(言葉|ことば|たいとる)/))
      return plan({ op: "remove", target: "top-text" });
    return target ? plan({ op: "remove", target }) : ask("askTarget");
  }
  const color = MISERU.colors.find((c) => c.heard.some((w) => h.raw.includes(norm(w).raw)));
  if (color && (!target || target === "look" || re(h, /色|いろ/)))
    return plan({ op: "color", color: color.id });

  const ops: PageOp[] = [];
  const up = re(h, UP);
  const down = re(h, DOWN) && !up;
  const big = re(h, BIG);
  const small = re(h, SMALL);
  const ids = zairyoIn(h);
  if (re(h, ADD) && ids.length > 0 && !up && !down) return plan({ op: "add", ids });
  if (target && (up || down)) {
    if (target === "top") return ask("askTarget");
    ops.push({ op: "move", target, to: up ? "top" : "bottom" });
  }
  if (target && (big || small)) ops.push({ op: "size", target, to: big ? "big" : "small" });
  if (ops.length > 0) return plan(...ops);
  if ((up || down || big || small) && !target) {
    if (up && re(h, /言葉|ことば|文/)) return ask("askTop");
    return ask("askTarget");
  }
  // 「笑顔の 話を お願いします」: 渡して いない 材料なら 入れる。どこに 置くかが 要る 物は 聞き返す
  if (ids.length > 0) return plan({ op: "add", ids });
  if (target && re(h, /動か|うごか|変え|かえ|移|うつ/)) return ask("askWhere");
  return ask("askTarget");
}

// ── 山本社長の 反応（ページの 中身で 決まる） ────────────────────

export interface Reaction {
  /** どの 反応か（記録と テストが 見る）。 */
  key: string;
  face: MiseruFace;
  /** 言った あとの 顔（無ければ face の まま）。 */
  then?: MiseruFace;
  nod: boolean;
  /** 画面に 出す 文（学生の 言葉は 入れて ある。%nickname% は 画面が 入れる）。 */
  lines: string[];
  /** この 反応で 学生が 聞けた 話（材料の id）。 */
  tell: string[];
  /** 社長の 目が 行く 所（無ければ 今 出て いる 所）。 */
  gaze?: MiseruSection;
  /** 「その 日の こと」を 話し はじめる（聞く 練習へ）。 */
  mata?: boolean;
}

function reaction(
  key: string,
  r: MiseruReply,
  opts: Partial<Pick<Reaction, "tell" | "gaze" | "mata">> & {
    vars?: Record<string, string>;
  } = {},
): Reaction {
  const { vars, ...rest } = opts;
  return {
    key,
    face: r.face,
    then: r.then,
    nod: r.nod ?? false,
    lines: r.lines.map((l) =>
      vars ? l.replace(/%(words|label)%/g, (m, k: string) => vars[k] ?? m) : l,
    ),
    tell: [],
    ...rest,
  };
}

const S = MISERU.shacho;

function join(a: Reaction, b: Reaction): Reaction {
  return {
    ...b,
    key: `${a.key}+${b.key}`,
    face: a.face,
    then: b.then ?? b.face,
    nod: a.nod || b.nod,
    lines: [...a.lines, ...b.lines],
    tell: [...a.tell, ...b.tell],
  };
}

/** 笑顔の 話の つづき（前に 聞いた 所の 次から）。 */
export function storyStep(heard: readonly string[]): Reaction {
  if (!heard.includes("why"))
    return heard.includes("heart")
      ? reaction("omoi-tsuzuki", S.omoiTsuzuki, { tell: ["why"] })
      : reaction("omoi-hanasu", S.omoiHanasu, { tell: ["heart", "why"] });
  if (!heard.includes("mata")) return reaction("mata", S.mata, { mata: true });
  return reaction("zenbu", S.zenbu, { gaze: "top" });
}

/**
 * 所を 見せた ときの 反応。
 * edited は、社長の 前で いちばん 上を 直して 笑顔の 話を 出した とき（「これです」）。
 */
export function reactionOf(
  page: MiseruPage,
  section: MiseruSection,
  heard: readonly string[],
  opts: { edited?: boolean } = {},
): Reaction {
  switch (section) {
    case "top": {
      if (storyOnTop(page, heard)) {
        if (heard.includes("mata")) return reaction("top-ok", S.top.ok);
        const first = opts.edited ? reaction("kore", S.top.kore) : reaction("omoi", S.top.omoi);
        return join(first, storyStep(heard));
      }
      if (page.top) return reaction("own", S.top.own, { vars: { words: page.top } });
      // 「会社の 思い」だけが 上に ある: 覚えて いた ことを 喜んで、中身の 話を する
      if (page.storyAt === "top" && storiesOn(page).length > 0)
        return join(reaction("omoi", S.top.omoi), storyStep(heard));
      return reaction("boshu", S.top.boshu);
    }
    case "jobs":
    case "cond":
      return missingIn(page, section).length > 0
        ? reaction("aki", S.aki, { gaze: section })
        : reaction("sorotta", S.sorotta);
    case "look": {
      const color =
        page.color === "midori"
          ? reaction("iro-onaji", S.iroOnaji)
          : reaction("iro-chigau", S.iroChigau);
      return page.photoAt === "look" && page.color === "midori"
        ? join(color, reaction("shashin", S.shashin))
        : color;
    }
    case "apply":
      return page.send.length > 0 ? reaction("oubo-ato", S.ouboAto) : reaction("oubo", S.oubo);
  }
}

/** 社長の 前で ページを 直した ときの 反応（社長が 気に した ことに 合う 直し方なら 顔が 変わる）。 */
export function editReaction(
  before: MiseruPage,
  after: MiseruPage,
  heard: readonly string[],
): Reaction {
  if (!storyOnTop(before, heard) && storyOnTop(after, heard))
    return reactionOf(after, "top", heard, { edited: true });
  if (after.top && after.top !== before.top)
    return reaction("own", S.top.own, { vars: { words: after.top } });
  const more = storiesOn(after).length > storiesOn(before).length;
  if (more && after.storyAt === "top") return reaction("top-ok", S.top.ok);
  const moved = before.storyAt !== after.storyAt || before.storySize !== after.storySize;
  if (after.storyAt !== "top" && storiesOn(after).length > 0 && (more || moved))
    return reaction("shita", S.shita, { gaze: "top" });
  for (const s of ["jobs", "cond"] as const) {
    if (missingIn(after, s).length < missingIn(before, s).length)
      return missingIn(after, s).length === 0
        ? reaction("sorotta", S.sorotta)
        : reaction("aki", S.aki, { gaze: s });
  }
  if (before.color !== after.color)
    return after.color === "midori"
      ? reaction("iro-onaji", S.iroOnaji)
      : reaction("iro-chigau", S.iroChigau);
  if (after.photoAt && before.photoAt !== after.photoAt) return reaction("shashin", S.shashin);
  return reaction("hai", S.hai);
}

// ── 聞き方の 深さ ──────────────────────────────────────

/**
 * 聞き方。
 * - shime: これで よろしいですか ／ fact: 決まった こと（給料・条件・色・写真 など）を 聞く
 * - bonyari: どうですか・いいですか ／ kini: どこが 気に なりますか ／ riyu: 理由・気持ち・伝えたい こと
 * - motto: その 話を もっと 聞く ／ hatena: ほかの 質問 ／ setsumei: ページの 説明・あいさつ
 * - wakaranai: 分かりません ／ kikoenai: 短すぎて 読めない
 */
export type Depth =
  | "shime"
  | "fact"
  | "bonyari"
  | "kini"
  | "riyu"
  | "motto"
  | "hatena"
  | "setsumei"
  | "wakaranai"
  | "kikoenai";

const SHIME =
  /これで(い|よ|良|大丈夫|だいじょうぶ|ok|お願|おねが|決|き(ま|め)|終|おわ|完成|かんせい|進|すす)|この(ぺじ|まま|内容|ないよう|形|かたち)で(い|よ|良|大丈夫|だいじょうぶ|ok|お願|おねが|進|すす)|(完成|かんせい|決まり|きまり|決定|けってい|終わり|おわり)(です|に|で)|(作って|つくって|進めて|すすめて|出して|公開して|こうかいして)も?(い|よ)(い|ろ)|^ok(です)?か|おけですか/;
const KINI =
  /(気|木|機|期|記|き)に(な(る|り|っ|ら)|成)|(足|た)り(な|ま|て)|(直|なお)(し|す)|変え|かえ(た|て|ま|る)|よくな|良くな|(わる|悪)(い|く)|だめ|駄目|問題|もんだい|(不満|ふまん)|(困|こま)(っ|り|る)|(心配|しんぱい)|(違|ちが)(い|う)|(嫌|いや)(な|で)|意見|いけん|(アドバイス|あどばいす)|(改善|かいぜん)|何か(あり|ない)|なにか(あり|ない)|(もの足り|物足り)|ほしい(もの|物|こと|事|所|ところ)|(欲|ほ)しい(です)?か|(変|へん)(な|で)/;
const RIYU =
  /どうして|どして|なぜ|何故|なんで(?!す)|何で(?!す)|理由|りゆう|わけ(は|を|が)|気持ち|きもち|(思い|おもい)(?!ま|つ|出|だ)|(伝|つた)え(た|て|る)|(大切|たいせつ)|(大事|だいじ(?!ょ))|(言|い)いたい|何(を|が)(考|かんが)|なに(を|が)(考|かんが)|(考|かんが)えて|(目的|もくてき)|(夢|ゆめ)|(願|ねが)い(は|が)|何の(ため|為)|なんのため|(心|こころ)(に|の|が)/;
const MOTTO =
  /だれ|誰|どなた|どんな|もっと|(詳|くわ)し|(教|おし)え|(聞|き)(か|き)(せ|た)|その(日|ひ|時|とき|話|はなし|人|ひと|あと|後|こと|事|学生|がくせい)|(続|つづ)き|それから|それで|何と(言|い)|なんと(言|い)|(笑顔|えがお)|(忘|わす)れ|(思|おも)い(出|で|だ)|いつ(の|で|、|$)|どこで(出|だ|の)|何人|なんにん|(話|はなし)を(聞|き)/;
const BONYARI =
  /どう(です|でし|思|おも|か|$)|いかが|いい(です|と|か|ね|$)|良い(です|と|か)|よろし(い|か|$)|(大丈夫|だいじょうぶ)|(好|す)き(です|か)|きれい|(感想|かんそう)|ok|(満足|まんぞく)|(分|わ)かり(ま|やす)/;
/** 「どんな 人が ほしいですか」（応募の 条件の 話）。 */
const WANTED = /どんな(人|ひと)(が|を|に)?(ほし|欲し|応募|おうぼ|来て|きて|いい|よい|さが|探)/;
const WAKARANAI =
  /^(すみません|ごめんなさい)?(まだ|よく|ちょっと|ぜんぜん|全然)?(分|わ)か(ら|り)(ない|ません)(です)?$|^(知|し)(らない|りません)(です)?$/;

export function isQuestion(text: string): boolean {
  if (/[?？]/.test(text)) return true;
  const h = norm(text);
  if (/か$/.test(h.raw)) return true;
  if (meetingStatement(text)) return false;
  return re(
    h,
    /どこ|何|なに|なん|だれ|誰|どう|なぜ|いつ|いくら|どんな|どの|教えて|おしえて|(聞|き)かせて|(聞|き)きたい|(知|し)りたい|ください|下さい|(は|って)$/,
  );
}

export function depthOf(text: string): Depth {
  const raw = clip(text, SAY_MAX_CHARS);
  const h = norm(raw);
  if (h.raw.length < 2 || !/[ぁ-ゖ一-龠a-z]/.test(h.raw)) return "kikoenai";
  if (re(h, WAKARANAI)) return "wakaranai";
  if (re(h, SHIME)) return "shime";
  // 説明・感想（「です」「ます」で 終わる 文）は 質問では ない
  if (!/[?？]/.test(raw) && meetingStatement(raw) && !/か$/.test(h.raw)) return "setsumei";
  if (factAsked(h).length > 0 && isQuestion(raw) && (!re(h, KINI) || re(h, WANTED))) return "fact";
  // 「どう 思いますか」は 感想を 聞く ぼんやりした 聞き方
  if (re(h, RIYU)) return "riyu";
  if (re(h, KINI)) return "kini";
  if (re(h, MOTTO)) return "motto";
  if (re(h, /どこ/) && !re(h, /いい|好き|すき/)) return "kini";
  if (re(h, BONYARI)) return "bonyari";
  return isQuestion(raw) ? "hatena" : "setsumei";
}

/** 決まった ことを 聞いて いる 材料（給料・条件・色 など）。思いの 話は ここに 入れない。 */
export function factAsked(h: Norm): string[] {
  const why = re(h, RIYU);
  const ids = zairyoIn(h).filter((id) => !STORY_IDS.includes(id));
  if (re(h, /色|いろ(は|が|を|に)|でざいん/) && !ids.includes("design")) ids.push("design");
  if (re(h, WANTED)) ids.push("cond");
  // 「どうして 店を 作りますか」は 思いの 話。「どうして 緑ですか」は 色の 話
  return why ? ids.filter((id) => id === "design" || id === "pay" || id === "cond") : ids;
}

export interface Turn {
  depth: Depth;
  reaction: Reaction;
}

/** 学生の 質問への 答え（聞き方の 深さで、出る 話が 変わる）。 */
export function answerOf(
  text: string,
  section: MiseruSection,
  page: MiseruPage,
  heard: readonly string[],
): Turn {
  const depth = depthOf(text);
  return {
    depth,
    reaction: answerFor(depth, norm(clip(text, SAY_MAX_CHARS)), section, page, heard),
  };
}

function answerFor(
  depth: Depth,
  h: Norm,
  section: MiseruSection,
  page: MiseruPage,
  heard: readonly string[],
): Reaction {
  const left = remaining(page, heard);
  switch (depth) {
    case "kikoenai":
      return reaction("kikoenai", S.kikoenai);
    case "setsumei":
    case "wakaranai":
    case "shime":
      return reaction("hai", S.hai);
    case "hatena":
      return reaction("mitei", S.mitei);
    case "bonyari":
      return left.length > 0
        ? reaction("bonyari", S.bonyari, { gaze: left[0] })
        : reaction("bonyari-ok", S.bonyariOk);
    case "fact":
      return tellFacts(factAsked(h), heard);
    case "kini":
      return kini(section, page, heard);
    case "riyu":
      // 空いて いる 所で「どうして」と 聞いた ときは、その 所の 話（気持ちを 聞いた ときは 思いの 話）
      if (
        section !== "top" &&
        left.includes(section) &&
        !storyIn(h) &&
        !re(h, /伝え|つたえ|大切|たいせつ|大事|だいじ(?!ょ)|気持|きもち|考え|かんがえ|店を|みせを/)
      )
        return kini(section, page, heard);
      return storyStep(heard);
    case "motto":
      if (section !== "top" && left.includes(section) && !storyIn(h))
        return kini(section, page, heard);
      return storyStep(heard);
  }
}

function kini(section: MiseruSection, page: MiseruPage, heard: readonly string[]): Reaction {
  const here = kiniHere(section, page, heard);
  if (here) return here;
  const next = remaining(page, heard)[0];
  if (!next) return reaction("kini-nai", S.kiniNai);
  return reaction("kini-hoka", S.kiniHoka, {
    vars: { label: sectionLabel(next) },
    gaze: next,
  });
}

function kiniHere(
  section: MiseruSection,
  page: MiseruPage,
  heard: readonly string[],
): Reaction | null {
  if (section === "top")
    return storyOnTop(page, heard) ? null : reaction("kini-top", S.kiniTop, { gaze: "top" });
  if (section === "look")
    return page.color === "midori" ? null : reaction("kini-iro", S.kiniIro, { tell: ["design"] });
  if (section === "apply")
    return page.send.length > 0 ? null : reaction("oubo", S.oubo, { gaze: "apply" });
  const first = missingIn(page, section)[0];
  return first
    ? reaction("kini-aki", S.kiniAki, {
        vars: { label: zairyoById(first)!.label },
        gaze: section,
      })
    : null;
}

function tellFacts(ids: readonly string[], heard: readonly string[]): Reaction {
  // 写真は、笑顔の 話の あとで 出て くる
  if (ids[0] === "photo" && !heard.includes("why")) return reaction("shashin-mada", S.shashinMada);
  const list = ids.slice(0, 2);
  return {
    key: `tell-${list.join("-")}`,
    face: ids[0] === "photo" ? "natsukashii" : "normal",
    nod: false,
    lines: list.flatMap((id) => zairyoById(id)!.tell),
    tell: list,
  };
}

// ── 応募の 所: 学生が 先生に なる ──────────────────────────

export interface OuboAnswer {
  send: MiseruPage["send"];
  reaction: Reaction;
}

/**
 * 「どこで 仕事を さがしますか」への 答え。質問なら null（ふつうの 質問として 答える）。
 * どの 答えも 正しい（カンボジアの ことは、学生の 方が 知って いる）。
 */
export function answerOubo(text: string): OuboAnswer | null {
  const s = clip(text, SAY_MAX_CHARS);
  const h = norm(s);
  const depth = depthOf(s);
  if (depth === "kikoenai") return null;
  if (depth === "wakaranai")
    return { send: [], reaction: reaction("oubo-wakaranai", S.ouboWakaranai) };
  const found = MISERU.channels.filter((c) => any(h, c.heard));
  // 「ここは、応募の 所です。」は ページの 説明
  if (found.length === 0 && (isQuestion(s) || depth === "shime" || /^(ここ|これ|この)/.test(h.raw)))
    return null;
  if (
    found.length > 0 &&
    /か$/.test(h.raw) &&
    !/とか$|ですか$/.test(h.raw) &&
    /どこ|何/.test(h.raw)
  )
    return null;
  const send = found.length
    ? found.slice(0, 3).map((c) => ({ id: c.id, text: c.add }))
    : [{ id: null, text: clip(s.replace(/[。.!！]+$/, ""), SEND_MAX) }];
  return { send, reaction: reaction("oubo-ok", S.ouboOk) };
}

// ── 終わり方 ──────────────────────────────────────────

export type Closing =
  /** まだ 見せて いない 所が ある。 */
  | { kind: "hokamo"; section: MiseruSection; reaction: Reaction }
  /** 顔が 止まった 所が ある（「会社で 考えます」と 言って 部屋を 出る）。 */
  | { kind: "kaeru"; section: MiseruSection; reaction: Reaction }
  /** 笑顔の 話の つづきを、まだ 聞いて いない（聞く 練習へ）。 */
  | { kind: "mata"; reaction: Reaction }
  | { kind: "ok"; reaction: Reaction };

/** 「これで よろしいですか」。 */
export function closeOf(
  page: MiseruPage,
  heard: readonly string[],
  shown: readonly MiseruSection[],
): Closing {
  const unseen = page.order.find((s) => !shown.includes(s));
  if (unseen)
    return {
      kind: "hokamo",
      section: unseen,
      reaction: reaction("hokamo", S.hokamo, {
        vars: { label: sectionLabel(unseen) },
        gaze: unseen,
      }),
    };
  const left = remaining(page, heard)[0];
  if (left)
    return { kind: "kaeru", section: left, reaction: reaction("kaeru", S.kaeru, { gaze: left }) };
  if (!heard.includes("mata")) return { kind: "mata", reaction: storyStep(heard) };
  return { kind: "ok", reaction: reaction("ok", S.ok) };
}

/** もどって きた 社長の 一言。 */
export const modoruReaction = (section: MiseruSection): Reaction =>
  reaction("modoru", S.modoru, { gaze: section });

// ── 声の 社長（Gemini Live）の 言葉から 拾う ─────────────────────

/** 社長の 声の 字から、どの 話を したかを 見る（told の 関数が 来ない とき。台本の 文の 言葉だけ）。 */
export function toldIn(said: string): string[] {
  const h = norm(said);
  return Object.entries(MISERU.told)
    .filter(([, words]) => any(h, words))
    .map(([id]) => id);
}

/**
 * 社長の 声が 話した ことを、画面の 答えに 合わせる。
 * 端末で 決めた 答えが いつも 先。端末では 読めなかった 質問（hatena・setsumei・kikoenai）の ときだけ、
 * 声が 話した 事実を 台本の 文で 出す（AI が 作った 事実は、材料に 無いので 落ちる）。
 */
export function withTold(turn: Turn, told: readonly string[], heard: readonly string[]): Turn {
  if (!["hatena", "setsumei", "kikoenai"].includes(turn.depth)) return turn;
  const ids = told.filter((id) => zairyoById(id) && id !== "mata");
  if (ids.length === 0) return turn;
  if (ids.some((id) => id === "heart" || id === "why"))
    return { depth: "riyu", reaction: storyStep(heard) };
  return { depth: "fact", reaction: tellFacts(ids, heard) };
}

// ── 第3章: 工夫と 見くらべ ────────────────────────────────

export type KufuId = "own" | "send" | "photo" | "order" | "color" | "story";
export interface Kufu {
  id: KufuId;
  section: MiseruSection;
}

/** 学生が 自分で 足した・決めた 所（奥田さんの ページに 無い 物から 先に）。 */
export function kufuOf(page: MiseruPage): Kufu[] {
  const out: Kufu[] = [];
  if (page.top) out.push({ id: "own", section: "top" });
  if (page.send.length > 0) out.push({ id: "send", section: "apply" });
  if (page.photoAt) out.push({ id: "photo", section: page.photoAt });
  if (page.order.join() !== SECTIONS.join()) out.push({ id: "order", section: page.order[1]! });
  return out;
}

/** 奥田さんが 聞く 所（工夫が 無ければ、いちばん 上の 思いの 話）。 */
export const askedBy = (page: MiseruPage): Kufu =>
  kufuOf(page)[0] ?? {
    id: page.storyAt === "top" ? "story" : "color",
    section: page.storyAt === "top" ? "top" : "look",
  };

/** 奥田さんへの 質問が「どうして」まで 聞いて いるか。 */
export function asksWhy(text: string): boolean {
  const h = norm(text);
  return re(h, RIYU) || re(h, MOTTO);
}

/** 質問の 中の 所（書いて いなければ、押して いる 所）。 */
export function sectionAsked(text: string, picked: MiseruSection): MiseruSection {
  const h = norm(text);
  if (storyIn(h)) return "top";
  const target = targetIn(h, picked);
  if (target === "story") return "top";
  if (target === "photo") return picked === "top" || picked === "jobs" ? picked : "look";
  if (target) return target;
  if (re(h, /色|いろ(は|が|を)/)) return "look";
  return picked;
}

/** まねできる 所（まだ まねして いない 所）。 */
export const maneable = (page: MiseruPage): MiseruSection[] =>
  MISERU.okuda.page.deco.filter((s) => !page.deco.includes(s));
export const mane = (page: MiseruPage, section: MiseruSection): MiseruPage =>
  page.deco.includes(section) ? page : { ...page, deco: [...page.deco, section] };

/** 理由を 話して いる か（短すぎる 答え・「分かりません」は もう 1回だけ 聞く。まちがいには しない）。 */
export function hasReason(text: string): boolean {
  const h = norm(text);
  return h.raw.length >= 4 && depthOf(text) !== "wakaranai" && depthOf(text) !== "kikoenai";
}
