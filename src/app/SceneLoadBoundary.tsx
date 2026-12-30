import { Component, useEffect, useRef, type ReactNode } from "react";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/** Only the World is inside this boundary. Do not reset the lesson when the Canvas fails. */
export class SceneLoadBoundary extends Component<
  { children: ReactNode; onFailure: (error: Error) => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onFailure(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function SceneLoadRecovery({
  onRetry,
  onExit,
}: {
  onRetry: () => void;
  onExit: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="absolute inset-0 z-[110] grid overflow-y-auto bg-[#eaf7fb] p-4">
      <section
        aria-labelledby="scene-load-title"
        role="alertdialog"
        aria-modal="true"
        className="text-ink glass-rainbow m-auto flex w-full max-w-md flex-col gap-4 rounded-[28px] p-5 text-center sm:p-7"
        data-testid="scene-load-error"
      >
        <h2 id="scene-load-title" className="text-xl font-extrabold">
          <RubyText text={t("loading.sceneError")} />
        </h2>
        <button
          type="button"
          ref={first}
          className="btn btn-primary w-full py-3"
          onClick={onRetry}
          data-testid="scene-load-retry"
        >
          <BtnIcon name="again" />
          <RubyText text={t("loading.retry")} />
        </button>
        <button
          type="button"
          className="btn btn-sub w-full py-3"
          onClick={onExit}
          data-testid="scene-load-exit"
        >
          <BtnIcon name="list" />
          <RubyText text={t("loading.sceneExit")} />
        </button>
      </section>
    </div>
  );
}
