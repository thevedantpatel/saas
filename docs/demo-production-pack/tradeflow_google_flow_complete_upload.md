# TradeFlow — Complete Google Flow Upload Pack (All-in-One · v2.0)

Upload this **single file** directly into **Google Flow** (or paste any scene block below). Every brand token, vector logo, scene prompt, negative prompt, caption, and voiceover is included in one place.

---

## 1. Brand Identity & Global Locked Tokens
- **Brand Name:** TradeFlow (*Inventory & Dispatch*)
- **Tagline:** Interior-material inventory, WhatsApp AI order parsing, shade/batch locking & Tally-ready Challans
- **Logo Variant:** Option 2 — *The Material Stack* (Isometric `T` stack + Sky→Cyan `F` Flow Arrow)
- **Live App URL:** https://saas-rabk.vercel.app
- **Pricing:** ₹750–₹1,000/month
- **Palette:**
  - Midnight Navy: `#0B1221`
  - Midnight Indigo: `#1E1B4B` / `#312E81` (dark-bg mark: `#4338CA` / `#6366F1`)
  - Primary Sky Blue → Cyan: `#0284C7` → `#38BDF8`
  - Indigo→Blue CTA: `#4F46E5` → `#2563EB`
  - Emerald AI Badge: `#059669`
  - App Canvas: `#F6F8FB` · Surface White: `#FFFFFF` · Slate Text: `#64748B`
- **Typography:** Plus Jakarta Sans (`tabular-nums` for ₹ amounts, quantities, and doc numbers)
- **Audio / Mood:** Minimal modern SaaS electronic beat (95–105 BPM), clean Indian-English neutral voiceover, subtle UI click/whoosh SFX.
- **Global Negative Prompt (apply to all clips):**
  > `blurry text, garbled numbers, warehouse racks, cluttered ERP tables, neon cyberpunk, cartoon style, watermarks, distorted logos, low resolution`

---

## 2. Live UI/UX Facts (Keep Visually Accurate)
- **43 GST 2.0 Master Interior SKUs** across 7 families (*Boards & Ply, Laminates, Doors & Frames, Panels & Louvers, Tiles & Flooring, Glue & Chem, Tapes & Guard*).
- **Zero warehouse racks** anywhere in the UI (removed).
- **Category-first `+ Add SKU`** modal (pick category or **`+ New category`** → filtered Master Catalog templates → Layer 2 Shade Lock, Dual-UOM, MSP, HSN, GST rate selector `0/5/12/18/28%`, AI slang tags).
- **Stock & MRP Grid:** Wrapped category pills, **click-to-edit inline MRP**, **safe Remove SKU confirmation modal**, **Scan Bill PDF** (strictly strips purchase prices).
- **WhatsApp AI Inbox:** `"AI Inbox Ready"` badge, **Paste / Test AI Order** modal, **Auto-Learn Slang** checkbox (`"balti"`, `"patra"`, `"farshi"`), **Dismiss** draft, **Saved Drafts** with **Discard**, **`⌘K` Command Palette**.
- **3-Step Direct Order:** Step 1 Buyer pills + Quick-Add Party (Discount / Commission / Both) → Step 2 Compact Material Picker (top-5 + Show all/less, **inline Shade/Batch pills**) → Step 3 **Sticky Midnight Checkout Bar** (`DC Only`, `GST Bill`, `Both`, `Save Draft`, `Issue Order`, inline 30-min duplicate warning).
- **Returns & Damage Log:** Good Stock vs Damaged routing with decimal qty support.
- **Bill & DC Template Studio (`/settings`):** Custom Tally Document Series prefixes & next numbers, logo/stamp upload, bank/UPI details, terms, columns, accent color presets, live preview.
- **Mobile Glass Dock:** Floating dark bottom dock (`Inbox`, `+`, `Stock`, `Returns`), short mobile header titles, mobile **Export Tally CSV** icon.

---

## 3. Standalone Vector Logo Assets (Option 2 — The Material Stack)

