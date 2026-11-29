# OneAPP Studio — Design System (`VOŠ a SPŠE Františka Křižíka`)

## Identity & Aesthetic Direction
- **Product:** OneAPP Studio — učitelský autorský nástroj a studentský výukový portál pro střední průmyslovou školu elektrotechnickou a informačních technologií (VOŠ a SPŠE Františka Křižíka).
- **Aesthetic:** Crisp utilitarian Czech technical workspace (editorial clarity, architectural precision, calm daylight contrast, authentic dark terminal surfaces only where console output belongs).
- **Anti-patterns avoided:** No decorative gradient blobs, no cream/off-white AI defaults, no neon/violet-cyan clichés, no glowing colored shadows, no confetti on data import, no developer/AST jargon in user-facing labels.

## Typography
- **Display & UI Sans:** `IBM Plex Sans`, system-ui, sans-serif (weights 400, 500, 600, 700 — full `latin-ext` Czech diacritics support)
- **Code & Terminal Mono:** `IBM Plex Mono`, `JetBrains Mono`, monospace (weights 400, 500, 600)
- **Numeric rule:** `font-variant-numeric: tabular-nums` on slide counters, scores, timers, port numbers, and timestamps.
- **Type ramp:**
  - `12px` (`0.75rem`) — compact metadata, captions, secondary labels (functional floor >= 12px where readable, minimum `11px` for dense badges)
  - `13px` (`0.8125rem`) — dense toolbar actions and table headers
  - `14px` (`0.875rem`) — primary UI body, inputs, list items
  - `16px` (`1rem`) — lead paragraphs and reading prose
  - `20px` (`1.25rem`) — section headings
  - `26px` (`1.625rem`) — page headings (h1)
  - `32px` (`2rem`) — presentation slide titles

## Color Palette
### Light Mode (Default)
- **Background Main (`--bg-main`):** `#f5f7fa`
- **Surface Primary (`--bg-surface`):** `#ffffff`
- **Surface Secondary (`--bg-surface-2`):** `#eef2f6`
- **Surface Hover (`--bg-surface-hover`):** `#e4e9f0`
- **Inset Surface (`--bg-inset`):** `#f8fafc`
- **Text Primary (`--text-primary`):** `#0f172a`
- **Text Secondary (`--text-secondary`):** `#475569`
- **Text Muted (`--text-muted`):** `#5b6779`
- **Borders:** subtle `#e2e8f0`, default `#cbd5e1`, strong `#94a3b8`
- **Primary Brand (SPŠE Křižík Blue):** `#1674bb` (hover `#125e98`, active `#0e4978`, highlight `#e8f2fa`, on-primary `#ffffff`)
- **Semantic Status:**
  - Success: `#15803d` (bg `#dcfce7`)
  - Warning: `#b45309` (bg `#fef3c7`)
  - Error: `#b91c1c` (bg `#fee2e2`)

### Dark Mode (`[data-theme="dark"]`)
- **Background Main (`--bg-main`):** `#0b111e`
- **Surface Primary (`--bg-surface`):** `#111927`
- **Surface Secondary (`--bg-surface-2`):** `#182234`
- **Surface Hover (`--bg-surface-hover`):** `#212f47`
- **Inset Surface (`--bg-inset`):** `#090e18`
- **Text Primary (`--text-primary`):** `#f1f5f9`
- **Text Secondary (`--text-secondary`):** `#cbd5e1`
- **Text Muted (`--text-muted`):** `#94a3b8`
- **Borders:** subtle `#1e293b`, default `#334155`, strong `#475569`
- **Primary Brand:** `#3b95dc` (hover `#59a9e6`, active `#247bc0`, highlight `rgba(59, 149, 220, 0.16)`, on-primary `#ffffff`)

### Subject Accents
- **OS (`os`):** `#1674bb` / highlight `#e8f2fa`
- **Sítě (`net`):** `#0f766e` / highlight `#e6f4f1`
- **Kyberbezpečnost (`cyber`):** `#4338ca` / highlight `#eef2ff`

## Radii, Elevation & Motion
- **Border Radius Scale:**
  - `sm`: `0.375rem` (`6px`)
  - `md`: `0.5rem` (`8px`)
  - `lg`: `0.75rem` (`12px`)
  - `xl`: `1rem` (`16px`)
  - `full`: `9999px` (reserved strictly for circular avatars/dots)
- **Shadows:** Neutral hairline borders + crisp neutral shadows only (`0 1px 2px rgba(15, 23, 42, 0.06)`). No chromatic box-shadows.
- **Motion:** Exponential ease-out transitions (`150ms cubic-bezier(0.16, 1, 0.3, 1)`), zero vertical bounce on hover, full `prefers-reduced-motion` support.
