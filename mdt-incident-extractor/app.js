const STORAGE_KEY = 'mdtExtractorState';
const DEPUTIES_KEY = 'lssdDeputies';
const OFFICERS_KEY = 'lspdOfficers';

const fromInput = document.getElementById('fromInput');
const toInput = document.getElementById('toInput');
const timeoutInput = document.getElementById('timeoutInput');
const navModeBtn = document.getElementById('navModeBtn');
const previewCount = document.getElementById('previewCount');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const recheckFailedBtn = document.getElementById('recheckFailedBtn');
const clearBtn = document.getElementById('clearBtn');
const errorBox = document.getElementById('errorBox');
const statusText = document.getElementById('statusText');
const summaryStats = document.getElementById('summaryStats');
const progressCount = document.getElementById('progressCount');
const progressFill = document.getElementById('progressFill');
const copyDiscordBtn = document.getElementById('copyDiscordBtn');
const copyTsvBtn = document.getElementById('copyTsvBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const exportMdBtn = document.getElementById('exportMdBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const toast = document.getElementById('toast');
const resultsBody = document.getElementById('resultsBody');
const resultsTable = document.getElementById('resultsTable');
const deptFiltersEl = document.getElementById('deptFilters');
const issuesOnlyBtn = document.getElementById('issuesOnlyBtn');
const toggleDateBtn = document.getElementById('toggleDateBtn');
const searchInput = document.getElementById('searchInput');
const tutorialBtn = document.getElementById('tutorialBtn');
const tutorialModal = document.getElementById('tutorialModal');
const closeTutorialBtn = document.getElementById('closeTutorialBtn');

let latestResults = [];
let activeDeptFilter = 'ALL';
let issuesOnly = false;
let sortKey = null;
let sortDir = null; // 'asc' | 'desc' | null
let isScanning = false;
let currentScanId = null;
let toastTimer = null;
let lssdDeputies = [];
let lssdByBadge = new Map();
let lspdOfficers = [];
let lspdByBadge = new Map();

function normalizeName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchRoster(commanderText, list, byBadge) {
  if (!commanderText || commanderText === '-' || list.length === 0) return [];
  const matched = [];
  const seenBadges = new Set();

  // 1. Match by badge number (3–5 digits, e.g. #007, #7016, #62012)
  const numMatches = String(commanderText).match(/\b\d{3,5}\b/g) || [];
  for (const num of numMatches) {
    const person = byBadge.get(num);
    if (person && !seenBadges.has(person.badge)) {
      seenBadges.add(person.badge);
      matched.push(person);
    }
  }

  // 2. Match by full name (case-insensitive)
  const normText = ` ${normalizeName(commanderText)} `;
  for (const person of list) {
    if (seenBadges.has(person.badge)) continue;
    const normPerson = normalizeName(person.name);
    if (normPerson && normText.includes(` ${normPerson} `)) {
      seenBadges.add(person.badge);
      matched.push(person);
    }
  }

  return matched;
}

function matchLssdDeputies(commanderText) {
  return matchRoster(commanderText, lssdDeputies, lssdByBadge);
}

function matchLspdOfficers(commanderText) {
  return matchRoster(commanderText, lspdOfficers, lspdByBadge);
}

function cleanCommanderName(raw, lssdMatches = [], lspdMatches = []) {
  if (!raw || raw === '-') return '-';

  const cleanedParts = String(raw)
    .split(/\s*[,/&]\s*/)
    .map((part) => {
      let s = part.trim();
      // Strip leading bracketed callsigns/badges like [62-MILES-012] or (#62012)
      s = s.replace(/^[\[(]\s*#?[A-Za-z0-9\-]+\s*[\])]\s*/g, '');
      // Strip leading callsigns like 62-MILES-012, 61-A-01, 2-LINCOLN-12
      s = s.replace(/^#?\d+[A-Za-z0-9]*-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\s*[-:|]?\s*/i, '');
      // Strip leading badge numbers like #62012, 7016, #007, 62012 -
      s = s.replace(/^#?\d{2,6}\s*[-:|.]?\s*/, '');
      // Strip trailing badge numbers like "Grace Pentachrome (#62012)" or "Grace Pentachrome - #62012"
      s = s.replace(/\s*[\[(]?\s*#?\d{2,6}\s*[\])]?\s*$/, '');
      s = s.replace(/\s*[-:|]\s*$/, '');
      return s.trim();
    })
    .filter(Boolean);

  if (cleanedParts.length > 0) {
    return cleanedParts.join(', ');
  }

  const allMatches = [...lssdMatches, ...lspdMatches];
  if (allMatches.length > 0) {
    return allMatches.map((m) => m.name).join(', ');
  }

  return raw;
}

function setDeputiesList(list) {
  if (!Array.isArray(list)) return;
  lssdDeputies = list;
  lssdByBadge = new Map(list.map((d) => [String(d.badge), d]));
  updateFilterCounts();
  renderTable();
}

function setOfficersList(list) {
  if (!Array.isArray(list)) return;
  lspdOfficers = list;
  lspdByBadge = new Map(list.map((o) => [String(o.badge), o]));
  updateFilterCounts();
  renderTable();
}

async function loadRosters() {
  try {
    const stored = await chrome.storage.local.get([DEPUTIES_KEY, OFFICERS_KEY]);

    if (Array.isArray(stored[DEPUTIES_KEY])) {
      lssdDeputies = stored[DEPUTIES_KEY];
      lssdByBadge = new Map(lssdDeputies.map((d) => [String(d.badge), d]));
    } else {
      const res = await fetch(chrome.runtime.getURL('deputies.json'));
      const list = await res.json();
      if (Array.isArray(list)) {
        await chrome.storage.local.set({ [DEPUTIES_KEY]: list });
        lssdDeputies = list;
        lssdByBadge = new Map(list.map((d) => [String(d.badge), d]));
      }
    }

    if (Array.isArray(stored[OFFICERS_KEY])) {
      lspdOfficers = stored[OFFICERS_KEY];
      lspdByBadge = new Map(lspdOfficers.map((o) => [String(o.badge), o]));
    } else {
      const res = await fetch(chrome.runtime.getURL('officers.json'));
      const list = await res.json();
      if (Array.isArray(list)) {
        await chrome.storage.local.set({ [OFFICERS_KEY]: list });
        lspdOfficers = list;
        lspdByBadge = new Map(list.map((o) => [String(o.badge), o]));
      }
    }

    updateFilterCounts();
    renderTable();
  } catch {
    // Ignore if JSON unavailable
  }
}

function detectDepartments(title) {
  const s = String(title || '');
  const found = [];
  const matches = [
    { dept: 'LSPD', idx: s.search(/LSPD/i) },
    { dept: 'LSSD', idx: s.search(/LSSD/i) },
    { dept: 'SASPR', idx: s.search(/SASPR?/i) }
  ]
    .filter((m) => m.idx !== -1)
    .sort((a, b) => a.idx - b.idx);

  for (const m of matches) {
    found.push(m.dept);
  }
  return found;
}

function getTitleColorClass(title) {
  const depts = detectDepartments(title);
  if (depts.length === 0) return '';
  const chosen =
    activeDeptFilter !== 'ALL' && activeDeptFilter !== 'OTHER' && depts.includes(activeDeptFilter)
      ? activeDeptFilter
      : depts[0];
  if (chosen === 'LSPD') return 'title-lspd';
  if (chosen === 'LSSD') return 'title-lssd';
  if (chosen === 'SASPR') return 'title-saspr';
  return '';
}

function getRowIssues(r) {
  if (!r || r.status !== 'OK' || !r.checks || r.approvedBySupervisor) return [];
  const issues = [];
  for (const f of CHECK_FIELDS) {
    const st = r.checks[f.key] ? r.checks[f.key].state : 'MISSING';
    if (st !== 'OK') {
      issues.push({ label: f.label, short: f.short, state: st });
    }
  }
  return issues;
}

function getFailedIds() {
  return latestResults
    .filter((r) => r.status === 'NOT_FOUND' || r.status === 'ERROR')
    .map((r) => Number(r.id))
    .filter((n) => n > 0);
}

function getFilteredResults() {
  let list = latestResults;

  if (activeDeptFilter === 'LSSD_IC') {
    list = list.filter((r) => r.status === 'OK' && matchLssdDeputies(r.commander).length > 0);
  } else if (activeDeptFilter === 'LSPD_IC') {
    list = list.filter((r) => r.status === 'OK' && matchLspdOfficers(r.commander).length > 0);
  } else if (activeDeptFilter !== 'ALL') {
    list = list.filter((r) => {
      const depts = detectDepartments(r.title);
      if (activeDeptFilter === 'OTHER') return depts.length === 0;
      return depts.includes(activeDeptFilter);
    });
  }

  if (issuesOnly) {
    list = list.filter((r) => r.status === 'OK' && getRowIssues(r).length > 0);
  }

  const q = searchInput.value.trim().toLowerCase();
  if (q) {
    list = list.filter((r) => {
      const hay = `#${r.id} ${r.id} ${r.title} ${r.date} ${r.commander} ${r.status}`.toLowerCase();
      return hay.includes(q);
    });
  }

  if (sortKey && sortDir) {
    const dir = sortDir === 'asc' ? 1 : -1;
    list = [...list].sort((a, b) => {
      if (sortKey === 'id') return (Number(a.id) - Number(b.id)) * dir;
      const va = String(a[sortKey] || '').toLowerCase();
      const vb = String(b[sortKey] || '').toLowerCase();
      return va.localeCompare(vb) * dir;
    });
  }

  return list;
}

function updateFilterCounts() {
  const counts = {
    ALL: latestResults.length,
    LSPD: 0,
    LSPD_IC: 0,
    LSSD: 0,
    LSSD_IC: 0,
    SASPR: 0,
    OTHER: 0
  };
  let completeCount = 0;
  let issuesCount = 0;
  let station61 = 0;
  let station62 = 0;

  for (const r of latestResults) {
    const depts = detectDepartments(r.title);
    if (depts.length === 0) {
      counts.OTHER++;
    } else {
      for (const d of depts) counts[d]++;
    }
    if (r.status === 'OK') {
      const rowIssues = getRowIssues(r);
      if (rowIssues.length > 0) issuesCount++;
      else completeCount++;

      const lssdMatches = matchLssdDeputies(r.commander);
      if (lssdMatches.length > 0) {
        counts.LSSD_IC++;
        if (lssdMatches.some((d) => String(d.station).includes('61'))) station61++;
        if (lssdMatches.some((d) => String(d.station).includes('62'))) station62++;
      }
      if (matchLspdOfficers(r.commander).length > 0) {
        counts.LSPD_IC++;
      }
    }
  }
  const labels = {
    ALL: 'ALL',
    LSPD: 'LSPD',
    LSPD_IC: 'LSPD IC',
    LSSD: 'LSSD',
    LSSD_IC: 'LSSD IC',
    SASPR: 'SASPR',
    OTHER: 'OTHER'
  };
  deptFiltersEl.querySelectorAll('.filter-btn').forEach((btn) => {
    const dept = btn.dataset.dept;
    btn.classList.toggle('active', dept === activeDeptFilter);
    const base = labels[dept] || dept;
    btn.textContent = counts[dept] > 0 ? `${base} ${counts[dept]}` : base;
  });

  issuesOnlyBtn.classList.toggle('active', issuesOnly);
  issuesOnlyBtn.textContent = issuesCount > 0 ? `ISSUES ${issuesCount}` : 'ISSUES';

  const failedCount = getFailedIds().length;
  recheckFailedBtn.disabled = isScanning || failedCount === 0;
  recheckFailedBtn.textContent = failedCount > 0 ? `Retry Failed (${failedCount})` : 'Retry Failed';

  if (latestResults.length > 0) {
    const parts = [`Complete: ${completeCount}`, `Issues: ${issuesCount}`];
    if (station61 || station62) parts.push(`61: ${station61} / 62: ${station62}`);
    summaryStats.textContent = parts.join(' · ');
  } else {
    summaryStats.textContent = '';
  }
}

function buildIdsFromInputs() {
  const fromRaw = fromInput.value.trim();
  const toRaw = toInput.value.trim();

  if (!fromRaw && !toRaw) return [];

  const startStr = fromRaw || toRaw;
  const endStr = toRaw || fromRaw;

  if (!/^\d+$/.test(startStr) || !/^\d+$/.test(endStr)) {
    return { error: 'IDs must be positive numbers.' };
  }

  const start = parseInt(startStr, 10);
  const end = parseInt(endStr, 10);
  const count = Math.abs(end - start) + 1;

  if (count > 500) {
    return { error: `Max 500 IDs per scan (${count} requested).` };
  }

  const step = start <= end ? 1 : -1;
  const ids = [];
  for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
    ids.push(n);
  }
  return ids;
}

function showToast(msg) {
  toast.textContent = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.textContent = '';
  }, 2000);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function updatePreview() {
  const parsed = buildIdsFromInputs();
  if (parsed && parsed.error) {
    previewCount.textContent = 'ERR';
    previewCount.title = parsed.error;
    previewCount.classList.add('is-error');
    return;
  }
  previewCount.classList.remove('is-error');
  previewCount.title = '';
  previewCount.textContent = `${parsed.length}`;
}

const CHECK_FIELDS = [
  { key: 'penalCode', short: 'MPC', label: 'Main Penal Code' },
  { key: 'location', short: 'LOC', label: 'Location Occured' },
  { key: 'reasonableSuspicion', short: 'RS', label: 'Reasonable Suspicion' },
  { key: 'probableCause', short: 'PC', label: 'Probable Cause' },
  { key: 'narrative', short: 'NAR', label: 'Narrative' },
  { key: 'processedSuspect', short: 'SUS', label: 'Processed Suspect' }
];

function checkStateOf(result, key) {
  if (!result || !result.checks || !result.checks[key]) return '-';
  return result.checks[key].state || '-';
}

function renderCheckCell(result, field) {
  if (result.status !== 'OK' || !result.checks || !result.checks[field.key]) {
    return '<td class="cell-chk"><span class="muted">-</span></td>';
  }
  const { state, sample } = result.checks[field.key];
  let cls = 'tag-miss';
  let text = 'MISSING';
  if (state === 'OK') {
    cls = 'tag-ok';
    text = 'OK';
  } else if (state === 'DEFAULT') {
    cls = 'tag-def';
    text = 'DEFAULT';
  } else if (state === 'EMPTY') {
    cls = 'tag-emp';
    text = 'EMPTY';
  }

  const tip = sample ? `${field.label}: ${state} — ${sample}` : `${field.label}: ${state}`;
  return `<td class="cell-chk"><span class="tag ${cls}" title="${escapeHtml(tip)}">${text}</span></td>`;
}

function renderState(state) {
  if (!state) return;

  if (!fromInput.value && !toInput.value && state.input) {
    const m = String(state.input).match(/(\d+)(?:\s*-\s*(\d+))?/);
    if (m) {
      fromInput.value = m[1];
      toInput.value = m[2] || m[1];
      updatePreview();
    }
  }
  if (state.timeoutSec && document.activeElement !== timeoutInput) {
    timeoutInput.value = state.timeoutSec;
  }

  const running = Boolean(state.running);
  isScanning = running;
  currentScanId = state.currentId ?? null;
  startBtn.disabled = running;
  stopBtn.disabled = !running;
  clearBtn.disabled = running;
  fromInput.disabled = running;
  toInput.disabled = running;
  timeoutInput.disabled = running;
  navModeBtn.disabled = running;

  if (state.error) {
    errorBox.textContent = state.error;
    errorBox.classList.remove('hidden');
  } else {
    errorBox.classList.add('hidden');
  }

  const total = state.total || 0;
  const completed = state.completed || 0;
  statusText.textContent = state.statusMessage || 'Idle';
  progressCount.textContent = `${completed} / ${total}`;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  progressFill.style.width = `${pct}%`;

  latestResults = Array.isArray(state.results) ? state.results : [];
  updateFilterCounts();
  renderTable();
}

function renderTable() {
  const filtered = getFilteredResults();
  const hasAny = latestResults.length > 0;
  const hasFiltered = filtered.length > 0;

  copyDiscordBtn.disabled = !hasFiltered;
  copyTsvBtn.disabled = !hasFiltered;
  exportCsvBtn.disabled = !hasFiltered;
  exportMdBtn.disabled = !hasFiltered;
  exportJsonBtn.disabled = !hasAny;

  if (!hasAny) {
    resultsBody.innerHTML =
      '<tr class="empty-row"><td colspan="12">Enter <code>FROM</code> and <code>TO</code> incident IDs, then click Scan.</td></tr>';
    return;
  }

  if (!hasFiltered) {
    resultsBody.innerHTML = `<tr class="empty-row"><td colspan="12">No incidents matching <code>${escapeHtml(activeDeptFilter)}</code>.</td></tr>`;
    return;
  }

  resultsBody.innerHTML = filtered
    .map((r) => {
      const tagClass =
        r.status === 'OK' ? 'tag-ok' : r.status === 'NOT_FOUND' ? 'tag-miss' : 'tag-err';
      const tagLabel =
        r.status === 'OK'
          ? r.approvedBySupervisor
            ? 'APPROVED'
            : 'OK'
          : r.status === 'NOT_FOUND'
          ? 'NOT FOUND'
          : 'ERROR';
      const statusTitle =
        r.approvedBySupervisor && r.supervisorApproval
          ? `Approved by Supervisor: ${r.supervisorApproval}`
          : '';

      const titleClass = r.status === 'OK' ? getTitleColorClass(r.title) : '';
      const checkCells = CHECK_FIELDS.map((f) => renderCheckCell(r, f)).join('');
      const isRecheckingThis = isScanning && Number(currentScanId) === Number(r.id);
      const lssdMatches = r.status === 'OK' ? matchLssdDeputies(r.commander) : [];
      const lspdMatches = r.status === 'OK' ? matchLspdOfficers(r.commander) : [];
      const displayCommander =
        r.status === 'OK' ? cleanCommanderName(r.commander, lssdMatches, lspdMatches) : r.commander;
      const lssdBadge =
        lssdMatches.length > 0
          ? `<span class="ic-badge-lssd" title="${escapeHtml(
              lssdMatches.map((d) => `#${d.badge} ${d.rank} — ${d.name} (${d.station})`).join(' | ')
            )}">LSSD</span>`
          : '';
      const lspdBadge =
        lspdMatches.length > 0
          ? `<span class="ic-badge-lspd" title="${escapeHtml(
              lspdMatches.map((o) => `#${o.badge} ${o.rank} — ${o.name} (${o.station})`).join(' | ')
            )}">LSPD</span>`
          : '';

      return `
        <tr>
          <td><a class="id-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">#${escapeHtml(r.id)}</a></td>
          <td class="${titleClass}">${escapeHtml(r.title)}</td>
          <td class="cell-date">${escapeHtml(r.date)}</td>
          <td><div class="ic-cell">${lssdBadge}${lspdBadge}<span title="${escapeHtml(r.commander)}">${escapeHtml(displayCommander)}</span></div></td>
          ${checkCells}
          <td class="cell-status"><span class="tag ${tagClass}"${statusTitle ? ` title="${escapeHtml(statusTitle)}"` : ''}>${tagLabel}</span></td>
          <td class="cell-act">
            <button
              class="recheck-btn"
              data-id="${escapeHtml(r.id)}"
              title="Recheck #${escapeHtml(r.id)}"
              ${isScanning ? 'disabled' : ''}
            >${isRecheckingThis ? '…' : '↻'}</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(val) {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function mdEscape(val) {
  return String(val ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

let useSpaNav = localStorage.getItem('mdtUseSpaNav') !== '0';

function applyNavMode() {
  navModeBtn.textContent = useSpaNav ? 'NAV: SPA' : 'NAV: URL';
  navModeBtn.title = useSpaNav
    ? 'SPA mode: reuses one connection (click to switch to full URL reload)'
    : 'URL mode: reloads each MDT link (click to switch to SPA single connection)';
}
applyNavMode();

navModeBtn.addEventListener('click', () => {
  useSpaNav = !useSpaNav;
  localStorage.setItem('mdtUseSpaNav', useSpaNav ? '1' : '0');
  applyNavMode();
});

function startScan() {
  const parsed = buildIdsFromInputs();
  if (parsed && parsed.error) {
    errorBox.textContent = parsed.error;
    errorBox.classList.remove('hidden');
    return;
  }
  if (parsed.length === 0) {
    errorBox.textContent = 'Enter a FROM and TO incident ID (e.g. 1000 to 1020).';
    errorBox.classList.remove('hidden');
    return;
  }

  const savedRange =
    parsed.length === 1 ? `${parsed[0]}` : `${parsed[0]} - ${parsed[parsed.length - 1]}`;

  errorBox.classList.add('hidden');
  chrome.runtime.sendMessage({
    type: 'START_SCAN',
    ids: parsed,
    input: savedRange,
    timeoutSec: Number(timeoutInput.value) || 6,
    useSpaNav
  });
}

fromInput.addEventListener('input', updatePreview);
toInput.addEventListener('input', updatePreview);
fromInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !startBtn.disabled) startScan();
});
toInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !startBtn.disabled) startScan();
});

startBtn.addEventListener('click', startScan);

stopBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'STOP_SCAN' });
});

recheckFailedBtn.addEventListener('click', () => {
  const failed = getFailedIds();
  if (failed.length === 0) return;
  chrome.runtime.sendMessage({
    type: 'RECHECK_BATCH',
    ids: failed,
    timeoutSec: Number(timeoutInput.value) || 6,
    useSpaNav
  });
});

clearBtn.addEventListener('click', () => {
  if (latestResults.length > 0 && !confirm(`Clear all ${latestResults.length} saved scan results?`)) {
    return;
  }
  chrome.runtime.sendMessage({ type: 'CLEAR_RESULTS' });
});

issuesOnlyBtn.addEventListener('click', () => {
  issuesOnly = !issuesOnly;
  updateFilterCounts();
  renderTable();
});

searchInput.addEventListener('input', () => {
  renderTable();
});

resultsTable.querySelector('thead').addEventListener('click', (e) => {
  const th = e.target.closest('th.sortable');
  if (!th) return;
  const key = th.dataset.sort;
  if (sortKey !== key) {
    sortKey = key;
    sortDir = 'asc';
  } else if (sortDir === 'asc') {
    sortDir = 'desc';
  } else {
    sortKey = null;
    sortDir = null;
  }
  resultsTable.querySelectorAll('th.sortable').forEach((el) => {
    el.classList.remove('sort-asc', 'sort-desc');
    if (el.dataset.sort === sortKey && sortDir) {
      el.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
    }
  });
  renderTable();
});

copyDiscordBtn.addEventListener('click', async () => {
  const rowsData = getFilteredResults();
  const filterLabels = {
    ALL: 'All',
    LSPD: 'LSPD',
    LSPD_IC: 'LSPD IC',
    LSSD: 'LSSD',
    LSSD_IC: 'LSSD IC',
    SASPR: 'SASPR',
    OTHER: 'Other'
  };

  const scopeParts = [filterLabels[activeDeptFilter] || activeDeptFilter];
  if (issuesOnly) scopeParts.push('Issues Only');
  const q = searchInput.value.trim();
  if (q) scopeParts.push(`"${q}"`);
  const scopeLabel = scopeParts.join(' · ');

  let completeCount = 0;
  let issueCount = 0;
  let otherCount = 0;

  const entryLines = rowsData.map((r) => {
    if (r.status !== 'OK') {
      otherCount++;
      const statusLabel = r.status === 'NOT_FOUND' ? 'NOT FOUND' : r.status;
      return `\`#${r.id}\` | \`-\` | ❌ \`${statusLabel}\``;
    }
    const icName = cleanCommanderName(
      r.commander,
      matchLssdDeputies(r.commander),
      matchLspdOfficers(r.commander)
    );
    const issues = getRowIssues(r);
    if (issues.length === 0) {
      completeCount++;
      return `\`#${r.id}\` | \`${icName}\` | ✅`;
    }
    issueCount++;
    const issueStr = issues.map((i) => i.label).join(', ');
    return `\`#${r.id}\` | \`${icName}\` | ❌ \`${issueStr}\``;
  });

  const statParts = [`Total: ${rowsData.length}`, `OK: ${completeCount}`, `Issues: ${issueCount}`];
  if (otherCount > 0) statParts.push(`Other: ${otherCount}`);

  const header = `**iMe MDT Audit — ${scopeLabel}** (${statParts.join(' | ')})`;
  const text = [header, ...entryLines].join('\n');

  await navigator.clipboard.writeText(text);
  showToast(`Copied Discord (${scopeLabel}: ${rowsData.length})`);
});

let hideDateCol = localStorage.getItem('mdtHideDate') === '1';

function applyDateVisibility() {
  resultsTable.classList.toggle('hide-date', hideDateCol);
  toggleDateBtn.classList.toggle('active', !hideDateCol);
  toggleDateBtn.textContent = hideDateCol ? 'DATE: OFF' : 'DATE: ON';
}

toggleDateBtn.addEventListener('click', () => {
  hideDateCol = !hideDateCol;
  localStorage.setItem('mdtHideDate', hideDateCol ? '1' : '0');
  applyDateVisibility();
});

applyDateVisibility();

deptFiltersEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  activeDeptFilter = btn.dataset.dept || 'ALL';
  updateFilterCounts();
  renderTable();
});

