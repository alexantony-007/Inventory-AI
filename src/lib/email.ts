import { Resend } from "resend";

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function sendEmail(to: string, subject: string, html: string): Promise<{ ok: boolean; error?: string }> {
  if (!process.env.RESEND_API_KEY) return { ok: false, error: "RESEND_API_KEY is not set, so no email was sent" };
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM || "Home Inventory <onboarding@resend.dev>";
    const res: any = await resend.emails.send({ from, to, subject, html });
    return res?.error ? { ok: false, error: res.error.message } : { ok: true };
  } catch (e: any) {
    return { ok: false, error: e.message ?? "Could not send the email" };
  }
}
