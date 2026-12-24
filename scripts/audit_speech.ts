import fs from "node:fs";
import kuromoji from "kuromoji";
import { buildFuriganaIndex, kanaOf } from "../src/lib/text/furigana.ts";
import { setRuntimeSpeakReadings, speakText } from "../src/lib/speak-text.ts";
import { OUTFIT_BRANCH_KEYS } from "../src/lib/outfit.ts";

/**
 * 全セリフ・選択肢・判定・豆知識・リスニング・会話・チャット・単語の
 * 「画面の ふりがな（furigana.json）」と「音声（speakText + 読み上げ）」に 齟齬が ないか 検査する。
 */
const furiganaJson = JSON.parse(fs.readFileSync("content/furigana.json", "utf8")) as {
  entries: [string, string][];
};
const uiJson = (
  JSON.parse(fs.readFileSync("content/ui.json", "utf8")) as { text: Record<string, string> }
).text;

const teacherName = uiJson["default.teacherName"]!;
const teacherReading = uiJson["default.teacherReading"]!;
const index = buildFuriganaIndex([...furiganaJson.entries, [teacherName, teacherReading]]);
setRuntimeSpeakReadings([[teacherName, teacherReading]]);

const toHira = (s: string) =>
  s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const clean = (s: string) =>
  toHira(s).replace(/[、。！？「」『』（）()・…\s,.!?ー〜\-―:：/①②③④⑤⑥⑦⑧⑨⑩★☆※■]/g, "");

/** 数字の 読み（4月→しがつ、30分→さんじゅっぷん 等）を 比較用に そろえる。 */
function normalizeDigits(s: string): string {
  return s
    .replace(/じゅうごふん/g, "15ふん")
    .replace(/さんじゅっぷん/g, "30ぷん")
    .replace(/にじゅうよんぷん/g, "24ぷん")
    .replace(/にじゅっぷん/g, "20ぷん")
    .replace(/じゅっぷん/g, "10ぷん")
    .replace(/ごふん/g, "5ふん")
    .replace(/にふん/g, "2ふん")
    .replace(/じゅうにがつ/g, "12がつ")
    .replace(/しがつ/g, "4がつ")
    .replace(/さんがつ/g, "3がつ")
    .replace(/じゅうごばん/g, "15ばん")
    .replace(/ひゃくぐらむ/g, "100ぐらむ")
    .replace(/さんびゃくぐらむ/g, "300ぐらむ");
}

const tokenizer = await new Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>>((res, rej) =>
  kuromoji
    .builder({ dicPath: "node_modules/kuromoji/dict" })
    .build((e, tok) => (e ? rej(e) : res(tok))),
);

const lines: { where: string; text: string }[] = [];

type Beat = {
  t: string;
  text?: string;
  prompt?: string;
  hints?: string[];
  options?: { text: string; then?: Beat[] }[];
  else?: Record<string, Beat[]>;
  suit?: Beat[];
  other?: Beat[];
  ontime?: Beat[];
  late?: Beat[];
  set?: Beat[];
  unset?: Beat[];
  replies?: Record<string, { then: Beat[] }>;
};

