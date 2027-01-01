import homework from "@content/homework.json";
import library from "@content/library/index.json";
import sets from "@content/word-sets.json";

type LocationParts = Pick<Location, "pathname" | "search" | "hash">;
export type LoginReturnOutcome = "success" | "cancelled" | "failed";

export function readLoginReturn(location: LocationParts, base: string): LoginReturnOutcome | null {
  if (location.pathname !== `${base}/settings`) return null;
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const parts = [query, hash];
  const errors = parts.flatMap((params) => [params.get("error"), params.get("error_code")]);
  if (errors.includes("access_denied") || errors.includes("user_cancelled")) return "cancelled";
  if (parts.some((params) => params.has("error") || params.has("error_code"))) return "failed";
  return query.has("code") ? "success" : null;
}

export function isLoginReturn(location: LocationParts, base: string): boolean {
  return readLoginReturn(location, base) !== null;
}

type StageMetadata = { id: string; sections: { id: string }[] };
const stages = Object.values(
  import.meta.glob<StageMetadata>("../../content/stages/*.json", {
    eager: true,
    import: "default",
  }),
);
const stageSections = new Map(
  stages.map(({ id, sections }) => [id, new Set(sections.map((s) => s.id))]),
);
const wordSets = new Set([...sets.sets, ...homework.summaries].map(({ id }) => id));
const libraryPaths = new Set([
  "/library",
  "/library/shelf",
  "/library/game/kuuki-yomi",
  "/library/game/waterfall-quest",
  ...library.manga.map(({ id }) => `/library/manga/${id}`),
  ...library.articles.map(({ id }) => `/library/article/${id}`),
]);

export type LoginDestination = { path: string; kind: "student" | "teacher" };

/** Build a new route from known values; never send the input directly to the router. */
export function safeLoginDestination(path: string, search = ""): LoginDestination | null {
  if (/[^a-z0-9/_-]/.test(path)) return null;
  if (["/admin", "/admin/jiko", "/admin/live-review", "/admin/offline"].includes(path)) {
    return { path, kind: "teacher" };
  }
  if (path === "/dive" || path === "/stages" || path === "/listen")
    return { path, kind: "student" };
  const params = new URLSearchParams(search);
  const from = params.get("from");
  const query = (allowed: boolean) =>
    allowed && from !== null ? `?${new URLSearchParams({ from })}` : "";
  if (libraryPaths.has(path)) {
    return { kind: "student", path: path + query(from === "/" || from === "/stages") };
  }
  const stage = /^\/stage\/([a-z0-9-]+)$/.exec(path);
  const sections = stage ? stageSections.get(stage[1]!) : undefined;
  if (sections) return { kind: "student", path: path + query(from !== null && sections.has(from)) };
  const test = /^\/words\/([a-z0-9-]+)\/test$/.exec(path);
  if (test && wordSets.has(test[1]!)) return { kind: "student", path };
  return null;
}

const DESTINATION_KEY = "nexmax-it-quest:auth-destination";
const KEEP_FOR = 30 * 60 * 1000;

export function storeLoginDestination(path: string, search?: string): LoginDestination | null {
  const dest = safeLoginDestination(path, search);
  try {
    if (dest)
      sessionStorage.setItem(DESTINATION_KEY, JSON.stringify({ path: dest.path, at: Date.now() }));
    else sessionStorage.removeItem(DESTINATION_KEY);
  } catch {
    /* Storage can be unavailable in a private browser. */
  }
  return dest;
}

export function clearLoginDestination(): void {
  try {
    sessionStorage.removeItem(DESTINATION_KEY);
  } catch {
    /* Optional in private mode. */
  }
}

export function getLoginDestination(): LoginDestination | null {
  try {
    const stored = sessionStorage.getItem(DESTINATION_KEY);
    if (!stored) return null;
    const entry = JSON.parse(stored);
    const age = Date.now() - entry?.at;
    if (
      typeof entry?.path === "string" &&
      typeof entry.at === "number" &&
      Number.isFinite(age) &&
      age >= 0 &&
      age < KEEP_FOR
    ) {
      const i = entry.path.indexOf("?");
      const dest = safeLoginDestination(
        i < 0 ? entry.path : entry.path.slice(0, i),
        i < 0 ? "" : entry.path.slice(i + 1),
      );
      if (dest) return dest;
    }
  } catch {
    /* Broken or blocked storage must not stop the app. */
  }
  clearLoginDestination();
  return null;
}
