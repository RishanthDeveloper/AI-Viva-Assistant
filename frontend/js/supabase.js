import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { APP_CONFIG, API_BASE_URL, AUTH_TOKEN_KEY, isSupabaseConfigured } from '../config.js';

export const APP_NAME = APP_CONFIG.APP_NAME || 'VivaX';
export { API_BASE_URL, AUTH_TOKEN_KEY, isSupabaseConfigured };

export const supabase = isSupabaseConfigured()
    ? createClient(
        APP_CONFIG.SUPABASE_URL,
        APP_CONFIG.SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    )
    : null;

export function saveStoredToken(token) {
    try {
        if (token) {
            localStorage.setItem(AUTH_TOKEN_KEY, token);
        } else {
            localStorage.removeItem(AUTH_TOKEN_KEY);
        }
    } catch (_) {
        /* storage unavailable */
    }
}

export function getStoredToken() {
    try {
        return localStorage.getItem(AUTH_TOKEN_KEY);
    } catch (_) {
        return null;
    }
}

export function clearStoredToken() {
    try {
        localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch (_) {
        /* storage unavailable */
    }
}
