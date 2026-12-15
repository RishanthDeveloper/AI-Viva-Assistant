import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { APP_CONFIG } from './config.js';

export const APP_NAME = APP_CONFIG.APP_NAME || 'VivaX';
export const API_BASE_URL = APP_CONFIG.API_BASE_URL;

export const supabase = createClient(
    APP_CONFIG.SUPABASE_URL,
    APP_CONFIG.SUPABASE_PUBLISHABLE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);
