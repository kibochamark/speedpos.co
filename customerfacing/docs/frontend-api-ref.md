# SpeedPOS API Reference — for frontend engineers

This is a **contract reference**, not a walkthrough — for the narrative, story-driven
version (one shop's journey through every feature, with live-verified curl examples),
see [`api-testing-guide.md`](./api-testing-guide.md). This document exists so a
frontend engineer can find *any* endpoint, see exactly what it expects and returns,
and understand *why it exists* (the user story behind it) without reading backend
source code.

**How to read an entry:**
- **Story** — the one sentence explaining what real person, doing what real job,
  needed this to exist.
- **Contract** — method, path, required permission.
- **Request** — a field table (name, type, required?, notes) plus one real example body.
- **Response** — the real shape that comes back, as JSON.
- **Guards** — the specific ways it can fail, with the `code` a frontend can branch on.

**Conventions that apply to every endpoint in this document, not repeated per-entry:**
- Base URL `http://localhost:3000`, every business route under `/v1/...` (URI versioning).
- Every call needs `Authorization: Bearer <JWT>` and `Origin: <FRONTEND_URL>` headers,
  except routes explicitly marked **Public**.
- Every successful response is wrapped `{ "data": ... }` for a single resource, or
  `{ "data": [...], "total": number, "skip": number, "take": number }` for a list.
  A `204 No Content` (deletes) has no body.
- Every error, from any endpoint, has this exact shape:
  ```json
  { "statusCode": 409, "error": "Conflict", "message": "...", "code": "SOME_CODE", "details": {...} }
  ```
  `code` and `details` are optional — present only when there's something specific
  for the client to act on. Never a raw stack trace.
- Pagination query params `skip` (default 0) and `take` (default 50, max 200) are
  available on every list endpoint, not repeated in each field table below.
- A JWT is valid for **15 minutes**. Several endpoints below return
  `"tokenRefreshRequired": true` — this app clears the cached business JWT and
  shows a toast; the next call re-mints via Better Auth's own `/token` fetch.
  Implemented once, centrally, in `src/lib/api.ts`'s `apiFetch` — never add this
  check to an individual call site.

---

## Contents

1. Auth & identity
2. Companies & settings (incl. branding)
3. Shops & shop access
4. Team & permissions (memberships, invitations, roles, permissions)
5. Catalog (products, categories, suppliers)
6. Inventory (receipts, movements, adjustments, transfers, stock levels)
7. Discounts
8. Orders — the cart
9. Sales, payments & commission
10. Customers & credit
11. Refunds
12. Treasury (expenses, transfers, day-close)
13. Audit logs

---

## 1. Auth & identity

**Story:** Before Jane's app can show her anything, it needs to know who's asking
and what they're allowed to do — and it needs to know that *fast*, on every single
request, without a database round-trip each time.

Token minting happens on **customerfacing**, not this service:
```
POST http://localhost:3001/api/auth/sign-up/email   { email, password, name }
POST http://localhost:3001/api/auth/sign-in/email    { email, password }
GET  http://localhost:3001/api/auth/token            -> { token }
```
Every call to speedposservice then needs `Authorization: Bearer <token>` +
`Origin: http://localhost:3001`. The token is a JWT, valid for **15 minutes**.

### `GET /v1/auth/me` — whoami
**Permission:** open (any valid token).

Returns the decoded JWT payload verbatim:
```json
{
  "data": {
    "v": 1,
    "sub": "better-auth-user-id",
    "email": "jane@janeselectronics.co.ke",
    "membershipId": "01a2...-uuid",
    "companyId": "01a2...-uuid",
    "allShops": true,
    "shopIds": [],
    "role": "OWNER",
    "permissions": ["company.manage", "shop.manage", "..."],
    "companySuspended": false,
    "iat": 1798500000,
    "exp": 1798500900,
    "iss": "http://localhost:3001",
    "aud": "http://localhost:3001"
  }
}
```
A brand-new account (no company yet) comes back with `membershipId: null`,
`companyId: null`, `role: null`, `permissions: []`.

**The rule every screen needs to know:** `permissions`/`allShops`/`shopIds`/`role`
are only as fresh as the token's last mint. Any endpoint that changes them returns
`"tokenRefreshRequired": true` — this app responds by re-minting via `/token` (see
above), not by displaying stale values.

A route with no explicit permission requirement still needs a *valid* token —
there is no implicitly-open mutation anywhere in this API; `@Public()` is an
explicit opt-out used only for sign-up/provisioning and one internal
service-to-service endpoint the frontend never calls directly.

---

## 2. Companies & settings

**Story:** Jane signs up, and in one call gets a company, a first shop with both
its tills, and becomes its owner — no separate "now set up your shop" wizard.

### `POST /v1/companies` — create Jane's company
**Permission:** open (any valid token with no company yet).

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | yes | 2–120 chars |
| `currency` | string | no | exactly 3 chars, default `"KES"` |
| `timezone` | string | no | default `"Africa/Nairobi"` |
| `shopName` | string | no | 2–120 chars, default `"Main Branch"` |
| `shopCode` | string | no | 1–20 chars, default `"MAIN"` |
| `shopAddress` | string | no | |
| `shopPhone` | string | no | |

```json
// Request
{ "name": "Jane's Electronics", "shopName": "CBD Branch", "shopCode": "CBD" }
```
```json
// Response
{
  "data": {
    "company": { "id": "...", "name": "Jane's Electronics", "slug": "janes-electronics", "status": "ACTIVE", "settings": { "...": "all defaults" } },
    "shop": { "id": "...", "name": "CBD Branch", "code": "CBD", "accounts": [{ "rail": "CASH", "currentBalance": "0" }, { "rail": "MPESA", "currentBalance": "0" }] },
    "membership": { "id": "...", "roleId": "...", "allShops": true, "isActive": true },
    "tokenRefreshRequired": true
  }
}
```
One transaction, all-or-nothing: `Company` + `CompanySettings` (all defaults) +
first `Shop` + its two `ShopAccount` rows (CASH, MPESA) + an `OWNER` `Membership`
with `allShops: true`.

**Guards:** 409 `ALREADY_HAS_COMPANY` (with `companyId`) if the caller already has
an active membership anywhere — one person, one company.

### `GET /v1/companies/me`
**Permission:** open. Returns the `Company` row with `settings` nested — this is
where the branding fields below come back too.

### `PATCH /v1/companies/me`
**Permission:** `company.manage`.

| Field | Type | Notes |
|---|---|---|
| `name` | string | 2–120 chars |
| `currency` | string | 3 chars |
| `timezone` | string | |
| `status` | `'ACTIVE'` \| `'SUSPENDED'` | **the only "delete"** |

`status: "SUSPENDED"` is a full lockout — every endpoint, including open reads,
403s afterward with `code: "COMPANY_SUSPENDED"`. No self-serve un-suspend; this is
a platform-level action.

### `PATCH /v1/companies/me/settings`
**Permission:** `company.manage`. All fields optional, only send what's changing.

| Field | Type | Notes |
|---|---|---|
| `dayCutoffTime` | string | `"HH:mm"`, 00–23:00–59 |
| `requireDayCloseBeforeSales` | boolean | see §12 |
| `allowNegativeStock` | boolean | |
| `defaultReorderLevel` | integer | ≥0 |
| `defaultCommissionRate` | number | 0–100, ≤2 decimals |
| `commissionClawbackOnRefund` | boolean | |
| `commissionOnUpsellEnabled` | boolean | |
| `cartHoldMinutes` | integer | 1–1440 |
| `pendingHoldMinutes` | integer | 1–1440 |
| `discountOverrideEnabled` | boolean | see §8 |
| `receiptHeader` / `receiptFooter` | string | free text |
| `primaryColor` / `secondaryColor` / `tertiaryColor` | string | hex `#abc`/`#aabbcc`/`#aabbccdd`, or `rgb()`/`rgba()` |
| `logoUrl` | string | must be a valid `http(s)` URL |

```json
// Request
{ "primaryColor": "#1A73E8", "secondaryColor": "rgb(255, 193, 7)", "logoUrl": "https://example.com/logo.png" }
```
These branding fields are consumed today by `GET /v1/sales/:id/receipt` (§9),
returned under a `branding: { primaryColor, secondaryColor, tertiaryColor, logoUrl }`
key — the obvious place for a frontend to theme a printed/rendered receipt or a
future notification template.

---

## 3. Shops & shop access

**Story:** Jane opens a second branch, Westlands, and needs to say exactly which
staff can touch which branch — Amina works CBD only; Jane herself needs both.

### Shops

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/v1/shops` | `shop.manage` | add a branch |
| GET | `/v1/shops` | open, shop-scoped | list branches the caller can see |
| GET | `/v1/shops/:id` | open, shop-scoped | one branch |
| PATCH | `/v1/shops/:id` | `shop.manage` | edit / deactivate |

`POST` body: `{ "name": string (2-120), "code": string (1-20, auto-uppercased), "address"?: string, "phone"?: string }` —
provisions the shop's `CASH` and `MPESA` `ShopAccount` rows in the same breath.

`GET` list query adds `?isActive=false` — seeing deactivated shops needs
`shop.manage` (403 otherwise; the default view only ever shows active ones). A
deactivated shop read by anyone without `shop.manage` is a 404, not a 403 —
indistinguishable from never having existed.

"Shop-scoped" everywhere in this document means: if the caller's token has
`allShops: true`, every shop in the company is visible; otherwise, exactly the
shops in `shopIds`.

### Shop access — who can touch which branch

This is the part that was genuinely missing until this round: there was no API to
grant it at all, only direct database access.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/v1/memberships/:id/shops` | `user.manage` | this person's current shop access |
| PUT | `/v1/memberships/:id/shops` | `user.manage` | **replace** their shop list |
| PATCH | `/v1/memberships/:id` | `user.manage` | flip `allShops` (see §4) |

```json
// PUT /v1/memberships/<aminaId>/shops
{ "shopIds": ["<cbdShopId>"] }
```
```json
// Response
{ "data": { "allShops": false, "shops": [{ "id": "<cbdShopId>", "name": "CBD Branch", "code": "CBD" }], "tokenRefreshRequired": true } }
```
`PUT` **replaces** the whole set — not add/remove, matching how a multi-select UI
actually submits. 400 if any `shopId` doesn't belong to this company, with
nothing mutated. Setting `allShops: true` (via `PATCH /v1/memberships/:id`,
§4) doesn't delete the existing shop list — it just becomes irrelevant until
`allShops` is turned back off, at which point it's exactly what it was before.

**The trap:** both calls return `tokenRefreshRequired: true`. The affected
person's *current* token keeps describing their old access for up to 15 minutes —
the UI should prompt a re-login/re-mint, not assume the change is live immediately.

---

## 4. Team & permissions

**Story:** Jane invites Amina as a cashier, later promotes her, and once needs to
grant her one extra permission (seeing reports) without making her a full manager.

### Memberships (`/v1/memberships`)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/` | `user.manage` | list the team |
| GET | `/:id` | `user.manage` | one member + their overrides |
| PATCH | `/:id` | `user.manage` | reassign role / activate-deactivate / `allShops` |
| GET | `/:id/overrides` | `role.manage` | this person's per-permission exceptions |
| PUT | `/:id/overrides` | `role.manage` | grant or revoke one permission for them specifically |
| DELETE | `/:id/overrides/:permissionKey` | `role.manage` | remove an exception (204) |

```json
// PATCH /v1/memberships/<id>
{ "roleId": "<managerRoleId>" }
```
```json
// PUT /v1/memberships/<id>/overrides - sticky-note exception, beats the role either way
{ "permissionKey": "report.view", "allow": true }
```
Response: `{ "data": { "membership" | "override": {...}, "tokenRefreshRequired": true } }`.

**Guards:** nobody can `PATCH` their own membership (403, no self-promotion);
reassigning/deactivating the **last** holder of `company.manage` 409s
`LAST_COMPANY_MANAGER`; granting `company.manage` via an override requires the
caller already hold it.

### Invitations (`/v1/invitations`)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/` | `user.invite` | email an accept-link invite |
| POST | `/direct` | `user.invite` | hand over working credentials now, no email |
| GET | `/` | `user.invite` | list, `?status=PENDING\|ACCEPTED\|EXPIRED` |
| DELETE | `/:id` | `user.invite` | revoke (204); 409 if already accepted |
| POST | `/accept` | open | the invitee redeems their token |

```json
// POST /v1/invitations
{ "email": "amina@example.com", "roleId": "<cashierRoleId>" }

// POST /v1/invitations/direct - same-machine, no email needed
{ "email": "amina@example.com", "name": "Amina", "roleId": "<cashierRoleId>" }
// -> { "data": { "membership": {...}, "temporaryPassword": "..." } }
// temporaryPassword is shown exactly once, only for a brand-new account.

// POST /v1/invitations/accept
{ "token": "<rawTokenFromTheEmailLink>" }
```
**Guards:** accepting 404s `Invalid invitation link` for an unknown token, 409s if
already accepted/expired, 403s if the token's email doesn't match the signed-in
account, 409 `ALREADY_MEMBER` if already active in that company. Before accepting,
signing in with that email correctly fails — an invitation alone never creates a
login.

### Roles (`/v1/roles`) & Permissions (`/v1/permissions`)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/v1/roles`, `/v1/roles/:id` | open | seeded system roles + this company's own |
| POST | `/v1/roles` | `role.manage` | define a custom role |
| PATCH | `/v1/roles/:id` | `role.manage` | rename/describe (metadata only) |
| PUT | `/v1/roles/:id/permissions` | `role.manage` | **replace** its permission set |
| GET | `/v1/permissions` | open | the full 28-key catalog, `{key, group, description}` |

```json
// POST /v1/roles
{ "name": "SENIOR_CASHIER", "description": "Cashier who also sees reports",
  "permissionKeys": ["order.create", "sale.create", "payment.record", "report.view"] }
```
**Guards:** a system role (`isSystem: true`, `companyId: null` — OWNER, ADMIN,
MANAGER, CASHIER, STOCK_CONTROLLER) rejects `PATCH`/`PUT` outright, 400 "System
roles cannot be modified" — they're shared platform-wide, not per-company.

**The one escalation rule behind every grant path above:** a permission or role
set containing `company.manage` can only be assigned by a caller who **already
holds** `company.manage`. Applies identically to inviting someone into a role,
reassigning a role, and building/editing a custom role's permission list.

**Full permission catalog** (28 keys) and which seeded role holds which:

| Permission | OWNER | ADMIN | MANAGER | CASHIER | STOCK_CONTROLLER |
|---|:-:|:-:|:-:|:-:|:-:|
| `company.manage` | ✅ | | | | |
| `shop.manage` | ✅ | ✅ | ✅ | | |
| `user.invite` | ✅ | ✅ | ✅ | | |
| `user.manage` | ✅ | ✅ | | | |
| `role.manage` | ✅ | ✅ | | | |
| `catalog.manage` | ✅ | ✅ | ✅ | | ✅ |
| `stock.adjust` | ✅ | ✅ | ✅ | | ✅ |
| `stock.adjust.approve` | ✅ | ✅ | ✅ | | |
| `stock.transfer` | ✅ | ✅ | ✅ | | ✅ |
| `stock.receive` | ✅ | ✅ | ✅ | | ✅ |
| `stock.writeoff` | ✅ | ✅ | ✅ | | ✅ |
| `order.create` | ✅ | ✅ | ✅ | ✅ | |
| `order.cancel` | ✅ | ✅ | ✅ | ✅ | |
| `discount.apply` | ✅ | ✅ | ✅ | ✅ | |
| `discount.override` | ✅ | ✅ | ✅ | | |
| `sale.create` | ✅ | ✅ | ✅ | ✅ | |
| `payment.record` | ✅ | ✅ | ✅ | ✅ | |
| `refund.create` | ✅ | ✅ | ✅ | ✅ | |
| `refund.approve` | ✅ | ✅ | ✅ | | |
| `customer.manage` | ✅ | ✅ | ✅ | ✅ | |
| `credit.manage` | ✅ | ✅ | ✅ | | |
| `credit.repayment` | ✅ | ✅ | ✅ | ✅ | |
| `treasury.expense` | ✅ | ✅ | ✅ | | |
| `treasury.transfer` | ✅ | ✅ | ✅ | | |
| `day.close` | ✅ | ✅ | ✅ | | |
| `commission.manage` | ✅ | ✅ | ✅ | | |
| `audit.view` | ✅ | ✅ | ✅ | | |
| `report.view` | ✅ | ✅ | ✅ | | ✅ |

ADMIN = every key except `company.manage`.

---

## 5. Catalog

**Story:** Before Jane can sell anything, each thing she sells needs a page in the
catalog — a cable (`GOOD`, countable) or a screen-protector fitting (`SERVICE`,
sellable but never counted).

### Products (`/v1/products`)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/` | `catalog.manage` | add a product |
| GET | `/?search=&categoryId=&isActive=` | open | browse/search |
| GET | `/by-barcode/:barcode` | open | scan lookup |
| GET | `/:id` | open | one product |
| PATCH | `/:id` | `catalog.manage` | edit |
| DELETE | `/:id` | `catalog.manage` | hard-delete (204) |

**Create/update fields:**

| Field | Type | Notes |
|---|---|---|
| `sku` | string | 1–64, required on create, auto-uppercased |
| `barcode` | string | optional; omit entirely to auto-generate a real EAN-13 |
| `name` | string | 1–200, required on create |
| `categoryId` | UUID | optional |
| `type` | `'GOOD'` \| `'SERVICE'` | **create-only, immutable after** |
| `sellingPrice` | number | required on create, ≤2 decimals |
| `averageCost` | number | **create-only** — Inventory maintains it via moving average from the first receipt onward |
| `trackStock` | boolean | forced `false` for a `SERVICE` |
| `isSerialTracked` | boolean | forced `false` for a `SERVICE`; requires `trackStock: true` otherwise |
| `defaultReorderLevel` | integer | defaults to the company setting (fallback 5) |
| `commissionRate` / `commissionType` | number / `'PERCENT'`\|`'FIXED'` | must both be set together or both omitted; `PERCENT` capped at 100 |

```json
// Request
{ "sku": "CBL-USB-C-1M", "name": "USB-C Cable 1m", "sellingPrice": 500 }
```
```json
// Response
{ "data": { "id": "...", "sku": "CBL-USB-C-1M", "barcode": "2049159485083", "name": "USB-C Cable 1m",
    "type": "GOOD", "sellingPrice": "500", "averageCost": "0", "trackStock": true, "isSerialTracked": false,
    "defaultReorderLevel": 5, "commissionRate": null, "commissionType": null, "isActive": true } }
```
`GET /?search=usb cabel` is typo-tolerant (Postgres full-text + trigram similarity
fallback) — same response shape either way, each row carrying
`category: {id, name} | null`. `GET /by-barcode/:barcode` deliberately does **not**
filter `isActive` — a deactivated product still 200s (the POS should say
"deactivated", never "unknown barcode").

**Guards:** `DELETE` 409s **`PRODUCT_IN_USE`** if it's referenced anywhere at all
(inventory, any movement/reservation/adjustment/receipt/transfer/order/sale/refund
line) — `details.references` names every nonzero count. "Deactivate it instead."

### Categories (`/v1/categories`) & Suppliers (`/v1/suppliers`)

Same CRUD shape (`POST`/`GET` list/`GET :id`/`PATCH`/no hard delete via `isActive`
for... actually both **do** expose `DELETE`, guarded):

- **Categories** — `catalog.manage` to write, open to read. `{ name, parentId? }`.
  List rows carry `_count: {products, children}`. `PATCH` rejects a category
  becoming its own parent (400) or creating a cycle (409, walks up to 16 ancestor
  hops). `DELETE` 409s **`CATEGORY_IN_USE`** if it still has products or
  sub-categories (`details: {products, children}`).
- **Suppliers** — `catalog.manage` required on **every** route, including reads
  (back-office contact info, unlike products). `{ name, phone?, email?, notes? }`.
  `?search=` matches name/phone/email via plain `contains`, not full-text.
  `DELETE` 409s **`SUPPLIER_IN_USE`** if any `PurchaseReceipt` still references it
  (`details: {purchaseReceipts: count}`) — the one place the DB's own `SetNull`
  isn't enough on its own.

---

## 6. Inventory

**Story:** Jane receives 10 cables from her supplier, sells some, occasionally
drops one, and once a month counts the shelf to catch drift — every one of those
is a ledger entry, never a silent edit to "the number."

The mental model: `StockMovement` is the **ledger** (every change, forever,
append-only — like a bank statement); `ShopInventory` is the **live balance cache**
(always kept in lock-step, in the same transaction, never recomputed on the fly).

### `GET /v1/inventory?shopId=&productId=` — the balance
**Permission:** open, shop access enforced. `shopId` is **required**.
```json
{ "data": [{ "id": "...", "shopId": "...", "productId": "...",
    "product": { "id": "...", "sku": "CBL-USB-C-1M", "name": "USB-C Cable 1m", "barcode": "..." },
    "quantityOnHand": 8, "quantityReserved": 1, "reorderLevel": null, "updatedAt": "..." }], "total": 1, ... }
```
`available = quantityOnHand - quantityReserved` (computed client-side; not a
stored field).

### Receiving stock — `POST /v1/purchase-receipts` (`stock.receive`)
```json
{ "shopId": "<shopId>", "supplierId": "<optional>", "lines": [
    { "productId": "<cableId>", "quantity": 10, "unitCost": 300 } ] }
```
Add `"serialNumbers": ["IMEI1", "IMEI2"]` to a line for a serial-tracked product
(must have exactly `quantity` entries) — one `StockUnit` + one ledger entry **per
serial**, not an aggregate. `unitCost` is never optional: it feeds a company-wide
weighted-average `Product.averageCost`
(`newAvg = (oldAvg × existingTotalQty + unitCost × incomingQty) / totalQty`).
`GET /v1/purchase-receipts` / `:id` — open, shop-scoped; filters
`shopId/supplierId/receivedById/from/to`.

### Writing off — `POST /v1/stock-movements` (`stock.writeoff`)
```json
{ "shopId": "<shopId>", "productId": "<cableId>", "quantity": 1, "reason": "DAMAGED" }
```
`reason` here is restricted to exactly **`DAMAGED` | `WRITE_OFF` | `INTERNAL_USE`**
— every other `StockMovementReason` value is posted internally by other services,
never submitted directly. Optional `stockUnitId` for a serial-tracked unit
(must currently be `IN_STOCK`, else **409 `UNIT_NOT_IN_STOCK`**) — flips that unit
to `DAMAGED` or `WRITTEN_OFF` accordingly. `GET /v1/stock-movements?shopId=...`
(`shopId` required) adds filters `productId/reason (full enum here)/performedById/from/to`.

**The one guard every Inventory write shares:** if a movement would push
`quantityOnHand` below 0 and `CompanySettings.allowNegativeStock` is `false`
(the default) → **409 `INSUFFICIENT_STOCK`**, message names what the balance
would have been.

**Full `StockMovementReason` enum:** `OPENING_BALANCE`(+), `PURCHASE_RECEIPT`(+),
`TRANSFER_IN`(+), `REFUND_RETURN_IN`(+), `ADJUSTMENT_IN`(+), `SALE`(−),
`TRANSFER_OUT`(−), `DAMAGED`(−), `WRITE_OFF`(−), `INTERNAL_USE`(−),
`REFUND_WRITE_OFF`(−), `ADJUSTMENT_OUT`(−).

### Stock-take — raise, then approve
```bash
POST /v1/stock-adjustments           { shopId, reason, lines: [{ productId, countedQty }] }   # stock.adjust - nothing moves yet
POST /v1/stock-adjustments/:id/approve                                                         # stock.adjust.approve - only now it posts
```
Raising snapshots `systemQty` (current on-hand) and computes
`variance = countedQty - systemQty` per line — stored, not recomputed later.
Approving posts one `ADJUSTMENT_IN`/`ADJUSTMENT_OUT` movement per nonzero-variance
line, then flips `status: DRAFT → APPROVED`. The same person can raise **and**
approve their own count (self-approval allowed). Re-approving 409s
**`ALREADY_APPROVED`**.

### Moving stock between branches — dispatch, then receive (or cancel)
```bash
POST /v1/stock-transfers              { fromShopId, toShopId, lines: [{ productId, quantity }] }  # stock.transfer
POST /v1/stock-transfers/:id/receive                                                                # stock.transfer
POST /v1/stock-transfers/:id/cancel                                                                  # stock.transfer
```
Dispatching posts `TRANSFER_OUT` immediately at the source and goes straight to
`IN_TRANSIT` — the destination has **zero** stock until someone there calls
`/receive`, which mirrors a `TRANSFER_IN`. `/cancel` only works while still
`IN_TRANSIT` (else **409 `NOT_IN_TRANSIT`**) and reverses the `OUT` cleanly.
Destination shop must be active (**409 `SHOP_INACTIVE`** otherwise). List/read are
open, shop-scoped on **either** leg (`fromShopId` or `toShopId` in the caller's
shops).

---

## 7. Discounts (`/v1/discount-rates`)

**Story:** Jane doesn't want every markdown to be a cashier's personal judgment
call — a named policy says exactly how far is "normal" and where the hard floor is.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/` | `discount.override` | define a policy |
| GET | `/?isActive=` | open | browse available policies |
| GET | `/:id` | open | one policy |
| PATCH | `/:id` | `discount.override` | edit / deactivate |

```json
// Request
{ "name": "Loyalty Discount", "type": "PERCENT", "value": 10, "maxValue": 20 }
```
`type` is `PERCENT` or `FIXED`. `value` is what `discount.apply` alone can grant
standard; `maxValue` (optional — omit for a fixed, non-negotiable rate) is the
hard ceiling even `discount.override` can't cross — enforced where a discount is
actually *applied*, on an order line (§8), not here. `maxValue < value` always
400s, on create or edit. Whoever can define a policy is exactly whoever's trusted
to personally exceed one (`discount.override`) — not the lower-bar `discount.apply`.
No delete — `PATCH { "isActive": false }`.

---

## 8. Orders — the cart

**Story:** A customer picks up two cables and a watch. Jane's cashier needs
somewhere to hold that — shareable with a colleague, surviving a trip to the back
room — until it's either paid or abandoned.

An `Order` **is** the cart: a real row, not a client-side basket. Adding a line
*reserves* stock (a count against `quantityReserved`), never touching the real
ledger — a cancelled or expired cart leaves zero trace.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/v1/orders` | `order.create` | open a cart |
| GET | `/v1/orders?shopId=&status=&customerId=` | open, shop-scoped | list carts |
| GET | `/v1/orders/:id` | open, shop-scoped | one cart (lazily expires if stale) |
| POST | `/v1/orders/:id/lines` | `order.create` | add a line |
| DELETE | `/v1/orders/:id/lines/:lineId` | `order.create` | remove a line |
| POST | `/v1/orders/:id/park` | `order.create` | hold longer, walk away |
| POST | `/v1/orders/:id/reopen` | `order.create` | bring an expired cart back |
| POST | `/v1/orders/:id/cancel` | `order.cancel` | free exit, no trace |
| POST | `/v1/orders/:id/complete` | `sale.create` **and** `payment.record` | §9 |

### `POST /v1/orders`
```json
{ "shopId": "<shopId>", "customerId": "<optional, for credit sales - see §10>", "label": "guy in blue shirt" }
```
Response: an `Order`, `status: "OPEN"`, `expiresAt = now + cartHoldMinutes` (default 5 min).

### `POST /v1/orders/:id/lines`
| Field | Type | Notes |
|---|---|---|
| `productId` | UUID | required |
| `quantity` | integer ≥1 | required |
| `unitPrice` | number | optional, defaults to `Product.sellingPrice` |
| `isUpsell` | boolean | optional |
| `soldById` | UUID (membershipId) | optional — defaults to the caller if `isUpsell` and omitted |
| `discountRateId` | UUID | optional — a named policy from §7 |
| `discountAmount` | number | optional — see the discount rule below |

```json
{ "productId": "<watchId>", "quantity": 1, "discountRateId": "<loyaltyPolicyId>", "discountAmount": 50, "isUpsell": true }
```
**The discount rule, the thing most worth getting right in a UI:**
- No `discountRateId`, a nonzero `discountAmount` → **ad-hoc**, *always* needs
  `discount.override`, no matter how small — there's no policy to make it "standard."
- With `discountRateId`: omit `discountAmount` to take the policy's standard
  `value` (needs only `discount.apply`). Send a bigger `discountAmount`, within the
  policy's `maxValue` → needs **both** `discount.override` **and** the company
  switch `discountOverrideEnabled` (403 `DISCOUNT_OVERRIDE_DISABLED` if the company
  has it off — this beats the permission, even an OWNER gets blocked). Beyond
  `maxValue` entirely → flat 400 for anyone, override or not.
- Response line carries `discountApprovedById` whenever an override fired — who
  personally signed off.

Response: the whole updated `Order` with recomputed `subtotal/discountTotal/total`.
A `SERVICE` product (§5) skips the stock-reservation step entirely — no
`INSUFFICIENT_STOCK` possible on a service line.

### Lifecycle
- **Expiry is automatic, two ways**: any read/write on a stale `OPEN`/`PENDING`
  cart flips it to `EXPIRED` right then (a mutation then 409s `ORDER_EXPIRED`); a
  background sweep also catches a cart nobody ever revisits, every minute.
- `POST /:id/park` — `OPEN → PENDING`, held for `pendingHoldMinutes` (default 30)
  instead of `cartHoldMinutes` — for "customer stepped out for cash."
- `POST /:id/reopen` — only from `EXPIRED`; re-reserves every line fresh, 409
  `INSUFFICIENT_STOCK` per line if that stock moved on in the meantime.
- `POST /:id/cancel` — body `{ "reason"?: string }` — only from `OPEN`/`PENDING`
  (else `409 ORDER_NOT_EDITABLE`); releases every reservation, zero financial or
  stock-ledger trace.

---

## 9. Sales, payments & commission

**Story:** The cart is right. Now it's real: stock actually leaves the shelf,
money actually lands in a specific till, and anyone who upsold something earns
commission — all in one call, with no way back except a refund (§11).

### `POST /v1/orders/:id/complete` — ring it up
**Permission:** `sale.create` **and** `payment.record`.

```json
{ "payments": [
    { "method": "CASH", "amount": 800 },
    { "method": "MPESA", "amount": 500, "reference": "QGH7X9K2L1" }
  ] }
```
| Field | Type | Notes |
|---|---|---|
| `payments` | array, min 1 | split payments are normal, not an edge case |
| `payments[].method` | `'CASH'` \| `'MPESA'` \| `'CREDIT'` | `CARD`/`BANK` are rejected at the DTO level — no till exists for them |
| `payments[].amount` | number | ≤2 decimals |
| `payments[].reference` | string | **required** for `MPESA` (a human types in the confirmation code) |

**Rules:** `sum(payments.amount)` must equal the order total **exactly**, or 400
naming both numbers. A `CREDIT` leg requires the order's `customerId` to be set
(§8) and that customer to have `isCreditCustomer: true` — see §10 for the limit
check. Nothing commits if any guard fails — the order stays `OPEN`.

```json
// Response - a Sale
{ "data": {
    "id": "...", "saleNumber": "SALE-000001", "type": "NORMAL", "status": "COMPLETED",
    "subtotal": "1300", "discountTotal": "0", "total": "1300", "amountPaid": "1300", "balanceDue": "0",
    "businessDate": "2026-...", "completedAt": "2026-...",
    "lines": [{ "productId": "...", "productName": "...", "sku": "...", "quantity": 2, "unitPrice": "500",
                 "lineTotal": "1000", "unitCost": "300", "isUpsell": false, "refundedQuantity": 0 }, "..."],
    "payments": [{ "method": "CASH", "amount": "800" }, { "method": "MPESA", "amount": "500", "reference": "QGH7X9K2L1" }],
    "commissionEntries": [{ "type": "ACCRUAL", "basisAmount": "300", "rateType": "PERCENT", "rateValue": "10", "amount": "30" }]
} }
```
`saleNumber` is sequential and gap-free per company (a Postgres advisory lock, not
a guessable counter). `unitCost` on each line is `Product.averageCost` **frozen at
the moment of sale** — renaming/repricing a product later never touches a past
receipt. A serial-tracked product picks its exact unit (by whichever's still
`IN_STOCK`) only at this moment, not at add-line time — a race just 409s
`INSUFFICIENT_STOCK` like any other oversell. Commission accrues only for lines
with `isUpsell: true`, and only if `CompanySettings.commissionOnUpsellEnabled`
(default on) — the fact `isUpsell` is still recorded either way, it just doesn't
always become payable.

### Reading it back

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/v1/sales?shopId=&customerId=&soldById=&from=&to=` | open, shop-scoped | list sales |
| GET | `/v1/sales/:id` | open, shop-scoped | one sale |
| GET | `/v1/sales/:id/receipt` | open, shop-scoped | render-ready receipt |
| GET | `/v1/payments?shopId=&saleId=&method=&from=&to=` | open, shop-scoped | all money, sales+refunds+repayments combined |
| GET | `/v1/commission-entries?shopId=&membershipId=&status=&from=&to=` | open, shop-scoped + privacy guard | commission ledger |

`GET /v1/sales/:id/receipt` aggregates, in one call, what would otherwise take
three: the company's `receiptHeader`/`receiptFooter` and `branding`
(`primaryColor`/`secondaryColor`/`tertiaryColor`/`logoUrl`, §2), the shop's own
name/address/phone, and the sale's frozen lines/payments/totals. Pure
presentation — no new model, no side effect, safe to call repeatedly.

**Commission's privacy guard** (the one thing worth knowing before building a
commission screen): without `commission.manage`, `?membershipId=` is **silently
ignored** — the caller always sees only their own entries, never a colleague's,
regardless of what they pass. A holder of `commission.manage` gets the filter
honored exactly as asked.

`CommissionEntry.type` is `'ACCRUAL'` (positive, from a sale) or `'CLAWBACK'`
(negative, from a refund — see §11); an accrual is never edited or deleted, only
offset by a later clawback, so reported commission cost always stays honest.

---

## 10. Customers & credit

**Story:** Not everyone pays on the spot. A customer is who a sale is for; credit
is what they still owe, tracked as a running ledger — never a field anyone edits
by hand.

### Customers (`/v1/customers`, `customer.manage` — CASHIER holds this, they register walk-ins)

| Method | Path | Purpose |
|---|---|---|
| POST | `/` | register a customer |
| GET | `/?search=&isActive=&isCreditCustomer=` | list/search |
| GET | `/:id` | one customer, with `account: {balance, currency}` |
| PATCH | `/:id` | edit |
| GET | `/:id/statement` | paged ledger + balance + terms |
| GET | `/:id/outstanding` | unpaid credit sales, with computed due dates |
| POST | `/:id/opening-balance` | `credit.manage` — one-time, migrating off paper |
| POST | `/:id/write-off` | `credit.manage` — forgive debt, never delete it |

```json
// POST /v1/customers
{ "name": "Peter Mwangi", "phone": "0722000111", "isCreditCustomer": true, "creditLimit": 5000, "creditTermsDays": 14 }
```
A `CustomerAccount` (balance 0) is created in the same call for every customer,
whether or not they ever buy on credit.

```json
// GET /:id/outstanding
{ "data": [{ "saleNumber": "SALE-000002", "total": "4000", "amountPaid": "0", "balanceDue": "4000",
             "dueDate": "2027-01-12T00:00:00.000Z", "isOverdue": false }], "totalOutstanding": "4000" }
```

```json
// POST /:id/opening-balance - rejected once the account has ANY history
{ "amount": 800, "note": "migrated from paper ledger" }
// 409 ACCOUNT_NOT_EMPTY if it's not genuinely the first entry

// POST /:id/write-off
{ "amount": 300, "reason": "customer disputed, goodwill write-off" }
```

### Selling on credit — just a payment method, not a special sale

Add `{ "customerId": "<id>" }` when opening the order (§8), then include a
`CREDIT` leg in `complete()` (§9):
```json
{ "payments": [{ "method": "CASH", "amount": 1500 }, { "method": "CREDIT", "amount": 1500 }] }
```
**The credit limit gate:** if the credit leg would push `balance > creditLimit`,
it's **409 `CREDIT_LIMIT_EXCEEDED`** (message names the projected balance and the
limit) — unless the caller holds `credit.manage`, in which case it goes through
and is audited. Same "permission beats the system's own guard" shape as
`discount.override` beating a policy's `maxValue`.

### `POST /v1/credit-repayments` (`credit.repayment` to create, `credit.manage` to list/read)
```json
{ "customerId": "<id>", "shopId": "<shopId>", "payments": [{ "method": "CASH", "amount": 1000 }] }
```
No `allocations` → **oldest unpaid credit sale first**, automatically. To settle a
specific invoice instead:
```json
{ "...": "...", "allocations": [{ "saleId": "<specificSaleId>", "amount": 1000 }] }
```
One transaction moves the customer's ledger balance, that sale's own
`balanceDue`, and the shop's till (a real `Payment` + `ShopAccountEntry`) all
together.

---

## 11. Refunds (`/v1/refunds`)

**Story:** A `Sale` is frozen forever the moment it's created. Undoing part of it
needs a brand-new record pointing back at it — never a rewrite.

### `POST /v1/refunds` — `refund.create` (one person both approves and processes it)
| Field | Type | Notes |
|---|---|---|
| `saleId` | UUID | required |
| `items` | array, min 1 | `{ saleLineId, quantity, disposition: 'RESTOCK'\|'WRITE_OFF', stockUnitId? }` |
| `agreedAmount` | number | what was **actually** handed back or forgiven |
| `reason` | string | required |
| `payments` | array | **omit entirely** for a credit-sale refund (see below); otherwise CASH/MPESA legs summing to `agreedAmount` |

```json
{ "saleId": "<saleId>", "items": [{ "saleLineId": "<lineId>", "quantity": 1, "disposition": "RESTOCK" }],
  "agreedAmount": 1000, "reason": "customer changed their mind",
  "payments": [{ "method": "CASH", "amount": 1000 }] }
```
```json
// Response
{ "data": { "refundNumber": "REFUND-000001", "computedLineValue": "1000", "agreedAmount": "1000",
    "variance": "0", "status": "COMPLETED", "items": [...], "payments": [...] } }
```
**`disposition`**: `RESTOCK` puts the goods back on the shelf (`quantityOnHand`
rises); `WRITE_OFF` returns them then immediately condemns them (net-zero
inventory, but the ledger honestly shows both movements — a damaged return isn't
the same story as a never-sold unit, even though the shelf count lands the same).
A serial-tracked line needs `stockUnitId` naming the exact unit, `quantity: 1`.

**Money vs. goods are deliberately decoupled**: `agreedAmount` doesn't have to
equal `computedLineValue` (what the lines were worth) — a negotiated lower
refund is recorded honestly via `variance`, never silently absorbed.

**Credit-sale refunds skip `payments` entirely** — they reduce the customer's
ledger balance via a `REFUND_CREDIT` entry and that sale's own `balanceDue`
instead of paying out real cash (there may never have been cash to give back).
Sending `payments` on a credit-sale refund is rejected 400.

**Commission clawback** fires automatically (if
`CompanySettings.commissionClawbackOnRefund`, default on) for any refunded line
that earned an `ACCRUAL` — a negative `CLAWBACK` entry, pro-rated by refunded
quantity; the original accrual is never touched.

Over-refunding (more than was ever sold, or a sale already `FULLY_REFUNDED`) is
**409 `OVER_REFUND`** / **409 `SALE_FULLY_REFUNDED`**. `GET /v1/refunds` / `:id`
are open reads, shop-scoped, filterable by `shopId/saleId/from/to`.

---

## 12. Treasury

**Story:** Every evening, Jane needs one honest answer: is the money that should
be in the drawer actually there?

### Expenses (`/v1/expenses`, `treasury.expense`)
```json
{ "shopId": "<shopId>", "category": "Airtime", "amount": 200, "paidFromAccountId": "<cashAccountId>" }
```
Money leaving a till for a cost, not a sale. `GET /v1/expenses?shopId=&from=&to=`.

### Transfers (`/v1/account-transfers`, `treasury.transfer`)
```json
{ "fromAccountId": "<cashAccountId>", "toAccountId": "<mpesaAccountId>", "amount": 500, "reference": "EOD bank deposit" }
```
Banking the day's cash, or moving it onto M-Pesa — one call posts both the `OUT`
and `IN` legs together. `GET /v1/account-transfers?accountId=`.

### Day-close (`/v1/day-closes`)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/preview?shopId=&businessDate=` | open, shop-scoped | read before counting |
| POST | `/close` | `day.close` | commit the count |
| GET | `/` , `/:id` | open, shop-scoped | history |

The day **auto-opens** on first money movement — nobody clicks an "open" button.

```json
// GET /preview?shopId=...
{ "data": { "accounts": [
    { "rail": "CASH", "opening": "0", "expected": "2000", "entries": [{ "direction": "IN", "amount": "1500", "source": "SALE_PAYMENT" }, "..."] },
    { "rail": "MPESA", "opening": "0", "expected": "500", "entries": [...] }
  ] } }
```
`expected` is simply the till's live `currentBalance` — correct by construction,
because every past close already forced it to match what was counted.

```json
// POST /close
{ "shopId": "<shopId>", "accounts": [
    { "accountId": "<cashAccountId>", "countedBalance": 1900, "varianceNote": "till was 100 short, unexplained" },
    { "accountId": "<mpesaAccountId>", "countedBalance": 500 }
  ] }
```
**Every till for the shop must be counted in one call** (400 otherwise).
`varianceNote` is **required** on any rail whose `countedBalance` doesn't match
`expected` — that note is the entire point of the number. Closing posts one
`ADJUSTMENT` entry per nonzero variance, forcing `currentBalance` to exactly the
counted figure — so tomorrow's `opening` is always the *counted* number, never the
expected one, with nothing separately tracked to make that true. Closing is
**final**: re-closing 409s **`ALREADY_CLOSED`**; a mistake found later is a new
entry tomorrow, never a reopen.

**`CompanySettings.requireDayCloseBeforeSales`** (off by default, §2): when on,
any money-moving call (a sale, refund, repayment, expense, transfer) 409s
**`DAY_NOT_CLOSED`** if an **older** day for that shop is still `OPEN`, naming the
exact date blocking it. Closing that older day unblocks everything immediately.

---

## 13. Audit logs (`GET /v1/audit-logs`)

**Story:** Every write in this API has already been quietly recording itself —
this is where "who did this, and when" gets read back.

**Permission:** `audit.view`.
Query: `userId?` (a plain string — Better Auth ids, not UUIDs), `shopId?`,
`entityType?`, `action?`, `from?`/`to?` (date range on `createdAt`).

```json
{ "data": [{ "id": "...", "shopId": "...", "userId": "...", "action": "order.complete",
    "entityType": "Sale", "entityId": "...", "before": null, "after": { "saleNumber": "SALE-000001" },
    "ipAddress": "::1", "createdAt": "...", "user": { "email": "...", "name": "..." } }] }
```
`action` uses the same vocabulary as permission keys (`order.complete`,
`membership.override.set`, `dayClose.close`, ...). `user` is resolved by a second
batch lookup, not a join — `AuditLog.userId` is a deliberate soft reference (no
FK), so a user that's since been removed from Better Auth entirely comes back as
`user: null` rather than breaking the row. The system's own background sweep
(§8's cart-expiry cron) attributes its rows to a `system:cart-expiry-sweep`
sentinel, not a real person — a visible, intentional exception, not a bug.

