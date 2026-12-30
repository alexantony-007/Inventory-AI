import { redirect } from "next/navigation";
import RequestAccess from "@/components/RequestAccess";
import { supabaseServer } from "@/lib/supabase/server";
import { getMemberships } from "@/lib/household";
import { getAccess } from "@/lib/access";

export default async function Pending() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const memberships = await getMemberships(supabase, auth.user.id);
  const access = await getAccess(auth.user, memberships.length > 0);
  if (access.allowed) redirect("/");

  return (
    <main className="mx-auto max-w-sm space-y-5 p-6 pt-[calc(3rem+env(safe-area-inset-top))]">
      <div>
        <span className="label-tag">Waiting for approval</span>
        <h1 className="mt-2">Access needed</h1>
        <p className="muted">Signed in as {auth.user.email}</p>
      </div>
      <RequestAccess state={access.state} expiresAt={access.request?.expires_at ?? null} />
      <form action="/auth/signout" method="post">
        <button className="btn-outline">Sign out</button>
      </form>
    </main>
  );
}
