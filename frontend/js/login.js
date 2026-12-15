import { API_BASE_URL, checkBackendHealth } from './api.js';
import { login, redirectIfAuthenticated } from './auth.js';
import { showInlineAlert, clearInlineAlert } from './ui.js';

const statusEl = document.getElementById('status');
const form = document.getElementById('login-form');
const btn = document.getElementById('login-btn');

redirectIfAuthenticated();

// Wake the backend up (free hosts sleep) and tell the user what's happening.
(async function warmUp() {
    showInlineAlert(statusEl, 'info', 'Connecting to server… the first request can take up to a minute.');
    const health = await checkBackendHealth();
    if (health.ok) {
        showInlineAlert(statusEl, 'success', 'Server is online.');
        setTimeout(() => clearInlineAlert(statusEl), 2000);
        return;
    }
    if (health.status > 0) {
        showInlineAlert(statusEl, 'error', `Server responded with an error (HTTP ${health.status}).`);
    } else {
        showInlineAlert(statusEl, 'error', `Cannot reach the server at ${API_BASE_URL}.`);
    }
})();

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!email || !password) {
        showInlineAlert(statusEl, 'error', 'Please enter both your email and password.');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Logging in…';
    showInlineAlert(statusEl, 'info', 'Signing in…');

    const result = await login(email, password);
    if (!result.success) {
        showInlineAlert(statusEl, 'error', result.message);
        btn.disabled = false;
        btn.textContent = 'Login';
    }
});
