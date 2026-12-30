import { useLocation, useSearch } from "wouter";
import { useExitGame, useGameHost } from "@/app/library/game-host";
import { BASE_URL } from "@/lib/env";
import { useLibraryGate } from "@/lib/library-gate";
import { storeLoginDestination } from "@/lib/login-return";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { RubyText } from "@/ui/RubyText";

/**
 * ゲームコーナーの 入口（ログインした 人だけ。docs/design/11_ネクストメイクライブラリ.md §9）。
 * 通らない ときは ゲームの 部品を 出さない（iframe も 作らない）。
 * ゲームの 部品（KuukiYomi・WaterfallQuest）が 自分の いちばん 外で 使うので、どの 道から 開いても 止まる。
 */
export function GameLoginGate({ children }: { children: React.ReactNode }) {
  const gate = useLibraryGate();
  if (gate === "open") return <>{children}</>;
  if (gate === "checking")
    return (
      <div
        className="bg-pastel-page grid h-full place-items-center"
        data-testid="library-gate-checking"
      >
        <div className="text-ink flex w-full flex-col items-center gap-3 px-4 text-lg font-extrabold">
          <RubyText text={t("library.gate.checking")} />
          <LoadingMeter />
        </div>
      </div>
    );
  return <LoginNeeded gate={gate} />;
}

function LoginNeeded({ gate }: { gate: "login" | "unavailable" | "unconfigured" }) {
  const [path, navigate] = useLocation();
  const search = useSearch();
  const exit = useExitGame();
  const inCabinet = Boolean(useGameHost());
  return (
    <div
      className="bg-pastel-page grid h-full place-items-center overflow-y-auto p-4"
      data-testid="library-login-gate"
    >
      <div className="glass-rainbow pop flex max-w-[38rem] flex-col items-center gap-4 rounded-[var(--r-card)] px-8 py-7 text-center">
        <img src={`${BASE_URL}img/nexmax/hello.webp`} alt="" className="bob h-32 w-32" />
        <h2 className="text-ink text-3xl leading-relaxed font-black">
          <RubyText text={t("library.gate.title")} />
        </h2>
        <p className="text-ink/85 text-lg leading-relaxed font-bold">
          <RubyText
            text={t(
              gate === "unconfigured"
                ? "title.loginUnconfigured"
                : gate === "unavailable"
                  ? "title.loginUnavailable"
                  : "library.gate.body",
            )}
          />
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              storeLoginDestination(path, search);
              navigate("/");
            }}
            data-testid="library-gate-title"
          >
            <BtnIcon name="key" />
            <RubyText text={t("title.toLogin")} />
          </button>
          <button
            type="button"
            className="btn btn-sub"
            onClick={exit}
            data-testid="library-gate-back"
          >
            <BtnIcon name={inCabinet ? "leave" : "back"} />
            <RubyText text={t(inCabinet ? "library.gate.leave" : "library.gate.back")} />
          </button>
        </div>
      </div>
    </div>
  );
}
