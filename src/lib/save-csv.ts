import { toCsv } from "@/lib/class-answers";

/** 表を CSV の ファイルに して 保存する（名前の うしろに 今日の 日付が 付く）。 */
export function saveCsv(name: string, rows: Parameters<typeof toCsv>[0]): void {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  a.href = url;
  a.download = `${name}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
