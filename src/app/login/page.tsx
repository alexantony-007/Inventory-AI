import LoginForm from "@/components/LoginForm";
import { approvalConfig } from "@/lib/access-rules";

export const dynamic = "force-dynamic";

export default function Login() {
  // LOGIN_NOTICE lets the site owner write their own message. If approval is on, a plain default is shown.
  const custom = (process.env.LOGIN_NOTICE ?? "").trim();
  const notice =
    custom ||
    (approvalConfig().required
      ? "This is a private site. You may not be able to sign in without approval from the admin."
      : "");
  return <LoginForm notice={notice} />;
}
