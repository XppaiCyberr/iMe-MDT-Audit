# Chrome Web Store Listing Copy — iMe MDT Audit

Ready-to-paste text for the Chrome Web Store Developer Dashboard (`https://chrome.google.com/webstore/devconsole`).

---

## Store Listing

- **Name:** `iMe MDT Audit`
- **Summary (≤132 chars):**
  `Read-only audit tool for iMe MDT: extract Title, Date, IC, LSSD/LSPD verification, and report completeness.`
- **Category:** `Productivity` (or `Workflow & Planning`)
- **Language:** `English`
- **Homepage URL:** `https://github.com/XppaiCyberr/iMe-MDT-Audit`
- **Support URL:** `https://github.com/XppaiCyberr/iMe-MDT-Audit/issues`

### Detailed Description

```text
iMe MDT Audit is a strictly read-only auditing tool for https://mdt.imeroleplay.com/ built for Law Enforcement supervisors and Internal Affairs.

KEY FEATURES
• Batch Incident Scanning — Enter a FROM–TO incident ID range and scan sequentially over a single persistent SPA connection (with optional URL reload mode).
• 100% Read-Only — Never clicks Join Editor, never modifies fields, and never sends write requests to the MDT server.
• Completeness Checker — Automatically checks Main Penal Code, Location Occured, Reasonable Suspicion, Probable Cause, Narrative, and Processed Suspect for missing, empty, or unmodified default template text.
• Supervisor Approval Override — Detects filled "Approval by Supervisor" entries and marks those reports as APPROVED (excluded from issues).
• Department & IC Verification — Color-codes titles (LSPD Blue, LSSD Orange, SASPR Green), cleans badge/callsign prefixes from IC names, and verifies Incident Commanders against built-in LSSD & LSPD rosters.
• Status & Coverage Page — Visual coverage bar, contiguous scanned ranges, missing gap detection, and 1-click gap scanning.
• Built-in Roster Manager — Full Add/Edit/Delete/Import/Export support for LSSD & LSPD rosters, synced live to the audit table.
• One-Click Exports — Copy compact Discord audit summaries (following your active filter), TSV for Google Sheets/Excel, CSV, Markdown, or JSON.

PRIVACY
All extracted audit data and rosters stay 100% local in your browser (chrome.storage.local). Nothing is sent to any external server.
```

---

## Privacy Practices Tab

- **Privacy Policy URL:**
  `https://github.com/XppaiCyberr/iMe-MDT-Audit/blob/main/PRIVACY.md`
- **Single Purpose Description:**
  `Read-only auditing and completeness checking of iMe Roleplay MDT incident reports on https://mdt.imeroleplay.com/.`

### Permission Justifications

- **`scripting`:**
  `Used exclusively to inject a read-only DOM extraction function into https://mdt.imeroleplay.com/incident/* tabs during a user-initiated scan to read incident title, date, commander, and section completeness.`
- **`storage`:**
  `Used to persist scanned audit results, scan state, and customizable LSSD/LSPD roster lists locally in chrome.storage.local.`
- **`host_permissions` (`https://mdt.imeroleplay.com/*`):**
  `Strictly scoped to the iMe Roleplay MDT web application so the extension can open and read incident report pages using the user's existing authenticated session.`
- **Remote Code:** `No, I am not using remote code.`
- **Data Usage Certification:** Check that no user data is collected, sold, or transmitted to third parties.

---

## Assets Included in `cws-assets/`

- `icon-128.png` — `128×128` store icon
- `promo-small-440x280.png` — `440×280` small promotional tile
- `screenshot-1-dashboard-1280x800.png` — `1280×800` Audit Dashboard
- `screenshot-2-status-1280x800.png` — `1280×800` Status & Coverage
- `screenshot-3-roster-1280x800.png` — `1280×800` Roster Manager
- Upload package: `iMe-MDT-Audit-v1.0.0.zip` (in repository root)
