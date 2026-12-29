---
target: the homepage
total_score: 21
max_score: 32
na_heuristics: 7,10
p0_count: 0
p1_count: 3
target_identity: "file:/Users/kibo/Desktop/kibo-app/speedPOS/customerfacing/src/app/page.tsx"
target_fingerprint: "sha256:ad8148b953185ea2419c662c20d43d63f7d58e8b1e3525a277cc13533ae1bf1e"
target_path: /Users/kibo/Desktop/kibo-app/speedPOS/customerfacing/src/app/page.tsx
timestamp: 2026-12-29T14-51-45Z
slug: src-app-page-tsx
---
Method: dual-agent (A: isolated design-review sub-agent · B: isolated detector/browser-evidence sub-agent)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Mobile menu has `aria-expanded`/icon swap; no "active section" indicator for the single-page anchor nav. |
| 2 | Match System / Real World | 4 | M-Pesa, KES, "shilling," notebook/WhatsApp-tab metaphors, Swahili payoff phrase — speaks the Kenyan shop-owner's language fluently. |
| 3 | User Control and Freedom | 2 | "Start free," "Talk to us," and "Log in" all resolve to the identical `/sign-in` href — no actual lower-commitment exit exists. |
| 4 | Consistency and Standards | 2 | Nav's "How it works" (`#payments`) and hero's "See how it works" (`#mechanism`) point to different sections under near-identical labels; a committed "Pricing" nav item was never built. |
| 5 | Error Prevention | 2 | No forms to validate, but the mismatched CTA destinations above are an unprevented expectation error with no signal distinguishing them. |
| 6 | Recognition Rather Than Recall | 4 | Primary CTA repeated identically in nav, hero, closing section, and footer; icon-only mobile toggle carries a text `aria-label`. |
| 7 | Flexibility and Efficiency | n/a | Persuade-mode landing page; no power-user workflow to accelerate. |
| 8 | Aesthetic and Minimalist Design | 2 | Hero viewport stacks headline + subhead + 2 CTAs + full-width stock photo + 3-card ledger animation + SVG + total card + caption — the one differentiated idea competes with generic decorative photography for the same visual weight. |
| 9 | Error Recovery | 2 | No error states exist, but "Talk to us" silently landing on a sign-up screen gets no acknowledgment that this wasn't the promised path. |
| 10 | Help and Documentation | n/a | Persuade-mode landing page; no task documentation expected. |
| **Total** | | **21/32** | **Acceptable (~66%)** |

## Design Specificity Verdict

**LLM assessment**: The page is authored for Salio specifically, not a generic POS/SaaS template. The hero thesis ("Every shilling, accounted for — not just the sale"), the three-ledger reconciliation motif, the M-Pesa-derived payoff phrase "Salio lako ni sawa," the KES-formatted numbers, and the mechanism-section copy (commission clawback "never edited," oldest-first credit repayment, day-close variance "noted" not absorbed) map almost line-for-line onto PRODUCT.md's actual capability list — an unrelated POS could not lift this copy unchanged. The one place specificity slips: the hero and problem-section photos are generic "shopkeeper behind a counter" stock imagery that isn't verifiably Kenyan and does no thesis-specific work, unlike everything else on the page.

**Deterministic scan**: `impeccable detect --json` against `src/app/page.tsx` and every file in `src/components/marketing/` returned exit code 0, zero findings. No design-system drift, slop patterns, or implementation shortcuts detected mechanically.

**Visual overlays**: Not available — no browser automation/CDP tool is exposed in this session, so the live-server injection/overlay step was skipped per the documented fallback. A supplementary `curl` of the server-rendered HTML confirmed a clean landmark structure (one `header`/`nav`/`main`/`footer`, six `section`s), correct heading order (single `h1` → four `h2` → four `h3`), and that both `<img>` tags carry descriptive, non-empty `alt` text. This is static-HTML corroboration only — contrast, overlap, and responsive breakage were not visually verified by either assessment.

## Overall Impression

