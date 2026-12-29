const RAILS = ["Cash", "M-Pesa", "Credit"];

export function PaymentsSection() {
  return (
    <section id="payments" className="border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
        <h2 className="max-w-xl text-display-sm font-semibold text-balance text-foreground">
          Built for how Kenya actually pays
        </h2>
        <p className="mt-4 max-w-xl text-body-md text-muted-foreground">
          One sale can split across cash, M-Pesa, and credit — because that&apos;s
          how a real transaction at the counter usually goes.
        </p>

        <div className="mt-14 flex flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-10">
          <div className="flex gap-3">
            {RAILS.map((rail) => (
              <span
                key={rail}
                className="rounded-full border border-border bg-card px-5 py-2 text-body-sm font-medium text-foreground"
              >
                {rail}
              </span>
            ))}
          </div>

          <div
            aria-hidden="true"
            className="h-6 w-px bg-border sm:h-px sm:w-10"
          />

          <div className="w-full max-w-xs rounded-md border border-border bg-card p-5">
            <p className="text-caption text-muted-foreground">
              Sale #SA-00142 — KES 3,000
            </p>
            <div className="mt-2 space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-body-xs text-muted-foreground">
                  Cash
                </span>
                <span className="font-mono text-body-sm tabular-nums text-foreground">
                  KES 1,500
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-body-xs text-muted-foreground">
                  Credit — David M.
                </span>
                <span className="font-mono text-body-sm tabular-nums text-foreground">
                  KES 1,500
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
