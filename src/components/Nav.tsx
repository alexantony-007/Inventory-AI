"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Home" },
  { href: "/items", label: "Items" },
  { href: "/items/new", label: "Add" },
  { href: "/boxes", label: "Boxes" },
  { href: "/settings", label: "Settings" },
];

export default function Nav() {
  const path = usePathname();
  const active = (href: string) =>
    href === "/" ? path === "/" : href === "/items" ? path === "/items" : path.startsWith(href);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl justify-around">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className={`block px-3 py-4 text-sm ${
                active(l.href) ? "border-t-2 border-tape font-semibold" : "text-ink/60"
              }`}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
