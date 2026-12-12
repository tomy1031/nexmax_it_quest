import { beforeEach, describe, expect, it } from "vitest";
import { questEvents } from "@/stages/events";
import { initialPlay, usePlay } from "@/stages/play-store";
import { triggerInteractableClick } from "@/three/Interactable";
import { placePlayer, player } from "@/three/player";
import { useLayout } from "@/three/layout";

describe("Interactable の クリック処理", () => {
  beforeEach(() => {
    usePlay.setState({ ...initialPlay });
    useLayout.setState({
      walk: [{ minX: -5, maxX: 5, minZ: -5, maxZ: 5 }],
      blocks: [],
      anchors: {},
      triggers: [],
      targets: {},
      shots: {},
    });
    placePlayer(1.7, -0.6, -Math.PI / 2);
  });

  it("座って いる（pose: sit）ときは、approach が あっても 歩かずに すぐ 合図を 出す", () => {
    const events: string[] = [];
    const off = questEvents.on((name) => events.push(name));
    player.pose = { kind: "sit", pos: [1.0, 0, -0.6], yaw: -Math.PI / 2 };

    const ok = triggerInteractableClick("menu", [1.0, -0.6]);
    off();

    expect(ok).toBe(true);
    expect(events).toEqual(["click:menu"]);
    expect(player.target).toBeNull();
    expect(player.onArrive).toBeNull();
  });

  it("立って いて 離れて いる ときは、approach へ 歩いてから 合図を 出す", () => {
    const events: string[] = [];
    const off = questEvents.on((name) => events.push(name));

    const ok = triggerInteractableClick("waiter", [2.3, 1.4]);
    off();

    expect(ok).toBe(true);
    expect(events).toEqual([]);
    expect(player.target).not.toBeNull();
    expect(player.onArrive).not.toBeNull();
  });

  it("セリフや パネルが 出て いる 間は クリックしても 反応しない", () => {
    const events: string[] = [];
    const off = questEvents.on((name) => events.push(name));
    usePlay.setState({ line: { who: "hendy", text: "メニューを 見ましょう。" } });

    const ok = triggerInteractableClick("menu");
    off();

    expect(ok).toBe(false);
    expect(events).toEqual([]);
  });
});
