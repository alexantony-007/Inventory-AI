import Link from "next/link";

const features = [
  {
    title: "Photo in, details out",
    text: "Photograph an item and its sticker. The model, serial number and specs are read for you, and the rest is looked up online.",
  },
  {
    title: "Bills and warranty alerts",
    text: "Snap the bill or an Amazon order screenshot. The date, price and warranty are filled in, and you get an alert before it ends.",
  },
  {
    title: "Find anything, fast",
    text: "Print QR labels for your boxes and shelves. Scan one to see what is inside, or search to see where something is.",
  },
  {
    title: "Many items, one photo",
    text: "Line up books, tools or Wi-Fi access points and take one photo. Each one is saved as its own item.",
  },
  {
    title: "Build lists for things you assemble",
    text: "Upload the part boxes and bills of a custom PC. The parts list is built for you, each part keeping its own bill.",
  },
  {
    title: "A wardrobe for the whole family",
    text: "Cut-out photos of every piece of clothing, sorted into closets for each person. Ask for outfit ideas for any event. Kids only see their own.",
  },
  {
    title: "For home or for business",
    text: "Keep several houses and workshops in one login. Businesses get asset tags and an Excel export for ERPNext.",
  },
];

const steps = [
  { n: "1", title: "Take photos", text: "The item, its sticker, the bill. Or a whole shelf." },
  { n: "2", title: "Check the list", text: "Everything is filled in. You fix anything that looks wrong." },
  { n: "3", title: "Find it later", text: "Search, scan a label, or wait for the warranty alert." },
];

export default function Landing({
  approvalRequired,
  githubUrl,
}: {
  approvalRequired: boolean;
  githubUrl: string | null;
}) {
  const deploy = githubUrl ? `https://vercel.com/new/clone?repository-url=${encodeURIComponent(githubUrl)}` : null;
  return (
    <main className="mx-auto max-w-3xl space-y-14 px-5 pb-16 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2 font-semibold">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 8 12 3 3 8v8l9 5 9-5z" />
            <path d="m3 8 9 5 9-5M12 13v8" />
          </svg>
          Home Inventory
        </span>
        <Link href="/login" className="btn-small">
          Sign in
        </Link>
      </header>

      <section className="grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <span className="label-tag">Free and open source</span>
          <h1 className="!text-4xl !leading-[1.3] md:!text-5xl md:!leading-[1.3]">
            Know what you own, where it is, and{" "}
            <span className="rounded bg-tape px-1.5 text-[#1C2530] [-webkit-box-decoration-break:clone] [box-decoration-break:clone]">
              when the warranty ends.
            </span>
          </h1>
          <p className="text-lg text-ink/70">
            From tools and TVs to T-shirts. Take a photo and Home Inventory reads the model and serial number, files the
            bill, and tells you which box it lives in. Clothes get their own family wardrobe.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="btn-primary !w-auto">
              Sign in
            </Link>
            {githubUrl && (
              <a href={githubUrl} className="btn-outline !w-auto" target="_blank" rel="noreferrer">
                Get the code on GitHub
              </a>
            )}
          </div>
          {approvalRequired && (
            <p className="muted">
              This site is private. New people sign up, then wait for the admin to approve them. Requests that are not
              approved within 24 hours expire.
            </p>
          )}
        </div>

        {/* A labelled box with a QR code and a warranty tag */}
        <svg viewBox="0 0 320 300" className="mx-auto w-full max-w-xs" role="img" aria-label="A storage box with a QR label and a warranty tag">
          <rect x="30" y="110" width="260" height="150" rx="14" fill="rgb(var(--surface))" stroke="rgb(var(--line))" strokeWidth="2" />
          <rect x="22" y="78" width="276" height="48" rx="12" fill="#F0B429" />
          <rect x="140" y="92" width="40" height="14" rx="7" fill="rgb(var(--ink))" opacity="0.85" />
          <rect x="58" y="146" width="96" height="96" rx="8" fill="#fff" stroke="rgb(var(--line))" />
          {[
            [68, 156, 30], [112, 156, 30], [68, 200, 30], [104, 196, 8], [118, 196, 8], [132, 208, 14], [104, 214, 8],
            [118, 222, 12], [74, 206, 0], [136, 186, 8], [104, 176, 8],
          ].map(([x, y, w], i) =>
            w ? <rect key={i} x={x} y={y} width={w} height={w > 14 ? w : 8} rx="2" fill="#1C2530" /> : null
          )}
          <rect x="72" y="170" width="16" height="16" rx="2" fill="#fff" />
          <rect x="126" y="170" width="16" height="16" rx="2" fill="#fff" />
          <rect x="72" y="214" width="16" height="16" rx="2" fill="#fff" />
          <rect x="176" y="152" width="96" height="14" rx="7" fill="rgb(var(--ink))" opacity="0.85" />
          <rect x="176" y="178" width="70" height="10" rx="5" fill="rgb(var(--ink))" opacity="0.35" />
          <rect x="176" y="198" width="82" height="10" rx="5" fill="rgb(var(--ink))" opacity="0.35" />
          <g transform="rotate(8 262 70)">
            <rect x="214" y="30" width="92" height="44" rx="10" fill="#2F6B4F" />
            <text x="260" y="50" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">WARRANTY</text>
            <text x="260" y="65" textAnchor="middle" fontSize="12" fill="#fff">until 2029</text>
          </g>
        </svg>
      </section>

      <section className="space-y-5">
        <h2 className="!text-2xl">What it does for you</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {features.map((f) => (
            <div key={f.title} className="card space-y-1">
              <h3 className="font-semibold">{f.title}</h3>
              <p className="muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="!text-2xl">How it works</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className="card space-y-1">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink font-semibold text-onink">{s.n}</span>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <h2 className="!text-2xl">Use it your way</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card space-y-2">
            <h3 className="font-semibold">Use this site</h3>
            <p className="muted">
              {approvalRequired
                ? "Create an account and ask for access. The admin approves each person."
                : "Create a free account and start adding things."}
            </p>
            <Link href="/login" className="btn-primary">
              Sign in or create an account
            </Link>
          </div>
          <div className="card space-y-2">
            <h3 className="font-semibold">Run your own copy</h3>
            <p className="muted">
              It is free and open source. Put it on your own free Vercel and Supabase accounts, and your data stays
              yours.
            </p>
            {githubUrl ? (
              <div className="flex flex-col gap-2">
                <a href={githubUrl} target="_blank" rel="noreferrer" className="btn-outline">
                  Download from GitHub
                </a>
                {deploy && (
                  <a href={deploy} target="_blank" rel="noreferrer" className="btn-small">
                    Deploy to Vercel
                  </a>
                )}
              </div>
            ) : (
              <p className="muted">The code link will appear here once the site owner adds it.</p>
            )}
          </div>
        </div>
      </section>

      <footer className="muted border-t border-line pt-5">
        Home Inventory. Free and open source under the MIT licence.
        {githubUrl && (
          <>
            {" "}
            <a href={githubUrl} className="underline" target="_blank" rel="noreferrer">
              Source code
            </a>
          </>
        )}
      </footer>
    </main>
  );
}
