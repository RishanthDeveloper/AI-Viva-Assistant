import { sendPasswordReset } from './auth.js';
import { showInlineAlert } from './ui.js';

const form = document.getElementById('forgot-form');
const statusEl = document.getElementById('status');
const btn = document.getElementById('submit-btn');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showInlineAlert(statusEl, 'error', 'Please enter a valid email address.');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Sending…';
    const result = await sendPasswordReset(email);
    showInlineAlert(statusEl, 'success', result.message);
    btn.disabled = false;
    btn.textContent = 'Send Reset Link';
});
