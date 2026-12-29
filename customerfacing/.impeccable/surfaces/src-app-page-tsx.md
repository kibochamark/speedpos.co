---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: []
---

## Scope

Surface: `src/app/page.tsx` (marketing homepage). Mode: Persuade. Audience: Kenyan
retail & service SME owners/managers (phone shops, electronics, salons, small
retailers), often running multiple branches with staff on shift. Job: decide
Salio is worth adopting over a notebook, a basic till app, or a competitor POS.
Proof/content available: the real, live-verified mechanism (commission accrual
+ clawback, customer credit ledger, day-close reconciliation, multi-branch,
RBAC) — no testimonials, logos, or usage numbers exist yet (see PRODUCT.md
"Evidence on Hand"); none may be fabricated. Constraint: no logo/wordmark asset
exists — type the name "Salio" as a wordmark in the existing Inter/550-weight
system. No image generation tool is available in this environment, so this
build is code-led (no comp round, no decision-page dice roll — a structural
concept was decided directly with the user via a structured question in place
of the unavailable decision page, disclosed at the time).

**Correction from a `critique` pass (2026-12-29):** `/sign-in` is a login-only
form — there is no self-serve sign-up or demo-booking flow yet. Every CTA on
this page is honestly scoped to "Log in" until that changes; "Start free" and
"book a demo" were dropped as unbuilt promises rather than fixed by inventing
a fake destination. Revisit this brief's CTA language if/when real sign-up
ships. Pricing is undecided (no evidence on hand) — the nav's committed
"Pricing" item was dropped rather than fabricated; add it back only when real
pricing exists.

## Direction contract

**THESIS:** Most POS marketing pages sell checkout speed with a generic hero +
feature grid. Salio's homepage refuses that: it opens by visibly reconciling
three separate balances — customer credit, staff commission, till cash — into
one proven number, because the product's entire claim is that these three
things are tracked together, honestly, when competitors stop at "sale
recorded."

**OWN-WORLD:** Ink Black (#111111) on Cream (#F3EEE3), Burnt Orange (#D9541E)
as the single active/reconciling accent (now its own `--brand-accent` token,
distinct from the app's `--warning` semantic color even though both resolve
to the same hex today), white cards with hairline borders (`--border:
#8c8578`), 8px card radius / pill radius for actions (never mixed), Inter at
400 body / 550 interactive weight, the existing display scale
(`--text-display-xl/lg/md`) for the hero numbers themselves.

**STORY:** A shop owner lands believing POS software only tracks sales. Within
one viewport they see three balances that look exactly like what they
privately track in a notebook or three different apps, animate into
agreement, and realize Salio is already doing the reconciliation they do by
hand every night. Then, and only then, they're asked to log in — the ask
follows the proof, not the other way around. They can also scroll to see the
real mechanism (commission clawback on refund, oldest-first credit
repayment, day-close variance) proven with concrete numbers further down.

**FIRST VIEWPORT:** Wordmark "Salio" top-left, minimal nav (Features,
Payments, Log in) top-right. Headline stating the thesis in one line ("Every
shilling, accounted for — not just the sale"), subhead below it. Then three
bordered balance cards side-by-side (stacking on mobile) — Customer Credit,
Staff Commission, Till Cash — each showing a live-looking KES figure; a
visible reconciling motion/line draws them together into one "Salio:
balanced" total card, the brand accent marking the proof moment. Primary CTA
("Log in") plus a secondary in-page anchor ("See how it works") sit below
that reconciliation — the ask follows the proof within this same viewport.

**FORM:** "Three Ledgers, One Balance" — ranked #1 of 6 generated structural
candidates (ahead of The Nightly Close, Salio Lako Ni receipt-scroll, The
Notebook Crossed Out, The Shop Floor Day, The Balance Check-In), chosen by the
user directly. seed: none (unavailable) — the live decision page could not be
hosted in this environment; the choice was collected via a structured
question instead, disclosed to the user at the time.

**FINISH:** unreviewed and undocumented is unfinished; this build ends with
the finish review, the verdict, DESIGN.md, and every shipping raster carrying
its provenance.
