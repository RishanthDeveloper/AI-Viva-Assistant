import { supabase, isSupabaseConfigured } from './supabase.js';
import { goTo, updatePassword } from './auth.js';
import { showInlineAlert, clearInlineAlert } from './ui.js';

const form = document.getElementById('reset-form');
const statusEl = document.getElementById('status');
const btn = document.getElementById('submit-btn');

let recoveryReady = false;

function enableForm() {
    recoveryReady = true;
    btn.disabled = false;
    clearInlineAlert(statusEl);
}

if (!isSupabaseConfigured() || !supabase) {
    showInlineAlert(statusEl, 'error', 'Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in frontend/config.js.');
} else {
    supabase.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
            enableForm();
        }
    });

    (async function checkInitialSession() {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
            enableForm();
        } else {
            setTimeout(async () => {
                const { data: { session: retrySession } } = await supabase.auth.getSession();
                if (retrySession) {
                    enableForm();
                } else if (!recoveryReady) {
                    showInlineAlert(statusEl, 'error', 'Invalid or expired reset link. Please request a new password reset.');
                }
            }, 1200);
        }
    })();
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!recoveryReady) return;

    const password = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        showInlineAlert(statusEl, 'error', 'Password must be at least 8 characters and include a letter and a number.');
        return;
    }
    if (password !== confirmPassword) {
        showInlineAlert(statusEl, 'error', 'Passwords do not match.');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Updating…';
    const result = await updatePassword(password);
    if (result.success) {
        showInlineAlert(statusEl, 'success', result.message);
        setTimeout(() => goTo('login.html'), 1500);
    } else {
        showInlineAlert(statusEl, 'error', result.message);
        btn.disabled = false;
        btn.textContent = 'Update Password';
    }
});
