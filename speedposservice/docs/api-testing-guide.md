# SpeedPOS API Guide — one shop's story, start to finish

This guide follows one person — **Jane**, opening **Jane's Electronics**, a phone and
accessory shop in Nairobi — through every API this project has built, in the order
she'd actually use them. At each stop: *what problem this solves* (in plain words,
not jargon), *the call that solves it*, and *the one thing that trips people up*.

If you're new to the codebase, read this top to bottom once. If you already know the
shape of things, jump to any `##` heading — each one stands on its own.

All calls assume: `customerfacing` on `http://localhost:3001` (sign-up/sign-in,
issues tokens), `speedposservice` on `http://localhost:3000` (everything else,
`/v1/...`). Every call to speedposservice needs `Authorization: Bearer $JWT` and
`Origin: http://localhost:3001` (it's a browser-style client as far as the server's
concerned).

---

## The mental model, in one paragraph

Think of SpeedPOS like a shop's filing cabinet. The top drawer is labeled with
**which company** everything belongs to (Jane's Electronics isn't Bob's Electronics
— nothing ever leaks between them). Inside, folders are labeled by **which shop**
(Jane might have two branches). Every document inside is stamped with **who touched
it** and **when**. A **product** is a page in the catalog describing a thing Jane
sells. **Stock** is tracked two ways at once: a **ledger** (every single stock
movement, forever, never erased — like a bank statement) and a **cache** (today's
balance for each product at each shop — like the number your ATM shows you, which is
just a fast summary of that same statement). Everything else in this guide is a
variation on "who is allowed to add a page to which folder."

---

## 1. Getting in the door — Authentication

A **JWT** here is like a stamped ID badge: it says who you are, which company you
work for, and exactly what you're allowed to do — valid for 15 minutes, then it
expires and you get a new one. The badge is *reprinted*, never edited — so any time
your role or permissions change, you must fetch a fresh one.

```bash
# 1. Jane signs up once (or signs in from then on)
curl -s -c cookies.txt -X POST http://localhost:3001/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -d '{"email":"jane@janeselectronics.co.ke","password":"StrongPass1!","name":"Jane Wanjiru"}'

# 2. Mint a badge
JWT=$(curl -s -b cookies.txt http://localhost:3001/api/auth/token \
  | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).token))")

# 3. Read her own badge back ("whoami")
curl -s http://localhost:3000/v1/auth/me -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
Fresh accounts get back `companyId: null, permissions: []` — a badge, but no
building to use it in yet. That's the very next step.

**The trap:** forgetting to re-mint after anything that changes permissions (joining
a company, a role change). The old badge still "works" for 15 minutes but describes
a person who no longer exists.

---

## 2. Jane's shop is born

One call creates the Company, its Settings, a first Shop, that shop's two money
tills (cash + M-Pesa), and makes Jane its OWNER — all or nothing, in one transaction:

```bash
curl -s -X POST http://localhost:3000/v1/companies \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"name": "Jane'\''s Electronics", "shopName": "CBD Branch", "shopCode": "CBD"}'
```
Response includes `"tokenRefreshRequired": true` — a signal, not a field to read and
move on from. Jane's current badge still says `permissions: []`; she must mint a new
one (step 1, call 2) before anything below will let her in.

*Side door:* a platform admin can run this same provisioning **on Jane's behalf**
(`POST /platform/companies`, a separate secret-gated internal route) for a
"we manage it for you" customer — same result, different starting door. The rest of
this guide assumes Jane does it herself.

---

## 3. Running the company

```bash
# Read it
curl -s http://localhost:3000/v1/companies/me -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"

# Change settings (discount defaults, commission, cart timers...)
curl -s -X PATCH http://localhost:3000/v1/companies/me/settings \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"allowNegativeStock": false}'
```

There's no delete button for a company or a shop — only `status`. Suspending is a
**full lockout**, not just "can't make changes": every endpoint 403s afterward,
including read-only ones, with `code: "COMPANY_SUSPENDED"`. It's a platform-level
action (no self-serve un-suspend) — think of it as a landlord changing the locks, not
a tenant closing up for the day.

---

## 4. Building her team

A **role** is a job description ("CASHIER can ring up sales, not edit the catalog").
An **override** is a sticky note on one specific person's desk ("actually, *this*
cashier can also view reports") — it beats the role's own answer either way.

Before inviting anyone, Jane needs a `roleId` to hand over — two small catalogs
answer "what roles exist" and "what could a role even grant":
```bash
curl -s http://localhost:3000/v1/roles -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
curl -s http://localhost:3000/v1/permissions -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
`GET /v1/roles` returns the five seeded roles every company shares (OWNER, ADMIN,
MANAGER, CASHIER, STOCK_CONTROLLER — `companyId: null`, `isSystem: true`) plus any
role Jane's own company later creates for itself. `GET /v1/permissions` is the full,
company-independent catalog those roles are built from — the same 28 keys you'll
recognize throughout this guide (`stock.receive`, `audit.view`, ...).

