/**
 * 教材のチェック（npm run lint:content）。コミットの前と CI で動く。
 *
 * 1. content/ の JSON が src/content/schema.ts の形に合っているか（必ず守るルール5）
 * 2. 学生が読む文の漢字に、全部ふりがなが付くか（読み方のデータ content/furigana.json で覆えているか。ルール2）
 * 3. 読み方のデータそのものが壊れていないか（当たらない見出し・送りがな落ち・同じ字に2つの読み）
 * 4. 「タイ」という国名が無いか（ルール7）
 * 5. src/ のプログラムの中に日本語の文字列が無いか（画面の言葉は content/ui.json に置く。ふりがなを機械で見るため）
 * 6. 台本の中の参照（豆知識の id・jump 先・場面の ことば）が実在するか
 * 7. セリフ（say）が 30字を こえて いないか（1画面 1文。こえたら 2つに 分ける）
 * 8. ことばの 助け（content/words.json）の 形・重なり。文に 出て こない ことばは 注意
 * 9. 3段の ヒント（ladder）の ことばの id・答えを 与えすぎて いないか・1日目の 目当てに ladder が あるか（無ければ 注意）
 *
 * 分かち書きが無い長い文は「注意」として出す（止めない）。
 */
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { OUTFIT_BRANCH_KEYS } from "../src/lib/outfit";
import type { z } from "zod";
import {
  bugTasksFile,
  charactersFile,
  reportsFile,
  talksFile,
  chatFile,
  furiganaFile,
  listeningFile,
  meetingFile,
  metroFile,
  placesFile,
  speakFile,
  stageFile,
  tipsFile,
  whysFile,
  uiFile,
  wordsFile,
  grammarFile,
  foodsFile,
  researchFile,
  ticketsFile,
  pullreqsFile,
  myPullsFile,
  mailsFile,
  incidentsFile,
  dengonFile,
  shitsumonFile,
  questFile,
  libraryArticleFile,
  libraryDirectionFile,
  libraryFramesFile,
  libraryFramesFixFile,
  libraryIndexFile,
  libraryMangaFile,
  nitteiFile,
  repliesFile,
  skillsheetFile,
  kyuryoFile,
  seikatsuFile,
  iraiFile,
  ticketFile,
  kintaiFile,
  horensoFile,
  shiryoFile,
  yukyuFile,
  idoFile,
  dressCodeFile,
  dayClockFile,
  commuteFile,
  jikoFile,
  wordSetsFile,
  homeworkFile,
  clientsFile,
  movieFile,
  SLIP_TOTALS,
  securityFile,
  kumitateFile,
  aiShigotoFile,
  codeShigotoFile,
  junbanFile,
  furikaeriFile,
  renrakuFile,
  seiriFile,
  miseruFile,
  neonFile,
  shigotoChizuFile,
  takiFile,
  mangaKashiFile,
  sekkeiFile,
  testFile,
  kurashiFile,
  marineFile,
  youkenFile,
  uchiawaseFile,
  sekkeishoFile,
  kokaiFile,
  geninFile,
  videoFile,
  type Beat,
} from "../src/content/schema";
import {
  annotateRuby,
  buildFuriganaIndex,
  uncoveredKanji,
  type FuriganaEntry,
} from "../src/lib/text/furigana";
import { checkCounterReadings, checkFuriganaEntries } from "../src/lib/text/furigana-checks";
import { HANASU_KEYS, NEON_MODES } from "../src/lib/hanasu-keys";
import { answersIn, checkLadder, findLadders, isDayOne } from "../src/lib/text/hint-ladder-checks";

const ROOT = join(import.meta.dirname, "..");
const errors: string[] = [];
const warnings: string[] = [];

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8"));
}

function check<T>(path: string, schema: z.ZodType<T>): T | null {
  const result = schema.safeParse(readJson(path));
  if (!result.success) {
    for (const issue of result.error.issues.slice(0, 10)) {
      errors.push(`${path}: 形が合わない ${issue.path.join(".")} — ${issue.message}`);
    }
    return null;
  }
  return result.data;
}

// ── 読み方のデータ ──
const furigana = check("content/furigana.json", furiganaFile);
const entries = (furigana?.entries ?? []) as FuriganaEntry[];
for (const p of checkFuriganaEntries(entries)) errors.push(`content/furigana.json: ${p.message}`);
const index = buildFuriganaIndex(entries);

// ── 学生が読む文を集める ──
/** 学生の目に入らない値のキー（id・ファイルの場所・英語など）。 */
const SKIP_KEYS = new Set([
  "$comment",
  "id",
  "image",
  "icon",
  "en",
  "color",
  "scene",
  "spawn",
  "target",
  "event",
  "to",
  "item",
  "numbers",
  "letter",
  "pose",
  "who",
  "from",
  "time",
  "label",
  "t",
  "station",
  "line",
  "prev",
  "next",
  "side",
  "tone",
  "arrow",
  "lines",
  "stations",
  "look",
  "persona",
  "voice",
  "partner",
  "kind",
  "km",
  // 料理の 注文の 声の 判定に 使う 言い方（学生は 読まない）
  "heard",
  // 丁寧な言い方の練習を出す条件。学生が画面で読むのは model の文だけ。
  "informal",
]);

/** ミーティング（content/meetings/）では label も学生が読む。キーワード・印・テストの例は学生が読まない。 */
const MEETING_SKIP_KEYS = new Set([
  "$comment",
  "id",
  "icon",
  "en",
  "voice",
  "persona",
  "keywords",
  "markers",
  "replyMarkers",
  "deepMarkers",
  "tests",
  "who",
  "openAlso",
  "tip",
  // 上級（adv）の 決まり: 深掘りに 要る 言葉・議事録の 判定の 言葉・AI への 英語（学生は 読まない）
  "kind",
  "need",
  "always",
  "facts",
  "cardWords",
  "openWords",
  "nextWords",
  "said",
  "context",
  "check",
]);

const texts: { where: string; text: string }[] = [];
function collect(value: unknown, where: string, key?: string, skip: Set<string> = SKIP_KEYS) {
  if (key && skip.has(key)) return;
  if (typeof value === "string") texts.push({ where, text: value });
  else if (Array.isArray(value))
    value.forEach((v, i) => collect(v, `${where}[${i}]`, undefined, skip));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      // stage の wait.else のキーは出来事の名前（学生は見ない）
      collect(v, `${where}.${k}`, k, skip);
    }
  }
}

const contentFiles: [string, z.ZodType<unknown>][] = [
  ["content/ui.json", uiFile],
  ["content/tips.json", tipsFile],
  ["content/whys.json", whysFile],
  ["content/nmchat.json", chatFile],
  ["content/metro.json", metroFile],
  ["content/places.json", placesFile],
  ["content/characters.json", charactersFile],
  ["content/talks.json", talksFile],
  ["content/words.json", wordsFile],
  // 押すと 意味が 出るだけの ことば（docs/design/04_ことばと読む補助.md §18）
  ["content/dict.json", wordsFile],
  ["content/grammar.json", grammarFile],
  ["content/foods.json", foodsFile],
  ["content/research.json", researchFile],
  ["content/tickets.json", ticketsFile],
  ["content/pullreqs.json", pullreqsFile],
  ["content/my-pulls.json", myPullsFile],
  ["content/incidents.json", incidentsFile],
  // スキルシートの 画面（docs/design/12_スキルシートと面接.md §7）
  ["content/skillsheet.json", skillsheetFile],
  ["content/dress-code.json", dressCodeFile],
  ["content/day-clock.json", dayClockFile],
  // 前の 日の 夜に 行き方を 調べる 地図の 画面（docs/design/21_行き方を調べる.md）
  ["content/commute.json", commuteFile],
  // 入社式の 自己紹介（docs/design/17_自己紹介.md）
  ["content/jiko.json", jikoFile],
  // 単語 セットと 単語 テスト（docs/design/04_ことばと読む補助.md §12）
  ["content/word-sets.json", wordSetsFile],
  // IDO の スマホの 画面（docs/design/19_案件の構成.md §23-3）
  ["content/ido.json", idoFile],
  // 宿題の 材料（スキット・書き取り・まとめの テスト。docs/design/04_ことばと読む補助.md §13）
  ["content/homework.json", homeworkFile],
  // お客さまの 会社の 名前（仮の 名前。台本の %client%）
  ["content/clients.json", clientsFile],
  // 資料の 画面（docs/design/13_はじめての日.md §7）
  ["content/shiryo.json", shiryoFile],
  ["content/neon.json", neonFile],
  // ブロックで 組み立てる 画面（docs/design/19_案件の構成.md §9）
  ["content/kumitate.json", kumitateFile],
  // ふりかえり（体験の カードを 2つの 箱に 分ける。docs/design/19_案件の構成.md §14）
  ["content/furikaeri.json", furikaeriFile],
  // 会社の AIと 働く（docs/design/31_AIと働く.md）
  ["content/ai-shigoto.json", aiShigotoFile],
  // 1人で 進める 仕事（docs/design/32_1人で進める仕事.md）
  ["content/code-shigoto.json", codeShigotoFile],
  ["content/junban.json", junbanFile],
  // ウォーターフォールの 時間（docs/design/24_レクチャーの時間.md）
  ["content/taki.json", takiFile],
  ["content/shigoto-chizu.json", shigotoChizuFile],
  // 先輩が 貸して くれる まんが（docs/design/24_レクチャーの時間.md §10）
  ["content/manga-kashi.json", mangaKashiFile],
];
for (const f of readdirSync(join(ROOT, "content/stages"))) {
  if (f.endsWith(".json")) contentFiles.push([`content/stages/${f}`, stageFile]);
}
const parsed = new Map<string, unknown>();
const listeningIds = new Set<string>();
/** 1文ずつ 聞く 練習（lines）が ある リスニング。 */
const linesListeningIds = new Set<string>();
/** ウォーターフォールの 時間: 会話は lines に あるので、ほかの 教材と 飛ばす 項目が ちがう。 */
const TAKI_SKIP = new Set(
  "$comment id en who art cast back days if unless show step stage from sections".split(" "),
);
/** 貸して くれる まんが: 学生が 読むのは 聞く こと・ヒント・見本・直し方（もとの セリフは まんがの 読み方で 出す）。 */
const MANGA_KASHI_SKIP = new Set(
  "$comment id manga context check anyOf label frame target words moto".split(" "),
);
/** 会社の AIと 働く: 判定の ことばと、AI に 渡す 英語は 学生が 読まない。 */
const AI_SKIP = new Set(
  "$comment id context check anyOf accept has hasNot kind sign words target".split(" "),
);
/** 1人で 進める 仕事: コード（code・start・model）と 値・判定の ことばは 学生が 教材の 文として 読まない。 */
const CODE_SKIP = new Set(
  "$comment id context check anyOf file fn code start carry args want is options outOptions words target from who icon order".split(
    " ",
  ),
);
const FILE_SKIP: Record<string, Set<string>> = {
  "content/code-shigoto.json": CODE_SKIP,
  "content/junban.json": CODE_SKIP,
  "content/ai-shigoto.json": AI_SKIP,
  "content/taki.json": TAKI_SKIP,
  "content/shigoto-chizu.json": new Set(["$comment", "id", "icon", "color", "type", "stages"]),
  "content/manga-kashi.json": MANGA_KASHI_SKIP,
};
for (const [path, schema] of contentFiles) {
  const data = check(path, schema);
  if (data) parsed.set(path, data);
  collect(readJson(path), path, undefined, FILE_SKIP[path] ?? SKIP_KEYS);
}
/** 議事録（上級）が ある ミーティングの id（台本の panel "minutes" の mode）。 */
const minutesIds = new Set<string>();
for (const f of readdirSync(join(ROOT, "content/meetings"))) {
  if (!f.endsWith(".json")) continue;
  const path = `content/meetings/${f}`;
  const data = check(path, meetingFile);
  if (data) parsed.set(path, data);
  if (data?.adv) {
    // 上級: 必ず 聞く カード 全部に 1回目の 答えと 深掘りの 形が 要る（ボーナスは 深掘り なし）
    const cardIds = new Set(data.cards.map((c) => c.id));
    for (const c of data.cards)
      if (!data.adv.cards[c.id])
        errors.push(`${path}: 上級の カード「${c.id}」に 1回目の 答えが 無い`);
    for (const id of Object.keys(data.adv.cards))
      if (!cardIds.has(id)) errors.push(`${path}: 上級の「${id}」は カードに 無い`);
    const mn = data.adv.minutes;
    for (const id of [...Object.keys(mn.facts), ...Object.keys(mn.cardWords)])
      if (!cardIds.has(id)) errors.push(`${path}: 議事録の「${id}」は カードに 無い`);
    for (const id of mn.said)
      if (!data.undecided.some((u) => u.id === id))
        errors.push(`${path}: 議事録の said「${id}」は undecided に 無い`);
    minutesIds.add(data.id);
  }
  if (data?.minutes) {
    // 上級で ない 議事録（受託の 要件定義）: 事実の 言葉は ボーナスの カードにも 書いて よい
    const ids = new Set([...data.cards, ...data.bonus].map((c) => c.id));
    for (const id of [...Object.keys(data.minutes.facts), ...Object.keys(data.minutes.cardWords)])
      if (!ids.has(id)) errors.push(`${path}: 議事録の「${id}」は カードに 無い`);
    for (const id of data.minutes.said)
      if (!data.undecided.some((u) => u.id === id))
        errors.push(`${path}: 議事録の said「${id}」は undecided に 無い`);
    minutesIds.add(data.id);
  }
  collect(readJson(path), path, undefined, MEETING_SKIP_KEYS);
}

