import { renderAuthNav } from "./nav.js";
renderAuthNav(document.getElementById('auth-nav'));

const statusEl = document.getElementById('status');

try {
    const res = await fetch('/api/health');
    const data = await res.json();
    statusEl.textContent = `Server: ${data.server} | Database: ${data.db}`;
} catch {
    statusEl.textContent = 'Không kết nối được tới server.';
}