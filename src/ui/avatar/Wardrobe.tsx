import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { avatarVoiceGender } from "@/lib/speaker-voices";
import { faceShapeOf, type AvatarConfig, type FaceShape, type TopPattern } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { bottomOf } from "@/three/avatar-parts";
import {
  START,
  groupsOf,
  labelOf,
  type PartId,
  type PartKind,
  type PartsFor,
} from "@/three/avatar/catalog";
import { casualStyleOf } from "@/three/avatar/wear";
import { EYE_DESIGNS, EYE_GROUPS, eyeDesignOf, type EyeGroup } from "@/three/eye-designs";
import type { AvatarLook } from "@/three/face-parts";
import {
  FRONT_BAGS,
  HAIRS,
  SHOW_BACK,
  SKINS,
  choicesOf,
  pickOutfit,
  pickPart,
  slotsOf,
  type ColorKey,
  type Owned,
} from "@/ui/avatar/choose";
import { FacePic, type FaceIcon } from "@/ui/avatar/icons";
import type { Show } from "@/ui/avatar/mirror";
import {
  Block,
  ColorBar,
  PartCard,
  PartGrid,
  PillTabs,
  ToneGrid,
  type Pic,
} from "@/ui/avatar/parts";
import type { Zoom } from "@/ui/avatar/face-zoom";
import { DYE, PICTURE, partPicture, type PictureKind } from "@/ui/avatar/pictures";
import { wornId, type Tab } from "@/ui/avatar/tabs";
import { useStable } from "@/ui/avatar/wardrobe";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

/** 服だな の 中身: 分け（短い・長い など）→ カード → 色。部品の 一覧は catalog.ts から 読む。 */

const BASE = import.meta.env.BASE_URL;

/** 顔の 形。outline は カードの 顔を 切りぬく 線（48x46）。 */
const FACE_SHAPES: { id: FaceShape; label: UiKey; detail: UiKey; outline: string }[] = [
  {
    id: "classic",
    label: "avatar.faceShape.classic",
    detail: "avatar.faceShape.classicNote",
    outline: "M24 4C13 4 5 11 4 23c-1 12 9 18 20 18s21-6 20-18C43 11 35 4 24 4Z",
  },
  {
    id: "oval",
    label: "avatar.faceShape.oval",
    detail: "avatar.faceShape.ovalNote",
    outline: "M24 3C14 3 8 11 8 23c0 12 7 20 16 20s16-8 16-20C40 11 34 3 24 3Z",
  },
  {
    id: "softTaper",
    label: "avatar.faceShape.softTaper",
    detail: "avatar.faceShape.softTaperNote",
    outline: "M24 4C13 4 5 11 5 21c0 9 7 15 14 20 3 2 7 2 10 0 7-5 14-11 14-20C43 11 35 4 24 4Z",
  },
];

const outlineOf = (id: FaceShape) => FACE_SHAPES.find((f) => f.id === id)!.outline;

const OUTFITS = [
  ["casual", "avatar.casual"],
  ["suit", "avatar.suit"],
  ["kigurumi", "avatar.kigurumi"],
  ["pajama", "avatar.pajama"],
  ["aloha", "avatar.aloha"],
  ["santa", "avatar.santa"],
] as const satisfies readonly (readonly [AvatarConfig["outfit"], UiKey])[];

const FIGURES = [
  { id: "m", label: "avatar.figureM", figure: "m", bottom: "pants" },
  { id: "f", label: "avatar.figureF", figure: "f", bottom: "skirt" },
  { id: "fp", label: "avatar.figureFP", figure: "f", bottom: "pants" },
] as const satisfies readonly {
  /** カードの 絵（public/img/avatar/figure-<id>.webp）。 */
  id: string;
  label: UiKey;
  figure: AvatarConfig["figure"];
  bottom: "pants" | "skirt";
}[];

