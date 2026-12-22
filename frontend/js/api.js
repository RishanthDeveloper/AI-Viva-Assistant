import {
    API_BASE_URL,
    supabase,
    getStoredToken,
    saveStoredToken,
    clearStoredToken
} from './supabase.js';

export { API_BASE_URL };

// Free hosts sleep when idle; the first request can take ~60s to wake the server.
const API_TIMEOUT_MS = 90000;
const HEALTH_TIMEOUT_MS = 65000;

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function loginUrl(reason = '') {
    const url = new URL('../login.html', import.meta.url);
    if (reason) {
        url.searchParams.set('reason', reason);
    }
    return url.href;
}

function isOnLoginPage() {
    return /\/login\.html$/i.test(window.location.pathname);
}

async function resolveAccessToken() {
    if (supabase) {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.access_token) {
                saveStoredToken(session.access_token);
                return session.access_token;
            }
        } catch (err) {
            console.warn('Could not read Supabase session:', err);
        }
    }
    return getStoredToken();
}

export async function apiRequest(endpoint, method = 'GET', body = null, options = {}) {
    const { redirectOn401 = true } = options;
    const token = await resolveAccessToken();

    const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method,
            headers,
            body: body !== null ? JSON.stringify(body) : undefined,
            signal: controller.signal
        });

        let data = null;
        try {
            data = await response.json();
        } catch (_) {
            /* non-JSON body */
        }

        if (response.status === 401) {
            clearStoredToken();
            if (supabase) {
                await supabase.auth.signOut().catch(() => {});
            }
            if (redirectOn401 && !isOnLoginPage()) {
                window.location.href = loginUrl('session_expired');
            }
            return {
                success: false,
                status: 401,
                errorType: 'unauthorized',
                message: data?.message || 'Session expired. Please log in again.',
                data: null
            };
        }

        if (response.status === 403) {
            return {
                success: false,
                status: 403,
                errorType: 'forbidden',
                message: data?.message || 'Access denied.',
                data: null
            };
        }

        if (!data) {
            return {
                success: false,
                status: response.status,
                errorType: 'http',
                message: `Server error (HTTP ${response.status}).`,
                data: null
            };
        }

        if (typeof data.status === 'undefined') {
            data.status = response.status;
        }
        if (!data.success && !data.errorType) {
            data.errorType = response.status >= 500 ? 'server' : 'http';
        }
        return data;
    } catch (err) {
        console.error(`API request failed (${method} ${endpoint}):`, err);
        if (err.name === 'AbortError') {
            return {
                success: false,
                status: 0,
                errorType: 'timeout',
                message: 'The backend server took too long to respond (it may be waking up). Please try again.',
                data: null
            };
        }
        return {
            success: false,
            status: 0,
            errorType: 'network',
            message: `Cannot reach the backend server at ${API_BASE_URL}. Ensure the server is running and CORS allows this site.`,
            data: null
        };
    } finally {
        clearTimeout(timer);
    }
}

export async function checkBackendHealth() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
        const res = await fetch(`${API_BASE_URL}/health`, {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            signal: controller.signal
        });
        return { ok: res.ok, status: res.status };
    } catch (err) {
        return { ok: false, status: 0, error: err, errorType: err.name === 'AbortError' ? 'timeout' : 'network' };
    } finally {
        clearTimeout(timer);
    }
}
