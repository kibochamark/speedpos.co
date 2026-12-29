import Link from "next/link";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { HeroLedgers } from "@/components/marketing/hero-ledgers";
import { ProblemSection } from "@/components/marketing/problem-section";
import { MechanismSection } from "@/components/marketing/mechanism-section";
import { PaymentsSection } from "@/components/marketing/payments-section";
import { ClosingCta } from "@/components/marketing/closing-cta";

export default function Home() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteNav />

      <main>
        <section className="bg-background">
          <div className="mx-auto max-w-6xl px-6 pt-16 pb-20 text-center sm:pt-24 sm:pb-28">
            <h1 className="mx-auto max-w-3xl text-display-sm font-semibold text-balance text-foreground sm:text-display-md lg:text-display-lg">
              Every shilling, accounted for — not just the sale.
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-body-lg text-muted-foreground">
              Salio is the point-of-sale system for Kenyan shops that tracks
              the whole money trail: what customers owe, what staff have
              earned, and whether the till actually balances — every single
              night.
            </p>

            <div className="mt-12 sm:mt-16">
              <HeroLedgers />
            </div>

            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:mt-12 sm:flex-row">
              <Link
                href="/sign-in"
                className="w-full rounded-full bg-primary px-6 py-3 text-center text-button-md font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:w-auto"
              >
                Log in
              </Link>
              <a
                href="#mechanism"
                className="w-full rounded-full border border-border px-6 py-3 text-center text-button-md font-semibold text-foreground transition-colors hover:bg-muted sm:w-auto"
              >
                See how it works
              </a>
            </div>
          </div>
        </section>

        <ProblemSection />
        <MechanismSection />
        <PaymentsSection />
        <ClosingCta />
      </main>

      <SiteFooter />
    </div>
  );
}
