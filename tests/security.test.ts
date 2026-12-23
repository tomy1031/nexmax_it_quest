import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/security.json";
import stage2Json from "../content/stages/security2.json";
import { judgeShitsumon } from "@/lib/ai/shitsumon-decision";
import {
  applySecurityFx,
  INITIAL_SECURITY,
  inboxDone,
  inboxMails,
  judgePassword,
  judgePromise,
  kindsOf,
  newCode,
  SECURITY,
  SECURITY_MAILS,
  spotAt,
} from "@/lib/security";

/** 情報セキュリティの 研修（docs/design/09_チケットと朝礼.md §14）。 */

describe("怪しい メールを 見つける", () => {
  const portal = SECURITY_MAILS.find((m) => m.id === "fake-portal")!;
  const aoba = SECURITY_MAILS.find((m) => m.id === "fake-aoba")!;

  it("怪しい メールは 2つ・本物は 3つ。アドレスは 全部 作り物（.example）", () => {
    expect(SECURITY_MAILS.filter((m) => m.fake).map((m) => m.id)).toEqual([
      "fake-portal",
      "fake-aoba",
    ]);
    expect(SECURITY_MAILS.filter((m) => !m.fake)).toHaveLength(3);
    for (const m of SECURITY_MAILS) expect(m.address).toMatch(/\.example$/);
  });

  it("押した 所が 怪しい 所か どうかを 返す", () => {
    expect(spotAt(portal, "from")?.kind).toBe("from");
    expect(spotAt(portal, "link")?.kind).toBe("link");
    expect(spotAt(portal, "body-1")).toBeNull();
    expect(spotAt(aoba, "attach")?.kind).toBe("attach");
  });

  it("見つける 点は 重ならない（至急が 3か所でも 1つ）", () => {
    expect(kindsOf(portal)).toEqual(["from", "urgent", "link"]);
    expect(kindsOf(aoba)).toEqual(["from", "urgent", "attach"]);
  });

  it("全部 正しく 分けた ときだけ おわる", () => {
    const all = Object.fromEntries(
      SECURITY_MAILS.map((m) => [m.id, m.fake ? ("fake" as const) : ("safe" as const)]),
    );
    expect(inboxDone(all)).toBe(true);
    expect(inboxDone({ ...all, "fake-aoba": undefined })).toBe(false);
    expect(inboxDone({ ...all, hendy: "fake" })).toBe(false);
  });

  it("見える リンクと 本当の 行き先が ちがう", () => {
    expect(portal.link!.text).not.toBe(portal.link!.href);
  });
});

describe("報告の チャット（キー なしの 決まりで 判定）", () => {
  const { context, fields } = SECURITY.report;
  it("名前・怪しい メール・アドレス・押して いないが そろえば 合格", async () => {
    const r = await judgeShitsumon("", context, fields, {
      yobikake: "みなさん、お疲れさまです。",
      nani: "怪しい メールが 来ました。",
      sashidashi: "差出人は portal@nextnake.example です。",
      shita: "リンクは 押して いません。",
    });
    expect(r.source).toBe("rule");
    expect(r.passed).toBe(true);
  });
  it("アドレスが ちがう・した ことが 無いと 不合格", async () => {
    const r = await judgeShitsumon("", context, fields, {
      yobikake: "みなさん",
      nani: "怪しい メールが 来ました。",
      sashidashi: "差出人は portal@nextmake.example です。",
      shita: "",
    });
    expect(r.passed).toBe(false);
    expect(r.items.sashidashi!.status).toBe("missing");
    expect(r.items.shita!.status).toBe("missing");
  });
});

describe("パスワード（練習用）", () => {
  it("山田さんの パスワードは 弱い（名前が 入って いる）", () => {
    const r = judgePassword("yamada0415");
    expect(r.passed).toBe(false);
    expect(r.problem).toBe("bad");
    expect(r.level).toBe(0);
  });
  it("短い・種類が 少ない・同じ 字が 続く", () => {
    expect(judgePassword("Ab3$xy").problem).toBe("short");
    expect(judgePassword("kumorisorami").problem).toBe("kinds");
    expect(judgePassword("Zzzzz7#kumo").problem).toBe("repeat");
    expect(judgePassword("").problem).toBe("empty");
  });
  it("10字 以上・3種類 以上で 合格。長くて 4種類なら いちばん 強い", () => {
    const a = judgePassword("Kumo7sora2");
    expect(a.passed).toBe(true);
    expect(a.level).toBe(2);
    const b = judgePassword("Kumo7-Sora2#Mizu");
    expect(b.passed).toBe(true);
    expect(b.level).toBe(3);
  });
  it("使う 人の 名前も 弱い 言葉に なる", () => {
    expect(judgePassword("Sok-2027-Mizu", 10, ["Sok"]).problem).toBe("bad");
  });
  it("コードは 6けたの 数字", () => {
    expect(newCode(() => 0.42)).toBe("444444");
    expect(newCode()).toMatch(/^\d{6}$/);
  });
});

