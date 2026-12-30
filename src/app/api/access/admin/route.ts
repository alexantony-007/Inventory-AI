import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { decideByUser, isAdmin, type Decision } from "@/lib/access";

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || !isAdmin(auth.user)) return NextResponse.json({ error: "Only the admin can do this" }, { status: 403 });
  const { userId, action } = await req.json();
  if (!userId || (action !== "approve" && action !== "deny"))
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = await decideByUser(userId, action as Decision, new URL(req.url).origin);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
