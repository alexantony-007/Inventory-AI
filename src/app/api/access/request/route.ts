import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { approvalConfig, createRequest } from "@/lib/access";

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!approvalConfig().required) return NextResponse.json({ state: "ok" });

  const { note } = await req.json().catch(() => ({ note: "" }));
  try {
    const r = await createRequest(auth.user, String(note ?? ""), new URL(req.url).origin);
    return NextResponse.json(r);
  } catch (e: any) {
    return NextResponse.json(
      { error: `${e.message}. If this says the table is missing, run supabase/migrations/002_access_and_keys.sql in Supabase.` },
      { status: 500 }
    );
  }
}
