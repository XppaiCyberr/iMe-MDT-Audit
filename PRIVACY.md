# Privacy Policy — iMe MDT Audit

**Effective Date:** November 27, 2026  
**Developer:** XppaiCyber (`https://github.com/XppaiCyberr`)

## 1. Overview

**iMe MDT Audit** is a strictly **read-only** Chrome extension designed to help authorized Law Enforcement personnel audit incident reports on `https://mdt.imeroleplay.com/`.

## 2. Data Accessed

When you manually initiate a scan or recheck, the extension reads rendered text from incident pages on `https://mdt.imeroleplay.com/incident/*` inside your authenticated browser session, specifically:
- Incident ID, title, date, and First Responder / Incident Commander name
- Completeness status of required report sections (`Main Penal Code`, `Location Occured`, `Reasonable Suspicion`, `Probable Cause`, `Narrative`, `Processed Suspect`, and `Approval by Supervisor`)

The extension **does not**:
- Collect passwords, Steam credentials, cookies, or authentication tokens
- Modify, edit, submit, or delete any content on `mdt.imeroleplay.com`
- Track browsing history or access any website other than `https://mdt.imeroleplay.com/*`

## 3. Data Storage & Sharing

- **Local Only:** All extracted audit results, user preferences, and custom LSSD/LSPD roster entries are stored exclusively in your browser's local storage (`chrome.storage.local` and `localStorage`).
- **Zero External Transmission:** The extension does **not** transmit, sell, share, or upload any data to external servers, analytics services, or third parties.
- **User-Initiated Exports:** Data only leaves the extension when you explicitly click an export/copy button (Discord, TSV, CSV, Markdown, or JSON).

## 4. Data Deletion

You can delete all stored scan results at any time by clicking **Clear** inside the extension, reset rosters from the **Roster** page, or uninstall the extension to remove all locally stored data.

## 5. Contact

For questions or privacy inquiries, open an issue at:  
https://github.com/XppaiCyberr/iMe-MDT-Audit
