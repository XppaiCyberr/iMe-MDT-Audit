const rosterTabs = document.getElementById('rosterTabs');
const searchInput = document.getElementById('searchInput');
const countText = document.getElementById('countText');
const rosterBody = document.getElementById('rosterBody');

let activeRoster = 'LSSD';
let dataByRoster = { LSSD: [], LSPD: [] };

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function updateTabs() {
  rosterTabs.querySelectorAll('.filter-btn').forEach((btn) => {
    const key = btn.dataset.roster;
    btn.classList.toggle('active', key === activeRoster);
    btn.textContent = `${key} ${dataByRoster[key].length}`;
  });
}

function renderTable() {
  const all = dataByRoster[activeRoster] || [];
  const q = searchInput.value.trim().toLowerCase();
  const list = q
    ? all.filter((d) => `${d.badge} ${d.name} ${d.rank} ${d.station}`.toLowerCase().includes(q))
    : all;

  const noun = activeRoster === 'LSSD' ? 'deputies' : 'officers';
  countText.textContent =
    list.length === all.length ? `${all.length} ${noun}` : `${list.length} / ${all.length} ${noun}`;

  if (list.length === 0) {
    rosterBody.innerHTML = `<tr class="empty-row"><td colspan="4">No ${noun} found.</td></tr>`;
    return;
  }

  rosterBody.innerHTML = list
    .map(
      (d) => `
      <tr>
        <td class="mono">#${escapeHtml(d.badge)}</td>
        <td>${escapeHtml(d.name)}</td>
        <td class="muted">${escapeHtml(d.rank || '-')}</td>
        <td class="muted">${escapeHtml(d.station || '-')}</td>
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
  updateTabs();
  renderTable();
});

searchInput.addEventListener('input', renderTable);

async function init() {
  const [depRes, offRes] = await Promise.all([
    fetch('./deputies.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch('./officers.json').then((r) => (r.ok ? r.json() : [])).catch(() => [])
  ]);
  dataByRoster.LSSD = Array.isArray(depRes) ? depRes : [];
  dataByRoster.LSPD = Array.isArray(offRes) ? offRes : [];
  updateTabs();
  renderTable();
}

init();