The page's core bet — making "we track the whole money trail" literal by animating three private balances into one reconciled total — is genuinely built, genuinely specific to this product, and nowhere fakes evidence it doesn't have. But the build drifted from its own recorded direction contract in several concrete ways (CTA before proof instead of after, a dropped Pricing nav item, mismatched anchor labels), and one accessibility claim is independently confirmed by computed contrast math, not just asserted. The biggest opportunity: tighten the hero to the one proof it's actually built around, and make every CTA on the page honest about where it goes.

## What's Working

- **Evidence discipline is genuinely honest**: the ledger demo is labeled "Jane's Electronics, Thursday close — illustrative data," and nowhere on the page is a fabricated testimonial, logo, or usage count — it follows PRODUCT.md's "Evidence on Hand: none" constraint to the letter.
- **Mechanism copy is load-bearing, not decorative**: the four mechanism-section items (commission clawback, credit ledger, day-close variance, per-branch access) are concrete and traceable straight to PRODUCT.md's capability list — proof-by-specificity, not marketing fluff.
- **Motion is accessibility-aware by default**: `count-up.tsx` and `hero-ledgers.tsx` both check/respect `prefers-reduced-motion` before and during animation — not a bolt-on afterthought.

## Priority Issues

**[P1] CTAs collapse to one destination that isn't what two of them promise**
- **Why it matters**: `closing-cta.tsx`'s "Start free" and "Talk to us," and `site-nav.tsx`'s "Log in," all resolve to the identical `/sign-in` href. The direction contract's own STORY promises two distinct exits ("start a free account or book a demo"). A visitor clicking "Talk to us" expecting a lower-commitment conversation instead lands on what reads as an account-creation screen — for a product with zero customer proof, this is the worst moment to feel misled.
- **Fix**: Build an actual contact/demo path for "Talk to us" (mailto, booking link, or form), or collapse to one honest CTA until that path exists.
- **Suggested command**: `/impeccable harden`

**[P1] Hero asks before it proves, inverting the committed contract**
- **Why it matters**: `page.tsx` renders the CTA buttons before the hero photo and the `HeroLedgers` reconciliation, while the recorded FIRST VIEWPORT contract specified the CTA sits *below* the reconciliation payoff. The page's whole structural bet is "see the reconciliation, then act" — asking first undercuts it, and the generic stock photo between the ask and the proof adds length without adding evidence.
- **Fix**: Move the CTA below `HeroLedgers`, or duplicate one there; consider cutting or shrinking the stock photo so it stops competing with the bespoke ledger animation for visual weight.
- **Suggested command**: `/impeccable layout`

