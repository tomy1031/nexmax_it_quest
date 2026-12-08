import ticketsJson from "@content/tickets.json";
import type { TicketBoard } from "@/content/schema";

export const TICKET_BOARDS = ticketsJson.boards as TicketBoard[];

/** コメントの 判定。keywords の 組ごとに、どれか 1つが 入って いれば 合格。 */
export function judgeTicketComment(text: string, keywords: string[][]): boolean {
  const s = text.replace(/\s+/g, "").toLowerCase();
  if (s.length < 3) return false;
  return keywords.every((group) => group.some((k) => s.includes(k.toLowerCase())));
}
