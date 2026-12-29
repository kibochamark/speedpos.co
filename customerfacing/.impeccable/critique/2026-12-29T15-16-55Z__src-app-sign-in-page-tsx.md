---
target: the auth pages (sign-in, forgot-password, reset-password)
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:/Users/kibo/Desktop/kibo-app/speedPOS/customerfacing/src/app/sign-in/page.tsx"
target_fingerprint: "sha256:143803004d4b60bc9ea2ad7e94eb55b58e0cd02b8a430f739706af85602136de"
target_path: /Users/kibo/Desktop/kibo-app/speedPOS/customerfacing/src/app/sign-in/page.tsx
timestamp: 2026-12-29T15-16-55Z
slug: src-app-sign-in-page-tsx
---
Method: dual-agent (A: isolated design-review sub-agent · B: isolated detector/browser-evidence sub-agent)

Scope: the auth flow as one connected path — `/sign-in`, `/forgot-password`, `/reset-password`.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Good per-field spinners and label swaps; the reset-password success state is a bare 1.5s `setTimeout` with no visible progress. |
| 2 | Match System / Real World | 3 | `forgot-password`'s H1 is "Reset your password," but that screen only *requests a link* — the actual reset happens on the next page, titled "Set a new password." The label promises an action it doesn't perform. |
| 3 | User Control and Freedom | 2 | `forgot-password`'s post-submit confirmation is a dead end (no "try a different email"), while `reset-password`'s invalid-token state *does* offer a named recovery link — inconsistent escape-hatch treatment between two near-identical states. |
| 4 | Consistency and Standards | 2 | `globals.css` documents `radius-full` as "the exclusive button/pill/badge radius... never crossing" with the card radius. `button.tsx`'s `buttonVariants` uses `rounded-lg` (or similar) on every size and never `rounded-full` — every button on all three pages (and the app) contradicts the system's own written rule. |
| 5 | Error Prevention | 3 | Yup schemas catch empty/invalid email, short password, and mismatched confirm-password before submit. |
| 6 | Recognition Rather Than Recall | 3 | Password show/hide toggle; `forgot-password`'s confirmation echoes the entered email back. |
| 7 | Flexibility and Efficiency | 2 | No SSO/magic-link, but `autoComplete` attributes support password-manager autofill — the realistic lever for a 3-screen flow. |
| 8 | Aesthetic and Minimalist Design | 3 | Clean single-card layouts, generous whitespace; docked slightly for the title/action mismatch above. |
| 9 | Error Recovery | 3 | Errors surface via both a `role="alert"` banner and a toast with the same message — functionally fine, mildly redundant. Invalid/expired token path has a named recovery action. |
| 10 | Help and Documentation | 1 | No help/contact surface anywhere in the flow, and no acknowledgment that self-serve sign-up doesn't exist yet. |
| **Total** | | **25/40** | **Acceptable (62.5%)** |

## Design Specificity Verdict

**LLM assessment**: A competent but generic Operate-mode auth shell that happens to say "Salio." Strip the wordmark and the single brand-accent touch and this is indistinguishable from a stock auth scaffold. The one genuinely specific detail is the `you@shop.co.ke` placeholder — a real, small, correct nod to the audience. The homepage's own tagline ("Every shilling, accounted for") never surfaces anywhere in this flow — a missed, free opportunity to tie the auth gate back to the brand's core claim. One quietly honest piece of brand-true *behavior*, even if invisible as "design": `forgot-password` always shows the identical confirmation regardless of whether the account exists, correctly mirroring both Better Auth's timing-attack mitigation and PRODUCT.md's "never silently absorb a discrepancy" principle.

**Deterministic scan**: `impeccable detect --json` against all three page files returned exit code 0, zero findings.

**Visual overlays**: Not available — no browser automation/CDP tool exposed in this session, skipped per the documented fallback. Supplementary `curl` of all three routes (including `/reset-password` with no token and with `?error=INVALID_TOKEN`) confirmed all four render full HTML with no crash and no blank page; correct label/input association on every field; the no-token and invalid-token states render identical, sensible static content instead of the form.

## Overall Impression

Mechanically, this is a solid, consistent three-screen flow — same validation pattern, same loading/error treatment, genuinely low cognitive load. But it reads as unexamined in two specific ways: a written design-system rule (pill-only buttons) that the shared `Button` component never implements, and zero acknowledgment of the one real structural gap in this product right now — there is no self-serve way to get an account.

## What's Working

- **Honest security copy matching the product's own principle**: `forgot-password` always shows the same confirmation regardless of account existence.
- **Rigorous, documented contrast fixes**: `--muted-foreground` and `--border` were both measured and manually corrected past shadcn's defaults to clear WCAG AA against the cream background — unusually careful for a first pass.
- **Identical state-handling pattern across all three forms** (Formik+Yup, disabled-while-submitting, inline errors, spinners, toast+banner) makes the three screens feel like one flow even where visual specificity is thin.