**[P1] Body text fails WCAG AA contrast against the Cream background — confirmed by computed contrast, not just inspection**
- **Why it matters**: `--muted-foreground` (`oklch(0.556 0 0)`) is used as real reading text throughout — hero subhead, nav links, footer copy — all sitting directly on `--background` (#F3EEE3), not on a white card. Computing it: this gray's relative luminance is ≈0.172; against Cream's ≈0.872, that's a **4.16:1** contrast ratio — below the 4.5:1 minimum required for normal-weight text under 24px (the hero subhead is 20px/400-weight, nav links are 16px/500-weight; neither qualifies for the 3:1 "large text" exemption). The same gray against white cards computes to 4.73:1, which *does* pass — so the failure is specific to text sitting on the page background, not the cards. Notably, `globals.css`'s own comments (lines ~158-164) already document and fix this exact problem for `--border`/`--input` against this exact background; `--muted-foreground` never got the same treatment, despite body text needing a stricter ratio than a border does.
- **Fix**: Retint `--muted-foreground` (or add a background-aware variant) so it clears 4.5:1 against both Cream and white.
- **Suggested command**: `/impeccable audit`

**[P2] Nav and hero point "how it works" at two different places, and a committed nav item never shipped**
- **Why it matters**: Nav's "How it works" links to `#payments`; the hero's "See how it works" links to `#mechanism` — near-identical labels, different destinations. Separately, the recorded direction contract specified nav links "Features, Pricing, Log in"; `site-nav.tsx` shipped only Features and "How it works" — no Pricing link or section exists anywhere, leaving a purchase-minded visitor with zero pricing signal before being asked to sign up.
- **Fix**: Align the two "how it works" labels to one destination; either build a lightweight pricing section/anchor or explicitly decide pricing is deferred (and update the surface brief to match reality either way).
- **Suggested command**: `/impeccable clarify`

**[P2] The brand's single accent color carries two contradictory meanings**
- **Why it matters**: `--warning` (#D9541E / Burnt Orange) is both the hero's "all balanced, reconciled" success accent (the checkmark and ring around "Salio lako ni sawa") and the app-wide semantic token for caution/danger, per its own code comment ("upsell badges, active discounts, cart-expiry warnings"). The homepage teaches visitors orange+checkmark = "all good" while the same variable means "needs attention" elsewhere in the shipping product.
- **Fix**: Give the hero's reconciliation accent its own token (e.g. `--brand-accent`) even if it resolves to the same hex today, so the two meanings can diverge safely later.
- **Suggested command**: `/impeccable clarify`

## Persona Red Flags

**Jordan (confused first-timer)**:
- No pricing is visible anywhere on the page (committed in the direction contract, never built) — Jordan must click "Start free" blind to learn what it costs.
- Clicking "Talk to us" silently lands on the same `/sign-in` screen as "Start free" — Jordan wanted a human conversation and instead faces an account-signup form.
- "Salio lako ni sawa" is the literal headline of the closing section with no inline translation at that spot — the English gloss appeared once, earlier, in the hero, and Jordan may not carry it that far.

**Riley (stress tester)**:
- Confirmed by inspection: "Start free" (nav, hero, footer, closing), "Log in," and "Talk to us" all resolve to the exact same `/sign-in` href — the "book a demo" path promised in the direction contract's STORY was never actually built.
- On mobile, the ledger grid drops to one column and stacks below an already-tall hero photo — the contract's "within one viewport" reconciliation claim can't hold on a phone-width screen.
- The KES count-up animation fires once per page load and never replays on re-scroll — not broken, but a discoverable one-shot behavior if a visitor expects the "proof" to replay.

**Casey (distracted mobile user)**:
- The desktop nav's "Log in"/"Start free" pair is hidden on mobile (`hidden sm:flex`) — the only CTA reachable without scrolling back to the hero is inside the hamburger menu, an extra tap a one-handed, impatient visitor is unlikely to take.
- The hero alone (photo + 3 stacked ledger cards + SVG + total card + caption) is a long scroll before reaching any other content, on a page likely being skimmed between interruptions.

## Minor Observations

- The mobile hamburger button is 36px (`size-9`) — under the commonly-cited 44×44pt comfort target, though it still clears WCAG 2.5.8 AA's stricter 24px-with-spacing minimum; worth revisiting once more touch targets exist nearby.
- The mobile nav menu has no backdrop-click-to-close and no focus trap.
- `docs/design.md` is a borrowed structural system (Shopify's 8px/pill radii, Inter-at-400/550) re-skinned with Salio's palette — consistent with the OWN-WORLD contract's intent, but there is still no Salio-native `DESIGN.md`; the surface contract's own FINISH line ("this build ends with the finish review, the verdict, DESIGN.md") hasn't been discharged yet.
- Page `<title>`/meta description were set, but social-preview (OpenGraph) image was not checked in this pass.

## Questions to Consider

- If the three-ledger reconciliation is the entire thesis, why does a generic, non-attributable stock photo get equal visual weight and come first in the scroll order?
- What does a skeptical Kenyan shop owner need to see before typing a phone number into "Start free" for software with zero other customers — and where on this page is that reassurance?
- Are "Start free," "Log in," and "Talk to us" meant to be one unified funnel, or did "book a demo" simply not get built — and if the former, should the copy stop promising three different things?
