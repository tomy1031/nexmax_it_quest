import { useEffect, useState } from "react";
import { loadPhoto } from "@/lib/photo";
import { faceModeOf, useGame, type FaceMode } from "@/lib/store";

/** 顔写真の URL（無ければ null）。設定で変えたら "nexmax-photo" の合図で読み直す。 */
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
 * photo を 渡すと、写真の 顔に した ちびキャラを 写す（設定の 見本）。
 */
export function useAvatarPortrait(photo: string | null = null): string | null {
  const avatar = useGame((s) => s.avatar);
  const [shot, setShot] = useState<{ avatar: unknown; photo: string | null; url: string } | null>(
    null,
  );
  useEffect(() => {
    let alive = true;
    void import("@/three/portrait")
      .then(({ avatarPortrait }) => avatarPortrait(avatar, photo))
      .then((url) => {
        if (alive) setShot({ avatar, photo, url });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [avatar, photo]);
  return shot?.avatar === avatar && shot.photo === photo ? shot.url : null;
}

/**
 * 自分の 顔の アイコン（チャット・修了証・設定の 見本）。設定の「自分の 顔」に したがう。
 * 写真の 顔の ときも、3D と 同じ 見え方（ちびキャラの 顔に 写真を はめた 絵）に する。
 * kind = いま 出す 顔。url が null の ときは、まだ 絵が できて いない（ネクマックスの 絵で 待つ）。
 */
export function useMyFace(): { kind: FaceMode; url: string | null } {
  const kind = useGame((s) => faceModeOf(s.profile));
  const photo = usePhotoUrl();
  const avatar = useAvatarPortrait();
  const withPhoto = useAvatarPortrait(kind === "photo" ? photo : null);
  if (kind === "photo" && photo) return { kind, url: withPhoto };
  return { kind: "avatar", url: avatar };
}
