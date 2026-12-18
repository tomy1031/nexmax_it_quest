import { useState } from "react";

/** 名前の となりの 小さな 顔写真。写真が 無い 学生は 名前の 頭文字の 丸（§12）。 */
export function StudentFace({ name, url }: { name: string; url: string | undefined }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (url && broken !== url) {
    return (
      <img
        src={url}
        alt=""
        className="h-9 w-9 shrink-0 rounded-full border-2 border-white object-cover shadow-[0_0_0_1.5px_#e6d4b3]"
        data-testid="admin-class-photo"
        onError={() => setBroken(url)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#7a5c4a] text-sm font-extrabold text-white"
      data-testid="admin-class-nophoto"
    >
      {Array.from(name.trim())[0] ?? "?"}
    </span>
  );
}
