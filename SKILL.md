---
name: ldd-premium-ui
description: Mandatory design system and mobile-first UI rules for the NFVCB LDD dashboard. Use before building or changing any page, component, chart, form or animation in this project.
---

# LDD Premium UI — Design Skill

You are designing an **official government registry** used daily by department staff and shown to an Executive Director and a Board. It should feel like a **premium civic instrument**: calm, precise, authoritative, quietly beautiful. Think editorial dashboard from a well-funded public institution, not a SaaS starter template.

## 0. Banned (the "generic AI template" look)
- Purple/indigo/violet gradients, neon glows, glassmorphism everywhere, blurred blobs in the background.
- Identical rows of white rounded cards with a coloured icon in a circle, a big number and "+12% from last month".
- Emoji in UI. Stock illustrations. Lorem ipsum.
- Default shadcn grey-on-white with no brand tokens.
- Centred hero text with gradient words on the sign-in page.
- Native `<select>`, `<input type="date">`, `alert()`, `confirm()`.
- Text-labelled theme dropdown. The toggle is **one icon button: Sun or Moon only**.
- Shadows as the main way to separate surfaces. Prefer hairline borders + tonal surfaces.

## 1. Brand tokens
Define as CSS variables in `app/globals.css` (Tailwind v4 `@theme inline`), mapped to shadcn tokens. Use OKLCH.

**Light: "paper"**
- `--background`: warm off-white `oklch(0.985 0.004 95)`
- `--surface` (cards): `oklch(1 0 0)`; `--surface-2` (insets): `oklch(0.965 0.006 95)`
- `--foreground`: ink green-black `oklch(0.22 0.02 160)`
- `--muted-foreground`: `oklch(0.50 0.015 160)`
- `--border`: `oklch(0.90 0.008 95)`
- `--primary` (NFVCB green): `oklch(0.42 0.09 158)`; `--primary-foreground`: white
- `--accent-gold`: `oklch(0.74 0.11 80)` (used sparingly: active nav indicator, key highlights, letterhead rule)

**Dark: "screening room"**, a designed palette, not an inversion
- `--background`: `oklch(0.165 0.012 165)` (deep green-black)
- `--surface`: `oklch(0.205 0.014 165)`; `--surface-2`: `oklch(0.245 0.015 165)`
- `--foreground`: `oklch(0.95 0.008 95)`
- `--muted-foreground`: `oklch(0.70 0.012 160)`
- `--border`: `oklch(0.30 0.014 165)`
- `--primary`: `oklch(0.72 0.12 158)` (lifted green); `--accent-gold`: `oklch(0.80 0.11 82)`

**Status / expiry bands.** Each has `bg` (tinted 12–16% in light, 18–22% in dark), `fg` and `dot`:
- healthy / valid → green
- due90 → amber `oklch(0.80 0.14 80)`
- due60 → deep amber `oklch(0.70 0.16 60)`
- due30 → red `oklch(0.60 0.20 27)`
- expired → rose-grey `oklch(0.55 0.08 15)` + strike icon
- pending → slate blue `oklch(0.62 0.08 245)`

Always pair colour with **text + icon** (CheckCircle2, Clock, AlertTriangle, XCircle, Hourglass).

**Chart palette** (categorical, max 7, tested in both themes): green, gold, teal, slate blue, terracotta, olive, plum-grey. The 7 zones use a fixed order, so **FCT is always the gold series**.

## 2. Typography: Nunito
- Load with `next/font/google`, `variable: "--font-sans"`, weights 400–900, `display: "swap"`.
- Scale (mobile → desktop): Display 28→36 / 800 / tracking -0.02em · H1 22→28 / 800 · H2 18→20 / 700 · Body 15→15 / 500 · Small 13 / 600 · Micro labels 11 / 700 uppercase tracking 0.08em.
- **All numbers use `tabular-nums`.** KPI values are 800 weight; units/suffixes are smaller and muted.
- Nunito is rounded, so balance it with sharp structure: tight radii (cards `rounded-xl` = 12px, inputs/buttons `rounded-lg` = 8px, chips `rounded-full`), crisp 1px borders, a strict grid.

