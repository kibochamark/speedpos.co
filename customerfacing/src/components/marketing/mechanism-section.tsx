import type { ReactNode } from "react";

function LedgerRow({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "negative" | "positive";
}) {
  return (
    <div className="flex items-baseline justify-between border-b border-border/70 py-2 last:border-b-0">
      <span className="text-body-xs text-muted-foreground">{label}</span>
      <span
        className={`font-mono text-body-sm tabular-nums ${
          tone === "negative"
            ? "text-[var(--toast-error-text)]"
            : tone === "positive"
              ? "text-[var(--success)]"
              : "text-foreground"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function CommissionVisual() {
  return (
    <div className="rounded-md border border-border bg-card p-5">
      <p className="text-caption text-muted-foreground">Sale #SA-00142</p>
      <div className="mt-2">
        <LedgerRow label="Commission accrued" value="+KES 200" tone="positive" />
        <LedgerRow
          label="Refund — 1 of 2 units"
          value="KES 1,000 back"
        />
        <LedgerRow label="Clawback posted" value="−KES 100" tone="negative" />
      </div>
      <p className="mt-3 text-caption text-muted-foreground">
        The original accrual is never edited — the clawback is its own line.
      </p>
    </div>
  );
}

function CreditVisual() {
  return (
    <div className="rounded-md border border-border bg-card p-5">
      <p className="text-caption text-muted-foreground">
        Customer statement — David M.
      </p>
      <div className="mt-2">
        <LedgerRow label="Credit limit" value="KES 50,000" />
        <LedgerRow label="Balance owed" value="KES 18,400" />
        <LedgerRow
          label="Repayment applied"
          value="Oldest sale first"
        />
      </div>
      <p className="mt-3 text-caption text-muted-foreground">
        A real running ledger — not a name crossed out in a notebook.
      </p>
    </div>
  );
}

function DayCloseVisual() {
  return (
    <div className="rounded-md border border-border bg-card p-5">
      <p className="text-caption text-muted-foreground">
        Day close — Main Shop, cash till
      </p>
      <div className="mt-2">
        <LedgerRow label="Expected" value="KES 2,000" />
        <LedgerRow label="Counted" value="KES 1,900" />
        <LedgerRow label="Variance" value="−KES 100 (noted)" tone="negative" />
      </div>
      <p className="mt-3 text-caption text-muted-foreground">
        Tomorrow opens from what was counted, not what was expected.
      </p>
    </div>
  );
}

function BranchVisual() {
  return (
    <div className="rounded-md border border-border bg-card p-5">
      <p className="text-caption text-muted-foreground">Staff access</p>
      <div className="mt-2 space-y-2">
        <div className="flex items-center justify-between rounded-sm bg-muted px-3 py-2">
          <span className="text-body-xs text-foreground">Main Shop</span>
          <span className="text-caption text-muted-foreground">
            Faith, Brian, Owuor
          </span>
        </div>
        <div className="flex items-center justify-between rounded-sm bg-muted px-3 py-2">
          <span className="text-body-xs text-foreground">Branch B</span>
          <span className="text-caption text-muted-foreground">
            Caro, Owuor
          </span>
        </div>
      </div>
      <p className="mt-3 text-caption text-muted-foreground">
        Access is scoped per shop — a cashier sees only where they work.
      </p>
    </div>
  );
}

const ITEMS: { heading: string; body: string; visual: ReactNode }[] = [
  {
    heading: "Commission that survives a refund",
    body: "Upsell commission accrues automatically when a sale completes. If the sale is later refunded, the commission is clawed back honestly on its own line — the original accrual is never quietly edited.",
    visual: <CommissionVisual />,
  },
  {
    heading: "Credit that's a ledger, not a notebook",
    body: "Customers who buy on credit get a real running account: a limit, a balance, and repayments allocated to the oldest unpaid sale first — the same rule every shopkeeper already uses with a pen.",
    visual: <CreditVisual />,
  },
  {
    heading: "A till that proves itself every night",
    body: "Closing the day compares what the ledger expected against what was physically counted. A mismatch isn't hidden or forced to zero — it's recorded as a variance, and tomorrow starts from the real count.",
    visual: <DayCloseVisual />,
  },
  {
    heading: "One business, as many shops as you open",
    body: "Every branch has its own till and its own staff. Access is granted per shop, so a cashier at Branch B never sees Main Shop's drawer — and an owner sees everything, everywhere.",
    visual: <BranchVisual />,
  },
];

export function MechanismSection() {
  return (
    <section id="mechanism" className="border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
        <h2 className="max-w-xl text-display-sm font-semibold text-balance text-foreground">
          The mechanism behind the claim
        </h2>
        <p className="mt-4 max-w-xl text-body-md text-muted-foreground">
          Not marketing language — the actual rules the ledger runs on.
        </p>

        <div className="mt-16 flex flex-col gap-16">
          {ITEMS.map((item, i) => (
            <div
              key={item.heading}
              className={`grid grid-cols-1 items-center gap-8 sm:grid-cols-2 sm:gap-12 ${
                i % 2 === 1 ? "sm:[&>*:first-child]:order-2" : ""
              }`}
            >
              <div>
                <h3 className="text-body-xl font-semibold text-foreground">
                  {item.heading}
                </h3>
                <p className="mt-3 text-body-md text-muted-foreground">
                  {item.body}
                </p>
              </div>
              {item.visual}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