**Two ways to add someone**, same underlying rules:

```bash
# A — they get an email, sign themselves up, accept the link
curl -s -X POST http://localhost:3000/v1/invitations \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"email": "amina@example.com", "roleId": "<cashierRoleId>"}'

# B — Jane hands them working credentials herself (shared till machine, no email needed)
curl -s -X POST http://localhost:3000/v1/invitations/direct \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"email": "amina@example.com", "name": "Amina", "roleId": "<cashierRoleId>"}'
# -> { "temporaryPassword": "..." } - shown exactly once, hers to relay
```
**The trap in path A:** an invitation alone never creates a login. If Amina tries to
sign in before accepting, she correctly gets "invalid email or password" — there's no
account yet, just a letter waiting for her.

**Changing someone's job later** — reassign a role, or grant a one-off exception:
```bash
curl -s -X PATCH http://localhost:3000/v1/memberships/<id> \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"roleId": "<managerRoleId>"}'

curl -s -X PUT http://localhost:3000/v1/memberships/<id>/overrides \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"permissionKey": "audit.view", "allow": true}'
```
Two guardrails worth knowing exist: nobody can edit their own membership through this
endpoint (no self-promotion), and the system refuses to leave a company with *zero*
people who can manage it.

**Writing her own job description** — the five seeded roles won't fit every shop
forever, so Jane can build her own (`role.manage`, OWNER/ADMIN only):
```bash
curl -s -X POST http://localhost:3000/v1/roles \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"name": "SENIOR_CASHIER", "description": "Cashier who also sees reports",
       "permissionKeys": ["order.create", "sale.create", "payment.record", "report.view"]}'
```
`PATCH /v1/roles/:id` edits a custom role's name/description afterward;
`PUT /v1/roles/:id/permissions` **replaces** its whole permission set (not an
add/remove — send the complete list you want it to have). Both reject a seeded
system role outright (`System roles cannot be modified`) — OWNER/ADMIN/etc. are
shared by every company on the platform, so one company editing OWNER would be
editing everyone's OWNER.

**The same escalation rule as reassigning a role, reused exactly**: building (or
editing) a role that carries `company.manage` requires the caller already hold
`company.manage` themselves — an ADMIN (who has `role.manage` but not
`company.manage`) can freely create `STOCK_LEAD` with stock permissions, but trying
to sneak `company.manage` into any role they build gets the same 403 as trying to
hand out the OWNER role directly.

---

## 5. Stocking the shelves — the catalog

A **product** is just a page: name, price, SKU. It doesn't know how many are in
stock — that's the next section entirely. Two kinds of pages exist: `GOOD` (a phone
cable — physical, countable) and `SERVICE` (fitting a screen protector — sellable,
never counted).

```bash
curl -s -X POST http://localhost:3000/v1/products \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"sku": "CBL-USB-C-1M", "name": "USB-C Cable 1m", "sellingPrice": 500}'
```
No `barcode`? One is generated for her (a real, scannable EAN-13). Need to find
something later? `GET /v1/products?search=usb cabel` — typo-tolerant, matches SKUs
too (Postgres full-text search under the hood, not a separate search engine).

`POST /v1/categories` and `POST /v1/suppliers` round out the catalog; suppliers are
optional on every stock intake (see next section) — Jane can skip them entirely if
she's buying from wherever's cheapest that week.

---

## 6. The two ledgers that run the shop — Inventory

Back to the bank-statement analogy: `StockMovement` is the **statement** (every
single change, append-only, never edited); `ShopInventory` is the **balance** you'd
see at the ATM — a fast number, always kept in lock-step with the statement, never
computed fresh on the spot. Every call below writes to the statement first; the
balance just comes along for the ride, in the same transaction, always.

### Receiving stock
```bash
curl -s -X POST http://localhost:3000/v1/purchase-receipts \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<shopId>", "lines": [{"productId": "<cableId>", "quantity": 10, "unitCost": 300}]}'
```
No supplier, no invoice number — both optional, for exactly the "I just grabbed 10
cables, no paperwork" case. `unitCost` is never optional, though: it's what keeps
`Product.averageCost` honest (a running, company-wide weighted average — receive 10
at 300 then 5 at 360, and the average becomes exactly 320, not a guess).

Selling phones by IMEI? Add `serialNumbers` to the line — one `StockUnit` row and one
ledger entry *per serial*, so every IMEI is traceable individually, not just counted.

