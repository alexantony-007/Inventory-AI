import LabelMaker from "@/components/LabelMaker";
import { requireHousehold } from "@/lib/household";

export default async function Labels() {
  const { householdId } = await requireHousehold();
  return (
    <main className="page">
      <h1>Print QR labels</h1>
      <LabelMaker householdId={householdId} />
    </main>
  );
}
