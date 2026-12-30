import { CHOSA_SEEN_MIN, idoPassers } from "@/lib/ido";
import { IDO_SPOT_MAX, useIdoPlan } from "@/lib/ido-plan";
import { t } from "@/lib/t";
import {
  BLOCK_KEY,
  CHOSA_SPOTS,
  chosaActions,
  chosaSpot,
  GROUND,
  placedCounts,
  useChosa,
} from "@/stages/ido/chosa-store";
import { MAP_BOX, ROADS, SOLIDS, SPOTS, WATER } from "@/stages/ido/castle-layout";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { TipView } from "@/ui/hud/TipCard";

/**
 * 現地調査（ido-chosa）の 画面の 部品（docs/design/19_案件の構成.md §24-2）。台本が 待つ 間だけ 出す（3D を ふさがない）。
 * 歩く: スポットの 紹介の カード（「ここは 〜です。」）と 見た 数。選ぶ: 手もとの 地図と「この 5つに 決める」。
 * 置く: いま 置く スポット・通る 人の 数・置けない 理由・前と 次。同じ 数と 名前は 3D の 中にも 出す（必ず守るルール10）。
 */
export function IdoChosaHud() {
  const stageId = usePlay((s) => s.stageId);
  const line = usePlay((s) => s.line);
  const panel = usePlay((s) => s.panel);
  const phase = useChosa((s) => s.phase);
  const card = useChosa((s) => s.card);
  const review = useChosa((s) => s.review);
  if (stageId !== "ido-chosa" || !phase || line || panel) return null;
  return (
    <>
      {card && <SpotCard id={card} />}
      <div className="pointer-events-auto absolute right-3 bottom-4 flex w-[min(92vw,330px)] flex-col items-stretch gap-2">
        {/* 数を ならべて 見る ときは、同じ 数が 下に 出る ので 地図は しまう（画面に 入りきる ように） */}
        {phase !== "walk" && !review && <HandMap />}
        {phase === "walk" && <WalkBar />}
        {phase === "pick" && <PickBar />}
        {phase === "place" && (review ? <ReviewBar /> : <PlaceBar />)}
      </div>
    </>
  );
}

const BOX = "glass-light text-ink pop rounded-[var(--r-box)] px-4 pt-3 pb-3.5";

function SpotCard({ id }: { id: string }) {
  const spot = chosaSpot(id);
  const seen = useChosa((s) => s.seen.length);
  if (!spot) return null;
  return (
    <div
      className="veil pointer-events-auto absolute inset-0 z-[40] grid place-items-center p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <TipView
        key={spot.id}
        tip={{
          id: `chosa-${spot.id}`,
          title: spot.title,
          text: spot.text,
          more: spot.more,
          en: spot.en,
          image: "/img/nexmax/guide.webp",
        }}
        label={t("idoChosa.cardLabel")}
        testid="chosa-card"
        onClose={() => chosaActions.closeCard()}
        note={
          <p className="text-cocoa text-base font-extrabold" data-testid="chosa-seen-note">
            <RubyText text={t("idoChosa.seen", { n: seen, all: CHOSA_SPOTS.length })} />
          </p>
        }
      />
    </div>
  );
}

function WalkBar() {
  const seen = useChosa((s) => s.seen);
  return (
    <div className={BOX} data-testid="chosa-walk">
      <p className="text-lg font-extrabold">
        <RubyText text={t("idoChosa.seen", { n: seen.length, all: CHOSA_SPOTS.length })} />
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {CHOSA_SPOTS.map((s) => (
          <li
            key={s.id}
            className={`grid h-10 w-10 place-items-center rounded-full text-2xl leading-none ${seen.includes(s.id) ? "bg-[#cdeedb] outline-3 outline-[#23875f]" : "bg-[#efe5d0] opacity-60"}`}
            data-testid={`chosa-seen-${s.id}`}
            data-seen={seen.includes(s.id) ? "1" : "0"}
          >
            <EmojiText text={s.icon} />
          </li>
        ))}
      </ul>
      {seen.length >= CHOSA_SEEN_MIN && (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-cocoa text-base font-bold">
            <RubyText text={t("idoChosa.walkMore")} />
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => chosaActions.leaveWalk()}
            data-testid="chosa-walk-go"
          >
            <RubyText text={t("idoChosa.walkGo")} />
            <BtnIcon name="next" end />
          </button>
        </div>
      )}
    </div>
  );
}

