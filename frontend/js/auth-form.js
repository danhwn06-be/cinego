import { api, ApiError } from './api.js';
import { messageFor, NETWORK_ERROR_MESSAGE } from './messages.js';

const form = document.querySelector('[data-auth-form]');
const mode = form.dataset.authForm; // "login" or "register"
const errorBox = document.getElementById('form-error');
const submitButton = form.querySelector('button[type="submit"]');

form.addEventListener('submit', async (event) => {
    event.preventDefault(); // stop the browser's default full-page form submit
    errorBox.textContent = '';
    submitButton.disabled = true; // prevent double submits

    const payload = Object.fromEntries(new FormData(form)); // { email, password, ... }

    try {
        await api(`/api/auth/${mode}`, { method: 'POST', body: payload });
        window.location.href = '/';
    } catch (err) {
        // textContent (never innerHTML) so nothing in a message can inject HTML.
        errorBox.textContent = err instanceof ApiError ? messageFor(err) : NETWORK_ERROR_MESSAGE;
    } finally {
        submitButton.disabled = false;
    }
});