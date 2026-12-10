import { useEffect, useMemo, useState } from "react";
import { t } from "@/lib/t";
import { MAX_MEMBERS, type QuestMember } from "@/lib/quest/state";
import { RubyText } from "@/ui/RubyText";
import { loadQuestMembers } from "./members";
import { PlayerFace, WATERFALL_MAP } from "./quest-art";
import { QuestButton, QuestWindow } from "./quest-window";

/** えらぶ 順が そのまま 手番の 順に なる（1人目＝自分）。 */
type Slots = readonly (string | null)[];

/**
 * タイトルと「だれと 遊ぶか」の 画面（academy の quest-setup.tsx の 写し）。
 *
 * 10段の 滝の 絵の 上に ロゴと「だれと 遊ぶか」の 窓。1人目は 自分に 固定、2〜4人目は 名簿から えらぶ。
 * academy の 名簿は 同じ 学校・同じ 期の 学生（classmates）。ライブラリでは 作りつけの 仲間（`members.ts`）。
 * 1人でも 始められる（4人 そろえなくて よい）。
 */
export function QuestSetup({
  title,
  onStart,
  busy,
}: {
  title: string;
  onStart: (members: readonly QuestMember[]) => void;
  busy?: boolean;
}) {
  const [roster, setRoster] = useState<readonly QuestMember[]>([]);
  const [own, setOwn] = useState<QuestMember | null>(null);
  const [slots, setSlots] = useState<Slots>([null, null, null]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void loadQuestMembers().then((members) => {
      if (!alive) return;
      setOwn(members.own);
      setRoster(members.roster.filter((row) => row.id !== members.own.id));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const byId = useMemo(() => new Map(roster.map((row) => [row.id, row])), [roster]);

  const members = useMemo<QuestMember[]>(() => {
    if (!own) return [];
    const picked = slots
      .flatMap((id) => (id ? [byId.get(id)] : []))
      .flatMap((row) => (row ? [row] : []));
    return [own, ...picked];
  }, [own, slots, byId]);

  function choose(index: number, value: string) {
    setSlots((current) =>
      current.map((id, i) => (i === index ? (value === "" ? null : value) : id)),
    );
  }

  return (
    <div className="px-2 py-4">
      <section className="qx-title">
        <img className="qx-px" src={WATERFALL_MAP} alt="" />
        <div className="qx-over">
          <div>
            <h1 className="qx-logo">
              WATER FALL
              <br />
              <span>QUEST</span>
            </h1>
            <p className="qx-logo-sub">
              <RubyText text={t("library.quest.subtitle")} />
            </p>
          </div>

          <QuestWindow className="!px-3 !py-3">
            <h2 className="text-sm tracking-widest text-[#ffd84a]">
              <RubyText text={t("library.quest.who")} />
            </h2>
            <p className="qx-t mt-1 text-xs text-[#cfd5e6]">
              <RubyText text={t("library.quest.whoHint")} />
            </p>

            <ul className="qx-mlist">
              <li>
                <span className="qx-k qx-me">1</span>
                {own ? <PlayerFace player={own} size={30} /> : null}
                <span className="min-w-0 flex-1 truncate text-sm">
                  {own?.name ?? t("library.quest.you")}
                </span>
                <span className="text-[11px] text-[#8d96b4]">{t("library.quest.you")}</span>
              </li>
              {slots.map((value, index) => {
                const taken = new Set(slots.filter((id, i) => id && i !== index) as string[]);
                const picked = value ? byId.get(value) : undefined;
                return (
                  <li key={index}>
                    <span className="qx-k">{index + 2}</span>
                    {picked ? <PlayerFace player={picked} size={30} /> : null}
                    <label className="min-w-0 flex-1">
                      <select
                        aria-label={t("library.quest.nth", { n: index + 2 })}
                        data-quest="slot"
                        value={value ?? ""}
                        onChange={(event) => choose(index, event.target.value)}
                        disabled={loading || roster.length === 0}
                        className="qx-select"
                      >
                        <option value="">{t("library.quest.pick")}</option>
                        {roster
                          .filter((row) => !taken.has(row.id))
                          .map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  </li>
                );
              })}
            </ul>

            {!loading && roster.length === 0 ? (
              <p className="qx-t mt-3 text-xs leading-relaxed text-[#cfd5e6]">
                <RubyText text={t("library.quest.alone")} />
              </p>
            ) : null}

            <QuestButton
              tone="primary"
              data-quest="start"
              disabled={busy || members.length === 0 || members.length > MAX_MEMBERS}
              onClick={() => onStart(members)}
              className="mt-4"
            >
              <RubyText text={t("library.quest.start")} />
            </QuestButton>
            <p className="mt-2 text-center text-[10px] text-[#8d96b4]">{title}</p>
          </QuestWindow>
        </div>
      </section>
    </div>
  );
}
