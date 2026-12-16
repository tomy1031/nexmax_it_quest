import { Link } from "wouter";
import { useLoginRequired } from "@/app/use-setup";
import { useAuth } from "@/lib/auth";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 管理者の画面を先に開いたときも、同じログインの入口を案内する。 */
export function TitleLoginLink() {
  const loginRequired = useLoginRequired();
  const session = useAuth((s) => s.session);
  if (!loginRequired || session) return null;
  return (
    <Link href="/" className="btn btn-primary self-start" data-testid="admin-to-login">
      <RubyText text={t("title.toLogin")} />
    </Link>
  );
}