### Light Theme Logo (`tradeflow_logo_light.svg`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="128" viewBox="0 0 256 64" fill="none" aria-label="TradeFlow Inventory & Dispatch Logo (Light)">
  <defs>
    <linearGradient id="tf-flow-grad" x1="28" y1="54" x2="58" y2="12" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0284C7" />
      <stop offset="100%" stop-color="#38BDF8" />
    </linearGradient>
  </defs>
  <path d="M8 18L30 6V16L22 20.5V54L14 49V25L8 28.5V18Z" fill="#1E1B4B" />
  <path d="M22 20.5L30 16V49L22 54V20.5Z" fill="#312E81" />
  <path d="M32 24L49 14L44 8L60 8L58 24L53 19L38 28V35L51 27.5V36L38 43.5V55L32 58.5V24Z" fill="url(#tf-flow-grad)" />
  <text x="74" y="34" font-family="Plus Jakarta Sans, Inter, system-ui, sans-serif" font-size="26" font-weight="800" fill="#0F172A" letter-spacing="-0.5">TradeFlow</text>
  <text x="75" y="48" font-family="Plus Jakarta Sans, Inter, system-ui, sans-serif" font-size="9" font-weight="600" fill="#64748B" letter-spacing="2">INVENTORY &amp; DISPATCH</text>
</svg>
```

### Dark Theme Logo (`tradeflow_logo_dark.svg`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="128" viewBox="0 0 256 64" fill="none" aria-label="TradeFlow Inventory & Dispatch Logo (Dark)">
  <defs>
    <linearGradient id="tf-flow-grad" x1="28" y1="54" x2="58" y2="12" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0284C7" />
      <stop offset="100%" stop-color="#38BDF8" />
    </linearGradient>
  </defs>
  <rect width="256" height="64" rx="12" fill="#0B1221" />
  <path d="M8 18L30 6V16L22 20.5V54L14 49V25L8 28.5V18Z" fill="#4338CA" />
  <path d="M22 20.5L30 16V49L22 54V20.5Z" fill="#6366F1" />
  <path d="M32 24L49 14L44 8L60 8L58 24L53 19L38 28V35L51 27.5V36L38 43.5V55L32 58.5V24Z" fill="url(#tf-flow-grad)" />
  <text x="74" y="34" font-family="Plus Jakarta Sans, Inter, system-ui, sans-serif" font-size="26" font-weight="800" fill="#FFFFFF" letter-spacing="-0.5">TradeFlow</text>
  <text x="75" y="48" font-family="Plus Jakarta Sans, Inter, system-ui, sans-serif" font-size="9" font-weight="600" fill="#94A3B8" letter-spacing="2">INVENTORY &amp; DISPATCH</text>
</svg>
```

---

## 4. Hero Demo Video — 60s (`16:9` · 1920×1080)

### Scene H1 (`0:00–0:06` · 6s · `16:9`) — The Chaos Problem
- **Flow Prompt:** Cinematic split-screen product film opener in modern B2B SaaS style. Left half shows a realistic smartphone screen displaying messy WhatsApp chat messages about interior materials ("20 sh century 18mm sainik, 5 balti fevicol marine") with notification badges popping up. Right half shows an overwhelming cluttered paper register and tangled spreadsheet grid. At 4 seconds, a crisp glowing sky-blue diagonal wipe (`#0284C7` to `#38BDF8`) sweeps across the screen, transforming the chaos into a spotless soft cool-white canvas (`#F6F8FB`). Smooth 24fps dolly-in, shallow depth of field, soft studio lighting.
- **Caption:** `Still re-typing WhatsApp orders into registers?`
- **Voiceover:** "Running a tile, ply, or laminate distributorship? Most orders still land on WhatsApp—and get lost between godown and billing."

### Scene H2 (`0:06–0:11` · 5s · `16:9`) — Brand Reveal (Light Logo)
- **Flow Prompt:** Minimal luxury tech logo reveal on a pure `#FFFFFF` surface with subtle soft shadows. An isometric geometric `T` block made of stacked architectural material planes in deep midnight indigo (`#1E1B4B` and `#312E81`) slides smoothly into place from the left. Beside it, a sleek sky-blue to cyan gradient (`#0284C7` → `#38BDF8`) isometric `F` flow arrow snaps crisply upward and right with a subtle light sheen. Bold dark navy wordmark "TradeFlow" and uppercase subtitle "INVENTORY & DISPATCH" fade in sharply below. Clean vector motion graphics, Apple-keynote pacing.
- **Caption:** `TradeFlow · Inventory & Dispatch`
- **Voiceover:** "Meet TradeFlow. Built only for interior-material distributors."

