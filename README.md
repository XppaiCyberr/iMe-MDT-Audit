# iMe MDT Audit

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install%20Extension-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/ime-mdt-audit/mmkhelipedbobmgfjmdpfeodlnnemale)

Read-only auditing toolkit for `https://mdt.imeroleplay.com/` — built for Law Enforcement supervisors and Internal Affairs to quickly check incident report completeness, verify Incident Commander departments (**LSSD** / **LSPD**), track scanned ID coverage, and copy Discord-ready audit summaries.

- **Official Chrome Web Store Extension:** https://chromewebstore.google.com/detail/ime-mdt-audit/mmkhelipedbobmgfjmdpfeodlnnemale

> **100% Read-Only:** The Chrome extension never clicks **Join Editor**, never mutates DOM inputs, and never sends write requests to the MDT server. It only reads rendered report text into Chrome's local storage.

---

## Screenshots

### Audit Dashboard
![Audit Dashboard](./screenshot/Screenshot%202026-11-27%20054459.png)

### Status & Coverage
![Status and Coverage](./screenshot/Screenshot%202026-11-27%20054559.png)

### Roster Manager (LSSD & LSPD)
![Roster Manager](./screenshot/Screenshot%202026-11-27%20054552.png)

---

## Repository Structure

```text
.
├── mdt-incident-extractor/   # Manifest V3 Chrome Extension (scanner + auditor + roster CRUD)
├── mdt-viewer-web/           # Static read-only website (browse data.json + copy Discord)
└── mdt-incidents-api.md      # Network & WebSocket transport notes for mdt.imeroleplay.com
```

---

## Part 1: Chrome Extension (`mdt-incident-extractor/`)

### 1. Installation

#### Option A: Official Chrome Web Store *(Recommended)*
Install directly from the Chrome Web Store:  
👉 **https://chromewebstore.google.com/detail/ime-mdt-audit/mmkhelipedbobmgfjmdpfeodlnnemale**

#### Option B: Manual Install (Load Unpacked)

1. Download or clone this repository:
   ```bash
   git clone https://github.com/XppaiCyberr/iMe-MDT-Audit.git
   ```
2. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge).
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `mdt-incident-extractor` folder.

### 2. How to Scan Incidents

1. Open `https://mdt.imeroleplay.com/` in Chrome and log in with Steam.
2. Click the **iMe MDT Audit** extension icon → click **Open iMe MDT Audit ↗** to open the full-tab workspace.
3. Enter your incident range in **FROM** and **TO** (e.g., `20900` to `20930`), or fill only one field to check a single MDT (up to 500 IDs per scan).
4. Recommended settings:
   - **`TTL: 6s`** — timeout per incident (normal WebSocket loads take ~1–3s).
   - **`NAV: SPA`** *(default)* — opens one background tab and navigates client-side over a single persistent WebSocket connection to avoid `/auth/session` rate limits. Toggle to **`NAV: URL`** if you ever want full page reloads per ID.
5. Click **Scan** (or press **Enter**).
   - Results are **persistent** in `chrome.storage.local`: running another scan merges new IDs and updates re-scanned IDs in place without wiping previous data.
   - Click **Stop** anytime to pause, or **Clear** (with confirmation) to wipe saved results.
   - Click **`↻`** on any row to recheck a single MDT, or **Retry Failed** to recheck all `NOT FOUND` / `ERROR` rows in one batch.

### 3. What Gets Audited

For each incident (`/incident/<id>`), the extension extracts:

- **MDT Title** — color-coded by department (`LSPD` Blue, `LSSD` Orange, `SASPR`/`SASP` Green).
- **Date** — extracted from `Date :` in the description (with fallback to the title; can be hidden via **`DATE: ON/OFF`**).
- **First Responder / IC** — displays the clean IC name (badge numbers/callsigns stripped; hover to see raw text) with an orange **`LSSD`** or blue **`LSPD`** badge verified against the built-in rosters (hover badge for `#badge`, rank, name, and station/division).
- **6 Required Report Sections:**
  | Column | Checked Section | Default / Incomplete Detection |
  | --- | --- | --- |
  | **Main Penal Code** | `Main Penal Code:` | Detects `XXX (JANGAN ISI BELONGINGS ONLY, JANGAN MALAS!)` (ignores `*Notes: Jangan Double Charge!`) |
  | **Location** | `Location Occured :` | Detects blank / `__` / generic placeholders |
  | **Reasonable Suspicion** | `Reasonable Suspicion :` | Detects blank / `__` / generic placeholders |
  | **Probable Cause** | `Probable Cause :` | Detects blank / `__` / generic placeholders |
  | **Narrative** | `Narrative :` | Detects blank / `__` / generic placeholders |
  | **Processed Suspect** | `Processed Suspect :` | Detects `Suspect Name A/B/C - Processed by #XXX Officer/Deputy Name` |

