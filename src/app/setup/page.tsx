"use client";
import { useEffect, useState } from "react";
import { CURRENCIES, LANGUAGES } from "@/lib/constants";

export default function Setup() {
  const [name, setName] = useState("");
  const [isBusiness, setIsBusiness] = useState(false);
  const [language, setLanguage] = useState("en");
  const [currency, setCurrency] = useState("AED");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [another, setAnother] = useState(false);

  useEffect(() => {
    setAnother(new URLSearchParams(location.search).get("new") === "1");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/household", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, isBusiness, language, currency }),
    });
    if (!res.ok) {
      setBusy(false);
      return setErr((await res.json()).error ?? "Something went wrong");
    }
    location.href = "/";
  }

  return (
    <main className="mx-auto max-w-sm space-y-5 p-6 pt-[calc(3rem+env(safe-area-inset-top))]">
      <h1>{another ? "Add another house or business" : "Set up your household"}</h1>
      <form onSubmit={submit} className="space-y-3">
        <input
          className="input"
          placeholder="Name, for example Beach house or Workshop"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <label className="card flex items-center gap-3">
          <input type="checkbox" checked={isBusiness} onChange={(e) => setIsBusiness(e.target.checked)} />
          <span>
            This is a business
            <span className="muted block">Adds asset tags, suppliers and the ERPNext Excel export.</span>
          </span>
        </label>
        <label className="muted block">Language (cannot be changed later)</label>
        <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <label className="muted block">Default currency (can be changed any time)</label>
        <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button className="btn-primary" disabled={busy}>
          {another ? "Create and switch to it" : "Create household"}
        </button>
        {another && (
          <a href="/" className="btn-outline">
            Cancel
          </a>
        )}
      </form>
      {err && <p className="text-sm text-red-700 dark:text-red-400">{err}</p>}
    </main>
  );
}
