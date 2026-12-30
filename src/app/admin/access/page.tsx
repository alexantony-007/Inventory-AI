import { notFound } from "next/navigation";
import AccessAdmin, { type AccessRow } from "@/components/AccessAdmin";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/access";

export default async function AccessPage() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || !isAdmin(auth.user)) notFound();

  const { data, error } = await supabaseAdmin().from("access_requests").select("*").order("created_at", { ascending: false });
  const now = Date.now();
  const rows: AccessRow[] = (data ?? []).map((r: any) => ({
    user_id: r.user_id,
    email: r.email,
    note: r.note,
    created_at: r.created_at,
    expires_at: r.expires_at,
    state: r.status === "pending" && new Date(r.expires_at).getTime() <= now ? "expired" : r.status,
  }));
  const order = { pending: 0, denied: 1, approved: 2, expired: 3 } as const;
  rows.sort((a, b) => order[a.state] - order[b.state]);

  return (
    <main className="page">
      <h1>Access requests</h1>
      <p className="muted">
        Requests that are not approved within 24 hours expire, and the person has to ask again.
      </p>
      {error ? (
        <p className="card text-sm">
          The requests table is missing. Run <code>supabase/migrations/002_access_and_keys.sql</code> in the Supabase SQL
          Editor, then reload.
        </p>
      ) : (
        <AccessAdmin rows={rows} />
      )}
    </main>
  );
}
