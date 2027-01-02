export default function WardrobeSetupNote() {
  return (
    <p className="card text-sm">
      The wardrobe needs a one-time setup. Run <code>supabase/migrations/003_wardrobe.sql</code> in the Supabase SQL
      Editor, then reload this page.
    </p>
  );
}
