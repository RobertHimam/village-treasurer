# ADR 0016 — Visual design system

**Status:** accepted 3 December 2026; **superseded by [ADR 0048](0048-ui-ux-redesign-ledger-clarity.md)** (22 December 2026). Isi historis dipertahankan sebagai catatan keputusan lama. Supplements ADR 0005 and PRD §6.

## Context

Phase 1 has a complete, reviewed application but its interface still uses the
default neutral component theme. The treasurer uses the app mostly from a phone
and needs to enter transactions quickly and read balances without ambiguity.
The request is to make the interface look professional, clean, and trustworthy
without changing product scope, business rules, or the Indonesian UI language.

The `ui-ux-pro-max` skill was used to search its curated catalog. The first
design-system suggestion (Glassmorphism, dark background, landing-page pattern)
was rejected because it does not fit an internal bookkeeping tool used on a
phone. A narrower search matched **Banking/Traditional Finance** with
**Minimalism & Swiss Style**, which is intended for enterprise dashboards and
professional tools. The verified output is persisted in
`design-system/kas-rt-31/MASTER.md`.

## Decision

1. **Style:** Minimalism & Swiss Style — grid-based, generous white space, high
   contrast, clear type hierarchy, no decorative gradients or glass effects.
2. **Mode:** light mode only. Dark mode is not part of this decision; it can be
   added later with its own ADR.
3. **Colour tokens** (light mode):

   | Token | Value |
   | --- | --- |
   | Primary / ring | `#0F172A` (slate navy) |
   | Primary foreground | `#FFFFFF` |
   | Secondary | `#1E3A8A` (trust blue) |
   | Accent | `#A16207` (muted gold, used sparingly) |
   | Background | `#F8FAFC` |
   | Foreground | `#020617` |
   | Card | `#FFFFFF` |
   | Muted / border | `#E8ECF1` / `#E2E8F0` |
   | Destructive | `#DC2626` |

4. **Typography:** IBM Plex Sans for both headings and body, with the existing
   system sans-serif as fallback. Rupiah amounts keep `tabular-nums`.
5. **Density and motion:** standard density; hover and focus transitions
   150–250 ms; visible keyboard focus; `prefers-reduced-motion` honoured. No
   scroll-reveal choreography on utility pages.
6. **Layout:** a compact single-row header, a persistent section nav, and a
   content column that keeps forms visible on a phone. Mobile lists use cards
   rather than horizontally scrolling tables.
7. **Language and data:** all visible copy stays in Indonesian per PRD §6. Tab
   names, column headers, role labels, and data values are unchanged.
8. **Anti-patterns:** no emoji icons, no purple/pink gradients, no blurred
   glass panels, no dark-only palettes, no unreadable low-contrast text.

## Consequences

- The app gets a professional, finance-appropriate appearance without new
  runtime dependencies or changes to server logic.
- Existing screenshots and UI tests must be rechecked; contracts that assert
  exact old classes or colours need updating.
- Colour contrast must be measured on the final rendered UI, not assumed from
  tokens alone.
- This is a presentation decision only. It does not unlock dues, reports, or
  any phase 2 scope, and it does not change the go-live gate in PRD §9.
