import type { ReactNode } from "react";
import type { MiseruPage, MiseruSection } from "@/content/schema";
import { BASE_URL } from "@/lib/env";
import { colorOf, MISERU, storiesOn, zairyoById } from "@/lib/miseru";
import { MiseruSectionView } from "@/ui/miseru/MiseruPage";
import { usePageImages } from "@/ui/miseru/use-page-images";
import { RubyText } from "@/ui/RubyText";

const P = MISERU.page;
const img = (name: string) => `${BASE_URL}img/youken/${name}.webp`;

/** PCの 幅の 採用ページ（会議室の スクリーンと 同じ 絵を、上から 順に ならべる）。「応募する」は 押せる。 */
export function SaiyoPc({
  page,
  only,
  onObo,
}: {
  page: MiseruPage;
  /** 出す 所（無ければ 全部）。 */
  only?: readonly MiseruSection[];
  onObo?: () => void;
}) {
  const images = usePageImages();
  return (
    <div className="flex flex-col bg-white">
      {page.order
        .filter((s) => !only || only.includes(s))
        .map((s) => (
          <div key={s} className="relative">
            <MiseruSectionView page={page} section={s} images={images} />
            {s === "apply" && onObo && (
              <button
                type="button"
                onClick={onObo}
                className="absolute bottom-[2%] left-[3%] flex min-h-11 w-[46%] items-center justify-center rounded-full border-4 border-[#ffd45a] pt-2 text-base font-extrabold text-white sm:text-2xl [&_rt]:text-white"
                style={{ background: colorOf(page.color).main }}
                data-testid="kokai-obo"
              >
                <RubyText text={P.send} />
              </button>
            )}
          </div>
        ))}
    </div>
  );
}

