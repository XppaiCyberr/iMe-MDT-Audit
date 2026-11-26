# iMe MDT Audit

Read-only auditing toolkit for `https://mdt.imeroleplay.com/` — includes a Chrome Extension for scanning & auditing incident reports and a static read-only website for sharing results.

## Projects

- **[`mdt-incident-extractor/`](./mdt-incident-extractor/)** — Manifest V3 Chrome Extension
  - Single-connection SPA scanning (`NAV: SPA` / `NAV: URL`) with persistent local storage
  - Extracts MDT Title, Date, First Responder / IC (cleaned of badge/callsign), and verifies LSSD (139) & LSPD (195) rosters
  - Audits 6 required report sections (`Main Penal Code`, `Location`, `Reasonable Suspicion`, `Probable Cause`, `Narrative`, `Processed Suspect`) + `Approval by Supervisor` override
  - Includes Status/Coverage page with gap scanning, Roster CRUD manager, Tutorial modal, and Discord / TSV / CSV / MD / JSON exports
- **[`mdt-viewer-web/`](./mdt-viewer-web/)** — Static Read-Only Website
  - Browse-only version powered by `data.json` exported from the extension (plus **Load JSON**)
  - Department & `ISSUES` filters, search, sorting, Status coverage view, read-only Roster browser, Tutorial modal, and Discord / TSV / CSV / MD exports
- **[`mdt-incidents-api.md`](./mdt-incidents-api.md)** — Observed network/transport notes for `mdt.imeroleplay.com`

## Credits

**iMe MDT Audit** · XppaiCyber
- GitHub: https://github.com/XppaiCyberr
- Support: https://bagibagi.co/xppaicyberr
