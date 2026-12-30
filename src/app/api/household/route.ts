import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { ACTIVE_COOKIE, ACTIVE_COOKIE_OPTIONS } from "@/lib/household";
import { getAccess } from "@/lib/access";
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

  const { count: memberCount } = await admin
    .from("members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id);
  const access = await getAccess(auth.user, (memberCount ?? 0) > 0);
  if (!access.allowed) return NextResponse.json({ error: "Your access has not been approved yet." }, { status: 403 });

  // A person can own many houses. A sub-account (member only) cannot create new ones.
  const { data: mine } = await admin.from("members").select("role").eq("user_id", auth.user.id);
  if (mine?.length && !mine.some((m) => m.role === "owner"))
    return NextResponse.json({ error: "Only an owner can add another house" }, { status: 403 });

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

  // Switch to the new house right away
  const res = NextResponse.json({ ok: true, id: hh.id });
  res.cookies.set(ACTIVE_COOKIE, hh.id, ACTIVE_COOKIE_OPTIONS);
  return res;
}
