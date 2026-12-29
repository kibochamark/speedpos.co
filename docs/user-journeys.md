# SpeedPOS — User Journeys (Auth → End of Day)

Build-order guide: for each step, which table(s) are touched and why. Table
names match `prisma/schema/*.prisma`. Read top to bottom — this is also the
suggested module build order (see the end of this document).

## 0. Authentication & authorization (every journey starts here)

**Topology: `customerfacing` is the issuer, `speedposservice` is a pure
resource server.** Better Auth is mounted in `customerfacing` (same Postgres,
same `user`/`account`/`session`/`verification`/`jwks` tables) — sign-in is
same-origin from the browser's point of view, an ordinary cookie session.
Calling `speedposservice`'s business API is a separate, cross-origin hop
that needs a bearer JWT (see `customerfacing/src/lib/api.ts`).

| # | Step | Where | Tables | Why |
|---|---|---|---|---|
| 1 | Sign in — `POST /api/auth/sign-in/email` | customerfacing (same-origin) | `user`, `account`, `session` | Better Auth validates the credential and starts a cookie session. |
| 2 | Get a token — `GET /api/auth/token` | customerfacing (same-origin, via the cookie) | `jwks` | Signs a short-lived (15m) JWT with a key customerfacing owns. Stateless from here on. |
| 3 | Resolve claims — at mint (`definePayload`) | customerfacing calls `POST speedposservice/internal/resolve-claims` (shared-secret, not a JWT — there isn't one yet) | `memberships`, `roles`, `role_permissions`, `permission_overrides`, `membership_shops` | Permission logic stays in speedposservice, next to the tables; customerfacing never queries them directly. Maps `user.id` → which company, which shops, which permissions, stamped into the JWT. |
| 4 | Call the business API — e.g. `GET speedposservice/v1/auth/me` | **cross-origin**, bearer JWT attached | *(none — verifies against customerfacing's `/api/auth/jwks`)* | The whole point: no DB query, no network call back to the issuer, just to authorize a request. |

**Never trust `companyId`/`shopId` from a request body or path param** — only
from the verified token. This is the entire tenant boundary.

---

## 1. Owner/Admin — company & team setup (one-time, infrequent)

| # | Step | Tables | Why |
|---|---|---|---|
| 1 | Create company | `companies`, `company_settings` | Tenant root + its defaults (cart hold minutes, commission rate, day cutoff). |
| 2 | Create shop(s) | `shops`, `shop_accounts` (CASH + MPESA rows) | Every shop needs its two money rails to exist before any sale can post a payment. |
| 3 | Invite a teammate | `invitations` | Pending invite, not yet a member. |
| 4 | Teammate accepts | `memberships`, `membership_shops` | Creates the actor every financial/audit record will reference from here on. |
| 5 | Customize a role (optional) | `roles`, `role_permissions` | Clone a system role (`companyId` null) into a company-owned, editable copy. |
| 6 | Grant/revoke an exception | `permission_overrides` | Per-person allow/deny on top of the role. |
| 7 | Set discount rates | `discount_rates` | What a cashier is allowed to apply without an override. |

---

## 2. Stock Controller — getting stock sellable

| # | Step | Tables | Why |
|---|---|---|---|
| 1 | Add a product | `products`, `categories` | Company-level catalog (flat — no variants). `isSerialTracked` decided here. |
| 2 | Add a supplier (optional) | `suppliers` | Source for restocks; not required. |
| 3 | Receive stock (restock) | `purchase_receipts`, `purchase_receipt_lines`, `shop_inventory`, `stock_movements` (`PURCHASE_RECEIPT`) | Line's `unitCost` feeds `Product.averageCost` (moving average). |
| 4 | Intake a serial unit | `stock_units` | Only for `isSerialTracked = true` products; everything else is quantity-only. |
| 5 | Transfer between shops | `stock_transfers`, `stock_transfer_lines`, `shop_inventory` (both shops), `stock_movements` (`TRANSFER_OUT` / `TRANSFER_IN`) | Two shop-local ledger rows for one transfer. |
| 6 | Stock-take correction | `stock_adjustments`, `stock_adjustment_lines`, `shop_inventory`, `stock_movements` (`ADJUSTMENT_IN`/`ADJUSTMENT_OUT`) | Counted vs system quantity, signed by variance. |
| 7 | Damage / write-off / internal use | `stock_movements` (`DAMAGED`/`WRITE_OFF`/`INTERNAL_USE`), `shop_inventory`, `stock_units.status` if serial | Direct ledger exits — no header table needed for a single-line event. |

---

## 3. Cashier — the core POS loop (the primary journey)

| # | Step | Tables | Why |
|---|---|---|---|
| 1 | Start or resume a cart | `orders` (create, or read an `OPEN`/`PENDING` one by shop), `order_lines`, `stock_reservations`, `shop_inventory.quantityReserved` | Stock reserves on the **first line added** — a colleague must be able to pick up this cart without it getting double-sold. |
| 2 | Apply a discount | `discount_rates` (lookup), `order_lines.discountAmount`; beyond preset → `permission_overrides` check | Preset rates are self-serve; anything more needs the override permission. |
| 3 | Upsell a line | `order_lines.isUpsell` / `.soldById` | Attribution recorded now; commission *accrues* later, at payment. |
| 4 | Park awaiting payment | `orders.status = PENDING`, `expiresAt` extended to `pendingHoldMinutes` | Customer stepped out to an M-Pesa agent — longer idle window than an open cart. |
| 5a | **Cancel** (free exit) | `orders.status = CANCELLED`, `stock_reservations` → `RELEASED`, `shop_inventory.quantityReserved--` | No ledger entry anywhere — this is the whole point of reservations not being movements. |
| 5b | **Pay** (split tender) | `sales`, `sale_lines` (frozen snapshot), `stock_reservations` → `CONSUMED`, `shop_inventory` (`onHand--`, `reserved--`), `stock_movements` (`SALE`), `payments` (one row per tender), `shop_account_entries` (per non-credit tender), `customer_ledger_entries` + `customer_accounts.balance++` (if a `CREDIT` tender), `commission_entries` (`ACCRUAL`, upsell lines only), `orders.status = COMPLETED`, `stock_units.status = SOLD` if serial | One transaction; this is the invariant-heaviest step in the whole schema — see transaction boundary #3 in the schema plan. |
| 6 | Walk-in vs. credit customer | `customers`, `customer_accounts` (credit only) | Walk-ins carry no record at all — `orders.customerId` stays null. |
| 7 | Refund (**paid sales only**, point-in-time) | `refunds`, `refund_items`, `stock_movements` (`REFUND_RETURN_IN`, then `REFUND_WRITE_OFF` if not resellable), `shop_inventory`, `payments` (`OUT`), `shop_account_entries` (`OUT`) *or* `customer_ledger_entries` credit if the original sale was `CREDIT`, `commission_entries` (`CLAWBACK`), `sale_lines.refundedQuantity`, `sales.status` | Money (`agreedAmount`) and goods (`disposition`) are decoupled on purpose — see the schema plan. |
| 8 | Credit repayment | `credit_repayments`, `repayment_allocations`, `customer_ledger_entries` (credit), `customer_accounts.balance--`, `payments` (`IN`), `shop_account_entries` (`IN`), `shop_accounts.currentBalance++` | One atomic step: debt down **and** shop balance up — this is the double-entry the business actually described. |

---

## 4. Manager/Owner — end of day (shop-level, no till sessions)

| # | Step | Tables | Why |
|---|---|---|---|
| 1 | Day implicitly open | `day_closes` (status `OPEN`, created lazily on first money movement of the business date) | No till session per cashier — one shared machine. |
| 2 | Record an expense mid-day | `expenses`, `shop_account_entries` (`OUT`), `shop_accounts.currentBalance--` | Cash leaves the drawer for reasons other than a sale. |
| 3 | Bank the day's cash (optional) | `account_transfers`, `shop_account_entries` ×2 (`OUT` on cash, `IN` on bank), `shop_accounts` ×2 | Moves money between the shop's own rails. |
| 4 | Count cash / read M-Pesa | `day_close_accounts` (one row per rail: `openingBalance`, `expectedBalance` computed from `shop_account_entries`, `countedBalance` entered by hand) | Reconciliation is a lookup, not a report — `expectedBalance` is already derivable before anyone counts anything. |
| 5 | Close the day | `day_closes.status = CLOSED`, stamp `dayCloseId` onto that date's `sales` and `shop_account_entries` | Writing into a closed business date must be rejected from here on. |
| 6 | Tomorrow's opening | next day's `day_close_accounts.openingBalance = today's countedBalance` | **Counted**, never expected, carries forward — a shortfall is recorded, not silently absorbed or compounded. |

---

## 5. Owner — commission payout (periodic, not daily)

| # | Step | Tables | Why |
|---|---|---|---|
| 1 | Review accrued commission for a period | `commission_entries` (sum `ACCRUAL` − `CLAWBACK` per membership) | Clawbacks already netted in from any refunds during the period. |
| 2 | Pay it out | `commission_payouts`, `commission_entries.payoutId` / `.status = PAID` | Entries are never deleted or mutated — a payout just closes the book on a batch of them. |

---

## Suggested build order

Each stage is usable on its own before the next begins:

1. **Auth & RBAC** — guard + claim resolution (section 0). Nothing else can be permission-checked without this.
2. **Tenancy & catalog** — Company/Shop/Product CRUD (sections 1-2, steps 1-2). Needed before stock or sales exist.
3. **Inventory** — restock, adjust, transfer, write-off (section 2, steps 3-7). Stock must be real before a cart can reserve it.
4. **Orders → Sales** — the cart lifecycle and payment transaction (section 3). The core of the product.
5. **Refunds & credit** — section 3, steps 7-8. Depends on Sales existing.
6. **Treasury & day close** — section 4. Depends on Payments existing (reads `shop_account_entries`).
7. **Commission** — section 5. Depends on Sales + Refunds (accrual and clawback both already exist as a side effect of steps 4-5; this stage is mostly reporting + payout).
