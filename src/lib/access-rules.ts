// The rules for who may use the site. No database code here, so it is easy to test.

export type AccessRequest = {
  status: "pending" | "approved" | "denied";
  expires_at: string;
} | null;

export type AccessState = "ok" | "none" | "pending" | "expired" | "denied" | "setup";

export const APPROVAL_HOURS = 24;

export function approvalConfig(env: Record<string, string | undefined> = process.env) {
  const adminEmail = (env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  // Approval is on whenever an admin email is set. REQUIRE_APPROVAL=false switches it off.
  const required = !!adminEmail && (env.REQUIRE_APPROVAL ?? "").toLowerCase() !== "false";
  return { adminEmail, required };
}

export function evaluateAccess(o: {
  required: boolean;
  adminEmail: string;
  email: string;
  hasMembership: boolean;
  request: AccessRequest;
  degraded?: boolean; // the requests table could not be read
  now?: number;
}): { allowed: boolean; state: AccessState } {
  const now = o.now ?? Date.now();
  const email = o.email.trim().toLowerCase();
  if (!o.required) return { allowed: true, state: "ok" };
  if (email && email === o.adminEmail) return { allowed: true, state: "ok" };
  if (o.degraded) return o.hasMembership ? { allowed: true, state: "ok" } : { allowed: false, state: "setup" };
  if (o.request?.status === "approved") return { allowed: true, state: "ok" };
  if (o.request?.status === "denied") return { allowed: false, state: "denied" };
  if (o.request?.status === "pending") {
    return new Date(o.request.expires_at).getTime() > now
      ? { allowed: false, state: "pending" }
      : { allowed: false, state: "expired" };
  }
  // No request on file: people who already had an account before approval was switched on,
  // and sub-accounts made by an owner, keep their access.
  return o.hasMembership ? { allowed: true, state: "ok" } : { allowed: false, state: "none" };
}
