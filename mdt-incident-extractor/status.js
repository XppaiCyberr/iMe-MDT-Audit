const STORAGE_KEY = 'mdtExtractorState';
const CHECK_KEYS = [
  'penalCode',
  'location',
  'reasonableSuspicion',
  'probableCause',
  'narrative',
  'processedSuspect'
];

const coverageSummary = document.getElementById('coverageSummary');
const rangesPanel = document.getElementById('rangesPanel');
const idGrid = document.getElementById('idGrid');
const listTitle = document.getElementById('listTitle');
const statusFilters = document.getElementById('statusFilters');
const jumpInput = document.getElementById('jumpInput');
const liveStatus = document.getElementById('liveStatus');
const stopBtn = document.getElementById('stopBtn');
const progressFill = document.getElementById('progressFill');

let lastState = {};
let activeFilter = 'ALL';
let isRunning = false;
let currentTimeoutSec = 6;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getIssueCount(r) {
  if (!r || r.status !== 'OK' || !r.checks || r.approvedBySupervisor) return 0;
  let c = 0;
  for (const k of CHECK_KEYS) {
    const st = r.checks[k] ? r.checks[k].state : 'MISSING';
    if (st !== 'OK') c++;
  }
  return c;
}

function toRanges(sortedNums) {
  if (sortedNums.length === 0) return [];
  const ranges = [];
  let start = sortedNums[0];
  let end = sortedNums[0];
  for (let i = 1; i < sortedNums.length; i++) {
    if (sortedNums[i] === end + 1) {
      end = sortedNums[i];
    } else {
      ranges.push({ start, end, count: end - start + 1 });
      start = sortedNums[i];
      end = sortedNums[i];
    }
  }
  ranges.push({ start, end, count: end - start + 1 });
  return ranges;
}

function formatRange(r) {
  return r.start === r.end ? `#${r.start}` : `#${r.start} – #${r.end} (${r.count})`;
}

function triggerScanIds(ids, label) {
  if (isRunning || !ids.length) return;
  const useSpaNav = localStorage.getItem('mdtUseSpaNav') !== '0';
  chrome.runtime.sendMessage({
    type: 'START_SCAN',
    ids,
    input: label,
    timeoutSec: currentTimeoutSec,
    useSpaNav
  });
}

