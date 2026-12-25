/** 和の もよう（青海波）の くり返しの 地。賞状の すかし・カードの 裏で 使う。大きさは 56 × 28。 */
export function seigaiha(stroke: string, width = 1.4): string {
  const at = [
    [28, 28],
    [0, 14],
    [56, 14],
    [0, 42],
    [56, 42],
  ] as const;
  const arcs = [28, 20, 12]
    .flatMap((r) => at.map(([x, y]) => `<path d="M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0"/>`))
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="28" fill="none" stroke="${stroke}" stroke-width="${width}">${arcs}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
