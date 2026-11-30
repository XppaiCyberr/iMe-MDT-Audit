# iMe MDT Audit (Chrome Extension)

Batch-extract **MDT Title**, **Date**, and **First Responder/Incident(s) Commander** from `https://mdt.imeroleplay.com/incident/<id>` for a range or list of incident IDs.

## Install

- **Official Chrome Web Store (Recommended):** https://chromewebstore.google.com/detail/ime-mdt-audit/mmkhelipedbobmgfjmdpfeodlnnemale

### Manual Install (Load Unpacked)

1. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `mdt-incident-extractor` folder.

## Usage

1. Make sure you are logged into `https://mdt.imeroleplay.com/` in Chrome.
2. Click the **iMe MDT Extractor** extension icon, then click **Open Extractor ↗** (opens or focuses the full-tab workspace).
3. Enter incident IDs or a range (e.g. `mdt 1000 - 1020`, `20918 - 20922`, or `20920, 20922`) and press **Enter** or click **Scan**.
4. Use **TSV**, **CSV**, or **MD** in the toolbar to copy or export results.