resultsBody.addEventListener('click', (e) => {
  const btn = e.target.closest('.recheck-btn');
  if (!btn || btn.disabled) return;
  const id = Number(btn.dataset.id);
  if (!id) return;
  chrome.runtime.sendMessage({
    type: 'RECHECK_ID',
    id,
    timeoutSec: Number(timeoutInput.value) || 6,
    useSpaNav
  });
});

function icDeptExportValue(r) {
  if (r.status !== 'OK') return '-';
  const parts = [];
  const lssd = matchLssdDeputies(r.commander);
  const lspd = matchLspdOfficers(r.commander);
  if (lssd.length > 0) parts.push(`LSSD (${lssd.map((d) => `#${d.badge}`).join(', ')})`);
  if (lspd.length > 0) parts.push(`LSPD (${lspd.map((o) => `#${o.badge}`).join(', ')})`);
  return parts.length > 0 ? parts.join(' / ') : '-';
}

copyTsvBtn.addEventListener('click', async () => {
  const rowsData = getFilteredResults();
  const header = [
    'MDT ID',
    'MDT Title',
    'Date',
    'First Responder / IC',
    'IC Dept',
    ...CHECK_FIELDS.map((f) => f.label),
    'Status'
  ].join('\t');
  const rows = rowsData.map((r) =>
    [
      `#${r.id}`,
      r.title,
      r.date,
      cleanCommanderName(r.commander, matchLssdDeputies(r.commander), matchLspdOfficers(r.commander)),
      icDeptExportValue(r),
      ...CHECK_FIELDS.map((f) => checkStateOf(r, f.key)),
      r.status
    ]
      .map((v) => String(v ?? '').replace(/\t|\r?\n/g, ' '))
      .join('\t')
  );
  await navigator.clipboard.writeText([header, ...rows].join('\n'));
  showToast(`Copied TSV (${rowsData.length})`);
});

exportCsvBtn.addEventListener('click', () => {
  const rowsData = getFilteredResults();
  const header = [
    'MDT ID',
    'MDT Title',
    'Date',
    'First Responder / IC',
    'IC Dept',
    ...CHECK_FIELDS.map((f) => f.label),
    'Status',
    'URL'
  ].join(',');
  const rows = rowsData.map((r) =>
    [
      r.id,
      r.title,
      r.date,
      cleanCommanderName(r.commander, matchLssdDeputies(r.commander), matchLspdOfficers(r.commander)),
      icDeptExportValue(r),
      ...CHECK_FIELDS.map((f) => checkStateOf(r, f.key)),
      r.status,
      r.url
    ]
      .map(csvEscape)
      .join(',')
  );
  downloadFile('mdt-incidents.csv', [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
  showToast(`Exported CSV (${rowsData.length})`);
});

exportMdBtn.addEventListener('click', () => {
  const rowsData = getFilteredResults();
  const lines = [
    '# iMe MDT Audit',
    '',
    `| MDT ID | MDT Title | Date | First Responder / IC | IC Dept | ${CHECK_FIELDS.map((f) => f.label).join(' | ')} | Status |`,
    `| --- | --- | --- | --- | --- | ${CHECK_FIELDS.map(() => '---').join(' | ')} | --- |`,
    ...rowsData.map(
      (r) =>
        `| [#${r.id}](${r.url}) | ${mdEscape(r.title)} | ${mdEscape(r.date)} | ${mdEscape(cleanCommanderName(r.commander, matchLssdDeputies(r.commander), matchLspdOfficers(r.commander)))} | ${mdEscape(icDeptExportValue(r))} | ${CHECK_FIELDS.map((f) => mdEscape(checkStateOf(r, f.key))).join(' | ')} | ${mdEscape(r.status)} |`
    ),
    ''
  ];
  downloadFile('mdt-incidents.md', lines.join('\n'), 'text/markdown;charset=utf-8');
  showToast(`Exported MD (${rowsData.length})`);
});

exportJsonBtn.addEventListener('click', () => {
  const rangeLabel =
    fromInput.value && toInput.value
      ? `${fromInput.value} - ${toInput.value}`
      : fromInput.value || toInput.value || '';
  const payload = {
    updatedAt: new Date().toISOString(),
    range: rangeLabel,
    results: latestResults
  };
  downloadFile(
    'data.json',
    JSON.stringify(payload, null, 2) + '\n',
    'application/json;charset=utf-8'
  );
  showToast(`Exported data.json (${latestResults.length})`);
});

tutorialBtn.addEventListener('click', () => {
  tutorialModal.classList.remove('hidden');
});

closeTutorialBtn.addEventListener('click', () => {
  tutorialModal.classList.add('hidden');
});

tutorialModal.addEventListener('click', (e) => {
  if (e.target === tutorialModal) tutorialModal.classList.add('hidden');
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !tutorialModal.classList.contains('hidden')) {
    tutorialModal.classList.add('hidden');
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[STORAGE_KEY]) {
    renderState(changes[STORAGE_KEY].newValue);
  }
  if (changes[DEPUTIES_KEY]) {
    setDeputiesList(changes[DEPUTIES_KEY].newValue || []);
  }
  if (changes[OFFICERS_KEY]) {
    setOfficersList(changes[OFFICERS_KEY].newValue || []);
  }
});

loadRosters().then(() => {
  chrome.storage.local.get(STORAGE_KEY).then((data) => {
    if (data[STORAGE_KEY]) {
      renderState(data[STORAGE_KEY]);
    }
  });
});
