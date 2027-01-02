import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

export function Box({ children, testid }: { children: React.ReactNode; testid?: string }) {
  return (
    <section
      className="glass-rainbow text-ink flex flex-col gap-3 rounded-[26px] p-5"
      data-testid={testid}
    >
      {children}
    </section>
  );
}

export const H = ({ text }: { text: string }) => (
  <h2 className="text-xl font-extrabold">
    <RubyText text={text} />
  </h2>
);
export const P = ({ k, vars }: { k: UiKey; vars?: Record<string, string | number> }) => (
  <p className="font-bold">
    <RubyText text={t(k, vars)} />
  </p>
);
export const Alert = ({ k, testid }: { k: UiKey; testid: string }) => (
  <p
    className="rounded-xl bg-[#8a4b00] px-3 py-2 font-bold text-white"
    role="status"
    data-testid={testid}
  >
    <RubyText text={t(k)} />
  </p>
);
