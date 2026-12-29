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

## Where the story stops today

Everything above is built, live, and working. Not yet built — schema's ready,
nothing's wired up — is the part where Jane actually **sells** something: Orders
(the cart), Sales, Payments, Refunds, Treasury/day-close, Customers/credit, and
Commission. When that's built, it plugs into exactly the seams this guide already
described: a sale reduces `ShopInventory` the same way a write-off does, and a
payment credits the same `ShopAccount` a service sale would.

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

No permission at all is needed to sign in, check `/v1/auth/me`, or browse the
catalog/stock levels — the guard only ever blocks `POST`/`PATCH`/`DELETE`, or reading
something explicitly marked back-office (suppliers, deactivated shops).

**Every error, from every endpoint, looks like this:**
```json
{ "statusCode": 409, "error": "Conflict", "message": "...", "code": "SOME_CODE", "details": {...} }
```
`code` and `details` are optional — present when there's something specific to act
on (e.g. `INSUFFICIENT_STOCK`, `COMPANY_SUSPENDED`, `ALREADY_APPROVED`). Never a raw
stack trace or a Prisma-specific message.
