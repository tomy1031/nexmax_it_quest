/** 海の 岸（緯度）。海ぞいの 線路の すぐ 南を 通る。 */
export function coast(lon: number) {
  return (
    -52.4 +
    4 * Math.sin((lon * 3 * Math.PI) / 180 - 0.6) -
    0.5 * Math.sin((lon * 7 * Math.PI) / 180)
  );
}