## 3. Layout and mobile-first rules
- Design at **375 px first**. Base classes are mobile; add `md:` and `lg:` to enhance. Never start from desktop and shrink.
- Page padding: `px-4` → `md:px-6` → `lg:px-8`. Max content width 1440 px.
- Mobile navigation is a **bottom tab bar** (5 items, icon + label, active item has a gold top indicator and a primary-coloured icon) with `pb-[env(safe-area-inset-bottom)]`. The desktop sidebar is collapsible to icons.
- On mobile, **Drawer** (vaul) replaces Dialog/Popover for pickers, filters, forms in modals and notification lists.
- Tables become **card lists** below `md`. Never use horizontal-scroll tables on mobile except in the audit log detail.
- KPI strips scroll horizontally on mobile with `snap-x` and visible edge fade; they become a grid at `md`.
- Sticky primary actions on mobile forms (bottom bar above the tab bar).
- Touch targets ≥ 44 px. Inputs ≥ 16 px font on mobile (prevents iOS zoom).
- Use `dvh` units for full-height screens.

## 4. Signature details (what makes it premium)
- **Sign-in:** the brand panel uses deep green with a faint, slowly drifting **film-perforation pattern** (SVG, 4–6% opacity) and a thin gold rule. Wordmark: "NFVCB" small caps, then "Library & Documentation Department" large. The form card is quiet and generous. The time-aware greeting under the heading is optional.
- **KPI tiles:** varied, not identical. One hero tile (Compliance rate with a radial gauge) is larger than the rest. Others use a micro sparkline or a mini band bar. Values count up once on first load (600 ms, ease-out).
- **Licence health bar:** a single full-width segmented bar with labels underneath, the most recognisable element of the dashboard.
- **Status chips:** small dot + label + days-left ("Due in 23 d"), tinted background, no border.
- **Section headers:** micro label (uppercase, muted) above an H2, with a hairline rule and an optional right-aligned link.
- **Numbers:** `en-NG` formatting; large numbers abbreviated with a full-value tooltip.
- **Letterhead PDFs:** logo left, two-line name, gold hairline under the header, green footer band with page numbers.
- **Grain:** an optional 2% noise overlay on the background in dark mode only.

## 5. Motion (framer-motion)
- Purposeful and quick: 150–250 ms for UI, 350–600 ms for page/data entrances. Easing `[0.22, 1, 0.36, 1]`.
- Page enter: fade + 8 px rise; stagger children by 40 ms (max 8 staggered).
- Charts: bars grow from the baseline, segments sweep in; **only on first mount**, not on every live update.
- Live data updates: a brief background flash (primary at 8%) on the changed row/tile.
- Theme toggle: Sun and Moon swap with rotate (−90° → 0°) + scale (0.6 → 1) inside `AnimatePresence`.
- Bottom-nav active indicator uses `layoutId` to slide between tabs.
- Respect `useReducedMotion()`: replace movement with opacity only.
- Never animate layout-heavy properties in loops; no infinite attention-seeking animations.

## 6. Components (shadcn only)
- Select → `Select`; searchable → `Combobox` (Popover + Command); dates → shared `DatePicker` on `Calendar` with `captionLayout="dropdown"` (**month and year are separate dropdowns**), year range 1990 → now + 5; ranges → `DateRangePicker`.
- Confirmations → `AlertDialog`; detail panels → `Sheet`; feedback → `Sonner` (bottom-center on mobile, bottom-right on desktop); loading → `Skeleton` shaped like the real content.
- Charts → shadcn `ChartContainer` + Recharts with the theme tokens above; custom tooltip (surface card, tabular numbers, band dot).
- Empty states: a muted lucide icon in a tinted square, one sentence, one primary action. No illustrations.

## 7. Copy
Plain, official British-Nigerian English ("licence" for the noun, "licensed"; "centre"). Sentence case for buttons and headings. Be specific: "Renew licence", "Generate 24-hour password", "Submit for approval". Dates read "12 Mar 2027"; relative times ("in 23 days") always come with the absolute date nearby.

## 8. Self-check before finishing any screen
1. Viewed at 375 px: no overflow, thumb-reachable primary action, nothing cramped?
2. Both themes reviewed separately: contrast AA, charts legible, chips distinct?
3. Any banned pattern from §0 present?
4. Loading, empty and error states designed?
5. Does it look like it belongs to the same product as the dashboard? Same tokens, radii, type scale?
6. Keyboard focus visible; reduced motion honoured?
