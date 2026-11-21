const statusEl = document.getElementById('status');

try {
    const res = await fetch('/api/health');
    const data = await res.json();
    statusEl.textContent = `Server: ${data.server} | Database: ${data.db}`;
} catch {
    statusEl.textContent = 'Unable to connect to the server';
}