import Link from "next/link";
import Nav from "@/components/Nav";
import MembersPanel from "@/components/MembersPanel";
import CurrencyPicker from "@/components/CurrencyPicker";
import PushToggle from "@/components/PushToggle";
import ThemeToggle from "@/components/ThemeToggle";
import { requireHousehold } from "@/lib/household";

export default async function Settings() {
  const { supabase, user, role, household, householdId } = await requireHousehold();
  const { data: members } = await supabase
    .from("members")
    .select("user_id, role, display_name")
    .eq("household_id", householdId);

  return (
    <main className="page">
      <h1>Settings</h1>

      <section className="space-y-2">
        <h2>Reports and exports</h2>
        <Link href="/reports" className="btn-outline">
          Value report and PDF
        </Link>
        {household.is_business && role === "owner" && (
          <a href="/api/export/erpnext" className="btn-outline">
            Download ERPNext Excel
          </a>
        )}
      </section>

      <section className="space-y-2">
        <h2>Appearance</h2>
        <ThemeToggle />
      </section>

      <section className="space-y-2">
        <h2>Alerts</h2>
        <PushToggle />
      </section>

      {role === "owner" && (
        <>
          <section className="space-y-2">
            <h2>Default currency</h2>
            <CurrencyPicker householdId={householdId} current={household.default_currency} />
          </section>
          <section className="space-y-2">
            <h2>Accounts</h2>
            <MembersPanel members={members ?? []} myId={user.id} />
          </section>
        </>
      )}

      <form action="/auth/signout" method="post">
        <button className="btn-outline">Sign out</button>
      </form>
      <Nav />
    </main>
  );
}
