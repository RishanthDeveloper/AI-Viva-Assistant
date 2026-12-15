import { API_BASE_URL, supabase } from './supabase.js';

export { API_BASE_URL };

// Free hosts sleep when idle; the first request can take ~60s to wake the server.
const API_TIMEOUT_MS = 90000;

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function loginUrl() {
    return new URL('../login.html', import.meta.url).href;
}

export async function apiRequest(endpoint, method = 'GET', body = null) {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || null;

    const headers = { 'Content-Type': 'application/json' };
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
            await supabase.auth.signOut();
            window.location.href = loginUrl();
            return { success: false, message: 'Session expired. Please log in again.', data: null };
        }

        if (!data) {
            return { success: false, message: `Server error (HTTP ${response.status}).`, data: null };
        }
        return data;
    } catch (err) {
        console.error(err);
        if (err.name === 'AbortError') {
            return { success: false, message: 'The server took too long to respond. Please try again.', data: null };
        }
        return {
            success: false,
            message: `Cannot reach the server at ${API_BASE_URL}. Check that the backend is deployed and running.`,
            data: null
        };
    } finally {
        clearTimeout(timer);
    }
}

export async function checkBackendHealth() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
        const res = await fetch(`${API_BASE_URL}/health`, { signal: controller.signal });
        return { ok: res.ok, status: res.status };
    } catch (err) {
        return { ok: false, status: 0, error: err };
    } finally {
        clearTimeout(timer);
    }
}
