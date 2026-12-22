import { useEffect, useState } from "react";
import { plazaLook } from "@/lib/outfit";
import { loadPhoto } from "@/lib/photo";
import { useGame } from "@/lib/store";

/** 顔写真の URL（無ければ null。設定の 写真の 欄と スキルシートの 証明写真）。設定で変えたら "nexmax-photo" の合図で読み直す。 */
export function usePhotoUrl(): string | null {
  const hasPhoto = useGame((s) => s.profile.hasPhoto);
  const [url, setUrl] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener("nexmax-photo", bump);
    return () => window.removeEventListener("nexmax-photo", bump);
  }, []);

  useEffect(() => {
    if (!hasPhoto) return;
    let alive = true;
    let made: string | null = null;
    void loadPhoto().then((blob) => {
      if (!alive || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [hasPhoto, version]);

  return hasPhoto ? url : null;
}

/**
 * アバターの 顔の 絵（PNG の data URL。作って いる 間は null）。src/three/portrait.tsx で 3D から 写す。
 * チャットの 自分の アイコン・修了証で 使う。写真は 顔に 使わない（tomy さん 2026-12-15）。
 */
export function useAvatarPortrait(): string | null {
  const avatar = useGame((s) => s.avatar);
  const [shot, setShot] = useState<{ avatar: unknown; url: string } | null>(null);
  useEffect(() => {
    let alive = true;
    void import("@/three/portrait")
      .then(({ avatarPortrait }) => avatarPortrait(plazaLook(avatar)))
      .then((url) => {
        if (alive) setShot({ avatar, url });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [avatar]);
  return shot?.avatar === avatar ? shot.url : null;
}