function PickBar() {
  const picked = useChosa((s) => s.picked);
  const warn = useChosa((s) => s.pickWarn);
  const full = picked.length === IDO_SPOT_MAX;
  return (
    <div className={`${BOX} flex flex-col gap-2`} data-testid="chosa-pick">
      <p className="text-lg font-extrabold" data-testid="chosa-pick-count">
        <RubyText text={t("idoChosa.pickCount", { n: picked.length, all: IDO_SPOT_MAX })} />
      </p>
      <p className="text-cocoa text-base font-bold">
        <RubyText text={t("idoChosa.pickHelp")} />
      </p>
      {warn && (
        <p className="say-ng text-base" data-testid="chosa-pick-warn">
          <RubyText text={t("idoChosa.pickWarn")} />
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={!full}
        onClick={() => chosaActions.decidePick()}
        data-testid="chosa-pick-go"
        data-hint-target="chosa-pick-go"
      >
        <BtnIcon name="good" />
        <RubyText text={t("idoChosa.pickGo")} />
      </button>
    </div>
  );
}

function PlaceBar() {
  const plan = useIdoPlan((s) => s.plan);
  const cur = useChosa((s) => s.cur);
  const warn = useChosa((s) => s.warn);
  const reviewed = useChosa((s) => s.reviewed);
  const spot = plan.spots[cur];
  if (!spot) return null;
  const n = spot.qr ? idoPassers(GROUND, spot.qr.x, spot.qr.z) : null;
  const all = plan.spots.length;
  const allPlaced = plan.spots.every((s) => s.qr);
  const last = cur >= all - 1;
  return (
    <div className={`${BOX} flex flex-col gap-2`} data-testid="chosa-place" data-spot={spot.id}>
      <p className="flex items-center gap-2 text-lg font-extrabold">
        <span className="tag tag-coral">{t("idoChosa.placeStep", { n: cur + 1, all })}</span>
        <RubyText text={spot.name} />
      </p>
      <p className="text-cocoa text-base font-bold">
        <RubyText text={t(spot.qr ? "idoChosa.placeAgain" : "idoChosa.placeHelp")} />
      </p>
      {n !== null && (
        <div
          className="rounded-[1.1rem] bg-[#d6eef0] px-4 pt-2.5 pb-1.5"
          data-testid="chosa-passers"
          data-n={n}
        >
          <p className="text-xl font-extrabold text-[#1a6b76]">
            <RubyText text={t("idoChosa.passers", { n })} />
          </p>
          <p className="text-cocoa text-sm font-bold">
            <RubyText text={t("idoChosa.passersNote")} />
          </p>
        </div>
      )}
      {/* 1つ目を 置いて 数が 出た あとに 言う（置く 前の 説明を 短く する。点検 A157） */}
      {n !== null && cur === 0 && !warn && !reviewed && (
        <p className="text-base font-extrabold text-[#157a4e]" data-testid="chosa-think">
          <RubyText text={t("idoChosa.placeThink")} />
        </p>
      )}
      {warn && (
        <p className="say-ng text-base" data-testid="chosa-block" data-block={warn}>
          {warn !== "far" && (
            <span className="tag tag-coral mr-2">
              <RubyText text={t("idoChosa.blockLabel")} />
            </span>
          )}
          <RubyText text={t(BLOCK_KEY[warn])} />
        </p>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn btn-sub min-h-10 px-3 text-base"
          disabled={cur === 0}
          onClick={() => chosaActions.prev()}
          data-testid="chosa-prev"
        >
          <BtnIcon name="back" />
          <RubyText text={t("idoChosa.prev")} />
        </button>
        {!last && !reviewed && (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-10 px-4 text-base"
            disabled={!spot.qr}
            onClick={() => chosaActions.next()}
            data-testid="chosa-next"
            data-hint-target="chosa-next"
          >
            <RubyText text={t("idoChosa.next")} />
            <BtnIcon name="next" end />
          </button>
        )}
        {(last || reviewed) && (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-10 px-4 text-base"
            disabled={!allPlaced}
            onClick={() => chosaActions.openReview()}
            data-testid="chosa-review-open"
            data-hint-target="chosa-review-open"
          >
            <BtnIcon name="eyes" />
            <RubyText text={t("idoChosa.finish")} />
          </button>
        )}
      </div>
    </div>
  );
}

/** 5つの 数を ならべて 見る。正解は 決めない（多く する ことを すすめるだけ）。置き直しても、このまま 決めても よい。 */
function ReviewBar() {
  const plan = useIdoPlan((s) => s.plan);
  const rows = placedCounts(plan);
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className={`${BOX} flex flex-col gap-2`} data-testid="chosa-review">
      <p className="text-lg font-extrabold">
        <RubyText text={t("idoChosa.reviewTitle")} />
      </p>
      <p className="text-base font-extrabold text-[#157a4e]">
        <RubyText text={t("idoChosa.reviewAsk")} />
      </p>
      <ol className="flex flex-col gap-1.5">
        {rows.map((r, i) => (
          <li
            key={r.id}
            className="flex items-center gap-2 text-sm font-bold"
            data-testid={`chosa-review-${r.id}`}
            data-n={r.n}
          >
            <div className="min-w-0 flex-1">
              <p className="flex items-end justify-between gap-2">
                <RubyText text={r.name} />
                <span className="text-base font-extrabold whitespace-nowrap text-[#1a6b76]">
                  <RubyText text={t("idoChosa.reviewN", { n: r.n })} />
                </span>
              </p>
              <span className="block h-3 rounded-full bg-[#efe5d0]">
                <span
                  className="block h-3 rounded-full bg-[#3a9ba8]"
                  style={{ width: `${(r.n / max) * 100}%` }}
                />
              </span>
            </div>
            <button
              type="button"
              className="btn btn-sub min-h-9 px-2 text-sm"
              onClick={() => chosaActions.redo(i)}
              data-testid={`chosa-redo-${r.id}`}
            >
              <BtnIcon name="again" />
              <RubyText text={t("idoChosa.reviewAgain")} />
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => chosaActions.finish()}
        data-testid="chosa-finish"
        data-hint-target="chosa-finish"
      >
        <BtnIcon name="good" />
        <RubyText text={t("idoChosa.reviewDone")} />
      </button>
    </div>
  );
}

/** 手もとの 地図（上から 見た 図。選んだ 番号と 置いた 立て札）。 */
function HandMap() {
  const phase = useChosa((s) => s.phase);
  const picked = useChosa((s) => s.picked);
  const cur = useChosa((s) => s.cur);
  const plan = useIdoPlan((s) => s.plan);
  const W = 150;
  const k = W / (MAP_BOX.maxX - MAP_BOX.minX);
  const H = (MAP_BOX.maxZ - MAP_BOX.minZ) * k;
  const px = (x: number) => (x - MAP_BOX.minX) * k;
  const pz = (z: number) => (z - MAP_BOX.minZ) * k;
  const chosen = phase === "pick" ? picked : plan.spots.map((s) => s.id);
  const current = phase === "place" ? plan.spots[cur]?.id : undefined;
  return (
    <div className={`${BOX} flex items-start gap-2`} data-testid="chosa-map">
      <svg
        width={W * 0.85}
        height={H * 0.85}
        viewBox={`0 0 ${W} ${H}`}
        className="shrink-0 rounded-[1.1rem] bg-[#d7ecc2]"
        role="img"
        aria-label={t("idoChosa.mapTitle")}
      >
        {/* 天守閣の まわり・砂利 */}
        <rect x={px(-12)} y={pz(-20.3)} width={24 * k} height={15.4 * k} fill="#ebe2cf" />
        {WATER.map((r, i) => (
          <rect
            key={`w${i}`}
            x={px(r.minX)}
            y={pz(r.minZ)}
            width={(r.maxX - r.minX) * k}
            height={(r.maxZ - r.minZ) * k}
            fill="#6fb2cf"
          />
        ))}
        {SOLIDS.map((r, i) => (
          <rect
            key={`s${i}`}
            x={px(r.minX)}
            y={pz(r.minZ)}
            width={(r.maxX - r.minX) * k}
            height={(r.maxZ - r.minZ) * k}
            fill="#a9a194"
          />
        ))}
        {ROADS.map((r) => (
          <line
            key={r.id}
            x1={px(r.from[0])}
            y1={pz(r.from[1])}
            x2={px(r.to[0])}
            y2={pz(r.to[1])}
            stroke="#8a7258"
            strokeOpacity={0.35 + r.flow / 240}
            strokeWidth={Math.max(1.5, r.flow / 22)}
            strokeLinecap="round"
          />
        ))}
        {SPOTS.map((sp) => {
          const no = chosen.indexOf(sp.id);
          const c = sp.zone.at;
          return (
            <g key={sp.id} data-testid={`chosa-map-${sp.id}`} data-no={no + 1}>
              {current === sp.id && (
                <circle
                  cx={px(c[0])}
                  cy={pz(c[1])}
                  r={sp.zone.r * k}
                  fill="#7ff6ff"
                  fillOpacity={0.5}
                  stroke="#2fb6d6"
                  strokeWidth={1.5}
                />
              )}
              <circle
                cx={px(c[0])}
                cy={pz(c[1])}
                r={no >= 0 ? 7 : 4}
                fill={no >= 0 ? "#a8432c" : "#6e5648"}
              />
              {no >= 0 && (
                <text
                  x={px(c[0])}
                  y={pz(c[1]) + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="900"
                  fill="#ffffff"
                >
                  {no + 1}
                </text>
              )}
            </g>
          );
        })}
        {plan.spots
          .filter((s) => s.qr && phase === "place")
          .map((s) => (
            <rect
              key={`q${s.id}`}
              x={px(s.qr!.x) - 3}
              y={pz(s.qr!.z) - 3}
              width={6}
              height={6}
              fill="#1f4f7a"
              stroke="#ffffff"
              strokeWidth={1}
            />
          ))}
      </svg>
      <div className="min-w-0 flex-1">
        <p className="text-base font-extrabold">
          <RubyText text={t("idoChosa.mapTitle")} />
        </p>
        <ol className="mt-1 flex flex-col gap-0.5 text-sm font-bold">
          {chosen.map((id, i) => {
            const s = plan.spots.find((p) => p.id === id);
            const n = phase === "place" && s?.qr ? idoPassers(GROUND, s.qr.x, s.qr.z) : null;
            return (
              <li key={id} className={current === id ? "text-[#a8432c]" : ""}>
                {i + 1}. <RubyText text={chosaSpot(id)?.name ?? id} />
                {n !== null && <span className="ml-1 text-[#1a6b76]">（{n}）</span>}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
