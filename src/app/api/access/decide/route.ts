import { decideByToken, type Decision } from "@/lib/access";
import { escapeHtml } from "@/lib/email";

// The link in the admin's email opens this page. Nothing changes until the button is pressed,
// so email scanners that open links cannot approve anyone by accident.

const page = (body: string) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Home Inventory access</title>
<style>body{font-family:system-ui,sans-serif;background:#F4F5F2;color:#1C2530;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center}
main{max-width:24rem;padding:2rem;text-align:center}button{font:inherit;font-weight:600;min-height:3rem;padding:0 1.5rem;border:0;border-radius:.6rem;background:#1C2530;color:#fff;margin:.25rem}
button.deny{background:#fff;color:#1C2530;border:1px solid #1C2530}</style></head><body><main>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const action = url.searchParams.get("action") === "deny" ? "deny" : "approve";
  if (!token) return page("<h1>Link not valid</h1>");
  return page(`<h1>${action === "approve" ? "Approve this person?" : "Deny this person?"}</h1>
<form method="post"><input type="hidden" name="token" value="${escapeHtml(token)}">
<button name="action" value="approve">Approve</button><button class="deny" name="action" value="deny">Deny</button></form>
<p style="opacity:.6;font-size:.9rem">Requests expire 24 hours after they were made.</p>`);
}

export async function POST(req: Request) {
  const form = await req.formData();
  const token = String(form.get("token") ?? "");
  const action = (form.get("action") === "deny" ? "deny" : "approve") as Decision;
  const r = await decideByToken(token, action, new URL(req.url).origin);
  return page(`<h1>${r.ok ? "Done" : "Not done"}</h1><p>${escapeHtml(r.message)}</p>`);
}