const DYED: Partial<Record<PartKind, string>> = {
  hairStyle: DYE.hair,
  hairTip: DYE.hair,
  suitStyle: DYE.suit,
  suitNeck: DYE.suit,
  topMark: DYE.coat,
};
const OUTFIT_DYE: Partial<Record<AvatarConfig["outfit"], string>> = {
  suit: DYE.suit,
  pajama: DYE.pajama,
};
/** 顔に 描く 部品（カードも 今の 自分の 顔で 描く）と、寄る 所。 */
const ON_FACE: Partial<Record<PartKind, Zoom>> = {
  eyebrow: "brow",
  nose: "nose",
  mouth: "mouth",
  cheek: "cheek",
  faceMark: "cheek",
  beard: "face",
};
/** ほおでは ない 所に 付く しるし。 */
const MARK_ZOOM: Partial<Record<string, Zoom>> = {
  mole: "lip",
  onigiri: "lip",
  tearMole: "tear",
  noseBandaid: "bridge",
};

/** 小さい 種類の 絵。身に つけて いる 物を 見せ、なければ 見本。 */
const SAMPLE: Partial<Record<PartKind, string>> = {
  topMark: "heart",
  hat: "cap",
  glassesStyle: "round",
  accessory: "flower",
  neckwear: "krama",
  bagStyle: "backpack",
  socks: "line",
  hairTip: "tips",
};
export function TabPic({ tab, look }: { tab: Tab; look: AvatarConfig }) {
  const img = (name: string) => (
    <img src={`${BASE}img/avatar/${name}.webp`} alt="" draggable={false} />
  );
  if (tab.id === "outfit") return img(`outfit-${look.outfit}`);
  if (tab.id === "figure")
    return img(`figure-${look.figure === "m" ? "m" : bottomOf(look) === "skirt" ? "f" : "fp"}`);
  const kind = tab.kind;
  if (kind && kind in PICTURE) {
    const id = wornId(kind, look);
    return img(partPicture(kind as PictureKind, id === "none" ? (SAMPLE[kind] ?? id) : id));
  }
  return <FacePic id={tab.id as FaceIcon} />;
}

export type SetLook = (
  patch: Partial<AvatarLook>,
  opts?: { quiet?: boolean; mine?: ColorKey; show?: Show; back?: boolean },
) => void;