```bash
curl -s "http://localhost:3000/v1/inventory?shopId=<shopId>&productId=<cableId>" \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
That's the balance — one indexed read, never a replay of the statement.

### When things go wrong — write-off, damage, internal use
```bash
curl -s -X POST http://localhost:3000/v1/stock-movements \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<shopId>", "productId": "<cableId>", "quantity": 1, "reason": "DAMAGED"}'
```
Try to write off more than is actually on the shelf and it 409s
(`INSUFFICIENT_STOCK`) — the ledger protects itself; it can't go negative by
surprise.

### Keeping count honest — stock-take
Counting the shelf and the system disagreeing is normal; fixing it is a two-step,
on purpose — a miscount should never silently change the books:
```bash
# 1. Raise it - nothing moves yet
curl -s -X POST http://localhost:3000/v1/stock-adjustments \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<shopId>", "reason": "Monthly count", "lines": [{"productId": "<cableId>", "countedQty": 20}]}'

# 2. Approve it - only now does stock actually change
curl -s -X POST http://localhost:3000/v1/stock-adjustments/<id>/approve \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
Jane, as owner, can raise *and* approve her own count — a small shop often has no
second person to hand that to, and both steps are recorded under her name either way.

### Moving stock between branches — transfer
Also two steps — dispatch, then receive — because stock riding between branches
genuinely belongs to neither one yet:
```bash
curl -s -X POST http://localhost:3000/v1/stock-transfers \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"fromShopId": "<cbd>", "toShopId": "<westlands>", "lines": [{"productId": "<cableId>", "quantity": 5}]}'

curl -s -X POST http://localhost:3000/v1/stock-transfers/<id>/receive \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
Dispatching debits the source shop immediately; the destination has no stock at all
until someone there actually clicks "receive." Changed your mind mid-transit?
`POST /:id/cancel` reverses it cleanly, only while it's still in transit.

---

## 7. Services — the other half of the shop

Jane also prints documents and helps people sign up for eCitizen. These are
`SERVICE` products — sellable, priced, searchable in the catalog exactly like a
cable — but **Inventory refuses to touch them anywhere**: no receiving, no
write-off, no stock-take, no transfer. There's nothing to count.

```bash
curl -s -X POST http://localhost:3000/v1/products \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"sku": "SVC-PRINT-A4", "name": "Document Printing (A4)", "sellingPrice": 10, "type": "SERVICE"}'
```
Where does the 10 bob go when she actually prints a page? Same place a cable sale's
500 bob will go — the shop's cash or M-Pesa till. That handoff is the Sales module's
job (see below), not Inventory's: one payment path for goods and services both, not
two.

---

## 8. Who did what — the audit trail

Every write above has already been quietly recording itself. This is where it's read
back:
```bash
curl -s "http://localhost:3000/v1/audit-logs?entityType=StockTransfer" \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
Filter by `userId`, `shopId`, `entityType`, `action`, or a date range. Every row
comes back naming the actual person (email/name), not just an id — "who did this" is
always one call away.

---

## 9. Setting discount policy — before the till opens

Jane's cashiers need a safe way to say "250 bob instead of 300" without every
markdown being a judgment call. A **discount policy** is a named, reusable rule —
its `value` is what any cashier can apply on their own; its `maxValue` is a hard
ceiling nobody can cross without a manager stepping in (the actual rule is enforced
once Orders lands in §10 — this section is just the policy catalog itself).