### Scene H3 (`0:11–0:20` · 9s · `16:9`) — Split-Screen OTP Login & 43 SKU Launchpad
- **Flow Prompt:** Smooth 3D floating laptop frame displaying a crisp modern web app split-screen login page. Left side is deep midnight navy (`#0B1221`) with soft indigo glow, showing the TradeFlow isometric logo and an "AI Inbox Ready" emerald pill. Right side is a clean white card with a `+91` Mobile OTP input. Camera smoothly transitions inside the screen to a 30-second setup Launchpad showing two clean cards: "Scan First Purchase Bill PDF" and a luminous indigo-to-blue button "Load 43 Master Interior SKUs". High-clarity UI macro pan, crisp minimal shadows.
- **Caption:** `30-Sec Setup · 43 GST 2.0 SKUs Ready`
- **Voiceover:** "Sign in with mobile OTP, set up your shop in 30 seconds, and start instantly with 43 interior SKUs—or scan your purchase bill PDF with prices stripped."

### Scene H4 (`0:20–0:33` · 13s · `16:9`) — WhatsApp AI Slang Parser
- **Flow Prompt:** Ultra-clean macro motion shot of a modern SaaS dashboard (`#F6F8FB` canvas, dark `#0B1221` left sidebar). A WhatsApp message modal slides up with the raw text `"20 sh century 18mm sainik, 5 balti fevicol marine"`. A soft emerald AI shimmer sweeps across the text, morphing it into two structured precision line-item cards with material swatch badges ("PW" plywood, "GL" glue), exact quantities, and an indigo pill reading "Auto-Learn Slang". Smooth horizontal camera drift, snappy UI spring animation, crystal clear lighting.
- **Caption:** `WhatsApp Slang → Locked Order in 3 Seconds`
- **Voiceover:** "Forward any buyer message. TradeFlow understands counter slang like 'balti', 'patra', and 'farshi'—and learns new aliases every time your clerk corrects one."

### Scene H5 (`0:33–0:43` · 10s · `16:9`) — 3-Step Direct Order, Shade Lock & Hidden Commission
- **Flow Prompt:** Sleek desktop UI showcase scrolling gently through a 3-step billing screen on `#F6F8FB`. Top row shows rounded buyer pills highlighted in indigo. Middle card shows a compact Material Picker with crisp category pills ("Tiles & Flooring", "Boards & Ply", "Panels & Louvers") and small shade-lock pills ("Shade A • 18 avail"). Bottom anchors a sleek floating dark midnight navy (`#0B1221`) sticky checkout bar displaying live rupee total, a glowing amber lock badge "Hidden referral commission (off-bill)", and an indigo-blue gradient "Issue Order →" button. Crisp SaaS lighting, subtle cursor click ripple.
- **Caption:** `Shade Lock · Dealer Discounts · Hidden Commissions`
- **Voiceover:** "Bill at the counter in three taps. Lock the exact tile shade before tempo dispatch, apply party discounts automatically, and keep architect commissions strictly private."

### Scene H6 (`0:43–0:53` · 10s · `16:9`) — Branded PDF Studio, Returns & Mobile Dock
- **Flow Prompt:** Dynamic split composition featuring a floating desktop browser and a modern smartphone side-by-side on a light studio backdrop (`#F6F8FB`). Desktop shows a clean branded Delivery Challan & GST Invoice PDF preview with custom document prefix (`INV/26-27/0001`), logo, stamp, and emerald accent bar, plus an "Export Tally CSV" button. Smartphone shows the TradeFlow mobile interface with a sleek frosted dark glass bottom navigation dock (`Inbox`, `+`, `Stock`, `Returns`) and a clean green/red Returns & Damage tag. Smooth parallax orbit, crisp studio reflections.
- **Caption:** `Custom PDFs · Tally Series · Mobile Ready`
- **Voiceover:** "Issue Delivery Challans or GST Bills stamped with your logo, log damaged returns separately, and export clean CSV straight to Tally—from desktop or phone."

### Scene H7 (`0:53–1:00` · 7s · `16:9`) — End Card CTA (Dark Logo)
- **Flow Prompt:** Minimal premium closing card on a deep midnight navy (`#0B1221`) canvas with a subtle top-left radial indigo glow. Centered sits the TradeFlow Option 2 dark logo with a crisp sheen crossing the sky-blue to cyan flow arrow. Below fades in a clean translucent pricing pill reading "₹750–₹1,000 / month · Go Live Today" and a bright indigo-blue CTA pill displaying "saas-rabk.vercel.app". Calm confident settle, subtle ambient particle drift.
- **Caption:** `₹750–₹1,000/month · Go Live Today`
- **Voiceover:** "Simple, fast, and starting at just ₹750 a month. Message 'DEMO' to try TradeFlow on your own stock list today."

