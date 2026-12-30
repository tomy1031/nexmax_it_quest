import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import type { IdoPlan } from "@/content/schema";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { emptyIdoPlan, planFromFile, planToFile, storyOk, type IdoTab } from "@/lib/ido-plan";
import { createTeamSync } from "@/lib/team/sync";
import { ensureTeam } from "@/lib/team/store";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { PlanFrame, PlanSheet } from "@/ui/hud/IdoPlanPanel";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/** チームの 企画シートの 場所（授業の チーム課題。11 §4-6）。 */
const TEAM_PLACE = "phnom-penh";
/** チームの 保存（itquest_team_saves）の ステージの 名前。 */
const TEAM_STAGE = "ido-kikaku-team";
const WHERE = { stageId: "ido-team", sectionId: TEAM_PLACE };

interface TeamPlanState {
  plan: IdoPlan;
  savedAt: string;
}

/** 端末と DB の 両方に あれば、あとで 保存した ほう。 */
function preferLater(a: TeamPlanState | null, b: TeamPlanState | null): TeamPlanState | null {
  if (!a) return b;
  if (!b) return a;
  return b.savedAt > a.savedAt ? b : a;
}

const NOTE_KEY = {
  saved: "idoTeam.note.saved",
  loaded: "idoTeam.note.loaded",
  bad: "idoTeam.note.bad",
} as const;

/**
 * チームの 企画シート（プノンペンの IDO。docs/design/19_案件の構成.md §25-5）。ステージの 外から 開く（/ido-team）。
 * - スポットは 自分たちで 名前を 書いて 足す。事実の カードは 無い（先生が 授業で 確かめる）。
 * - 書く たびに 端末に 残す。「保存する」で チームの 保存（itquest_team_saves。全員が DB の 人で ログインして いる とき）にも 書く。
 * - 10人の チームは 1つの 組（4人まで）に 入らないので、ファイルに 書き出して、ほかの パソコンで 読みこむ 形でも 渡せる。
 */