```bash
curl -s -X POST http://localhost:3000/v1/discount-rates \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"name": "Loyalty Discount", "type": "PERCENT", "value": 10, "maxValue": 20}'
```
`type` is `PERCENT` or `FIXED`; `maxValue` is optional — omit it for a fixed,
non-negotiable rate nobody can stretch at all. `discount.override` is required to
create or edit a policy (whoever's trusted to personally exceed a cap is who's
trusted to define it) — confirmed live: a CASHIER (who only has `discount.apply`)
gets a 403 trying to create one, but can still browse the catalog
(`GET /v1/discount-rates`, open read — everyone needs to see what's available).

A policy's own numbers are self-consistent by construction — `maxValue` can never
be set below `value`, whether at creation or later editing:
```json
{ "statusCode": 400, "error": "Bad Request", "message": "maxValue cannot be less than value" }
```

Deactivate instead of delete (`PATCH { "isActive": false }`) — same convention as
every other catalog entity in this guide.

---

## 10. Opening the till — building Jane's first cart

An **order is the cart itself** — not a client-side basket that vanishes on refresh,
but a real row that any colleague with access to the shop can open, add to, or pay.
It's held open for a few idle minutes, and reserving a product the moment it's
added — a *count* against `quantityReserved`, never the real stock ledger — so a
cart that goes nowhere leaves no trace at all.

**Open one, add a line:**
```bash
curl -s -X POST http://localhost:3000/v1/orders \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<shopId>", "label": "guy in blue shirt"}'

curl -s -X POST http://localhost:3000/v1/orders/<orderId>/lines \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"productId": "<cableId>", "quantity": 3}'
```
`unitPrice` defaults to `Product.sellingPrice`. Verified live: adding 3 cables
reserved exactly 3 (`quantityReserved: 3`) while `quantityOnHand` didn't move —
removing the line (`DELETE .../lines/:lineId`) released it straight back to 0.

**Applying the Oraimo-watch discount from earlier**, and upselling in the same
line:
```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/lines \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"productId": "<watchId>", "quantity": 1, "discountRateId": "<loyaltyPolicyId>", "discountAmount": 50, "isUpsell": true}'
```
Verified live end-to-end against the Loyalty policy (`value: 15%`, `maxValue: 20%`
on a 300 watch — standard is 45, ceiling is 60): a cashier asking for exactly 40
(within standard) succeeded on `discount.apply` alone; the same cashier asking for
50 (above standard, still under the 60 ceiling) got `403 Missing permission(s):
discount.override`; an OWNER asking for 50 succeeded, with `discountApprovedById`
correctly recorded; asking for 70 (past the 60 ceiling) 400s for *anyone*,
override or not. `isUpsell: true` with no `soldById` defaults to whoever's adding
the line — an upsell always has an identified earner.

**Applying your own discount — no named policy at all.** A manager haggling with
a walk-in customer over a slightly scuffed phone case doesn't reach for a policy by
name — they just decide "30 off, right now." That's an **ad-hoc** discount
(`discountAmount` with no `discountRateId`), and the rule is simple: it *always*
needs `discount.override`, no matter how small the number is — there's no policy to
fall back on that could make it "standard." Full sequence, start to finish:

```bash
# 1. The manager signs in and mints a token (same pattern as §1)
curl -s -c cookies.txt -X POST http://localhost:3001/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"manager@janeselectronics.co.ke","password":"ManagerPass1!"}'

JWT=$(curl -s -b cookies.txt http://localhost:3001/api/auth/token \
  | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).token))")

# 2. Open a cart for this customer
curl -s -X POST http://localhost:3000/v1/orders \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<shopId>", "label": "scuffed case haggle"}'
# -> { "data": { "id": "<orderId>", "status": "OPEN", ... } }

# 3. Add the phone case, with the manager's own number - no discountRateId at all
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/lines \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"productId": "<phoneCaseId>", "quantity": 1, "discountAmount": 30}'

# 4. Read the cart back to see exactly what got recorded
curl -s http://localhost:3000/v1/orders/<orderId> -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
Step 4's line comes back with `discountRateId: null` (no policy was ever involved)
and `discountApprovedById` set to the manager's own membership id — the system
of record for "who personally signed off on this," even though the person applying
it and the person approving it are the same call, the same way self-approval
already works for stock-adjustments.

Swap `$JWT` for a plain CASHIER's and repeat step 3 unchanged, and it 403s with
`Missing permission(s): discount.override` — *even for 1 shilling off* — confirming
the rule has no small-amount exception: a named policy is the only way
`discount.apply` alone ever covers a discount; anything typed in free-hand always
needs the override, by design.

**The company-wide kill switch**, confirmed live: flipping
`PATCH /v1/companies/me/settings { "discountOverrideEnabled": false }` blocked the
*same OWNER* from applying that 50-off with `403 DISCOUNT_OVERRIDE_DISABLED` —
holding `discount.override` stopped being enough the moment the company said no
exceptions at all. Flipping it back on restored it immediately.

**Holding and walking away:**
```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/park -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
`OPEN → PENDING`, holding it for `pendingHoldMinutes` (default 30) instead of
`cartHoldMinutes` (default 5) — for when a customer steps out to grab cash.
Expiry happens two ways, and they can never disagree since both call the exact
same function: the very next read or write on a timed-out `OPEN`/`PENDING` order
flips it to `EXPIRED` and releases its reservations right then (verified live, both
via a plain `GET` and via a mutation hitting the stale order directly) — but a cart
nobody ever comes back to still gets caught, because a cron sweep runs every
minute and expires every stale `OPEN`/`PENDING` order across every company,
whether or not a human ever looks at it again. Verified live: created a cart,
backdated it, and never called a single endpoint on it again — the next sweep
flipped it to `EXPIRED` and released its reservation on its own, logged in the
audit trail under a `system:cart-expiry-sweep` sentinel (not a real person, since
nobody triggered it). Any further edit on an expired cart 409s with
`ORDER_EXPIRED` until it's explicitly brought back:
```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/reopen -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
This re-reserves every line fresh — confirmed live it correctly re-incremented
`quantityReserved` — so if someone else took that stock in the meantime, reopening
409s with the same `INSUFFICIENT_STOCK` every other reservation uses.

**Walking away for good:**
```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/cancel \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"reason": "customer changed their mind"}'
```
`order.cancel` — its own permission, separate from `order.create` (CASHIER is
seeded with both, but a role could have one without the other). Free exit: every
reservation releases, `quantityOnHand` never moved, no financial record exists —
confirmed live, zero stock-ledger trace either way.

**Selling a service in the same cart** — a `SERVICE` line (e.g. Jane's "Internet
Access (1hr)" from §7) skips the whole reservation step entirely, since there's
nothing to reserve:
```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/lines \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"productId": "<internetAccessId>", "quantity": 1}'
```
Verified live: added to a cart alongside goods, it succeeds regardless of whether
the shop has any physical stock at all — confirmed by adding it to a cart for a
cable the shop had already fully sold out of, with the service line going through
untouched. The `Order.total` adds the service's price in exactly the same column as
every goods line (`subtotal`/`discountTotal`/`total` don't know or care that one
line was a service) — the goods-vs-service split only ever matters at the stock
layer, never at the money layer.

---

## 11. Ringing it up — completing a sale

Everything up to now was reversible — a cart could be cancelled, expired, reopened,
re-priced, with no financial trace. This is the one call where that stops being
true: real stock leaves the ledger, real money lands in a real till, and any
upsold line earns real commission, all in one breath.

```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/complete \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"payments": [{"method": "CASH", "amount": 800}, {"method": "MPESA", "amount": 500, "reference": "QGH7X9K2L1"}]}'
```
`sale.create` **and** `payment.record` both — completing is simultaneously "make the
sale" and "take the payment," one call, same two permissions CASHIER is seeded with
together. The payments array can be one entry or several — split cash/M-Pesa against
a single sale is a normal till pattern, not an edge case.

Verified live end-to-end on a cart with 2 cables + 1 upsold, commission-earning
watch (subtotal 1300, no discount): paying 800 cash + 500 M-Pesa (summing exactly
to the total) returned a `Sale` numbered `SALE-000001` — sequential, gap-free,
company-wide, allocated via a Postgres advisory lock rather than a new counter
column. Every side effect landed together:
- **Stock actually left the ledger**: `ShopInventory` dropped from 10→8 cables and
  5→4 watches, `quantityReserved` back to 0 (the reservation's job was done the
  moment it stopped a double-sell — real stock-out happens here, not at add-line
  time), and `GET /v1/stock-movements?reason=SALE` shows both movements with the
  product's `averageCost` frozen onto each as `unitCost`.
- **Money actually landed**: the shop's CASH account rose by 800, M-Pesa by 500 —
  confirmed via `GET /v1/shops/:id`'s `accounts` array.
- **Commission accrued for the upsold line only**: one `CommissionEntry`
  (`basisAmount: 300`, `rateType: PERCENT`, `rateValue: 10`, `amount: 30`) —
  resolved from the watch's own `commissionRate`, not the company default, and
  completely absent for the plain cable line.
- **The `Order` flipped to `COMPLETED`**, permanently — there's no "un-complete."

**Serial-tracked products** pick the exact unit at this moment, not at add-line
time (per the design decision earlier): verified live selling a `Phone Y200` with
2 `IN_STOCK` units on the shelf — exactly one (`IMEI-Y001`) flipped to `SOLD` with
`saleLineId` pointing at the new `SaleLine`, the other untouched.

**Guards, all verified live:**
- `method: "MPESA"` with no `reference` → 400 (`"a human confirms it and types the
  reference in"` — the schema's own words for why this is required, not optional).