## Priority Issues

**[P1] Validation errors aren't wired to their inputs for assistive tech** — every field sets `aria-invalid` but never `aria-describedby` pointing at the error message, across all three forms. A screen-reader user hears "invalid" with no stated reason, on the only way in or out of the product. **Fix**: give each error `<p>` an `id` and reference it via `aria-describedby`. → `/impeccable harden`

**[P1] Primary buttons and the password toggle sit under the 44px comfort target** — every submit button uses `size="lg"` (36px tall); the password-visibility toggle resolves to about 32px. Both clear WCAG 2.5.8 AA's stricter 24px-with-spacing minimum, so this isn't a hard violation, but it's tight for a distracted one-thumb user tapping the exact controls that complete the task. **Fix**: give primary form actions a taller dedicated size, and more hit area on the password toggle. → `/impeccable harden`

**[P1] No path for a visitor who doesn't have an account yet** — `/sign-in` has no copy addressing account creation, and the only provisioning route is an internal, non-public one. Not a bug (no self-serve sign-up exists by design, per PRODUCT.md), but the UI gives zero acknowledgment of that constraint — a brand-new owner/manager has no next step. **Fix**: one line under the form — "New to Salio? Ask your shop owner or admin to set up your account." Costs nothing, closes the dead end without fabricating a signup flow. → `/impeccable onboard`

**[P2] The shared `Button` component contradicts the documented pill-radius design rule** — `globals.css` states `radius-full` is "the exclusive button/pill/badge radius," but `button.tsx`'s `buttonVariants` never uses it, on any size. This is the one explicit geometric brand rule the system wrote down for itself, silently unimplemented everywhere `Button` is used — not just these three pages. **Fix**: switch `buttonVariants`' base and size classes to the `full` radius token (needs app-wide visual review, since this changes a shared component). → `/impeccable shape`

**[P2] `forgot-password`'s confirmation is a dead end; `reset-password`'s equivalent failure state isn't** — once the reset link is "sent," there's no way to correct a mistyped email short of the browser back button, while the sibling invalid-token state does supply a named recovery link. **Fix**: add a small "Wrong email? Try again" affordance to the sent state. → `/impeccable polish`

## Persona Red Flags

**Jordan (first-timer)**: no account, no indication of how to get one — abandons before attempting login. "Reset your password" promises an action the page doesn't perform (it only sends a link), which may confuse expectations. No way back to fix a mistyped email once "sent."

**Sam (accessibility-dependent)**: hears "invalid" with no reason on every validation error, on every form (see P1). `reset-password`'s `confirmPassword` field is wrapped in an `InputGroup` (`role="group"`) with no addon inside it — an ARIA group that announces grouping for no functional reason, pure noise. Labels, `htmlFor`/`id` pairing, and focus-visible styling are otherwise genuinely solid — no red flag there.

**Casey (mobile)**: smallest interactive targets on the page (submit button, password toggle) are the ones that complete the task, both under the 44px comfort target (see P1). Confirmation/success states aren't persisted anywhere — an interrupted flow (app switch, call) that returns to a reloaded tab loses the "link already sent" state with no memory, risking a duplicate request. Layout itself is mobile-fine: single column, no horizontal competition for thumb reach.

## Minor Observations

- `docs/design.md` is still the unmodified Shopify world template (frontmatter `name: Shopify`, Shopify's own hero copy and green tokens) — partially mined for radius/typography values but never rewritten to describe Salio's own system.
- `docs/brand.md` is an empty, unused duplicate file — the real source of truth (`brand.md` at the project root, correctly cited by every `globals.css` comment) is populated and current; this isn't a missing-documentation gap, just a stray empty file worth deleting so it doesn't mislead the next person who finds it.
- None of the three pages override the route `<title>` — all three browser tabs show the identical global title, so a user with multiple auth tabs open can't tell them apart from the tab bar.
- `autoComplete="email"` is used on both email inputs; `"username"` is the more canonical value password managers expect on a login form specifically.
- Toast and the inline `role="alert"` banner fire with the identical message on every failed submit — not wrong, mildly redundant.
- `SalioWordmark`'s `size="lg"` prop maps to the `text-display-sm` token rather than anything named "lg" in the type scale — harmless naming mismatch.

## Questions to Consider

- If the entire brand presence on these pages is one wordmark and one accent line, does Salio still read as distinct once this same shell is reused across the rest of the app, or does it quietly become "another shadcn dashboard"?
- Forgot-password is arguably the single most stressful moment in this flow — a shop owner worried about losing access mid-shift — so why is its copy exactly as neutral as "Welcome back"? What would real reassurance look like here without breaking Operate mode's no-persuasion posture?
- The design system wrote down a non-negotiable rule (pill-only buttons) that the shared `Button` component never implements — was that dropped on purpose, or just unexamined scaffolding, and what else in `docs/design.md` is aspirational rather than real?
