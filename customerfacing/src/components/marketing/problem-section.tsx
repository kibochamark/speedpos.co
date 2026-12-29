import Image from "next/image";

const PAINS = [
  {
    title: "Commission disputes at month-end",
    body: "Nobody agrees what a staff member actually earned once a few sales got refunded or exchanged.",
  },
  {
    title: "Credit that lives in someone's head",
    body: "A customer's tab is a name in a notebook, a WhatsApp message, or a cashier's memory — not a number anyone can audit.",
  },
  {
    title: "A till that never quite adds up",
    body: "Cash is short at close and nobody can say whether it was a mistake, a missed sale, or something worse.",
  },
];

export function ProblemSection() {
  return (
    <section className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
        <div className="grid grid-cols-1 items-center gap-10 sm:grid-cols-2 sm:gap-16">
          <div>
            <h2 className="max-w-xl text-display-sm font-semibold text-balance text-foreground">
              You&apos;re already doing this math. By hand.
            </h2>
            <p className="mt-4 max-w-md text-body-md text-muted-foreground">
              It&apos;s the same reconciling every shop owner already does at
              close — just not anywhere that scales past one person&apos;s
              memory.
            </p>
          </div>
          {/* Photo: Mugabi Owen, Unsplash License (free, no attribution required). */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-border sm:order-last">
            <Image
              src="/images/problem-counter.jpg"
              alt="A shop assistant serving a customer at a small retail counter"
              fill
              sizes="(min-width: 640px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>

        <dl className="mt-16 grid grid-cols-1 gap-x-12 gap-y-10 sm:grid-cols-3">
          {PAINS.map((pain) => (
            <div key={pain.title} className="border-t-2 border-foreground pt-4">
              <dt className="text-body-md font-semibold text-foreground">
                {pain.title}
              </dt>
              <dd className="mt-2 text-body-sm text-muted-foreground">
                {pain.body}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