- `CARD`/`BANK`/`CREDIT` → 400 at the DTO level — `BANK` has no `ShopAccount` ever
  provisioned for any shop, and `CREDIT` is deferred scope.
- Payments not summing to **exactly** the order's total → 400, naming both numbers.
- Any of the above failing means *nothing* committed — the order was still `OPEN`
  afterward, confirmed by re-reading it.

---

## 12. Reading it back — sales, payments, commission, receipts

`complete()` already returned the full `Sale` once; these are for every time after
that — looking a past sale up, reconciling the till, checking what's owed, or
printing a receipt.

```bash
curl -s http://localhost:3000/v1/sales -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
curl -s http://localhost:3000/v1/sales/<saleId>/receipt -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
curl -s "http://localhost:3000/v1/payments?method=MPESA" -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
curl -s http://localhost:3000/v1/commission-entries -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```

**The receipt** is pure presentation, built entirely from data that already
existed the moment the sale completed — no new model, no new side effect. It
aggregates what would otherwise take three separate calls: the company's
`receiptHeader`/`receiptFooter` (reserved since before Orders even existed, never
used until now), the shop's own name/address, and the sale's frozen lines/
payments/totals. Verified live after setting a header/footer via
`PATCH /v1/companies/me/settings`: the receipt for Jane's first sale came back with
`companyName`, the header/footer text, the shop's details, and the complete
`sale` object — lines, split payments, and the commission entry, all in one
response.

**`GET /v1/payments`** is the "all money that touched this shop" view across
sales, refunds *and* repayments combined (one table, by design) — `?method=MPESA`
filtered straight to the M-Pesa leg of a split payment in testing, with its
reference intact.

**Commission has a privacy guard, confirmed live both directions**: a CASHIER's
own `GET /v1/commission-entries` shows exactly their own accrued entries; passing
`?membershipId=<someone else>` is silently **ignored** — they still only see their
own, never a colleague's. An OWNER (holding `commission.manage`) passing that same
filter gets it honored exactly as asked, seeing anyone's.