// ── セリフの「聞く」の 読み（学生は 読まない。形だけ 見る） ──
check("content/speak.json", speakFile);

// ── テスター業務（content/bug-tasks.json） ──
const BUG_TASKS_SKIP = new Set([
  "$comment",
  "id",
  "site",
  "note",
  "hendyPersona",
  "hendyVoice",
  "requiredCount",
]);
{
  const path = "content/bug-tasks.json";
  const data = check(path, bugTasksFile);
  if (data) {
    parsed.set(path, data);
    for (const task of data.tasks) {
      const site = join("src/ui/hud/tester-sites", task.site.replace(/^tools\/bug_report\//, ""));
      if (!existsSync(join(ROOT, site))) {
        errors.push(`${path}: テスト画面の HTML が 無い ${site}`);
      }
    }
  }
  collect(readJson(path), path, undefined, BUG_TASKS_SKIP);
}

// ── 章の おわりの 報告（content/reports.json。docs/design/06_報告と復習.md） ──
// context・check（AI に わたす 英語）と keywords（決まりの 判定の ことば）は 学生が 読まない。label は 学生が 読む。
const REPORTS_SKIP = new Set([
  "$comment",
  "id",
  "who",
  "memo",
  "context",
  "keywords",
  "ban",
  "need",
  "check",
]);
const reportIds = new Set<string>();
{
  const path = "content/reports.json";
  const data = check(path, reportsFile);
  if (data) {
    parsed.set(path, data);
    for (const r of data.reports) {
      if (reportIds.has(r.id)) errors.push(`${path}: 報告の id「${r.id}」が 重なって いる`);
      reportIds.add(r.id);
    }
  }
  collect(readJson(path), path, undefined, REPORTS_SKIP);
}

// ── お客さまへの メール（content/mails.json。docs/design/09_チケットと朝礼.md §6） ──
// context・check（AI に わたす 英語）と min・must・good（決まりの 判定）は 学生が 読まない。label・casual は 学生が 読む。
const MAILS_SKIP = new Set([
  "$comment",
  "id",
  "context",
  "check",
  "min",
  "must",
  "reject",
  "good",
  "address",
  "from",
]);
const mailIds = new Set<string>();
{
  const path = "content/mails.json";
  const data = check(path, mailsFile);
  if (data) {
    parsed.set(path, data);
    for (const m of data.mails) {
      if (mailIds.has(m.id)) errors.push(`${path}: メールの id「${m.id}」が 重なって いる`);
      mailIds.add(m.id);
      const ids = m.fields.map((f) => f.id);
      if (new Set(ids).size !== ids.length)
        errors.push(`${path}: 「${m.id}」の 欄の id が 重なって いる`);
    }
  }
  collect(readJson(path), path, undefined, MAILS_SKIP);
}

// ── 電話の 伝言メモ（content/dengon.json。docs/design/09_チケットと朝礼.md §10） ──
// context・check（AI に わたす 英語）と must・good・digits・nums・time（決まりの 判定）は 学生が 読まない。
const DENGON_SKIP = new Set([
  "$comment",
  "id",
  "context",
  "check",
  "must",
  "good",
  "digits",
  "nums",
  "time",
  // 電話の 上級（calls）: 決まりの ことば・AI の 声と 役
  "anyOf",
  "persona",
  "voice",
  "callerNo",
  "re",
]);
const dengonIds = new Set<string>();
{
  const path = "content/dengon.json";
  const data = check(path, dengonFile);
  if (data) {
    parsed.set(path, data);
    for (const m of data.memos) {
      if (dengonIds.has(m.id)) errors.push(`${path}: メモの id「${m.id}」が 重なって いる`);
      dengonIds.add(m.id);
      const ids = m.fields.map((f) => f.id);
      if (new Set(ids).size !== ids.length)
        errors.push(`${path}: 「${m.id}」の 欄の id が 重なって いる`);
    }
    // 電話の 上級は mode「call:id」
    for (const c of data.calls ?? []) {
      if (dengonIds.has(`call:${c.id}`))
        errors.push(`${path}: 電話の id「${c.id}」が 重なって いる`);
      dengonIds.add(`call:${c.id}`);
      if (c.turns.at(-1)?.you) errors.push(`${path}: 「${c.id}」の さいごは 相手の 文だけに する`);
    }
  }
  collect(readJson(path), path, undefined, DENGON_SKIP);
}

// ── チャットで 先輩に 質問する（content/shitsumon.json。docs/design/09_チケットと朝礼.md §12） ──
// ターミナルの 字（base・cmd・out・rerun）は 英語。anyOf（決まりの 判定）・context・check（AI に わたす 英語）は 学生が 読まない。
const SHITSUMON_SKIP = new Set([
  "$comment",
  "id",
  "repo",
  "base",
  "cmd",
  "out",
  "accept",
  "scripts",
  "ls",
  "typing",
  "rerun",
  "anyOf",
  "context",
  "check",
  "time",
  // 上級の 聞き返しを 選ぶ 決まり（学生は 読まない）
  "unless",
  "core",
  "field",
]);
const SHITSUMON_STEPS = ["run", "fix", "ask", "setup", "thanks"];
const shitsumonIds = new Set<string>();
/** 仕様書の 書いて いない ことを 聞く 質問（mode は id だけ。docs/design/19_案件の構成.md §10）。 */
const shitsumonSpecIds = new Set<string>();
{
  const path = "content/shitsumon.json";
  const data = check(path, shitsumonFile);
  if (data) {
    parsed.set(path, data);
    for (const t of data.specTasks ?? []) shitsumonSpecIds.add(t.id);
    for (const task of data.tasks) {
      if (shitsumonIds.has(task.id)) errors.push(`${path}: 「${task.id}」が 重なって いる`);
      shitsumonIds.add(task.id);
      for (const [name, step] of [
        ["fix", task.fix],
        ["setup", task.setup],
        ...(task.setup.then ? ([["setup.then", task.setup.then]] as const) : []),
      ] as const)
        if (step.options.filter((o) => o.ok).length !== 1)
          errors.push(`${path}: 「${task.id}」の ${name} の 正しい コマンドは 1つだけに する`);
      const ids = task.ask.fields.map((f) => f.id);
      if (new Set(ids).size !== ids.length)
        errors.push(`${path}: 「${task.id}」の 欄の id が 重なって いる`);
    }
  }
  collect(readJson(path), path, undefined, SHITSUMON_SKIP);
}

// ── 会議の 日を 決める（content/nittei.json。docs/design/09_チケットと朝礼.md §13） ──
// slots・busy の day・slot・color・address・casual（決まりの 判定）は 学生が 読まない。name・label・what・at は 学生が 読む。
const NITTEI_SKIP = new Set([
  "$comment",
  "weekChars",
  "id",
  "weekAfter",
  "start",
  "end",
  "color",
  "address",
  "casual",
  "why",
  "subject",
  "from",
]);
const NITTEI_STEPS = ["find", "sample", "yamada", "reply"];
const nitteiIds = new Set<string>();
{
  const path = "content/nittei.json";
  const data = check(path, nitteiFile);
  const whyIds = new Set(
    ((parsed.get("content/whys.json") as z.infer<typeof whysFile> | undefined)?.whys ?? []).map(
      (w) => w.id,
    ),
  );
  if (data) {
    parsed.set(path, data);
    for (const task of data.tasks) {
      if (nitteiIds.has(task.id)) errors.push(`${path}: 「${task.id}」が 重なって いる`);
      nitteiIds.add(task.id);
      const slotIds = new Set(task.slots.map((x) => x.id));
      const cells = [
        ...task.people.flatMap((p) => p.busy),
        ...task.sample.parts.flatMap((p) => p.cells ?? []),
      ];
      for (const c of cells)
        if (!slotIds.has(c.slot))
          errors.push(`${path}: 「${task.id}」の こま「${c.slot}」が slots に 無い`);
      // 2人とも 空いて いる こまが need より 少ないと、候補日が 書けない
      let free = 0;
      for (let day = 1; day <= 5; day += 1)
        for (const sl of task.slots)
          if (!task.people.some((p) => p.busy.some((b) => b.day === day && b.slot === sl.id)))
            free += 1;
      if (free < task.need)
        errors.push(
          `${path}: 「${task.id}」の 2人とも 空いて いる こまが ${free}つ（${task.need}つ 要る）`,
        );
      for (const p of task.sample.parts)
        if (p.why && !whyIds.has(p.why))
          errors.push(`${path}: 「${task.id}」の なぜ？「${p.why}」が content/whys.json に 無い`);
    }
  }
  collect(readJson(path), path, undefined, NITTEI_SKIP);
}

// ── 学生の 文に 合わせて 変わる 返事（content/replies.json。docs/design/09_チケットと朝礼.md §14） ──
// brief・facts（AI に わたす 英語）と when（決まりの ことば）は 学生が 読まない。
{
  const path = "content/replies.json";
  const data = check(path, repliesFile);
  if (data) {
    parsed.set(path, data);
    const ids = data.replies.map((r) => r.id);
    if (new Set(ids).size !== ids.length) errors.push(`${path}: 返事の id が 重なって いる`);
  }
  collect(
    readJson(path),
    path,
    undefined,
    new Set([
      "$comment",
      "id",
      "at",
      "count",
      "field",
      "skipFields",
      "ask",
      "rules",
      "brief",
      "facts",
      "when",
    ]),
  );
}
// ── 給料明細（content/kyuryo.json。docs/design/08_ランチと飲み会.md §5-8） ──
// 行の id・row・slip・show・step・yen・max・value は 学生が 読まない（数は 画面が 円の 形に する）。
const KYURYO_SKIP = new Set(["$comment", "id", "row", "rows", "slip", "show", "icon", "correct"]);
{
  const path = "content/kyuryo.json";
  const data = check(path, kyuryoFile);
  if (data) {
    parsed.set(path, data);
    const slipIds = new Set(data.slips.map((x) => x.id));
    for (const ref of [data.keisan.slip, data.machigai.slip, data.budget.slip])
      if (!slipIds.has(ref)) errors.push(`${path}: 明細「${ref}」が slips に 無い`);
    const rowIds = (id: string) => {
      const sl = data.slips.find((x) => x.id === id);
      return new Set([
        ...SLIP_TOTALS,
        ...(sl ? [...sl.kintai, ...sl.shikyu, ...sl.kojo].map((r) => r.id) : []),
      ]);
    };
    const mine = rowIds(data.slips[0]!.id);
    for (const q of data.quiz) {
      const n = q.options.filter((o) => o.correct).length;
      if (n !== 1) errors.push(`${path}: 問い「${q.id}」の 正解が ${n}つ（1つ に する）`);
      for (const o of q.options)
        if (!mine.has(o.row))
          errors.push(`${path}: 問い「${q.id}」の 行「${o.row}」が 明細に 無い`);
    }
    const yRows = rowIds(data.machigai.slip);
    for (const r of data.machigai.rows)
      if (!yRows.has(r)) errors.push(`${path}: まちがいの 行「${r}」が 明細に 無い`);
  }
  collect(readJson(path), path, undefined, KYURYO_SKIP);
}
// ── 情報セキュリティの 研修（content/security.json。docs/design/09_チケットと朝礼.md §14） ──
// アドレス・リンク・添付の 名前は 英字（学生は 見るが ふりがなは 要らない）。anyOf・context・check・bad（決まりと AI の 英語）は 学生が 読まない。
const SECURITY_SKIP = new Set([
  "$comment",
  "id",
  "owner",
  "address",
  "href",
  "name",
  "size",
  "part",
  "kind",
  "anyOf",
  "context",
  "check",
  "bad",
  "user",
  "time",
  "who",
]);
const SECURITY_MODES = [
  "lock",
  "inbox",
  "report",
  "password",
  "code",
  "yamada",
  "promise",
  // 3週目の security2（docs/design/19_案件の構成.md §4）
  "inbox:security2",
  "promise:security2",
];
{
  const path = "content/security.json";
  const data = check(path, securityFile);
  if (data) {
    parsed.set(path, data);
    const ids = new Set<string>();
    for (const m of [...data.inbox.mails, ...(data.security2?.mails ?? [])]) {
      if (ids.has(m.id)) errors.push(`${path}: メール「${m.id}」が 重なって いる`);
      ids.add(m.id);
      const parts = new Set(["from", "subject", ...m.body.map((_, i) => `body-${i}`)]);
      if (m.link) parts.add("link");
      if (m.attach) parts.add("attach");
      for (const sp of m.spots)
        if (!parts.has(sp.part))
          errors.push(`${path}: メール「${m.id}」の 怪しい 所「${sp.part}」が メールに 無い`);
    }
    if (!data.inbox.mails.some((m) => m.fake) || !data.inbox.mails.some((m) => !m.fake))
      errors.push(`${path}: 本物と 怪しい メールの 両方が 要る`);
    // 報告の 差出人は、怪しい メールの アドレスの どれか
    const fakeAddr = data.inbox.mails.filter((m) => m.fake).map((m) => m.address);
    for (const f of data.report.fields)
      for (const n of f.need)
        for (const w of n.anyOf)
          if (w.includes("@") && !fakeAddr.includes(w))
            errors.push(`${path}: 報告の「${w}」が 怪しい メールの アドレスに 無い`);
  }
  type RawMail = { link?: { text?: string } };
  const raw = readJson(path) as {
    inbox?: { mails?: RawMail[] };
    security2?: { mails?: RawMail[] };
  };
  // リンクの 見える 字（text）も 英字だけなので 見ない
  for (const m of [...(raw.inbox?.mails ?? []), ...(raw.security2?.mails ?? [])])
    if (m.link) delete m.link.text;
  collect(raw, path, undefined, SECURITY_SKIP);
}
// ── 先輩に 伝える ＋ NMチャットで 知らせる（content/renraku.json。docs/design/19_案件の構成.md §3） ──
// anyOf・context・check（決まりと AI の 英語）・人の id・絵文字・チャンネルの id は 学生が 読まない。label・frame・fix は 読む。
const RENRAKU_SKIP = new Set([
  "persona",
  "$comment",
  "id",
  "to",
  "ways",
  "anyOf",
  "context",
  "check",
  "channel",
  "time",
  "who",
  "emoji",
  "words",
  "target",
]);
{
  const path = "content/renraku.json";
  const data = check(path, renrakuFile);
  if (data) {
    parsed.set(path, data);
    const ids = new Set<string>();
    const chat = parsed.get("content/nmchat.json") as { channels: { id: string }[] } | undefined;
    const channels = new Set((chat?.channels ?? []).map((c) => c.id));
    for (const it of data.items) {
      if (ids.has(it.id)) errors.push(`${path}: 「${it.id}」が 重なって いる`);
      ids.add(it.id);
      for (const [name, fields] of [
        ["tell", it.tell.fields],
        ["post", it.post.fields],
      ] as const) {
        const fids = fields.map((f) => f.id);
        if (new Set(fids).size !== fids.length)
          errors.push(`${path}: 「${it.id}」の ${name} の 部分の id が 重なって いる`);
      }
      if (chat && !channels.has(it.post.channel))
        errors.push(
          `${path}: 「${it.id}」の チャンネル「${it.post.channel}」が nmchat.json に 無い`,
        );
      // 見本と 返事は 1画面 1文（セリフと 同じ 30字まで）
      for (const line of [
        ...it.tell.model,
        ...it.tell.reply,
        ...it.post.replies.map((r) => r.text),
      ])
        if ([...line.replace(/\s/g, "")].length > 30)
          errors.push(`${path}: 「${it.id}」の 文が 30字を こえて いる: ${line}`);
    }
  }
  collect(readJson(path), path, undefined, RENRAKU_SKIP);
  // 伝えるだけの もの（生活の ステージの 不動産屋・受付。docs/design/25_生活のステージ2.md）
  for (const it of data?.tells ?? []) {
    if (
      data!.items.some((x) => x.id === it.id) ||
      data!.tells!.filter((x) => x.id === it.id).length > 1
    )
      errors.push(`${path}: 「${it.id}」が 重なって いる`);
    for (const line of [...it.tell.model, ...it.tell.reply])
      if ([...line.replace(/\s/g, "")].length > 30)
        errors.push(`${path}: 「${it.id}」の 文が 30字を こえて いる: ${line}`);
  }
}
// ── 整理と 見積もり（content/seiri.json。docs/design/19_案件の構成.md §15） ──
// 列・大きさ・カードの 出どころ（from）・光る 所の id は 学生が 読まない。label・sub・fix・文は 読む。
const SEIRI_SKIP = new Set([
  "$comment",
  "id",
  "from",
  "size",
  "meeting",
  "card",
  "words",
  "target",
]);
{
  const path = "content/seiri.json";
  const data = check(path, seiriFile);
  if (data) {
    parsed.set(path, data);
    const cardIds = data.board.cards.map((c) => c.id);
    if (new Set(cardIds).size !== cardIds.length)
      errors.push(`${path}: カードの id が 重なって いる`);
    if (!data.board.cards.some((c) => c.must) || data.board.cards.every((c) => c.must))
      errors.push(`${path}: 「必ず」の カードと、そうで ない カードが 両方 要る`);
    for (const r of data.board.replay) {
      if (!cardIds.includes(r.card)) errors.push(`${path}: replay の「${r.card}」が カードに 無い`);
      if ([...r.text.replace(/\s/g, "")].length > 30)
        errors.push(`${path}: replay の 文が 30字を こえて いる: ${r.text}`);
    }
    const pageIds = data.estimate.pages.map((p) => p.id);
    if (new Set(pageIds).size !== pageIds.length)
      errors.push(`${path}: ページの id が 重なって いる`);
    // ページの 長さと 大きさが 基準と 合って いる（大きい = 長い・同じ = 同じ・小さい = 短い）
    const b = data.estimate.base.blocks;
    for (const p of data.estimate.pages) {
      const want = p.blocks > b ? "big" : p.blocks < b ? "small" : "same";
      if (want !== p.size) errors.push(`${path}: ページ「${p.id}」の 長さと 大きさが 合わない`);
    }
    if (data.estimate.sizes.same !== data.estimate.base.days)
      errors.push(`${path}: 「同じ」の 日数が 基準の 日数と ちがう`);
  }
  collect(readJson(path), path, undefined, SEIRI_SKIP);
}
// ── ページを 見せる（content/miseru.json。docs/design/26_ページを見せる.md） ──
// 言い方の 見分けの 字（heard）・id・色の 番号・置く 所は 学生が 読まない。
const MISERU_SKIP = new Set([
  "yomi",
  "told",
  "persona",
  "aiPersona",
  "$comment",
  "id",
  "meeting",
  "section",
  "heard",
  "main",
  "soft",
  "ink",
  "face",
  "then",
  "given",
  "order",
  "storyAt",
  "storySize",
  "color",
  "photoAt",
  "big",
  "target",
  "words",
]);
{
  const path = "content/miseru.json";
  const data = check(path, miseruFile);
  if (data) {
    parsed.set(path, data);
    const ids = new Set(data.zairyo.map((z) => z.id));
    if (ids.size !== data.zairyo.length) errors.push(`${path}: 材料の id が 重なって いる`);
    for (const id of data.okuda.page.given)
      if (!ids.has(id)) errors.push(`${path}: 奥田さんの ページの 材料「${id}」が 無い`);
    if (!data.colors.some((c) => c.id === data.okuda.page.color))
      errors.push(`${path}: 奥田さんの ページの 色が colors に 無い`);
    // 人が 言う 文は 30字まで
    const spoken: string[] = [];
    const pick = (v: unknown) => {
      if (typeof v === "string") spoken.push(v);
      else if (Array.isArray(v)) v.forEach(pick);
      else if (v && typeof v === "object")
        for (const [k, x] of Object.entries(v)) if (!["face", "then", "page"].includes(k)) pick(x);
    };
    pick([data.shacho, data.hendy, data.okuda, data.ai, data.zairyo.map((z) => z.tell)]);
    for (const x of spoken)
      if ([...x.replace(/%[a-z]+%/g, "□□□□")].length > 30)
        errors.push(`${path}: 言う 文が 30字を こえて いる: ${x}`);
  }
  collect(readJson(path), path, undefined, MISERU_SKIP);
}
// ── Aoba の 予約の ページと 原因・ビデオ（打ち合わせ・設計書を 書く・公開・本番の エラー） ──
// 作る人の ための 覚え書き（$comment・$note・persona）・絵の 指示（art・kari・show）・言い方の 見分けの 字（heard…）・コードは 学生が 読まない。
const YOYAKU_SKIP = new Set([
  "$comment",
  "$note",
  "id",
  "art",
  "kari",
  "show",
  "persona",
  "heard",
  "heardMouichido",
  "heardBonyari",
  "heardAisatsu",
  "heardOrei",
  "not",
  "unlessMemo",
  "code",
]);
for (const [path, schema] of [
  ["content/uchiawase.json", uchiawaseFile],
  ["content/sekkeisho.json", sekkeishoFile],
  ["content/kokai.json", kokaiFile],
  ["content/genin.json", geninFile],
  ["content/video.json", videoFile],
] as const) {
  const data = check(path, schema as z.ZodType<unknown>);
  if (data) parsed.set(path, data);
  const raw = readJson(path) as { yoyaku?: { miseru?: { yoyaku?: { memo?: string } } } };
  // 公開の yoyaku.memo は 作る人の ための 覚え書き
  delete raw.yoyaku?.miseru?.yoyaku?.memo;
  collect(raw, path, undefined, YOYAKU_SKIP);
  // 人が 言う 文は 30字まで
  const say = (v: unknown, spoken: boolean) => {
    if (typeof v === "string") {
      if (spoken && [...v.replace(/%[a-z]+%/g, "□□□□")].length > 30)
        errors.push(`${path}: 言う 文が 30字を こえて いる: ${v}`);
    } else if (Array.isArray(v)) v.forEach((x) => say(x, spoken));
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v))
        say(x, spoken || ["lines", "henji", "mae", "answers"].includes(k));
  };
  say(raw, false);
}
for (const v of (parsed.get("content/video.json") as z.infer<typeof videoFile> | undefined)
  ?.videos ?? [])
  for (const sc of v.scenes)
    for (const x of [...(sc.kiita ?? []), ...(sc.kikanai ?? [])])
      if ([...x.replace(/%[a-z]+%/g, "□□□□")].length > 30)
        errors.push(`content/video.json: 言う 文が 30字を こえて いる: ${x}`);