function render(state) {
  lastState = state || {};
  isRunning = Boolean(lastState.running);
  currentTimeoutSec = Number(lastState.timeoutSec) || 6;

  stopBtn.disabled = !isRunning;
  liveStatus.textContent = lastState.statusMessage || 'Idle';
  const total = lastState.total || 0;
  const completed = lastState.completed || 0;
  progressFill.style.width = total > 0 ? `${Math.round((completed / total) * 100)}%` : '0%';

  const results = Array.isArray(lastState.results) ? lastState.results : [];
  const byId = new Map();
  for (const r of results) {
    const id = Number(r.id);
    if (id > 0) byId.set(id, r);
  }

  const savedIds = Array.from(byId.keys()).sort((a, b) => a - b);

  if (savedIds.length === 0) {
    coverageSummary.innerHTML = `
      <div class="cov-top">
        <div>
          <div class="cov-title">No MDTs Scanned Yet</div>
          <div class="muted">Go back to Audit, enter a FROM–TO range, and click Scan.</div>
        </div>
      </div>
    `;
    rangesPanel.classList.add('hidden');
    idGrid.innerHTML = '<div class="muted" style="padding:20px;text-align:center;grid-column:1/-1;">No incident IDs recorded yet.</div>';
    listTitle.textContent = 'INCIDENT IDs (0)';
    updateFilterButtons({ ALL: 0, COMPLETE: 0, ISSUES: 0, FAILED: 0, GAPS: 0 });
    return;
  }

  rangesPanel.classList.remove('hidden');

  const minId = savedIds[0];
  const maxId = savedIds[savedIds.length - 1];
  const spanSize = maxId - minId + 1;
  const includeGaps = spanSize <= 5000;

  const entries = [];
  const gapIds = [];
  const counts = { ALL: 0, COMPLETE: 0, ISSUES: 0, FAILED: 0, GAPS: 0 };

  if (includeGaps) {
    for (let id = minId; id <= maxId; id++) {
      const r = byId.get(id);
      if (!r) {
        gapIds.push(id);
        counts.GAPS++;
        entries.push({ id, kind: 'GAPS', label: 'GAP', r: null });
      } else if (r.status !== 'OK') {
        counts.FAILED++;
        entries.push({ id, kind: 'FAILED', label: r.status === 'NOT_FOUND' ? 'NOT FOUND' : 'ERROR', r });
      } else {
        const iss = getIssueCount(r);
        if (iss > 0) {
          counts.ISSUES++;
          entries.push({ id, kind: 'ISSUES', label: `${iss} ISS`, r, iss });
        } else {
          counts.COMPLETE++;
          entries.push({ id, kind: 'COMPLETE', label: r.approvedBySupervisor ? 'APPR' : 'OK', r });
        }
      }
    }
  } else {
    for (const id of savedIds) {
      const r = byId.get(id);
      if (r.status !== 'OK') {
        counts.FAILED++;
        entries.push({ id, kind: 'FAILED', label: r.status === 'NOT_FOUND' ? 'NOT FOUND' : 'ERROR', r });
      } else {
        const iss = getIssueCount(r);
        if (iss > 0) {
          counts.ISSUES++;
          entries.push({ id, kind: 'ISSUES', label: `${iss} ISS`, r, iss });
        } else {
          counts.COMPLETE++;
          entries.push({ id, kind: 'COMPLETE', label: r.approvedBySupervisor ? 'APPR' : 'OK', r });
        }
      }
    }
  }

  // Newest ID first
  entries.reverse();
  counts.ALL = entries.length;
  updateFilterButtons(counts);

  // Segmented coverage bar
  const denom = Math.max(1, counts.ALL);
  const pctComplete = (counts.COMPLETE / denom) * 100;
  const pctIssues = (counts.ISSUES / denom) * 100;
  const pctFailed = (counts.FAILED / denom) * 100;
  const pctScanned = Math.round(((counts.COMPLETE + counts.ISSUES + counts.FAILED) / denom) * 100);

  coverageSummary.innerHTML = `
    <div class="cov-top">
      <div>
        <div class="cov-title">Range <code>#${minId}</code> &rarr; <code>#${maxId}</code></div>
        <div class="cov-sub">
          <span><strong>${savedIds.length}</strong> scanned (${pctScanned}% of span)</span>
          <span class="dot">&middot;</span>
          <span class="kpi-ok"><strong>${counts.COMPLETE}</strong> Complete</span>
          <span class="dot">&middot;</span>
          <span class="kpi-issue"><strong>${counts.ISSUES}</strong> Issues</span>
          <span class="dot">&middot;</span>
          <span class="kpi-fail"><strong>${counts.FAILED}</strong> Failed</span>
          <span class="dot">&middot;</span>
          <span class="muted"><strong>${counts.GAPS}</strong> Gaps</span>
        </div>
      </div>
    </div>
    <div class="seg-bar" title="Complete: ${counts.COMPLETE} | Issues: ${counts.ISSUES} | Failed: ${counts.FAILED} | Gaps: ${counts.GAPS}">
      <div class="seg-ok" style="width:${pctComplete}%"></div>
      <div class="seg-issue" style="width:${pctIssues}%"></div>
      <div class="seg-fail" style="width:${pctFailed}%"></div>
    </div>
  `;

  // Covered & Gap ranges
  const coveredRanges = toRanges(savedIds);
  const gapRanges = toRanges(gapIds);

  const coveredHtml = coveredRanges
    .map((r) => `<span class="range-chip">${escapeHtml(formatRange(r))}</span>`)
    .join('');

  const gapsHtml =
    gapRanges.length === 0
      ? '<span class="kpi-ok mono">No gaps — 100% contiguous</span>'
      : gapRanges
          .map(
            (g) =>
              `<button class="range-chip range-chip-gap" data-start="${g.start}" data-end="${g.end}" title="Scan missing range #${g.start} to #${g.end}" ${
                isRunning || g.count > 500 ? 'disabled' : ''
              }>Scan ${escapeHtml(formatRange(g))}</button>`
          )
          .join('');

  rangesPanel.innerHTML = `
    <div class="range-row">
      <span class="range-label">Have Data</span>
      <div class="chip-list">${coveredHtml}</div>
    </div>
    <div class="range-row">
      <span class="range-label">Missing</span>
      <div class="chip-list">${gapsHtml}</div>
    </div>
  `;

  // Filter & search full-ID cards
  const q = jumpInput.value.trim().toLowerCase().replace(/^#/, '');
  const visible = entries.filter((e) => {
    if (activeFilter !== 'ALL' && e.kind !== activeFilter) return false;
    if (!q) return true;
    const hay = `${e.id} ${e.r ? `${e.r.title || ''} ${e.r.commander || ''}` : 'gap'}`.toLowerCase();
    return hay.includes(q);
  });

  listTitle.textContent = `INCIDENT IDs (${visible.length} shown)`;

  if (visible.length === 0) {
    idGrid.innerHTML =
      '<div class="muted" style="padding:20px;text-align:center;grid-column:1/-1;">No matching incident IDs.</div>';
    return;
  }

  idGrid.innerHTML = visible
    .map((e) => {
      if (e.kind === 'GAPS') {
        return `<button class="id-card card-gap" data-scan-id="${e.id}" title="#${e.id} — Not scanned yet. Click to scan." ${
          isRunning ? 'disabled' : ''
        }><span class="id-card-num">#${e.id}</span><span class="id-card-tag">GAP</span></button>`;
      }

      if (e.kind === 'FAILED') {
        return `<button class="id-card card-fail" data-scan-id="${e.id}" title="#${e.id} — ${escapeHtml(
          e.r.status
        )}. Click to retry." ${isRunning ? 'disabled' : ''}><span class="id-card-num">#${
          e.id
        }</span><span class="id-card-tag">${escapeHtml(e.label)}</span></button>`;
      }

      const cls = e.kind === 'COMPLETE' ? 'card-ok' : 'card-issue';
      const url = e.r.url || `https://mdt.imeroleplay.com/incident/${e.id}`;
      const tip = `#${e.id} · ${e.r.commander || '-'} · ${e.r.title || ''}`;
      return `<a class="id-card ${cls}" href="${escapeHtml(url)}" target="_blank" rel="noopener" title="${escapeHtml(
        tip
      )}"><span class="id-card-num">#${e.id}</span><span class="id-card-tag">${escapeHtml(
        e.label
      )}</span></a>`;
    })
    .join('');
}

function updateFilterButtons(counts) {
  const labels = {
    ALL: 'ALL',
    COMPLETE: 'COMPLETE',
    ISSUES: 'ISSUES',
    FAILED: 'FAILED',
    GAPS: 'GAPS'
  };
  statusFilters.querySelectorAll('.filter-btn').forEach((btn) => {
    const key = btn.dataset.filter;
    btn.classList.toggle('active', key === activeFilter);
    btn.textContent = counts[key] > 0 ? `${labels[key]} ${counts[key]}` : labels[key];
  });
}

statusFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  activeFilter = btn.dataset.filter || 'ALL';
  render(lastState);
});

jumpInput.addEventListener('input', () => render(lastState));

rangesPanel.addEventListener('click', (e) => {
  const btn = e.target.closest('.range-chip-gap');
  if (!btn || btn.disabled) return;
  const start = Number(btn.dataset.start);
  const end = Number(btn.dataset.end);
  if (!start || !end || end < start || end - start + 1 > 500) return;
  const ids = [];
  for (let n = start; n <= end; n++) ids.push(n);
  triggerScanIds(ids, start === end ? `${start}` : `${start} - ${end}`);
});

idGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-scan-id]');
  if (!btn || btn.disabled) return;
  const id = Number(btn.dataset.scanId);
  if (!id) return;
  triggerScanIds([id], `${id}`);
});

stopBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'STOP_SCAN' });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) {
    render(changes[STORAGE_KEY].newValue);
  }
});

chrome.storage.local.get(STORAGE_KEY).then((data) => {
  render(data[STORAGE_KEY] || {});
});