- **Section States:**
  - `OK` *(green)* — filled with non-default content.
  - `DEFAULT` / `EMPTY` / `MISSING` *(red)* — still template default, blank, or header missing.
- **Supervisor Approval Override:** If **`Approval by Supervisor :`** is filled with a non-placeholder value, the row shows a green **`APPROVED`** status and is **not counted as an issue** even if some sections are incomplete.

### 4. Filters, Search & Sorting

- **Department Filters:** `ALL`, `LSPD`, `LSPD IC`, `LSSD`, `LSSD IC`, `SASPR`, `OTHER` (with live counts).
- **`ISSUES` Toggle:** Shows only incomplete reports that need follow-up.
- **Search & Sort:** Type in `Filter ID, title, IC...` to filter live; click column headers (`ID`, `MDT Title`, `Date`, `First Responder / IC`, `Status`) to sort ascending/descending.

### 5. Status Page (Coverage & Gap Filler)

Click **Status** in the toolbar to view:
- Overall scanned span (`#min → #max`), percentage covered, and a green/amber/red coverage bar.
- **Have Data** vs **Missing** contiguous ranges — click any **Scan `#start – #end`** gap chip to fill only the missing IDs.
- Full-ID cards filterable by `ALL`, `COMPLETE`, `ISSUES`, `FAILED`, or `GAPS` (click Complete/Issues to open the MDT; click Gap/Failed to scan/retry that ID).

### 6. Roster Manager (CRUD)

Click **Roster** in the toolbar to manage both **LSSD** (139 default deputies) and **LSPD** (195 default officers):
- Add, Edit, Delete, or Search personnel by badge, name, rank, or station/division.
- **Import / Export** JSON or **Reset** back to the default roster. Changes sync live to the Audit table.

### 7. Exports & Discord Copy

All exports follow your **currently active filter**:
- **Discord** — copies a compact Discord-ready summary:
  ```text
  **iMe MDT Audit — LSSD IC · Issues Only** (Total: 2 | OK: 0 | Issues: 2)
  `#20920` | `Grace Pentachrome` | ❌ `Main Penal Code, Reasonable Suspicion, Probable Cause, Narrative, Processed Suspect`
  `#20922` | `Karim Herza` | ✅
  ```
- **TSV** — paste directly into Google Sheets or Excel.
- **CSV** — downloads `mdt-incidents.csv`.
- **MD** — downloads a Markdown table (`mdt-incidents.md`).
- **JSON** — downloads `data.json` for publishing to the read-only website.

---

## Part 2: Read-Only Website (`mdt-viewer-web/`)

A static, browse-only version of **iMe MDT Audit** (no scan, retry, edit, or delete controls) so any user can filter reports, check coverage, browse rosters, and copy Discord summaries without installing the extension.

### How to Publish / Update Data

1. Scan incidents in the Chrome extension and click **JSON** to download `data.json`.
2. Replace `mdt-viewer-web/data.json` with your downloaded file and push/redeploy.
3. Users can also click **Load JSON** directly in the website toolbar to view any local `data.json` file.

### Hosting Options (Free)

- **GitHub Pages:** Deploy the `mdt-viewer-web/` folder via GitHub Pages (or copy its contents to the repo root / `docs/`).
- **Netlify / Cloudflare Pages:** Drag-and-drop `mdt-viewer-web/` or connect this repo with publish directory `mdt-viewer-web` (no build command required).
- **Local Preview:**
  ```bash
  cd mdt-viewer-web
  npx serve .
  ```

---

## Credits

**iMe MDT Audit** · XppaiCyber
- GitHub: https://github.com/XppaiCyberr
- Support: https://bagibagi.co/xppaicyberr
