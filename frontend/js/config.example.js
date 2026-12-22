// Template for frontend/config.js (single source of truth).
// For GitHub Pages, edit frontend/config.js directly (never commit sb_secret_... keys!).
// For Vercel builds, scripts/build.mjs generates dist/config.js from environment variables.
export const API_BASE_URL = ['localhost', '127.0.0.1', ''].includes(window.location.hostname)
    ? 'http://localhost:8080/api'
    : 'https://vivax-backend.onrender.com/api';

export const AUTH_TOKEN_KEY = 'vivax_access_token';

export const APP_CONFIG = {
    APP_NAME: 'VivaX',
    API_BASE_URL,
    SUPABASE_URL: 'https://your-project-ref.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_your_key_here'
};

export function isSupabaseConfigured() {
    return !APP_CONFIG.SUPABASE_URL.includes('your-project-ref')
        && !APP_CONFIG.SUPABASE_PUBLISHABLE_KEY.includes('your_key_here')
        && !APP_CONFIG.SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_');
}