// ── 設計書を 読む（content/sekkei.json。docs/design/19_案件の構成.md §16） ──
// コード（code・start・want・keys）・判定の ことば（anyOf・keywords）・AI に わたす 英語（context・check）・光る 所（target）は 学生が 読まない。
const SEKKEI_SKIP = new Set([
  "$comment",
  "id",
  "kind",
  "url",
  "code",
  "start",
  "want",
  "keys",
  "field",
  "anyOf",
  "keywords",
  "context",
  "check",
  "time",
  "target",
  "words",
  "ticketLine",
  "docItem",
  "repo",
  "branch",
  "base",
  "file",
  "answer",
]);
{
  const path = "content/sekkei.json";
  const data = check(path, sekkeiFile);
  if (data) {
    parsed.set(path, data);
    const itemIds = data.shiryo.items.map((i) => i.id);
    if (!itemIds.includes(data.awanai.docItem))
      errors.push(`${path}: awanai の docItem「${data.awanai.docItem}」が 表に 無い`);
    if (!data.ticket.lines.some((l) => l.id === data.awanai.ticketLine))
      errors.push(`${path}: awanai の ticketLine「${data.awanai.ticketLine}」が チケットに 無い`);
    for (const r of data.shitsumon.reply)
      if ([...r.replace(/\s/g, "")].length > 30)
        errors.push(`${path}: 返事の 文が 30字を こえて いる: ${r}`);
    const kindKeys = new Set(data.pull.kinds.flatMap((k) => k.keys));
    for (const l of data.pull.lines) {
      const keys = [...l.code.matchAll(/\$([a-zA-Z]+)/g)].map((m) => m[1]!);
      const start = Object.keys(l.start ?? {});
      const want = Object.keys(l.want ?? {});
      if (keys.join() !== start.join() || keys.join() !== want.join())
        errors.push(`${path}: ${l.no}行目の $キー と start・want が 合わない`);
      if (l.field && !itemIds.includes(l.field))
        errors.push(`${path}: ${l.no}行目の field「${l.field}」が 表に 無い`);
      for (const k of keys)
        if (!kindKeys.has(k)) errors.push(`${path}: ${l.no}行目の「${k}」が kinds に 無い`);
    }
    // 直す 所が 種類ごとに 1つ 以上 ある（はじめの 値と 正しい 値が ちがう）
    for (const kind of data.pull.kinds) {
      const diff = data.pull.lines.some((l) =>
        kind.keys.some((k) => l.start?.[k] !== undefined && l.start[k] !== l.want?.[k]),
      );
      if (!diff) errors.push(`${path}: 直す 種類「${kind.id}」に 直す 所が 無い`);
    }
  }
  collect(readJson(path), path, undefined, SEKKEI_SKIP);
}
// ── テスト：自分で 確かめる（content/test.json。docs/design/19_案件の構成.md §17） ──
// 項目の id・判定の ことば（keywords・expectKeywords）・アドレス・光る 所は 学生が 読まない
// （はじめの 値・見本の 入れる 物は 画面に 出るので 読む 文として 見る）。
const TEST_SKIP = new Set([
  "$comment",
  "id",
  "field",
  "url",
  "repo",
  "keywords",
  "expectKeywords",
  "target",
  "words",
  "expect",
  "phone",
]);
{
  const path = "content/test.json";
  const data = check(path, testFile);
  if (data) {
    parsed.set(path, data);
    const fieldIds = new Set(data.form.fields.map((f) => f.id));
    const nos = data.rows.map((r) => r.no);
    if (nos.some((n, i) => n !== i + 1)) errors.push(`${path}: rows の no が 1 から 順で ない`);
    if (data.kakunin.row.no !== nos.length + 1)
      errors.push(`${path}: kakunin の row の no が 表の 次の 番号で ない`);
    for (const r of data.rows) {
      if (!fieldIds.has(r.field)) errors.push(`${path}: ${r.no}番の field が フォームに 無い`);
      if (!r.own && r.input === undefined) errors.push(`${path}: ${r.no}番に input も own も 無い`);
    }
    if (data.kakunin.mine === data.kakunin.other)
      errors.push(`${path}: kakunin の mine と other が 同じ`);
    if (data.kakunin.choice.options.filter((o) => o.ok).length !== 1)
      errors.push(`${path}: kakunin の choice の 正解が 1つで ない`);
  }
  collect(readJson(path), path, undefined, TEST_SKIP);
}
// ── 受託：要件定義の 前半（content/youken.json・content/clients.json。docs/design/19_案件の構成.md §18） ──
// 判定の 字（keys・alias）・アドレス・光る 所・ことばの id・時刻は 学生が 読まない。label・from・to・who は 画面に 出るので 読む 文として 見る。
const YOUKEN_SKIP = new Set([
  "$comment",
  "id",
  "keys",
  "alias",
  "must",
  "ends",
  "self",
  "address",
  "target",
  "words",
  "kind",
  "people",
  "url",
  "contact",
]);
{
  const cpath = "content/clients.json";
  const clients = check(cpath, clientsFile);
  if (clients) {
    parsed.set(cpath, clients);
    if (clients.clients[0]?.name.includes("%"))
      errors.push(`${cpath}: name に %client% は 書かない`);
  }
  collect(readJson(cpath), cpath, undefined, YOUKEN_SKIP);
  const path = "content/youken.json";
  const data = check(path, youkenFile);
  if (data) {
    parsed.set(path, data);
    const name = clients?.clients[0]?.name;
    // 会社の 名前は clients.json の 1か所だけ（ほかの 文は %client%）
    if (name && JSON.stringify(readJson(path)).includes(name))
      errors.push(`${path}: 会社の 名前を 直接 書いて いる（%client% に する）`);
    for (const q of data.rule.questions)
      if (q.answer >= q.options.length) errors.push(`${path}: ${q.id} の answer が 選択肢に 無い`);
    const ids = new Set(data.keisan.people.map((p) => p.id));
    for (const id of data.keisan.matome.people)
      if (!ids.has(id)) errors.push(`${path}: matome の ${id} が people に 無い`);
  }
  collect(readJson(path), path, undefined, YOUKEN_SKIP);
}
// ── 生活の ステージの 作業（content/kurashi.json。docs/design/25_生活のステージ2.md §4） ──
// 判定の 字（anyOf）・列と 行の id・色・席の 列は 学生が 読まない。
const KURASHI_SKIP = new Set([
  "$comment",
  "id",
  "anyOf",
  "to",
  "kind",
  "color",
  "doc",
  "end",
  "row",
  "col",
  "taken",
  "target",
  "words",
]);
const kurashiModes = new Set<string>();
{
  const path = "content/kurashi.json";
  const data = check(path, kurashiFile);
  if (data) {
    parsed.set(path, data);
    const docs = new Map(data.docs.map((d) => [d.id, d]));
    const wordIds = new Set(
      (readJson("content/words.json") as { words: { id: string }[] }).words.map((w) => w.id),
    );
    for (const w of data.works) {
      if (kurashiModes.has(w.id)) errors.push(`${path}: 作業の id「${w.id}」が 重なる`);
      kurashiModes.add(w.id);
      for (const st of w.steps) {
        const at = `${path}: ${w.id}:${st.id}`;
        if (st.doc && !docs.has(st.doc)) errors.push(`${at} の 資料「${st.doc}」が 無い`);
        for (const x of st.ladder?.words ?? [])
          if (!wordIds.has(x)) errors.push(`${at} の ヒントの 言葉「${x}」が words.json に 無い`);
        if (st.kind === "quiz" && st.answer >= st.options.length)
          errors.push(`${at} の answer が 選択肢に 無い`);
        if (st.kind === "sort")
          for (const c of st.cards)
            if (c.to.some((x) => !st.columns.some((k) => k.id === x)))
              errors.push(`${at} の「${c.id}」の 列が 無い`);
        if (st.kind === "pick")
          for (const x of st.targets)
            if (!docs.get(st.doc ?? "")?.rows.some((r) => r.id === x.row))
              errors.push(`${at} の 行「${x.row}」が 資料に 無い`);
        if (st.kind === "form")
          for (const f of st.fields)
            if (f.kind === "num" && f.answer === undefined)
              errors.push(`${at} の「${f.id}」に 答えの 数字が 無い`);
      }
    }
  }
  collect(readJson(path), path, undefined, KURASHI_SKIP);
}

