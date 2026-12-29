# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Owners, managers, and cashiers at small-to-medium retail and service
businesses in Kenya — electronics shops, phone accessory stalls, salons,
small retailers — often running one or more physical branches with
multiple staff on shift. The primary job: ring up a sale against cash,
M-Pesa, or store credit, without losing track of what's owed to the
business (by a customer) or owed by the business (commission to staff),
and be able to prove, every single night, that the till actually balances.

## Product Purpose

Salio is a multi-tenant point-of-sale platform. It exists to be the one
system of record for a shop's entire money and stock trail — not just the
moment of sale. Success means an owner can trust their own numbers:
commission payable to staff is tracked automatically, customer credit is a
real ledger instead of a notebook, refunds are honest about variance, and
every till is provably reconciled at day's end.

## Positioning

Most POS software stops at "sale recorded." Salio tracks the whole money
trail a real shop actually runs on: staff commission on upsells (accrued
automatically, clawed back honestly on a refund), customer credit as a
running ledger (not a notebook IOU), and a nightly day-close that proves
the till balances — with every mismatch recorded, never silently absorbed.
A competitor selling "fast checkout" cannot truthfully claim this; it
requires the underlying ledger discipline (stock reservations, commission
accrual, credit allocation, day-close reconciliation) to already exist as
real, working system behavior, not a UI layer on top of a simple sales log.

## Operating Context

- Multi-tenant: one company, one or more shops/branches, each with its own
  cash and M-Pesa till.
- Payment rails in active use: CASH, MPESA (M-Pesa, with a manually-typed
  confirmation reference), and CREDIT (a customer's running account).
- Staff work under role-based permissions (owner/admin/manager/cashier/
  stock controller) with per-shop access control — a cashier may be scoped
  to exactly one branch.
- A cart ("Order") is held live while a customer shops, reserving stock
  without touching the real ledger, and expires or parks if abandoned.
- A business day is reconciled per shop, per till (cash/M-Pesa), against
  what was physically counted — not against what the ledger expected.

## Capabilities and Constraints

Confirmed, live backend functionality this marketing surface can
truthfully describe:
- Cart → sale → split payment (cash/M-Pesa/credit) in one flow, including
  serial-tracked (IMEI) stock.
- Staff commission, accrued on upsold lines, automatically clawed back
  (never edited) on a later refund.
- Customer credit: a real running ledger, credit limits with an
  overridable guard, oldest-first repayment allocation.
- Refunds that record the agreed amount, the goods' computed value, and
  the variance between them — never silently absorbed.
- Treasury: expenses, inter-till transfers, and a day-close that forces
  the till's live balance to exactly match what was physically counted,
  with every variance kept on record.
- Full inventory ledger (receipts, write-offs, stock-take adjustments,
  branch-to-branch transfers) underneath the live stock count.
- Role-based permissions with per-branch staff access and a full audit log.

Constraint: this is a backend-proven feature set with a Next.js frontend
only just beginning (a data table, toasts, and this homepage are the first
UI surfaces). No production customers yet — see Evidence on Hand.

## Brand Commitments

- **Name: Salio** (Swahili for "balance") — chosen specifically because
  it's the exact word Kenyans already see daily in M-Pesa balance
  messages ("Salio lako ni..."), and it ties directly to the product's
  core claim: a customer's balance, a staff member's commission balance,
  and the till's own balance, all provably correct. Replaces the
  placeholder name "SpeedPOS" everywhere customer-facing.
- No existing logo, wordmark, or visual identity yet — this homepage is
  the first surface establishing one.

## Evidence on Hand

None yet. No real customer testimonials, logos, case studies, or usage
numbers exist — this is a pre-launch product. The homepage must not
fabricate customer quotes, company logos, user counts, or review scores.
Where social proof would normally go, either omit it or use the product's
own real, demonstrable mechanism (e.g., naming the actual features) rather
than invented numbers.

## Product Principles

1. **The money trail is the product, not a feature of it.** Every surface
   decision should reinforce "we track everything, honestly," not just
   "we're fast at checkout."
2. **Built for how Kenyan shops actually run**, not a generic global POS
   localized after the fact — M-Pesa is a first-class payment rail, not an
   add-on; credit/IOU culture is a real ledger, not an edge case.
3. **Never silently absorb a discrepancy.** Variance, clawback, and
   override are always recorded, never hidden — this is a trust claim the
   product must be able to back up, including on the marketing surface's
   own tone (no overclaiming, no invented proof).
4. **Built for a team, not a solo till.** Multi-branch, multi-role,
   permission-scoped — the product assumes more than one person touches
   the business.
