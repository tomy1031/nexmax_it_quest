import type { IncomingMessage, ServerResponse } from "node:http";
/** 管理者の メモの 表。null なら 表が まだ 無い DB。 */
export const fixtureMemos: { rows: unknown };
export function answerFixtureApi(
  req: IncomingMessage,
  res: ServerResponse,
  at: { origin: string; prefix: string; home?: string },
): boolean;
