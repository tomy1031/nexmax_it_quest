import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useMemoMode } from "@/app/test-memo/mode";
import { checkReady, type ReadyItem } from "@/lib/offline/ready";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const NAME: Record<ReadyItem["id"], UiKey> = {
  files: "offline.ckFiles",
  fresh: "offline.ckFresh",
  pass: "offline.ckPass",
  keep: "offline.ckKeep",
  memo: "offline.ckMemo",
  mic: "offline.ckMic",
  picture: "offline.ckPicture",
};
const HELP: Record<ReadyItem["id"], UiKey> = {
  files: "offline.ckFilesNg",
  fresh: "offline.ckFreshNg",
  pass: "offline.ckPassNg",
  keep: "offline.ckKeepNg",
  memo: "offline.ckMemoNg",
  mic: "offline.ckMicNg",
  picture: "offline.ckPictureNg",
};

/** 出発の 前の 確かめ。1回 押すと、ネットの 無い 所で 使えるかを 1つずつ 本当に ためす。 */
export function Preflight() {
  const offline = useAuth((s) => s.offline);
  const debug = useMemoMode((s) => s.on);
  const [items, setItems] = useState<ReadyItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const bad = items?.filter((x) => !x.ok) ?? [];
  return (
    <div className="flex flex-col gap-2 border-t-2 border-[#d5deec] pt-3" data-testid="preflight">
      <p className="font-bold">
        <RubyText text={t("offline.ckHelp")} />
      </p>
      <button
        type="button"
        className="btn btn-primary min-h-12 self-start text-lg"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setItems(null);
          setItems(await checkReady({ offline, debug }));
          setBusy(false);
        }}
        data-testid="preflight-start"
      >
        <RubyText text={t(busy ? "offline.ckBusy" : "offline.ckStart")} />
      </button>
      {items && (
        <>
          <p
            className={`self-start rounded-xl px-4 py-2 text-lg font-extrabold text-white ${bad.length ? "bg-[#8a4b00]" : "bg-[#0b6b3a]"}`}
            role="status"
            data-testid="preflight-result"
            data-bad={bad.map((x) => x.id).join(",")}
          >
            <RubyText
              text={bad.length ? t("offline.ckNg", { n: bad.length }) : t("offline.ckOk")}
            />
          </p>
          <ul className="flex flex-col gap-1">
            {items.map((x) => (
              <li key={x.id} className="flex flex-col rounded-xl bg-white px-3 py-2 font-bold">
                <span>
                  <b className={x.ok ? "text-[#0b6b3a]" : "text-[#8a4b00]"}>{x.ok ? "✓" : "！"}</b>{" "}
                  <RubyText text={t(NAME[x.id])} />
                </span>
                {!x.ok && (
                  <span className="pl-6 text-sm">
                    <RubyText text={t(HELP[x.id])} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