describe("約束の 1文", () => {
  const { field } = SECURITY.promise;
  it("今日 やった ことの 1文で、です・ます なら 通る", () => {
    expect(judgePromise("席を 立つ ときは、画面を ロックします。", field).status).not.toBe(
      "missing",
    );
  });
  it("2文 以上・今日の ことが 無いと 通らない", () => {
    expect(judgePromise("ロックします。パスワードも 強く します。", field).many).toBe(true);
    expect(judgePromise("がんばります。", field).status).toBe("missing");
  });
});

describe("3D の オフィスの 状態", () => {
  it("ロック → 紙を しまう → 席に もどる → USB", () => {
    let s = applySecurityFx({ ...INITIAL_SECURITY, code: "123456" }, "reset");
    expect(s).toEqual(INITIAL_SECURITY);
    s = applySecurityFx(s, "lock");
    expect(s.locked).toBe(true);
    s = applySecurityFx(applySecurityFx(s, "paper-hold"), "paper-away");
    expect(s.paper).toBe("drawer");
    s = applySecurityFx(applySecurityFx(s, "unlock"), "back");
    expect(s).toMatchObject({ locked: true, paper: "drawer", usb: "none" });
    s = applySecurityFx(s, "usb");
    expect(s.usb).toBe("floor");
    expect(applySecurityFx(s, "usb-taken").usb).toBe("taken");
    expect(applySecurityFx(s, "nope")).toBe(s);
  });

  it("台本の fx は 全部 わかる id", () => {
    const ids = new Set(["reset", "lock", "unlock", "paper-hold", "paper-away", "back"]);
    ids.add("usb").add("usb-taken");
    const used = stageJson.sections.flatMap((s) =>
      s.beats.filter((b) => b.t === "fx").map((b) => (b as { id: string }).id),
    );
    expect(used.length).toBeGreaterThan(5);
    for (const id of used) expect(ids.has(id)).toBe(true);
  });
});

/** 3週目の security2「見つけたら、伝えて、知らせる」（docs/design/19_案件の構成.md §4）。 */
describe("security2: 全員に 来た メール", () => {
  const mails = inboxMails("inbox:security2");
  const pw = mails[0]!;
  it("受信箱は 全員に 来た メール 1通だけ。今の 受信箱は そのまま", () => {
    expect(mails.map((m) => m.id)).toEqual(["fake-pw"]);
    expect(inboxMails("inbox")).toBe(SECURITY_MAILS);
    expect(SECURITY_MAILS.some((m) => m.id === "fake-pw")).toBe(false);
  });
  it("見つける 所は 差出人の 1字・急がせる 文・リンクの 行き先の 3つ（見える 字と 行き先が ちがう）", () => {
    expect(kindsOf(pw)).toEqual(["from", "urgent", "link"]);
    expect(spotAt(pw, "from")?.kind).toBe("from");
    expect(spotAt(pw, "body-2")?.kind).toBe("urgent");
    expect(spotAt(pw, "link")?.kind).toBe("link");
    expect(pw.address.endsWith(".example")).toBe(true);
    expect(inboxDone({ "fake-pw": "fake" }, mails)).toBe(true);
    expect(inboxDone({}, mails)).toBe(false);
  });
  it("約束は 伝える・知らせる の 1文で 通る", () => {
    const field = SECURITY.security2!.promise.field;
    expect(judgePromise("怪しい メールを 見つけたら、全員に 知らせます。", field).status).not.toBe(
      "missing",
    );
    expect(judgePromise("がんばります。", field).status).toBe("missing");
  });
  it("画面の「！」: 全員に 来る → 知らせて 消える。前の 話を 見せて もどる", () => {
    let s = applySecurityFx(INITIAL_SECURITY, "mail-all");
    expect(s.alert).toBe("all");
    s = applySecurityFx(s, "safe");
    expect(s.alert).toBe("safe");
    s = applySecurityFx(s, "kako");
    expect(s.kako).toBe(true);
    expect(applySecurityFx(s, "ima").kako).toBe(false);
    expect(applySecurityFx(s, "reset")).toEqual(INITIAL_SECURITY);
  });
  it("台本の fx は 全部 わかる id", () => {
    const ids = new Set(["reset", "mail-all", "safe", "kako", "ima"]);
    const used = stage2Json.sections.flatMap((s) =>
      s.beats.filter((b) => b.t === "fx").map((b) => (b as { id: string }).id),
    );
    for (const id of used) expect(ids.has(id), id).toBe(true);
  });
});
