import Link from "next/link";
import Nav from "@/components/Nav";
import ItemForm from "@/components/ItemForm";
import { requireHousehold } from "@/lib/household";

export default async function NewItem({
  searchParams,
}: {
  searchParams: Promise<{ assembly?: string; toolbox?: string }>;
}) {
  const { assembly, toolbox } = await searchParams;
  const { supabase, household, householdId } = await requireHousehold();

  const [{ data: cats }, { data: boxes }, { data: spaces }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("household_id", householdId).order("name"),
    supabase.from("boxes").select("id, label").eq("household_id", householdId).order("label"),
    supabase.from("spaces").select("id").eq("household_id", householdId).limit(1),
  ]);

  const mode = toolbox ? "toolbox" : assembly ? "assembly" : "item";
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      className={`flex-1 rounded-lg px-2 py-2 text-center text-sm ${
        on ? "bg-ink font-medium text-paper" : "border border-line bg-surface"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <main className="page">
      <h1>{mode === "toolbox" ? "Add toolbox" : mode === "assembly" ? "Add assembly" : "Add item"}</h1>
      <div className="flex gap-2">
        {tab("/items/new", "Item", mode === "item")}
        {tab("/items/new?assembly=1", "Assembly", mode === "assembly")}
        {tab("/items/new?toolbox=1", "Toolbox", mode === "toolbox")}
      </div>
      <p className="muted">
        {mode === "toolbox"
          ? "A toolbox with its tools. Each wrench or socket is saved as its own item."
          : mode === "assembly"
          ? "One item made of parts, like a custom PC. Add the parts after saving."
          : "A single item, like a TV."}
      </p>
      <ItemForm
        key={mode}
        householdId={householdId}
        isBusiness={household.is_business}
        defaultCurrency={household.default_currency}
        categories={(cats ?? []).map((c: any) => ({ id: c.id, label: c.name }))}
        boxes={(boxes ?? []).map((b: any) => ({ id: b.id, label: b.label }))}
        spaceId={spaces?.[0]?.id ?? null}
        isAssembly={mode === "assembly"}
        isToolbox={mode === "toolbox"}
      />
      <Nav />
    </main>
  );
}
