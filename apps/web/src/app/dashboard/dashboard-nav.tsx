"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * The dashboard's navigation: a dark rounded bar across the top, the same as
 * the menu on onusclub.com, so the app reads as the product the owner just
 * saw on the website. It replaced a 260 px dark sidebar plus a search field
 * and café switcher that did nothing, which made every page feel busier than
 * the mockup on the site.
 *
 * The everyday pages are in the bar; the account menu says hello and holds
 * sign out. On a phone, a menu
 * button opens all of them: before this there was no navigation at all below
 * the md breakpoint, because the sidebar was simply hidden.
 */

interface Item {
  href: string;
  label: string;
}

// Analytics is not here either: it is "View more details" on the Overview.
// "Scan" is not here on purpose: it is the big button at the top of the
// Overview, one tap from the first screen, and the scan page links back.
const MAIN: Item[] = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/customers", label: "Customers" },
  { href: "/dashboard/messages", label: "Campaigns" },
  { href: "/dashboard/card-builder", label: "Card" },
];

// All cards, Team and Settings are hidden from the menu for now (the owner's
// call, December 2026: they will be rebuilt later). The pages still exist at
// their URLs, and the email-health banner still links to Settings.
const MORE: Item[] = [];

function isActive(pathname: string, href: string): boolean {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
}

async function signOut(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login";
}

export function DashboardNav({
  businessName,
  userName,
  email,
  isPlatformAdmin,
}: {
  businessName: string;
  /** The signed-in person's name, for "Hello, …". Null for older accounts. */
  userName: string | null;
  email: string;
  isPremium: boolean;
  isPlatformAdmin: boolean;
}): JSX.Element {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // First name for the greeting; the café name when the account has none.
  const hello = userName?.trim().split(/\s+/)[0] || businessName;
  const initials =
    hello
      .split(/\s+/)
      .map((s) => s[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "OC";

  // Close menus on navigation, outside click and Escape.
  useEffect(() => {
    setMenu(false);
    setMobile(false);
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);



  return (
    <header className="sticky top-0 z-40 px-4 pt-3 sm:pt-4">
      <nav
        aria-label="Dashboard"
        className="mx-auto flex max-w-[1180px] items-center justify-between gap-3 rounded-full bg-brand-green py-2 pl-3 pr-2 text-brand-cream shadow-[0_14px_40px_-18px_rgba(13,28,19,0.6)] ring-1 ring-brand-cream/10"
      >
        <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5" aria-label="OnUsClub overview">
          <Image
            src="/auth/logo.png"
            alt=""
            width={40}
            height={40}
            className="h-9 w-9 rounded-full bg-brand-cream object-contain"
            priority
          />
          <span className="hidden text-[17px] font-bold tracking-tight sm:inline" aria-label="OnUsClub">On Us <span className="font-medium opacity-75">Club</span></span>
        </Link>

        <div className="hidden items-center gap-0.5 lg:flex">
          {MAIN.map((t) => {
            const on = isActive(pathname, t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`rounded-full px-4 py-2 text-[14.5px] transition-colors ${
                  on ? "bg-brand-cream/15 font-semibold text-brand-cream" : "text-brand-cream/75 hover:bg-brand-cream/10 hover:text-brand-cream"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {/* Account menu: everything used once in a while. */}
          <div ref={menuRef} className="relative hidden lg:block">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              title={email}
              className="flex items-center gap-2 rounded-full border border-brand-cream/20 py-1.5 pl-1.5 pr-3 text-[14px] font-semibold transition-colors hover:border-brand-cream/50"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-gold text-[11px] font-bold text-brand-green">
                {initials}
              </span>
              <span className="max-w-[180px] truncate">
                <span className="font-normal text-brand-cream/70">Hello, </span>
                {hello}
              </span>
              <svg viewBox="0 0 20 20" fill="none" className={`h-4 w-4 transition-transform ${menu ? "rotate-180" : ""}`} aria-hidden>
                <path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {menu ? (
              <div
                role="menu"
                className="absolute right-0 top-[calc(100%+10px)] w-64 rounded-3xl bg-brand-green p-2 text-brand-cream shadow-xl ring-1 ring-brand-cream/10"
              >
                <p className="truncate px-4 pb-0.5 pt-2 text-[14px] font-semibold">{businessName}</p>
                <p className="truncate px-4 pb-2 text-[12px] text-brand-cream/60">{email}</p>
                {MORE.map((t) => (
                  <Link
                    key={t.href}
                    href={t.href}
                    role="menuitem"
                    className={`block rounded-2xl px-4 py-3 text-[14px] hover:bg-brand-cream/10 ${
                      isActive(pathname, t.href) ? "font-semibold" : ""
                    }`}
                  >
                    {t.label}
                  </Link>
                ))}
                {isPlatformAdmin ? (
                  <Link href="/admin" role="menuitem" className="block rounded-2xl px-4 py-3 text-[14px] text-amber-300 hover:bg-brand-cream/10">
                    Platform admin
                  </Link>
                ) : null}
                <div className="my-1 h-px bg-brand-cream/10" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void signOut()}
                  className="block w-full rounded-2xl px-4 py-3 text-left text-[14px] text-brand-cream/80 hover:bg-brand-cream/10"
                >
                  Sign out
                </button>
              </div>
            ) : null}
          </div>

          {/* Phone and tablet: one button opens everything. */}
          <button
            type="button"
            aria-label={mobile ? "Close menu" : "Open menu"}
            aria-expanded={mobile}
            onClick={() => setMobile((o) => !o)}
            className="grid h-10 w-10 place-items-center rounded-full bg-brand-cream/10 lg:hidden"
          >
            <span className="relative block h-3 w-4">
              <span className={`absolute left-0 h-[1.5px] w-4 bg-brand-cream transition-all ${mobile ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute left-0 top-1.5 h-[1.5px] w-4 bg-brand-cream transition-opacity ${mobile ? "opacity-0" : ""}`} />
              <span className={`absolute left-0 h-[1.5px] w-4 bg-brand-cream transition-all ${mobile ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
      </nav>

      {mobile ? (
        <div className="mx-auto mt-2 max-w-[1180px] rounded-3xl bg-brand-green p-3 text-brand-cream shadow-xl lg:hidden">
          <p className="truncate px-4 pb-0.5 pt-1 text-[16px] font-semibold">Hello, {hello} 👋</p>
          <p className="truncate px-4 pb-1 text-[12px] text-brand-cream/60">
            {businessName} · {email}
          </p>
          {[...MAIN, ...MORE].map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={isActive(pathname, t.href) ? "page" : undefined}
              className={`block rounded-2xl px-4 py-3 text-[16px] hover:bg-brand-cream/10 ${
                isActive(pathname, t.href) ? "bg-brand-cream/10 font-semibold" : ""
              }`}
            >
              {t.label}
            </Link>
          ))}
          {isPlatformAdmin ? (
            <Link href="/admin" className="block rounded-2xl px-4 py-3 text-[16px] text-amber-300 hover:bg-brand-cream/10">
              Platform admin
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-2 w-full rounded-full border border-brand-cream/25 py-3 text-center text-[15px] font-semibold"
          >
            Sign out
          </button>
        </div>
      ) : null}
    </header>
  );
}
