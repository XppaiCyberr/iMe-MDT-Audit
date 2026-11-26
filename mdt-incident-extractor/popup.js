document.getElementById('popoutBtn').addEventListener('click', async () => {
  const appUrl = chrome.runtime.getURL('app.html');
  const existing = await chrome.tabs.query({ url: appUrl });

  if (existing.length > 0) {
    const tab = existing[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } else {
    await chrome.tabs.create({ url: appUrl });
  }

  window.close();
});