export function Wardrobe({
  tab,
  look,
  own,
  who,
  set,
}: {
  tab: Tab;
  look: AvatarLook;
  /** はじめに 選んだ 男性・女性・どちらも。 */
  who?: PartsFor;
  own: Owned;
  set: SetLook;
}) {
  const [group, setGroup] = useState("all");
  const box = useRef<HTMLDivElement>(null);
  // 開いた 時は、いま 着て いる 物が 見える 所まで 流して おく
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = el.querySelector<HTMLElement>('.av-card[aria-pressed="true"]');
    const top = on ? on.getBoundingClientRect().top - el.getBoundingClientRect().top : 0;
    el.scrollTop =
      on && top + on.offsetHeight > el.clientHeight - 16
        ? top - (el.clientHeight - on.offsetHeight) / 2
        : 0;
  }, [group]);

  const { kind, id } = tab;
  /** 顔の カードの 絵（顔の 見た目が 変わった 時だけ 描き直す）。 */
  const face = (patch: Partial<AvatarConfig>) =>
    JSON.stringify({
      skin: look.skin,
      hair: look.hair,
      figure: look.figure,
      eyes: look.eyes,
      eyeColor: look.eyeColor,
      eyeMotif: look.eyeMotif,
      eyebrow: look.eyebrow,
      nose: look.nose,
      mouth: look.mouth,
      cheek: look.cheek,
      blush: look.blush,
      faceMark: look.faceMark,
      beard: look.beard,
      ...patch,
    });
  const pickColor = (key: ColorKey, c: string, dragging: boolean) =>
    set({ [key]: c }, { quiet: dragging, mine: key });

  // ── カード ──
  const partPic = (k: PartKind, x: string): Pic => {
    const zoom = ON_FACE[k];
    if (zoom) {
      const only = k === "cheek" ? { faceMark: "none" as const } : {};
      return {
        face: face({ ...only, [k]: x }),
        zoom: (k === "faceMark" && MARK_ZOOM[x]) || zoom,
        // ひげは、あごの 線まで 見せる
        outline: k === "beard" ? outlineOf(faceShapeOf(look.faceShape)) : undefined,
      };
    }
    if (k === "topPattern")
      return {
        cloth: JSON.stringify([
          x as TopPattern,
          look.coat,
          look.coat2 ?? START.casualStyle?.[casualStyleOf(look)]?.[1] ?? "#fff8ea",
        ]),
      };
    // 上着は、いま 着て いる 物と、自分で 色を 選んだ 後だけ 自分の 色で 見せる（ほかは、着た 時に なる 色の まま）
    const mineNow = own.mine.has("coat") || x === casualStyleOf(look);
    const dye = k === "casualStyle" ? (mineNow ? DYE.coat : undefined) : DYED[k];
    return { img: partPicture(k as PictureKind, x), dye };
  };
  const partCards = <K extends PartKind>(k: K) => {
    const ids = choicesOf(k, look, group === "all" ? undefined : group, who);
    return (
      <PartGrid
        key={group}
        items={ids.map((x) => [x, labelOf(k, x)] as const)}
        value={wornId(k, look)}
        pick={(x: PartId<K>) =>
          set(pickPart(k, x, look, own), {
            back: k === "bagStyle" && !FRONT_BAGS.includes(x),
            show: k === "casualStyle" && SHOW_BACK.includes(x) ? "peek" : undefined,
          })
        }
        testid={tab.testid}
        pic={(x) => partPic(k, x)}
        size={ids.length <= 3 ? "big" : "normal"}
      />
    );
  };

  const figures = FIGURES.filter(
    (f) => !who || who === "any" || f.figure === who || f.figure === look.figure,
  );
  const mine = eyeDesignOf(look);
  const pickEyes = useStable((x: string) => {
    const e = x === mine.id ? mine : EYE_DESIGNS.find((v) => v.id === x);
    if (e) set({ eyes: e.eyes, eyeMotif: e.motif });
  });
  const special: Partial<Record<Tab["id"], () => ReactNode>> = {
    faceShape: () => (
      <PartGrid
        size="big"
        items={FACE_SHAPES.map((f) => [f.id, f.label] as const)}
        value={faceShapeOf(look.faceShape)}
        pick={(x) => x !== faceShapeOf(look.faceShape) && set({ faceShape: x })}
        testid={tab.testid}
        note={(x) => FACE_SHAPES.find((f) => f.id === x)!.detail}
        pic={(x) => ({
          face: face({}),
          outline: outlineOf(x),
        })}
      />
    ),
    skin: () => (
      <ToneGrid
        colors={SKINS}
        value={look.skin}
        pick={(c) => set({ skin: c })}
        title="avatar.skin"
        pic={(c) => ({ face: face({ skin: c }), zoom: "face" })}
      />
    ),
    hair: () => (
      <ToneGrid
        small
        colors={HAIRS}
        value={look.hair}
        pick={(c) => set({ hair: c })}
        title="avatar.hair"
        pic={(c) => ({
          img: partPicture("hairStyle", wornId("hairStyle", look)),
          dye: DYE.hair,
          dyeOf: c,
        })}
        custom={(c) => set({ hair: c }, { quiet: true })}
        testid="avatar-hair-custom"
      />
    ),
    eyes: () => {
      // 前の 版で 選んだ 目（今は 並べて いない 目）は、その 人にだけ 先頭に 出す
      const list = EYE_DESIGNS.filter((e) =>
        group === "all" ? e.group !== null || e.id === mine.id : e.group === (group as EyeGroup),
      ).sort((a, b) => Number(a.group !== null) - Number(b.group !== null));
      return (
        <div key={group} className="av-grid">
          {list.map((e) => (
            <PartCard
              key={e.id}
              id={e.id}
              on={mine.id === e.id}
              label={e.label}
              pick={pickEyes}
              testid={`${tab.testid}-${e.id}`}
              eyes={JSON.stringify({
                skin: look.skin,
                eyes: e.eyes,
                eyeColor: look.eyeColor,
                eyeMotif: e.motif,
              })}
            />
          ))}
        </div>
      );
    },
    outfit: () => (
      <PartGrid
        size="big"
        items={OUTFITS}
        value={look.outfit}
        pick={(o) => set(pickOutfit(o, look, own), { show: o === "kigurumi" ? "peek" : "turn" })}
        testid={tab.testid}
        pic={(o) => ({ img: `outfit-${o}`, dye: OUTFIT_DYE[o] })}
      />
    ),
    figure: () => (
      <>
        {/* 男性を 選んだ 人は、体の 形が 1つだけ なので カードを 出さない */}
        {figures.length > 1 && (
          <PartGrid
            size="big"
            items={figures.map((f) => [f.id, f.label] as const)}
            value={FIGURES.find((f) => f.figure === look.figure && f.bottom === bottomOf(look))!.id}
            pick={(x) => {
              const f = FIGURES.find((v) => v.id === x)!;
              set({ figure: f.figure, bottom: f.bottom });
            }}
            testid={tab.testid}
            pic={(x) => ({ img: `figure-${x}` })}
          />
        )}
        <Block title="avatar.height">
          <div className="av-height">
            <input
              type="range"
              min={150}
              max={190}
              step={1}
              value={look.height}
              onChange={(e) => set({ height: Number(e.target.value) }, { quiet: true })}
              aria-label={t("avatar.height")}
              data-testid="avatar-height"
            />
            <b>{look.height} cm</b>
          </div>
        </Block>
        <Block title="settings.voiceGender">
          <div className="av-drops">
            {(["m", "f"] as const).map((vg) => (
              <button
                key={vg}
                type="button"
                className="av-pill"
                aria-pressed={avatarVoiceGender(look) === vg}
                onClick={() => set({ voiceGender: vg })}
                data-testid={`avatar-voice-${vg}`}
              >
                <RubyText text={t(vg === "m" ? "settings.voiceMale" : "settings.voiceFemale")} />
              </button>
            ))}
            <SpeakButton
              text={t("settings.voiceSample")}
              who="me"
              voiceGender={avatarVoiceGender(look)}
              label={t("settings.voiceTest")}
              testid="avatar-voice-test"
            />
          </div>
        </Block>
      </>
    ),
  };

  const groups: { id: string; label: UiKey }[] =
    id === "eyes"
      ? [...EYE_GROUPS]
      : kind
        ? groupsOf(kind).filter((g) => choicesOf(kind, look, g.id, who).some((x) => x !== "none"))
        : [];
  const slots = slotsOf(id === "eyes" || id === "outfit" ? id : (kind ?? "nose"), look);
  const hint = hintOf(tab, look);
  return (
    <>
      <div ref={box} className="av-scroll pretty-scroll">
        {/* 分け: PC では 上に 残り、スマホでは カードと いっしょに 流れる */}
        {groups.length > 1 && (
          <PillTabs
            small
            items={[{ id: "all", label: "avatar.hairGroup.all" as UiKey }, ...groups]}
            value={group}
            pick={setGroup}
            testid="avatar-group"
            label={t(tab.label)}
          />
        )}
        {hint && (
          <p className="av-hint">
            <RubyText text={t(hint)} />
          </p>
        )}
        {special[id]?.() ?? (kind && partCards(kind))}
      </div>
      {slots.length > 0 && (
        <ColorBar
          key={slots.map((s) => s.key).join()}
          slots={slots}
          value={(k) => look[k]}
          pick={pickColor}
          plain={
            id === "eyes"
              ? { label: "avatar.eyeColorDefault", pick: () => set({ eyeColor: undefined }) }
              : undefined
          }
        />
      )}
    </>
  );
}

/** 選べない 物・見え方が ちがう 物が ある ときの、短い 1文。 */
function hintOf(tab: Tab, look: AvatarConfig): UiKey | undefined {
  const kig = look.outfit === "kigurumi";
  if (tab.id === "faceShape") return kig ? "avatar.faceShape.hood" : "avatar.faceShape.guide";
  if (tab.cat === "hair" && kig) return "avatar.hairPreview";
  if (tab.cat === "items" && kig) return "avatar.itemsHood";
  if (tab.id === "outfit" && look.outfit === "santa") return "avatar.santaNote";
  return undefined;
}