export default function IdoTeamScreen() {
  const [, navigate] = useLocation();
  const members = useMemo(() => ensureTeam(), []);
  const sync = useMemo(
    () =>
      createTeamSync<TeamPlanState>(TEAM_STAGE, members, {
        prefer: preferLater,
      }),
    [members],
  );
  const [plan, setPlanState] = useState<IdoPlan | null>(null);
  const [tab, setTab] = useState<IdoTab>("story");
  const [okIds, setOkIds] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<"saved" | "loaded" | "bad" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const adopt = (p: IdoPlan) => {
    const next = { ...p, placeId: TEAM_PLACE };
    setPlanState(next);
    setOkIds(new Set(next.spots.filter((s) => storyOk(s.story)).map((s) => s.id)));
  };

  useEffect(() => {
    let alive = true;
    void sync.load(TEAM_PLACE).then((s) => {
      if (alive) adopt(s?.plan ?? emptyIdoPlan(TEAM_PLACE));
    });
    return () => {
      alive = false;
    };
  }, [sync]);

  // 変える たびに 端末に 残す（DB には 「保存する」の 時だけ）
  const setPlan = (fn: (p: IdoPlan) => IdoPlan) =>
    setPlanState((p) => {
      if (!p) return p;
      const next = fn(p);
      sync.save(TEAM_PLACE, { plan: next, savedAt: new Date().toISOString() }, false);
      setNote(null);
      return next;
    });

  const saveNow = () => {
    if (!plan) return;
    sync.save(TEAM_PLACE, { plan, savedAt: new Date().toISOString() }, true);
    playSfx("ok");
    setNote("saved");
    logInput({
      kind: "task",
      itemId: "ido:phnom-penh:save",
      label: t("idoTeam.save"),
      answer: plan.spots.map((s) => s.name).join(" / "),
      where: WHERE,
    });
  };

  const exportFile = () => {
    if (!plan) return;
    const blob = new Blob([planToFile(plan, new Date().toISOString())], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ido-${TEAM_PLACE}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File) => {
    const p = planFromFile(await file.text());
    if (!p) {
      setNote("bad");
      return;
    }
    adopt(p);
    sync.save(
      TEAM_PLACE,
      { plan: { ...p, placeId: TEAM_PLACE }, savedAt: new Date().toISOString() },
      false,
    );
    setNote("loaded");
  };

  return (
    <div
      className="bg-pastel-page flex h-full flex-col items-center gap-2 overflow-hidden p-2 sm:p-3"
      data-testid="ido-team-screen"
    >
      {plan ? (
        <PlanFrame
          inline
          title={t("idoTeam.title")}
          sub={t("idoTeam.place")}
          testid="ido-team"
          head={
            <label className="ml-auto flex items-center gap-2 text-base font-bold whitespace-nowrap">
              <RubyText text={t("idoTeam.teamName")} />
              <input
                type="text"
                lang="ja"
                value={plan.teamName}
                maxLength={20}
                onChange={(e) => {
                  const v = e.target.value;
                  setPlan((p) => ({ ...p, teamName: v }));
                }}
                className="input min-h-11 w-52! text-lg"
                data-testid="ido-team-name"
              />
            </label>
          }
          footer={
            <>
              <button
                type="button"
                className="btn btn-sub min-h-11 px-3.5 pt-2.5 pb-1.5 text-sm leading-snug"
                onClick={() => navigate("/stages")}
                data-testid="ido-team-back"
              >
                <BtnIcon name="back" />
                <RubyText text={t("idoTeam.back")} />
              </button>
              <p
                className="text-cocoa min-w-0 flex-1 text-base leading-relaxed font-bold"
                data-testid="ido-team-teacher"
              >
                <EmojiPic ch="🙋" className="text-xl" />{" "}
                <RubyText text={t("idoKikaku.teacherCheck")} />
              </p>
              {note && (
                <span
                  className={`tag px-4 text-base ${note === "bad" ? "tag-amber" : "tag-green"}`}
                  data-testid="ido-team-note"
                  data-note={note}
                >
                  <RubyText text={t(NOTE_KEY[note])} />
                </span>
              )}
              <button
                type="button"
                className="btn btn-sub min-h-11 px-3.5 pt-2.5 pb-1.5 text-sm leading-snug"
                onClick={() => fileRef.current?.click()}
                data-testid="ido-team-import"
              >
                <BtnIcon name="folder" />
                <RubyText text={t("idoTeam.import")} />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void importFile(f);
                }}
                data-testid="ido-team-file"
              />
              <button
                type="button"
                className="btn btn-sub min-h-11 px-3.5 pt-2.5 pb-1.5 text-sm leading-snug"
                onClick={exportFile}
                data-testid="ido-team-export"
              >
                <BtnIcon name="folder" />
                <RubyText text={t("idoTeam.export")} />
              </button>
              <button
                type="button"
                className="btn btn-sub min-h-11 px-3.5 pt-2.5 pb-1.5 text-sm leading-snug"
                onClick={() => navigate("/ido-happyo")}
                data-testid="ido-team-happyo"
              >
                <BtnIcon name="stage" />
                <RubyText text={t("teamHappyo.show")} />
              </button>
              <button
                type="button"
                className="btn btn-primary min-h-12 px-7 pt-2.5 pb-1.5 text-lg leading-snug"
                onClick={saveNow}
                data-testid="ido-team-save"
              >
                <BtnIcon name="save" />
                <RubyText text={t("idoTeam.save")} />
              </button>
            </>
          }
        >
          <PlanSheet
            plan={plan}
            setPlan={setPlan}
            team
            tab={tab}
            onTab={setTab}
            okIds={okIds}
            setOkIds={setOkIds}
            where={WHERE}
          />
        </PlanFrame>
      ) : (
        <p className="m-auto animate-pulse text-lg font-bold">{t("loading")}</p>
      )}
    </div>
  );
}