// ── 受託：要件定義の 後半と 見積もり（content/marine.json。docs/design/19_案件の構成.md §19・§20） ──
// 判定の 字（anyOf）・列と 画面の id・光る 所・ことばの id は 学生が 読まない。
const MARINE_SKIP = new Set([
  "$comment",
  "id",
  "anyOf",
  "to",
  "col",
  "kind",
  "color",
  "shape",
  "view",
  "doc",
  "listen",
  "gamen",
  "kijun",
  "answers",
  "end",
  "who",
  "after",
  "bar",
  "from",
  "gives",
  "target",
  "words",
]);
const marineModes = new Set<string>();
/** 作業の 資料に 使う 聞く 練習（あとで content/listenings に あるか 見る）。 */
const marineListens: { at: string; id: string }[] = [];
{
  const path = "content/marine.json";
  const data = check(path, marineFile);
  if (data) {
    parsed.set(path, data);
    const docIds = new Set(data.docs.map((d) => d.id));
    const gamenIds = new Set(data.gamen.map((g) => g.id));
    const roundIds = new Set(data.poker.rounds.map((r) => r.id));
    const wordIds = new Set(
      (readJson("content/words.json") as { words: { id: string }[] }).words.map((w) => w.id),
    );
    for (const w of data.works) {
      marineModes.add(w.id);
      const ids = w.steps.map((x) => x.id);
      if (new Set(ids).size !== ids.length) errors.push(`${path}: ${w.id} の 手順の id が 重なる`);
      for (const st of w.steps) {
        const at = `${path}: ${w.id}:${st.id}`;
        if (st.doc && !docIds.has(st.doc)) errors.push(`${at} の 資料「${st.doc}」が 無い`);
        if (st.listen) marineListens.push({ at, id: st.listen });
        for (const x of st.ladder?.words ?? [])
          if (!wordIds.has(x)) errors.push(`${at} の ヒントの 言葉「${x}」が words.json に 無い`);
        if (st.kind === "quiz" && st.answer >= st.options.length)
          errors.push(`${at} の answer が 選択肢に 無い`);
        if (st.kind === "sort") {
          const cols = new Set(st.columns.map((c) => c.id));
          for (const c of st.cards)
            if (c.to.some((x) => !cols.has(x))) errors.push(`${at} の「${c.id}」の 列が 無い`);
        }
        if (st.kind === "araidashi")
          for (const r of st.rows)
            for (const x of r.answers)
              if (!gamenIds.has(x)) errors.push(`${at} の 画面「${x}」が 無い`);
        if (st.kind === "poker")
          for (const x of st.rounds)
            if (!roundIds.has(x)) errors.push(`${at} の 回「${x}」が 無い`);
      }
    }
  }
  collect(readJson(path), path, undefined, MARINE_SKIP);
  // 会社の 名前は clients.json の 1か所だけ（ほかの 文は %client%）
  const name = (readJson("content/clients.json") as { clients: { name: string }[] }).clients[0]
    ?.name;
  for (const f of [
    path,
    "content/meetings/mg-kickoff.json",
    "content/mails.json",
    "content/reports.json",
    "content/renraku.json",
    "content/ui.json",
    "content/stages/youken.json",
    "content/stages/mitsumori.json",
  ])
    if (name && JSON.stringify(readJson(f)).includes(name))
      errors.push(`${f}: 会社の 名前を 直接 書いて いる（%client% に する）`);
}
// ── 先輩の 依頼（content/irai.json。docs/design/12_1日目の流れ.md §5-3） ──
// 欄の id・札の 欄（field）・光る 所の id は 学生が 読まない。
const IRAI_SKIP = new Set([
  "$comment",
  "id",
  "field",
  "right",
  "correct",
  "known",
  "who",
  "target",
  "words",
]);
{
  const path = "content/irai.json";
  const data = check(path, iraiFile);
  if (data) {
    parsed.set(path, data);
    const ids = data.fields.map((f) => f.id);
    if (new Set(ids).size !== ids.length) errors.push(`${path}: 欄の id が 重なる`);
    if (!data.portal.spots.some((x) => x.id === data.portal.right))
      errors.push(`${path}: portal.right「${data.portal.right}」が spots に 無い`);
    for (const f of data.fields) {
      // 分からない 欄には ヘンディさんの 答えと、正解の 札が 1つずつ 要る（質問の あとに うめる）
      if (f.known) continue;
      if (!f.answer) errors.push(`${path}: 欄「${f.id}」に answer（ヘンディさんの 答え）が 無い`);
      const right = data.memo.chips.filter((c) => c.field === f.id && c.correct).length;
      if (right !== 1)
        errors.push(`${path}: 欄「${f.id}」の 正解の 札が ${right}つ（1つ に する）`);
    }
    for (const c of data.memo.chips)
      if (!c.correct && !c.miss) errors.push(`${path}: 札「${c.id}」に miss（理由）が 無い`);
  }
  collect(readJson(path), path, undefined, IRAI_SKIP);
}
// ── はじめての チケット（content/ticket.json。docs/design/20_はじめてのチケット.md） ──
// 英字だけの 所（リポジトリ・店の 名前・式・コード）と、判定に 使う 言葉（keywords）は 学生が 読まない。
const TICKET_SKIP = new Set([
  "$comment",
  "id",
  "who",
  "kind",
  "target",
  "words",
  "keywords",
  "repo",
  "name",
  "expr",
  "code",
  "file",
  "test",
  "branch",
]);
{
  const path = "content/ticket.json";
  const data = check(path, ticketFile);
  if (data) {
    parsed.set(path, data);
    const ids = data.fields.map((f) => f.id);
    if (new Set(ids).size !== ids.length) errors.push(`${path}: 欄の id が 重なる`);
    const wrong = data.shop.rows.filter((r) => r.shown !== r.right);
    if (wrong.length !== 1) errors.push(`${path}: ちがう 行が ${wrong.length}つ（1つ に する）`);
    const right = data.genin.calcs.filter((c) => c.correct);
    if (right.length !== 1 || right[0]!.result !== wrong[0]?.shown)
      errors.push(`${path}: 電卓の 正解の 式は 1つで、画面の 合計と 同じ 数に する`);
    if (data.naosu.lines.filter((l) => l.extra).length !== 2)
      errors.push(`${path}: いらない 行（extra）は、同じ 計算の 2行に する`);
    const lineNos = new Set(data.naosu.lines.map((l) => l.no));
    for (const c of data.review.comments)
      if (!lineNos.has(c.line))
        errors.push(`${path}: レビューの コメント「${c.id}」の 行 ${c.line} が コードに 無い`);
    const results = new Set(data.results.map((r) => r.id));
    if (results.size !== data.results.length) errors.push(`${path}: 結果の id が 重なる`);
    for (const k of ["mita", "kangaeta"] as const)
      if (data.wakeru.chips.filter((c) => c.kind === k).length < 2)
        errors.push(`${path}: 分ける 札の「${k}」が 2つより 少ない`);
  }
  collect(readJson(path), path, undefined, TICKET_SKIP);
}
// ── 勤怠と 退勤（content/kintai.json。docs/design/12_1日目の流れ.md §5-4） ──
// 時刻・長さ・絵文字・system（作り物の 画面の 名前。英字）は 学生が 読む 日本語では ない。
{
  const path = "content/kintai.json";
  const data = check(path, kintaiFile);
  if (data) {
    parsed.set(path, data);
    if (!data.yamada.rows.some((r) => !r.out))
      errors.push(`${path}: 見本の 表に 打刻もれ（out が 空）が 無い`);
    if (data.today.events.filter((e) => e.kind === "gate").length !== 1)
      errors.push(`${path}: 1日の 線に ゲート（kind: gate）が 1つで ない`);
    const gate = data.today.events.find((e) => e.kind === "gate");
    if (gate && gate.at !== data.today.gate)
      errors.push(
        `${path}: ゲートの 時刻（${gate.at}）と today.gate（${data.today.gate}）が ちがう`,
      );
    if (!data.today.events.some((e) => e.kind === "rest" && e.to))
      errors.push(`${path}: 1日の 線に 休けい（kind: rest・to）が 無い`);
    for (const q of data.yomu.questions)
      if (q.options.filter((o) => o.correct).length !== 1)
        errors.push(`${path}: 問い「${q.id}」の 正解が 1つで ない`);
  }
  collect(
    readJson(path),
    path,
    undefined,
    new Set([
      "$comment",
      "system",
      "teiji",
      "at",
      "to",
      "icon",
      "kind",
      "in",
      "out",
      "gate",
      "rest",
      "id",
      "correct",
    ]),
  );
}
// ── 3つの 伝え方（content/horenso.json。docs/design/19_案件の構成.md §5） ──
// id・箱の id・答えの 記録の id（parts）・色・絵文字・英語は 学生が 読む 日本語では ない。
{
  const path = "content/horenso.json";
  const data = check(path, horensoFile);
  if (data) {
    parsed.set(path, data);
    const boxIds = data.boxes.map((b) => b.id);
    if (new Set(boxIds).size !== boxIds.length) errors.push(`${path}: 箱の id が 重なる`);
    for (const b of data.boxes) {
      if (!data.cards.some((c) => c.box === b.id))
        errors.push(`${path}: 箱「${b.id}」に 入る カードが 無い`);
      // 名前は 場面3まで 出さない（箱の 札・カードの 文には 書かない）
      if (b.label.includes(b.name)) errors.push(`${path}: 箱「${b.id}」の 札に 名前が 入って いる`);
    }
    const names = data.boxes.map((b) => b.name);
    for (const c of data.cards)
      if (names.some((n) => c.sample.includes(n) || c.reason.includes(n)))
        errors.push(`${path}: カード「${c.id}」に 名前（報告・連絡・相談）が 入って いる`);
    for (const sc of data.scenes) {
      const name = data.boxes.find((b) => b.id === sc.box)!.name;
      if (!sc.frame.includes(name))
        errors.push(`${path}: 場面「${sc.id}」の 型に「${name}」が 無い`);
    }
    if (names.some((n) => data.mihon.includes(n)) === false)
      errors.push(`${path}: 見本の 文に 名前が 無い`);
  }
  collect(
    readJson(path),
    path,
    undefined,
    new Set(["$comment", "id", "icon", "color", "en", "box", "parts", "week", "words", "target"]),
  );
}
// ── 有給休暇（content/yukyu.json。docs/design/12_1日目の流れ.md §6 の 11） ──
// 色・id・絵文字・数は 学生が 読む 日本語では ない。
{
  const path = "content/yukyu.json";
  const data = check(path, yukyuFile);
  if (data) {
    parsed.set(path, data);
    // 休める 日が need と 同じ 数 ない と、申請の 日が 決まらない
    const free = [1, 2, 3, 4, 5].filter(
      (d) => !data.yotei.rows.some((r) => r.busy.some((b) => b.day === d && b.why)),
    );
    if (free.length !== data.yotei.need)
      errors.push(`${path}: 休める 日が ${free.length}日（${data.yotei.need}日 要る）`);
    if (4 + data.grant.months > 12)
      errors.push(
        `${path}: 有給が もらえる 月が 年を こえる（入社 4月 + ${data.grant.months}か月）`,
      );
  }
  collect(
    readJson(path),
    path,
    undefined,
    new Set(["$comment", "grant", "noticeDays", "id", "icon", "color", "day", "need"]),
  );
}
// メールの 予定の 表（calendar）が ある こと
for (const m of (parsed.get("content/mails.json") as z.infer<typeof mailsFile> | undefined)
  ?.mails ?? [])
  if (m.calendar && !nitteiIds.has(m.calendar))
    errors.push(
      `content/mails.json: 「${m.id}」の 予定の 表「${m.calendar}」が content/nittei.json に 無い`,
    );