for (const f of fs.readdirSync("content/stages").filter((x) => x.endsWith(".json"))) {
  const j = JSON.parse(fs.readFileSync(`content/stages/${f}`, "utf8")) as {
    sections: { id: string; beats: Beat[] }[];
  };
  const walk = (beats: Beat[] | undefined, ctx: string) => {
    for (const b of beats ?? []) {
      if (b.t === "say" && b.text) lines.push({ where: `${f}:${ctx}:say`, text: b.text });
      if (b.t === "verdict" && b.text) lines.push({ where: `${f}:${ctx}:verdict`, text: b.text });
      if (b.t === "objective") {
        if (b.text) lines.push({ where: `${f}:${ctx}:obj`, text: b.text });
        for (const h of b.hints ?? []) lines.push({ where: `${f}:${ctx}:hint`, text: h });
      }
      if (b.t === "choice") {
        if (b.prompt) lines.push({ where: `${f}:${ctx}:choice`, text: b.prompt });
        for (const o of b.options ?? []) {
          lines.push({ where: `${f}:${ctx}:choice-opt`, text: o.text });
          walk(o.then, ctx);
        }
      }
      if (b.t === "wait" && b.else) for (const arr of Object.values(b.else)) walk(arr, ctx);
      if (b.t === "by-outfit") {
        for (const k of OUTFIT_BRANCH_KEYS)
          walk((b as unknown as Record<string, Beat[] | undefined>)[k], ctx);
      }
      // 家を 出る 時間で 分かれる 台本（docs/design/21_行き方を調べる.md）
      if (b.t === "by-arrival") {
        walk(b.ontime, ctx);
        walk(b.late, ctx);
      }
      if (b.t === "by-var") {
        walk(b.set, ctx);
        walk(b.unset, ctx);
      }
      // 自分の ことばで 答える 所の、相手の 返事（docs/design/29_ネオンモールの仕事.md §2）
      if (b.t === "hanasu") for (const r of Object.values(b.replies ?? {})) walk(r.then, ctx);
    }
  };
  for (const s of j.sections) walk(s.beats, s.id);
}

for (const f of fs.readdirSync("content/listenings").filter((x) => x.endsWith(".json"))) {
  const j = JSON.parse(fs.readFileSync(`content/listenings/${f}`, "utf8")) as {
    script: { text: string }[];
  };
  for (const l of j.script) lines.push({ where: `listening:${f}`, text: l.text });
}

for (const f of fs.readdirSync("content/meetings").filter((x) => x.endsWith(".json"))) {
  const j = JSON.parse(fs.readFileSync(`content/meetings/${f}`, "utf8")) as {
    opening?: string;
    cards?: { id: string; answer?: string; bonus?: string }[];
  };
  if (j.opening) lines.push({ where: `meeting:${f}:opening`, text: j.opening });
  for (const c of j.cards ?? []) {
    if (c.answer) lines.push({ where: `meeting:${f}:${c.id}`, text: c.answer });
    if (c.bonus) lines.push({ where: `meeting:${f}:${c.id}:bonus`, text: c.bonus });
  }
}

const talks = (
  JSON.parse(fs.readFileSync("content/talks.json", "utf8")) as {
    talks: {
      id: string;
      steps?: { ask?: string; say?: string }[];
      close?: string;
      replies?: { text?: string }[];
      deep?: { open?: string; closing?: string; follows?: { ask?: string }[] };
    }[];
  }
).talks;
for (const tk of talks) {
  for (const st of tk.steps ?? []) {
    if (st.ask) lines.push({ where: `talk:${tk.id}:ask`, text: st.ask });
    if (st.say) lines.push({ where: `talk:${tk.id}:say`, text: st.say });
  }
  if (tk.close) lines.push({ where: `talk:${tk.id}:close`, text: tk.close });
  for (const r of tk.replies ?? [])
    if (r.text) lines.push({ where: `talk:${tk.id}:reply`, text: r.text });
  if (tk.deep?.open) lines.push({ where: `talk:${tk.id}:deep-open`, text: tk.deep.open });
  if (tk.deep?.closing) lines.push({ where: `talk:${tk.id}:deep-close`, text: tk.deep.closing });
  for (const fl of tk.deep?.follows ?? [])
    if (fl.ask) lines.push({ where: `talk:${tk.id}:deep-follow`, text: fl.ask });
}

for (const tp of (
  JSON.parse(fs.readFileSync("content/tips.json", "utf8")) as {
    tips: { id: string; text: string; more?: string }[];
  }
).tips) {
  lines.push({ where: `tip:${tp.id}:text`, text: tp.text });
  if (tp.more) lines.push({ where: `tip:${tp.id}:more`, text: tp.more });
}

