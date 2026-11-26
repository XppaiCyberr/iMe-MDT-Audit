const CHECK_FIELDS = [
  { key: 'penalCode', short: 'MPC', label: 'Main Penal Code' },
  { key: 'location', short: 'LOC', label: 'Location Occured' },
  { key: 'reasonableSuspicion', short: 'RS', label: 'Reasonable Suspicion' },
  { key: 'probableCause', short: 'PC', label: 'Probable Cause' },
  { key: 'narrative', short: 'NAR', label: 'Narrative' },
  { key: 'processedSuspect', short: 'SUS', label: 'Processed Suspect' }
];

const searchInput = document.getElementById('searchInput');
const updatedBadge = document.getElementById('updatedBadge');
const loadJsonBtn = document.getElementById('loadJsonBtn');
const jsonFileInput = document.getElementById('jsonFileInput');
const copyDiscordBtn = document.getElementById('copyDiscordBtn');
const copyTsvBtn = document.getElementById('copyTsvBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const exportMdBtn = document.getElementById('exportMdBtn');
const deptFiltersEl = document.getElementById('deptFilters');
const issuesOnlyBtn = document.getElementById('issuesOnlyBtn');
const toggleDateBtn = document.getElementById('toggleDateBtn');
const summaryStats = document.getElementById('summaryStats');
const errorBox = document.getElementById('errorBox');
const toast = document.getElementById('toast');
const rowCount = document.getElementById('rowCount');
const resultsTable = document.getElementById('resultsTable');
const resultsBody = document.getElementById('resultsBody');
const tutorialBtn = document.getElementById('tutorialBtn');
const tutorialModal = document.getElementById('tutorialModal');
const closeTutorialBtn = document.getElementById('closeTutorialBtn');

let latestResults = [];
let activeDeptFilter = 'ALL';
let issuesOnly = false;
let sortKey = null;
let sortDir = null;
let toastTimer = null;
let lssdDeputies = [];
let lssdByBadge = new Map();
let lspdOfficers = [];
let lspdByBadge = new Map();

function showToast(msg) {
  toast.textContent = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.textContent = '';
  }, 2000);
}

