import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BTN_ICONS } from "@/ui/BtnIcon";

/**
 * ボタンの 決まり（docs/design/34_画面の部品の一覧.md）。色は 役目の 3つ（緑・からし・赤）だけ。
 * 役目の ない 色の ボタンが もう 一度 増えないように 見はる。
 */
const FILES = globSync("src/**/*.tsx").map((file) => [file, readFileSync(file, "utf8")] as const);
const CSS = readFileSync("src/styles/app.css", "utf8");

/** そのままの 色で よい 所（本物を まねた 画面・道具）。足す ときは 理由を 書く。 */
const REAL_THINGS =
  /PinPanel|KintaiPanel|ShitsumonPanel|TicketPanel|SeiriPanel|GeninSite|SaiyoPage/;

/** 1つずつ 許した 物: 抹茶カフェの サイトの 予約ボタン（お店の 色）・地球儀の 上の 図書館の 札。 */
const ALLOW = ["bg-[#2f7d4b] px-10", "bg-[#27517b]"];

const UI_TEXT = (
  JSON.parse(readFileSync("content/ui.json", "utf8")) as { text: Record<string, string> }
).text;
/** 画面を 動かす だけの 言葉（アイコンを 付けない）。 */
const SCREEN =
  /つぎへ|次へ|進む|もどる|もどす|とじる|閉じる|やめる|決める|決定|けってい|ヒント|保存|確かめる|たしかめる|やり直す|^もう 一度$|見本を|設定/;
/** 主人公が 物語の 中で する 動き（アイコンを 付ける）。 */
const STORY =
  /^(?:押して )?話す$|^聞く$|^送る$|^送信する?$|^注文する$|^買う$|^かける$|受話器を|食べて みる|印鑑を 押す|書いて (?:答える|伝える)$/;

describe("ボタンの 決まり", () => {
  it("やめた 色の クラスを 使わない", () => {
    const bad = FILES.filter(([, s]) => /\bbtn-(sky|gold|ghost|ok)\b/.test(s)).map(([f]) => f);
    expect(bad).toEqual([]);
  });

  it("自分で 色と 段を 書いた 丸い ボタンを 作らない", () => {
    const bad: string[] = [];
    for (const [file, s] of FILES) {
      if (REAL_THINGS.test(file) || file.includes("/library/games/")) continue;
      for (const m of s.matchAll(/<button\b[^>]*?className="([^"]*)"/g))
        if (
          /rounded-full/.test(m[1]!) &&
          /bg-\[#/.test(m[1]!) &&
          /text-white/.test(m[1]!) &&
          !ALLOW.some((a) => m[1]!.includes(a))
        )
          bad.push(`${file}: ${m[1]!.slice(0, 80)}`);
    }
    expect(bad).toEqual([]);
  });

  it("3つの 役目と、切りかえ・台・見るだけの 札が ある", () => {
    for (const name of [".btn-primary", ".btn-coral", ".seg", ".dock", ".dock-solo", ".look-tag"])
      expect(CSS).toContain(`${name} {`);
  });

  it("アイコンの 表の 並びが、絵を 描く 道具と 同じ", () => {
    const art = readFileSync("tools/textures/art_btn-icons.py", "utf8");
    expect([...art.matchAll(/^ {4}"(\w+)": /gm)].map((m) => m[1])).toEqual([...BTN_ICONS]);
  });

  it("アイコンは、主人公が 物語の 中で する 動きにだけ 付ける", () => {
    const wrong: string[] = [];
    const missing: string[] = [];
    for (const [file, s] of FILES)
      for (const m of s.matchAll(/<button\b(?:(?!<\/button>)[\s\S])*?<\/button>/g)) {
        const key = m[0].match(/<RubyText text=\{t\("([^"]+)"/)?.[1];
        const text = key && UI_TEXT[key];
        if (!text || !/\bbtn btn-(?:primary|sub|coral)\b/.test(m[0])) continue;
        const icon = m[0].includes("<BtnIcon");
        if (icon && SCREEN.test(text)) wrong.push(`${file}: ${text}`);
        if (!icon && STORY.test(text)) missing.push(`${file}: ${text}`);
      }
    expect(wrong).toEqual([]);
    expect(missing).toEqual([]);
  });
});
