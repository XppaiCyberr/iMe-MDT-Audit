# iMe MDT Incidents API Notes

Observed from `https://mdt.imeroleplay.com/incidents` (and incident detail view `https://mdt.imeroleplay.com/incident/20920`).

---

## Summary

- **Session / Auth** uses an HTTP `fetch` endpoint on `https://api.imeroleplay.com`.
- **Incident Attachments / Photos** are fetched via HTTP `GET` from `https://api.imeroleplay.com/uploads/...`.
- **Incidents List, Pagination (`Load More`), and Incident Detail Data** are **not** fetched over HTTP `fetch`/XHR. All three load dynamically without triggering JSON HTTP requests, over a **WebSocket** connection backed by `uwebsockets: 20` (`api.imeroleplay.com`), indicated by the `"Connected"` status badge in the UI.

---

## 1. HTTP API Requests Observed

### 1.1 Auth Session (CORS Preflight)

- **Method:** `OPTIONS`
- **URL:** `https://api.imeroleplay.com/auth/session`
- **Status:** `200 OK`
- **Response Headers:**
  - `access-control-allow-origin: https://mdt.imeroleplay.com`
  - `access-control-allow-credentials: true`
  - `access-control-allow-methods: GET, POST, OPTIONS`
  - `access-control-allow-headers: Content-Type, Authorization, X-Filename, X-MDT-Bridge-Token, X-MDT-Auth-Sid`
  - `server: nginx/1.27.5`
  - `uwebsockets: 20`

### 1.2 Auth Session

- **Method:** `GET`
- **URL:** `https://api.imeroleplay.com/auth/session`
- **Status:** `200 OK`
- **Credentials / Auth:** Credentialed cross-origin request (`access-control-allow-credentials: true`; server allows `Authorization`, `X-MDT-Bridge-Token`, `X-MDT-Auth-Sid`).
- **Response Headers:**
  - `content-type: application/json; charset=utf-8`
  - `server: nginx/1.27.5`
  - `uwebsockets: 20`
- **Response Schema:**

```json
{
  "ok": true,
  "officer": {
    "citizenid": "string",
    "firstname": "string",
    "lastname": "string",
    "actualJob": "string",
    "actualJobLabel": "string",
    "job": "string",
    "jobType": "string",
    "jobGrade": 2
  }
}
```

### 1.3 Incident Photo Attachments

When opening an incident detail page (e.g., `https://mdt.imeroleplay.com/incident/20920`), attached images are loaded via standard HTTP `GET`:

- **Method:** `GET`
- **URL Pattern:** `https://api.imeroleplay.com/uploads/incident-<incidentId>-photo-<index>-<timestamp>.png`
- **Example:** `https://api.imeroleplay.com/uploads/incident-20920-photo-1-1795585209592.png`
- **Status:** `200 OK` (`uwebsockets: 20`)

---

## 2. WebSocket Transport (Incidents Data)

The following actions updated the UI with **zero JSON HTTP `fetch`/XHR requests**:

1. **Initial load** of `https://mdt.imeroleplay.com/incidents` (rendered incidents list starting at `#20920`).
2. **Pagination** via clicking **Load More** (appended `#20910`–`#20901`).
3. **Incident detail** via clicking an incident (`https://mdt.imeroleplay.com/incident/20920`).

### Limitation & How to Capture Live WebSocket Frames

The built-in browser sandbox only exposes HTTP/HTTPS requests and does not support WebSocket frame inspection (`page.on('websocket')` and `window.WebSocket` hooking are unavailable in the sandbox).

To capture the exact `wss://` URL and JSON frame payloads:

1. Open `https://mdt.imeroleplay.com/incidents` in Chrome / Edge.
2. Open **DevTools** (`F12`) → **Network** tab → filter by **WS**.
3. Reload the page (`Ctrl+R`) so the WebSocket handshake is recorded.
4. Click the WebSocket connection entry (expected on `api.imeroleplay.com`) and open the **Messages** tab.
5. Click **Load More** and open an incident to inspect the outgoing (green ↑) and incoming (red ↓) frames.
