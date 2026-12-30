# UI & Print Standardization (CLINIC-105)

Centralized design tokens, responsive layout rules, and A4 print architecture for **Clinic Desk** (`E:\clinic`).

## 1. Design System (`src/app/globals.css`)
- **Color tokens:** `--background` (`#f7f8fa`), `--surface` (`#ffffff`), `--foreground` (`#17212b`), `--muted` (`#64748b`), `--border` (`#e2e8f0`), `--primary` (`#0f766e`), `--danger`, `--warning`, `--success`.
- **Shared primitives:** `src/components/ui/button.tsx`, `src/components/ui/card.tsx` (`Card`, `StatusBadge`, `EmptyState`).
- **Accessibility:** Global `:focus-visible` teal outline, semantic `aria-label` attributes, touch-friendly `min-h-[40px]` navigation targets.

## 2. Responsive Layout (`src/components/layout/dashboard-shell.tsx`)
- **Desktop (`>= md`):** Fixed left sidebar (`w-64`), main content offset (`md:ml-64`).
- **Tablet / Mobile (`< md`):** Responsive multi-column navigation grid (`grid-cols-2 sm:grid-cols-3`), mobile sign-out action, `overflow-x: hidden` on `html, body` to prevent horizontal page overflow.
- **RBAC:** Sidebar continues filtering via CLINIC-102 `canViewNavItem()` (UX only; server-side `requirePermission()` remains authoritative).

## 3. Centralized A4 Print Architecture
- **CSS (`src/app/globals.css`):**
  - `@page` set to `A4 portrait` (`12mm 14mm` margins).
  - `@page a4-landscape` set to `A4 landscape` (`10mm 12mm` margins) via `.print-landscape`.
  - `@media print` hides `aside`, `nav`, `header[data-app-header="true"]`, `.print-hide`, and strips shadows/margins so only the intended document prints.
  - `.print-avoid-break` and `.print-page-break` handle multi-page tables (`thead { display: table-header-group; }`, `tr { break-inside: avoid; }`).
- **Reusable Components (`src/components/print/print-document.tsx`):**
  - `PrintPreviewToolbar` (`print:hidden`, Print A4 + Close buttons).
  - `PrintDocumentHeader` (clinic name, logo, address, phone, doctor name, qualifications, registration number, document title, reference, date).
  - `PrintDocumentFooter` (footer note + optional doctor signature block).

## 4. Multilingual Unicode Support
CSS utility classes in `src/app/globals.css` support:
- English (`en`)
- Hindi (`hi` → `.lang-hi`: `Noto Sans Devanagari`, `Nirmala UI`, `Mangal`)
- Marathi (`mr` → `.lang-mr`: `Noto Sans Devanagari`, `Nirmala UI`, `Mangal`)
- Kannada (`kn` → `.lang-kn`: `Noto Sans Kannada`, `Nirmala UI`, `Tunga`)

## 5. Running Focused Tests

```powershell
cd E:\clinic
npx vitest run src/lib/ui-print.test.ts src/lib/settings-reports.test.ts src/lib/integration.test.ts src/lib/rbac.test.ts
```
