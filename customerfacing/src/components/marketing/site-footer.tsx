import Link from "next/link";
import { SalioWordmark } from "./salio-wordmark";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <SalioWordmark />
          <p className="mt-2 max-w-xs text-body-xs text-muted-foreground">
            Salio — Swahili for &ldquo;balance&rdquo;. Point of sale for
            Kenyan shops, built on the whole money trail.
          </p>
        </div>
        <div className="flex items-center gap-6">
          <Link
            href="/sign-in"
            className="rounded-full border border-border px-4 py-2 text-button-sm font-semibold text-foreground hover:bg-muted"
          >
            Log in
          </Link>
        </div>
      </div>
      <div className="border-t border-border px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-caption text-muted-foreground">
            © {new Date().getFullYear()} Salio.
          </p>
          <div className="flex items-center gap-4">
            <Link
              href="/terms"
              className="text-caption font-medium text-muted-foreground hover:text-foreground"
            >
              Terms of Service
            </Link>
            <Link
              href="/privacy"
              className="text-caption font-medium text-muted-foreground hover:text-foreground"
            >
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
