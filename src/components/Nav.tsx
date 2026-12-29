"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const icons = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </>
  ),
  items: (
    <>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <circle cx="4" cy="6" r="1" />
      <circle cx="4" cy="12" r="1" />
      <circle cx="4" cy="18" r="1" />
    </>
  ),
  add: <path d="M12 5v14M5 12h14" />,
  boxes: (
    <>
      <path d="M21 8 12 3 3 8v8l9 5 9-5z" />
      <path d="m3 8 9 5 9-5M12 13v8" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
};

const HIDDEN = ["/login", "/setup", "/offline"];

export default function Nav() {
  const path = usePathname();
  if (HIDDEN.some((p) => path.startsWith(p))) return null;

  const tabs = [
    { href: "/", label: "Home", icon: icons.home, on: path === "/" },
    {
      href: "/items",
      label: "Items",
      icon: icons.items,
      on: path === "/items" || (path.startsWith("/items/") && !path.startsWith("/items/new")),
    },
    { href: "/items/new", label: "Add", icon: icons.add, on: path.startsWith("/items/new"), add: true },
    { href: "/boxes", label: "Boxes", icon: icons.boxes, on: path.startsWith("/boxes") },
    {
      href: "/settings",
      label: "Settings",
      icon: icons.settings,
      on: path.startsWith("/settings") || path.startsWith("/reports"),
    },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around px-1">
        {tabs.map((t) => (
          <li key={t.href} className="flex-1">
            <Link
              href={t.href}
              aria-current={t.on ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                t.on ? "text-ink" : "text-ink/55"
              }`}
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                  t.add ? "bg-ink text-onink" : t.on ? "bg-tape text-[#1C2530]" : ""
                }`}
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {t.icon}
                </svg>
              </span>
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