for (const wh of (
  JSON.parse(fs.readFileSync("content/whys.json", "utf8")) as {
    whys: { id: string; text: string; more?: string }[];
  }
).whys) {
  lines.push({ where: `why:${wh.id}:text`, text: wh.text });
  if (wh.more) lines.push({ where: `why:${wh.id}:more`, text: wh.more });
}

for (const ch of (
  JSON.parse(fs.readFileSync("content/nmchat.json", "utf8")) as {
    channels: { id: string; messages: { lines: string[] }[] }[];
  }
).channels) {
  for (const m of ch.messages) {
    for (const l of m.lines) lines.push({ where: `nmchat:${ch.id}`, text: l });
  }
}

for (const k of [
  ...Object.keys(uiJson).filter((k) => /^story\.\d+$/.test(k)),
  "story.today",
  "select.welcome",
]) {
  if (uiJson[k]) lines.push({ where: `ui:${k}`, text: uiJson[k]! });
}

for (const fd of (
  JSON.parse(fs.readFileSync("content/foods.json", "utf8")) as {
    foods: { id: string; name: string }[];
  }
).foods) {
  lines.push({ where: `food:${fd.id}`, text: fd.name });
}

for (const wd of (
  JSON.parse(fs.readFileSync("content/words.json", "utf8")) as {
    words: { id: string; word: string; used?: { text: string }; example?: string }[];
  }
).words) {
  lines.push({ where: `word:${wd.id}`, text: wd.word });
  if (wd.used?.text) lines.push({ where: `word:${wd.id}:used`, text: wd.used.text });
  if (wd.example) lines.push({ where: `word:${wd.id}:example`, text: wd.example });
}

for (const gr of (
  JSON.parse(fs.readFileSync("content/grammar.json", "utf8")) as {
    items: { id: string; easy: string; used: { text: string }; example: string }[];
  }
).items) {
  lines.push({ where: `grammar:${gr.id}:easy`, text: gr.easy });
  lines.push({ where: `grammar:${gr.id}:used`, text: gr.used.text });
  lines.push({ where: `grammar:${gr.id}:example`, text: gr.example });
}

const diffs: { where: string; text: string; st: string; expectedKana: string; kuroKana: string }[] =
  [];

for (const item of lines) {
  const filled = item.text
    .replaceAll("%nickname%", "ソク")
    .replaceAll("%name%", "ソク")
    .replaceAll("%teacher%", teacherName)
    .replaceAll("%date%", "4月1日")
    .replaceAll("%food%", "からあげ定食")
    .replaceAll("%item%", "おにぎり")
    .replaceAll("%price%", "150")
    .replaceAll("%senpai%", "ヘンディ")
    .replaceAll("%hours%", "1")
    .replaceAll("%heard%", "おはようございます");

  const st = speakText(filled);
  const expectedKana = normalizeDigits(clean(kanaOf(st, index) ?? st));
  const toks = tokenizer.tokenize(st);
  const kuroKana = normalizeDigits(
    clean(toks.map((t) => (t.reading && t.reading !== "*" ? t.reading : t.surface_form)).join("")),
  );
  const norm = (s: string) =>
    s
      .replace(/は/g, "わ")
      .replace(/へ/g, "え")
      .replace(/を/g, "お")
      .replace(/づ/g, "ず")
      .replace(/ぢ/g, "じ")
      .replace(/にっぽん/g, "にほん");
  if (norm(expectedKana) !== norm(kuroKana)) {
    diffs.push({ where: item.where, text: item.text, st, expectedKana, kuroKana });
  }
}

console.log(`Total audited: ${lines.length}, Mismatches: ${diffs.length}`);
for (const d of diffs) {
  console.log(
    `[${d.where}] ${d.text}\n   st : ${d.st}\n   exp: ${d.expectedKana}\n   tts: ${d.kuroKana}`,
  );
}
if (diffs.length > 0) process.exitCode = 1;
