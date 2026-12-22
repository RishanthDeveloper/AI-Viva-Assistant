import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const distDir = path.join(frontendDir, 'dist');

function requireEnv(name) {
    const val = (process.env[name] || '').trim();
    if (!val) {
        console.error(`ERROR: Missing required environment variable: ${name}`);
        process.exit(1);
    }
    return val;
}

const supabaseUrl = requireEnv('SUPABASE_URL').replace(/\/+$/, '');
const supabaseKey = requireEnv('SUPABASE_PUBLISHABLE_KEY');
const apiBaseUrl = requireEnv('API_BASE_URL').replace(/\/+$/, '');

if (supabaseKey.startsWith('sb_secret_')) {
    console.error('ERROR: SUPABASE_PUBLISHABLE_KEY must NEVER be a secret key (sb_secret_...).');
    process.exit(1);
}

try {
    new URL(supabaseUrl);
    new URL(apiBaseUrl);
} catch (err) {
    console.error('ERROR: SUPABASE_URL and API_BASE_URL must be valid URLs.', err.message);
    process.exit(1);
}

const SKIP_NAMES = new Set([
    'dist',
    'scripts',
    'node_modules',
    '.vercel',
    'vercel.json',
    '.env',
    '.env.local',
    '.env.example'
]);

function copyRecursive(src, dest) {
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
        fs.mkdirSync(dest, { recursive: true });
        for (const entry of fs.readdirSync(src)) {
            if (SKIP_NAMES.has(entry) || entry.startsWith('.env')) continue;
            copyRecursive(path.join(src, entry), path.join(dest, entry));
        }
        return;
    }

    const rel = path.relative(frontendDir, src).replace(/\\/g, '/');
    if (rel === 'config.js' || rel === 'js/config.js' || rel === 'js/config.example.js') {
        return;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
}

fs.rmSync(distDir, { recursive: true, force: true });
copyRecursive(frontendDir, distDir);

const configContent = `// Generated at build time by scripts/build.mjs — do not commit.
export const API_BASE_URL = ${JSON.stringify(apiBaseUrl)};
export const AUTH_TOKEN_KEY = 'vivax_access_token';
export const APP_CONFIG = {
    APP_NAME: 'VivaX',
    API_BASE_URL,
    SUPABASE_URL: ${JSON.stringify(supabaseUrl)},
    SUPABASE_PUBLISHABLE_KEY: ${JSON.stringify(supabaseKey)}
};

export function isSupabaseConfigured() {
    return Boolean(APP_CONFIG.SUPABASE_URL && APP_CONFIG.SUPABASE_PUBLISHABLE_KEY && !APP_CONFIG.SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_'));
}
`;

fs.writeFileSync(path.join(distDir, 'config.js'), configContent, 'utf8');

console.log(`Built VivaX frontend into ${distDir}`);
