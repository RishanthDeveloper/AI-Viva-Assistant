// ==============================================================================
// VivaX Frontend Configuration (single source of truth)
// Works with zero build step on GitHub Pages AND locally.
// ==============================================================================

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '']);
const isLocalDev = LOCAL_HOSTNAMES.has(window.location.hostname) || window.location.protocol === 'file:';

const LOCAL_API_URL = 'http://localhost:8080/api';
const PROD_API_URL = 'https://ai-viva-assistant.onrender.com/api';

// Optional runtime override (used if a build script injects window.__VIVAX_CONFIG__).
const runtimeOverride = (typeof globalThis !== 'undefined' && globalThis.__VIVAX_CONFIG__) || {};

export const API_BASE_URL = String(
    runtimeOverride.API_BASE_URL || (isLocalDev ? LOCAL_API_URL : PROD_API_URL)
).replace(/\/+$/, '');

export const AUTH_TOKEN_KEY = 'vivax_access_token';

export const APP_CONFIG = {
    APP_NAME: runtimeOverride.APP_NAME || 'VivaX',
    API_BASE_URL,
    SUPABASE_URL: String(runtimeOverride.SUPABASE_URL || 'https://yyitynatlkhxukpoesry.supabase.co').replace(/\/+$/, ''),
    SUPABASE_PUBLISHABLE_KEY: String(runtimeOverride.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_fQR_PeW2fPjGA5ZRgUY5_w_HlvOOo9f').trim()
};

export function isSupabaseConfigured() {
    const url = APP_CONFIG.SUPABASE_URL;
    const key = APP_CONFIG.SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return false;
    if (url.includes('your-project-ref')) return false;
    if (key.includes('your_key_here')) return false;
    if (key.startsWith('sb_secret_')) return false;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_) {
        return false;
    }
}
