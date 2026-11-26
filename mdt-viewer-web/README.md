# iMe MDT Audit (Static Read-Only Website)

Public read-only web viewer for browsing audited iMe MDT incidents and copying compact Discord summaries—no scan, edit, or delete controls.

## How to Update Data

1. Scan incidents using the **iMe MDT Incident Extractor** Chrome extension.
2. Click **JSON** in the extension toolbar to download `data.json`.
3. Replace `data.json` in this folder and push/redeploy (or any user can click **Load JSON** directly in the browser).

## Deploy (Free Static Hosting)

- **GitHub Pages:** Push this folder to a repo → **Settings → Pages → Deploy from branch**.
- **Netlify / Cloudflare Pages:** Drag-and-drop this folder or connect the repo (no build command needed).
- **Local Preview:** Run `npx serve .` or `python -m http.server 8080` inside `mdt-viewer-web`.
