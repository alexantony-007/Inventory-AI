import Nav from "@/components/Nav";
import ReportPdf from "@/components/ReportPdf";
import { requireHousehold } from "@/lib/household";

type Tot = Record<string, Record<string, number>>;

function add(t: Tot, currency: string, key: string, v: number) {
  t[currency] ??= {};
  t[currency][key] = (t[currency][key] ?? 0) + v;
}

export default async function Reports() {
  const { supabase, household, householdId } = await requireHousehold();
  const { data } = await supabase
    .from("items")
    .select("id, parent_id, name, purchase_price, currency, purchase_date, is_assembly, categories(name), boxes(label)")
    .eq("household_id", householdId)
    .not("purchase_price", "is", null)
    .order("name");
  const all: any[] = data ?? [];
  // An assembly is left out when its parts carry their own prices (like a custom PC),
  // so the same money is not counted twice. A toolbox priced as a whole is counted once.
  const pricedParents = new Set(all.filter((i) => i.parent_id).map((i) => i.parent_id));
  const items = all.filter((i) => !(i.is_assembly && pricedParents.has(i.id)));

  const overall: Tot = {},
    byCat: Tot = {},
    byBox: Tot = {};
  for (const i of items) {
    const c = i.currency ?? household.default_currency;
    const v = Number(i.purchase_price);
    add(overall, c, "All", v);
    add(byCat, c, i.categories?.name ?? "No category", v);
    add(byBox, c, i.boxes?.label ?? "No box", v);
  }

  const totals = Object.entries(overall).map(([c, o]) => `Total ${c}: ${o.All.toFixed(2)}`);
  const rows = items.map((i) => ({
    name: i.name as string,
    box: (i.boxes?.label ?? "-") as string,
    date: (i.purchase_date ?? "-") as string,
    price: `${Number(i.purchase_price).toFixed(2)} ${i.currency ?? ""}`,
  }));

  const block = (title: string, t: Tot) => (
    <section className="space-y-1">
      <h2>{title}</h2>
      {Object.entries(t).map(([cur, m]) => (
        <div key={cur} className="text-sm">
          <div className="mt-2 font-medium">{cur}</div>
          {Object.entries(m)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <div key={k} className="flex justify-between py-0.5">
                <span>{k}</span>
                <span>{v.toFixed(2)}</span>
              </div>
            ))}
        </div>
      ))}
    </section>
  );

  return (
    <main className="page">
      <h1>Value report</h1>
      <div className="text-lg font-medium">
        {totals.length ? totals.map((t) => <div key={t}>{t}</div>) : <p className="muted">No prices added yet.</p>}
      </div>
      {block("By category", byCat)}
      {block("By box", byBox)}
      <ReportPdf title={`${household.name} inventory`} rows={rows} totals={totals} />
      <Nav />
    </main>
  );
}
