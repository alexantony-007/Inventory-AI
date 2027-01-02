"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

function nextPath() {
  const n = new URLSearchParams(location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export default function LoginForm({ notice }: { notice: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const supabase = supabaseBrowser();
    const next = nextPath();
    const { error } =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
          });
    if (error) return setMsg(error.message);
    if (mode === "up") return setMsg("Check your email to confirm your account, then sign in.");
    location.href = next;
  }

  async function google() {
    const next = nextPath();
    await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
  }

  return (
    <main className="mx-auto max-w-sm space-y-5 p-6 pt-16">
      <div>
        <span className="label-tag">Box 1</span>
        <h1 className="mt-2">Home Inventory</h1>
        <p className="muted">Know what you own, where it is, and when the warranty ends.</p>
        {notice && <p className="card text-sm">{notice}</p>}
      </div>
      <form onSubmit={submit} className="space-y-3">
        <input
          className="input"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="input"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
        />
        <button className="btn-primary">{mode === "in" ? "Sign in" : "Create account"}</button>
      </form>
      <button onClick={google} className="btn-outline">
        Continue with Google
      </button>
      <button className="text-sm underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
      </button>
      {msg && <p className="text-sm text-red-700 dark:text-red-400">{msg}</p>}
    </main>
  );
}
