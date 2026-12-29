"use client";
import { useEffect, useState } from "react";

type Mode = "system" | "light" | "dark";

function apply(mode: Mode) {
  const dark =
    mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export default function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("system");

  useEffect(() => {
    const saved = (localStorage.getItem("theme") as Mode | null) ?? "system";
    setMode(saved);
    // In System mode, follow the phone when it switches
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if ((localStorage.getItem("theme") ?? "system") === "system") apply("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function pick(m: Mode) {
    setMode(m);
    localStorage.setItem("theme", m);
    apply(m);
  }

  const options: { m: Mode; label: string }[] = [
    { m: "system", label: "Same as phone" },
    { m: "light", label: "Light" },
    { m: "dark", label: "Dark" },
  ];

  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
      {options.map((o) => (
        <button
          key={o.m}
          type="button"
          role="radio"
          aria-checked={mode === o.m}
          onClick={() => pick(o.m)}
          className={`min-h-12 rounded-xl px-2 text-sm font-medium transition-transform active:scale-[0.98] ${
            mode === o.m ? "bg-ink text-onink" : "border border-line bg-surface"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
