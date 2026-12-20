import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { supabaseServer } from "@/lib/supabase/server";

// Change these column names if your ERPNext import template differs.
// In ERPNext: Data Import, choose the doctype, then Download Template to see the exact names.
const ITEM_COLS = {
  code: "Item Code",
  name: "Item Name",
  group: "Item Group",
  uom: "Default Unit of Measure",
  stock: "Maintain Stock",
  fixed: "Is Fixed Asset",
  category: "Asset Category",
};
const ASSET_COLS = {
  name: "Asset Name",
  item: "Item Code",
  company: "Company",
  category: "Asset Category",
  location: "Location",
  purchase: "Purchase Date",
  avail: "Available-for-use Date",
  amount: "Gross Purchase Amount",
  existing: "Is Existing Asset",
};

// Change these to match your ERPNext. They must already exist there.
const ITEM_GROUP = "Fixed Asset";
const UOM = "Nos";
const DEFAULT_LOCATION = "Main Workshop";
const FALLBACK_CATEGORY = "Other Equipment";

const slug = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export async function GET() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: me } = await supabase
    .from("members")
    .select("role, household_id, households(name, is_business, default_currency)")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  const hh: any = me?.households;
  if (!me || me.role !== "owner" || !hh?.is_business)
    return NextResponse.json({ error: "Only the owner of a business household can export" }, { status: 403 });

  const { data } = await supabase
    .from("items")
    .select(
      "id, parent_id, name, brand, model, purchase_date, purchase_price, currency, asset_tag, supplier_name, is_assembly, categories(name, in_erpnext), boxes(label)"
    )
    .eq("household_id", me.household_id)
    .order("name");
  const everything: any[] = data ?? [];

  // Which rows become ERPNext assets:
  // - An assembly priced as a whole with no priced parts (like a toolbox) is ONE asset,
  //   and its parts (the individual tools) stay in this app only.
  // - Any other assembly (like a custom PC) is skipped, and its priced parts are exported.
  const pricedKids = new Set(
    everything.filter((i) => i.parent_id && i.purchase_price != null).map((i) => i.parent_id)
  );
  const wholeAssemblies = new Set(
    everything
      .filter((i) => i.is_assembly && i.purchase_price != null && !pricedKids.has(i.id))
      .map((i) => i.id)
  );
  const items = everything.filter((i) =>
    i.is_assembly ? wholeAssemblies.has(i.id) : !(i.parent_id && wholeAssemblies.has(i.parent_id))
  );

  const itemRows: any[] = [];
  const assetRows: any[] = [];
  const warnings: any[] = [];
  const missing = new Map<string, string[]>();

  for (const i of items) {
    const code = `${i.asset_tag ? slug(i.asset_tag) : slug(i.name)}-${String(i.id).slice(0, 4).toUpperCase()}`;
    const category = i.categories?.name ?? FALLBACK_CATEGORY;
    const assetName = i.asset_tag ? `${i.name} (${i.asset_tag})` : i.name;

    if (i.categories && !i.categories.in_erpnext) {
      const list = missing.get(category) ?? [];
      list.push(i.name);
      missing.set(category, list);
    }
    if (!i.purchase_date) warnings.push({ Item: i.name, Problem: "No purchase date. ERPNext needs one." });
    if (i.purchase_price == null) warnings.push({ Item: i.name, Problem: "No purchase price. ERPNext needs one." });
    if (i.currency && i.currency !== hh.default_currency)
      warnings.push({
        Item: i.name,
        Problem: `Priced in ${i.currency}, not ${hh.default_currency}. Convert it before importing.`,
      });

    itemRows.push({
      [ITEM_COLS.code]: code,
      [ITEM_COLS.name]: i.name,
      [ITEM_COLS.group]: ITEM_GROUP,
      [ITEM_COLS.uom]: UOM,
      [ITEM_COLS.stock]: 0,
      [ITEM_COLS.fixed]: 1,
      [ITEM_COLS.category]: category,
    });
    assetRows.push({
      [ASSET_COLS.name]: assetName,
      [ASSET_COLS.item]: code,
      [ASSET_COLS.company]: hh.name,
      [ASSET_COLS.category]: category,
      [ASSET_COLS.location]: DEFAULT_LOCATION,
      [ASSET_COLS.purchase]: i.purchase_date ?? "",
      [ASSET_COLS.avail]: i.purchase_date ?? "",
      [ASSET_COLS.amount]: i.purchase_price ?? "",
      [ASSET_COLS.existing]: 1,
      "Supplier Name (not imported)": i.supplier_name ?? "",
      "Box (not imported)": i.boxes?.label ?? "",
    });
  }

  const missingRows: any[] = [...missing.entries()].map(([cat, names]) => ({
    "Create this Asset Category in ERPNext first": cat,
    "Items using it": names.length,
    Examples: names.slice(0, 5).join(", "),
  }));
  if (!missingRows.length)
    missingRows.push({
      "Create this Asset Category in ERPNext first": "None. All categories already exist.",
      "Items using it": 0,
      Examples: "",
    });
  if (!warnings.length) warnings.push({ Item: "None", Problem: "No problems found." });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(itemRows), "1 Items");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(assetRows), "2 Assets");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(missingRows), "Missing categories");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(warnings), "Warnings");

  const buf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="erpnext-assets-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}