function showError(msg) {
  if (!msg) {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  } else {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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

  const numMatches = String(commanderText).match(/\b\d{3,5}\b/g) || [];
  for (const num of numMatches) {
    const person = byBadge.get(num);
    if (person && !seenBadges.has(person.badge)) {
      seenBadges.add(person.badge);
      matched.push(person);
    }
  }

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

function matchLssdDeputies(text) {
  return matchRoster(text, lssdDeputies, lssdByBadge);
}

function matchLspdOfficers(text) {
  return matchRoster(text, lspdOfficers, lspdByBadge);
}

function cleanCommanderName(raw, lssdMatches = [], lspdMatches = []) {
  if (!raw || raw === '-') return '-';

  const cleanedParts = String(raw)
    .split(/\s*[,/&]\s*/)
    .map((part) => {
      let s = part.trim();
      s = s.replace(/^[\[(]\s*#?[A-Za-z0-9\-]+\s*[\])]\s*/g, '');
      s = s.replace(/^#?\d+[A-Za-z0-9]*-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\s*[-:|]?\s*/i, '');
      s = s.replace(/^#?\d{2,6}\s*[-:|.]?\s*/, '');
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

function detectDepartments(title) {
  const s = String(title || '');
  return [
    { dept: 'LSPD', idx: s.search(/LSPD/i) },
    { dept: 'LSSD', idx: s.search(/LSSD/i) },
    { dept: 'SASPR', idx: s.search(/SASPR?/i) }
  ]
    .filter((m) => m.idx !== -1)
    .sort((a, b) => a.idx - b.idx)
    .map((m) => m.dept);
}

function getTitleColorClass(title) {
  const depts = detectDepartments(title);
  if (depts.length === 0) return '';
  const chosen =
    activeDeptFilter !== 'ALL' &&
    activeDeptFilter !== 'OTHER' &&
    activeDeptFilter !== 'LSSD_IC' &&
    activeDeptFilter !== 'LSPD_IC' &&
    depts.includes(activeDeptFilter)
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

function checkStateOf(result, key) {
  if (!result || !result.checks || !result.checks[key]) return '-';
  return result.checks[key].state || '-';
}

function icDeptExportValue(r) {
  if (r.status !== 'OK') return '-';
  const parts = [];
  const lssd = matchLssdDeputies(r.commander);
  const lspd = matchLspdOfficers(r.commander);
  if (lssd.length > 0) parts.push(`LSSD (${lssd.map((d) => `#${d.badge}`).join(', ')})`);
  if (lspd.length > 0) parts.push(`LSPD (${lspd.map((o) => `#${o.badge}`).join(', ')})`);
  return parts.length > 0 ? parts.join(' / ') : '-';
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
      if (getRowIssues(r).length > 0) issuesCount++;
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

  if (latestResults.length > 0) {
    const parts = [`Complete: ${completeCount}`, `Issues: ${issuesCount}`];
    if (station61 || station62) parts.push(`61: ${station61} / 62: ${station62}`);
    summaryStats.textContent = parts.join(' · ');
  } else {
    summaryStats.textContent = '';
  }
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

function renderTable() {
  const filtered = getFilteredResults();
  const hasAny = latestResults.length > 0;
  const hasFiltered = filtered.length > 0;

  copyDiscordBtn.disabled = !hasFiltered;
  copyTsvBtn.disabled = !hasFiltered;
  exportCsvBtn.disabled = !hasFiltered;
  exportMdBtn.disabled = !hasFiltered;

  rowCount.textContent = `${filtered.length} / ${latestResults.length} shown`;

  if (!hasAny) {
    resultsBody.innerHTML =
      '<tr class="empty-row"><td colspan="11">No data loaded. Place <code>data.json</code> alongside <code>index.html</code> or click <strong>Load JSON</strong>.</td></tr>';
    return;
  }

  if (!hasFiltered) {
    resultsBody.innerHTML = `<tr class="empty-row"><td colspan="11">No incidents matching current filter.</td></tr>`;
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

      const checkCells = CHECK_FIELDS.map((f) => renderCheckCell(r, f)).join('');
      const url = r.url || `https://mdt.imeroleplay.com/incident/${r.id}`;

      return `
        <tr>
          <td><a class="id-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">#${escapeHtml(r.id)}</a></td>
          <td class="${titleClass}">${escapeHtml(r.title)}</td>
          <td class="cell-date">${escapeHtml(r.date)}</td>
          <td><div class="ic-cell">${lssdBadge}${lspdBadge}<span title="${escapeHtml(r.commander)}">${escapeHtml(displayCommander)}</span></div></td>
          ${checkCells}
          <td class="cell-status"><span class="tag ${tagClass}"${statusTitle ? ` title="${escapeHtml(statusTitle)}"` : ''}>${tagLabel}</span></td>
        </tr>
      `;
    })
    .join('');
}

function applyDataset(payload) {
  if (Array.isArray(payload)) {
    latestResults = payload;
    updatedBadge.textContent = `${payload.length} records`;
  } else if (payload && Array.isArray(payload.results)) {
    latestResults = payload.results;
    const parts = [];
    if (payload.range) parts.push(`#${payload.range}`);
    if (payload.updatedAt) {
      const dt = new Date(payload.updatedAt);
      if (!isNaN(dt.getTime())) parts.push(`Updated ${dt.toLocaleString()}`);
    }
    updatedBadge.textContent = parts.join(' · ');
  } else {
    showError('Invalid data.json format.');
    return;
  }
  showError('');
  updateFilterCounts();
  renderTable();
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

let hideDateCol = localStorage.getItem('mdtViewerHideDate') === '1';
function applyDateVisibility() {
  resultsTable.classList.toggle('hide-date', hideDateCol);
  toggleDateBtn.classList.toggle('active', !hideDateCol);
  toggleDateBtn.textContent = hideDateCol ? 'DATE: OFF' : 'DATE: ON';
}
applyDateVisibility();

toggleDateBtn.addEventListener('click', () => {
  hideDateCol = !hideDateCol;
  localStorage.setItem('mdtViewerHideDate', hideDateCol ? '1' : '0');
  applyDateVisibility();
});

deptFiltersEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  activeDeptFilter = btn.dataset.dept || 'ALL';
  updateFilterCounts();
  renderTable();
});

issuesOnlyBtn.addEventListener('click', () => {
  issuesOnly = !issuesOnly;
  updateFilterCounts();
  renderTable();
});

searchInput.addEventListener('input', renderTable);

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

loadJsonBtn.addEventListener('click', () => jsonFileInput.click());

jsonFileInput.addEventListener('change', async () => {
  const file = jsonFileInput.files && jsonFileInput.files[0];
  jsonFileInput.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    applyDataset(parsed);
    showToast(`Loaded ${file.name}`);
  } catch (err) {
    showError(`Failed to parse JSON: ${err.message}`);
  }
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
  await navigator.clipboard.writeText([header, ...entryLines].join('\n'));
  showToast(`Copied Discord (${scopeLabel}: ${rowsData.length})`);
});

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
      r.url || `https://mdt.imeroleplay.com/incident/${r.id}`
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
        `| [#${r.id}](${r.url || `https://mdt.imeroleplay.com/incident/${r.id}`}) | ${mdEscape(r.title)} | ${mdEscape(r.date)} | ${mdEscape(cleanCommanderName(r.commander, matchLssdDeputies(r.commander), matchLspdOfficers(r.commander)))} | ${mdEscape(icDeptExportValue(r))} | ${CHECK_FIELDS.map((f) => mdEscape(checkStateOf(r, f.key))).join(' | ')} | ${mdEscape(r.status)} |`
    ),
    ''
  ];
  downloadFile('mdt-incidents.md', lines.join('\n'), 'text/markdown;charset=utf-8');
  showToast(`Exported MD (${rowsData.length})`);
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

async function init() {
  const [depRes, offRes, dataRes] = await Promise.all([
    fetch('./deputies.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch('./officers.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch('./data.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
  ]);

  if (Array.isArray(depRes)) {
    lssdDeputies = depRes;
    lssdByBadge = new Map(depRes.map((d) => [String(d.badge), d]));
  }
  if (Array.isArray(offRes)) {
    lspdOfficers = offRes;
    lspdByBadge = new Map(offRes.map((o) => [String(o.badge), o]));
  }

  if (dataRes) {
    applyDataset(dataRes);
  } else {
    updateFilterCounts();
    renderTable();
  }
}

init();
