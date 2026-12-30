import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "./supabase/server";
import { APPROVAL_HOURS, approvalConfig, evaluateAccess, type AccessState } from "./access-rules";
import { escapeHtml, sendEmail } from "./email";

export { approvalConfig, APPROVAL_HOURS };

type U = { id: string; email?: string | null };

export function isAdmin(user: U) {
  const { adminEmail } = approvalConfig();
  return !!adminEmail && (user.email ?? "").trim().toLowerCase() === adminEmail;
}

// Checks whether this person is allowed to use the site. With approval switched off this does nothing.
export async function getAccess(user: U, hasMembership: boolean) {
  const cfg = approvalConfig();
  if (!cfg.required) return { allowed: true, state: "ok" as AccessState, request: null as any };
  if (isAdmin(user)) return { allowed: true, state: "ok" as AccessState, request: null as any };

  const { data, error } = await supabaseAdmin().from("access_requests").select("*").eq("user_id", user.id).maybeSingle();
  const res = evaluateAccess({
    required: cfg.required,
    adminEmail: cfg.adminEmail,
    email: user.email ?? "",
    hasMembership,
    request: (data as any) ?? null,
    degraded: !!error,
  });
  return { ...res, request: (data as any) ?? null };
}

const siteUrl = (origin?: string) => (process.env.NEXT_PUBLIC_SITE_URL || origin || "").replace(/\/$/, "");

// A person asks for access. The admin gets an email with Approve and Deny links.
export async function createRequest(user: U, note: string, origin?: string) {
  const cfg = approvalConfig();
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("access_requests").select("*").eq("user_id", user.id).maybeSingle();

  if (existing?.status === "approved") return { state: "ok" as AccessState, emailed: false };
  if (existing?.status === "denied") return { state: "denied" as AccessState, emailed: false };
  if (existing?.status === "pending" && new Date(existing.expires_at).getTime() > Date.now())
    return { state: "pending" as AccessState, emailed: false, alreadySent: true };

  const token = randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + APPROVAL_HOURS * 3600 * 1000).toISOString();
  const row = {
    user_id: user.id,
    email: user.email ?? "",
    note: note.slice(0, 500) || null,
    status: "pending",
    token,
    created_at: new Date().toISOString(),
    expires_at: expires,
    decided_at: null,
  };
  const { error } = await admin.from("access_requests").upsert(row, { onConflict: "user_id" });
  if (error) throw new Error(error.message);

  const base = siteUrl(origin);
  const link = `${base}/api/access/decide?token=${token}`;
  const mail = await sendEmail(
    cfg.adminEmail,
    `Access request from ${user.email}`,
    `<p><b>${escapeHtml(user.email ?? "Someone")}</b> asked to use your Home Inventory site.</p>
     ${note ? `<p>Their note: ${escapeHtml(note)}</p>` : ""}
     <p><a href="${link}&action=approve">Review and approve</a> &nbsp;|&nbsp; <a href="${link}&action=deny">Review and deny</a></p>
     <p>This request expires in ${APPROVAL_HOURS} hours. If you do nothing, they will not get access.</p>`
  );
  return { state: "pending" as AccessState, emailed: mail.ok, emailError: mail.error };
}

export type Decision = "approve" | "deny";

async function notifyUser(email: string, decision: Decision, origin?: string) {
  if (!email) return;
  const base = siteUrl(origin);
  await sendEmail(
    email,
    decision === "approve" ? "You can now use Home Inventory" : "Your Home Inventory request",
    decision === "approve"
      ? `<p>Your access was approved. <a href="${base}/">Open Home Inventory</a>.</p>`
      : `<p>Your request to use Home Inventory was not approved.</p>`
  );
}

// Used by the link in the email. The token is the proof.
export async function decideByToken(token: string, decision: Decision, origin?: string) {
  const admin = supabaseAdmin();
  const { data } = await admin.from("access_requests").select("*").eq("token", token).maybeSingle();
  if (!data) return { ok: false, message: "This link is not valid." };
  if (data.status !== "pending") return { ok: false, message: `This request was already ${data.status}.` };
  if (new Date(data.expires_at).getTime() <= Date.now())
    return { ok: false, message: "This request expired after 24 hours. Ask the person to request access again." };
  await admin
    .from("access_requests")
    .update({ status: decision === "approve" ? "approved" : "denied", decided_at: new Date().toISOString() })
    .eq("user_id", data.user_id);
  await notifyUser(data.email, decision, origin);
  return { ok: true, message: decision === "approve" ? `${data.email} can now use the site.` : `${data.email} was denied.` };
}

// Used by the admin screen inside the app.
export async function decideByUser(userId: string, decision: Decision, origin?: string) {
  const admin = supabaseAdmin();
  const { data } = await admin.from("access_requests").select("*").eq("user_id", userId).maybeSingle();
  if (!data) return { ok: false, message: "Request not found." };
  const expired = data.status === "pending" && new Date(data.expires_at).getTime() <= Date.now();
  if (expired) return { ok: false, message: "This request expired. The person needs to request again." };
  await admin
    .from("access_requests")
    .update({ status: decision === "approve" ? "approved" : "denied", decided_at: new Date().toISOString() })
    .eq("user_id", userId);
  await notifyUser(data.email, decision, origin);
  return { ok: true, message: "Done." };
}