---

## 13. Giving someone the keys to a specific branch

Jane now has two branches, CBD and Westlands, and Amina (invited back in §4)
shouldn't automatically see both just because she joined the company — access to a
*shop* is a separate thing from access to the *company*.

```bash
curl -s http://localhost:3000/v1/memberships/<aminaId>/shops \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
# -> { "data": { "allShops": false, "shops": [] } }
```
Zero shops by default — and until this round, there was no API to change that at
all, only a database admin reaching in directly. Verified live: with nothing
granted, Amina 404'd trying to touch *either* branch (indistinguishable from "this
shop doesn't exist" — no leak either way).

```bash
curl -s -X PUT http://localhost:3000/v1/memberships/<aminaId>/shops \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopIds": ["<cbd>"]}'
# -> { "data": { "allShops": false, "shops": [{ "id": "<cbd>", "name": "CBD Branch", ... }], "tokenRefreshRequired": true } }
```
`PUT` **replaces** the whole set, not add/remove — matches how a UI multi-select
actually submits, and makes the call idempotent. Verified live: after this, and
after Amina re-minted her token, she could open a cart at CBD while Westlands still
404'd, untouched. A shop id from outside the company is rejected 400 with nothing
mutated.

Need her everywhere, including branches Jane hasn't opened yet? Flip the flag
instead of maintaining a list:
```bash
curl -s -X PATCH http://localhost:3000/v1/memberships/<aminaId> \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"allShops": true}'
```
Verified live: this doesn't delete the shop list already set — those rows just
become irrelevant the moment `allShops` is true, so turning it back off later
restores exactly what was there before, nothing lost.

**The same trap as every permission change in this guide**: both calls return
`tokenRefreshRequired: true` — Amina's *current* badge keeps describing her old
access for up to 15 minutes regardless. She needs a fresh one before a newly
granted shop actually opens up to her.

---

## 14. Customers & credit — the other half of the till

Not every sale is paid in full, on the spot. A **customer** is who a sale is for;
**credit** is what they still owe — tracked as a running ledger, never a balance
field anyone edits by hand.

```bash
curl -s -X POST http://localhost:3000/v1/customers \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"name": "Peter Mwangi", "phone": "0722000111", "isCreditCustomer": true, "creditLimit": 5000, "creditTermsDays": 14}'
```
A `CustomerAccount` (balance: 0) is created in the same breath — every customer
gets one, whether or not they ever buy on credit; `creditLimit`/`creditTermsDays`
only start to matter the moment `isCreditCustomer` is true.

**Selling on credit isn't a special kind of sale** — it's an ordinary `complete()`
call (§11) with one payment leg that happens to be `CREDIT` instead of
`CASH`/`MPESA`:
```bash
curl -s -X POST http://localhost:3000/v1/orders/<orderId>/complete \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"payments": [{"method": "CASH", "amount": 1500}, {"method": "CREDIT", "amount": 1500}]}'
```
Verified live on a 3000 sale split exactly this way: `Sale.type` came back
`CREDIT`, `balanceDue: 1500` (only the credit leg), the cash leg landed in the
till exactly like any other sale, and Peter's own balance rose by 1500 — one
`CREDIT_SALE` ledger entry, naming who sold it and which sale it was for.

**The credit limit is a real gate, not a suggestion.** Verified live: a CASHIER
pushing Peter's balance past his 5000 limit got `409 CREDIT_LIMIT_EXCEEDED`,
naming both the projected balance and the limit; the exact same request from an
OWNER (who holds `credit.manage`) went through and was audited — the same
"permission beats the system's own guard" shape as `discount.override` beating a
policy's `maxValue` back in §10.

**Getting paid back:**
```bash
curl -s -X POST http://localhost:3000/v1/credit-repayments \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"customerId": "<peterId>", "shopId": "<cbd>", "payments": [{"method": "CASH", "amount": 1000}]}'
```
No `allocations` means **oldest unpaid sale first**. Verified live: a 1000
repayment against a customer owing on two separate credit sales paid the older one
down by exactly 1000, left the newer one untouched, and moved the customer's
balance, that sale's own `balanceDue`, and the shop's till cash all together, in
one transaction. Settling a specific invoice instead — the customer insists —
overrides the default by naming it:
```bash
-d '{"customerId": "...", "shopId": "...", "payments": [...], "allocations": [{"saleId": "<specificSaleId>", "amount": 1000}]}'
```