/** スマホの 幅の 採用ページ（同じ 中身を、たてに ならべなおす）。 */
export function SaiyoSp({ page, onObo }: { page: MiseruPage; onObo?: () => void }) {
  const c = colorOf(page.color);
  const story = storiesOn(page)
    .filter((id, _i, all) => id !== "heart" || all.length === 1)
    .map((id) => zairyoById(id)!.page);
  const big = (s: MiseruSection) => (page.big.includes(s) ? "text-lg" : "text-base");
  const photo = (name: string, alt = "") => (
    <img src={img(name)} alt={alt} className="h-32 w-full rounded-xl object-cover" />
  );
  const storyBox = (
    <p
      className={`rounded-xl px-3 pt-2 pb-1 leading-[1.9] font-bold ${page.storySize === "big" ? "text-base text-white [&_rt]:text-white" : "bg-white text-sm"}`}
      style={page.storySize === "big" ? { background: c.main } : undefined}
    >
      <RubyText text={story.join(" ")} />
    </p>
  );
  const body: Record<MiseruSection, ReactNode> = {
    top: null,
    jobs: (
      <>
        {(
          [
            ["job1", P.job1Head, "matcha_culture"],
            ["job2", P.job2Head, "macha_cafe"],
          ] as const
        ).map(([id, head, pic]) => (
          <div
            key={id}
            className="flex flex-col gap-1 rounded-xl border-2 bg-white p-2"
            style={{ borderColor: c.main }}
          >
            {page.deco.includes("jobs") && photo(pic)}
            <p className="text-lg leading-[1.8] font-extrabold">
              <RubyText text={head} />
            </p>
            <p className={`${big("jobs")} leading-[1.9] font-bold`}>
              <RubyText text={page.given.includes(id) ? zairyoById(id)!.page : P.aki} />
            </p>
          </div>
        ))}
      </>
    ),
    cond: (
      <>
        {(["pay", "cond", "start"] as const).map((id) => (
          <div key={id} className="overflow-hidden rounded-xl bg-white">
            <p
              className="px-3 pt-2 pb-0.5 text-base leading-tight font-extrabold text-white [&_rt]:text-white"
              style={{ background: c.main }}
            >
              <RubyText text={P.rows[id]} />
            </p>
            <p className={`px-3 pt-1.5 pb-1 ${big("cond")} leading-[1.9] font-bold`}>
              <RubyText text={page.given.includes(id) ? zairyoById(id)!.page : P.aki} />
            </p>
          </div>
        ))}
      </>
    ),
    look: (
      <>
        {photo(page.photoAt === "look" ? "macha_latte" : "shop_image")}
        {photo("sado")}
      </>
    ),
    apply: (
      <>
        {page.given.includes("apply") &&
          (page.deco.includes("apply") ? (
            [P.deco.step1, P.deco.step2].map((s, i) => (
              <p key={s} className="rounded-xl bg-white px-3 pt-2 pb-1 text-base font-bold">
                {i + 1}. <RubyText text={s} />
              </p>
            ))
          ) : (
            <p className="rounded-xl bg-white px-3 pt-2 pb-1 text-base leading-[1.9] font-bold">
              <RubyText text={zairyoById("apply")!.page} />
            </p>
          ))}
        {page.send.map((s) => (
          <p
            key={s.text}
            className="self-start rounded-full px-3 pt-2 pb-1 text-base leading-tight font-bold text-white [&_rt]:text-white"
            style={{ background: c.main }}
          >
            <RubyText text={s.id ? s.text : P.sendFrom.replace("%text%", s.text)} />
          </p>
        ))}
        {P.form.map((f) => (
          <p
            key={f}
            className="rounded-lg border-2 border-[#cfcac0] bg-white px-3 pt-2 pb-1 text-base leading-tight font-bold text-[#5f5a52]"
          >
            <RubyText text={f} />
          </p>
        ))}
        <button
          type="button"
          disabled={!onObo}
          onClick={onObo}
          className="min-h-12 rounded-full border-4 border-[#ffd45a] pt-2.5 pb-1 text-lg leading-tight font-extrabold text-white [&_rt]:text-white"
          style={{ background: c.main }}
          data-testid="kokai-obo"
        >
          <RubyText text={P.send} />
        </button>
      </>
    ),
  };
  const topStory = page.storyAt === "top" ? story : [];
  return (
    <div className="flex flex-col" style={{ background: c.soft, color: c.ink }}>
      {page.order.map((s) =>
        s === "top" ? (
          <div
            key={s}
            className="flex flex-col gap-2 px-4 py-4 text-white [&_rt]:text-white"
            style={{ background: c.main }}
          >
            <p className="text-sm font-bold">
              <RubyText text={P.site} />
            </p>
            <p className="text-2xl leading-[1.8] font-extrabold">
              <RubyText text={page.top || (topStory[0] ?? P.boshu)} />
            </p>
            {(page.top ? topStory : topStory.slice(1)).map((x) => (
              <p key={x} className="text-base leading-[1.9] font-bold">
                <RubyText text={x} />
              </p>
            ))}
            {photo(page.photoAt === "top" || page.deco.includes("top") ? "macha_latte" : "hero")}
            <p className="text-base font-extrabold">
              <RubyText text={P.boshu} />
            </p>
          </div>
        ) : (
          <div key={s} className="flex flex-col gap-2 px-3 py-3">
            <p className="text-xl leading-[1.8] font-extrabold">
              <RubyText text={MISERU.sections.find((x) => x.id === s)!.head} />
            </p>
            {body[s]}
            {page.storyAt === s && story.length > 0 && storyBox}
          </div>
        ),
      )}
    </div>
  );
}

/** スマホの わく。 */
export function PhoneFrame({
  children,
  height = "h-[60vh]",
  testid,
}: {
  children: ReactNode;
  height?: string;
  testid?: string;
}) {
  return (
    <div
      className="mx-auto w-full max-w-[330px] overflow-hidden rounded-[32px] border-[9px] border-[#2b2b2b] bg-white shadow-xl"
      data-testid={testid}
    >
      <div className={`overflow-y-auto overscroll-contain ${height}`} tabIndex={0}>
        {children}
      </div>
    </div>
  );
}

/** ブラウザの わく（上に URL）。 */
export function BrowserFrame({
  url,
  children,
  height = "max-h-[56vh]",
}: {
  url: string;
  children: ReactNode;
  height?: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border-[3px] border-[#4b5563] bg-white shadow-lg">
      <p className="flex items-center gap-2 bg-[#e5e7eb] px-3 py-1.5 text-sm font-bold text-[#374151]">
        <span aria-hidden>●●●</span>
        <span className="min-w-0 flex-1 truncate rounded-full bg-white px-3 py-0.5">🔒 {url}</span>
      </p>
      <div className={`overflow-y-auto overscroll-contain ${height}`} tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
