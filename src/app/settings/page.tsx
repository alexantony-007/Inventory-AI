import Link from "next/link";
import MembersPanel from "@/components/MembersPanel";
import CurrencyPicker from "@/components/CurrencyPicker";
import PushToggle from "@/components/PushToggle";
import InstallApp from "@/components/InstallApp";
import ThemeToggle from "@/components/ThemeToggle";
import HouseList from "@/components/HouseList";
import AiKeyPanel from "@/components/AiKeyPanel";
import { isAdmin } from "@/lib/access";
import { requireHousehold } from "@/lib/household";

export default async function Settings() {
  const { supabase, user, role, household, householdId, households, canCreate } = await requireHousehold();
  const { data: members } = await supabase
    .from("members")
    .select("user_id, role, display_name")
    .eq("household_id", householdId);

  return (
    <main className="page">
      <h1>Settings</h1>

      <section className="space-y-2">
        <h2>Your houses</h2>
        <HouseList households={households} activeId={householdId} canCreate={canCreate} />
      </section>

      <section className="space-y-2">
        <h2>Appearance</h2>
        <ThemeToggle />
      </section>

      <section className="space-y-2">
        <h2>Install the app</h2>
        <InstallApp />
      </section>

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
        <h2>Claude API key</h2>
        <AiKeyPanel />
      </section>

      {isAdmin(user) && (
        <section className="space-y-2">
          <h2>Admin</h2>
          <Link href="/admin/access" className="btn-outline">
            Access requests
          </Link>
        </section>
      )}

      <section className="space-y-2">
        <h2>Alerts</h2>
        <PushToggle />
      </section>

      {role === "owner" && (
        <>
          <section className="space-y-2">
            <h2>Default currency for {household.name}</h2>
            <CurrencyPicker householdId={householdId} current={household.default_currency} />
          </section>
          <section className="space-y-2">
            <h2>Accounts in {household.name}</h2>
            <MembersPanel members={members ?? []} myId={user.id} />
          </section>
        </>
      )}

      <form action="/auth/signout" method="post">
        <button className="btn-outline">Sign out</button>
      </form>
    </main>
  );
}
