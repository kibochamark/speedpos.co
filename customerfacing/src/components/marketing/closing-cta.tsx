import Link from "next/link";

export function ClosingCta() {
  return (
    <section className="border-t border-border bg-primary text-primary-foreground">
      <div className="mx-auto max-w-3xl px-6 py-20 text-center sm:py-28">
        <h2 className="text-display-sm font-semibold text-balance sm:text-display-md">
          Salio lako ni sawa.
        </h2>
        <p className="mt-4 text-body-lg text-primary-foreground/80">
          Your shop&apos;s balance, every day, down to the shilling — not just
          the sale.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/sign-in"
            className="w-full rounded-full bg-background px-6 py-3 text-center text-button-md font-semibold text-foreground transition-opacity hover:opacity-90 sm:w-auto"
          >
            Log in
          </Link>
          <a
            href="#mechanism"
            className="w-full rounded-full border border-primary-foreground/30 px-6 py-3 text-center text-button-md font-semibold text-primary-foreground transition-colors hover:bg-primary-foreground/10 sm:w-auto"
          >
            See how it works
          </a>
        </div>
      </div>
    </section>
  );
}
