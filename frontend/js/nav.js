import { api } from './api.js';

// Fills a container with login/register links, or the user's name and a logout button.
export async function renderAuthNav(container) {
    let user = null;
    try {
        ({ user } = await api('/api/auth/me'));
    } catch {
        // Not logged in. The 401 shown in the console is expected, not a bug.
    }

    container.replaceChildren();

    if (user) {
        const greeting = document.createElement('span');
        greeting.textContent = `Xin chào, ${user.displayName}`; // textContent: safe against XSS

        const logoutButton = document.createElement('button');
        logoutButton.type = 'button';
        logoutButton.textContent = 'Đăng xuất';
        logoutButton.addEventListener('click', async () => {
            await api('/api/auth/logout', { method: 'POST' });
            window.location.reload();
        });

        container.append(greeting, logoutButton);
    } else {
        container.innerHTML = '<a href="/login.html">Đăng nhập</a> <a href="/register.html">Đăng ký</a>';
    }
}