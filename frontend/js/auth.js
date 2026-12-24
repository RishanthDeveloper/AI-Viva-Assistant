import {
    supabase,
    API_BASE_URL,
    isSupabaseConfigured,
    saveStoredToken,
    clearStoredToken
} from './supabase.js';
import { apiRequest } from './api.js';

const FRONTEND_ROOT = new URL('../', import.meta.url).href;
let authListenerBound = false;
let suppressSignedOutRedirect = false;

export function frontendUrl(relativePath) {
    const clean = String(relativePath || '').replace(/^\/+/, '');
    return new URL(clean, FRONTEND_ROOT).href;
}

export function goTo(path) {
    window.location.href = frontendUrl(path);
}

export function dashboardPathFor(role) {
    if (role === 'STUDENT') return 'student/dashboard.html';
    if (role === 'TEACHER') return 'teacher/dashboard.html';
    return null;
}

async function silentSignOut() {
    suppressSignedOutRedirect = true;
    clearStoredToken();
    try {
        if (supabase) {
            await supabase.auth.signOut();
        }
    } catch (_) {
        /* ignore sign-out errors */
    } finally {
        suppressSignedOutRedirect = false;
    }
}

function bindAuthStateListener() {
    if (authListenerBound || !supabase) return;
    authListenerBound = true;
    supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'TOKEN_REFRESHED' && session?.access_token) {
            saveStoredToken(session.access_token);
        } else if (event === 'SIGNED_OUT') {
            clearStoredToken();
            if (!suppressSignedOutRedirect) {
                goTo('login.html?reason=session_expired');
            }
        }
    });
}

function unconfiguredMessage() {
    return 'Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in frontend/config.js.';
}

function mapSignUpError(error, role) {
    const raw = (error?.message || '').toLowerCase();
    if (raw.includes('failed to fetch') || raw.includes('networkerror') || raw.includes('fetch')) {
        return 'Cannot reach the authentication service (Supabase). Check your internet connection and SUPABASE_URL in frontend/config.js.';
    }
    if (raw.includes('invalid_teacher_invite_code')) {
        return 'Invalid teacher invite code';
    }
    if (role === 'TEACHER' && (raw.includes('database error saving new user') || raw.includes('unexpected_failure'))) {
        return 'Invalid teacher invite code';
    }
    if (raw.includes('user already registered') || raw.includes('already been registered')) {
        return 'An account with this email already exists';
    }
    if (raw.includes('register_number')) {
        return 'This register number is already associated with an account';
    }
    return error?.message || 'Registration failed. Please try again.';
}

function mapSignInError(error) {
    const raw = (error?.message || '').toLowerCase();
    if (raw.includes('email not confirmed')) {
        return 'Please confirm your email address before logging in. Check your inbox (and spam folder).';
    }
    if (raw.includes('invalid login credentials') || raw.includes('invalid_credentials')) {
        return 'Incorrect email or password. Please try again.';
    }
    if (raw.includes('too many requests') || raw.includes('rate limit')) {
        return 'Too many login attempts. Please wait a moment and try again.';
    }
    if (raw.includes('failed to fetch') || raw.includes('networkerror') || raw.includes('load failed')) {
        return 'Cannot reach the authentication server (Supabase). Check your internet connection and SUPABASE_URL in frontend/config.js.';
    }
    return error?.message || 'Sign in failed. Please try again.';
}

export async function signUp(payload) {
    if (!isSupabaseConfigured() || !supabase) {
        return { success: false, message: unconfiguredMessage() };
    }

    const role = payload.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
    const metadata = {
        full_name: payload.fullName.trim(),
        role,
        phone: payload.phone ? payload.phone.trim() : null,
        department: payload.department ? payload.department.trim() : null
    };

    if (role === 'STUDENT') {
        metadata.register_number = payload.registerNumber ? payload.registerNumber.trim() : null;
        metadata.year = payload.year ? payload.year.trim() : null;
    } else {
        metadata.designation = payload.designation ? payload.designation.trim() : null;
        metadata.teacher_invite_code = payload.teacherInviteCode || '';
    }

    const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
            emailRedirectTo: frontendUrl('login.html'),
            data: metadata
        }
    });

    if (error) {
        return { success: false, message: mapSignUpError(error, role) };
    }

    // Supabase returns empty identities when email is already registered with confirmation enabled
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { success: false, message: 'An account with this email already exists' };
    }

    return {
        success: true,
        message: 'Check your email to confirm your account before logging in.',
        data
    };
}

function withTimeout(promise, ms, errorMessage) {
    let timer;
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(errorMessage)), ms);
        })
    ]).finally(() => clearTimeout(timer));
}

