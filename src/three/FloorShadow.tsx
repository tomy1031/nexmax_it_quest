import { useSettings } from "@/lib/store";

/**
 * 絵で 描いた 床（光の 計算を しない 床）に、かげだけを うすく 重ねる 面。
 * かげの 絵は SceneShadows が 描く。画質「軽い」では 出さない。
 */
export function FloorShadow({
  size,
  position,
  opacity = 0.3,
}: {
  size: [number, number];
  position: [number, number, number];
  opacity?: number;
}) {
  const low = useSettings((s) => s.quality) === "low";
  if (low) return null;
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={position}
      receiveShadow
      renderOrder={-1}
      raycast={() => null}
    >
      <planeGeometry args={size} />
      {/* 黒では なく、うすい むらさきの かげ */}
      <shadowMaterial color="#4a3a5e" opacity={opacity} depthWrite={false} />
    </mesh>
  );
}
