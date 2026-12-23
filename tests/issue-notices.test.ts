import { beforeEach, describe, expect, it } from "vitest";
import { useIssueNotices } from "@/lib/issue-notices";

describe("イシューの コメントの 知らせ", () => {
  beforeEach(() => useIssueNotices.getState().clear());
  it("同じ 知らせは 1つだけ。見たら 消える", () => {
    const add = useIssueNotices.getState().add;
    add({ id: "b:12:comment", no: 12, who: "hendy" });
    add({ id: "b:12:comment", no: 12, who: "hendy" });
    add({ id: "b:12:estimate", no: 12, who: "hendy" });
    expect(useIssueNotices.getState().items).toHaveLength(2);
    useIssueNotices.getState().clear();
    expect(useIssueNotices.getState().items).toHaveLength(0);
  });
});
