const button = document.getElementById('download');
const statusEl = document.getElementById('status');

function setStatus(text) {
  statusEl.textContent = text;
}

button.addEventListener('click', async () => {
  button.disabled = true;
  setStatus('Scanning page and preparing ZIP...');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found.');

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['downloader.js']
    });

    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__fiverrMediaZipDownloader.run()
    });

    const data = result?.result;
    if (!data) throw new Error('No response from page script.');
    if (!data.ok) throw new Error(data.error || 'Download failed.');

    setStatus(
      `Done. Downloaded ${data.downloaded} file(s).` +
      `\nAudio: ${data.audio || 0}` +
      `\nVideo: ${data.video || 0}` +
      `${data.failed ? `\nFailed: ${data.failed}` : ''}`
    );
  } catch (err) {
    setStatus(`Error: ${err.message}`);
  } finally {
    button.disabled = false;
  }
});