// ── 生活の ステージ2の 画面（content/seikatsu/*.json。docs/design/25_生活のステージ2.md） ──
const seikatsuModes = new Set<string>();
{
  const SEIKATSU_SKIP = new Set([
    "$comment",
    "id",
    "icon",
    "kind",
    "band",
    "clock",
    "context",
    "exact",
    "anyOf",
    "check",
    "words",
    "target",
    "answers",
  ]);
  for (const f of readdirSync(join(ROOT, "content/seikatsu"))) {
    if (!f.endsWith(".json")) continue;
    const path = `content/seikatsu/${f}`;
    const data = check(path, seikatsuFile);
    collect(readJson(path), path, undefined, SEIKATSU_SKIP);
    if (!data) continue;
    parsed.set(path, data);
    if (`${data.id}.json` !== f)
      errors.push(`${path}: id「${data.id}」が ファイルの 名前と ちがう`);
    for (const p of data.panels) {
      const w = `${path}#${p.id}`;
      if (seikatsuModes.has(`${data.id}:${p.id}`)) errors.push(`${w}: 画面の id が 重なって いる`);
      seikatsuModes.add(`${data.id}:${p.id}`);
      const view = p.view;
      // 紙の 上の 押せる 所
      const spots = new Set(
        view.kind === "madori"
          ? view.plans.flatMap((x) => x.rooms.map((r) => `${x.id}-${r.id}`))
          : view.rows.map((r) => r.id),
      );
      const looks = new Set(
        view.kind === "madori"
          ? view.plans.map((x) => `plan-${x.id}`)
          : [...view.rows.map((r) => `row-${r.id}`), "sheet-total"],
      );
      if (view.kind === "sheet")
        for (const r of view.rows)
          if (r.cells.length !== view.columns.length)
            errors.push(`${w}: 行「${r.id}」の 数が 列の 数と 合わない`);
      if (new Set(p.steps.map((s) => s.id)).size !== p.steps.length)
        errors.push(`${w}: 手順の id が 重なって いる`);
      for (const s of p.steps) {
        if (s.kind === "quiz" && s.options.filter((o) => o.correct).length !== 1)
          errors.push(`${w}.${s.id}: 正解の 選択肢は 1つに する`);
        if (s.kind === "tap")
          for (const id of [...s.answers, ...Object.keys(s.ngBy ?? {})])
            if (!spots.has(id)) errors.push(`${w}.${s.id}: 押す 所「${id}」が 紙に 無い`);
        if (s.kind === "form")
          for (const fl of s.fields)
            if (!s.model[fl.id]) errors.push(`${w}.${s.id}: 欄「${fl.id}」の 見本が 無い`);
        if (s.ladder && !looks.has(s.ladder.look.target))
          errors.push(`${w}.${s.id}: ヒントの 見る 所「${s.ladder.look.target}」が 無い`);
      }
    }
  }
}

// ── オープニングの 動画の セリフと 字幕（content/movies/*.json。docs/design/24_オープニングの動画.md） ──
for (const f of readdirSync(join(ROOT, "content/movies"))) {
  if (!f.endsWith(".json")) continue;
  const path = `content/movies/${f}`;
  const data = check(path, movieFile);
  collect(readJson(path), path, undefined, new Set(["$comment", "id", "who", "en", "video"]));
  if (data && !existsSync(join(ROOT, "public", data.video)))
    warnings.push(`${path}: 動画「${data.video}」が まだ public に 無い`);
  data?.lines.forEach((l) => {
    const len = [...l.text.replaceAll(" ", "")].length;
    if (len > 30) errors.push(`${path}: ${l.id} が 30字を こえる（${len}字）`);
  });
}

// ── リスニング（content/listenings/*.json。docs/design/02_リスニング.md） ──
/** リスニングの 中で 学生の 目に 入らない 値（label は 学生が 読むので、ここでは 調べる）。 */
const LISTENING_SKIP = new Set([
  "$comment",
  "id",
  "image",
  "icon",
  "en",
  "speaker",
  "voice",
  "kind",
  "line",
  "sounds",
  "draft",
]);
for (const f of readdirSync(join(ROOT, "content/listenings"))) {
  if (!f.endsWith(".json")) continue;
  const path = `content/listenings/${f}`;
  const data = check(path, listeningFile);
  collect(readJson(path), path, undefined, LISTENING_SKIP);
  if (!data) continue;
  if (`${data.id}.json` !== f) errors.push(`${path}: id「${data.id}」と ファイルの 名前が ちがう`);
  const transcript = data.script.map((l) => l.text).join("\n");
  const inScript = (word: string, what: string) => {
    if (!transcript.includes(word))
      errors.push(`${path}: ${what}「${word}」が 台本に その字の まま 出て こない`);
  };
  data.keywords.forEach((w) => inScript(w, "keywords"));
  // preOpen は 共通の 文の 終わり（です・ます など）を 書くので、台本に 無い ものは 注意だけ
  data.preOpen.forEach((w) => {
    if (!transcript.includes(w))
      warnings.push(`${path}: preOpen「${w}」が 台本に 出て こない（開ける 所が 無い）`);
  });
  data.sounds.forEach(([w]) => inScript(w, "sounds"));
  data.script.forEach((l, i) => {
    const len = [...l.text].length;
    if (len > 30) warnings.push(`${path}: script[${i}] が 30字を こえる（${len}字）`);
  });
  const ids = new Set(data.participants.map((p) => p.id));
  data.script.forEach((l, i) => {
    if (!ids.has(l.speaker))
      errors.push(`${path}: script[${i}] の 話す人「${l.speaker}」が participants に 無い`);
  });
  for (const work of data.works) {
    const images =
      work.kind === "match"
        ? work.pairs.map((p) => p.image)
        : work.kind === "situation"
          ? work.items.map((x) => x.image)
          : [];
    for (const img of images) {
      if (!existsSync(join(ROOT, "public", img)))
        warnings.push(`${path}: 絵が まだ 無い ${img}（無い 間は ネクマックスの 絵が 出る）`);
    }
    if (work.kind === "situation") {
      for (const item of work.items) {
        if (item.line >= data.script.length)
          errors.push(`${path}: 「${item.id}」の line ${item.line} が 台本の 外`);
        if (item.options.filter((o) => o.correct).length !== 1)
          errors.push(`${path}: 「${item.id}」の 正解（correct）は 1つに する`);
      }
    }
  }
  // 全体を 聞いて うめる 練習（docs/design/16_社長の話.md §12）
  if (data.lines) {
    const ln = data.lines;
    if (ln.cupAt !== undefined && ln.cupAt >= data.script.length)
      errors.push(`${path}: lines.cupAt が 台本の 外`);
    ln.challenge.forEach((c) => inScript(c.word, "lines.challenge"));
    ln.questions.forEach((q, i) => {
      const at = `${path}: lines.questions[${i}]`;
      if (q.line >= data.script.length) errors.push(`${at} の line ${q.line} が 台本の 外`);
      const ids = q.picture.options.map((o) => o.id);
      if (new Set(ids).size !== ids.length) errors.push(`${at} の 絵の id が 重なる`);
      if (!ids.includes(q.picture.answer))
        errors.push(`${at} の answer「${q.picture.answer}」が 絵に 無い`);
      for (const o of q.picture.options) {
        // 本物の 絵（image）は まだ 無くて よい（仮の 絵 draft か、画面で 描く 絵が 出る）。仮の 絵は 必ず ある こと
        if (o.draft && !existsSync(join(ROOT, "public", o.draft)))
          errors.push(`${at} の 仮の 絵（draft）${o.draft} が 無い`);
        const fallback = Boolean(o.draft || o.cup || o.clock || o.icons);
        if (o.image && !fallback && !existsSync(join(ROOT, "public", o.image)))
          warnings.push(`${path}: 絵が まだ 無い ${o.image}（無い 間は ネクマックスの 絵が 出る）`);
      }
    });
    ln.actions.forEach((a, i) => {
      if (a.options.filter((o) => o.correct).length !== 1)
        errors.push(`${path}: lines.actions[${i}] の 正解（correct）は 1つに する`);
    });
  }
  listeningIds.add(data.id);
  if (data.lines) linesListeningIds.add(data.id);
}

for (const x of marineListens)
  if (!linesListeningIds.has(x.id))
    errors.push(`${x.at} の 聞く 練習「${x.id}」（lines の ある リスニング）が 無い`);

// 3段の ヒントの「見る 所」の 文（look は SKIP_KEYS に あるので、ここで 足す。kyuryo.json は look も 集めて いる）
for (const [path, data] of parsed)
  if (path !== "content/kyuryo.json")
    for (const f of findLadders(data, path))
      texts.push({ where: `${f.where}.look.text`, text: f.ladder.look.text });

