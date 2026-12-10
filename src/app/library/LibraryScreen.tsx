import { Link } from "wouter";
import { LIBRARY_GAMES } from "@/app/library/games";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * ネクストメイクライブラリの 入口（docs/design/11_ネクストメイクライブラリ.md）。
 * いまは ゲームコーナーの 一覧だけの 仮の 画面。L1 の 担当が、たな（まんが・読みもの・ゲーム）に 作りかえる。
 */
export default function LibraryScreen() {
  return (
    <main className="h-full overflow-y-auto p-6 text-white" data-testid="library">
      <h1 className="text-2xl font-black">
        <RubyText text={t("library.title")} />
      </h1>
      <ul className="mt-4 grid gap-3">
        {LIBRARY_GAMES.map((g) => (
          <li key={g.id}>
            <Link
              href={`/library/game/${g.id}`}
              className="block rounded-2xl bg-white/15 p-4 font-bold"
              data-testid={`library-game-${g.id}`}
            >
              {g.icon} <RubyText text={t(g.title)} />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

/** ゲームの 画面（/library/game/:id）。一覧に 無い id は 入口に もどす。 */
export function LibraryGameScreen({ id }: { id: string }) {
  const game = LIBRARY_GAMES.find((g) => g.id === id);
  if (!game) return <LibraryScreen />;
  const Screen = game.screen;
  return <Screen />;
}
