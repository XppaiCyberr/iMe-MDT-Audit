const STORAGE_KEY = 'mdtExtractorState';
const BASE_URL = 'https://mdt.imeroleplay.com/incident/';

let isRunning = false;
let shouldStop = false;
let workerTabId = null;

function defaultState() {
  return {
    running: false,
    input: '',
    timeoutSec: 6,
    total: 0,
    completed: 0,
    currentId: null,
    statusMessage: 'Idle',
    error: null,
    results: []
  };
}

async function getState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return { ...defaultState(), ...(data[STORAGE_KEY] || {}) };
}

async function saveState(patch) {
  const prev = await getState();
  const next = { ...prev, ...patch };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        chrome.tabs.onUpdated.removeListener(onUpdated);
        chrome.tabs.onRemoved.removeListener(onRemoved);
        resolve(); // Proceed to DOM polling even if subresources are still loading
      }
    }, timeoutMs);

    function onUpdated(updatedTabId, info) {
      if (updatedTabId === tabId && info.status === 'complete') {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          chrome.tabs.onUpdated.removeListener(onUpdated);
          chrome.tabs.onRemoved.removeListener(onRemoved);
          resolve();
        }
      }
    }

    function onRemoved(removedTabId) {
      if (removedTabId === tabId) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          chrome.tabs.onUpdated.removeListener(onUpdated);
          chrome.tabs.onRemoved.removeListener(onRemoved);
          reject(new Error('Worker tab was closed'));
        }
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });
}

async function ensureWorkerTab(url, allowReuseWithoutReload = false) {
  if (workerTabId !== null) {
    try {
      const tab = await chrome.tabs.get(workerTabId);
      if (allowReuseWithoutReload && tab.url && tab.url.startsWith('https://mdt.imeroleplay.com/')) {
        return { tabId: workerTabId, reused: true };
      }
      const loadPromise = waitForTabComplete(workerTabId);
      await chrome.tabs.update(workerTabId, { url });
      await loadPromise;
      return { tabId: workerTabId, reused: false };
    } catch {
      workerTabId = null;
    }
  }

  const tab = await chrome.tabs.create({ url, active: false });
  workerTabId = tab.id;
  await waitForTabComplete(workerTabId);
  return { tabId: workerTabId, reused: false };
}

async function closeWorkerTab() {
  if (workerTabId !== null) {
    const idToClose = workerTabId;
    workerTabId = null;
    try {
      await chrome.tabs.remove(idToClose);
    } catch {
      // Tab already closed
    }
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function scrapeIncident(id, timeoutMs, useSpaNav = true) {
  const url = `${BASE_URL}${id}`;
  try {
    const { tabId, reused } = await ensureWorkerTab(url, Boolean(useSpaNav));
    let execResults = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractIncidentInPage,
      args: [id, timeoutMs, Boolean(useSpaNav && reused)]
    });

    let res =
      execResults && execResults[0] && execResults[0].result
        ? execResults[0].result
        : null;

    // Fallback to full navigation only if the SPA router did not react to popstate
    if (res && res.status === 'SPA_NAV_UNSUPPORTED') {
      const reloaded = await ensureWorkerTab(url, false);
      execResults = await chrome.scripting.executeScript({
        target: { tabId: reloaded.tabId },
        func: extractIncidentInPage,
        args: [id, timeoutMs, false]
      });
      res =
        execResults && execResults[0] && execResults[0].result
          ? execResults[0].result
          : null;
    }

    return res || { id, status: 'ERROR', title: '-', date: '-', commander: '-', url };
  } catch (err) {
    return {
      id,
      status: 'ERROR',
      title: err.message || 'Script error',
      date: '-',
      commander: '-',
      url
    };
  }
}

/**
 * Injected into https://mdt.imeroleplay.com/incident/<id>
 * Strictly read-only DOM extraction. When useSpaNav=true, navigates client-side via
 * History API + popstate so the existing WebSocket stays open with no full reload.
 */
