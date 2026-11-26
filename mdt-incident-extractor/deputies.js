const ROSTERS = {
  LSSD: {
    storageKey: 'lssdDeputies',
    defaultFile: 'deputies.json',
    exportName: 'deputies.json',
    noun: 'deputies'
  },
  LSPD: {
    storageKey: 'lspdOfficers',
    defaultFile: 'officers.json',
    exportName: 'officers.json',
    noun: 'officers'
  }
};

const rosterTabs = document.getElementById('rosterTabs');
const deputyForm = document.getElementById('deputyForm');
const badgeInput = document.getElementById('badgeInput');
const nameInput = document.getElementById('nameInput');
const rankInput = document.getElementById('rankInput');
const stationInput = document.getElementById('stationInput');
const saveBtn = document.getElementById('saveBtn');
const cancelBtn = document.getElementById('cancelBtn');
const importBtn = document.getElementById('importBtn');
const importFile = document.getElementById('importFile');
const exportBtn = document.getElementById('exportBtn');
const resetBtn = document.getElementById('resetBtn');
const searchInput = document.getElementById('searchInput');
const errorBox = document.getElementById('errorBox');
const toast = document.getElementById('toast');
const countText = document.getElementById('countText');
const deputiesBody = document.getElementById('deputiesBody');

let activeRoster = 'LSSD';
let dataByRoster = { LSSD: [], LSPD: [] };
let editingOriginalBadge = null;
let toastTimer = null;

function currentList() {
  return dataByRoster[activeRoster] || [];
}

function showToast(msg) {
  toast.textContent = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.textContent = '';
  }, 2200);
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

async function loadDefaultRoster(key) {
  const res = await fetch(chrome.runtime.getURL(ROSTERS[key].defaultFile));
  const list = await res.json();
  return Array.isArray(list) ? list : [];
}

async function initRosters() {
  const stored = await chrome.storage.local.get([ROSTERS.LSSD.storageKey, ROSTERS.LSPD.storageKey]);

  for (const key of ['LSSD', 'LSPD']) {
    const cfg = ROSTERS[key];
    if (Array.isArray(stored[cfg.storageKey])) {
      dataByRoster[key] = stored[cfg.storageKey];
    } else {
      dataByRoster[key] = await loadDefaultRoster(key);
      await chrome.storage.local.set({ [cfg.storageKey]: dataByRoster[key] });
    }
  }

  updateTabs();
  renderTable();
}

async function persistActive() {
  const cfg = ROSTERS[activeRoster];
  await chrome.storage.local.set({ [cfg.storageKey]: dataByRoster[activeRoster] });
  updateTabs();
  renderTable();
}

function updateTabs() {
  rosterTabs.querySelectorAll('.filter-btn').forEach((btn) => {
    const key = btn.dataset.roster;
    btn.classList.toggle('active', key === activeRoster);
    btn.textContent = `${key} ${dataByRoster[key].length}`;
  });
}

function resetForm() {
  editingOriginalBadge = null;
  deputyForm.reset();
  saveBtn.textContent = 'Add';
  cancelBtn.classList.add('hidden');
  showError('');
}

function startEdit(badge) {
  const item = currentList().find((d) => String(d.badge) === String(badge));
  if (!item) return;
  editingOriginalBadge = String(item.badge);
  badgeInput.value = item.badge || '';
  nameInput.value = item.name || '';
  rankInput.value = item.rank || '';
  stationInput.value = item.station || '';
  saveBtn.textContent = 'Save';
  cancelBtn.classList.remove('hidden');
  showError('');
  nameInput.focus();
}

function getFiltered() {
  const list = currentList();
  const q = searchInput.value.trim().toLowerCase();
  if (!q) return list;
  return list.filter((d) => {
    const hay = `${d.badge} ${d.name} ${d.rank} ${d.station}`.toLowerCase();
    return hay.includes(q);
  });
}