export async function login(email, password, onProgress = null) {
    if (!isSupabaseConfigured() || !supabase) {
        return { success: false, errorType: 'config', message: unconfiguredMessage() };
    }

    onProgress?.('Verifying credentials…');

    let authResult;
    try {
        authResult = await withTimeout(
            supabase.auth.signInWithPassword({
                email: email.trim(),
                password
            }),
            20000,
            'AUTH_TIMEOUT'
        );
    } catch (err) {
        console.error('Supabase sign-in error:', err);
        if (err?.message === 'AUTH_TIMEOUT') {
            return {
                success: false,
                errorType: 'timeout',
                message: 'Authentication service timed out. Check your internet connection and try again.'
            };
        }
        return {
            success: false,
            errorType: 'network',
            message: 'Cannot reach the authentication server (Supabase). Check your internet connection and SUPABASE_URL in frontend/config.js.'
        };
    }

    const { data, error } = authResult;
    if (error) {
        return { success: false, errorType: 'credentials', message: mapSignInError(error) };
    }

    if (!data?.session?.access_token) {
        return {
            success: false,
            errorType: 'email_unconfirmed',
            message: 'Please confirm your email address before logging in.'
        };
    }

    saveStoredToken(data.session.access_token);
    onProgress?.('Loading your profile…');

    const me = await apiRequest('/me', 'GET', null, { redirectOn401: false });
    if (!me.success || !me.data) {
        await silentSignOut();

        if (me.status === 403) {
            return {
                success: false,
                errorType: 'profile_missing',
                message: 'Your account signed in, but no profile exists in the database. Make sure supabase/migrations/0001_init.sql has been executed before creating users.'
            };
        }
        if (me.errorType === 'timeout') {
            return {
                success: false,
                errorType: 'timeout',
                message: 'The backend server took too long to respond (it may be waking up on a free tier). Please try again in a few seconds.'
            };
        }
        if (me.errorType === 'network') {
            return {
                success: false,
                errorType: 'network',
                message: `Signed in, but cannot reach the backend server at ${API_BASE_URL}. Ensure the backend is deployed/running and CORS allows ${window.location.origin}.`
            };
        }
        if (me.status === 401) {
            return {
                success: false,
                errorType: 'unauthorized',
                message: 'The backend rejected the login token. Verify SUPABASE_URL matches between frontend/config.js and the backend environment.'
            };
        }
        return { success: false, errorType: me.errorType || 'server', message: me.message || 'Could not load user profile.' };
    }

    const target = dashboardPathFor(me.data.role);
    if (!target) {
        await silentSignOut();
        return { success: false, errorType: 'role', message: `No dashboard available for role ${me.data.role}.` };
    }

    goTo(target);
    return { success: true, data: me.data };
}

export async function logout() {
    suppressSignedOutRedirect = true;
    clearStoredToken();
    try {
        if (supabase) {
            await supabase.auth.signOut();
        }
    } finally {
        suppressSignedOutRedirect = false;
        goTo('login.html?reason=logged_out');
    }
}

export async function redirectIfAuthenticated() {
    if (!isSupabaseConfigured() || !supabase) return false;
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
            clearStoredToken();
            return false;
        }
        saveStoredToken(session.access_token);
        const me = await apiRequest('/me', 'GET', null, { redirectOn401: false });
        if (me.success && me.data) {
            const target = dashboardPathFor(me.data.role);
            if (target) {
                goTo(target);
                return true;
            }
        }
        if (me.status === 401 || me.status === 403) {
            await silentSignOut();
        }
    } catch (err) {
        console.warn('Auto-redirect check skipped:', err);
    }
    return false;
}

function escapeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function showProtectedPageError(title, message, showRetry = true) {
    document.body.classList.remove('auth-pending');
    const existing = document.getElementById('vivax-auth-error-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'vivax-auth-error-overlay';
    overlay.className = 'auth-error-screen';
    overlay.innerHTML = `
        <div class="auth-card" style="max-width: 480px; text-align: center;">
            <h2 class="auth-error-title" style="margin-bottom: 12px;">${escapeText(title)}</h2>
            <p class="auth-error-msg" style="margin-bottom: 20px;">${escapeText(message)}</p>
            <div class="actions-row" style="justify-content: center;">
                ${showRetry ? '<button type="button" id="vivax-retry-btn" class="btn btn-primary">Retry</button>' : ''}
                <button type="button" id="vivax-back-login-btn" class="btn btn-secondary">Back to Login</button>
            </div>
        </div>
    `;
    document.body.innerHTML = '';
    document.body.appendChild(overlay);

    document.getElementById('vivax-retry-btn')?.addEventListener('click', () => window.location.reload());
    document.getElementById('vivax-back-login-btn')?.addEventListener('click', () => logout());
}

export async function requireRole(expectedRole) {
    if (!isSupabaseConfigured() || !supabase) {
        showProtectedPageError(
            'Configuration Required',
            'Supabase is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in frontend/config.js.',
            false
        );
        return null;
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
        clearStoredToken();
        goTo('login.html');
        return null;
    }

    saveStoredToken(session.access_token);

    const me = await apiRequest('/me', 'GET', null, { redirectOn401: false });
    if (!me.success || !me.data) {
        if (me.status === 401) {
            await silentSignOut();
            goTo('login.html?reason=session_expired');
            return null;
        }
        if (me.status === 403) {
            await silentSignOut();
            goTo('login.html?reason=profile_missing');
            return null;
        }
        // Keep session intact on transient network/cold-start errors so the user can retry.
        const safeMsg = (me.message || 'Unable to verify your session right now.')
            .replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        showProtectedPageError('Connection Problem', safeMsg, true);
        return null;
    }

    const profile = me.data;
    if (expectedRole && profile.role !== expectedRole) {
        const target = dashboardPathFor(profile.role);
        goTo(target || 'login.html');
        return null;
    }

    bindAuthStateListener();
    document.body.classList.remove('auth-pending');
    return profile;
}

export async function requireAuth() {
    return requireRole(null);
}

export async function sendPasswordReset(email) {
    if (!isSupabaseConfigured() || !supabase) {
        return { success: false, message: unconfiguredMessage() };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: frontendUrl('reset-password.html')
    });
    if (error) {
        console.warn('Password reset notice:', error.message);
    }
    // Always return neutral message to prevent email enumeration
    return {
        success: true,
        message: 'If an account exists for this email, a password reset link has been sent.'
    };
}

export async function updatePassword(newPassword) {
    if (!isSupabaseConfigured() || !supabase) {
        return { success: false, message: unconfiguredMessage() };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
        return { success: false, message: error.message || 'Could not update password' };
    }
    await silentSignOut();
    return { success: true, message: 'Password updated successfully. Redirecting to login...' };
}