---

## 5. Vertical Promo Trailer — 45s (`9:16` · 1080×1920 · Reels / Shorts / WhatsApp Status)

### Scene V1 (`0:00–0:04` · 4s · `9:16`)
- **Flow Prompt:** Vertical `9:16` bold typographic motion graphic on `#0B1221` navy background with glowing `#38BDF8` underline sweeping beneath crisp text. Subtle isometric stacked tile & plywood silhouettes shifting in the background. Fast punchy zoom.
- **Caption / Hook:** *Tiles ka shade mismatch? Carpenter commission ka jhanjhat?*

### Scene V2 (`0:04–0:12` · 8s · `9:16`)
- **Flow Prompt:** Vertical smartphone UI close-up: messy WhatsApp message `"20 sh sainik 18mm + 5 balti fevicol marine"` dissolves via emerald AI sparkle into a structured TradeFlow order card with swatch icons and "Auto-Learn Slang" pill.
- **Caption:** `WhatsApp Slang → Order in 3s`

### Scene V3 (`0:12–0:21` · 9s · `9:16`)
- **Flow Prompt:** Vertical close-up sliding up a clean mobile bottom sheet for Quick-Add Party showing 3-way toggle (`Discount` / `Commission` / `Both`), then cutting to a midnight `#0B1221` checkout bar with amber lock pill "Private Commission — Hidden from PDF".
- **Caption:** `Discount on Bill. Commission Hidden.`

### Scene V4 (`0:21–0:30` · 9s · `9:16`)
- **Flow Prompt:** Crisp vertical swipe through clean white Stock & MRP Grid (no warehouse racks) showing wrapped category pills, a quick inline tap editing MRP `₹1,200 → ₹1,850`, and a category-first `+ Add SKU` sheet with `+ New category`.
- **Caption:** `43 GST 2.0 SKUs · Edit MRP in 1 Tap`

### Scene V5 (`0:30–0:38` · 8s · `9:16`)
- **Flow Prompt:** Vertical view of a branded Delivery Challan / GST Invoice card with `>₹5 Cr DC-Only Lock` shield toggle, floating dark glass mobile bottom dock (`Inbox`, `+`, `Stock`, `Returns`), and a glowing "Export Tally CSV" badge.
- **Caption:** `DC / GST Bill + Tally Ready`

### Scene V6 (`0:38–0:45` · 7s · `9:16`)
- **Flow Prompt:** Vertical end card on `#0B1221` using TradeFlow Option 2 dark logo centered with sky-blue→cyan arrow glint, pill `₹750–₹1,000/mo`, and crisp bottom CTA pill `Message 'DEMO' on WhatsApp`.
- **Caption:** `Try it on your own stock list today`

---

## 6. Setup Walkthrough — 90s (Sales & Self-Onboarding)
1. **0:00 – 0:15 (Login & 30-Sec Setup):** Split-screen Mobile OTP login → firm name, turnover guard (`<₹5 Cr` or `>₹5 Cr`), interior families → Launchpad (**Load 43 Master SKUs** or **Scan Bill PDF**).
2. **0:15 – 0:32 (Clean Stock & MRP Grid):** Wrapped category pills (no racks), **click-to-edit inline MRP**, **`+ Add SKU`** (Category-first → Master templates → `+ New category` → Layer 2 GST rate & slang tags), safe delete confirmation.
3. **0:32 – 0:50 (WhatsApp AI Inbox & Slang Learning):** Paste/forward order → AI maps in ~3s → toggle **Auto-Learn Slang** → assign buyer (or Quick-Add Walk-In/Architect) → dismiss unwanted drafts.
4. **0:50 – 1:10 (3-Step Direct Billing & Shade Lock):** Pick buyer → compact Material Picker (top-5 + Show all/less) → pick exact **Shade/Batch pill** → **Sticky Midnight Checkout Bar** (`Save Draft`, `Issue Order`, inline 30-min duplicate warning).
5. **1:10 – 1:30 (Template Studio, Returns & Tally):** Custom Tally Document Series prefix & next #, logo/stamp upload, accent color preview, **Returns & Damage Log** (Good vs Damaged), and **Export Tally CSV**.
