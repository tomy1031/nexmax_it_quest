import { expect, it } from "vitest";
import nomikai from "@content/stages/nomikai.json";
import talks from "@content/talks.json";
import { stageFile, talksFile } from "@/content/schema";
import { t } from "@/lib/t";
import { repeatOk } from "@/lib/voice-check";

it("accepts a non-alcoholic order without claiming the drink is oolong tea", () => {
  const talk = talksFile.parse(talks).talks.find(({ id }) => id === "nomikai-drink")!;
  const turn = talk.steps[0]!;
  if (turn.kind !== "answer") throw new Error("expected an order question");
  for (const line of ["水をお願いします。", "ジュースをください。", "ウーロン茶をください。"]) {
    expect(repeatOk(line, turn.check!, turn.need!)).toBe(true);
  }
  expect(talk.closing).toBe("はい。かしこまりました。");
});

it("keeps every reply to the invitation valid and introduces the following rehearsal", () => {
  const section = stageFile.parse(nomikai).sections.find(({ id }) => id === "s04-leave")!;
  const invite = section.beats.findIndex(
    (beat) => beat.t === "choice" && beat.prompt?.includes("二次会"),
  );
  const rehearse = section.beats.findIndex(
    (beat) => beat.t === "panel" && beat.mode === "nomikai-kotowaru",
  );
  expect(invite).toBeGreaterThanOrEqual(0);
  expect(rehearse).toBeGreaterThan(invite);
  const choice = section.beats[invite];
  const line = section.beats[rehearse - 1];
  if (choice?.t !== "choice" || line?.t !== "say")
    throw new Error("missing invitation or instruction");
  expect(choice.options).toHaveLength(3);
  expect(choice.options.every(({ correct }) => correct)).toBe(true);
  expect(line.text).toBe("ここからは、行かない ときの 練習です。");
});

it("shows that the PIN is invented for practice and submits only a completion message", () => {
  expect(t("pin.help")).toContain("本物の 暗証番号は 入れないで ください");
  expect(t("pin.go")).toBe("「できました」と 伝える");
});