function extractIncidentInPage(targetId, timeoutMs, useSpaNav) {
  return new Promise((resolve) => {
    const expectedBadge = `#${targetId}`;
    const targetPath = `/incident/${targetId}`;
    const start = Date.now();

    function normalizeSpaces(str) {
      return (str || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function getCurrentBadgeText() {
      const badges = Array.from(document.querySelectorAll('span.badge, .badge'));
      const found = badges.find((el) => /^#\d+$/.test(normalizeSpaces(el.textContent).replace(/\s+/g, '')));
      return found ? normalizeSpaces(found.textContent).replace(/\s+/g, '') : '';
    }

    const prevBadgeBeforeNav = useSpaNav ? getCurrentBadgeText() : '';
    if (useSpaNav && location.pathname !== targetPath) {
      history.pushState({}, '', targetPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }

    function isSeparatorOrEmpty(line) {
      const t = normalizeSpaces(line);
      return !t || /^[_\-=*~•·]+$/.test(t);
    }

    function stripHeaderPrefix(line) {
      return normalizeSpaces(line).replace(/^[\s•·\-*–—>]+/, '').trim();
    }

    function isKnownTemplateHeader(line) {
      const t = stripHeaderPrefix(line);
      return /^(date\s*[:\-]|unit\s+responding\b|first\s*responder\b|incident\(?s?\)?\s*commander\b|main\s+penal\s+codes?\b|location(?:\s+oc+ur+e?d)?\s*[:\-]|location\s+oc+ur+e?d\b|reasonable\s+suspici(?:on|ous)\b|probable\s+causes?\b|narratives?\b|processed\s+suspects?\b|suspects?\s+processed\b|approval(?:\s+by\s+supervisor)?\b)/i.test(
        t
      );
    }

    function isNextSectionHeader(line) {
      const t = stripHeaderPrefix(line);
      return (
        isKnownTemplateHeader(t) ||
        (/^[A-Za-z0-9\s/()]+:\s*$/.test(t) && t.length <= 50)
      );
    }

    function getEditorLines(editorEl) {
      if (!editorEl) return [];
      const blocks = editorEl.querySelectorAll('p, li, div, h1, h2, h3, h4');
      if (blocks.length > 0) {
        const lines = [];
        blocks.forEach((el) => {
          // Only take leaf-ish blocks to avoid duplicating nested text
          if (el.querySelector('p, li, div, h1, h2, h3, h4')) return;
          const text = (el.innerText || el.textContent || '').replace(/\u00A0/g, ' ');
          text.split(/\r?\n/).forEach((part) => lines.push(part.trim()));
        });
        return lines;
      }
      return (editorEl.innerText || '')
        .replace(/\u00A0/g, ' ')
        .split(/\r?\n/)
        .map((s) => s.trim());
    }

    function checkSection(lines, headerRegex, defaultLineRegex, ignoreLineRegex) {
      let headerIdx = -1;
      for (let i = 0; i < lines.length; i++) {
        if (headerRegex.test(stripHeaderPrefix(lines[i]))) {
          headerIdx = i;
          break;
        }
      }

      if (headerIdx === -1) {
        return { state: 'MISSING', sample: '' };
      }

      const contentLines = [];
      const headerLine = stripHeaderPrefix(lines[headerIdx]);
      const colonIdx = headerLine.indexOf(':');
      if (colonIdx !== -1) {
        const inlineVal = normalizeSpaces(headerLine.slice(colonIdx + 1));
        if (inlineVal && !isSeparatorOrEmpty(inlineVal)) {
          contentLines.push(inlineVal);
        }
      }

      for (let j = headerIdx + 1; j < lines.length; j++) {
        const nextLine = normalizeSpaces(lines[j]);
        if (isKnownTemplateHeader(nextLine)) break;
        if (isSeparatorOrEmpty(nextLine)) continue;
        contentLines.push(nextLine);
      }

      const meaningful = ignoreLineRegex
        ? contentLines.filter((l) => !ignoreLineRegex.test(l))
        : contentLines;

      if (meaningful.length === 0) {
        return { state: 'EMPTY', sample: '' };
      }

      const nonDefault = defaultLineRegex
        ? meaningful.filter((l) => !defaultLineRegex.test(l))
        : meaningful;

      if (nonDefault.length === 0) {
        return { state: 'DEFAULT', sample: meaningful[0].slice(0, 80) };
      }

      return { state: 'OK', sample: nonDefault[0].slice(0, 80) };
    }

    function parseFields(title, editorEl) {
      const lines = getEditorLines(editorEl);

      // 1. Extract Date
      let date = '';
      for (let i = 0; i < lines.length; i++) {
        const line = normalizeSpaces(lines[i]);
        const m = line.match(/^Date\s*[:\-]\s*(.*)$/i);
        if (m) {
          const inlineVal = normalizeSpaces(m[1]);
          if (inlineVal && !isSeparatorOrEmpty(inlineVal)) {
            date = inlineVal;
          } else {
            for (let j = i + 1; j < lines.length && j <= i + 3; j++) {
              const nextLine = normalizeSpaces(lines[j]);
              if (isSeparatorOrEmpty(nextLine)) continue;
              if (isNextSectionHeader(nextLine)) break;
              date = nextLine;
              break;
            }
          }
          break;
        }
      }

      // Fallback: look for date inside MDT Title (e.g. 25/11/2026, 25-11-2026, 25//11//2026)
      if (!date && title) {
        const titleDate = title.match(/\b\d{1,2}\s*[\/\-]{1,2}\s*\d{1,2}\s*[\/\-]{1,2}\s*\d{2,4}\b/);
        if (titleDate) {
          date = titleDate[0].replace(/\s+/g, '');
        }
      }

      // Clean double slashes like 25//11//2026 -> 25/11/2026
      if (date) {
        date = date.replace(/\/{2,}/g, '/');
      }

      // 2. Extract First Responder/Incident(s) Commander
      let commander = '';
      for (let i = 0; i < lines.length; i++) {
        const line = normalizeSpaces(lines[i]);
        const isCommanderHeader =
          /first\s*responder/i.test(line) ||
          /incident\(?s?\)?\s*commander/i.test(line);

        if (isCommanderHeader) {
          const colonIdx = line.indexOf(':');
          const afterColon = colonIdx !== -1 ? normalizeSpaces(line.slice(colonIdx + 1)) : '';
          const collected = [];

          if (afterColon && !isSeparatorOrEmpty(afterColon)) {
            collected.push(afterColon);
          }

          for (let j = i + 1; j < lines.length; j++) {
            const nextLine = normalizeSpaces(lines[j]);
            if (!nextLine) {
              if (collected.length > 0) break;
              continue;
            }
            if (isSeparatorOrEmpty(nextLine) || isNextSectionHeader(nextLine)) {
              break;
            }
            collected.push(nextLine);
          }

          if (collected.length > 0) {
            commander = collected.join(', ');
          }
          break;
        }
      }

      // 3. Section completeness checks (OK / DEFAULT / EMPTY / MISSING)
      const genericDefault = /^(\[.*\]|xxx+|placeholder|isi\s+disini)$/i;
      const checks = {
        penalCode: checkSection(
          lines,
          /^main\s+penal\s+codes?\b/i,
          /(^xxx\b|jangan\s+isi\s+belongings|jangan\s+malas|^\[.*\]$)/i,
          /^\*?\s*notes?\s*:\s*jangan\s+double\s+charge/i
        ),
        location: checkSection(
          lines,
          /^(location\s+oc+ur+e?d\b|location\s*[:\-])/i,
          genericDefault
        ),
        reasonableSuspicion: checkSection(
          lines,
          /^reasonable\s+suspici(?:on|ous)\b/i,
          genericDefault
        ),
        probableCause: checkSection(lines, /^probable\s+causes?\b/i, genericDefault),
        narrative: checkSection(lines, /^narratives?\b/i, genericDefault),
        processedSuspect: checkSection(
          lines,
          /^(processed\s+suspects?|suspects?\s+processed)\b/i,
          /(suspect\s+name\s+[a-z]\b|processed\s+by\s+#?xxx\b|officer\/deputy\s+name|^xxx+$)/i
        )
      };

      const approvalCheck = checkSection(
        lines,
        /^approval(?:\s+by\s+supervisor)?\b/i,
        /(^xxx\b|^\[.*\]$|placeholder|supervisor\s+name|officer\/deputy\s+name)/i
      );
      const approvedBySupervisor = approvalCheck.state === 'OK';
      const supervisorApproval = approvedBySupervisor ? approvalCheck.sample : '';

      return { date, commander, checks, approvedBySupervisor, supervisorApproval };
    }

    function findBadgeAndTitle() {
      const badges = Array.from(document.querySelectorAll('span.badge, .badge'));
      const matchedBadge = badges.find(
        (el) => normalizeSpaces(el.textContent).replace(/\s+/g, '') === expectedBadge
      );

      let title = '';
      if (matchedBadge) {
        // Structure: <div parent> <input value="Title"> <div> <span class="badge">#ID</span> ... </div> </div>
        const headerRow = matchedBadge.parentElement && matchedBadge.parentElement.parentElement;
        const titleInput = headerRow ? headerRow.querySelector('input') : null;
        if (titleInput) {
          title = (titleInput.value || '').trim();
        }
      }

      if (!title) {
        const fallbackInput = Array.from(document.querySelectorAll('input')).find((inp) => {
          const type = (inp.getAttribute('type') || 'text').toLowerCase();
          return type === 'text' || !inp.getAttribute('type');
        });
        if (fallbackInput) {
          title = (fallbackInput.value || '').trim();
        }
      }

      return { matchedBadge, title };
    }

    let badgeSeenAt = null;

    function poll() {
      const bodyText = document.body ? document.body.innerText || '' : '';

      // Detect login screen
      if (bodyText.includes('Login with Steam') && !document.querySelector('.ql-editor')) {
        resolve({
          id: targetId,
          status: 'AUTH_REQUIRED',
          title: '',
          date: '',
          commander: '',
          url: location.href
        });
        return;
      }

      const { matchedBadge, title } = findBadgeAndTitle();
      const editorEl = document.querySelector('.ql-editor');
      const editorHasText = editorEl && normalizeSpaces(editorEl.innerText).length > 0;

      if (matchedBadge) {
        if (!badgeSeenAt) badgeSeenAt = Date.now();
        // Once badge matches and either editor has text or we waited 700ms after badge appeared, extract
        if ((title && editorHasText) || Date.now() - badgeSeenAt >= 700) {
          const { date, commander, checks, approvedBySupervisor, supervisorApproval } = parseFields(
            title,
            editorEl
          );
          resolve({
            id: targetId,
            status: 'OK',
            title: title || '(No Title)',
            date: date || '-',
            commander: commander || '-',
            checks,
            approvedBySupervisor,
            supervisorApproval,
            url: location.href
          });
          return;
        }
      }

      if (useSpaNav && prevBadgeBeforeNav && prevBadgeBeforeNav !== expectedBadge) {
        const curBadge = getCurrentBadgeText();
        const tabSwitched = bodyText.includes(`Incident ${expectedBadge}`);
        if (curBadge === prevBadgeBeforeNav && !tabSwitched && Date.now() - start >= 3000) {
          resolve({
            id: targetId,
            status: 'SPA_NAV_UNSUPPORTED',
            title: '',
            date: '',
            commander: '',
            url: location.href
          });
          return;
        }
      }

      if (Date.now() - start >= timeoutMs) {
        resolve({
          id: targetId,
          status: 'NOT_FOUND',
          title: '-',
          date: '-',
          commander: '-',
          url: location.href
        });
        return;
      }

      setTimeout(poll, 200);
    }

    poll();
  });
}

async function runScan(ids, input, timeoutSec, useSpaNav = true) {
  if (isRunning || !ids.length) return;
  isRunning = true;
  shouldStop = false;

  const timeoutMs = Math.max(2, Math.min(30, Number(timeoutSec) || 6)) * 1000;
  const spaMode = useSpaNav !== false;
  const prevState = await getState();
  const merged = Array.isArray(prevState.results) ? [...prevState.results] : [];

  await saveState({
    running: true,
    input,
    timeoutSec: timeoutMs / 1000,
    useSpaNav: spaMode,
    total: ids.length,
    completed: 0,
    currentId: null,
    statusMessage: `Starting scan of ${ids.length} incident(s) [${spaMode ? 'SPA' : 'URL'}]...`,
    error: null,
    results: merged
  });

  let scannedCount = 0;
  let scannedOk = 0;

  try {
    for (let i = 0; i < ids.length; i++) {
      if (shouldStop) {
        await saveState({
          running: false,
          currentId: null,
          statusMessage: `Stopped (${scannedCount}/${ids.length} checked · ${merged.length} total saved)`
        });
        break;
      }

      const id = ids[i];
      await saveState({
        currentId: id,
        statusMessage: `Checking #${id} (${i + 1}/${ids.length})...`
      });

      const item = await scrapeIncident(id, timeoutMs, spaMode);

      if (item.status === 'AUTH_REQUIRED') {
        await saveState({
          running: false,
          currentId: null,
          error: 'Not logged in to mdt.imeroleplay.com. Please log in with Steam first, then retry.',
          statusMessage: 'Stopped — Login required'
        });
        break;
      }

      const existingIdx = merged.findIndex((r) => Number(r.id) === Number(id));
      if (existingIdx !== -1) {
        merged[existingIdx] = item;
      } else {
        merged.push(item);
      }

      scannedCount++;
      if (item.status === 'OK') scannedOk++;

      await saveState({
        completed: scannedCount,
        results: [...merged]
      });

      if (i + 1 < ids.length && !shouldStop) {
        await sleep(250);
      }
    }

    const finalState = await getState();
    if (finalState.running) {
      await saveState({
        running: false,
        currentId: null,
        statusMessage: `Done — ${scannedOk}/${ids.length} found (${merged.length} total saved)`
      });
    }
  } finally {
    await closeWorkerTab();
    isRunning = false;
    shouldStop = false;
  }
}

async function recheckBatch(ids, timeoutSec, useSpaNav = true) {
  const uniqueIds = Array.from(new Set((ids || []).map(Number).filter((n) => n > 0)));
  if (isRunning || uniqueIds.length === 0) return;
  isRunning = true;
  shouldStop = false;

  const timeoutMs = Math.max(2, Math.min(30, Number(timeoutSec) || 6)) * 1000;
  const spaMode = useSpaNav !== false;
  const prevState = await getState();
  const updated = Array.isArray(prevState.results) ? [...prevState.results] : [];

  await saveState({
    running: true,
    timeoutSec: timeoutMs / 1000,
    useSpaNav: spaMode,
    total: uniqueIds.length,
    completed: 0,
    currentId: uniqueIds[0],
    statusMessage:
      uniqueIds.length === 1
        ? `Rechecking #${uniqueIds[0]}...`
        : `Rechecking ${uniqueIds.length} failed incident(s)...`,
    error: null
  });

  let doneCount = 0;

  try {
    for (let i = 0; i < uniqueIds.length; i++) {
      if (shouldStop) {
        await saveState({
          running: false,
          currentId: null,
          statusMessage: `Recheck stopped (${doneCount}/${uniqueIds.length})`
        });
        break;
      }

      const id = uniqueIds[i];
      await saveState({
        currentId: id,
        statusMessage:
          uniqueIds.length === 1
            ? `Rechecking #${id}...`
            : `Rechecking #${id} (${i + 1}/${uniqueIds.length})...`
      });

      const item = await scrapeIncident(id, timeoutMs, spaMode);

      if (item.status === 'AUTH_REQUIRED') {
        await saveState({
          running: false,
          currentId: null,
          error: 'Not logged in to mdt.imeroleplay.com. Please log in with Steam first, then retry.',
          statusMessage: 'Stopped — Login required'
        });
        break;
      }

      const rowIdx = updated.findIndex((r) => Number(r.id) === Number(id));
      if (rowIdx !== -1) {
        updated[rowIdx] = item;
      } else {
        updated.push(item);
      }

      doneCount++;
      await saveState({
        completed: doneCount,
        results: [...updated]
      });
    }

    const finalState = await getState();
    if (finalState.running) {
      const okCount = uniqueIds.filter((id) => {
        const row = updated.find((r) => Number(r.id) === id);
        return row && row.status === 'OK';
      }).length;

      await saveState({
        running: false,
        currentId: null,
        statusMessage:
          uniqueIds.length === 1
            ? `Rechecked #${uniqueIds[0]} — ${okCount ? 'OK' : 'NOT FOUND'}`
            : `Rechecked ${doneCount} — ${okCount} recovered`
      });
    }
  } finally {
    await closeWorkerTab();
    isRunning = false;
    shouldStop = false;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return;

  if (message.type === 'START_SCAN') {
    runScan(
      message.ids || [],
      message.input || '',
      message.timeoutSec || 6,
      message.useSpaNav !== false
    );
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'RECHECK_ID') {
    recheckBatch([Number(message.id)], message.timeoutSec || 6, message.useSpaNav !== false);
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'RECHECK_BATCH') {
    recheckBatch(message.ids || [], message.timeoutSec || 6, message.useSpaNav !== false);
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'STOP_SCAN') {
    shouldStop = true;
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'CLEAR_RESULTS') {
    if (!isRunning) {
      saveState({
        total: 0,
        completed: 0,
        currentId: null,
        statusMessage: 'Idle',
        error: null,
        results: []
      }).then(() => sendResponse({ ok: true }));
      return true;
    }
    sendResponse({ ok: false, error: 'Cannot clear while running' });
    return;
  }
});
