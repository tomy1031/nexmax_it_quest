import { Link } from "wouter";
import { useExperienceAccess } from "@/lib/experience-access";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 管理者の画面を先に開いたときも、同じログインの入口を案内する。 */
export function TitleLoginLink() {
  if (useExperienceAccess() === "open") return null;
  return (
    <Link href="/" className="btn btn-primary self-start" data-testid="admin-to-login">
      <RubyText text={t("title.toLogin")} />
    </Link>
  );
}