**Two corrections that touch the ledger directly, no sale involved:**
```bash
# Migrating off a paper ledger - once, before anything else exists on the account
curl -s -X POST http://localhost:3000/v1/customers/<id>/opening-balance \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"amount": 800, "note": "migrated from paper ledger"}'

# Forgiving debt - never deletes it, records why
curl -s -X POST http://localhost:3000/v1/customers/<id>/write-off \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"amount": 300, "reason": "customer disputed, goodwill write-off"}'
```
Both need `credit.manage`. Opening balance refuses itself the moment the account
has *any* history at all (`409 ACCOUNT_NOT_EMPTY`, confirmed live) — it can only
ever be the very first thing that happens to an account, so it can never silently
overwrite real activity.

**Reading the book:**
```bash
curl -s http://localhost:3000/v1/customers/<id>/statement -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
curl -s http://localhost:3000/v1/customers/<id>/outstanding -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
`statement` is the full ledger, paged, newest first. `outstanding` is just the
unpaid credit sales, each with a computed `dueDate`
(`businessDate + creditTermsDays`) and `isOverdue` — the "who owes me, and since
when" view, nothing left to work out by hand.

---

## 15. Undoing a sale — Refunds

A `Sale` is frozen the instant it's created — nothing about it is ever edited
again. A refund is a brand-new record that points back at it, never a rewrite.

```bash
curl -s -X POST http://localhost:3000/v1/refunds \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"saleId": "<saleId>", "items": [{"saleLineId": "<lineId>", "quantity": 1, "disposition": "RESTOCK"}],
       "agreedAmount": 1000, "reason": "customer changed their mind",
       "payments": [{"method": "CASH", "amount": 1000}]}'
```
Verified live on a 2-unit, commission-earning sale: refunding 1 unit as
`RESTOCK` raised `quantityOnHand` by exactly 1 (sellable again), paid 1000 back
out of the till, and — because that line had earned commission — posted a
`CLAWBACK` entry at exactly half the original accrual (`-100` against the
untouched `200` `ACCRUAL`; the original is never edited, only offset).
`Sale.status` flipped to `PARTIALLY_REFUNDED`.

**Goods aren't always resellable** — `"disposition": "WRITE_OFF"` instead:
```bash
-d '{"saleId": "...", "items": [{"saleLineId": "...", "quantity": 1, "disposition": "WRITE_OFF"}],
     "agreedAmount": 1000, "reason": "damaged in transit, not resellable"}'
```
Verified live: `quantityOnHand` ends up net-unchanged (goods came back, then were
immediately written off) — but the stock ledger honestly shows *both* movements
happened, because a customer handing back a damaged phone isn't the same story as
one that was never sold, even though the shelf count lands in the same place.
Refunding that same sale's second unit this way completed it:
`Sale.status → FULLY_REFUNDED`, and a further refund attempt on it 409s
(`SALE_FULLY_REFUNDED`).

**Money and goods are deliberately decoupled** — `agreedAmount` (what was
actually handed back) doesn't have to match `computedLineValue` (what the
returned lines were worth): a manager negotiating a lower refund than the goods
are technically worth still gets it recorded honestly, not silently rounded away:
```json
{ "computedLineValue": "4000", "agreedAmount": "2000", "variance": "-2000" }
```

**Refunding a credit sale moves the customer's ledger, not the till.** Verified
live: refunding part of a `CREDIT`-type sale (no `payments` array at all)
correctly reduced the customer's balance by the agreed amount via a
`REFUND_CREDIT` entry and brought that sale's own `balanceDue` down with it, with
zero cash leaving anywhere. Attaching a `payments` array to a credit-sale refund
is rejected 400 — there's no real cash to hand back for a debt that was never
paid in the first place.

---

## 16. Closing the books — Treasury

Three things happen here: money leaves the till for reasons that aren't a sale
(an expense, or banking the cash), and once a day, the whole thing gets proven
against what's physically in the drawer.

**An expense:**
```bash
curl -s -X POST http://localhost:3000/v1/expenses \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<cbd>", "category": "Airtime", "amount": 200, "paidFromAccountId": "<cashAccountId>"}'
```

**Moving money between rails** (banking the day's cash, or topping up M-Pesa
float):
```bash
curl -s -X POST http://localhost:3000/v1/account-transfers \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"fromAccountId": "<cashAccountId>", "toAccountId": "<mpesaAccountId>", "amount": 500, "reference": "EOD bank deposit"}'
```
Verified live: a 200 expense and a 500 cash→M-Pesa transfer each moved the right
till's `currentBalance` by exactly the right amount, the transfer posting both
its `OUT` and `IN` legs in the same breath.

**Proving the day, before counting anything:**
```bash
curl -s "http://localhost:3000/v1/day-closes/preview?shopId=<cbd>" \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001"
```
Returns, per rail: `opening` (yesterday's counted figure, or 0 on day one),
`expected` (what the ledger says should be in the till right now), and every
single entry that got it there — sale payments, refund payouts, repayments, the
expense, both transfer legs — already assembled, nothing to reconstruct by hand.

**Closing it:**
```bash
curl -s -X POST http://localhost:3000/v1/day-closes/close \
  -H "Authorization: Bearer $JWT" -H "Origin: http://localhost:3001" -H "Content-Type: application/json" \
  -d '{"shopId": "<cbd>", "accounts": [
        {"accountId": "<cashAccountId>", "countedBalance": 1900, "varianceNote": "till was 100 short, unexplained"},
        {"accountId": "<mpesaAccountId>", "countedBalance": 500}
      ]}'
