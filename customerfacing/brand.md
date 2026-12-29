# SpeedPOS Brand

Three colors, matching the `primaryColor` / `secondaryColor` / `tertiaryColor`
fields on `CompanySettings` (speedposservice) — each one earns its place by
doing a distinct job on the till, not just "looking nice together."

## Colors

| Role | Name | Hex | RGB | Usage |
|---|---|---|---|---|
| Primary | Ink Black | `#111111` | `rgb(17, 17, 17)` | Brand, primary buttons, headings. Near-black rather than pure black — softer on a screen a cashier stares at all shift. **Inverts in dark mode** (becomes the button's text color, Cream becomes its fill) — pure black on a near-black dark background has no contrast, so this is the one brand color that swaps roles rather than staying fixed. |
| Secondary | Burnt Orange | `#D9541E` | `rgb(217, 84, 30)` | Retail energy: upsell badges, active discounts, cart-expiry warnings. Stays the same color in both light and dark mode — saturated enough to read clearly against either. |
| Tertiary | Cream | `#F3EEE3` | `rgb(243, 238, 227)` | The app's base surface tone (background), not a status color — paired with Ink Black text for a warm, paper-like page rather than stark white. In dark mode this is what Ink Black's text becomes, not a background. |

## Setting them on the backend

```
PATCH /v1/companies/me/settings
{ "primaryColor": "#111111", "secondaryColor": "#D9541E", "tertiaryColor": "#F3EEE3" }
```
Accepts hex (`#abc` / `#aabbcc` / `#aabbccdd`) or `rgb()`/`rgba()`. Also on
`CompanySettings`: `logoUrl` (a valid `http(s)` URL). These four fields come
back together in `GET /v1/sales/:id/receipt`'s `branding` object, and in
`GET /v1/companies/me`'s `settings`.

## Semantic / status colors (not brand colors)

Separate from the three above — these drive toast notifications and status
badges, where the signal (error/warning/success/info) matters more than
brand identity. Rich/deep rather than the bright defaults most UI kits ship:

| Status | Name | Hex | Notes |
|---|---|---|---|
| Error | Burgundy | `#7A1F2B` | Not red — see `src/components/ui/sonner.tsx`. |
| Warning | Burnt Orange | `#D9541E` | Reuses the brand's own secondary color — its stated job already *is* "warning." |
| Success | Emerald | `#065F46` | "Money arrived, this worked" — the old tertiary brand color, repurposed here since nothing else needed it. |
| Info | Deep Navy | `#1E3A5F` | A rich ink-blue, not a bright "info blue." |

## Reference

Full palette exploration (swatches, usage rationale, a live preview): see the
"SpeedPOS Brand Colors" design artifact from this project's planning session
(note: that artifact still shows the original Sapphire/Amber/Emerald
palette — this file is the current source of truth, not the artifact).