for (const { where, text } of texts) {
  const missing = uncoveredKanji(text, index);
  if (missing.length > 0) {
    errors.push(
      `${where}: ふりがなが付かない漢字 ${missing.join("・")} — 「${text}」（content/furigana.json に読みを足す。npm run furigana:suggest で候補が出る）`,
    );
  }
  for (const p of checkCounterReadings(text, index))
    errors.push(
      `${where}: 助数詞の読みが まちがい ${p} — 「${text}」（content/furigana.json か src/lib/text/furigana.ts を直す）`,
    );
  if (/(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/.test(text)) {
    errors.push(
      `${where}: 「タイ」という国名は使わない（AGENTS.md 必ず守るルール7） — 「${text}」`,
    );
  }
  // 分かち書き（学生向けの文は文節の間に空白）。長いのに空白が無い文は注意だけ出す
  const jp = text.replace(/[A-Za-z0-9%#:：・、。！？「」（）()\-\s]/g, "");
  if (jp.length >= 14 && !/\s/.test(text) && !where.includes(".name")) {
    warnings.push(`${where}: 分かち書きの空白が無い長い文 — 「${text}」`);
  }
}

// ── ライブラリの ゲーム「ウォーターフォール クエスト」（academy から 写した 教材。scripts/sync_quest.mjs） ──
// 形を 確かめ、教材の 読み方（furigana）を 先に、無い 言葉は content/furigana.json で ふりがなの 付け忘れを 見る。
// academy の 文なので 分かち書きの 注意は 出さない（手で 直さない。直すときは academy で 直して 写し直す）。
{
  const path = "content/library/quests/waterfall_quest.json";
  const quest = check(path, questFile);
  if (quest) {
    const questIndex = buildFuriganaIndex([...(quest.furigana ?? []), ...entries]);
    // collect は texts に 積むので、積んだ ぶんを すぐ 引きとる（上の content/furigana.json だけの 検査には 入れない）
    const start = texts.length;
    collect(quest, path, undefined, new Set(["kind", "id", "type", "art", "speaker", "furigana"]));
    for (const { where, text } of texts.splice(start)) {
      const missing = uncoveredKanji(text, questIndex);
      if (missing.length > 0)
        errors.push(
          `${where}: ふりがなが付かない漢字 ${missing.join("・")} — 「${text}」（academy の 教材の furigana に 足して 写し直す）`,
        );
      for (const p of checkCounterReadings(text, questIndex))
        errors.push(`${where}: 助数詞の読みが まちがい ${p} — 「${text}」`);
      if (/(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/.test(text))
        errors.push(
          `${where}: 「タイ」という国名は使わない（AGENTS.md 必ず守るルール7） — 「${text}」`,
        );
    }
  }
}

// ── ネクストメイクライブラリ（content/library/。academy から 写した まんがと 読みもの） ──
// 写した 教材は 手で 直さない（scripts/sync_academy.mjs）。ふりがなは「教材の 読み方（先）＋ 読み方のデータ」で 見る（画面と 同じ）。
// 読みが 足りない ときは content/furigana.json に 足す。
const LIBRARY_SKIP = new Set([
  "$comment",
  "id",
  "kind",
  "format",
  "speaker",
  "size",
  "image",
  "images",
  "src",
  "cover",
  "furigana",
  "reading",
  "en",
  "url",
  "to",
  "tone",
  "panels",
]);
function checkLibraryFile(path: string, schema: z.ZodType<unknown>) {
  const data = check(path, schema) as { furigana?: FuriganaEntry[] } | null;
  const raw = readJson(path) as { furigana?: FuriganaEntry[] };
  const own = raw.furigana ?? data?.furigana ?? [];
  const merged = new Map<string, string>();
  for (const [s, r] of [...entries, ...own]) merged.set(s, r);
  const libIndex = buildFuriganaIndex([...merged.entries()]);
  const found: { where: string; text: string }[] = [];
  const before = texts.length;
  collect(raw, path, undefined, LIBRARY_SKIP);
  found.push(...texts.splice(before));
  for (const { where, text } of found) {
    const missing = uncoveredKanji(text, libIndex);
    if (missing.length > 0)
      errors.push(
        `${where}: ふりがなが付かない漢字 ${missing.join("・")} — 「${text}」（写した 教材は 直さない。content/furigana.json に 読みを 足す）`,
      );
    for (const p of checkCounterReadings(text, libIndex))
      errors.push(`${where}: 助数詞の読みが まちがい ${p} — 「${text}」`);
    if (/(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/.test(text))
      errors.push(
        `${where}: 「タイ」という国名は使わない（AGENTS.md 必ず守るルール7） — 「${text}」`,
      );
  }
  return data;
}
if (existsSync(join(ROOT, "content/library/index.json"))) {
  const libIndexFile = check("content/library/index.json", libraryIndexFile);
  for (const [dir, schema] of [
    ["content/library/manga", libraryMangaFile],
    ["content/library/articles", libraryArticleFile],
  ] as const) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const f of readdirSync(join(ROOT, dir))) {
      if (!f.endsWith(".json")) continue;
      const data = checkLibraryFile(`${dir}/${f}`, schema) as { id?: string } | null;
      if (data && `${data.id}.json` !== f)
        errors.push(`${dir}/${f}: id「${data.id}」と ファイルの 名前が ちがう`);
    }
  }
  // index.json の 題と 説明は、まんが・記事の ファイルの 題と 説明の 写し（上で 調べた）。形だけ 見る
  // 写した 絵が ある こと
  const pics = [
    ...(libIndexFile?.manga ?? []).map((m) => m.cover),
    ...(libIndexFile?.articles ?? []).map((a) => a.cover),
  ];
  for (const pic of pics)
    if (pic && !existsSync(join(ROOT, "public", pic)))
      errors.push(
        `content/library/index.json: 絵が 無い ${pic}（npm run sync:academy で 写し直す）`,
      );

  // まんがを アニメで 読む ための コマの 四角と 演出の 表（§10）。全部の 行に コマが あり、番号が コマの 数の 中
  const framesPath = "content/library/frames.json";
  const directionPath = "content/library/direction.json";
  const frames = existsSync(join(ROOT, framesPath))
    ? check(framesPath, libraryFramesFile)
    : (errors.push(`${framesPath}: 無い（npm run manga:frames で 作る）`), null);
  const direction = existsSync(join(ROOT, directionPath))
    ? check(directionPath, libraryDirectionFile)
    : (errors.push(`${directionPath}: 無い（絵を 見て 書く）`), null);
  if (existsSync(join(ROOT, "content/library/frames-fix.json")))
    check("content/library/frames-fix.json", libraryFramesFixFile);
  if (frames && direction && existsSync(join(ROOT, "content/library/manga"))) {
    for (const f of readdirSync(join(ROOT, "content/library/manga"))) {
      if (!f.endsWith(".json")) continue;
      const manga = readJson(`content/library/manga/${f}`) as z.infer<typeof libraryMangaFile>;
      const units = manga.pages.flatMap((p) => p.panels);
      const plan = direction.manga[manga.id];
      if (!plan) {
        errors.push(`${directionPath}: ${manga.id} の 演出が 無い`);
        continue;
      }
      if (plan.length !== units.length)
        errors.push(
          `${directionPath}: ${manga.id} の ページの 数 ${plan.length} が まんがの ${units.length} と ちがう`,
        );
      units.forEach((unit, i) => {
        const where = `${directionPath}: ${manga.id} の ${i + 1} ページめ`;
        const img = unit.image ? frames.images[unit.image] : undefined;
        if (unit.image && !img) errors.push(`${framesPath}: ${unit.image} の コマが 無い`);
        const row = plan[i];
        if (!row) return;
        if (row.length !== unit.lines.length)
          errors.push(`${where}: 行の 数 ${row.length} が セリフの ${unit.lines.length} と ちがう`);
        row.forEach((n, j) => {
          if (n !== null && img && n >= img.frames.length)
            errors.push(`${where} ${j + 1} 行め: コマ ${n} は 無い（コマは ${img.frames.length}）`);
        });
      });
    }
    for (const id of Object.keys(direction.manga))
      if (!existsSync(join(ROOT, `content/library/manga/${id}.json`)))
        errors.push(`${directionPath}: ${id} という まんがは 無い`);
  }
}

// ── 台本の中の参照 ──
const myPullModes = new Set(
  (
    (parsed.get("content/my-pulls.json") as z.infer<typeof myPullsFile> | undefined)?.pulls ?? []
  ).flatMap((p) => ["read", "fix", "reply", "merge"].map((step) => `${p.id}:${step}`)),
);
const TICKET_MODES = new Set([
  "yomu",
  "genin",
  "betsu",
  "wakeru",
  "tsutaeru",
  "naosu",
  "review",
  "kekka-machigai",
  "kekka-jibun",
  "kekka-nanimo",
]);
const SAY_MAX = 30;
const wordList =
  (parsed.get("content/words.json") as z.infer<typeof wordsFile> | undefined)?.words ?? [];
const wordIds = new Set(wordList.map((w) => w.id));
const tips = parsed.get("content/tips.json") as z.infer<typeof tipsFile> | undefined;
const tipIds = new Set(tips?.tips.map((t) => t.id) ?? []);
const foodIds = new Set(
  ((parsed.get("content/foods.json") as z.infer<typeof foodsFile> | undefined)?.foods ?? []).map(
    (f) => f.id,
  ),
);
for (const tip of tips?.tips ?? []) {
  if (!existsSync(join(ROOT, "public", tip.image))) {
    warnings.push(
      `content/tips.json: 豆知識「${tip.id}」の絵がまだ無い ${tip.image}（無い間はネクマックスの絵が出る。npm run shots で作る）`,
    );
  }
}
/** 資料の 画面の mode（「pick,find:3-2,read:3-2」）の まちがい。番号は 目次と 本文に ある 物。 */
const shiryoData = parsed.get("content/shiryo.json") as z.infer<typeof shiryoFile> | undefined;
if (shiryoData) {
  const path = "content/shiryo.json";
  if (shiryoData.pick.files.filter((f) => f.correct).length !== 1)
    errors.push(`${path}: 最新の 仕様書（correct）が 1つで ない`);
  for (const q of shiryoData.read.questions)
    if (q.options.filter((o) => o.correct).length !== 1)
      errors.push(`${path}: 問い「${q.id}」の 正解が 1つで ない`);
  for (const x of shiryoData.sections)
    if (!shiryoData.toc.some((r) => r.no === x.no))
      errors.push(`${path}: 本文「${x.no}」が 目次に 無い`);
}
const aiTaskIds = new Set(
  (parsed.get("content/ai-shigoto.json") as z.infer<typeof aiShigotoFile> | undefined)?.tasks.map(
    (x) => x.id,
  ) ?? [],
);
/** 台本の panel "code"（<id>:<手順>）と "junban"（id）で 使える mode。 */
const hitoriModes = new Set<string>([
  ...((
    parsed.get("content/code-shigoto.json") as z.infer<typeof codeShigotoFile> | undefined
  )?.tasks.flatMap((x) =>
    (["kiku", "tsukuru", "dasu"] as const).filter((s) => x[s]).map((s) => `code:${x.id}:${s}`),
  ) ?? []),
  ...((parsed.get("content/junban.json") as z.infer<typeof junbanFile> | undefined)?.tasks.map(
    (x) => `junban:${x.id}`,
  ) ?? []),
]);
// ── ふりかえり（content/furikaeri.json）と 現場の 行（content/skillsheet.json の genba）。docs/design/19_案件の構成.md §14 ──
const furikaeriData = parsed.get("content/furikaeri.json") as
  z.infer<typeof furikaeriFile> | undefined;
const furikaeriIds = new Set((furikaeriData?.sorts ?? []).map((x) => x.id));
for (const x of furikaeriData?.sorts ?? []) {
  const cards = new Set(x.cards.map((c) => c.id));
  if (cards.size !== x.cards.length)
    errors.push(`content/furikaeri.json: 「${x.id}」の カードの id が 重なって いる`);
  if (x.boxes[0]!.id === x.boxes[1]!.id)
    errors.push(`content/furikaeri.json: 「${x.id}」の 箱の id が 同じ`);
}
// ── ウォーターフォールの 時間（content/taki.json。docs/design/24_レクチャーの時間.md） ──
{
  const path = "content/taki.json";
  const taki = parsed.get(path) as z.infer<typeof takiFile> | undefined;
  if (taki) {
    const optionIds = taki.scenes.flatMap((s) => s.options.map((o) => o.id));
    if (new Set(optionIds).size !== optionIds.length)
      errors.push(`${path}: 選ぶ 答えの id が 重なって いる`);
    // 計算で 出る しるし（src/lib/taki.ts の flagsOf）
    const flags = new Set([...optionIds, "spare", "late", "many", "left"]);
    const checkWhen = (w: { if?: string[]; unless?: string[] }, where: string) => {
      for (const f of [...(w.if ?? []), ...(w.unless ?? [])])
        if (!flags.has(f)) errors.push(`${path}: ${where} の 条件「${f}」が 選ぶ 答えに 無い`);
    };
    const len = (text: string) => [...text.replace(/%[a-z]+%/g, "10")].length;
    taki.scenes.forEach((s, i) => {
      if (s.id !== `s${i + 1}`) errors.push(`${path}: 場面の id「${s.id}」が 順番と 合わない`);
      const talks = [...s.lines, ...s.options.flatMap((o) => o.lines)];
      for (const l of talks) {
        if ("show" in l) continue;
        checkWhen(l, s.id);
        if (len(l.text) > 30) errors.push(`${path}: ${s.id} の 文が 30字を こえる — 「${l.text}」`);
      }
      for (const o of s.options) {
        checkWhen(o, o.id);
        if (len(o.text) > 22)
          errors.push(`${path}: ${o.id} の 答えが 長い（22字まで） — 「${o.text}」`);
      }
      // いつでも 選べる 答えが 2つは 要る（どの 選び方でも 最後まで 進める）
      if (s.options.filter((o) => !o.if && !o.unless).length < 2)
        errors.push(`${path}: ${s.id} に いつでも 選べる 答えが 2つ 無い`);
    });
    for (const i of taki.issues) {
      checkWhen(i, i.id);
      if (!taki.scenes.some((s) => s.id === i.back))
        errors.push(`${path}: 困った こと「${i.id}」の もどる 場面「${i.back}」が 無い`);
    }
    if (!taki.issues.some((i) => !i.if && !i.unless))
      errors.push(`${path}: テストの 章で いつも 出る 困った ことが 1つ 要る`);
    for (const id of Object.keys(taki.days))
      if (!taki.scenes[4]!.options.some((o) => o.id === id))
        errors.push(`${path}: days の「${id}」が 見積もりの 答えに 無い`);
    const steps = new Set(taki.steps.map((s) => s.id));
    const seen = new Set<string>();
    for (const r of taki.stages) {
      const stage = parsed.get(`content/stages/${r.stage}.json`) as
        z.infer<typeof stageFile> | undefined;
      if (!stage) errors.push(`${path}: 地図の ステージ「${r.stage}」が content/stages に 無い`);
      for (const id of [r.step, ...(r.from ? [r.from] : [])])
        if (!steps.has(id)) errors.push(`${path}: 地図の 段「${id}」が steps に 無い`);
      for (const id of r.sections ?? ["*"]) {
        if (id !== "*" && stage && !stage.sections.some((s) => s.id === id))
          errors.push(`${path}: 地図の 場面「${r.stage}/${id}」が 無い`);
        if (seen.has(`${r.stage}/${id}`))
          errors.push(`${path}: 地図の「${r.stage}/${id}」が 2回 ある`);
        seen.add(`${r.stage}/${id}`);
      }
    }
  }
}

// ── 先輩が 貸して くれる まんが（content/manga-kashi.json。docs/design/24_レクチャーの時間.md §10） ──
const kashiData = parsed.get("content/manga-kashi.json") as
  z.infer<typeof mangaKashiFile> | undefined;
const kashiIds = new Set((kashiData?.items ?? []).map((x) => x.id));
if (kashiData) {
  const path = "content/manga-kashi.json";
  if (kashiIds.size !== kashiData.items.length) errors.push(`${path}: id が 重なって いる`);
  const frames = (
    readJson("content/library/frames.json") as { images: Record<string, { frames: unknown[] }> }
  ).images;
  const plain = (s: string) => s.replace(/\s/g, "");
  const usedModes = new Set<string>();
  for (const [p, data] of parsed)
    if (p.startsWith("content/stages/"))
      for (const s of (data as z.infer<typeof stageFile>).sections)
        for (const b of s.beats)
          if (b.t === "panel" && b.id === "manga") usedModes.add(b.mode ?? "");
  for (const x of kashiData.items) {
    const at = `${path}: ${x.id}`;
    if (!usedModes.has(x.id)) errors.push(`${at} が どの 台本にも 出て いない`);
    const file = `content/library/manga/${x.manga}.json`;
    if (!existsSync(join(ROOT, file))) {
      errors.push(`${at} の まんが「${x.manga}」が 無い`);
      continue;
    }
    const manga = readJson(file) as {
      pages: { panels: { image?: string; lines: { text: string }[] }[] }[];
    };
    const has = (page: number, list: number[] = []) => {
      const image = manga.pages[page - 1]?.panels[0]?.image;
      const n = image ? (frames[image]?.frames.length ?? 0) : 0;
      if (n === 0) errors.push(`${at} の ${page}ページの 絵か コマが 無い`);
      for (const f of list) if (f >= n) errors.push(`${at} の ${page}ページに コマ ${f} が 無い`);
    };
    for (const r of [...x.read, ...(x.after ?? [])]) has(r.page, r.frames);
    has(x.koma.page, [x.koma.frame]);
    has(x.moto.page, [x.moto.frame]);
    // 書く コマは、先に 読む 所に 入れない（答えが 見える）
    if (
      x.read.some((r) => r.page === x.koma.page && (!r.frames || r.frames.includes(x.koma.frame)))
    )
      errors.push(`${at} は 書く コマを 先に 読ませて いる`);
    const lines = manga.pages[x.moto.page - 1]?.panels[0]?.lines ?? [];
    if (!lines.some((l) => plain(l.text).includes(plain(x.moto.text))))
      errors.push(`${at} の もとの 言葉（moto）が まんがの セリフに 無い`);
    const short = [x.ask, x.ladder.look.text, x.ladder.near, ...x.read.map((r) => r.talk ?? "")];
    for (const f of x.fields)
      for (const n of [...f.need, ...(f.good ?? []), ...(f.ng ?? [])]) short.push(n.fix);
    for (const text of short)
      for (const one of text.split(/(?<=[。？])/))
        if ([...one.trim()].length > 30) errors.push(`${at} の 文が 30字を こえる — 「${one}」`);
  }
}

const skillsheetData = parsed.get("content/skillsheet.json") as
  z.infer<typeof skillsheetFile> | undefined;
const genbaIds = new Set((skillsheetData?.genba.lines ?? []).map((l) => l.id));

function shiryoModeErrors(mode: string): string[] {
  const out: string[] = [];
  const steps = mode.split(",").filter(Boolean);
  if (steps.length === 0) out.push("資料の 画面の mode が 空");
  for (const step of steps) {
    const [kind, no] = step.split(":");
    if (kind === "pick" && no === undefined) continue;
    if (kind === "count" && shiryoData?.count && shiryoData.sections.some((x) => x.no === no))
      continue;
    if (kind === "see" && shiryoData?.update?.changed.no === no) continue;
    if (kind === "none" && shiryoData?.none?.some((x) => x.id === no)) continue;
    if (kind === "ver" && shiryoData?.update?.file.version === no) continue;
    if (kind === "find" && shiryoData?.toc.some((r) => r.no === no)) continue;
    if (
      kind === "read" &&
      shiryoData?.sections.some((x) => x.no === no) &&
      shiryoData.read.questions.some((q) => q.section === no)
    )
      continue;
    out.push(
      `資料の 画面の 手順「${step}」が 無い（pick・find:<目次の 番号>・read:<本文の 番号>・count:<本文の 番号>・none:<id>・see:<変えた 所の 番号>・ver:<版>）`,
    );
  }
  return out;
}
for (const [path, data] of parsed) {
  if (!path.startsWith("content/stages/")) continue;
  const stage = data as z.infer<typeof stageFile>;
  const sectionIds = new Set(stage.sections.map((s) => s.id));
  if (sectionIds.size !== stage.sections.length) errors.push(`${path}: 場面の id が重なっている`);
  const chapters = new Set(stage.chapters.map((c) => c.no));
  const walk = (beats: Beat[], where: string) => {
    beats.forEach((b, i) => {
      const w = `${where}[${i}]`;
      if (b.t === "tip" && !tipIds.has(b.id))
        errors.push(`${w}: 豆知識「${b.id}」が content/tips.json に無い`);
      if (b.t === "panel" && b.id === "manga" && !kashiIds.has(b.mode ?? ""))
        errors.push(
          `${path}: 貸して くれる まんが「${b.mode}」が content/manga-kashi.json に 無い`,
        );
      if (b.t === "panel" && b.id === "listening" && !listeningIds.has(b.mode ?? ""))
        errors.push(`${w}: リスニング「${b.mode}」が content/listenings に 無い`);
      if (b.t === "panel" && b.id === "listening-lines" && !linesListeningIds.has(b.mode ?? ""))
        errors.push(
          `${w}: 1文ずつ 聞く 練習「${b.mode}」（lines の ある リスニング）が content/listenings に 無い`,
        );
      if (b.t === "panel" && b.id === "seikatsu" && !seikatsuModes.has(b.mode ?? ""))
        errors.push(`${w}: 画面「${b.mode}」が content/seikatsu に 無い`);
      if (b.t === "panel" && b.id === "minutes" && !minutesIds.has(b.mode ?? ""))
        errors.push(`${w}: 議事録「${b.mode}」の ミーティング（adv）が content/meetings に 無い`);
      if (b.t === "panel" && b.id === "marine" && !marineModes.has(b.mode ?? ""))
        errors.push(`${w}: 受託の 作業「${b.mode}」が content/marine.json の works に 無い`);
      if (b.t === "panel" && b.id === "kurashi" && !kurashiModes.has(b.mode ?? ""))
        errors.push(`${w}: 生活の 作業「${b.mode}」が content/kurashi.json の works に 無い`);
      if (b.t === "panel" && b.id === "wrap-report" && !reportIds.has(b.mode ?? ""))
        errors.push(`${w}: 報告「${b.mode}」が content/reports.json に 無い`);
      if (b.t === "panel" && b.id === "mail" && !mailIds.has(b.mode ?? ""))
        errors.push(`${w}: メール「${b.mode}」が content/mails.json に 無い`);
      if (b.t === "panel" && b.id === "mypull" && !myPullModes.has(b.mode ?? ""))
        errors.push(
          `${w}: 自分の プルリクエスト「${b.mode}」が content/my-pulls.json に 無い（id:read・fix・reply・merge）`,
        );
      if (b.t === "panel" && b.id === "ticket" && !TICKET_MODES.has(b.mode ?? ""))
        errors.push(`${w}: チケットの 画面「${b.mode}」は 無い（${[...TICKET_MODES].join("・")}）`);
      if (b.t === "panel" && b.id === "dengon" && !dengonIds.has(b.mode ?? ""))
        errors.push(`${w}: 伝言メモ「${b.mode}」が content/dengon.json に 無い`);
      if (
        b.t === "panel" &&
        b.id === "kumitate" &&
        !["build", "kizuku", "fix"].includes(b.mode ?? "")
      )
        errors.push(`${w}: 組み立てる 画面「${b.mode}」が 無い（build・kizuku・fix）`);
      if (b.t === "panel" && b.id === "shitsumon" && !shitsumonSpecIds.has(b.mode ?? "")) {
        const [task, step] = (b.mode ?? "").split(":");
        if (!shitsumonIds.has(task ?? "") || !SHITSUMON_STEPS.includes(step ?? ""))
          errors.push(
            `${w}: 質問の 画面「${b.mode}」が content/shitsumon.json に 無い（id:run・fix・ask・setup・thanks）`,
          );
      }
      if (b.t === "panel" && b.id === "seiri" && !["board", "kazoeru"].includes(b.mode ?? ""))
        errors.push(`${w}: 整理の 画面「${b.mode}」が 無い（board・kazoeru）`);
      if (
        b.t === "panel" &&
        b.id === "miseru" &&
        !["tsutaeru", "miseru", "naosu", "kurabe"].includes(b.mode ?? "")
      )
        errors.push(`${w}: ページの 画面「${b.mode}」が 無い（tsutaeru・miseru・naosu・kurabe）`);
      if (
        b.t === "panel" &&
        b.id === "sekkei" &&
        !["yomu", "awanai", "shitsumon", "naosu"].includes(b.mode ?? "")
      )
        errors.push(`${w}: 設計書の 画面「${b.mode}」が 無い（yomu・awanai・shitsumon・naosu）`);
      if (b.t === "panel" && b.id === "shiryo")
        for (const e of shiryoModeErrors(b.mode ?? "")) errors.push(`${w}: ${e}`);
      if (b.t === "panel" && b.id === "ai" && !aiTaskIds.has(b.mode ?? ""))
        errors.push(`${w}: AIの 仕事「${b.mode}」が content/ai-shigoto.json に 無い`);
      if (
        b.t === "panel" &&
        (b.id === "code" || b.id === "junban") &&
        !hitoriModes.has(`${b.id}:${b.mode}`)
      )
        errors.push(`${w}: ${b.id}「${b.mode}」が content/code-shigoto.json・junban.json に 無い`);
      if (b.t === "panel" && b.id === "furikaeri" && !furikaeriIds.has(b.mode ?? ""))
        errors.push(`${w}: ふりかえり「${b.mode}」が content/furikaeri.json に 無い`);
      if (
        b.t === "panel" &&
        b.id === "skillsheet" &&
        b.mode?.startsWith("genba:") &&
        !genbaIds.has(b.mode.slice("genba:".length))
      )
        errors.push(`${w}: 現場の 行「${b.mode}」が content/skillsheet.json の genba に 無い`);
      if (b.t === "panel" && b.id === "security" && !SECURITY_MODES.includes(b.mode ?? ""))
        errors.push(
          `${w}: セキュリティの 画面「${b.mode}」が 無い（${SECURITY_MODES.join("・")}）`,
        );
      if (b.t === "panel" && b.id === "nittei") {
        const [task, step] = (b.mode ?? "").split(":");
        if (!nitteiIds.has(task ?? "") || !NITTEI_STEPS.includes(step ?? ""))
          errors.push(
            `${w}: 日程の 画面「${b.mode}」が content/nittei.json に 無い（id:find・sample・yamada・reply）`,
          );
      }
      if (b.t === "eat")
        for (const id of b.foods)
          if (!foodIds.has(id)) errors.push(`${w}: 料理「${id}」が content/foods.json に 無い`);
      // 日付と 時間の 札の 字も 1行 30字まで（docs/design/21_行き方を調べる.md §1-1）
      if (b.t === "time-card")
        for (const x of [b.lead, b.note])
          if (x && [...x].length > SAY_MAX)
            errors.push(`${w}: 日付と 時間の 札の 字が ${SAY_MAX}字を こえる — 「${x}」`);
      if (b.t === "jump" && !sectionIds.has(b.to))
        errors.push(`${w}: jump 先「${b.to}」の場面が無い`);
      if (b.t === "choice") {
        if (!b.options.some((o) => o.correct)) errors.push(`${w}: 選択肢に正解（correct）が無い`);
        b.options.forEach((o, j) => o.then && walk(o.then, `${w}.options[${j}]`));
      }
      if (b.t === "wait" && b.else)
        for (const [k, v] of Object.entries(b.else)) walk(v, `${w}.else.${k}`);
      if (b.t === "by-outfit") {
        for (const k of OUTFIT_BRANCH_KEYS) {
          const arr = b[k];
          if (arr) walk(arr, `${w}.${k}`);
        }
      }
      if (b.t === "by-arrival") {
        walk(b.ontime, `${w}.ontime`);
        walk(b.late, `${w}.late`);
      }
      if (b.t === "by-var") {
        walk(b.set, `${w}.set`);
        walk(b.unset, `${w}.unset`);
      }
      if (b.t === "hanasu") {
        // 返事の 名前と、見かた（src/lib/hanasu-keys.ts）が 合って いるか
        const keys = (HANASU_KEYS as Record<string, readonly string[] | undefined>)[b.id];
        if (!keys) errors.push(`${w}: hanasu「${b.id}」が src/lib/hanasu-keys.ts に 無い`);
        for (const k of [...(keys ?? []), "other"])
          if (!b.replies[k]) errors.push(`${w}: hanasu「${b.id}」の 返事「${k}」が 無い`);
        for (const k of Object.keys(b.replies))
          if (k !== "other" && !keys?.includes(k))
            errors.push(`${w}: hanasu「${b.id}」の 返事「${k}」は 使われない`);
        if (!b.replies[b.skip] || b.replies[b.skip]!.again)
          errors.push(`${w}: hanasu「${b.id}」の skip は 先へ 進む 返事に する`);
        for (const [k, r] of Object.entries(b.replies)) walk(r.then, `${w}.replies.${k}`);
      }
      if (b.t === "panel" && b.id === "neon" && !NEON_MODES.includes(b.mode ?? ""))
        errors.push(`${w}: ネオンモールの 画面「${b.mode}」が 無い（${NEON_MODES.join("・")}）`);
    });
  };
  for (const s of stage.sections) {
    if (!chapters.has(s.chapter))
      errors.push(`${path}: 場面「${s.id}」の章 ${s.chapter} が chapters に無い`);
    walk(s.beats, `${path}#${s.id}`);
    for (const id of s.words ?? []) {
      if (!wordIds.has(id))
        errors.push(`${path}#${s.id}: ことば「${id}」が content/words.json に 無い`);
    }
    if (new Set(s.words ?? []).size !== (s.words ?? []).length)
      errors.push(`${path}#${s.id}: 場面の ことば（words）が 重なって いる`);
  }
  // セリフは 1画面 1文・30字まで（改善点まとめ A-6。%nickname% などは 4字と 数える）
  const sayLength = (beats: Beat[], where: string) => {
    beats.forEach((b, i) => {
      const w = `${where}[${i}]`;
      if (b.t === "say") {
        const len = [...b.text.replace(/%[a-z]+%/g, "□□□□")].length;
        if (len > SAY_MAX)
          errors.push(
            `${w}: セリフが ${SAY_MAX}字を こえる（${len}字） — 「${b.text}」（2つの say に 分ける）`,
          );
      }
      if (b.t === "choice")
        b.options.forEach((o, j) => o.then && sayLength(o.then, `${w}.options[${j}]`));
      if (b.t === "wait" && b.else)
        for (const [k, v] of Object.entries(b.else)) sayLength(v, `${w}.else.${k}`);
      if (b.t === "by-outfit") {
        for (const k of OUTFIT_BRANCH_KEYS) {
          const arr = b[k];
          if (arr) sayLength(arr, `${w}.${k}`);
        }
      }
      if (b.t === "by-arrival") {
        sayLength(b.ontime, `${w}.ontime`);
        sayLength(b.late, `${w}.late`);
      }
      if (b.t === "by-var") {
        sayLength(b.set, `${w}.set`);
        sayLength(b.unset, `${w}.unset`);
      }
      if (b.t === "hanasu") {
        for (const x of [b.model, ...(b.frames ?? [])])
          if ([...x].length > SAY_MAX)
            errors.push(`${w}: 答えの 見本・型が ${SAY_MAX}字を こえる — 「${x}」`);
        for (const [k, r] of Object.entries(b.replies)) sayLength(r.then, `${w}.replies.${k}`);
      }
    });
  };
  for (const s of stage.sections) sayLength(s.beats, `${path}#${s.id}`);
}

// ── 3段の ヒント（ladder。docs/design/12_1日目の流れ.md §3-2） ──
{
  for (const [path, data] of parsed) {
    if (path.startsWith("content/stages/")) {
      const stage = data as z.infer<typeof stageFile>;
      const missing: string[] = [];
      // 目当て（objective）で、時間で 出す ヒントが あるのに ladder が 無い もの
      const walkObjectives = (beats: Beat[], where: string) =>
        beats.forEach((b, i) => {
          if (b.t === "objective" && (b.hints?.length ?? 0) > 0 && !b.ladder)
            missing.push(`${where}[${i}]`);
          if (b.t === "choice")
            b.options.forEach((o) => o.then && walkObjectives(o.then, `${where}[${i}]`));
          if (b.t === "wait" && b.else)
            for (const v of Object.values(b.else)) walkObjectives(v, `${where}[${i}]`);
        });
      for (const s of stage.sections) {
        // 答え＝この 場面の 正解の 選択肢の 文
        const answers = answersIn(s.beats);
        for (const f of findLadders(s.beats, `${path}#${s.id}`))
          errors.push(...checkLadder(f.ladder, f.where, { wordIds, answers }));
        walkObjectives(s.beats, s.id);
      }
      if (isDayOne(stage.day) && missing.length > 0)
        warnings.push(
          `${path}: 1日目の 目当て ${missing.length}か所に 3段の ヒント（ladder）が まだ 無い（${missing.slice(0, 3).join("・")} など）`,
        );
      continue;
    }
    const extra: string[] = [];
    if (path === "content/kyuryo.json") {
      // 手取りの 計算の 答え（数）を 3段目に 書かない
      const k = data as z.infer<typeof kyuryoFile>;
      const slip = k.slips.find((x) => x.id === k.keisan.slip);
      if (slip) {
        const sum = (rows: { yen: number }[]) => rows.reduce((a, r) => a + r.yen, 0);
        const tedori = sum(slip.shikyu) - sum(slip.kojo);
        extra.push(String(tedori), tedori.toLocaleString("en-US"));
      }
    }
    for (const f of findLadders(data, path))
      errors.push(
        ...checkLadder(f.ladder, f.where, { wordIds, answers: [...answersIn(f.parent), ...extra] }),
      );
  }
}

// ── 料理（content/foods.json） ──
{
  const foods =
    (parsed.get("content/foods.json") as z.infer<typeof foodsFile> | undefined)?.foods ?? [];
  const researchIds = new Set(
    (
      (parsed.get("content/research.json") as z.infer<typeof researchFile> | undefined)?.sites ?? []
    ).map((s) => s.id),
  );
  if (new Set(foods.map((f) => f.id)).size !== foods.length)
    errors.push("content/foods.json: id が 重なって いる");
  for (const f of foods) {
    if (f.img && !existsSync(`public/img/foods/${f.img}`))
      errors.push(`content/foods.json: 「${f.name}」の 絵 public/img/foods/${f.img} が 無い`);
    if ([...f.senpai].length > 30)
      errors.push(`content/foods.json: 「${f.name}」の ひとことが 30字を こえる`);
    if (f.research && !researchIds.has(`food-${f.research}`))
      errors.push(`content/foods.json: 「${f.name}」の 調べる サイト food-${f.research} が 無い`);
  }
}

// ── ことばの 助け（content/words.json）と、押すと 意味が 出るだけの 辞書（content/dict.json） ──
{
  const surfaces = new Map<string, string>();
  const dictList =
    (parsed.get("content/dict.json") as z.infer<typeof wordsFile> | undefined)?.words ?? [];
  if (
    new Set([...wordList, ...dictList].map((w) => w.id)).size !==
    wordList.length + dictList.length
  )
    errors.push("content/dict.json: id が words.json か 自分の 中で 重なって いる");
  for (const w of [...wordList, ...dictList]) {
    for (const surface of [w.word, ...(w.forms ?? [])]) {
      const other = surfaces.get(surface);
      if (other) errors.push(`ことばの 助け: 「${surface}」が「${other}」と「${w.id}」で 重なる`);
      surfaces.set(surface, w.id);
    }
    if (wordIds.has(w.id) && [...w.easy].length > 34)
      warnings.push(
        `content/words.json: 「${w.word}」の 言いかえが 長い（${[...w.easy].length}字）`,
      );
  }
  if (wordIds.size !== wordList.length) errors.push("content/words.json: id が 重なって いる");
  // ことばの 絵（img）は、public/img/words/ に ファイルが ある こと
  for (const w of wordList) {
    if (w.img && !existsSync(`public/img/words/${w.img}`))
      errors.push(`content/words.json: 「${w.word}」の 絵 public/img/words/${w.img} が 無い`);
  }
  // 単語 セット: ことばが データに ある・読み方の 選択肢が 正しい 読みと ちがう（docs/design/04_ことばと読む補助.md §12）
  const setsData = parsed.get("content/word-sets.json") as z.infer<typeof wordSetsFile> | undefined;
  /** 単語 セットの ことば（授業で 配る ので、教材の 文に 出なくても よい）。 */
  const inSets = new Set<string>();
  for (const set of setsData?.sets ?? []) {
    const ids = set.words.map((w) => w.id);
    if (new Set(ids).size !== ids.length)
      errors.push(`content/word-sets.json: ${set.id} の ことばが 重なって いる`);
    for (const w of set.words) {
      inSets.add(w.id);
      const entry = wordList.find((x) => x.id === w.id);
      if (!entry) {
        errors.push(`content/word-sets.json: ${set.id} の「${w.id}」が content/words.json に 無い`);
        continue;
      }
      // 漢字の ある ことばは、テストで 読みを 打つ。読み方の データから 読みが 出せる こと
      if (!/[㐀-鿿]/.test(entry.word)) continue;
      const kana = annotateRuby(entry.word, index)
        .map((seg) => seg.reading ?? seg.text)
        .join("")
        .replace(/\s/g, "");
      if (/[㐀-鿿]/.test(kana))
        errors.push(`content/word-sets.json: 「${entry.word}」の 読みが 読み方の データに 無い`);
    }
    for (const g of set.apart ?? [])
      for (const id of g)
        if (!ids.includes(id))
          errors.push(`content/word-sets.json: ${set.id} の apart の「${id}」が セットに 無い`);
  }
  // 宿題: スキットの 役・行の 長さ・まとめの テストの セット（docs/design/04_ことばと読む補助.md §13）
  const hw = parsed.get("content/homework.json") as z.infer<typeof homeworkFile> | undefined;
  const setIds = new Set((setsData?.sets ?? []).map((s) => s.id));
  const len30 = (s: string) => [...s.replace(/%[a-z]+%/g, "□□□□")].length;
  for (const sk of hw?.skits ?? []) {
    const roles = new Set(sk.roles.map((r) => r.id));
    if (!sk.roles.some((r) => r.part === "a") || !sk.roles.some((r) => r.part === "b"))
      errors.push(`content/homework.json: スキット「${sk.id}」に a・b の 両方の 役が 要る`);
    if (sk.present <= sk.week)
      errors.push(`content/homework.json: スキット「${sk.id}」の 発表の 週が 配る 週より 前`);
    sk.lines.forEach((l, i) => {
      if (!roles.has(l.role))
        errors.push(
          `content/homework.json: スキット「${sk.id}」の ${i + 1}行目の 役「${l.role}」が 無い`,
        );
      if (len30(l.text) > SAY_MAX)
        errors.push(
          `content/homework.json: スキット「${sk.id}」の ${i + 1}行目が ${SAY_MAX}字を こえる（${len30(l.text)}字）`,
        );
      // 「報告・連絡・相談」の 名前は 第4週の 金曜の レクチャーより 前の 物（第4週までに 配る 物）では 使わない
      if (sk.week <= 4 && /報告|連絡|相談|報連相/.test(l.text))
        errors.push(
          `content/homework.json: スキット「${sk.id}」（第${sk.week}週）に「報告・連絡・相談」が 出る`,
        );
    });
  }
  for (const d of hw?.dictations ?? [])
    d.lines.forEach((l, i) => {
      if (len30(l) > SAY_MAX)
        errors.push(
          `content/homework.json: 書き取り「${d.id}」の ${i + 1}文目が ${SAY_MAX}字を こえる`,
        );
    });
  for (const m of hw?.summaries ?? []) {
    if (!m.sets && !m.upTo)
      errors.push(`content/homework.json: まとめの テスト「${m.id}」に sets か upTo が 要る`);
    if (m.upTo && m.upTo >= m.week)
      errors.push(
        `content/homework.json: まとめの テスト「${m.id}」の upTo は その 週より 前に する`,
      );
    for (const id of m.sets ?? [])
      if (!setIds.has(id))
        errors.push(`content/homework.json: まとめの テスト「${m.id}」の セット「${id}」が 無い`);
  }
  // 声で 言う（1分）の 質問（docs/design/04_ことばと読む補助.md §14）
  const speakIds = new Set<string>();
  for (const k of hw?.speaks ?? []) {
    if (speakIds.has(k.id))
      errors.push(`content/homework.json: 声で 言う「${k.id}」が 重なって いる`);
    speakIds.add(k.id);
    const qids = new Set<string>();
    for (const q of k.questions) {
      if (qids.has(q.id))
        errors.push(
          `content/homework.json: 声で 言う「${k.id}」の 質問「${q.id}」が 重なって いる`,
        );
      qids.add(q.id);
      if (len30(q.ask) > SAY_MAX)
        errors.push(
          `content/homework.json: 声で 言う「${k.id}」の「${q.id}」が ${SAY_MAX}字を こえる`,
        );
    }
  }
  // 「半年」と 言って よいのは、いちばん 最後の 週の 声で 言うだけ（§15。オープニングや 途中の 宿題では 言わない）
  const lastWeek = Math.max(0, ...(hw?.speaks ?? []).map((k) => k.week));
  const halfYear = [
    ...(hw?.skits ?? []).flatMap((sk) => [
      [`スキット「${sk.id}」`, [sk.title, sk.scene, ...sk.lines.map((l) => l.text)]] as const,
    ]),
    ...(hw?.dictations ?? []).map((d) => [`書き取り「${d.id}」`, d.lines] as const),
    ...(hw?.speaks ?? [])
      .filter((k) => k.week !== lastWeek)
      .map((k) => [`声で 言う「${k.id}」`, [k.title, ...k.questions.map((q) => q.ask)]] as const),
  ];
  for (const [where, list] of halfYear)
    if (list.some((x) => x.includes("半年")))
      errors.push(
        `content/homework.json: ${where}に「半年」が 出る（最後の 週の 声で 言うだけに する）`,
      );
  // どの 文にも 出て こない ことばは、押す 所が 無い（注意だけ）
  const all = texts
    .filter((x) => !/^content\/(words|dict)\.json/.test(x.where))
    .map((x) => x.text)
    .join("\n");
  for (const w of wordList) {
    if (inSets.has(w.id)) continue;
    if (![w.word, ...(w.forms ?? [])].some((surface) => all.includes(surface)))
      warnings.push(`content/words.json: 「${w.word}」が 教材の 文に 出て こない`);
  }
}

// ── src/ の中の日本語 ──
const JP = /[぀-ヿ㐀-鿿]/;
/** 学生の目に入らない、開発者向けの文だけを持つ所（読み方のデータの検査の説明など）。 */
const SRC_EXEMPT = ["src/lib/text/", "src/content/schema.ts"];
function walkDir(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkDir(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
}
const srcFiles: string[] = [];
walkDir(join(ROOT, "src"), srcFiles);
for (const file of srcFiles) {
  const rel = relative(ROOT, file).replaceAll("\\", "/");
  if (SRC_EXEMPT.some((e) => rel.startsWith(e))) continue;
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      const text = node.text;
      if (JP.test(text)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        errors.push(
          `${rel}:${line + 1}: プログラムの中に日本語 「${text.trim().slice(0, 30)}」 — content/ui.json に置いて t() で出す`,
        );
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

// 集めた 文を ファイルに 書いて 終わる（scripts/list_missing_words.ts が 使う）
const textsTo = process.argv.indexOf("--texts");
if (textsTo >= 0) {
  writeFileSync(process.argv[textsTo + 1]!, JSON.stringify(texts));
  process.exit(0);
}

// ── 結果 ──
for (const w of warnings) console.warn(`注意  ${w}`);
for (const e of errors) console.error(`エラー  ${e}`);
console.log(
  `\n学生が読む文 ${texts.length} 件・読み方 ${entries.length} 件を調べました。エラー ${errors.length} 件・注意 ${warnings.length} 件。`,
);
if (errors.length > 0) process.exit(1);
