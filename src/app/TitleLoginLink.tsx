import { Link, useLocation, useSearch } from "wouter";
import { useExperienceAccess } from "@/lib/experience-access";
import { storeLoginDestination } from "@/lib/login-return";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/** 管理者の画面を先に開いたときも、同じログインの入口を案内する。 */
export function TitleLoginLink() {
  const [path] = useLocation();
  const search = useSearch();
  if (useExperienceAccess() === "open") return null;
  return (
    <Link
      href="/"
      onClick={() => storeLoginDestination(path, search)}
      className="btn btn-primary self-start"
      data-testid="admin-to-login"
    >
      <BtnIcon name="key" />
      <RubyText text={t("title.toLogin")} />
    </Link>
  );
}