function renderTable() {
  const all = currentList();
  const list = getFiltered();
  const noun = ROSTERS[activeRoster].noun;
  countText.textContent =
    list.length === all.length
      ? `${all.length} ${noun}`
      : `${list.length} / ${all.length} ${noun}`;

  if (list.length === 0) {
    deputiesBody.innerHTML = `<tr class="empty-row"><td colspan="5">No ${noun} found.</td></tr>`;
    return;
  }

  deputiesBody.innerHTML = list
    .map(
      (d) => `
      <tr>
        <td class="mono">#${escapeHtml(d.badge)}</td>
        <td>${escapeHtml(d.name)}</td>
        <td class="muted">${escapeHtml(d.rank || '-')}</td>
        <td class="muted">${escapeHtml(d.station || '-')}</td>
        <td class="cell-dep-act">
          <button class="row-btn" data-action="edit" data-badge="${escapeHtml(d.badge)}" type="button">Edit</button>
          <button class="row-btn row-btn-del" data-action="delete" data-badge="${escapeHtml(d.badge)}" type="button">Del</button>
        </td>
      </tr>
    `
    )
    .join('');
}

rosterTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  const next = btn.dataset.roster;
  if (!next || next === activeRoster) return;
  activeRoster = next;
  resetForm();
  updateTabs();
  renderTable();
});

deputyForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const badge = badgeInput.value.trim().replace(/^#/, '');
  const name = nameInput.value.trim();
  const rank = rankInput.value.trim();
  const station = stationInput.value.trim();

  if (!badge || !name) {
    showError('Badge and Name are required.');
    return;
  }

  const list = currentList();
  const dupIdx = list.findIndex(
    (d) => String(d.badge) === badge && String(d.badge) !== editingOriginalBadge
  );
  if (dupIdx !== -1) {
    showError(`Badge #${badge} already exists (${list[dupIdx].name}).`);
    return;
  }

  const entry = { badge, name, rank, station };

  if (editingOriginalBadge !== null) {
    const idx = list.findIndex((d) => String(d.badge) === editingOriginalBadge);
    if (idx !== -1) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }
    showToast(`Updated #${badge}`);
  } else {
    list.unshift(entry);
    showToast(`Added #${badge}`);
  }

  resetForm();
  await persistActive();
});

cancelBtn.addEventListener('click', resetForm);
searchInput.addEventListener('input', renderTable);

deputiesBody.addEventListener('click', async (e) => {
  const btn = e.target.closest('.row-btn');
  if (!btn) return;
  const action = btn.dataset.action;
  const badge = btn.dataset.badge;

  if (action === 'edit') {
    startEdit(badge);
    return;
  }

  if (action === 'delete') {
    const list = currentList();
    const target = list.find((d) => String(d.badge) === String(badge));
    if (!target) return;
    if (!confirm(`Delete #${target.badge} ${target.name} from ${activeRoster}?`)) return;
    dataByRoster[activeRoster] = list.filter((d) => String(d.badge) !== String(badge));
    if (editingOriginalBadge === String(badge)) resetForm();
    await persistActive();
    showToast(`Deleted #${badge}`);
  }
});

exportBtn.addEventListener('click', () => {
  const list = currentList();
  const blob = new Blob([JSON.stringify(list, null, 2)], {
    type: 'application/json;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ROSTERS[activeRoster].exportName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Exported ${list.length}`);
});

importBtn.addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files && importFile.files[0];
  importFile.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      showError('JSON must be an array of roster objects.');
      return;
    }
    const cleaned = parsed
      .filter((d) => d && d.badge && d.name)
      .map((d) => ({
        badge: String(d.badge).trim().replace(/^#/, ''),
        name: String(d.name).trim(),
        rank: String(d.rank || '').trim(),
        station: String(d.station || '').trim()
      }));

    if (cleaned.length === 0) {
      showError('No valid records found in JSON.');
      return;
    }

    dataByRoster[activeRoster] = cleaned;
    resetForm();
    await persistActive();
    showToast(`Imported ${cleaned.length} into ${activeRoster}`);
  } catch (err) {
    showError(`Invalid JSON: ${err.message}`);
  }
});

resetBtn.addEventListener('click', async () => {
  const cfg = ROSTERS[activeRoster];
  if (!confirm(`Reset ${activeRoster} roster back to default ${cfg.defaultFile}?`)) return;
  dataByRoster[activeRoster] = await loadDefaultRoster(activeRoster);
  resetForm();
  await persistActive();
  showToast(`Reset ${activeRoster} (${dataByRoster[activeRoster].length})`);
});

initRosters();
