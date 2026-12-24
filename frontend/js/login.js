import { API_BASE_URL, checkBackendHealth } from './api.js';
import { login, redirectIfAuthenticated } from './auth.js';
import { isSupabaseConfigured } from './supabase.js';
import { showInlineAlert, clearInlineAlert } from './ui.js';

const statusEl = document.getElementById('status');
const form = document.getElementById('login-form');
const btn = document.getElementById('login-btn');

let isSubmitting = false;
let userInteracted = false;

const REASON_MESSAGES = {
    session_expired: { type: 'info', text: 'Your session expired. Please log in again.' },
    profile_missing: {
        type: 'error',
        text: 'Your account signed in, but no profile exists in the database. Make sure supabase/migrations/0001_init.sql has been executed.'
    },
    logged_out: { type: 'success', text: 'You have been logged out.' }
};

function setLoading(loading) {
    isSubmitting = loading;
    btn.disabled = loading;
    btn.setAttribute('aria-busy', loading ? 'true' : 'false');
    if (loading) {
        btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span><span>Signing in…</span>';
    } else {
        btn.textContent = 'Login';
    }
}

async function initLoginPage() {
    const reason = new URLSearchParams(window.location.search).get('reason');
    if (reason && REASON_MESSAGES[reason]) {
        const notice = REASON_MESSAGES[reason];
        showInlineAlert(statusEl, notice.type, notice.text);
        // Clean the query param so refreshing doesn't re-show stale alerts.
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, '', cleanUrl);
    }

    if (!isSupabaseConfigured()) {
        showInlineAlert(
            statusEl,
            'error',
            'Configuration required: set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in frontend/config.js before signing in.'
        );
        return;
    }

    const redirected = await redirectIfAuthenticated();
    if (redirected || userInteracted || isSubmitting) return;

    // Wake the backend up (free hosts sleep) without clobbering any login attempt or reason banner.
    if (!reason) {
        showInlineAlert(statusEl, 'info', 'Connecting to server… the first request can take up to a minute.');
    }
    const health = await checkBackendHealth();
    if (userInteracted || isSubmitting) return;

    if (health.ok) {
        if (!reason) {
            showInlineAlert(statusEl, 'success', 'Server is online.');
            setTimeout(() => {
                if (!userInteracted && !isSubmitting) clearInlineAlert(statusEl);
            }, 2000);
        }
        return;
    }
    if (health.status > 0) {
        showInlineAlert(statusEl, 'error', `Backend server responded with an error (HTTP ${health.status}).`);
    } else if (health.errorType === 'timeout') {
        showInlineAlert(statusEl, 'error', `Backend server at ${API_BASE_URL} is taking too long to respond (it may still be waking up).`);
    } else {
        showInlineAlert(statusEl, 'error', `Cannot reach the backend server at ${API_BASE_URL}. Ensure it is running and CORS allows this site.`);
    }
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    userInteracted = true;
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!email || !password) {
        showInlineAlert(statusEl, 'error', 'Please enter both your email and password.');
        return;
    }

    if (!isSupabaseConfigured()) {
        showInlineAlert(
            statusEl,
            'error',
            'Configuration required: set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in frontend/config.js before signing in.'
        );
        return;
    }

    setLoading(true);
    showInlineAlert(statusEl, 'info', 'Signing in…');

    const slowServerTimer = setTimeout(() => {
        if (isSubmitting) {
            showInlineAlert(
                statusEl,
                'info',
                'Waking up the backend server on Render… the first request can take 45–60 seconds. Please wait.'
            );
        }
    }, 6000);

    try {
        const result = await login(email, password, (stage) => {
            if (isSubmitting) {
                showInlineAlert(statusEl, 'info', stage);
            }
        });
        clearTimeout(slowServerTimer);
        if (!result.success) {
            showInlineAlert(statusEl, 'error', result.message || 'Sign in failed. Please try again.');
            setLoading(false);
        }
    } catch (err) {
        clearTimeout(slowServerTimer);
        console.error('Unexpected login error:', err);
        showInlineAlert(statusEl, 'error', 'An unexpected error occurred while signing in. Please try again.');
        setLoading(false);
    }
});

initLoginPage();
