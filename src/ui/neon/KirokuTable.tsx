import { NEON } from "@/lib/neon";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

const K = NEON.kiroku;

/** カードを 使った 記録の 表（カードが ない！。木村さんの 質問に 答える 間、上に 出す）。 */
export function KirokuTable() {
  return (
    <section
      className="overflow-hidden rounded-2xl border-2 border-[var(--c-teal)] bg-[#fffdf7]"
      data-testid="kiroku"
    >
      <h3 className="bg-[var(--c-teal)] px-3 pt-1.5 pb-0.5 text-lg font-extrabold text-white">
        <GlossText text={K.title} />
      </h3>
      <table className="w-full text-left text-lg font-bold">
        <thead>
          <tr className="bg-[#f6ecd9]">
            <th className="w-[38%] px-3 pt-1.5 pb-0.5">
              <RubyText text={K.jikan} />
            </th>
            <th className="px-3 pt-1.5 pb-0.5">
              <RubyText text={K.place} />
            </th>
          </tr>
        </thead>
        <tbody>
          {K.rows.map((r) => (
            <tr key={r.jikan} className="border-t border-[#ead9bd]">
              <td className="px-3 pt-1.5 pb-0.5">
                <RubyText text={r.jikan} />
              </td>
              <td className="px-3 pt-1.5 pb-0.5">
                <RubyText text={r.place} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