```
Verified live with a deliberate 100 shortfall: omitting `varianceNote` on the
mismatched rail 400s immediately — that note *is* the point of the number;
supplying it closes the day, records `variance: -100` permanently against that
rail, and posts one more entry that brings `ShopAccount.currentBalance` exactly
in line with what was actually counted — 1900, not the 2000 the ledger expected.
The clean rail (M-Pesa, counted = expected) needed no note at all.

**Tomorrow opens from what was counted, not what was expected.** Confirmed live:
the very next preview for this shop read `opening: 1900` for cash, straight off
yesterday's close, with nothing separately tracked to make that true — it falls
straight out of the same self-correcting entry. Closing is final: re-closing the
same day 409s (`ALREADY_CLOSED`); a mistake spotted later is corrected by posting
a new entry tomorrow, not by reopening today.

**Jane can force yesterday to be squared before today trades:**
`CompanySettings.requireDayCloseBeforeSales` (off by default). Verified live:
switching it on, then leaving a prior day's close `OPEN` with even one stray
entry on it, 409s *any* money-moving call that day with `DAY_NOT_CLOSED`, naming
the exact date that's blocking it; closing that older day unblocks everything
immediately, no restart needed.

---

## Where the story stops today

Everything above is built, live, and verified — Jane can open a cart, discount it
within or beyond policy, upsell, ring up a real sale against cash, M-Pesa or
credit, undo part of one later, give staff exactly the branches they need, and
prove every till against the drawer at the end of the day. Nothing from the
original plan remains schema-only; every model this guide has ever pointed at now
has real endpoints behind it.

---

## Quick reference

**Permission → role** (seed data; OWNER has everything):

| Permission | OWNER | ADMIN | MANAGER | CASHIER | STOCK_CONTROLLER |
|---|:-:|:-:|:-:|:-:|:-:|
| `company.manage` | ✅ | — | — | — | — |
| `shop.manage` | ✅ | ✅ | ✅ | — | — |
| `catalog.manage` | ✅ | ✅ | ✅ | — | ✅ |
| `user.invite` | ✅ | ✅ | ✅ | — | — |
| `user.manage` | ✅ | ✅ | — | — | — |
| `role.manage` | ✅ | ✅ | — | — | — |
| `stock.receive` | ✅ | ✅ | ✅ | — | ✅ |
| `stock.writeoff` | ✅ | ✅ | ✅ | — | ✅ |
| `stock.adjust` | ✅ | ✅ | ✅ | — | ✅ |
| `stock.adjust.approve` | ✅ | ✅ | ✅ | — | — |
| `stock.transfer` | ✅ | ✅ | ✅ | — | ✅ |
| `audit.view` | ✅ | ✅ | ✅ | — | — |
| `discount.apply` | ✅ | ✅ | ✅ | ✅ | — |
| `discount.override` | ✅ | ✅ | ✅ | — | — |
| `order.create` | ✅ | ✅ | ✅ | ✅ | — |
| `order.cancel` | ✅ | ✅ | ✅ | ✅ | — |
| `sale.create` | ✅ | ✅ | ✅ | ✅ | — |
| `payment.record` | ✅ | ✅ | ✅ | ✅ | — |
| `commission.manage` | ✅ | ✅ | ✅ | — | — |
| `refund.create` | ✅ | ✅ | ✅ | ✅ | — |
| `refund.approve` | ✅ | ✅ | ✅ | — | — |
| `customer.manage` | ✅ | ✅ | ✅ | ✅ | — |
| `credit.manage` | ✅ | ✅ | ✅ | — | — |
| `credit.repayment` | ✅ | ✅ | ✅ | ✅ | — |
| `treasury.expense` | ✅ | ✅ | ✅ | — | — |
| `treasury.transfer` | ✅ | ✅ | ✅ | — | — |
| `day.close` | ✅ | ✅ | ✅ | — | — |

No permission at all is needed to sign in, check `/v1/auth/me`, browse the
catalog/stock levels, or preview a day-close — the guard only ever blocks
`POST`/`PATCH`/`PUT`/`DELETE`, or reading something explicitly marked back-office
(suppliers, deactivated shops, a colleague's commission).

**Every error, from every endpoint, looks like this:**
```json
{ "statusCode": 409, "error": "Conflict", "message": "...", "code": "SOME_CODE", "details": {...} }
```
`code` and `details` are optional — present when there's something specific to act
on (e.g. `INSUFFICIENT_STOCK`, `COMPANY_SUSPENDED`, `ALREADY_APPROVED`). Never a raw
stack trace or a Prisma-specific message.
