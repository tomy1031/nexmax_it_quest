import { RubyText } from "@/ui/RubyText";

/** 先生の 画面の カードの 見出し（ティールの まる＋題）。 */
export function AdminHeading({ title }: { title: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[22px] leading-[1.9] font-extrabold">
      <span
        className="bg-teal-btn inline-block h-3.5 w-3.5 shrink-0 rounded-full ring-4 ring-[rgb(27_127_138/0.16)]"
        aria-hidden
      />
      <RubyText text={title} />
    </h2>
  );
}
