"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { SalioWordmark } from "./salio-wordmark";

const LINKS = [
  { href: "#mechanism", label: "Features" },
  { href: "#payments", label: "Payments" },
];

export function SiteNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" onClick={() => setOpen(false)}>
          <SalioWordmark />
        </Link>

        <nav className="hidden items-center gap-8 sm:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-nav-link font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 sm:flex">
          <Link
            href="/sign-in"
            className="rounded-full bg-primary px-4 py-2 text-button-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Log in
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex size-9 items-center justify-center rounded-md border border-border text-foreground sm:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {open && (
        <nav className="flex flex-col gap-1 border-t border-border bg-background px-6 py-4 sm:hidden">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-2.5 text-body-sm font-medium text-foreground hover:bg-muted"
            >
              {link.label}
            </a>
          ))}
          <Link
            href="/sign-in"
            onClick={() => setOpen(false)}
            className="mt-2 rounded-full bg-primary px-4 py-2.5 text-center text-button-sm font-semibold text-primary-foreground"
          >
            Log in
          </Link>
        </nav>
      )}
    </header>
  );
}
