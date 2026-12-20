import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import {
  ERPNEXT_EXISTING_CATEGORIES,
  ERPNEXT_NEW_CATEGORIES,
  HOME_CATEGORIES,
} from "@/lib/constants";

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { name, isBusiness, language, currency } = await req.json();
  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });

  const admin = supabaseAdmin();

  // One household per login
  const { data: existing } = await admin
    .from("members")
    .select("id")
    .eq("user_id", auth.user.id)
    .limit(1);
  if (existing?.length) return NextResponse.json({ error: "You already have a household" }, { status: 400 });

  const { data: hh, error } = await admin
    .from("households")
    .insert({
      name,
      is_business: !!isBusiness,
      language,
      default_currency: currency,
      owner_id: auth.user.id,
    })
    .select()
    .single();
  if (error || !hh) return NextResponse.json({ error: error?.message ?? "Could not create" }, { status: 400 });

  await admin.from("members").insert({
    household_id: hh.id,
    user_id: auth.user.id,
    role: "owner",
    display_name: auth.user.email,
  });

  await admin.from("spaces").insert(
    isBusiness
      ? [{ household_id: hh.id, name: "Business", kind: "business" }]
      : [{ household_id: hh.id, name: "Home", kind: "home" }]
  );

  const cats = isBusiness
    ? [
        ...ERPNEXT_EXISTING_CATEGORIES.map((n) => ({ name: n, in_erpnext: true })),
        ...ERPNEXT_NEW_CATEGORIES.map((n) => ({ name: n, in_erpnext: false })),
      ]
    : HOME_CATEGORIES.map((n) => ({ name: n, in_erpnext: false }));

  await admin.from("categories").insert(cats.map((c) => ({ ...c, household_id: hh.id })));

  return NextResponse.json({ ok: true });
}
