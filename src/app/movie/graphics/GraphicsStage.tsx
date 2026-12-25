import { useEffect, useState } from "react";
import { type GraphicsFrame, type GraphicsOptions, openGraphics } from "@/app/movie/graphics/boot";

/** 動く 絵の 層を 開く（開発用）。書き出しは scripts/film/render-graphics.mjs が window.__film(秒) を よぶ。 */
export default function GraphicsStage({ id }: { id: string }) {
  const [frame, setFrame] = useState<GraphicsFrame>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const w = window as unknown as {
      __film?: (t: number, o?: GraphicsOptions) => Promise<GraphicsFrame>;
    };
    openGraphics(id)
      .then(async (film) => {
        w.__film = film;
        const at = Number(new URLSearchParams(location.search).get("t") ?? 0);
        setFrame(await film(at));
      })
      .catch((e: unknown) => setError(String(e)));
    return () => {
      delete w.__film;
    };
  }, [id]);
  return (
    <main className="relative h-full w-full bg-black">
      {error && <p className="text-white">{error}</p>}
      {frame?.over && <img src={frame.over} alt="" className="absolute inset-0 w-full" />}
      {frame?.light && (
        <img src={frame.light} alt="" className="absolute inset-0 w-full mix-blend-screen" />
      )}
    </main>
  );
}
