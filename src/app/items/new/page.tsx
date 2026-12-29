import Link from "next/link";
import ItemForm from "@/components/ItemForm";
import AssemblyBuilder from "@/components/AssemblyBuilder";
import BookScanner from "@/components/BookScanner";
import { requireHousehold } from "@/lib/household";

export default async function NewItem({
  searchParams,
}: {
  searchParams: Promise<{ assembly?: string; toolbox?: string; manual?: string; books?: string }>;
}) {
  const { assembly, toolbox, manual, books } = await searchParams;
  const { supabase, household, householdId } = await requireHousehold();

  const [{ data: cats }, { data: boxes }, { data: spaces }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("household_id", householdId).order("name"),
    supabase.from("boxes").select("id, label").eq("household_id", householdId).order("label"),
    supabase.from("spaces").select("id").eq("household_id", householdId).limit(1),
  ]);

  const mode = books ? "books" : toolbox ? "toolbox" : assembly ? "assembly" : "item";
  const categories = (cats ?? []).map((c: any) => ({ id: c.id, label: c.name }));
  const boxList = (boxes ?? []).map((b: any) => ({ id: b.id, label: b.label }));
  const spaceId = spaces?.[0]?.id ?? null;

  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      className={`flex-1 rounded-lg px-2 py-2 text-center text-sm ${
        on ? "bg-ink font-medium text-onink" : "border border-line bg-surface"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <main className="page">
      <h1>{mode === "books" ? "Add books" : mode === "toolbox" ? "Add toolbox" : mode === "assembly" ? "Add assembly" : "Add item"}</h1>
      <div className="flex gap-2">
        {tab("/items/new", "Item", mode === "item")}
        {tab("/items/new?assembly=1", "Assembly", mode === "assembly")}
        {tab("/items/new?toolbox=1", "Toolbox", mode === "toolbox")}
        {tab("/items/new?books=1", "Books", mode === "books")}
      </div>
      <p className="muted">
        {mode === "books"
          ? "Photos of shelves or stacks. Every book is saved as its own item."
          : mode === "toolbox"
          ? "A toolbox with its tools. Each wrench or socket is saved as its own item."
          : mode === "assembly"
          ? "One item made of parts, like a custom PC. Upload photos of the parts and bills and I will build the list."
          : "A single item, like a TV."}
      </p>

      {mode === "books" ? (
        <BookScanner householdId={householdId} categories={categories} boxes={boxList} spaceId={spaceId} />
      ) : mode === "assembly" && !manual ? (
        <>
          <AssemblyBuilder
            householdId={householdId}
            isBusiness={household.is_business}
            defaultCurrency={household.default_currency}
            categories={categories}
            boxes={boxList}
            spaceId={spaceId}
          />
          <p className="text-sm">
            <Link className="underline" href="/items/new?assembly=1&manual=1">
              Add the parts by hand instead
            </Link>
          </p>
        </>
      ) : (
        <ItemForm
          key={mode}
          householdId={householdId}
          isBusiness={household.is_business}
          defaultCurrency={household.default_currency}
          categories={categories}
          boxes={boxList}
          spaceId={spaceId}
          isAssembly={mode === "assembly"}
          isToolbox={mode === "toolbox"}
        />
      )}
    </main>
  );
}
