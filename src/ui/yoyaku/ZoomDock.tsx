import { useEffect, useRef, type ReactNode } from "react";
import { UCHIAWASE } from "@/lib/yoyaku";
import { initialZoom, useZoom } from "@/lib/yoyaku-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { Dock } from "@/ui/miseru/Dock";
import type { useScene } from "@/ui/yoyaku/scene";
import { RubyText } from "@/ui/RubyText";
import { TalkBox } from "@/ui/yoyaku/TalkBox";

/** Zoomの 画面を 見ながら 話す パネルの 入れ物（右の 列か、下の 段）。上に いまの 話を 出す。 */
export function ZoomDock({
  mode,
  testid,
  scene,
  gloss = [],
  children,
}: {
  mode: string;
  testid: string;
  scene: ReturnType<typeof useScene>;
  /** 下の「この 画面の ことば」に 足す 文。 */
  gloss?: readonly string[];
  children: ReactNode;
}) {
  // 開いた ときと 閉じた ときに、顔・押せる 所を はじめに もどす
  useEffect(() => {
    useZoom.setState(initialZoom);
    return () => useZoom.setState(initialZoom);
  }, []);
  const box = useRef<HTMLDivElement>(null);
  // 話が 始まったら、話の 枠が 見える 所まで もどす（せまい 画面で 下の 入力を 見て いた とき）
  useEffect(() => {
    if (scene.playing) box.current?.scrollIntoView({ block: "nearest" });
  }, [scene.playing]);
  return (
    <Dock mode={mode} testid={testid}>
      <div ref={box} className={scene.lines.length || scene.you ? "" : "hidden"}>
        <TalkBox you={scene.you} lines={scene.lines} playing={scene.playing} />
      </div>
      {children}
      <GlossChips texts={[...scene.lines.map((l) => l.text), ...gloss]} />
    </Dock>
  );
}

/** 「つぎへ」。小さい 画面でも 見える 所まで 動かす。 */
export function NextButton({ onClick, testid }: { onClick: () => void; testid: string }) {
  return (
    <button
      type="button"
      ref={(el) => el?.scrollIntoView({ block: "nearest" })}
      className="btn btn-primary self-end"
      onClick={onClick}
      data-testid={testid}
    >
      <RubyText text={UCHIAWASE.ui.next} /> <BtnIcon name="next" end />
    </button>
  );
}
